import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMidStreamContinuationPrompt,
  computeModelCooldownMs,
  computeRetryBackoffMs,
  isAuthFailureError,
  isDailyQuotaExhaustedError,
  isTransientRetryableError,
  mergeStreamContinuation,
  orderModelLanes,
} from './aiRetryRules';

test('isTransientRetryableError returns true for 503 overload, 504 timeout, and 429 RPM bursts', () => {
  assert.equal(
    isTransientRetryableError({ status: 503, message: 'This model is currently experiencing high demand.' }),
    true
  );
  assert.equal(isTransientRetryableError(new Error('504 DEADLINE_EXCEEDED')), true);
  assert.equal(isTransientRetryableError({ status: 429, message: 'Rate limit exceeded (RPM)' }), true);
  assert.equal(isTransientRetryableError(new Error('Empty Gemini stream response')), true);
});

test('isTransientRetryableError returns false for auth, 404, 400, and daily quota exhaustion', () => {
  assert.equal(isAuthFailureError({ status: 403, message: 'PERMISSION_DENIED' }), true);
  assert.equal(isTransientRetryableError({ status: 403, message: 'PERMISSION_DENIED' }), false);
  assert.equal(isTransientRetryableError({ status: 401, message: 'API_KEY_INVALID' }), false);
  assert.equal(isTransientRetryableError({ status: 404, message: 'NOT_FOUND' }), false);
  assert.equal(isTransientRetryableError({ status: 400, message: 'INVALID_ARGUMENT' }), false);
  assert.equal(
    isDailyQuotaExhaustedError(new Error('Quota exceeded: GenerateRequestsPerDay')),
    true
  );
  assert.equal(
    isTransientRetryableError({ status: 429, message: 'Quota exceeded for GenerateRequestsPerDay' }),
    false
  );
});

test('computeModelCooldownMs tunes transient 503 shorter than daily quota 429 and 404', () => {
  const c503 = computeModelCooldownMs(503, 'This model is currently experiencing high demand');
  const c429Rpm = computeModelCooldownMs(429, 'Too many requests');
  const c429Daily = computeModelCooldownMs(429, 'GenerateRequestsPerDay exceeded');
  const c404 = computeModelCooldownMs(404, 'NOT_FOUND');

  assert.equal(c503, 12_000);
  assert.equal(c429Rpm, 25_000);
  assert.equal(c429Daily, 5 * 60_000);
  assert.equal(c404, 10 * 60_000);
  assert.ok(c503 < c429Rpm && c429Rpm < c429Daily && c429Daily < c404);
});

test('computeRetryBackoffMs grows exponentially within strict interactive bounds', () => {
  const first = computeRetryBackoffMs(0, { baseMs: 450, maxMs: 1800, jitterMs: 0 });
  const second = computeRetryBackoffMs(1, { baseMs: 450, maxMs: 1800, jitterMs: 0 });
  const third = computeRetryBackoffMs(2, { baseMs: 450, maxMs: 1800, jitterMs: 0 });

  assert.equal(first, 450);
  assert.ok(second > first && second <= 1800);
  assert.equal(third, 1800);
});

test('orderModelLanes preserves healthy pool priority and sorts cooling lanes by soonest expiry', () => {
  const now = 100_000;
  const pool = [
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ] as const;

  const cooldowns = new Map<string, number>([
    ['gemini-4-hydrogen', now + 300_000], // daily quota 5 min
    ['gemini-3.5-flash-lite', now + 12_000], // brief 503 12s
    ['gemini-3.1-flash-lite', now + 45_000], // overloaded 45s
  ]);

  const { healthy, soonestCooling } = orderModelLanes(pool, cooldowns, now);
  assert.deepEqual(healthy, ['gemini-flash-lite-latest', 'gemini-3-flash-preview']);
  assert.deepEqual(soonestCooling, [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
});

test('buildMidStreamContinuationPrompt and mergeStreamContinuation finish interrupted streams cleanly without duplication', () => {
  const prompt = buildMidStreamContinuationPrompt(
    'Explain photosynthesis.',
    'Photosynthesis converts sunlight into'
  );
  assert.ok(prompt.includes('Explain photosynthesis.'));
  assert.ok(prompt.includes('Photosynthesis converts sunlight into'));

  const deduped = mergeStreamContinuation(
    'Photosynthesis converts sunlight into',
    'sunlight into chemical energy stored in glucose.'
  );
  assert.equal(deduped, ' chemical energy stored in glucose.');

  const spaced = mergeStreamContinuation('First sentence.', 'Second sentence.');
  assert.equal(spaced, ' Second sentence.');
});

