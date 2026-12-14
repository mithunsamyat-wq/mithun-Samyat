/**
 * OMNARIS V2 — User-Isolated Knowledge & Memory Retrieval Engine +
 * Performance Infrastructure (Bounded LRU Cache, Sliding-Window Rate Limiter,
 * Token/Latency/Cost Telemetry Tracker).
 *
 * Security Invariant:
 * - Every knowledge/memory record carries an explicit `ownerUid`.
 * - Every query strictly enforces `record.ownerUid === requestingUid`; records from
 *   other users can NEVER be scored, returned, or leaked into context.
 */

export interface KnowledgeDocument {
  id: string;
  ownerUid: string;
  title: string;
  content: string;
  sourceLabel: string;
  category: 'preference' | 'project' | 'note' | 'document';
  createdAt: string;
}

export interface RankedKnowledgeHit {
  document: KnowledgeDocument;
  score: number;
  matchedTerms: string[];
  attribution: string;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'of', 'on', 'and', 'a', 'an', 'to', 'in', 'for', 'with',
  'by', 'it', 'this', 'that', 'are', 'was', 'be', 'from', 'or', 'as', 'my',
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Pure hybrid BM25 + Cosine TF-IDF retrieval over strictly user-scoped documents.
 */
export function rankUserKnowledge(params: {
  requestingUid: string;
  query: string;
  documents: KnowledgeDocument[];
  topK?: number;
}): RankedKnowledgeHit[] {
  const uid = params.requestingUid.trim();
  if (!uid) return [];

  // Hard privacy isolation gate: NEVER consider documents belonging to another user
  const ownedDocs = params.documents.filter((d) => d.ownerUid === uid);
  if (ownedDocs.length === 0) return [];

  const queryTerms = tokenizeForSearch(params.query);
  if (queryTerms.length === 0) {
    return ownedDocs.slice(0, params.topK ?? 5).map((doc) => ({
      document: doc,
      score: 0.1,
      matchedTerms: [],
      attribution: `${doc.title} (${doc.sourceLabel})`,
    }));
  }

  const docTokens = ownedDocs.map((d) => tokenizeForSearch(`${d.title} ${d.content} ${d.sourceLabel}`));
  const avgDocLen =
    docTokens.reduce((sum, toks) => sum + toks.length, 0) / Math.max(1, docTokens.length);
  const N = ownedDocs.length;

  // Compute IDF per unique query term across ONLY this user's corpus
  const uniqueQueryTerms = [...new Set(queryTerms)];
  const idf = new Map<string, number>();
  for (const term of uniqueQueryTerms) {
    const df = docTokens.filter((toks) => toks.includes(term)).length;
    idf.set(term, Math.log((N - df + 0.5) / (df + 0.5) + 1));
  }

  const k1 = 1.5;
  const b = 0.75;
  const hits: RankedKnowledgeHit[] = [];

  for (let i = 0; i < ownedDocs.length; i++) {
    const doc = ownedDocs[i];
    const toks = docTokens[i];
    if (toks.length === 0) continue;

    const tfMap = new Map<string, number>();
    for (const t of toks) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

    let bm25 = 0;
    let dot = 0;
    let qNormSq = 0;
    let dNormSq = 0;
    const matchedTerms: string[] = [];

    for (const term of uniqueQueryTerms) {
      const termIdf = idf.get(term) ?? 0;
      const tf = tfMap.get(term) ?? 0;
      qNormSq += termIdf * termIdf;
      if (tf > 0) {
        matchedTerms.push(term);
        bm25 += (termIdf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * toks.length) / Math.max(1, avgDocLen)));
        const dWeight = (1 + Math.log(tf)) * termIdf;
        dot += termIdf * dWeight;
        dNormSq += dWeight * dWeight;
      }
    }

    if (matchedTerms.length === 0) continue;
    const cosine = qNormSq > 0 && dNormSq > 0 ? dot / (Math.sqrt(qNormSq) * Math.sqrt(dNormSq)) : 0;
    const combinedScore = Number((bm25 * 0.65 + cosine * 0.35).toFixed(4));

    hits.push({
      document: doc,
      score: combinedScore,
      matchedTerms,
      attribution: `${doc.title} (${doc.sourceLabel})`,
    });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, params.topK ?? 5);
}

// ============================================================================
// Performance Infrastructure: Bounded LRU Cache, Rate Limiter & Usage Telemetry
// ============================================================================

export class BoundedLruCache<V> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly store = new Map<string, { value: V; expiresAt: number }>();
  private hits = 0;
  private misses = 0;

  constructor(maxEntries = 200, ttlMs = 5 * 60_000) {
    this.maxEntries = Math.max(1, maxEntries);
    this.ttlMs = Math.max(1000, ttlMs);
  }

  get(key: string, now = Date.now()): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    if (this.store.has(key)) this.store.delete(key);
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: now + this.ttlMs });
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Number((this.hits / total).toFixed(3)) : 0,
    };
  }
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly timestampsByKey = new Map<string, number[]>();

  constructor(maxRequests = 40, windowMs = 60_000) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1000, windowMs);
  }

  check(key: string, now = Date.now()): { allowed: boolean; remaining: number; retryAfterMs: number } {
    const cutoff = now - this.windowMs;
    const prev = (this.timestampsByKey.get(key) ?? []).filter((ts) => ts > cutoff);
    if (prev.length >= this.maxRequests) {
      const oldest = prev[0];
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, oldest + this.windowMs - now),
      };
    }
    prev.push(now);
    this.timestampsByKey.set(key, prev);
    if (this.timestampsByKey.size > 2000) {
      const firstKey = this.timestampsByKey.keys().next().value;
      if (firstKey) this.timestampsByKey.delete(firstKey);
    }
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - prev.length),
      retryAfterMs: 0,
    };
  }
}

export interface UsageRecord {
  taskClass: string;
  modelId: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  succeeded: boolean;
  timestamp: number;
}

export class UsageTelemetryTracker {
  private readonly records: UsageRecord[] = [];
  private readonly maxRecords: number;

  constructor(maxRecords = 500) {
    this.maxRecords = maxRecords;
  }

  record(entry: Omit<UsageRecord, 'timestamp'>): void {
    this.records.push({ ...entry, timestamp: Date.now() });
    if (this.records.length > this.maxRecords) {
      this.records.shift();
    }
  }

  getSummary() {
    const count = this.records.length;
    if (count === 0) {
      return {
        totalTasks: 0,
        successRate: 1,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
        totalTokens: 0,
        totalEstimatedCostUsd: 0,
        avgCostPerSuccessfulTaskUsd: 0,
      };
    }
    const succeeded = this.records.filter((r) => r.succeeded);
    const latencies = this.records.map((r) => r.latencyMs).sort((a, b) => a - b);
    const p95Idx = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
    const totalTokens = this.records.reduce((s, r) => s + r.promptTokens + r.responseTokens, 0);
    const totalCost = this.records.reduce((s, r) => s + r.estimatedCostUsd, 0);
    return {
      totalTasks: count,
      successRate: Number((succeeded.length / count).toFixed(3)),
      avgLatencyMs: Number(
        (this.records.reduce((s, r) => s + r.latencyMs, 0) / count).toFixed(1)
      ),
      p95LatencyMs: Number(latencies[p95Idx].toFixed(1)),
      totalTokens,
      totalEstimatedCostUsd: Number(totalCost.toFixed(6)),
      avgCostPerSuccessfulTaskUsd:
        succeeded.length > 0 ? Number((totalCost / succeeded.length).toFixed(6)) : 0,
    };
  }
}
