/**
 * Pure, deterministic AI error classifier for OMNARIS / OlymGate.
 * Distinguishes authentication, quota, overload, timeout, network, model-availability,
 * and empty-response failures so users receive accurate, actionable feedback.
 */

export type AiErrorCode =
  | 'api_key_missing'
  | 'auth_invalid'
  | 'quota_exceeded'
  | 'model_unavailable'
  | 'upstream_unavailable'
  | 'server_error'
  | 'timeout'
  | 'network_error'
  | 'empty_response'
  | 'invalid_request'
  | 'unknown_error';

export interface ClassifiedAiError {
  code: AiErrorCode;
  message: string;
  retryable: boolean;
  httpStatus?: number;
}

export function extractErrorMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return String(err);
}

export function extractHttpStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object') {
    const obj = err as { status?: unknown; statusCode?: unknown; httpStatus?: unknown; code?: unknown };
    const maybeStatus = obj.httpStatus ?? obj.statusCode ?? obj.status ?? obj.code;
    if (typeof maybeStatus === 'number' && maybeStatus >= 100 && maybeStatus <= 599) {
      return maybeStatus;
    }
  }
  const raw = extractErrorMessage(err);
  const codeMatch =
    raw.match(/"code"\s*:\s*(\d{3})\b/) ??
    raw.match(/\bHTTP\s+(\d{3})\b/i) ??
    raw.match(/\((\d{3})\)/);
  if (codeMatch) {
    const parsed = Number(codeMatch[1]);
    if (parsed >= 100 && parsed <= 599) return parsed;
  }
  return undefined;
}

export function classifyAiError(err: unknown, fallbackMessage = 'AI request failed. Please tap Retry.'): ClassifiedAiError {
  const raw = extractErrorMessage(err).trim();
  const status = extractHttpStatus(err);

  if (!raw && !status) {
    return {
      code: 'unknown_error',
      message: fallbackMessage,
      retryable: true,
      httpStatus: status,
    };
  }

  if (/api key is not configured|missing.*api.?key|no.*api.?key/i.test(raw)) {
    return {
      code: 'api_key_missing',
      message: 'AI server API key is not configured. Check Settings > Secrets on the server.',
      retryable: false,
      httpStatus: status ?? 500,
    };
  }

  if (status === 401 || status === 403 || /\b(403|401)\b|PERMISSION_DENIED|API_KEY_INVALID|UNAUTHENTICATED/i.test(raw)) {
    return {
      code: 'auth_invalid',
      message: 'AI API key authentication failed (403). Please verify your API key in Settings > Secrets.',
      retryable: false,
      httpStatus: status ?? 403,
    };
  }

  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota exceeded|rate.?limit/i.test(raw)) {
    const isDaily = /requests per day|GenerateRequestsPerDay/i.test(raw);
    return {
      code: 'quota_exceeded',
      message: isDaily
        ? 'The active AI model reached its daily quota limit (429). Tap Retry to route through another available lane or upgrade the key in Settings > Secrets.'
        : 'AI request rate limit reached (429). Wait a few seconds and tap Retry.',
      retryable: true,
      httpStatus: 429,
    };
  }

  if (status === 404 || /\b404\b|NOT_FOUND|no longer available|is not found for API version/i.test(raw)) {
    return {
      code: 'model_unavailable',
      message: 'The requested AI model version is unavailable (404). Tap Retry to use an active model.',
      retryable: true,
      httpStatus: 404,
    };
  }

  if (status === 400 || /INVALID_ARGUMENT|not supported for this model/i.test(raw)) {
    return {
      code: 'invalid_request',
      message: 'The AI request parameters were rejected by the model (400). Tap Retry to resend with standard settings.',
      retryable: true,
      httpStatus: 400,
    };
  }

  if (status === 408 || /\b408\b|request timeout/i.test(raw)) {
    return {
      code: 'timeout',
      message: 'The request timed out (408). Tap Retry to resend your message.',
      retryable: true,
      httpStatus: 408,
    };
  }

  if (status === 504 || /timed out|timeout|DEADLINE_EXCEEDED|AbortError|aborted/i.test(raw)) {
    return {
      code: 'timeout',
      message: 'The AI server took too long to respond (timeout). Tap Retry to send again.',
      retryable: true,
      httpStatus: status ?? 408,
    };
  }

  if (status === 503 || /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return {
      code: 'upstream_unavailable',
      message: 'Upstream AI servers are temporarily overloaded (503). Tap Retry to connect to an available lane.',
      retryable: true,
      httpStatus: 503,
    };
  }

  if (
    status === 500 ||
    status === 502 ||
    /\b(500|502)\b|INTERNAL_SERVER_ERROR|Internal Server Error|Bad Gateway|"status"\s*:\s*"INTERNAL"/i.test(raw)
  ) {
    const resolvedStatus = status === 502 || /\b502\b|Bad Gateway/i.test(raw) ? 502 : 500;
    return {
      code: 'server_error',
      message:
        resolvedStatus === 502
          ? 'The AI gateway returned a temporary error (502). Tap Retry to try again.'
          : 'The AI server encountered an internal error (500). Tap Retry to try again.',
      retryable: true,
      httpStatus: resolvedStatus,
    };
  }

  if (/fetch failed|ECONNRESET|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network|Failed to fetch/i.test(raw)) {
    return {
      code: 'network_error',
      message: 'Network error while reaching the AI backend. Check your connection and tap Retry.',
      retryable: true,
      httpStatus: status,
    };
  }

  if (/Empty Gemini|empty response|returned no/i.test(raw)) {
    return {
      code: 'empty_response',
      message: 'The AI model returned an empty reply. Tap Retry to try again.',
      retryable: true,
      httpStatus: status,
    };
  }

  // Extract clean JSON API message if present without exposing raw JSON blobs or HTML
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return {
        code: 'unknown_error',
        message: parsed.error.message.split('\n')[0].slice(0, 220),
        retryable: true,
        httpStatus: status,
      };
    }
  } catch {
    // plain string
  }

  if (/^\s*<!doctype|^\s*<html/i.test(raw)) {
    return {
      code: 'server_error',
      message: 'The AI server returned an unexpected error response (500). Tap Retry to try again.',
      retryable: true,
      httpStatus: status ?? 500,
    };
  }

  return {
    code: 'unknown_error',
    message: raw.slice(0, 220) || fallbackMessage,
    retryable: true,
    httpStatus: status,
  };
}

