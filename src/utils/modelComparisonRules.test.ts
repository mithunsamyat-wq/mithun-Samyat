import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeComparisonMetrics,
  computeModelEstimatedCostUsd,
  countWords,
  extractContrastHighlights,
  formatModelDisplayName,
  normalizeContrastBlockKey,
  pickDefaultComparePair,
  type ModelComparisonResult,
} from './modelComparisonRules.ts';

function makeResult(overrides: Partial<ModelComparisonResult>): ModelComparisonResult {
  return {
    modelId: 'gemini-4-hydrogen',
    modelName: 'Gemini 4 Hydrogen',
    providerName: 'Google Gemini',
    tier: 'reasoning',
    text: 'Solar microgrids combine photovoltaic panels with lithium iron phosphate batteries.',
    promptTokens: 120,
    responseTokens: 200,
    latencyMs: 1400,
    estimatedCostUsd: 0.000276,
    cached: false,
    ...overrides,
  };
}

describe('modelComparisonRules', () => {
  it('picks gemini-4-hydrogen and gemini-3.1-flash-lite as default pair when available', () => {
    const pair = pickDefaultComparePair([
      'gpt-4o-mini',
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
    ]);
    assert.deepEqual(pair, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  });

  it('handles single-model or empty model pools safely', () => {
    assert.deepEqual(pickDefaultComparePair(['custom-llama']), ['custom-llama', 'custom-llama']);
    assert.deepEqual(pickDefaultComparePair([]), ['', '']);
  });

  it('computes estimated cost accurately in USD', () => {
    const cost = computeModelEstimatedCostUsd(1000, 2000, 0.3, 1.2);
    // (1000/1e6)*0.3 + (2000/1e6)*1.2 = 0.0003 + 0.0024 = 0.0027
    assert.equal(cost, 0.0027);
  });

  it('computes faster model, lower cost model, word delta, and overlap metrics', () => {
    const left = makeResult({
      modelId: 'gemini-4-hydrogen',
      latencyMs: 2450,
      estimatedCostUsd: 0.00084,
      text: 'Solar microgrids store renewable electricity using LFP batteries. Community schools benefit from predictable daytime generation and modular maintenance.',
    });
    const right = makeResult({
      modelId: 'gemini-3.1-flash-lite',
      latencyMs: 920,
      estimatedCostUsd: 0.00018,
      text: 'Solar microgrids store renewable electricity using LFP batteries. Wind turbines and biogas digesters offer seasonal diversification.',
    });

    const metrics = computeComparisonMetrics(left, right);
    assert.equal(metrics.fasterSide, 'right');
    assert.equal(metrics.latencyDeltaMs, 1530);
    assert.equal(metrics.lowerCostSide, 'right');
    assert.equal(metrics.leftWords, countWords(left.text));
    assert.equal(metrics.rightWords, countWords(right.text));
    assert.ok(metrics.overlapPct > 20 && metrics.overlapPct < 80);
    assert.equal(metrics.overlapPct + metrics.divergencePct, 100);
  });

  it('treats near-identical latencies within 75ms as a speed tie', () => {
    const left = makeResult({ latencyMs: 1100, estimatedCostUsd: 0.0002 });
    const right = makeResult({ latencyMs: 1150, estimatedCostUsd: 0.000201 });
    const metrics = computeComparisonMetrics(left, right);
    assert.equal(metrics.fasterSide, 'tie');
    assert.equal(metrics.lowerCostSide, 'tie');
  });

  it('highlights distinct bullet points while recognizing shared insights', () => {
    const leftText = [
      '## Key Storage Options',
      '- Lithium iron phosphate batteries provide long cycle life and thermal safety for rural schools.',
      '- Flywheel kinetic storage stabilizes sudden voltage spikes during cloud cover.',
    ].join('\n');

    const rightText = [
      '## Recommended Storage',
      '- Lithium iron phosphate batteries offer strong thermal safety and long cycle life for rural schools.',
      '- Pumped hydro reservoirs work best in mountainous regions with steady elevation drop.',
    ].join('\n');

    const highlights = extractContrastHighlights(leftText, rightText);
    assert.equal(highlights.sharedBlockCount, 1);
    assert.equal(highlights.leftUniqueCount, 1);
    assert.equal(highlights.rightUniqueCount, 1);

    assert.ok(
      highlights.leftUniqueKeys.has(
        normalizeContrastBlockKey(
          'Flywheel kinetic storage stabilizes sudden voltage spikes during cloud cover.'
        )
      )
    );
    assert.ok(
      highlights.rightUniqueKeys.has(
        normalizeContrastBlockKey(
          'Pumped hydro reservoirs work best in mountainous regions with steady elevation drop.'
        )
      )
    );
  });

  it('formats known model identifiers cleanly', () => {
    assert.equal(formatModelDisplayName('gemini-4-hydrogen'), 'Gemini 4 Hydrogen');
    assert.equal(formatModelDisplayName('gemini-3.1-flash-lite'), 'Gemini 3.1 Flash Lite');
    assert.equal(formatModelDisplayName('llama-3.3-70b'), 'llama-3.3-70b');
  });
});
