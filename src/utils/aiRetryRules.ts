import { extractErrorMessage, extractHttpStatus } from './aiErrorClassifier.ts';

/**
 * Pure resilience & lane-ordering rules for OMNARIS AI streaming and generation.
 * Decoupled from SDK/network I/O so retry, backoff, and cooldown behavior is unit-testable.
 */

export function isAuthFailureError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  const msg = extractErrorMessage(err);
  return (
    status === 401 ||
    status === 403 ||
    /\b(401|403)\b|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg)
  );
}

export function isDailyQuotaExhaustedError(err: unknown): boolean {
  const msg = extractErrorMessage(err);
  return /requests per day|GenerateRequestsPerDay|PerDay/i.test(msg);
}

/**
 * Identifies transient upstream failures (503 high demand, 504 gateway timeout,
 * short-lived 429 RPM bursts, network resets, or empty stream frames) where a short
 * backoff retry or non-streaming fallback is likely to succeed.
 */
export function isTransientRetryableError(err: unknown): boolean {
  if (isAuthFailureError(err)) return false;
  const status = extractHttpStatus(err);
  const msg = extractErrorMessage(err);

  if (status === 400 || status === 404) return false;
  if (status === 429 && isDailyQuotaExhaustedError(err)) return false;

  if (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }

  return /503|504|502|500|429|408|UNAVAILABLE|high demand|overloaded|DEADLINE_EXCEEDED|timed out|timeout|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT|fetch failed|Empty Gemini/i.test(
    msg
  );
}

/**
 * Computes tuned per-model cooldown durations so transient 503 blips rotate
 * immediately to another lane without locking out healthy fast models for minutes,
 * while daily-quota 429 and 404 models stay deprioritized.
 */
export function computeModelCooldownMs(status: number | undefined, message: string): number {
  if (status === 404 || /\b404\b|NOT_FOUND|no longer available/i.test(message)) {
    return 10 * 60_000;
  }
  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    return /requests per day|GenerateRequestsPerDay|PerDay/i.test(message)
      ? 5 * 60_000
      : 25_000;
  }
  if (
    status === 503 ||
    status === 504 ||
    status === 502 ||
    status === 500 ||
    /503|504|UNAVAILABLE|high demand|overloaded|timed out|timeout|DEADLINE_EXCEEDED/i.test(message)
  ) {
    return 12_000;
  }
  return 0;
}

/**
 * Bounded exponential backoff for transient 503/504 recovery.
 * Keeps total retry overhead crisp (~450ms -> ~1000ms -> ~1800ms).
 */
export function computeRetryBackoffMs(
  attemptIndex: number,
  options?: { baseMs?: number; maxMs?: number; jitterMs?: number }
): number {
  const safeIdx = Math.max(0, Math.floor(attemptIndex));
  const baseMs = options?.baseMs ?? 450;
  const maxMs = options?.maxMs ?? 2000;
  const jitterMs = Math.max(0, Math.min(250, options?.jitterMs ?? 0));
  const raw = Math.round(baseMs * Math.pow(2.1, safeIdx)) + jitterMs;
  return Math.min(maxMs, Math.max(150, raw));
}

/**
 * Splits a prioritized model pool into currently healthy lanes (preserving pool priority)
 * and cooling lanes sorted by soonest cooldown expiry, so transient 12s 503 models
 * always recover ahead of 5-minute daily-quota 429 models.
 */
export function orderModelLanes<T extends string>(
  pool: readonly T[],
  cooldownMap: ReadonlyMap<string, number>,
  nowMs: number = Date.now()
): { healthy: T[]; soonestCooling: T[] } {
  const unique = Array.from(new Set(pool));
  const healthy: T[] = [];
  const coolingWithExpiry: Array<{ model: T; until: number; poolIndex: number }> = [];

  unique.forEach((model, poolIndex) => {
    const until = cooldownMap.get(model) ?? 0;
    if (nowMs >= until) {
      healthy.push(model);
    } else {
      coolingWithExpiry.push({ model, until, poolIndex });
    }
  });

  coolingWithExpiry.sort((a, b) => a.until - b.until || a.poolIndex - b.poolIndex);
  return {
    healthy,
    soonestCooling: coolingWithExpiry.map((item) => item.model),
  };
}

/**
 * Builds a continuation prompt when an upstream streaming lane drops mid-response (e.g., mid-stream 503).
 * Instructs the fallback lane to finish cleanly from the exact interruption point without repeating text.
 */
export function buildMidStreamContinuationPrompt(
  originalUserPrompt: string,
  alreadyStreamedText: string
): string {
  const safePrompt = originalUserPrompt.trim().slice(0, 6000);
  const safePartial = alreadyStreamedText.slice(-3000);
  return [
    `Original Request:\n${safePrompt}`,
    `Already Streamed Response (DO NOT repeat any of this text; continue seamlessly from the exact last character to complete the answer concisely and accurately):\n${safePartial}`,
    'Continue directly from the exact next word or character:',
  ].join('\n\n');
}

/**
 * Strips any accidental prefix overlap if a continuation lane repeats the trailing fragment
 * of the already-streamed text, and inserts a clean space when two word characters touch.
 */
export function mergeStreamContinuation(
  alreadyStreamedText: string,
  continuationText: string
): string {
  if (!continuationText) return '';
  if (!alreadyStreamedText) return continuationText;

  const maxOverlap = Math.min(80, alreadyStreamedText.length, continuationText.length);
  for (let len = maxOverlap; len >= 6; len -= 1) {
    const suffix = alreadyStreamedText.slice(-len);
    if (continuationText.startsWith(suffix)) {
      return continuationText.slice(len);
    }
  }

  const lastChar = alreadyStreamedText[alreadyStreamedText.length - 1];
  const firstChar = continuationText[0];
  const needsSpace =
    /[A-Za-z0-9.,!?:;)]/.test(lastChar) && /[A-Za-z0-9(]/.test(firstChar) && !/\s/.test(lastChar);
  return needsSpace && !/[A-Za-z0-9]/.test(lastChar)
    ? ` ${continuationText}`
    : continuationText;
}

