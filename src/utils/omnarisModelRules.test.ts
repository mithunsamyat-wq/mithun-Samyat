import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOmnarisModelChoice,
  OMNARIS_MODEL_OPTIONS,
  resolveOmnarisRoute,
} from './omnarisModelRules';

test('normalizeOmnarisModelChoice defaults unknown inputs to omnaris-auto', () => {
  assert.equal(normalizeOmnarisModelChoice('omnaris-super'), 'omnaris-super');
  assert.equal(normalizeOmnarisModelChoice('omnaris-maps'), 'omnaris-maps');
  assert.equal(normalizeOmnarisModelChoice('unknown-model'), 'omnaris-auto');
  assert.equal(normalizeOmnarisModelChoice(undefined), 'omnaris-auto');
});

test('OMNARIS Super XHigh routes to gemini-4-hydrogen with XHIGH thinking', () => {
  const route = resolveOmnarisRoute({
    requestedModel: 'omnaris-super',
    prompt: 'Design a fault-tolerant distributed consensus architecture',
  });
  assert.equal(route.geminiModel, 'gemini-4-hydrogen');
  assert.equal(route.thinkingLevel, 'XHIGH');
  assert.equal(route.useMapsGrounding, false);
});

test('OMNARIS Maps routes to gemini-4-hydrogen with googleMaps and disables googleSearch/urlContext', () => {
  const route = resolveOmnarisRoute({
    requestedModel: 'omnaris-maps',
    prompt: 'Find quiet libraries near me https://example.com',
  });
  assert.equal(route.geminiModel, 'gemini-4-hydrogen');
  assert.equal(route.useMapsGrounding, true);
  assert.equal(route.useWebSearch, false);
  assert.equal(route.useUrlContext, false);
});

test('OMNARIS Auto routes nearby queries to Maps, URL/latest queries to Research, proofs to Super, and short chat to Flash', () => {
  const maps = resolveOmnarisRoute({ prompt: 'Find coffee shop near me for studying' });
  assert.equal(maps.useMapsGrounding, true);
  assert.equal(maps.useWebSearch, false);

  const web = resolveOmnarisRoute({ prompt: 'What are the latest 2026 STEM scholarships?' });
  assert.equal(web.useWebSearch, true);
  assert.equal(web.geminiModel, 'gemini-4-hydrogen');
  assert.equal(web.thinkingLevel, 'LOW');

  const url = resolveOmnarisRoute({ prompt: 'Summarize https://arxiv.org/abs/1706.03762' });
  assert.equal(url.useUrlContext, true);
  assert.equal(url.useWebSearch, true);

  const proof = resolveOmnarisRoute({ prompt: 'Give a formal proof of the fundamental theorem of calculus' });
  assert.equal(proof.thinkingLevel, 'XHIGH');
  assert.equal(proof.geminiModel, 'gemini-4-hydrogen');

  const quick = resolveOmnarisRoute({ prompt: 'Hi Omnaris!' });
  assert.equal(quick.geminiModel, 'gemini-3.5-flash-lite');
  assert.equal(quick.thinkingLevel, 'MINIMAL');
});

test('no deprecated models exist in OMNARIS_MODEL_OPTIONS', () => {
  for (const opt of OMNARIS_MODEL_OPTIONS) {
    assert.ok(
      opt.backendModel === 'gemini-4-hydrogen' || opt.backendModel === 'gemini-3.5-flash-lite',
      `Unexpected model ${opt.backendModel}`
    );
  }
});
