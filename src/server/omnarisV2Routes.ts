import type { Express, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { aiMemoryItems } from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isServerGeminiConfigured } from './geminiClient.ts';
import { trySolveOmnarisV2Math, type V2MathResult } from '../utils/omnarisV2Math.ts';
import {
  classifyAndPlanTask,
  createDefaultV2ToolRegistry,
  DEFAULT_V2_MODEL_CATALOG,
  executeAuthorizedTool,
  routeModelForTask,
  type RouterModelSpec,
} from '../utils/omnarisV2Orchestrator.ts';
import {
  BoundedLruCache,
  rankUserKnowledge,
  SlidingWindowRateLimiter,
  UsageTelemetryTracker,
  type KnowledgeDocument,
} from '../utils/omnarisV2Memory.ts';

const mathCache = new BoundedLruCache<V2MathResult>(250, 10 * 60_000);
const v2RateLimiter = new SlidingWindowRateLimiter(60, 60_000);
const v2Telemetry = new UsageTelemetryTracker(500);
const v2ToolRegistry = createDefaultV2ToolRegistry();

function getLiveModelCatalog(): RouterModelSpec[] {
  const geminiOn = isServerGeminiConfigured();
  const openaiOn = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropicOn = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  return DEFAULT_V2_MODEL_CATALOG.map((spec) => ({
    ...spec,
    available:
      spec.provider === 'gemini'
        ? geminiOn
        : spec.provider === 'openai'
          ? openaiOn
          : spec.provider === 'anthropic'
            ? anthropicOn
            : false,
  }));
}

function getRateLimitKey(req: AuthRequest): string {
  return req.user?.uid || req.ip || 'anonymous';
}

function enforceV2RateLimit(req: AuthRequest, res: Response): boolean {
  const check = v2RateLimiter.check(getRateLimitKey(req));
  if (!check.allowed) {
    res.status(429).json({
      error: 'Rate limit exceeded for OMNARIS V2 API. Please retry shortly.',
      retryAfterMs: check.retryAfterMs,
    });
    return false;
  }
  return true;
}

