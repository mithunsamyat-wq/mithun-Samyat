import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTurnsForRetry,
  classifyAiError,
  classifyHttpResponseError,
} from './aiErrorClassifier.ts';

test('classifyAiError distinguishes 408, 500, 502, 429 daily quota, 503 overload, 403 auth, 404 model, timeout, and network errors accurately', () => {
  const timeout408 = classifyAiError({ status: 408, message: 'HTTP 408 Request Timeout' });
  assert.equal(timeout408.code, 'timeout');
  assert.equal(timeout408.httpStatus, 408);
  assert.equal(timeout408.retryable, true);
  assert.match(timeout408.message, /408/);

  const internal500 = classifyAiError({ status: 500, message: 'Internal Server Error' });
  assert.equal(internal500.code, 'server_error');
  assert.equal(internal500.httpStatus, 500);
  assert.equal(internal500.retryable, true);
  assert.match(internal500.message, /500/);

  const gateway502 = classifyAiError(new Error('HTTP 502 Bad Gateway'));
  assert.equal(gateway502.code, 'server_error');
  assert.equal(gateway502.httpStatus, 502);
  assert.equal(gateway502.retryable, true);

  const htmlProxy500 = classifyHttpResponseError(500, '<!DOCTYPE html><html><body>500 Server Error</body></html>');
  assert.equal(htmlProxy500.code, 'server_error');
  assert.equal(htmlProxy500.httpStatus, 500);
  assert.doesNotMatch(htmlProxy500.message, /<html|<!DOCTYPE/i);

  const structured408 = classifyHttpResponseError(408, {
    error: 'The request timed out (408). Tap Retry to resend your message.',
    errorCode: 'timeout',
    retryable: true,
  });
  assert.equal(structured408.code, 'timeout');
  assert.equal(structured408.httpStatus, 408);
  assert.equal(structured408.retryable, true);

  const daily429 = classifyAiError(
    new Error('{"error":{"code":429,"message":"GenerateRequestsPerDayPerProjectPerModel-FreeTier quota exceeded","status":"RESOURCE_EXHAUSTED"}}')
  );
  assert.equal(daily429.code, 'quota_exceeded');
  assert.equal(daily429.httpStatus, 429);
  assert.match(daily429.message, /daily quota/i);
  assert.equal(daily429.retryable, true);

  const overload503 = classifyAiError(
    new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}')
  );
  assert.equal(overload503.code, 'upstream_unavailable');
  assert.equal(overload503.httpStatus, 503);
  assert.match(overload503.message, /503/);

  const auth403 = classifyAiError(new Error('403 PERMISSION_DENIED: API_KEY_INVALID'));
  assert.equal(auth403.code, 'auth_invalid');
  assert.equal(auth403.retryable, false);
  assert.match(auth403.message, /Settings > Secrets/i);

  const notFound404 = classifyAiError(new Error('404 NOT_FOUND: models/foo is not found'));
  assert.equal(notFound404.code, 'model_unavailable');

  const timeoutErr = classifyAiError(new Error('gemini-3.5-flash first token timed out'));
  assert.equal(timeoutErr.code, 'timeout');
  assert.match(timeoutErr.message, /timed out|too long/i);

  const networkErr = classifyAiError(new Error('TypeError: fetch failed (ECONNRESET)'));
  assert.equal(networkErr.code, 'network_error');
  assert.match(networkErr.message, /Network error/i);

  const missingKey = classifyAiError(new Error('Gemini API key is not configured on the server.'));
  assert.equal(missingKey.code, 'api_key_missing');
  assert.equal(missingKey.retryable, false);
});

test('buildTurnsForRetry resends failed turn in place with zero duplicate user messages', () => {
  const turns = [
    { id: 'u-1', role: 'user' as const, text: 'Hello' },
    { id: 'a-1', role: 'assistant' as const, text: 'Hi there!' },
    { id: 'u-2', role: 'user' as const, text: 'Explain photosynthesis' },
  ];
  const placeholder = { id: 'ai-stream-2', role: 'assistant' as const, text: '' };
  const { nextTurns, historyBeforeUserTurn } = buildTurnsForRetry(turns, 'u-2', placeholder);

  const userTurns = nextTurns.filter((t) => t.role === 'user');
  assert.equal(userTurns.length, 2);
  assert.equal(nextTurns.length, 4);
  assert.equal(nextTurns[2].id, 'u-2');
  assert.equal(nextTurns[3].id, 'ai-stream-2');
  assert.deepEqual(historyBeforeUserTurn, [
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi there!' },
  ]);
});