/**
 * Classifies an HTTP error response from `/api/ai/*` endpoints safely for the UI.
 * Handles structured JSON error payloads as well as raw proxy HTML/text 408/500 responses.
 */
export function classifyHttpResponseError(
  status: number,
  payload?: { error?: string; errorCode?: string; retryable?: boolean } | string | null
): ClassifiedAiError {
  if (payload && typeof payload === 'object') {
    const msg = typeof payload.error === 'string' ? payload.error.trim() : '';
    const base = classifyAiError({ status, message: msg || `HTTP ${status}` });
    return {
      code: (payload.errorCode as AiErrorCode) || base.code,
      message: msg || base.message,
      retryable: typeof payload.retryable === 'boolean' ? payload.retryable : base.retryable,
      httpStatus: status,
    };
  }

  const rawText = typeof payload === 'string' ? payload.trim() : '';
  return classifyAiError({ status, message: rawText || `HTTP ${status}` });
}

/**
 * Pure helper for in-place retry: replaces/appends only the assistant placeholder
 * for an existing failed user turn without ever duplicating the user's message.
 */
export function buildTurnsForRetry<T extends { id: string; role: 'user' | 'assistant'; text: string }>(
  existingTurns: T[],
  retryUserTurnId: string,
  placeholderAssistantTurn: T
): { nextTurns: T[]; historyBeforeUserTurn: Array<{ role: 'user' | 'assistant'; text: string }> } {
  const userIdx = existingTurns.findIndex((t) => t.id === retryUserTurnId && t.role === 'user');
  if (userIdx === -1) {
    return {
      nextTurns: [...existingTurns, placeholderAssistantTurn],
      historyBeforeUserTurn: existingTurns
        .slice(-8)
        .map((t) => ({ role: t.role, text: t.text })),
    };
  }

  const keptThroughUser = existingTurns.slice(0, userIdx + 1);
  const historyBeforeUserTurn = existingTurns
    .slice(0, userIdx)
    .filter((t) => t.text.trim().length > 0)
    .slice(-8)
    .map((t) => ({ role: t.role, text: t.text }));

  return {
    nextTurns: [...keptThroughUser, placeholderAssistantTurn],
    historyBeforeUserTurn,
  };
}
