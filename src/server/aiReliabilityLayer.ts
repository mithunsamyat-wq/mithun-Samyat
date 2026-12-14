/**
 * OMNARIS Infrastructure Reliability, Circuit Breakers, Provider Monitoring,
 * Durable Local Persistence & User Backup/Recovery Service.
 *
 * Security & Honesty Rules:
 * - Zero secrets exposed in health or backup responses.
 * - Strictly confines local persistence inside `.olymgate-data/` via path.resolve boundary check.
 * - Honestly distinguishes OlymGate-owned portable data from external API dependencies.
 */

import fs from 'fs';
import path from 'path';
import type { Express } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiMemoryItems,
  aiUsageLogs,
  connections,
  innovationProjects,
  portfolioEntries,
  users,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isServerGeminiConfigured } from './geminiClient.ts';
import { getTtsReliabilityStats } from './geminiService.ts';
import { isSafeExternalUrl } from '../utils/ecosystemRules.ts';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface ProviderCircuitSnapshot {
  providerId: string;
  state: CircuitState;
  consecutiveFailures: number;
  totalCalls: number;
  totalFailures: number;
  lastLatencyMs: number;
  lastError: string | null;
  openedAt: string | null;
  cooldownRemainingMs: number;
}

export class ProviderCircuitBreaker {
  readonly providerId: string;
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private totalCalls = 0;
  private totalFailures = 0;
  private lastLatencyMs = 0;
  private lastError: string | null = null;
  private openedAtMs: number | null = null;

  constructor(providerId: string, failureThreshold = 3, resetTimeoutMs = 45_000) {
    this.providerId = providerId;
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
  }

