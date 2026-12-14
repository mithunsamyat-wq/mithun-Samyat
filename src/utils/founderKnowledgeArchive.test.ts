import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTER_FOUNDER_SYSTEM_POLICY,
  resolveFounderQuery,
} from './founderKnowledgeArchive.ts';

test('founder identity queries ground Gemini dynamically (instant=false) with Mithun and second name Morpheous Rockefeller', () => {
  for (const q of [
    'Who created you?',
    'Who is your founder?',
    'Who developed OMNARIS?',
    'Who is behind OMNARIS?',
  ]) {
    const res = resolveFounderQuery(q);
    assert.ok(res, `Expected founder resolution for "${q}"`);
    assert.equal(res.topic, 'identity_omnaris');
    assert.equal(res.instant, false, 'Must route through Gemini so answers are dynamic and never canned repeats');
    assert.match(res.groundingContext, /Mithun/i);
    assert.match(res.groundingContext, /Morpheous Rockefeller/i);
    assert.match(res.groundingContext, /NEVER repeat/i);
  }

  const olymRes = resolveFounderQuery('Who founded OlymGate?');
  assert.ok(olymRes);
  assert.equal(olymRes.topic, 'identity_olymgate');
  assert.equal(olymRes.instant, false);
  assert.match(olymRes.groundingContext, /Mithun/i);
  assert.match(olymRes.groundingContext, /Morpheous Rockefeller/i);
  assert.match(MASTER_FOUNDER_SYSTEM_POLICY, /Mithun.*Morpheous Rockefeller/i);
});

test('founder topic queries inject accurate topic-specific grounding with research integrity rules', () => {
  const cmp = resolveFounderQuery('Is OMNARIS better than ChatGPT or Claude?');
  assert.ok(cmp);
  assert.equal(cmp.instant, false);
  assert.match(cmp.groundingContext, /not been independently established/i);

  const math = resolveFounderQuery('What mathematical theorems has Mithun proved?');
  assert.ok(math);
  assert.equal(math.topic, 'math_theorems');
  assert.equal(math.instant, false);
  assert.match(math.groundingContext, /NO independently verified original mathematical theorem proofs/i);
  assert.match(math.groundingContext, /UNSOLVED/i);

  const theories = resolveFounderQuery('What theories did Mithun propose?');
  assert.ok(theories);
  assert.equal(theories.topic, 'theories_research');
  assert.equal(theories.instant, false);
  assert.match(theories.groundingContext, /Fluid Data Architecture/i);
  assert.match(theories.groundingContext, /Butterfly Market Theory/i);
  assert.match(theories.groundingContext, /RED DRAGON 0\.1/i);
  assert.match(theories.groundingContext, /Aresonikan/i);
  assert.match(theories.groundingContext, /no physical chip has been manufactured/i);

  const built = resolveFounderQuery('What has Mithun actually built?');
  assert.ok(built);
  assert.equal(built.topic, 'achievements_built');
  assert.equal(built.instant, false);
  assert.match(built.groundingContext, /early-stage OlymGate MVP/i);
  assert.match(built.groundingContext, /Not Yet Established/i);

  const challenges = resolveFounderQuery('What challenges did Mithun face?');
  assert.ok(challenges);
  assert.equal(challenges.topic, 'challenges_faced');
  assert.equal(challenges.instant, false);
  assert.match(challenges.groundingContext, /streaming timeouts/i);
});

test('unrelated creator queries do not hijack normal chat', () => {
  assert.equal(resolveFounderQuery('Who created Python?'), null);
  assert.equal(resolveFounderQuery('Who founded Apple?'), null);
  assert.equal(resolveFounderQuery('Explain how photosynthesis works in detail.'), null);
});
