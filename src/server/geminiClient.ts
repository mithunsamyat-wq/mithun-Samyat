import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side Gemini SDK client factory.
 *
 * - Strictly server-only (guards against accidental client bundle execution).
 * - Retrieves `GEMINI_API_KEY` dynamically from server environment variables on demand.
 * - Caches `v1` and `v1beta` GoogleGenAI instances keyed by the current env secret
 *   so key updates take effect immediately without stale module-load clients.
 * - Sets required `User-Agent: aistudio-build` telemetry header and 45s HTTP timeout.
 */

let cachedApiKey = '';
let cachedV1Client: GoogleGenAI | null = null;
let cachedV1BetaClient: GoogleGenAI | null = null;

function assertServerRuntime(): void {
  if (typeof window !== 'undefined') {
    throw new Error('Server-side Gemini client cannot be initialized in a browser runtime.');
  }
}

export function getServerGeminiApiKey(): string {
  assertServerRuntime();
  return (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
}

export function isServerGeminiConfigured(): boolean {
  return getServerGeminiApiKey().length > 0;
}

export function getServerGeminiClient(apiVersion: 'v1' | 'v1beta' = 'v1'): GoogleGenAI | null {
  const apiKey = getServerGeminiApiKey();
  if (!apiKey) return null;

  if (apiKey !== cachedApiKey || !cachedV1Client || !cachedV1BetaClient) {
    cachedApiKey = apiKey;
    cachedV1Client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 45_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedV1BetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 45_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return apiVersion === 'v1beta' ? cachedV1BetaClient : cachedV1Client;
}
