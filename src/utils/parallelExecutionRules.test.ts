import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeExecutionPlan,
  buildLeadToBodyTransition,
  withMillisecondBudget,
} from './parallelExecutionRules.ts';

test('analyzeExecutionPlan routes deterministic, fast direct, and parallel long-form prompts accurately', () => {
  const det = analyzeExecutionPlan({
    prompt: 'Who created you?',
    hasDeterministicResolution: true,
  });
  assert.equal(det.strategy, 'instant_deterministic');
  assert.equal(det.useParallelLeadAndStream, false);
  assert.equal(det.dbContextBudgetMs, 0);

  const fast = analyzeExecutionPlan({
    prompt: 'Say hello in one crisp sentence.',
    hasDeterministicResolution: false,
  });
  assert.equal(fast.strategy, 'fast_direct');
  assert.equal(fast.useParallelLeadAndStream, false);
  assert.ok(fast.hedgeDelayMs <= 900);

  const longForm = analyzeExecutionPlan({
    prompt: 'Write a comprehensive guide explaining parallel execution and streaming architecture in modern AI apps.',
    hasDeterministicResolution: false,
  });
  assert.equal(longForm.strategy, 'parallel_longform');
  assert.equal(longForm.useParallelLeadAndStream, true);

  const explicitlyShortLongPrompt = analyzeExecutionPlan({
    prompt: 'Give me a comprehensive overview of quantum computing in one sentence only.',
    hasDeterministicResolution: false,
  });
  assert.equal(explicitlyShortLongPrompt.strategy, 'fast_direct');
});

test('buildLeadToBodyTransition formats clean paragraph separation between lead-in and long-form continuation', () => {
  assert.equal(buildLeadToBodyTransition('Quick summary.', '### Deep Dive\nDetails'), '\n\n### Deep Dive\nDetails');
  assert.equal(buildLeadToBodyTransition('', '### Deep Dive'), '### Deep Dive');
});

test('withMillisecondBudget resolves fast results immediately and falls back promptly on slow tasks', async () => {
  const fastVal = await withMillisecondBudget(Promise.resolve('cached'), 50, 'fallback');
  assert.equal(fastVal, 'cached');

  const slowTask = new Promise<string>((resolve) => setTimeout(() => resolve('late'), 250));
  const t0 = Date.now();
  const timedOutVal = await withMillisecondBudget(slowTask, 25, 'fallback');
  const elapsed = Date.now() - t0;
  assert.equal(timedOutVal, 'fallback');
  assert.ok(elapsed < 120, `Expected quick fallback under 120ms, got ${elapsed}ms`);
});