export function registerOmnarisV2Routes(app: Express): void {
  // 1) Infrastructure & Router Status (zero secrets exposed)
  app.get('/api/ai/v2/status', optionalAuth, (_req: AuthRequest, res: Response) => {
    const catalog = getLiveModelCatalog();
    res.json({
      version: '2.0',
      architecture: 'OMNARIS V2 Modular Intelligence Platform',
      modules: {
        orchestrator: true,
        modelRouter: true,
        mathematicalEngine: true,
        independentVerifier: true,
        isolatedKnowledgeRetrieval: true,
        authorizedToolRegistry: Array.from(v2ToolRegistry.keys()),
      },
      models: catalog.map((m) => ({
        id: m.id,
        provider: m.provider,
        roles: m.roles,
        available: m.available,
        supportsVision: m.supportsVision,
        supportsWebSearch: m.supportsWebSearch,
        estimatedLatencyMs: m.estimatedLatencyMs,
      })),
      cache: mathCache.getStats(),
      telemetry: v2Telemetry.getSummary(),
    });
  });

  // 2) Direct Deterministic Mathematical Computation & Independent Verification Endpoint
  app.post('/api/ai/v2/math', optionalAuth, (req: AuthRequest, res: Response) => {
    if (!enforceV2RateLimit(req, res)) return;
    const expression = typeof req.body?.expression === 'string' ? req.body.expression.trim() : '';
    if (!expression || expression.length > 600) {
      res.status(400).json({ error: 'Provide a valid mathematical expression (1–600 chars).' });
      return;
    }

    const cacheKey = expression.toLowerCase();
    const cached = mathCache.get(cacheKey);
    if (cached) {
      v2Telemetry.record({
        taskClass: 'math_exact',
        modelId: 'omnaris-v2-math-cache',
        promptTokens: Math.ceil(expression.length / 4),
        responseTokens: Math.ceil(cached.answerMarkdown.length / 4),
        latencyMs: 0.2,
        estimatedCostUsd: 0,
        succeeded: true,
      });
      res.json({ cached: true, result: cached });
      return;
    }

    const result = trySolveOmnarisV2Math(expression);
    if (!result) {
      res.json({
        cached: false,
        solved: false,
        message: 'Expression requires natural-language formulation or is outside deterministic symbolic scope.',
      });
      return;
    }

    mathCache.set(cacheKey, result);
    v2Telemetry.record({
      taskClass: 'math_exact',
      modelId: 'omnaris-v2-math-core',
      promptTokens: Math.ceil(expression.length / 4),
      responseTokens: Math.ceil(result.answerMarkdown.length / 4),
      latencyMs: result.latencyMs,
      estimatedCostUsd: 0,
      succeeded: result.verification.verified,
    });
    res.json({ cached: false, result });
  });

  // 3) Strictly User-Isolated Private Knowledge Search (requireAuth enforced)
  app.get('/api/ai/v2/knowledge/search', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!enforceV2RateLimit(req, res)) return;
    const uid = req.user!.uid;
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 300) : '';
    const topK = Math.min(12, Math.max(1, Number(req.query.limit) || 5));

    try {
      const rows = await db
        .select()
        .from(aiMemoryItems)
        .where(eq(aiMemoryItems.userUid, uid));

      const docs: KnowledgeDocument[] = rows
        .filter((r) => r.isActive)
        .map((r) => ({
          id: String(r.id),
          ownerUid: r.userUid,
          title: r.category ? `${r.category.toUpperCase()} Note` : 'Saved Memory',
          content: r.content,
          sourceLabel: 'User Private Memory',
          category: (r.category as KnowledgeDocument['category']) || 'preference',
          createdAt: String(r.createdAt ?? ''),
        }));

      const hits = rankUserKnowledge({
        requestingUid: uid,
        query,
        documents: docs,
        topK,
      });

      res.json({
        query,
        totalUserDocuments: docs.length,
        hits: hits.map((h) => ({
          id: h.document.id,
          title: h.document.title,
          content: h.document.content,
          attribution: h.attribution,
          score: h.score,
          matchedTerms: h.matchedTerms,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to query private knowledge store.' });
    }
  });

  // 4) Intelligence Orchestrator Endpoint (Task Classification, Routing, Math/Memory/Tools)
  app.post('/api/ai/v2/orchestrate', optionalAuth, async (req: AuthRequest, res: Response) => {
    if (!enforceV2RateLimit(req, res)) return;
    const t0 = performance.now();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > 4000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 4000 characters.' });
      return;
    }

    const plan = classifyAndPlanTask({
      prompt,
      hasImage: Boolean(req.body?.hasImage),
      hasDocument: Boolean(req.body?.hasDocument),
      requestedWebSearch: Boolean(req.body?.useWebSearch),
      historyCount: Array.isArray(req.body?.history) ? req.body.history.length : 0,
    });

    const routeDecision = routeModelForTask({
      plan,
      catalog: getLiveModelCatalog(),
      needsVision: Boolean(req.body?.hasImage),
      needsWebSearch: Boolean(req.body?.useWebSearch),
    });

    // Run deterministic V2 math + independent verification when applicable
    const mathResult = trySolveOmnarisV2Math(prompt);

    // Retrieve strictly isolated user memory if authenticated
    let retrievedMemory: Array<{ attribution: string; content: string; score: number }> = [];
    if (req.user?.uid) {
      try {
        const rows = await db
          .select()
          .from(aiMemoryItems)
          .where(eq(aiMemoryItems.userUid, req.user.uid));
        const docs: KnowledgeDocument[] = rows
          .filter((r) => r.isActive)
          .map((r) => ({
            id: String(r.id),
            ownerUid: r.userUid,
            title: r.category || 'Memory',
            content: r.content,
            sourceLabel: 'User Memory',
            category: 'preference',
            createdAt: String(r.createdAt ?? ''),
          }));
        retrievedMemory = rankUserKnowledge({
          requestingUid: req.user.uid,
          query: prompt,
          documents: docs,
          topK: 4,
        }).map((h) => ({
          attribution: h.attribution,
          content: h.document.content,
          score: h.score,
        }));
      } catch {
        retrievedMemory = [];
      }
    }

    // Optional explicit authorized tool invocation
    let toolOutcome = null;
    if (typeof req.body?.toolName === 'string' && req.body.toolName.trim()) {
      toolOutcome = await executeAuthorizedTool({
        registry: v2ToolRegistry,
        toolName: req.body.toolName.trim(),
        args: typeof req.body?.toolArgs === 'object' && req.body.toolArgs ? req.body.toolArgs : {},
        userConfirmedPermission: Boolean(req.body?.userConfirmedPermission),
      });
    }

    const latencyMs = Math.max(0.1, performance.now() - t0);
    v2Telemetry.record({
      taskClass: plan.taskClass,
      modelId: mathResult ? 'omnaris-v2-math-core' : routeDecision.primaryModel?.id ?? 'unassigned',
      promptTokens: Math.ceil(prompt.length / 4),
      responseTokens: mathResult ? Math.ceil(mathResult.answerMarkdown.length / 4) : 0,
      latencyMs,
      estimatedCostUsd: 0,
      succeeded: true,
    });

    // Never expose internal chain-of-thought; expose clean public routing & verified calculations
    res.json({
      taskClass: plan.taskClass,
      computeTier: plan.computeTier,
      selectedTools: plan.selectedTools,
      missingInfo: plan.missingInfo,
      routing: {
        primaryModel: routeDecision.primaryModel?.id ?? null,
        fallbackChain: routeDecision.fallbackChain.map((m) => m.id),
        rationale: routeDecision.rationale,
      },
      mathVerification: mathResult
        ? {
            domain: mathResult.domain,
            summary: mathResult.summary,
            answerMarkdown: mathResult.answerMarkdown,
            verification: mathResult.verification,
          }
        : null,
      attributedMemory: retrievedMemory,
      toolOutcome,
      latencyMs: Number(latencyMs.toFixed(2)),
    });
  });
}