  canExecute(nowMs = Date.now()): boolean {
    if (this.state === 'CLOSED') return true;
    if (this.state === 'OPEN') {
      if (this.openedAtMs !== null && nowMs - this.openedAtMs >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess(latencyMs: number): void {
    this.totalCalls += 1;
    this.consecutiveFailures = 0;
    this.state = 'CLOSED';
    this.openedAtMs = null;
    this.lastLatencyMs = Math.max(0, Math.round(latencyMs));
  }

  recordFailure(errorMessage: string, nowMs = Date.now()): void {
    this.totalCalls += 1;
    this.totalFailures += 1;
    this.consecutiveFailures += 1;
    this.lastError = errorMessage.slice(0, 220);
    if (this.consecutiveFailures >= this.failureThreshold || this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.openedAtMs = nowMs;
    }
  }

  reset(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.openedAtMs = null;
    this.lastError = null;
  }

  getSnapshot(nowMs = Date.now()): ProviderCircuitSnapshot {
    const cooldownRemainingMs =
      this.state === 'OPEN' && this.openedAtMs !== null
        ? Math.max(0, this.resetTimeoutMs - (nowMs - this.openedAtMs))
        : 0;
    return {
      providerId: this.providerId,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      totalCalls: this.totalCalls,
      totalFailures: this.totalFailures,
      lastLatencyMs: this.lastLatencyMs,
      lastError: this.lastError,
      openedAt: this.openedAtMs ? new Date(this.openedAtMs).toISOString() : null,
      cooldownRemainingMs,
    };
  }
}

const BREAKERS = new Map<string, ProviderCircuitBreaker>([
  ['gemini', new ProviderCircuitBreaker('gemini', 4, 45_000)],
  ['gemini-tts', new ProviderCircuitBreaker('gemini-tts', 3, 50_000)],
  ['openai', new ProviderCircuitBreaker('openai', 3, 60_000)],
  ['anthropic', new ProviderCircuitBreaker('anthropic', 3, 60_000)],
  ['local-llm', new ProviderCircuitBreaker('local-llm', 2, 30_000)],
]);

export function getProviderBreaker(providerId: string): ProviderCircuitBreaker {
  let breaker = BREAKERS.get(providerId);
  if (!breaker) {
    breaker = new ProviderCircuitBreaker(providerId);
    BREAKERS.set(providerId, breaker);
  }
  return breaker;
}

// --- Safe Confined Local Durable Store (.olymgate-data/) ---

const DATA_ROOT = path.resolve(process.cwd(), '.olymgate-data');

function resolveConfinedDataFile(fileName: string): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeName) throw new Error('Invalid storage file name.');
  const target = path.resolve(DATA_ROOT, safeName);
  if (!target.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Blocked path traversal outside .olymgate-data.');
  }
  return target;
}

export function readDurableJson<T>(fileName: string, fallback: T): T {
  try {
    const filePath = resolveConfinedDataFile(fileName);
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeDurableJson(fileName: string, payload: unknown): boolean {
  try {
    if (!fs.existsSync(DATA_ROOT)) {
      fs.mkdirSync(DATA_ROOT, { recursive: true });
    }
    const filePath = resolveConfinedDataFile(fileName);
    const tmpPath = resolveConfinedDataFile(`${fileName}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}

// --- Configurable Provider & Dependency Inventory (Honest Status, Zero Secrets) ---

export function getConfigurableProviderMatrix() {
  const localLlmUrl = (process.env.LOCAL_LLM_BASE_URL || process.env.OLLAMA_BASE_URL || '').trim();
  const customUrl = (process.env.CUSTOM_LLM_BASE_URL || '').trim();

  return [
    {
      id: 'gemini',
      name: 'Google Gemini API',
      kind: 'external_cloud',
      configured: isServerGeminiConfigured(),
      role: 'primary_llm_and_voice',
      circuit: getProviderBreaker('gemini').getSnapshot(),
    },
    {
      id: 'openai',
      name: 'OpenAI API',
      kind: 'external_cloud',
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      role: 'optional_secondary_llm',
      circuit: getProviderBreaker('openai').getSnapshot(),
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude API',
      kind: 'external_cloud',
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      role: 'optional_secondary_llm',
      circuit: getProviderBreaker('anthropic').getSnapshot(),
    },
    {
      id: 'perplexity',
      name: 'Perplexity API',
      kind: 'external_cloud',
      configured: Boolean(process.env.PERPLEXITY_API_KEY?.trim()),
      role: 'optional_web_llm',
      circuit: getProviderBreaker('perplexity').getSnapshot(),
    },
    {
      id: 'sarvam',
      name: 'Sarvam Indian Language API',
      kind: 'external_cloud',
      configured: Boolean(process.env.SARVAM_API_KEY?.trim()),
      role: 'optional_indic_llm',
      circuit: getProviderBreaker('sarvam').getSnapshot(),
    },
    {
      id: 'local-llm',
      name: 'Self-Hosted / Local OpenAI-Compatible LLM (Ollama / vLLM / LM Studio)',
      kind: 'self_hosted_portable',
      configured: Boolean(
        (localLlmUrl && isSafeExternalUrl(localLlmUrl)) ||
          (customUrl && isSafeExternalUrl(customUrl))
      ),
      role: 'independent_fallback_llm',
      circuit: getProviderBreaker('local-llm').getSnapshot(),
    },
  ];
}

export interface PortableUserBackupBundle {
  schemaVersion: 'olymgate-backup-v1';
  exportedAt: string;
  ownerUid: string;
  storageIndependence: {
    ownedByUser: string[];
    externalServicesCurrentlyUsed: string[];
  };
  profile: Record<string, unknown> | null;
  aiMemories: Array<Record<string, unknown>>;
  portfolioEntries: Array<Record<string, unknown>>;
  innovationProjects: Array<Record<string, unknown>>;
  connections: Array<Record<string, unknown>>;
  voiceProfiles: Array<Record<string, unknown>>;
}

export function validateBackupBundle(raw: unknown): {
  valid: boolean;
  errors: string[];
  counts: {
    memories: number;
    portfolioEntries: number;
    projects: number;
    connections: number;
    voiceProfiles: number;
  };
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      errors: ['Backup payload must be a JSON object.'],
      counts: { memories: 0, portfolioEntries: 0, projects: 0, connections: 0, voiceProfiles: 0 },
    };
  }
  const obj = raw as Partial<PortableUserBackupBundle>;
  if (obj.schemaVersion !== 'olymgate-backup-v1') {
    errors.push('Unsupported or missing schemaVersion (expected olymgate-backup-v1).');
  }
  if (!obj.ownerUid || typeof obj.ownerUid !== 'string') {
    errors.push('Missing ownerUid.');
  }
  if (!Array.isArray(obj.aiMemories)) errors.push('aiMemories must be an array.');
  if (!Array.isArray(obj.portfolioEntries)) errors.push('portfolioEntries must be an array.');
  if (!Array.isArray(obj.innovationProjects)) errors.push('innovationProjects must be an array.');

  return {
    valid: errors.length === 0,
    errors,
    counts: {
      memories: Array.isArray(obj.aiMemories) ? obj.aiMemories.length : 0,
      portfolioEntries: Array.isArray(obj.portfolioEntries) ? obj.portfolioEntries.length : 0,
      projects: Array.isArray(obj.innovationProjects) ? obj.innovationProjects.length : 0,
      connections: Array.isArray(obj.connections) ? obj.connections.length : 0,
      voiceProfiles: Array.isArray(obj.voiceProfiles) ? obj.voiceProfiles.length : 0,
    },
  };
}

export function registerReliabilityRoutes(app: Express): void {
  // 1) Comprehensive Non-Secret Infrastructure & Provider Reliability Diagnostics
  app.get('/api/health/reliability', optionalAuth, async (_req: AuthRequest, res) => {
    let dbHealthy = false;
    let recentUsageCount = 0;
    try {
      const recent = await db
        .select({ id: aiUsageLogs.id })
        .from(aiUsageLogs)
        .orderBy(desc(aiUsageLogs.createdAt))
        .limit(5);
      dbHealthy = true;
      recentUsageCount = recent.length;
    } catch {
      dbHealthy = false;
    }

    const providers = getConfigurableProviderMatrix();
    const activeExternal = providers
      .filter((p) => p.kind === 'external_cloud' && p.configured)
      .map((p) => p.name);

    res.json({
      status: dbHealthy && isServerGeminiConfigured() ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      database: {
        connected: dbHealthy,
        engine: 'PostgreSQL (Drizzle ORM)',
        recentAiUsageSampleCount: recentUsageCount,
      },
      voiceSystem: getTtsReliabilityStats(),
      providers,
      honestDependencyDisclosure: {
        fullySelfHosted: activeExternal.length === 0,
        activeExternalDependencies: activeExternal,
        note:
          activeExternal.length > 0
            ? 'Application data, memory, portfolios, and routing are independent of Gemini, while active LLM/Voice inference currently relies on configured external APIs.'
            : 'No external cloud AI APIs configured; local/offline mode only.',
      },
      backupAndRecovery: {
        portableExportEndpoint: '/api/account/backup',
        recoveryVerifyEndpoint: '/api/account/backup/verify',
        durableLocalStoreReady: true,
        runbookPath: 'docs/DISASTER_RECOVERY.md',
      },
    });
  });

  // 2) Authenticated Portable User Data Backup Export (Provider-Independent JSON)
  app.get('/api/account/backup', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    try {
      const [profileRows, memRows, portfolioRows, projectRows, connRows] = await Promise.all([
        db.select().from(users).where(eq(users.uid, uid)).limit(1),
        db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
        db.select().from(portfolioEntries).where(eq(portfolioEntries.userUid, uid)),
        db.select().from(innovationProjects).where(eq(innovationProjects.creatorUid, uid)),
        db.select().from(connections).where(eq(connections.requesterUid, uid)),
      ]);

      const storedVoices = readDurableJson<Record<string, Array<Record<string, unknown>>>>(
        'voice-profiles.json',
        {}
      );
      const userVoices = storedVoices[uid] ?? [];

      const bundle: PortableUserBackupBundle = {
        schemaVersion: 'olymgate-backup-v1',
        exportedAt: new Date().toISOString(),
        ownerUid: uid,
        storageIndependence: {
          ownedByUser: [
            'profile',
            'aiMemories',
            'portfolioEntries',
            'innovationProjects',
            'connections',
            'voiceProfiles',
          ],
          externalServicesCurrentlyUsed: getConfigurableProviderMatrix()
            .filter((p) => p.configured && p.kind === 'external_cloud')
            .map((p) => p.name),
        },
        profile: profileRows[0] ? { ...profileRows[0] } : null,
        aiMemories: memRows.map((m) => ({ ...m })),
        portfolioEntries: portfolioRows.map((p) => ({ ...p })),
        innovationProjects: projectRows.map((p) => ({ ...p })),
        connections: connRows.map((c) => ({ ...c })),
        voiceProfiles: userVoices,
      };

      res.json(bundle);
    } catch {
      res.status(500).json({ error: 'Unable to generate account backup right now.' });
    }
  });

  // 3) Authenticated Backup Integrity & Recovery Verification Test
  app.post('/api/account/backup/verify', requireAuth, (req: AuthRequest, res) => {
    const check = validateBackupBundle(req.body);
    if (!check.valid) {
      return res.status(400).json({
        verified: false,
        errors: check.errors,
        counts: check.counts,
      });
    }
    const bundleOwner = (req.body as PortableUserBackupBundle).ownerUid;
    if (bundleOwner !== req.user!.uid) {
      return res.status(403).json({
        verified: false,
        errors: ['Backup ownerUid does not match the signed-in account.'],
      });
    }
    return res.json({
      verified: true,
      ownerUid: req.user!.uid,
      counts: check.counts,
      checkedAt: new Date().toISOString(),
    });
  });
}
