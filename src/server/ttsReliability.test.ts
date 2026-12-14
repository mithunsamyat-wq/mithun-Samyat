import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TtsExecutionQueue,
  TtsRateLimitError,
  computeJitteredRetryDelayMs,
  extractRetryAfterMs,
} from './geminiService.ts';
import { isTransientDbConnectionError } from '../db/index.ts';

test('extractRetryAfterMs parses Retry-After header seconds, HTTP dates, and body retryDelay', () => {
  const headerErr = {
    response: {
      headers: {
        get: (name: string) => (name.toLowerCase() === 'retry-after' ? '14' : null),
      },
    },
  };
  const parsedHeader = extractRetryAfterMs(headerErr);
  assert.equal(parsedHeader.retryAfterMs, 14_000);
  assert.equal(parsedHeader.explicitHeaderOrDelay, true);
  assert.equal(parsedHeader.isDailyQuota, false);

  const bodyErr = new Error('429 RESOURCE_EXHAUSTED retryDelay: "7s"');
  const parsedBody = extractRetryAfterMs(bodyErr);
  assert.equal(parsedBody.retryAfterMs, 8_000);
  assert.equal(parsedBody.explicitHeaderOrDelay, true);

  const dailyErr = new Error('Quota exceeded for GenerateRequestsPerDay');
  const parsedDaily = extractRetryAfterMs(dailyErr);
  assert.equal(parsedDaily.isDailyQuota, true);
  assert.equal(parsedDaily.retryAfterMs, 300_000);

  const rateErr = new TtsRateLimitError('Rate limited', 19_000);
  assert.equal(extractRetryAfterMs(rateErr).retryAfterMs, 19_000);
});

test('computeJitteredRetryDelayMs applies bounded exponential backoff with randomized jitter', () => {
  assert.equal(computeJitteredRetryDelayMs(0, 500, 5000, () => 0), 375);
  assert.equal(computeJitteredRetryDelayMs(0, 500, 5000, () => 1), 625);
  assert.equal(computeJitteredRetryDelayMs(3, 500, 3000, () => 0.5), 3000);
});

test('TtsExecutionQueue strictly serializes concurrent upstream TTS calls with spacing', async () => {
  const queue = new TtsExecutionQueue(30);
  const events: string[] = [];
  let inFlight = 0;
  let maxConcurrent = 0;

  await Promise.all([
    queue.enqueue(async () => {
      inFlight += 1;
      maxConcurrent = Math.max(maxConcurrent, inFlight);
      events.push('start-1');
      await new Promise((r) => setTimeout(r, 15));
      events.push('end-1');
      inFlight -= 1;
    }),
    queue.enqueue(async () => {
      inFlight += 1;
      maxConcurrent = Math.max(maxConcurrent, inFlight);
      events.push('start-2');
      await new Promise((r) => setTimeout(r, 10));
      events.push('end-2');
      inFlight -= 1;
    }),
  ]);

  assert.equal(maxConcurrent, 1);
  assert.deepEqual(events, ['start-1', 'end-1', 'start-2', 'end-2']);
});

test('isTransientDbConnectionError detects nested DrizzleQueryError -> ENOENT Cloud SQL socket failures', () => {
  const inner = Object.assign(
    new Error('connect ENOENT /app/cloudsql/idyllic-thinker-57jcg:asia-southeast1:ai-studio-c0b58ea6/.s.PGSQL.5432'),
    { code: 'ENOENT' }
  );
  const drizzleWrapped = new Error('Failed query: select "uid" from "users"', { cause: inner });
  assert.equal(isTransientDbConnectionError(drizzleWrapped), true);

  const nonTransient = new Error('duplicate key value violates unique constraint');
  assert.equal(isTransientDbConnectionError(nonTransient), false);
});

test('TtsExecutionQueue immediately skips aborted tasks without blocking subsequent speech turns', async () => {
  const queue = new TtsExecutionQueue(20);
  const abortCtrl = new AbortController();
  const executed: string[] = [];

  const first = queue.enqueue(async () => {
    executed.push('first');
    await new Promise((r) => setTimeout(r, 35));
  });

  const abortedTask = queue.enqueue(async () => {
    executed.push('should-not-run');
  }, abortCtrl.signal);

  abortCtrl.abort();

  const third = queue.enqueue(async () => {
    executed.push('third');
    return 'ok';
  });

  await first;
  await assert.rejects(abortedTask, /aborted/i);
  assert.equal(await third, 'ok');
  assert.deepEqual(executed, ['first', 'third']);
});
