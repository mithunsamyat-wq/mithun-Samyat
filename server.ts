import 'dotenv/config';
import { createServer as createHttpServer } from 'http';
import express from 'express';
import path from 'path';
import { and, eq, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { resolveCanonicalVoiceId, safeTrim } from './src/utils/liveVoiceIdentity.ts';
import { planVocalIntelligence } from './src/utils/omnarisVocalIntelligenceEngine.ts';
import { planEmotionalIntelligence } from './src/utils/omnarisEmotionalIntelligenceEngine.ts';
import { normalizeTextForSpeech } from './src/utils/speechTextNormalizer.ts';
import { buildEmotionAudioControl } from './src/utils/emotionAudioController.ts';
import {
  actionApplications,
  aiMemoryItems,
  aiUsageLogs,
  communities,
  connections,
  innovationProjects,
  knowledgeResources,
  marketplaceListings,
  mentorships,
  messages,
  moderationReports,
  notifications,
  opportunities,
  serviceOrders,
  skillExchanges,
  users,
  virtualLabRuns,
} from './src/db/schema.ts';
import {
  buildEphemeralGuestProfile,
  ensureSeeded,
  EPHEMERAL_GUEST_UID,
  getAllWorkspaceData,
  getOrCreateUserProfile,
} from './src/db/repository.ts';
import {
  ADMIN_EMAIL,
  type AuthRequest,
  OTP_SESSION_COOKIE_NAME,
  extractSessionCookieToken,
  optionalAuth,
  requireAuth,
} from './src/middleware/auth.ts';
import {
  extractRetryAfterMs,
  getConnectedModels,
  runOlymGateAI,
  streamSpeechPcmChunks,
  synthesizeSpeech,
  transcribeAudioBase64,
  TtsRateLimitError,
} from './src/server/geminiService.ts';
import { normalizeCompanionVibe } from './src/utils/omnarisEmotionEngine.ts';
import { classifyAiError } from './src/utils/aiErrorClassifier.ts';
import {
  getAvailableTextModels,
  getProviderRegistryStatus,
  runSplitModelComparison,
} from './src/server/aiProviders.ts';
import {
  getOrchestrationHistory,
  getOrchestrationJobById,
  startOrchestrationJob,
} from './src/server/aiOrchestrator.ts';
import {
  SPECIALIZED_AI_WORKFORCE,
  type WorkspaceAiMode,
} from './src/utils/aiOrchestratorRules.ts';
import {
  type AgeGroupTier,
  canSendDirectMessage,
  deriveAgeTierFromAge,
  isEligibleForOpportunity,
  isSafeExternalUrl,
  type OtpChannel,
  rankUniversalSearch,
  requiresGuardianConsent,
  type SearchableItem,
  validateActionConsent,
} from './src/utils/ecosystemRules.ts';
import {
  createOtpSessionToken,
  issueOtpChallenge,
  revokeOtpSessionToken,
  verifyOtpChallenge,
} from './src/server/otpAuthService.ts';
import {
  runLiveVoiceTurn,
  runLiveVoiceTurnStream,
  runOmniGenParallel,
} from './src/server/omniGenService.ts';
import { AiPipelineError } from './src/server/multiProviderEngine.ts';
import type { CreationMode, SavedContact } from './src/utils/olymgateAiConfig.ts';
import {
  buildMissionBlueprint,
  computeMissionProgressPct,
  coordinateEcosystemResponse,
  type MissionMilestone,
  type MissionRecord,
} from './src/server/invisibleIntelligence.ts';
import { buildPublicShareProfile, isSeedOrGuestUid } from './src/utils/privacyIsolationRules.ts';
import { normalizeOmnarisModelChoice } from './src/utils/omnarisModelRules.ts';
import { inferDocumentMimeType } from './src/utils/superIntelligenceRules.ts';
import {
  evaluateDigitalSkillBadges,
  type PersistedBadgeGrant,
  type SkillBadgeEvaluationResult,
  type TimelineTaskItem,
} from './src/utils/skillBadgesRules.ts';
import {
  runAutonomousDeepResearch,
  runCalibratedDecisionEvaluation,
  runSemanticEmbeddingSearch,
  type SemanticSearchCandidateItem,
} from './src/server/superIntelligenceService.ts';
import { attachLiveVoiceWebSocket } from './src/server/liveVoiceBridge.ts';
import { attachNexusWebSocket } from './src/server/nexusRealtime.ts';
import { registerNexusRoutes } from './src/server/nexusRoutes.ts';
import { registerPlatformExpansionRoutes } from './src/server/platformExpansionRoutes.ts';
import { registerAiTutoringRoutes } from './src/server/aiTutoringRoutes.ts';
import { attachStudyRoomWebSocket } from './src/server/studyRoomRealtime.ts';
import { registerStudyRoomRoutes } from './src/server/studyRoomRoutes.ts';
import { registerOmnarisV2Routes } from './src/server/omnarisV2Routes.ts';
import {
  getStoredVoiceProfileForUser,
  registerVoiceStudioRoutes,
  resolveVoiceOwnerUid,
} from './src/server/voiceStudioRoutes.ts';
import {
  buildSpeechExpressionPlan,
  type VoiceExpressionSettings,
  type VoiceExpressionType,
} from './src/utils/voiceExpressionEngine.ts';
import type { OpportunityRecord, UserProfile } from './src/types/olymgate.ts';
import { trySolveVerifiedPrompt } from './src/utils/omnarisMathEngine.ts';
import { trySolveOmnarisV2Math } from './src/utils/omnarisV2Math.ts';
import { withMillisecondBudget } from './src/utils/parallelExecutionRules.ts';
import { SlidingWindowRateLimiter } from './src/utils/omnarisV2Memory.ts';
import { registerLiveNewsRoutes } from './src/server/liveNewsService.ts';
import { registerOlymGateControlRoutes } from './src/server/olymgateControlRoutes.ts';
import { registerReliabilityRoutes } from './src/server/aiReliabilityLayer.ts';

const PORT = Number(process.env.PORT) || 3000;
const VOICE_TTS_RATE_LIMITER = new SlidingWindowRateLimiter(36, 60_000);
const LIVE_VOICE_TURN_RATE_LIMITER = new SlidingWindowRateLimiter(24, 60_000);

interface CachedUserAiContext {
  userContext?: {
    fullName: string;
    careerGoal?: string;
    skills: string[];
    interests: string[];
  };
  memoryItems: string[];
  expiresAt: number;
}

const USER_AI_CONTEXT_CACHE = new Map<string, CachedUserAiContext>();
const USER_AI_CONTEXT_TTL_MS = 60_000;

async function resolveFastUserAiContext(
  uid: string | undefined,
  skipDbLookup: boolean
): Promise<{
  userContext?: CachedUserAiContext['userContext'];
  memoryItems: string[];
}> {
  if (!uid || skipDbLookup) {
    return { userContext: undefined, memoryItems: [] };
  }
  const now = Date.now();
  const cached = USER_AI_CONTEXT_CACHE.get(uid);
  if (cached && cached.expiresAt > now) {
    return { userContext: cached.userContext, memoryItems: cached.memoryItems };
  }

  const dbFetch = Promise.all([
    db.select().from(users).where(eq(users.uid, uid)).limit(1),
    db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
  ])
    .then(([profileRows, memories]) => {
      const userRow = profileRows[0];
      const resolved: CachedUserAiContext = {
        userContext: userRow
          ? {
              fullName: userRow.fullName,
              careerGoal: userRow.qualifications || undefined,
              skills: userRow.skillsToTeach || [],
              interests: userRow.interests || [],
            }
          : undefined,
        memoryItems: memories.filter((m) => m.isActive).map((m) => m.content),
        expiresAt: Date.now() + USER_AI_CONTEXT_TTL_MS,
      };
      if (USER_AI_CONTEXT_CACHE.size >= 200) {
        const oldestKey = USER_AI_CONTEXT_CACHE.keys().next().value;
        if (oldestKey) USER_AI_CONTEXT_CACHE.delete(oldestKey);
      }
      USER_AI_CONTEXT_CACHE.set(uid, resolved);
      return { userContext: resolved.userContext, memoryItems: resolved.memoryItems };
    })
    .catch(() => ({ userContext: undefined, memoryItems: [] }));

  // Never let a cold DB query block AI token generation past 120ms
  return withMillisecondBudget(dbFetch, 120, { userContext: undefined, memoryItems: [] });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Prevent browser, proxy, or CDN caching of user-specific API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Authorization');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'OlymGate Ecosystem API',
      aiConfigured: Boolean((process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim()),
    });
  });

  const buildSessionCookieHeader = (tokenValue: string, maxAgeSec: number): string => {
    const encoded = encodeURIComponent(tokenValue);
    return `${OTP_SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`;
  };

  // Explicit server-side session revocation on sign-out
  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      revokeOtpSessionToken(token);
    }
    const cookieToken = extractSessionCookieToken(req);
    if (cookieToken) {
      revokeOtpSessionToken(cookieToken);
    }
    res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0));
    res.json({ signedOut: true });
  });

  // Phone or Gmail/Email OTP Authentication — Request 6-digit OTP
  app.post('/api/auth/otp/request', async (req, res) => {
    try {
      const channel: OtpChannel = req.body?.channel === 'email' ? 'email' : 'phone';
      const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier : '';
      const result = await issueOtpChallenge({ identifier, channel });
      res.status(201).json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to send OTP verification code.';
      res.status(400).json({ error: msg });
    }
  });

  // Phone or Gmail/Email OTP Authentication — Verify 6-digit OTP & issue signed Bearer + HttpOnly session
  app.post('/api/auth/otp/verify', async (req, res) => {
    try {
      const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const verified = await verifyOtpChallenge({ challengeId, code });

      const profile = await getOrCreateUserProfile({
        uid: verified.uid,
        email: verified.email,
        phoneNumber: verified.phoneNumber,
      });

      const token = createOtpSessionToken({
        uid: profile.uid,
        email: profile.email,
        phoneNumber: profile.phoneNumber,
        name: profile.fullName,
      });

      res.setHeader('Set-Cookie', buildSessionCookieHeader(token, 24 * 60 * 60));
      res.json({ token, profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'OTP verification failed.';
      res.status(400).json({ error: msg });
    }
  });

  // Forgot Password / Account Recovery via 6-digit OTP
  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const channel: OtpChannel = req.body?.channel === 'phone' ? 'phone' : 'email';
      const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier : '';
      const result = await issueOtpChallenge({ identifier, channel });
      res.status(201).json({
        ...result,
        message: 'Recovery code ready. Enter the 6-digit code below to sign back into your account.',
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to start account recovery.';
      res.status(400).json({ error: msg });
    }
  });

  // Bootstrap workspace state (strictly isolated per authenticated account; ephemeral for unauthenticated visitors)
  app.get('/api/bootstrap', optionalAuth, async (req: AuthRequest, res) => {
    const loadPayload = async () => {
      await ensureSeeded();
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : EPHEMERAL_GUEST_UID;

      const profile = isAuthenticated
        ? await getOrCreateUserProfile({
            uid,
            email: req.user?.email ?? '',
            displayName: req.user?.name,
            phoneNumber: req.user?.phoneNumber ?? null,
          })
        : buildEphemeralGuestProfile();

      const data = await getAllWorkspaceData(uid);
      return {
        isAuthenticated,
        isAdmin:
          isAuthenticated &&
          (profile.role === 'admin' ||
            profile.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()),
        profile,
        connectedModels: getConnectedModels(),
        providerStatus: getProviderRegistryStatus(),
        paymentsEnabled: false,
        ...data,
      };
    };

    try {
      const payload = await loadPayload();
      res.json(payload);
    } catch (firstErr) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 450));
        const payload = await loadPayload();
        res.json(payload);
      } catch (error) {
        console.error('Bootstrap error:', error ?? firstErr);
        res.status(500).json({ error: 'Unable to load workspace data. Please retry.' });
      }
    }
  });

  // Profile, "Who Are You?" Onboarding & Editable Brand Identity update (authenticated accounts only)
  app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body ?? {};

      const currentRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      if (currentRows.length === 0) {
        return res.status(404).json({ error: 'Profile not found.' });
      }
      const current = currentRows[0];

      let nextAge = current.age;
      let requestedAgeTier = (body.ageTier ?? current.ageTier) as AgeGroupTier;

      if (body.age !== undefined && body.age !== null && body.age !== '') {
        const parsedAge = Number(body.age);
        if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
          return res.status(400).json({ error: 'Please enter a valid age between 1 and 120.' });
        }
        nextAge = parsedAge;
        requestedAgeTier = deriveAgeTierFromAge(parsedAge);
      }

      const guardianEmail =
        typeof body.guardianEmail === 'string' ? body.guardianEmail.trim() : current.guardianEmail;
      const guardianConsentVerified =
        requestedAgeTier === 'adult_18_plus'
          ? true
          : Boolean(
              body.guardianConsentVerified ??
                (guardianEmail ? true : current.guardianConsentVerified)
            );

      if (requiresGuardianConsent(requestedAgeTier) && !guardianConsentVerified && !guardianEmail) {
        return res.status(400).json({
          error: 'Parent or guardian approval is required for users under 18.',
        });
      }

      // Prevent unauthorized self-promotion to admin
      const allowedPublicRoles = new Set([
        'student',
        'general_user',
        'mentor',
        'expert',
        'skill_provider',
        'seller',
        'service_provider',
        'delivery_partner',
        'organisation',
      ]);
      const nextRole =
        current.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() && body.role === 'admin'
          ? 'admin'
          : allowedPublicRoles.has(body.role)
            ? body.role
            : current.role;

      const safeDataUrl = (val: unknown) => {
        if (val === null) return null;
        if (typeof val !== 'string') return undefined;
        if (val.startsWith('data:image/') || val.startsWith('https://') || val.startsWith('/')) {
          return val.slice(0, 2_000_000);
        }
        return undefined;
      };

      const customLogoUrl = safeDataUrl(body.customLogoUrl);
      const dashboardBgUrl = safeDataUrl(body.dashboardBgUrl);
      const bannerUrl = safeDataUrl(body.bannerUrl);
      const avatarUrl = safeDataUrl(body.avatarUrl);

      const nextAbout =
        typeof body.aboutDetails === 'string'
          ? body.aboutDetails.trim().slice(0, 800)
          : current.aboutDetails;
      const nextBio =
        typeof body.bio === 'string'
          ? body.bio.trim().slice(0, 500)
          : nextAbout
            ? nextAbout.slice(0, 500)
            : current.bio;

      const updated = await db
        .update(users)
        .set({
          fullName:
            typeof body.fullName === 'string' && body.fullName.trim()
              ? body.fullName.trim().slice(0, 80)
              : current.fullName,
          phoneNumber:
            typeof body.phoneNumber === 'string'
              ? body.phoneNumber.trim().slice(0, 24) || null
              : current.phoneNumber,
          age: nextAge,
          qualifications:
            typeof body.qualifications === 'string'
              ? body.qualifications.trim().slice(0, 160)
              : current.qualifications,
          aboutDetails: nextAbout,
          onboardingCompleted:
            typeof body.onboardingCompleted === 'boolean'
              ? body.onboardingCompleted
              : current.onboardingCompleted,
          bio: nextBio,
          country:
            typeof body.country === 'string' && body.country.trim()
              ? body.country.trim().slice(0, 60)
              : current.country,
          role: nextRole,
          ageTier: requestedAgeTier,
          guardianEmail: guardianEmail || null,
          guardianConsentVerified,
          learningLevel: ['beginner', 'intermediate', 'advanced'].includes(body.learningLevel)
            ? body.learningLevel
            : current.learningLevel,
          interests: Array.isArray(body.interests)
            ? body.interests.map(String).filter(Boolean).slice(0, 15)
            : current.interests,
          skillsToTeach: Array.isArray(body.skillsToTeach)
            ? body.skillsToTeach.map(String).filter(Boolean).slice(0, 15)
            : current.skillsToTeach,
          skillsToLearn: Array.isArray(body.skillsToLearn)
            ? body.skillsToLearn.map(String).filter(Boolean).slice(0, 15)
            : current.skillsToLearn,
          themePreset:
            typeof body.themePreset === 'string'
              ? body.themePreset.slice(0, 200)
              : current.themePreset,
          allowDirectMessages:
            typeof body.allowDirectMessages === 'boolean'
              ? body.allowDirectMessages
              : current.allowDirectMessages,
          ...(customLogoUrl !== undefined ? { customLogoUrl } : {}),
          ...(dashboardBgUrl !== undefined ? { dashboardBgUrl } : {}),
          ...(bannerUrl !== undefined ? { bannerUrl } : {}),
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning();

      res.json({ profile: updated[0] });
    } catch (error) {
      console.error('Profile update failed:', error);
      res.status(500).json({ error: 'Could not update profile.' });
    }
  });

  // AI Memory CRUD (authenticated owner only)
  app.post('/api/ai/memory', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      const category = ['learning_goal', 'subject', 'project', 'preference'].includes(
        req.body?.category
      )
        ? req.body.category
        : 'learning_goal';

      if (!content) {
        return res.status(400).json({ error: 'Memory content cannot be empty.' });
      }

      const [created] = await db
        .insert(aiMemoryItems)
        .values({ userUid: uid, category, content: content.slice(0, 400) })
        .returning();

      res.status(201).json({ item: created });
    } catch (error) {
      console.error('AI memory insert failed:', error);
      res.status(500).json({ error: 'Failed to save AI memory item.' });
    }
  });

  app.delete('/api/ai/memory/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: 'Invalid memory ID.' });
      }
      await db
        .delete(aiMemoryItems)
        .where(and(eq(aiMemoryItems.id, id), eq(aiMemoryItems.userUid, uid)));
      res.json({ deletedId: id });
    } catch (error) {
      console.error('AI memory delete failed:', error);
      res.status(500).json({ error: 'Failed to delete AI memory item.' });
    }
  });

  // OlymGate AI Engine — Single model chat / Clarity / Study / Idea / Career / Voice
  app.post('/api/ai/chat', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : undefined;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'clarity';
      const learningLevel =
        typeof req.body?.learningLevel === 'string' ? req.body.learningLevel : 'intermediate';
      const modelId = typeof req.body?.modelId === 'string' ? req.body.modelId : undefined;
      const documentText =
        typeof req.body?.documentText === 'string' ? req.body.documentText : undefined;
      const language = typeof req.body?.language === 'string' ? req.body.language : 'English';

      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a prompt or question.' });
      }

      const memories = uid
        ? await db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid))
        : [];

      const result = await runOlymGateAI({
        userUid: uid,
        prompt,
        mode,
        learningLevel,
        modelId,
        documentText,
        language,
        memoryItems: memories.filter((m) => m.isActive).map((m) => `[${m.category}] ${m.content}`),
      });

      const log = uid
        ? (
            await db
              .insert(aiUsageLogs)
              .values({
                userUid: uid,
                modelId: result.modelId,
                mode,
                promptTokens: result.promptTokens,
                responseTokens: result.responseTokens,
                latencyMs: result.latencyMs,
                cached: result.cached,
              })
              .returning()
          )[0]
        : null;

      res.json({ ...result, usageLog: log });
    } catch (error: unknown) {
      console.error('AI chat error:', error);
      const message =
        error instanceof Error ? error.message : 'AI service temporarily unavailable.';
      res.status(500).json({ error: message });
    }
  });

  // Persistent OlymGate Chat History CRUD (strictly isolated per authenticated account — never shared across guests)
  const CHAT_CHANNEL_TYPE = 'olymgate_chat_thread';

  app.get('/api/chats', optionalAuth, async (req: AuthRequest, res) => {
    try {
      if (req.isGuest || !req.user?.uid) {
        return res.json({ threads: [] });
      }
      const uid = req.user.uid;
      const rows = await db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, CHAT_CHANNEL_TYPE), eq(messages.senderUid, uid)));

      const threadMap = new Map<
        string,
        { threadId: string; title: string; preview: string; messageCount: number; updatedAt: string }
      >();

      for (const row of rows) {
        let parsed: { threadTitle?: string; text?: string } = {};
        try {
          parsed = JSON.parse(row.content);
        } catch {
          parsed = { text: row.content };
        }
        const existing = threadMap.get(row.channelId);
        const ts = row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString();
        if (!existing) {
          threadMap.set(row.channelId, {
            threadId: row.channelId,
            title: parsed.threadTitle || (parsed.text || 'New Chat').slice(0, 48),
            preview: (parsed.text || '').slice(0, 100),
            messageCount: 1,
            updatedAt: ts,
          });
        } else {
          existing.messageCount += 1;
          if (parsed.threadTitle) existing.title = parsed.threadTitle;
          if (ts >= existing.updatedAt) {
            existing.updatedAt = ts;
            existing.preview = (parsed.text || existing.preview).slice(0, 100);
          }
        }
      }

      const threads = Array.from(threadMap.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      res.json({ threads });
    } catch (error) {
      console.error('List chats failed:', error);
      res.status(500).json({ error: 'Unable to load chat history.' });
    }
  });

  app.get('/api/chats/:threadId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const threadId = String(req.params.threadId || '').trim();
      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.channelType, CHAT_CHANNEL_TYPE),
            eq(messages.senderUid, uid),
            eq(messages.channelId, threadId)
          )
        );

      const turns = rows
        .sort((a, b) => a.id - b.id)
        .map((row) => {
          try {
            const parsed = JSON.parse(row.content);
            return {
              id: parsed.id || `msg-${row.id}`,
              role: row.senderName === 'user' ? 'user' : 'assistant',
              text: parsed.text || '',
              mode: parsed.mode,
              modelLabel: parsed.result?.modelLabel,
              attachmentName: parsed.attachmentName,
              result: parsed.result,
              createdAt: row.createdAt
                ? new Date(row.createdAt).toISOString()
                : new Date().toISOString(),
            };
          } catch {
            return {
              id: `msg-${row.id}`,
              role: row.senderName === 'user' ? 'user' : 'assistant',
              text: row.content,
              createdAt: new Date().toISOString(),
            };
          }
        });

      res.json({ threadId, turns });
    } catch (error) {
      console.error('Load chat thread failed:', error);
      res.status(500).json({ error: 'Unable to open chat thread.' });
    }
  });

  app.patch('/api/chats/:threadId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const threadId = String(req.params.threadId || '').trim();
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 72) : '';
      if (!title) {
        return res.status(400).json({ error: 'Title cannot be empty.' });
      }
      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.channelType, CHAT_CHANNEL_TYPE),
            eq(messages.senderUid, uid),
            eq(messages.channelId, threadId)
          )
        );
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row.content);
          parsed.threadTitle = title;
          await db
            .update(messages)
            .set({ content: JSON.stringify(parsed) })
            .where(and(eq(messages.id, row.id), eq(messages.senderUid, uid)));
        } catch {
          // ignore legacy plain rows
        }
      }
      res.json({ threadId, title });
    } catch (error) {
      console.error('Rename chat failed:', error);
      res.status(500).json({ error: 'Unable to rename chat.' });
    }
  });

  app.delete('/api/chats/:threadId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const threadId = String(req.params.threadId || '').trim();
      await db
        .delete(messages)
        .where(
          and(
            eq(messages.channelType, CHAT_CHANNEL_TYPE),
            eq(messages.senderUid, uid),
            eq(messages.channelId, threadId)
          )
        );
      res.json({ deletedThreadId: threadId });
    } catch (error) {
      console.error('Delete chat failed:', error);
      res.status(500).json({ error: 'Unable to delete chat.' });
    }
  });

  app.delete('/api/chats', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await db
        .delete(messages)
        .where(and(eq(messages.channelType, CHAT_CHANNEL_TYPE), eq(messages.senderUid, uid)));
      res.json({ cleared: true });
    } catch (error) {
      console.error('Clear chats failed:', error);
      res.status(500).json({ error: 'Unable to clear chat history.' });
    }
  });

  // Invisible Intelligence Coordination Engine (Section 3 & Unified AI Command Centre)
  app.post('/api/ai/coordinate', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : EPHEMERAL_GUEST_UID;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        return res.status(400).json({ error: 'Prompt is required.' });
      }
      const profile = isAuthenticated
        ? await getOrCreateUserProfile({
            uid,
            email: req.user?.email ?? '',
            displayName: req.user?.name,
            phoneNumber: req.user?.phoneNumber ?? null,
          })
        : buildEphemeralGuestProfile();
      const workspace = await getAllWorkspaceData(uid);
      const bundle = coordinateEcosystemResponse({
        prompt,
        profile: profile as unknown as UserProfile,
        users: workspace.users as unknown as UserProfile[],
        resources: workspace.knowledgeResources,
        opportunities: workspace.opportunities as unknown as OpportunityRecord[],
        mentors: workspace.mentorships,
        projects: workspace.projects,
      });
      res.json({ coordination: bundle, ...bundle });
    } catch (error) {
      console.error('Ecosystem coordination failed:', error);
      res.status(500).json({ error: 'Unable to coordinate ecosystem context right now.' });
    }
  });

  // Persistent Missions — Problem to Achievement Engine (strictly per authenticated owner)
  const MISSION_CHANNEL_TYPE = 'olymgate_mission';

  app.get('/api/missions', optionalAuth, async (req: AuthRequest, res) => {
    try {
      if (req.isGuest || !req.user?.uid) {
        return res.json({ missions: [] });
      }
      const uid = req.user.uid;
      const rows = await db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, MISSION_CHANNEL_TYPE), eq(messages.senderUid, uid)));

      const parsedMissions: MissionRecord[] = [];
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row.content) as MissionRecord;
          if (parsed && parsed.id) {
            parsedMissions.push(parsed);
          }
        } catch {
          // skip malformed rows
        }
      }
      parsedMissions.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ missions: parsedMissions });
    } catch (error) {
      console.error('List missions failed:', error);
      res.status(500).json({ error: 'Unable to load missions.' });
    }
  });

  app.post('/api/missions/generate', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const uid = req.user!.uid;
      const rawGoal =
        typeof req.body?.goal === 'string'
          ? req.body.goal
          : typeof req.body?.objective === 'string'
            ? req.body.objective
            : '';
      const goal = rawGoal.trim();
      const currentSituation =
        typeof req.body?.currentSituation === 'string' ? req.body.currentSituation.trim() : '';
      if (!goal) {
        return res.status(400).json({ error: 'Please describe the mission goal you want to achieve.' });
      }

      const profile = await getOrCreateUserProfile({
        uid,
        email: req.user?.email ?? '',
        displayName: req.user?.name,
        phoneNumber: req.user?.phoneNumber ?? null,
      });
      const typedProfile = profile as unknown as UserProfile;
      const workspace = await getAllWorkspaceData(uid);
      const bundle = coordinateEcosystemResponse({
        prompt: `${goal} ${currentSituation}`.trim(),
        profile: typedProfile,
        users: workspace.users as unknown as UserProfile[],
        resources: workspace.knowledgeResources,
        opportunities: workspace.opportunities as unknown as OpportunityRecord[],
        mentors: workspace.mentorships,
        projects: workspace.projects,
      });

      const learningLevel =
        typedProfile.learningLevel === 'beginner' || typedProfile.learningLevel === 'advanced'
          ? typedProfile.learningLevel
          : 'intermediate';

      // Optionally enrich the mission plan with structured AI steps (graceful deterministic fallback)
      let aiPlan:
        | {
            title?: string;
            objective?: string;
            requiredKnowledge?: string[];
            recommendedActions?: string[];
            milestones?: string[];
          }
        | undefined;
      try {
        const aiReply = await runOlymGateAI({
          mode: 'project',
          learningLevel,
          prompt: `Return ONLY valid JSON (no markdown fences) for a student mission plan with keys:
"title" (string, max 60 chars),
"objective" (string, 1 clear sentence),
"requiredKnowledge" (array of 3-4 short topics),
"recommendedActions" (array of 3-4 concrete next steps),
"milestones" (array of 5 actionable milestones in chronological order).
Student goal: "${goal}".
Current situation: "${currentSituation || 'Starting fresh'}".
Student level: ${learningLevel}.`,
        });
        const rawText = (aiReply.text || '').trim();
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed && typeof parsed === 'object') {
            aiPlan = {
              title: typeof parsed.title === 'string' ? parsed.title : undefined,
              objective: typeof parsed.objective === 'string' ? parsed.objective : undefined,
              requiredKnowledge: Array.isArray(parsed.requiredKnowledge)
                ? parsed.requiredKnowledge.filter((x: unknown): x is string => typeof x === 'string')
                : undefined,
              recommendedActions: Array.isArray(parsed.recommendedActions)
                ? parsed.recommendedActions.filter((x: unknown): x is string => typeof x === 'string')
                : undefined,
              milestones: Array.isArray(parsed.milestones)
                ? parsed.milestones.filter((x: unknown): x is string => typeof x === 'string')
                : undefined,
            };
          }
        }
      } catch {
        // Deterministic blueprint fallback handles quota/offline seamlessly
      }

      const missionId = `mission-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const mission = buildMissionBlueprint({
        id: missionId,
        goal,
        currentSituation,
        profile: typedProfile,
        bundle,
        aiPlan,
      });

      await db.insert(messages).values({
        channelType: MISSION_CHANNEL_TYPE,
        channelId: mission.id,
        senderUid: uid,
        senderName: typedProfile.fullName || 'Student',
        content: JSON.stringify(mission),
      });

      res.status(201).json({ mission });
    } catch (error) {
      console.error('Generate mission failed:', error);
      res.status(500).json({ error: 'Unable to create mission right now.' });
    }
  });

  app.patch('/api/missions/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const missionId = String(req.params.id || '').trim();
      if (!missionId) return res.status(400).json({ error: 'Mission ID required.' });

      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.channelType, MISSION_CHANNEL_TYPE),
            eq(messages.channelId, missionId),
            eq(messages.senderUid, uid)
          )
        );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Mission not found.' });
      }

      const row = rows[0];
      const existing = JSON.parse(row.content) as MissionRecord;

      const updatedMilestones: MissionMilestone[] = Array.isArray(req.body?.milestones)
        ? req.body.milestones
            .filter(
              (m: unknown): m is MissionMilestone =>
                Boolean(m) &&
                typeof m === 'object' &&
                typeof (m as { id?: string }).id === 'string' &&
                typeof (m as { title?: string }).title === 'string'
            )
            .map((m: MissionMilestone) => ({
              id: m.id,
              title: m.title.trim(),
              done: Boolean(m.done),
            }))
        : existing.milestones;

      const progressPct = computeMissionProgressPct(updatedMilestones);
      const nextStatus: 'active' | 'completed' =
        req.body?.status === 'completed' || (updatedMilestones.length > 0 && progressPct === 100)
          ? 'completed'
          : 'active';

      const updated: MissionRecord = {
        ...existing,
        milestones: updatedMilestones,
        progressPct,
        status: nextStatus,
        resultsNote:
          typeof req.body?.resultsNote === 'string' ? req.body.resultsNote : existing.resultsNote,
        updatedAt: new Date().toISOString(),
      };

      await db
        .update(messages)
        .set({ content: JSON.stringify(updated) })
        .where(and(eq(messages.id, row.id), eq(messages.senderUid, uid)));

      let newlyAwardedBadges: SkillBadgeEvaluationResult['earnedBadges'] = [];
      try {
        const badgeSync = await syncUserDigitalSkillBadges(uid);
        newlyAwardedBadges = badgeSync.newlyAwardedBadges;
      } catch (badgeErr) {
        console.warn('Badge sync after mission update failed:', badgeErr);
      }

      res.json({ mission: updated, newlyAwardedBadges });
    } catch (error) {
      console.error('Update mission failed:', error);
      res.status(500).json({ error: 'Unable to update mission.' });
    }
  });

  app.delete('/api/missions/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const missionId = String(req.params.id || '').trim();
      await db
        .delete(messages)
        .where(
          and(
            eq(messages.channelType, MISSION_CHANNEL_TYPE),
            eq(messages.channelId, missionId),
            eq(messages.senderUid, uid)
          )
        );
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete mission failed:', error);
      res.status(500).json({ error: 'Unable to delete mission.' });
    }
  });

  // Persistent Digital Skill Badges & Gemini/ChatGPT-Style Timeline Tasks (per authenticated user)
  const SKILL_BADGE_CHANNEL_TYPE = 'olymgate_skill_badge';
  const TIMELINE_TASK_CHANNEL_TYPE = 'olymgate_timeline_task';

  async function syncUserDigitalSkillBadges(uid: string): Promise<{
    evaluation: SkillBadgeEvaluationResult;
    newlyAwardedBadges: SkillBadgeEvaluationResult['earnedBadges'];
  }> {
    const [missionRows, taskRows, grantRows, userProjects, userLabRuns] = await Promise.all([
      db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, MISSION_CHANNEL_TYPE), eq(messages.senderUid, uid))),
      db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, TIMELINE_TASK_CHANNEL_TYPE), eq(messages.senderUid, uid))),
      db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, SKILL_BADGE_CHANNEL_TYPE), eq(messages.senderUid, uid))),
      db.select().from(innovationProjects).where(eq(innovationProjects.creatorUid, uid)),
      db.select().from(virtualLabRuns).where(eq(virtualLabRuns.userUid, uid)),
    ]);

    const parsedMissions: MissionRecord[] = [];
    for (const row of missionRows) {
      try {
        const parsed = JSON.parse(row.content) as MissionRecord;
        if (parsed?.id) parsedMissions.push(parsed);
      } catch {
        // skip malformed rows
      }
    }

    const parsedTasks: TimelineTaskItem[] = [];
    for (const row of taskRows) {
      try {
        const parsed = JSON.parse(row.content) as TimelineTaskItem;
        if (parsed?.id) parsedTasks.push(parsed);
      } catch {
        // skip malformed rows
      }
    }

    const existingGrants: PersistedBadgeGrant[] = [];
    for (const row of grantRows) {
      try {
        const parsed = JSON.parse(row.content) as PersistedBadgeGrant;
        if (parsed?.badgeId) existingGrants.push(parsed);
      } catch {
        // skip malformed rows
      }
    }

    const evaluation = evaluateDigitalSkillBadges({
      missions: parsedMissions,
      projects: userProjects,
      timelineTasks: parsedTasks,
      labRunsCount: userLabRuns.length,
      existingGrants,
    });

    const newlyAwardedBadges = evaluation.earnedBadges.filter((b) =>
      evaluation.newlyEarnedIds.includes(b.id)
    );

    if (newlyAwardedBadges.length > 0) {
      const [userRow] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const displayName = userRow?.fullName || 'Student';
      let xpGain = 0;

      for (const badge of newlyAwardedBadges) {
        xpGain += badge.xpReward;
        const grantPayload: PersistedBadgeGrant = {
          badgeId: badge.id,
          earnedAt: badge.earnedAt ?? new Date().toISOString(),
          triggerLabel: badge.triggerLabel ?? badge.criteriaText,
        };
        await db.insert(messages).values({
          channelType: SKILL_BADGE_CHANNEL_TYPE,
          channelId: badge.id,
          senderUid: uid,
          senderName: displayName,
          content: JSON.stringify(grantPayload),
        });
        await db.insert(notifications).values({
          userUid: uid,
          title: `Skill Badge Unlocked: ${badge.title}`,
          message: `You earned the ${badge.title} badge (${badge.triggerLabel || badge.criteriaText}) +${badge.xpReward} XP.`,
          category: 'achievement',
        });
      }

      if (userRow && xpGain > 0) {
        await db
          .update(users)
          .set({
            reputationPoints: (userRow.reputationPoints ?? 120) + xpGain,
            updatedAt: new Date(),
          })
          .where(eq(users.uid, uid));
      }
    }

    return { evaluation, newlyAwardedBadges };
  }

  app.get('/api/profile/badges', optionalAuth, async (req: AuthRequest, res) => {
    try {
      if (req.isGuest || !req.user?.uid) {
        const guestEval = evaluateDigitalSkillBadges({
          missions: [],
          projects: [],
          timelineTasks: [],
          labRunsCount: 0,
        });
        return res.json({ ...guestEval, newlyAwardedBadges: [] });
      }
      const { evaluation, newlyAwardedBadges } = await syncUserDigitalSkillBadges(req.user.uid);
      res.json({ ...evaluation, newlyAwardedBadges });
    } catch (error) {
      console.error('Load digital skill badges failed:', error);
      res.status(500).json({ error: 'Unable to load digital skill badges.' });
    }
  });

  app.get('/api/timeline-tasks', optionalAuth, async (req: AuthRequest, res) => {
    try {
      if (req.isGuest || !req.user?.uid) {
        return res.json({ tasks: [] });
      }
      const uid = req.user.uid;
      const rows = await db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, TIMELINE_TASK_CHANNEL_TYPE), eq(messages.senderUid, uid)));

      const tasks: TimelineTaskItem[] = [];
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row.content) as TimelineTaskItem;
          if (parsed?.id) tasks.push(parsed);
        } catch {
          // skip malformed
        }
      }
      tasks.sort((a, b) => `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`));
      res.json({ tasks });
    } catch (error) {
      console.error('List timeline tasks failed:', error);
      res.status(500).json({ error: 'Unable to load timeline tasks.' });
    }
  });

  app.post('/api/timeline-tasks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!title) {
        return res.status(400).json({ error: 'Task title is required.' });
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
      const todayIso = new Date().toISOString().slice(0, 10);
      const dueDate =
        typeof req.body?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate)
          ? req.body.dueDate
          : todayIso;
      const dueTime =
        typeof req.body?.dueTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.dueTime)
          ? req.body.dueTime
          : '18:00';
      const allowedCategories = new Set(['study', 'mission', 'project', 'research', 'personal']);
      const category = allowedCategories.has(req.body?.category)
        ? (req.body.category as TimelineTaskItem['category'])
        : 'study';
      const allowedPriorities = new Set(['low', 'medium', 'high']);
      const priority = allowedPriorities.has(req.body?.priority)
        ? (req.body.priority as TimelineTaskItem['priority'])
        : 'medium';

      const task: TimelineTaskItem = {
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.slice(0, 140),
        notes,
        dueDate,
        dueTime,
        category,
        priority,
        status: 'pending',
        linkedMissionId:
          typeof req.body?.linkedMissionId === 'string' ? req.body.linkedMissionId : null,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };

      const [userRow] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      await db.insert(messages).values({
        channelType: TIMELINE_TASK_CHANNEL_TYPE,
        channelId: task.id,
        senderUid: uid,
        senderName: userRow?.fullName || 'Student',
        content: JSON.stringify(task),
      });

      res.status(201).json({ task });
    } catch (error) {
      console.error('Create timeline task failed:', error);
      res.status(500).json({ error: 'Unable to create timeline task.' });
    }
  });

  app.patch('/api/timeline-tasks/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const taskId = String(req.params.id || '').trim();
      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.channelType, TIMELINE_TASK_CHANNEL_TYPE),
            eq(messages.channelId, taskId),
            eq(messages.senderUid, uid)
          )
        );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Timeline task not found.' });
      }
      const row = rows[0];
      const existing = JSON.parse(row.content) as TimelineTaskItem;
      const nextStatus: TimelineTaskItem['status'] =
        req.body?.status === 'completed' ||
        req.body?.status === 'in_progress' ||
        req.body?.status === 'pending'
          ? req.body.status
          : existing.status;

      const updated: TimelineTaskItem = {
        ...existing,
        title:
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim().slice(0, 140)
            : existing.title,
        notes:
          typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : existing.notes,
        dueDate:
          typeof req.body?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate)
            ? req.body.dueDate
            : existing.dueDate,
        dueTime:
          typeof req.body?.dueTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.dueTime)
            ? req.body.dueTime
            : existing.dueTime,
        status: nextStatus,
        completedAt:
          nextStatus === 'completed'
            ? existing.completedAt ?? new Date().toISOString()
            : null,
      };

      await db
        .update(messages)
        .set({ content: JSON.stringify(updated) })
        .where(and(eq(messages.id, row.id), eq(messages.senderUid, uid)));

      let newlyAwardedBadges: SkillBadgeEvaluationResult['earnedBadges'] = [];
      try {
        const badgeSync = await syncUserDigitalSkillBadges(uid);
        newlyAwardedBadges = badgeSync.newlyAwardedBadges;
      } catch (badgeErr) {
        console.warn('Badge sync after timeline task update failed:', badgeErr);
      }

      res.json({ task: updated, newlyAwardedBadges });
    } catch (error) {
      console.error('Update timeline task failed:', error);
      res.status(500).json({ error: 'Unable to update timeline task.' });
    }
  });

  app.delete('/api/timeline-tasks/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const taskId = String(req.params.id || '').trim();
      await db
        .delete(messages)
        .where(
          and(
            eq(messages.channelType, TIMELINE_TASK_CHANNEL_TYPE),
            eq(messages.channelId, taskId),
            eq(messages.senderUid, uid)
          )
        );
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete timeline task failed:', error);
      res.status(500).json({ error: 'Unable to delete timeline task.' });
    }
  });

  // Unified Parallel Creation & Intelligence Engine (Chat + Documents + OS Control + Doubt Solving + Image/Video/Web)
  app.post('/api/ai/omnigen', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : undefined;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const rawMode = typeof req.body?.mode === 'string' ? req.body.mode : 'smart';
      const allowedModes = new Set<CreationMode>([
        'smart',
        'all',
        'document',
        'doubt',
        'os',
        'image',
        'video',
        'web',
      ]);
      const mode: CreationMode = allowedModes.has(rawMode as CreationMode)
        ? (rawMode as CreationMode)
        : 'smart';
      const aiName = typeof req.body?.aiName === 'string' ? req.body.aiName : 'Omnaris';
      const omnarisModel = normalizeOmnarisModelChoice(req.body?.omnarisModel);
      const language = typeof req.body?.language === 'string' ? req.body.language : 'English';
      const customInstructions =
        typeof req.body?.customInstructions === 'string'
          ? req.body.customInstructions.trim().slice(0, 600)
          : undefined;
      const attachmentName =
        typeof req.body?.attachmentName === 'string'
          ? req.body.attachmentName.trim().slice(0, 120)
          : undefined;
      const attachmentText =
        typeof req.body?.attachmentText === 'string'
          ? req.body.attachmentText.slice(0, 12000)
          : undefined;

      const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
        const mime =
          typeof req.body?.imageMimeType === 'string'
            ? req.body.imageMimeType.trim().toLowerCase()
            : '';
        if (allowedImageMimes.has(mime)) {
          const cleaned = req.body.imageBase64.trim().replace(/^data:image\/[a-z+]+;base64,/i, '');
          if (cleaned.length <= 4_500_000) {
            imageBase64 = cleaned;
            imageMimeType = mime;
          }
        }
      }

      const history = Array.isArray(req.body?.history)
        ? req.body.history
            .filter(
              (h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
                Boolean(h) &&
                typeof h === 'object' &&
                ((h as { role?: string }).role === 'user' ||
                  (h as { role?: string }).role === 'assistant') &&
                typeof (h as { text?: string }).text === 'string'
            )
            .slice(-8)
        : undefined;

      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a prompt or speak to OlymGate.' });
      }
      if (prompt.length > 6000) {
        return res.status(400).json({ error: 'Prompt is too long (maximum 6,000 characters).' });
      }

      const savedContacts: SavedContact[] = Array.isArray(req.body?.savedContacts)
        ? req.body.savedContacts
            .filter(
              (c: unknown): c is SavedContact =>
                Boolean(c) &&
                typeof c === 'object' &&
                typeof (c as { label?: string }).label === 'string' &&
                typeof (c as { phone?: string }).phone === 'string'
            )
            .slice(0, 50)
        : [];

      const [profileRows, memories] = uid
        ? await Promise.all([
            db.select().from(users).where(eq(users.uid, uid)).limit(1),
            db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
          ])
        : [[], []];

      const userRow = profileRows[0];
      const result = await runOmniGenParallel({
        prompt,
        mode,
        aiName,
        omnarisModel,
        language,
        customInstructions,
        attachmentName,
        attachmentText,
        imageBase64,
        imageMimeType,
        savedContacts,
        userContext: userRow
          ? {
              fullName: userRow.fullName,
              careerGoal: userRow.qualifications || undefined,
              skills: userRow.skillsToTeach || [],
              interests: userRow.interests || [],
            }
          : undefined,
        memoryItems: memories.filter((m) => m.isActive).map((m) => m.content),
        history,
      });

      const threadId =
        typeof req.body?.threadId === 'string' && req.body.threadId.trim()
          ? req.body.threadId.trim().slice(0, 80)
          : `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const threadTitle =
        typeof req.body?.threadTitle === 'string' && req.body.threadTitle.trim()
          ? req.body.threadTitle.trim().slice(0, 72)
          : prompt.replace(/\s+/g, ' ').trim().slice(0, 48);

      // Persist turns ONLY for authenticated accounts; guest chats remain strictly ephemeral
      if (uid) {
        try {
          await db.insert(messages).values([
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'user',
              content: JSON.stringify({
                id: `u-${Date.now()}`,
                threadTitle,
                text: prompt,
                mode,
                attachmentName,
              }),
            },
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'assistant',
              content: JSON.stringify({
                id: result.id,
                threadTitle,
                text: result.answer,
                mode,
                result: { ...result, threadId, threadTitle },
              }),
            },
          ]);
        } catch (persistErr) {
          console.error('Chat history persistence warning:', persistErr);
        }
      }

      res.json({ ...result, threadId, threadTitle });
    } catch (error: unknown) {
      const classified = classifyAiError(
        error,
        'Unable to complete your request right now. Please try again.'
      );
      const statusCode = classified.httpStatus ?? 500;
      console.error(
        `[OMNARIS-API] error code=${classified.code} status=${statusCode} msg=${classified.message}`
      );
      res.status(statusCode).json({
        error: classified.message,
        errorCode: classified.code,
        statusCode,
        retryable: classified.retryable,
      });
    }
  });

  // Streaming SSE Chat + Invisible Parallel OS/Document/Call/Visuals Engine
  app.post('/api/ai/omnigen/stream', optionalAuth, async (req: AuthRequest, res) => {
    const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
    const uid = isAuthenticated ? req.user!.uid : undefined;
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Please enter a message.' });
    }
    if (prompt.length > 6000) {
      return res.status(400).json({ error: 'Prompt is too long (maximum 6,000 characters).' });
    }

    const aiName = typeof req.body?.aiName === 'string' ? req.body.aiName : 'Omnaris';
    const omnarisModel = normalizeOmnarisModelChoice(req.body?.omnarisModel);
    const companionVibe = normalizeCompanionVibe(req.body?.companionVibe);
    const language = typeof req.body?.language === 'string' ? req.body.language : 'English';
    const customInstructions =
      typeof req.body?.customInstructions === 'string'
        ? req.body.customInstructions.trim().slice(0, 600)
        : undefined;
    const attachmentName =
      typeof req.body?.attachmentName === 'string'
        ? req.body.attachmentName.trim().slice(0, 140)
        : undefined;
    const attachmentText =
      typeof req.body?.attachmentText === 'string'
        ? req.body.attachmentText.slice(0, 14000)
        : undefined;

    const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;
    if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
      const mime =
        typeof req.body?.imageMimeType === 'string'
          ? req.body.imageMimeType.trim().toLowerCase()
          : '';
      if (allowedImageMimes.has(mime)) {
        const cleaned = req.body.imageBase64.trim().replace(/^data:image\/[a-z+]+;base64,/i, '');
        if (cleaned.length <= 6_000_000) {
          imageBase64 = cleaned;
          imageMimeType = mime;
        }
      }
    }

    // Native binary PDF / DOCX / XLSX / PPTX / Audio document support via Gemini 4 inlineData
    let documentBase64: string | undefined;
    let documentMimeType: string | undefined;
    if (typeof req.body?.documentBase64 === 'string' && req.body.documentBase64.trim()) {
      const inferred = inferDocumentMimeType(
        attachmentName || '',
        typeof req.body?.documentMimeType === 'string' ? req.body.documentMimeType : undefined
      );
      if (inferred) {
        const cleaned = req.body.documentBase64
          .trim()
          .replace(/^data:[^;]+;base64,/i, '');
        if (cleaned.length <= 16_000_000) {
          documentBase64 = cleaned;
          documentMimeType = inferred;
        }
      }
    }

    const userLocation =
      req.body?.userLocation &&
      typeof req.body.userLocation === 'object' &&
      Number.isFinite(Number(req.body.userLocation.latitude)) &&
      Number.isFinite(Number(req.body.userLocation.longitude))
        ? {
            latitude: Number(req.body.userLocation.latitude),
            longitude: Number(req.body.userLocation.longitude),
          }
        : undefined;

    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              ((h as { role?: string }).role === 'user' ||
                (h as { role?: string }).role === 'assistant') &&
              typeof (h as { text?: string }).text === 'string'
          )
          .slice(-8)
      : undefined;

    const savedContacts: SavedContact[] = Array.isArray(req.body?.savedContacts)
      ? req.body.savedContacts
          .filter(
            (c: unknown): c is SavedContact =>
              Boolean(c) &&
              typeof c === 'object' &&
              typeof (c as { label?: string }).label === 'string' &&
              typeof (c as { phone?: string }).phone === 'string'
          )
          .slice(0, 50)
      : [];

    req.setTimeout?.(0);
    res.setTimeout?.(0);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, no-transform, private');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let streamClosed = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = setInterval(() => {
      if (!streamClosed && !res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 2000);

    const stopHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    res.on('close', () => {
      stopHeartbeat();
      if (!res.writableEnded) {
        streamClosed = true;
      }
    });

    const writeEvent = (event: string, payload: unknown) => {
      if (!streamClosed && !res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const hasInlineMedia = Boolean(attachmentText || documentBase64 || imageBase64);
      const isInstantDeterministic =
        !hasInlineMedia &&
        (Boolean(trySolveVerifiedPrompt(prompt)?.instant) ||
          Boolean(trySolveOmnarisV2Math(prompt)?.solved));
      const { userContext, memoryItems } = await resolveFastUserAiContext(
        uid,
        isInstantDeterministic
      );

      const result = await runOmniGenParallel(
        {
          prompt,
          mode: 'smart',
          aiName,
          omnarisModel,
          companionVibe,
          language,
          customInstructions,
          attachmentName,
          attachmentText,
          documentBase64,
          documentMimeType,
          imageBase64,
          imageMimeType,
          userLocation,
          savedContacts,
          userContext,
          memoryItems,
          history,
        },
        (delta) => {
          writeEvent('chunk', { delta });
        },
        (meta) => {
          writeEvent('meta', meta);
        },
        () => streamClosed || res.writableEnded
      );

      if (streamClosed || res.writableEnded) {
        return;
      }

      const threadId =
        typeof req.body?.threadId === 'string' && req.body.threadId.trim()
          ? req.body.threadId.trim().slice(0, 80)
          : `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const threadTitle =
        typeof req.body?.threadTitle === 'string' && req.body.threadTitle.trim()
          ? req.body.threadTitle.trim().slice(0, 72)
          : prompt.replace(/\s+/g, ' ').trim().slice(0, 48);

      const enrichedResult = { ...result, threadId, threadTitle };

      writeEvent('done', enrichedResult);
      res.end();

      // Persist thread asynchronously so PostgreSQL I/O never delays stream completion
      if (uid) {
        void db
          .insert(messages)
          .values([
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'user',
              content: JSON.stringify({
                id: `u-${Date.now()}`,
                threadTitle,
                text: prompt,
                mode: 'smart',
                attachmentName,
              }),
            },
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'assistant',
              content: JSON.stringify({
                id: result.id,
                threadTitle,
                text: result.answer,
                mode: 'smart',
                result: enrichedResult,
              }),
            },
          ])
          .catch((persistErr) => {
            console.error('Stream chat persistence warning:', persistErr);
          });
      }
    } catch (error: unknown) {
      if (streamClosed || res.writableEnded) {
        return;
      }
      const classified = classifyAiError(error, 'Unable to complete your request right now.');
      const statusCode = classified.httpStatus ?? 500;
      console.error(
        `[OMNARIS-STREAM] error code=${classified.code} status=${statusCode} msg=${classified.message}`
      );
      writeEvent('error', {
        error: classified.message,
        errorCode: classified.code,
        statusCode,
        retryable: classified.retryable,
      });
      if (!res.writableEnded) res.end();
    } finally {
      stopHeartbeat();
    }
  });

  // Ultra-Low-Latency Live Voice Turn (ChatGPT Live Voice Mode)
  app.post('/api/ai/live-voice', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const rateKey = (!req.isGuest && req.user?.uid) || req.ip || 'anon-voice';
      const turnRate = LIVE_VOICE_TURN_RATE_LIMITER.check(rateKey);
      if (!turnRate.allowed) {
        return res.status(429).json({
          error: 'Voice requests are moving too fast. Pause a second and speak again.',
          retryAfterMs: turnRate.retryAfterMs,
        });
      }
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : undefined;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        return res.status(400).json({ error: 'Speech input is required.' });
      }
      const aiName = typeof req.body?.aiName === 'string' ? req.body.aiName : 'OlymGate';
      const language = typeof req.body?.language === 'string' ? req.body.language : 'English';
      const customInstructions =
        typeof req.body?.customInstructions === 'string'
          ? req.body.customInstructions.trim().slice(0, 400)
          : undefined;
      const history = Array.isArray(req.body?.history)
        ? req.body.history
            .filter(
              (h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
                Boolean(h) &&
                typeof h === 'object' &&
                ((h as { role?: string }).role === 'user' ||
                  (h as { role?: string }).role === 'assistant') &&
                typeof (h as { text?: string }).text === 'string'
            )
            .slice(-6)
        : undefined;
      const savedContacts: SavedContact[] = Array.isArray(req.body?.savedContacts)
        ? req.body.savedContacts
            .filter(
              (c: unknown): c is SavedContact =>
                Boolean(c) &&
                typeof c === 'object' &&
                typeof (c as { label?: string }).label === 'string' &&
                typeof (c as { phone?: string }).phone === 'string'
            )
            .slice(0, 50)
        : [];

      const [profileRows, memories] = uid
        ? await Promise.all([
            db.select().from(users).where(eq(users.uid, uid)).limit(1),
            db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
          ])
        : [[], []];
      const userRow = profileRows[0];

      const result = await runLiveVoiceTurn({
        prompt,
        mode: 'smart',
        aiName,
        language,
        customInstructions,
        savedContacts,
        userContext: userRow ? { fullName: userRow.fullName } : undefined,
        memoryItems: memories.filter((m) => m.isActive).map((m) => m.content),
        history,
      });

      const threadId =
        typeof req.body?.threadId === 'string' && req.body.threadId.trim()
          ? req.body.threadId.trim().slice(0, 80)
          : `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const threadTitle =
        typeof req.body?.threadTitle === 'string' && req.body.threadTitle.trim()
          ? req.body.threadTitle.trim().slice(0, 72)
          : `Live Voice · ${prompt.slice(0, 34)}`;

      const enriched = { ...result, threadId, threadTitle };

      if (uid) {
        try {
          await db.insert(messages).values([
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'user',
              content: JSON.stringify({
                id: `uv-${Date.now()}`,
                threadTitle,
                text: prompt,
                mode: 'smart',
              }),
            },
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'assistant',
              content: JSON.stringify({
                id: result.id,
                threadTitle,
                text: result.answer,
                mode: 'smart',
                result: enriched,
              }),
            },
          ]);
        } catch {
          // Non-blocking
        }
      }

      res.json(enriched);
    } catch (error: unknown) {
      if (error instanceof AiPipelineError) {
        console.warn(`Live voice pipeline [${error.code}]:`, error.message);
        return res.status(error.httpStatus ?? 503).json({
          error: error.message,
          errorCode: error.code,
          retryable: error.retryable,
        });
      }
      console.error('Live voice error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Live voice reply failed.',
      });
    }
  });

  // Streaming Live Voice Turn (NDJSON): emits LLM deltas immediately so TTS starts speaking sentence 1 while the rest generates
  app.post('/api/ai/live-voice/stream', optionalAuth, async (req: AuthRequest, res) => {
    const rateKey = (!req.isGuest && req.user?.uid) || req.ip || 'anon-voice-stream';
    const turnRate = LIVE_VOICE_TURN_RATE_LIMITER.check(rateKey);
    if (!turnRate.allowed) {
      return res.status(429).json({
        error: 'Voice requests are moving too fast. Pause a second and speak again.',
        retryAfterMs: turnRate.retryAfterMs,
      });
    }
    const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
    const uid = isAuthenticated ? req.user!.uid : undefined;
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Speech input is required.' });
    }
    const aiName = typeof req.body?.aiName === 'string' ? req.body.aiName : 'OlymGate';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'Auto';
    const customInstructions =
      typeof req.body?.customInstructions === 'string'
        ? req.body.customInstructions.trim().slice(0, 400)
        : undefined;
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              ((h as { role?: string }).role === 'user' ||
                (h as { role?: string }).role === 'assistant') &&
              typeof (h as { text?: string }).text === 'string'
          )
          .slice(-6)
      : undefined;
    const savedContacts: SavedContact[] = Array.isArray(req.body?.savedContacts)
      ? req.body.savedContacts
          .filter(
            (c: unknown): c is SavedContact =>
              Boolean(c) &&
              typeof c === 'object' &&
              typeof (c as { label?: string }).label === 'string' &&
              typeof (c as { phone?: string }).phone === 'string'
          )
          .slice(0, 50)
      : [];

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, no-transform, private');
    res.setHeader('X-Accel-Buffering', 'no');
    res.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) closed = true;
    });

    const writeFrame = (payload: Record<string, unknown>) => {
      if (!closed && !res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const [profileRows, memories] = uid
        ? await Promise.all([
            db.select().from(users).where(eq(users.uid, uid)).limit(1),
            db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
          ])
        : [[], []];
      const userRow = profileRows[0];

      const result = await runLiveVoiceTurnStream(
        {
          prompt,
          mode: 'smart',
          aiName,
          language,
          customInstructions,
          savedContacts,
          userContext: userRow ? { fullName: userRow.fullName } : undefined,
          memoryItems: memories.filter((m) => m.isActive).map((m) => m.content),
          history,
        },
        (delta) => {
          writeFrame({ delta });
        },
        () => closed,
        (reaction, detectedLanguage) => {
          writeFrame({ reaction, detectedLanguage });
        }
      );

      const threadId =
        typeof req.body?.threadId === 'string' && req.body.threadId.trim()
          ? req.body.threadId.trim().slice(0, 80)
          : `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const threadTitle =
        typeof req.body?.threadTitle === 'string' && req.body.threadTitle.trim()
          ? req.body.threadTitle.trim().slice(0, 72)
          : `Live Voice · ${prompt.slice(0, 34)}`;
      const enriched = { ...result, threadId, threadTitle };

      writeFrame({ done: true, result: enriched });
      if (!res.writableEnded) res.end();

      if (uid) {
        void db
          .insert(messages)
          .values([
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'user',
              content: JSON.stringify({
                id: `uv-${Date.now()}`,
                threadTitle,
                text: prompt,
                mode: 'smart',
              }),
            },
            {
              channelType: CHAT_CHANNEL_TYPE,
              channelId: threadId,
              senderUid: uid,
              senderName: 'assistant',
              content: JSON.stringify({
                id: result.id,
                threadTitle,
                text: result.answer,
                mode: 'smart',
                result: enriched,
              }),
            },
          ])
          .catch(() => {});
      }
    } catch (error: unknown) {
      const msg =
        error instanceof AiPipelineError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Live voice stream failed.';
      writeFrame({ error: msg });
      if (!res.writableEnded) res.end();
    }
  });

  // OlymGate AI Engine — Parallel multi-model split-pane comparison
  app.post('/api/ai/compare', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : undefined;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'auto';
      const learningLevel =
        req.body?.learningLevel === 'beginner' || req.body?.learningLevel === 'advanced'
          ? req.body.learningLevel
          : 'intermediate';
      const documentText =
        typeof req.body?.documentText === 'string' && req.body.documentText.trim()
          ? req.body.documentText.trim().slice(0, 12000)
          : undefined;
      const bypassCache = Boolean(req.body?.bypassCache);

      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a prompt to compare models.' });
      }
      if (prompt.length > 4000) {
        return res.status(400).json({ error: 'Prompt is too long (maximum 4,000 characters).' });
      }

      const rawModelIds = Array.isArray(req.body?.modelIds)
        ? req.body.modelIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 2)
        : undefined;

      const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;

      if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
        const rawMime =
          typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim().toLowerCase() : '';
        if (!allowedImageMimes.has(rawMime)) {
          return res.status(400).json({
            error: 'Unsupported image format. Please upload a PNG, JPG, WEBP, or GIF image.',
          });
        }
        const cleanedBase64 = req.body.imageBase64.trim().replace(/^data:image\/[a-z+]+;base64,/i, '');
        if (cleanedBase64.length > 4_500_000) {
          return res.status(400).json({ error: 'Image is too large (maximum ~3 MB).' });
        }
        imageBase64 = cleanedBase64;
        imageMimeType = rawMime;
      }

      const memories = uid
        ? await db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid))
        : [];

      const comparisons = await runSplitModelComparison({
        userUid: uid,
        prompt,
        mode,
        learningLevel,
        modelIds: rawModelIds,
        documentText,
        imageBase64,
        imageMimeType,
        bypassCache,
        memoryItems: memories.filter((m) => m.isActive).map((m) => `[${m.category}] ${m.content}`),
      });

      const logs = uid
        ? await Promise.all(
            comparisons
              .filter((c) => !c.error)
              .map((c) =>
                db
                  .insert(aiUsageLogs)
                  .values({
                    userUid: uid,
                    modelId: c.modelId,
                    mode: `${mode}_compare`,
                    promptTokens: c.promptTokens,
                    responseTokens: c.responseTokens,
                    latencyMs: c.latencyMs,
                    cached: c.cached,
                  })
                  .returning()
                  .then((r) => r[0])
              )
          )
        : [];

      res.json({
        prompt,
        mode,
        comparisons,
        usageLogs: logs,
      });
    } catch (error: unknown) {
      console.error('AI compare error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Parallel model comparison failed.',
      });
    }
  });

  // Voice AI — Gemini 3.8 Expressive TTS & Custom Authorised Voice Profile Synthesis
  app.post('/api/ai/tts', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const ttsRateKey = (!req.isGuest && req.user?.uid) || req.ip || 'anon-tts';
      const ttsRate = VOICE_TTS_RATE_LIMITER.check(ttsRateKey);
      if (!ttsRate.allowed) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil(ttsRate.retryAfterMs / 1000))));
        return res.status(429).json({
          error: 'Voice synthesis rate limit reached. Retrying shortly.',
          voiceName: resolveCanonicalVoiceId(req.body?.voiceName),
          retryable: true,
          quotaExceeded: true,
          retryAfterMs: ttsRate.retryAfterMs,
        });
      }
      const text = safeTrim(req.body?.text);
      const requestedVoice = resolveCanonicalVoiceId(req.body?.voiceName);
      const explicitStyle = typeof req.body?.style === 'string' ? req.body.style : undefined;
      const language = typeof req.body?.language === 'string' ? req.body.language : 'Auto';
      const userPrompt = typeof req.body?.userPrompt === 'string' ? req.body.userPrompt : undefined;
      const conversationContext =
        typeof req.body?.conversationContext === 'string'
          ? req.body.conversationContext.slice(0, 600)
          : undefined;
      const profileId = typeof req.body?.profileId === 'string' ? req.body.profileId : undefined;
      const toneModifier =
        req.body?.toneModifier === 'deeper' || req.body?.toneModifier === 'softer'
          ? req.body.toneModifier
          : 'normal';
      const forcedExpression =
        typeof req.body?.expression === 'string'
          ? (req.body.expression as VoiceExpressionType)
          : undefined;
      const expressionSettings =
        req.body?.expressionSettings && typeof req.body.expressionSettings === 'object'
          ? (req.body.expressionSettings as Partial<VoiceExpressionSettings>)
          : undefined;

      if (!text) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }

      const ownerUid = resolveVoiceOwnerUid(req);
      const customProfile = getStoredVoiceProfileForUser(ownerUid, profileId);
      const clientAcousticStyle = safeTrim(req.body?.acousticStyleSummary).slice(0, 240);
      const effectiveAcousticHint =
        clientAcousticStyle || customProfile?.acousticStyleSummary || undefined;

      const normalizedSpeech = normalizeTextForSpeech(text, {
        languageHint: language,
      });
      if (!normalizedSpeech.spokenText) {
        return res.status(400).json({ error: 'No speakable words remained after normalization.' });
      }

      const plan = buildSpeechExpressionPlan({
        text: normalizedSpeech.spokenText,
        userPrompt,
        conversationContext,
        language,
        settings: expressionSettings,
        forcedExpression,
        customVoiceStyleHint: effectiveAcousticHint,
      });

      const vocalPlan = planVocalIntelligence({
        prompt: userPrompt || normalizedSpeech.spokenText,
        replyText: normalizedSpeech.spokenText,
        selectedLanguage: language,
      });

      const emotionalIntelligence = planEmotionalIntelligence({
        prompt: userPrompt || normalizedSpeech.spokenText,
      });

      const effectiveVoice = resolveCanonicalVoiceId(
        customProfile?.baseVoiceName || requestedVoice,
        requestedVoice
      );
      const voiceIdentityLabel = effectiveVoice === 'Puck' ? 'Boy Voice' : 'Girl Voice';

      const emotionControl = buildEmotionAudioControl({
        expression: plan.expression,
        spokenText: normalizedSpeech.spokenText,
        voiceName: effectiveVoice,
        toneModifier,
        pronunciationHints: normalizedSpeech.pronunciationHints,
        customStyleHint: explicitStyle || effectiveAcousticHint,
        emotionalVoiceCue: emotionalIntelligence.voiceDelivery.ttsVoiceCue,
        isNeutral: expressionSettings?.speechMode === 'neutral',
      });

      const audio = await synthesizeSpeech({
        text: plan.formattedSpeechText,
        voiceName: effectiveVoice,
        style: emotionControl.ttsStylePrompt,
        model: plan.recommendedTtsModel,
        language,
        externalCloneVoiceId:
          customProfile?.provider === 'authorised_clone_provider'
            ? customProfile.externalCloneVoiceId ?? undefined
            : undefined,
      });

      res.json({
        ...audio,
        voiceName: effectiveVoice,
        voiceIdentityLabel,
        toneModifier,
        spokenText: normalizedSpeech.spokenText,
        strippedEmojisCount: normalizedSpeech.strippedEmojisCount,
        emotion: emotionControl.emotion,
        emotionLabel: emotionControl.label,
        sentencePauseMs: emotionControl.sentencePauseMs,
        styleApplied: emotionControl.ttsStylePrompt,
        expression: plan.expression,
        expressionLabel: plan.label,
        vocalBurstTag: plan.vocalBurstTag,
        vocalPlan,
        emotionalIntelligence,
        aiExpressionNotice: plan.aiExpressionNotice,
        playbackRate: plan.playbackRate,
        activeProfileName: customProfile?.name ?? null,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Speech synthesis failed.';
      if (/quota|429|RESOURCE_EXHAUSTED/i.test(message)) {
        const fallbackLang =
          typeof req.body?.language === 'string' ? req.body.language : 'Auto';
        const fallbackTone =
          req.body?.toneModifier === 'deeper' || req.body?.toneModifier === 'softer'
            ? req.body.toneModifier
            : 'normal';
        const normalizedFallback = normalizeTextForSpeech(req.body?.text, {
          languageHint: fallbackLang,
        });
        const fallbackText = normalizedFallback.spokenText;
        const fallbackPrompt =
          typeof req.body?.userPrompt === 'string' ? req.body.userPrompt : undefined;
        const fallbackPlan = buildSpeechExpressionPlan({
          text: fallbackText,
          userPrompt: fallbackPrompt,
          conversationContext:
            typeof req.body?.conversationContext === 'string'
              ? req.body.conversationContext.slice(0, 600)
              : undefined,
          language: fallbackLang,
        });
        const fallbackVocalPlan = planVocalIntelligence({
          prompt: fallbackPrompt || fallbackText,
          replyText: fallbackText,
          selectedLanguage: fallbackLang,
        });
        const lockedVoice = resolveCanonicalVoiceId(req.body?.voiceName);
        const fallbackEmotion = buildEmotionAudioControl({
          expression: fallbackPlan.expression,
          spokenText: fallbackText,
          voiceName: lockedVoice,
          toneModifier: fallbackTone,
          pronunciationHints: normalizedFallback.pronunciationHints,
        });
        const retryAfterMs =
          error instanceof TtsRateLimitError
            ? error.retryAfterMs
            : extractRetryAfterMs(error).retryAfterMs;
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
        return res.status(429).json({
          error: 'OMNARIS voice provider reached its temporary rate limit. Retrying shortly.',
          audioBase64: null,
          mimeType: null,
          fallback: 'none',
          quotaExceeded: true,
          retryAfterMs,
          voiceName: lockedVoice,
          voiceIdentityLabel: lockedVoice === 'Puck' ? 'Boy Voice' : 'Girl Voice',
          toneModifier: fallbackTone,
          spokenText: fallbackText,
          strippedEmojisCount: normalizedFallback.strippedEmojisCount,
          emotion: fallbackEmotion.emotion,
          emotionLabel: fallbackEmotion.label,
          sentencePauseMs: fallbackEmotion.sentencePauseMs,
          styleApplied: fallbackEmotion.ttsStylePrompt,
          expression: fallbackPlan.expression,
          expressionLabel: fallbackPlan.label,
          vocalBurstTag: fallbackPlan.vocalBurstTag,
          vocalPlan: fallbackVocalPlan,
          retryable: true,
          notice:
            'OMNARIS voice provider reached its temporary rate limit. Locked voice preserved without switching to a robotic voice.',
        });
      }
      console.error('TTS error:', error);
      res.status(500).json({ error: message, voiceName: resolveCanonicalVoiceId(req.body?.voiceName) });
    }
  });

  // Voice AI — Zero-Gap Progressive PCM Streaming TTS (24kHz mono 16-bit LE NDJSON)
  app.post('/api/ai/tts/stream', optionalAuth, async (req: AuthRequest, res) => {
    const ttsRateKey = (!req.isGuest && req.user?.uid) || req.ip || 'anon-tts-stream';
    const ttsRate = VOICE_TTS_RATE_LIMITER.check(ttsRateKey);
    if (!ttsRate.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(ttsRate.retryAfterMs / 1000))));
      return res.status(429).json({
        error: 'Voice synthesis rate limit reached. Retrying shortly.',
        voiceName: resolveCanonicalVoiceId(req.body?.voiceName),
        retryable: true,
        quotaExceeded: true,
        retryAfterMs: ttsRate.retryAfterMs,
      });
    }
    const text = safeTrim(req.body?.text);
    const requestedVoice = resolveCanonicalVoiceId(req.body?.voiceName);
    const explicitStyle = typeof req.body?.style === 'string' ? req.body.style : undefined;
    const language = typeof req.body?.language === 'string' ? req.body.language : 'Auto';
    const userPrompt = typeof req.body?.userPrompt === 'string' ? req.body.userPrompt : undefined;
    const conversationContext =
      typeof req.body?.conversationContext === 'string'
        ? req.body.conversationContext.slice(0, 600)
        : undefined;
    const profileId = typeof req.body?.profileId === 'string' ? req.body.profileId : undefined;
    const clientAcousticStyle = safeTrim(req.body?.acousticStyleSummary).slice(0, 240);
    const toneModifier =
      req.body?.toneModifier === 'deeper' || req.body?.toneModifier === 'softer'
        ? req.body.toneModifier
        : 'normal';
    const forcedExpression =
      typeof req.body?.expression === 'string'
        ? (req.body.expression as VoiceExpressionType)
        : undefined;
    const expressionSettings =
      req.body?.expressionSettings && typeof req.body.expressionSettings === 'object'
        ? (req.body.expressionSettings as Partial<VoiceExpressionSettings>)
        : undefined;

    if (!text) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const normalizedSpeech = normalizeTextForSpeech(text, {
      languageHint: language,
    });
    if (!normalizedSpeech.spokenText) {
      return res.status(400).json({ error: 'No speakable words remained after normalization.' });
    }

    const ownerUid = resolveVoiceOwnerUid(req);
    const customProfile = getStoredVoiceProfileForUser(ownerUid, profileId);
    const effectiveAcousticHint =
      clientAcousticStyle || customProfile?.acousticStyleSummary || undefined;
    const plan = buildSpeechExpressionPlan({
      text: normalizedSpeech.spokenText,
      userPrompt,
      conversationContext,
      language,
      settings: expressionSettings,
      forcedExpression,
      customVoiceStyleHint: effectiveAcousticHint,
    });
    const emotionalIntelligence = planEmotionalIntelligence({
      prompt: userPrompt || normalizedSpeech.spokenText,
    });
    const effectiveVoice = resolveCanonicalVoiceId(
      customProfile?.baseVoiceName || requestedVoice,
      requestedVoice
    );
    const voiceIdentityLabel = effectiveVoice === 'Puck' ? 'Boy Voice' : 'Girl Voice';
    const emotionControl = buildEmotionAudioControl({
      expression: plan.expression,
      spokenText: normalizedSpeech.spokenText,
      voiceName: effectiveVoice,
      toneModifier,
      pronunciationHints: normalizedSpeech.pronunciationHints,
      customStyleHint: explicitStyle || effectiveAcousticHint,
      emotionalVoiceCue: emotionalIntelligence.voiceDelivery.ttsVoiceCue,
      isNeutral: expressionSettings?.speechMode === 'neutral',
    });

    let closed = false;
    let headersFlushed = false;
    const streamAbortCtrl = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
        streamAbortCtrl.abort();
      }
    });

    const ensureStreamHeadersFlushed = () => {
      if (headersFlushed || res.headersSent) return;
      headersFlushed = true;
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, no-transform, private');
      res.setHeader('X-Accel-Buffering', 'no');
      res.socket?.setNoDelay?.(true);
      res.flushHeaders?.();
    };

    try {
      await streamSpeechPcmChunks(
        {
          text: plan.formattedSpeechText,
          voiceName: effectiveVoice,
          style: emotionControl.ttsStylePrompt,
          model: plan.recommendedTtsModel,
          language,
          signal: streamAbortCtrl.signal,
        },
        (pcmBase64) => {
          if (!closed && !res.writableEnded) {
            ensureStreamHeadersFlushed();
            res.write(`${JSON.stringify({ pcm: pcmBase64 })}\n`);
          }
        }
      );
      if (!closed && !res.writableEnded) {
        ensureStreamHeadersFlushed();
        res.write(
          `${JSON.stringify({
            done: true,
            voiceName: effectiveVoice,
            voiceIdentityLabel,
            toneModifier,
            spokenText: normalizedSpeech.spokenText,
            strippedEmojisCount: normalizedSpeech.strippedEmojisCount,
            emotion: emotionControl.emotion,
            emotionLabel: emotionControl.label,
            sentencePauseMs: emotionControl.sentencePauseMs,
            styleApplied: emotionControl.ttsStylePrompt,
            expression: plan.expression,
            expressionLabel: plan.label,
            vocalBurstTag: plan.vocalBurstTag,
          })}\n`
        );
        res.end();
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Streaming TTS failed.';
      const isQuota =
        error instanceof TtsRateLimitError || /quota|429|RESOURCE_EXHAUSTED/i.test(message);
      const retryAfterMs =
        error instanceof TtsRateLimitError
          ? error.retryAfterMs
          : isQuota
            ? extractRetryAfterMs(error).retryAfterMs
            : undefined;
      if (!closed && !res.writableEnded) {
        if (!headersFlushed && !res.headersSent) {
          if (isQuota && retryAfterMs) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
          }
          return res.status(isQuota ? 429 : 500).json({
            error: isQuota
              ? 'OMNARIS voice provider reached its temporary rate limit. Retrying shortly.'
              : message,
            quotaExceeded: isQuota,
            retryAfterMs,
            voiceName: effectiveVoice,
            voiceIdentityLabel,
          });
        }
        res.write(
          `${JSON.stringify({
            error: message,
            quotaExceeded: isQuota,
            retryAfterMs,
            voiceName: effectiveVoice,
            voiceIdentityLabel,
          })}\n`
        );
        res.end();
      }
    }
  });

  // Voice AI — Dedicated Singing Composition & Routing Endpoint (Never pretends ordinary speech TTS is singing)
  app.post('/api/ai/sing', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const prompt = safeTrim(req.body?.prompt);
      if (!prompt) {
        return res.status(400).json({ error: 'A song theme or singing request is required.' });
      }
      const voiceName = resolveCanonicalVoiceId(req.body?.voiceName);
      const voiceIdentityLabel = voiceName === 'Puck' ? 'Boy Voice' : 'Girl Voice';
      const language = typeof req.body?.language === 'string' ? req.body.language : 'Auto';
      const requestedGenre = safeTrim(req.body?.genre);

      const songPrompt = [
        `Compose an original, catchy, rhythmic song for OMNARIS (${voiceIdentityLabel}) based on this request:`,
        `"${prompt}"`,
        requestedGenre ? `Requested genre/style: ${requestedGenre}.` : '',
        `Preferred language/blend: ${language}. (Respect any language or regional slang requested by the user such as English, Kannada, Hindi, Telugu, Tamil, Malayalam, or mixed code-switching.)`,
        'Return ONLY valid JSON (no markdown fences) with these exact string/number keys:',
        '{"title":"...","genre":"...","tempoBpm":104,"musicalKey":"D minor","vocalStyle":"...","language":"...","melodyGuide":"...","lyrics":"[Verse 1]\\n...\\n\\n[Chorus]\\n...\\n\\n[Verse 2]\\n..."}',
        'Keep lyrics original (zero copyrighted songs), musical, singable, emotionally resonant, and 10 to 16 lines.',
      ]
        .filter(Boolean)
        .join('\n');

      const aiRes = await runOlymGateAI({
        prompt: `You are OMNARIS Songwriter & Musical Director. Output strictly valid raw JSON with original, rhythmic, expressive lyrics and musical arrangement metadata.\n\n${songPrompt}`,
        mode: 'voice',
        learningLevel: 'advanced',
        modelId: 'omnaris-core',
        language,
        bypassCache: true,
      });

      const rawText = safeTrim(aiRes.text)
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsedSong: {
        title?: string;
        genre?: string;
        tempoBpm?: number;
        musicalKey?: string;
        vocalStyle?: string;
        language?: string;
        melodyGuide?: string;
        lyrics?: string;
      } | null = null;
      try {
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsedSong = JSON.parse(jsonMatch[0]);
        }
      } catch {
        parsedSong = null;
      }

      const song = {
        title: safeTrim(parsedSong?.title) || 'OMNARIS Original Session',
        genre: safeTrim(parsedSong?.genre) || requestedGenre || 'Acoustic Melodic Pop',
        tempoBpm:
          typeof parsedSong?.tempoBpm === 'number' &&
          Number.isFinite(parsedSong.tempoBpm) &&
          parsedSong.tempoBpm >= 50 &&
          parsedSong.tempoBpm <= 210
            ? Math.round(parsedSong.tempoBpm)
            : 102,
        musicalKey: safeTrim(parsedSong?.musicalKey) || 'G major',
        vocalStyle:
          safeTrim(parsedSong?.vocalStyle) ||
          (voiceName === 'Puck'
            ? 'Warm adult masculine melodic vocals'
            : 'Warm adult feminine melodic vocals'),
        language: safeTrim(parsedSong?.language) || language,
        melodyGuide:
          safeTrim(parsedSong?.melodyGuide) ||
          'Start gentle in the verse, lift energy into a rhythmic chorus with warm vocal vibrato.',
        lyrics: safeTrim(parsedSong?.lyrics) || rawText,
      };

      res.json({
        ok: true,
        route: 'singing',
        voiceName,
        voiceIdentityLabel,
        song,
        dedicatedSingingModel: 'lyria-3-clip-preview',
        requiresPaidKey: true,
        singingAudioAvailable: false,
        audioBase64: null,
        mimeType: null,
        notice:
          'Original lyrics and musical arrangement generated. Dedicated neural singing audio (lyria-3-clip-preview) requires a paid Gemini API key — OMNARIS will not pretend ordinary speech TTS is singing.',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Song composition failed.';
      console.error('Singing router error:', error);
      res.status(500).json({ error: message, route: 'singing' });
    }
  });

  // Voice AI — Gemini 3.5 Audio Transcription
  app.post('/api/ai/transcribe', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const base64Audio =
        typeof req.body?.base64Audio === 'string'
          ? req.body.base64Audio
          : typeof req.body?.audioBase64 === 'string'
            ? req.body.audioBase64
            : '';
      const mimeType =
        typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
      const language = typeof req.body?.language === 'string' ? req.body.language : undefined;

      if (!base64Audio) {
        return res.status(400).json({ error: 'Audio recording data is required.' });
      }

      const result = await transcribeAudioBase64({ base64Audio, mimeType, language });
      res.json({
        transcript: safeTrim(result?.transcript),
        modelId: result?.modelId ?? 'gemini-3.5-transcribe',
      });
    } catch (error: unknown) {
      console.error('Transcribe error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Audio transcription failed.',
      });
    }
  });

  // Central AI Orchestrator — Connected Providers, Models & 22-Agent Workforce Directory
  app.get('/api/ai/providers', optionalAuth, (_req: AuthRequest, res) => {
    res.json({
      providers: getProviderRegistryStatus(),
      textModels: getAvailableTextModels(),
      workforce: SPECIALIZED_AI_WORKFORCE.map(({ id, name, division, roleSummary, usesWebSearch }) => ({
        id,
        name,
        division,
        roleSummary,
        usesWebSearch: Boolean(usesWebSearch),
      })),
    });
  });

  // Central AI Orchestrator — Launch Coordinated Parallel Multi-Agent Job
  app.post('/api/ai/orchestrate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a prompt, question, or task.' });
      }
      if (prompt.length > 4000) {
        return res.status(400).json({ error: 'Prompt is too long (maximum 4,000 characters).' });
      }

      const validModes = new Set<WorkspaceAiMode>(['auto', 'research', 'study', 'project', 'coding']);
      const requestedMode =
        typeof req.body?.mode === 'string' && validModes.has(req.body.mode as WorkspaceAiMode)
          ? (req.body.mode as WorkspaceAiMode)
          : 'auto';

      const learningLevel =
        req.body?.learningLevel === 'beginner' || req.body?.learningLevel === 'advanced'
          ? req.body.learningLevel
          : 'intermediate';

      const documentText =
        typeof req.body?.documentText === 'string' && req.body.documentText.trim()
          ? req.body.documentText.trim().slice(0, 12000)
          : undefined;

      const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;

      if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
        const rawMime =
          typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim().toLowerCase() : '';
        if (!allowedImageMimes.has(rawMime)) {
          return res.status(400).json({
            error: 'Unsupported image format. Please upload a PNG, JPG, WEBP, or GIF image.',
          });
        }
        const cleanedBase64 = req.body.imageBase64.trim().replace(/^data:image\/[a-z+]+;base64,/i, '');
        if (cleanedBase64.length > 4_500_000) {
          return res.status(400).json({ error: 'Image is too large (maximum ~3 MB).' });
        }
        imageBase64 = cleanedBase64;
        imageMimeType = rawMime;
      }

      const priority = req.body?.priority === 'high' ? 'high' : 'normal';
      const bypassCache = Boolean(req.body?.bypassCache);

      const job = await startOrchestrationJob({
        userUid: uid,
        prompt,
        mode: requestedMode,
        learningLevel,
        documentText,
        imageBase64,
        imageMimeType,
        priority,
        bypassCache,
      });

      res.status(202).json({ job });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unable to start OlymGate AI Orchestrator.';
      const status = message.toLowerCase().includes('rate limit') ? 429 : 400;
      res.status(status).json({ error: message });
    }
  });

  // Central AI Orchestrator — Recent Orchestration History (defined before :jobId)
  app.get('/api/ai/orchestrate/history', optionalAuth, async (req: AuthRequest, res) => {
    try {
      if (req.isGuest || !req.user?.uid) {
        return res.json({ jobs: [] });
      }
      const uid = req.user.uid;
      const limitParam = Number(req.query?.limit);
      const limit = Number.isInteger(limitParam) && limitParam >= 1 && limitParam <= 30 ? limitParam : 12;
      const jobs = await getOrchestrationHistory(uid, limit);
      res.json({ jobs });
    } catch (error) {
      console.error('Orchestration history error:', error);
      res.status(500).json({ error: 'Failed to load AI orchestration history.' });
    }
  });

  // Central AI Orchestrator — Poll Individual Job Status & Synthesized Report
  app.get('/api/ai/orchestrate/:jobId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const jobId = typeof req.params.jobId === 'string' ? req.params.jobId.trim() : '';
      if (!jobId || jobId.length > 80) {
        return res.status(400).json({ error: 'Invalid orchestration job ID.' });
      }
      const job = await getOrchestrationJobById(jobId, uid);
      if (!job) {
        return res.status(404).json({ error: 'Orchestration job not found.' });
      }
      res.json({ job });
    } catch (error) {
      console.error('Orchestration poll error:', error);
      res.status(500).json({ error: 'Failed to retrieve orchestration job status.' });
    }
  });

  // MindLink — Connection Request
  app.post('/api/mindlink/connect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';

      if (!targetUid || targetUid === uid || isSeedOrGuestUid(targetUid)) {
        return res.status(400).json({ error: 'Select a valid member to connect with.' });
      }

      const [requester] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const [target] = await db.select().from(users).where(eq(users.uid, targetUid)).limit(1);

      if (!requester || !target) {
        return res.status(404).json({ error: 'Member profile not found.' });
      }

      const dmCheck = canSendDirectMessage(
        requester.ageTier as AgeGroupTier,
        target.ageTier as AgeGroupTier,
        target.allowDirectMessages
      );

      if (!dmCheck.allowed) {
        return res.status(403).json({ error: dmCheck.reason });
      }

      const [created] = await db
        .insert(connections)
        .values({ requesterUid: uid, targetUid, status: 'pending', note })
        .returning();

      await db.insert(notifications).values({
        userUid: uid,
        title: 'Connection Request Sent',
        message: `Your MindLink invitation to ${target.fullName} has been recorded.`,
        category: 'mindlink',
      });

      res.status(201).json({ connection: created });
    } catch (error) {
      console.error('Connect error:', error);
      res.status(500).json({ error: 'Failed to send connection request.' });
    }
  });

  // MindLink — Create Community
  app.post('/api/mindlink/communities', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'General';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const agePolicy = ['all_ages', 'youth_only', 'adult_only'].includes(req.body?.agePolicy)
        ? req.body.agePolicy
        : 'all_ages';

      if (!name || !description) {
        return res.status(400).json({ error: 'Community name and description are required.' });
      }

      const [created] = await db
        .insert(communities)
        .values({ name, category, description, agePolicy, memberCount: 1, creatorUid: uid })
        .returning();

      res.status(201).json({ community: created });
    } catch (error) {
      console.error('Community create error:', error);
      res.status(500).json({ error: 'Failed to create community.' });
    }
  });

  // MindLink — Messages (Community or Direct with Youth Safety check)
  app.post('/api/mindlink/messages', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const channelType = req.body?.channelType === 'direct' ? 'direct' : 'community';
      const channelId = String(req.body?.channelId ?? '').trim();
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

      if (!channelId || !content) {
        return res.status(400).json({ error: 'Message content and channel are required.' });
      }

      const [sender] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      if (!sender) return res.status(404).json({ error: 'Sender profile not found.' });

      if (channelType === 'direct') {
        if (isSeedOrGuestUid(channelId) || channelId === uid) {
          return res.status(400).json({ error: 'Select a valid recipient.' });
        }
        const [recipient] = await db.select().from(users).where(eq(users.uid, channelId)).limit(1);
        if (!recipient) return res.status(404).json({ error: 'Recipient not found.' });
        const dmCheck = canSendDirectMessage(
          sender.ageTier as AgeGroupTier,
          recipient.ageTier as AgeGroupTier,
          recipient.allowDirectMessages
        );
        if (!dmCheck.allowed) {
          return res.status(403).json({ error: dmCheck.reason });
        }
      }

      const [created] = await db
        .insert(messages)
        .values({
          channelType,
          channelId,
          senderUid: uid,
          senderName: sender.fullName,
          content: content.slice(0, 1000),
        })
        .returning();

      res.status(201).json({ message: created });
    } catch (error) {
      console.error('Message send error:', error);
      res.status(500).json({ error: 'Could not send message.' });
    }
  });

  // Skill Exchange — Create offer / Log session
  app.post('/api/skills', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const teachSkill = typeof req.body?.teachSkill === 'string' ? req.body.teachSkill.trim() : '';
      const learnSkill = typeof req.body?.learnSkill === 'string' ? req.body.learnSkill.trim() : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      if (!teachSkill || !learnSkill) {
        return res.status(400).json({
          error: 'Specify both a skill you can teach and a skill you want to learn.',
        });
      }

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const [created] = await db
        .insert(skillExchanges)
        .values({
          proposerUid: uid,
          proposerName: user?.fullName ?? 'OlymGate Member',
          teachSkill,
          learnSkill,
          exchangeType: 'free',
          status: 'open',
          notes,
        })
        .returning();

      res.status(201).json({ exchange: created });
    } catch (error) {
      console.error('Skill exchange create error:', error);
      res.status(500).json({ error: 'Failed to create skill exchange listing.' });
    }
  });

  app.patch('/api/skills/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });

      const [existing] = await db.select().from(skillExchanges).where(eq(skillExchanges.id, id));
      if (!existing) return res.status(404).json({ error: 'Skill exchange not found.' });

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const action = req.body?.action;

      const [updated] = await db
        .update(skillExchanges)
        .set(
          action === 'log_session'
            ? {
                sessionsCompleted: existing.sessionsCompleted + 1,
                status: existing.sessionsCompleted + 1 >= 4 ? 'completed' : 'matched',
              }
            : {
                partnerUid: uid,
                partnerName: user?.fullName ?? 'OlymGate Member',
                status: 'matched',
              }
        )
        .where(eq(skillExchanges.id, id))
        .returning();

      res.json({ exchange: updated });
    } catch (error) {
      console.error('Skill exchange update error:', error);
      res.status(500).json({ error: 'Failed to update skill exchange.' });
    }
  });

  // Mentor Network — Book session
  app.post('/api/mentors/:id/book', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';

      if (!Number.isInteger(id) || !topic) {
        return res.status(400).json({ error: 'Provide a clear topic for your mentorship session.' });
      }

      const [updated] = await db
        .update(mentorships)
        .set({
          bookedByUid: uid,
          bookingStatus: 'requested',
          topic: topic.slice(0, 240),
        })
        .where(eq(mentorships.id, id))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Mentor not found.' });

      await db.insert(notifications).values({
        userUid: uid,
        title: 'Mentorship Request Submitted',
        message: `Requested a ${updated.sessionType} session with ${updated.mentorName}: "${topic.slice(0, 80)}"`,
        category: 'mentors',
      });

      res.json({ mentorship: updated });
    } catch (error) {
      console.error('Mentor book error:', error);
      res.status(500).json({ error: 'Failed to request mentorship session.' });
    }
  });

  // Innovation Lab — Create project & toggle milestones / join team
  app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const field = typeof req.body?.field === 'string' ? req.body.field.trim() : 'AI & Engineering';
      const problemStatement =
        typeof req.body?.problemStatement === 'string' ? req.body.problemStatement.trim() : '';
      const solutionSummary =
        typeof req.body?.solutionSummary === 'string' ? req.body.solutionSummary.trim() : '';

      if (!title || !problemStatement || !solutionSummary) {
        return res.status(400).json({
          error: 'Title, problem statement, and proposed solution are required.',
        });
      }

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const creatorName = user?.fullName ?? 'OlymGate Member';

      const allowedStages = new Set([
        'idea',
        'concept',
        'prototype',
        'building',
        'testing',
        'launched',
        'showcase',
      ]);
      const stage =
        typeof req.body?.stage === 'string' && allowedStages.has(req.body.stage)
          ? req.body.stage
          : 'idea';

      const [created] = await db
        .insert(innovationProjects)
        .values({
          title: title.slice(0, 120),
          field,
          problemStatement: problemStatement.slice(0, 600),
          solutionSummary: solutionSummary.slice(0, 600),
          stage,
          creatorUid: uid,
          creatorName,
          teamMembers: [creatorName],
          milestones: [
            { id: 'm1', title: 'Problem validation & literature scan', done: false },
            { id: 'm2', title: 'Initial prototype specification', done: false },
          ],
        })
        .returning();

      let newlyAwardedBadges: SkillBadgeEvaluationResult['earnedBadges'] = [];
      try {
        const badgeSync = await syncUserDigitalSkillBadges(uid);
        newlyAwardedBadges = badgeSync.newlyAwardedBadges;
      } catch (badgeErr) {
        console.warn('Badge sync after project creation failed:', badgeErr);
      }

      res.status(201).json({ project: created, newlyAwardedBadges });
    } catch (error) {
      console.error('Project create error:', error);
      res.status(500).json({ error: 'Failed to publish innovation project.' });
    }
  });

  app.patch('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid project ID.' });

      const [existing] = await db
        .select()
        .from(innovationProjects)
        .where(eq(innovationProjects.id, id));
      if (!existing) return res.status(404).json({ error: 'Project not found.' });

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const memberName = user?.fullName ?? 'OlymGate Member';

      let nextTeam = existing.teamMembers;
      let nextMilestones = existing.milestones;
      let nextStage = existing.stage;

      if (req.body?.action === 'join_team' && !nextTeam.includes(memberName)) {
        nextTeam = [...nextTeam, memberName];
      }
      if (req.body?.action === 'toggle_milestone' && typeof req.body?.milestoneId === 'string') {
        nextMilestones = existing.milestones.map((m) =>
          m.id === req.body.milestoneId ? { ...m, done: !m.done } : m
        );
      }
      if (['idea', 'prototype', 'building', 'showcase'].includes(req.body?.stage)) {
        nextStage = req.body.stage;
      }

      const [updated] = await db
        .update(innovationProjects)
        .set({ teamMembers: nextTeam, milestones: nextMilestones, stage: nextStage })
        .where(eq(innovationProjects.id, id))
        .returning();

      let newlyAwardedBadges: SkillBadgeEvaluationResult['earnedBadges'] = [];
      try {
        const badgeSync = await syncUserDigitalSkillBadges(uid);
        newlyAwardedBadges = badgeSync.newlyAwardedBadges;
      } catch (badgeErr) {
        console.warn('Badge sync after project update failed:', badgeErr);
      }

      res.json({ project: updated, newlyAwardedBadges });
    } catch (error) {
      console.error('Project patch error:', error);
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });

  // Opportunities — Bookmark toggle
  app.post('/api/opportunities/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid opportunity ID.' });

      const [existing] = await db.select().from(opportunities).where(eq(opportunities.id, id));
      if (!existing) return res.status(404).json({ error: 'Opportunity not found.' });

      const has = existing.bookmarkedBy.includes(uid);
      const next = has
        ? existing.bookmarkedBy.filter((u) => u !== uid)
        : [...existing.bookmarkedBy, uid];

      const [updated] = await db
        .update(opportunities)
        .set({ bookmarkedBy: next })
        .where(eq(opportunities.id, id))
        .returning();

      res.json({ opportunity: updated });
    } catch (error) {
      console.error('Bookmark error:', error);
      res.status(500).json({ error: 'Failed to update bookmark.' });
    }
  });

  // OlymGate Action Agent — Permission-Gated Application Prep & Tracking
  app.post('/api/action-agent/prepare', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const opportunityId = Number(req.body?.opportunityId);
      const consentGranted = Boolean(req.body?.consentGranted);
      const sharedFields = Array.isArray(req.body?.sharedFields)
        ? req.body.sharedFields.map(String).filter(Boolean)
        : [];
      const customNote =
        typeof req.body?.customNote === 'string' ? req.body.customNote.trim() : '';

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      const [opp] = await db
        .select()
        .from(opportunities)
        .where(eq(opportunities.id, opportunityId))
        .limit(1);

      if (!user || !opp) {
        return res.status(404).json({ error: 'Opportunity or profile not found.' });
      }

      if (!isEligibleForOpportunity(user.ageTier as AgeGroupTier, opp.minAgeTier as AgeGroupTier)) {
        return res.status(403).json({
          error: `Age-eligibility safeguard: "${opp.title}" requires age tier ${opp.minAgeTier.replace(/_/g, ' ')}.`,
        });
      }

      const consentCheck = validateActionConsent({
        consentGranted,
        sharedFields,
        ageTier: user.ageTier as AgeGroupTier,
        guardianConsentVerified: user.guardianConsentVerified,
      });

      if (!consentCheck.valid) {
        return res.status(400).json({ error: consentCheck.error });
      }

      if (!isSafeExternalUrl(opp.officialUrl)) {
        return res.status(400).json({ error: 'Opportunity portal URL failed safety verification.' });
      }

      let draftSummary = `Prepared application packet for ${opp.title} (${opp.organization}). Shared fields authorized: ${sharedFields.join(', ')}. Review all details before submitting manually on the official portal.`;

      if (process.env.GEMINI_API_KEY?.trim()) {
        try {
          const aiDraft = await runOlymGateAI({
            userUid: uid,
            mode: 'action_agent',
            learningLevel: user.learningLevel,
            prompt: `Prepare a concise application readiness brief and personal statement outline for "${opp.title}" by ${opp.organization}. Eligibility: ${opp.eligibility}. Deadline: ${opp.deadline}. Applicant authorized sharing: ${sharedFields.join(', ')}. Applicant bio: ${user.bio}. Extra note: ${customNote}. Keep it actionable and note that final portal submission requires manual confirmation.`,
          });
          if (aiDraft.text) draftSummary = aiDraft.text;
        } catch (aiErr) {
          console.error('Action Agent AI brief fallback:', aiErr);
        }
      }

      const [created] = await db
        .insert(actionApplications)
        .values({
          userUid: uid,
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          status: 'ready_for_review',
          consentGranted: true,
          sharedFields,
          documentsChecklist: [
            { name: 'Profile & Contact Summary (Verified)', ready: true },
            { name: 'Statement of Purpose Draft', ready: true },
            { name: 'Official Academic Transcript / Portfolio Link', ready: false },
            { name: 'Manual Portal Login & Final Submission', ready: false },
          ],
          draftSummary,
        })
        .returning();

      await db.insert(notifications).values({
        userUid: uid,
        title: 'Action Agent Packet Ready for Review',
        message: `Draft prepared for ${opp.title}. Review shared fields before opening the official website.`,
        category: 'action_agent',
      });

      res.status(201).json({ application: created });
    } catch (error) {
      console.error('Action Agent prepare error:', error);
      res.status(500).json({ error: 'Failed to prepare application packet.' });
    }
  });

  app.patch('/api/action-agent/applications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid application ID.' });

      const [existing] = await db
        .select()
        .from(actionApplications)
        .where(and(eq(actionApplications.id, id), eq(actionApplications.userUid, uid)));
      if (!existing) return res.status(404).json({ error: 'Application draft not found.' });

      const nextStatus = ['draft', 'ready_for_review', 'manual_portal_opened', 'submitted'].includes(
        req.body?.status
      )
        ? req.body.status
        : existing.status;

      const nextChecklist = Array.isArray(req.body?.documentsChecklist)
        ? req.body.documentsChecklist
        : existing.documentsChecklist;

      const [updated] = await db
        .update(actionApplications)
        .set({
          status: nextStatus,
          documentsChecklist: nextChecklist,
          updatedAt: new Date(),
        })
        .where(and(eq(actionApplications.id, id), eq(actionApplications.userUid, uid)))
        .returning();

      res.json({ application: updated });
    } catch (error) {
      console.error('Application update error:', error);
      res.status(500).json({ error: 'Failed to update application.' });
    }
  });

  // Educational Marketplace & Service/Delivery Network
  app.post('/api/marketplace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const listingType = typeof req.body?.listingType === 'string' ? req.body.listingType : 'textbook';
      const priceDisplay =
        typeof req.body?.priceDisplay === 'string' ? req.body.priceDisplay.trim() : '';
      const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const academicIntegrityConfirmed = Boolean(req.body?.academicIntegrityConfirmed);

      if (!title || !priceDisplay || !location || !description) {
        return res.status(400).json({ error: 'Complete all listing details before publishing.' });
      }
      if (!academicIntegrityConfirmed) {
        return res.status(400).json({
          error:
            'Confirm copyright & academic integrity compliance (no assessed-work cheating or unauthorized copyrighted scans).',
        });
      }

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

      const [created] = await db
        .insert(marketplaceListings)
        .values({
          title: title.slice(0, 120),
          listingType,
          sellerUid: uid,
          sellerName: user?.fullName ?? 'OlymGate Seller',
          priceDisplay: priceDisplay.slice(0, 60),
          location: location.slice(0, 80),
          description: description.slice(0, 500),
          academicIntegrityConfirmed: true,
          status: 'active',
        })
        .returning();

      res.status(201).json({ listing: created });
    } catch (error) {
      console.error('Marketplace listing error:', error);
      res.status(500).json({ error: 'Failed to publish marketplace listing.' });
    }
  });

  app.post('/api/service-orders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const listingId = Number(req.body?.listingId);
      const deliveryMode = req.body?.deliveryMode === 'local_delivery' ? 'local_delivery' : 'pickup';
      const quotationNote =
        typeof req.body?.quotationNote === 'string' ? req.body.quotationNote.trim() : '';
      const pickupAddress =
        typeof req.body?.pickupAddress === 'string' ? req.body.pickupAddress.trim().slice(0, 240) : '';
      const pickupPlaceId =
        typeof req.body?.pickupPlaceId === 'string' ? req.body.pickupPlaceId.trim().slice(0, 180) : '';
      const dropoffAddress =
        typeof req.body?.dropoffAddress === 'string' ? req.body.dropoffAddress.trim().slice(0, 240) : '';
      const dropoffPlaceId =
        typeof req.body?.dropoffPlaceId === 'string' ? req.body.dropoffPlaceId.trim().slice(0, 180) : '';
      const validTravelModes = new Set(['DRIVING', 'WALKING', 'BICYCLING', 'TWO_WHEELER']);
      const travelMode =
        typeof req.body?.travelMode === 'string' && validTravelModes.has(req.body.travelMode)
          ? req.body.travelMode
          : 'DRIVING';
      const estimatedDistanceText =
        typeof req.body?.estimatedDistanceText === 'string'
          ? req.body.estimatedDistanceText.trim().slice(0, 40)
          : '';
      const estimatedDurationText =
        typeof req.body?.estimatedDurationText === 'string'
          ? req.body.estimatedDurationText.trim().slice(0, 40)
          : '';

      const [listing] = await db
        .select()
        .from(marketplaceListings)
        .where(eq(marketplaceListings.id, listingId));
      if (!listing) return res.status(404).json({ error: 'Listing not found.' });

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

      const [order] = await db
        .insert(serviceOrders)
        .values({
          listingId: listing.id,
          listingTitle: listing.title,
          buyerUid: uid,
          buyerName: user?.fullName ?? 'OlymGate Member',
          deliveryMode,
          status: 'quote_requested',
          quotationNote: quotationNote.slice(0, 300),
          pickupAddress: pickupAddress || listing.location,
          pickupPlaceId,
          dropoffAddress,
          dropoffPlaceId,
          travelMode,
          estimatedDistanceText,
          estimatedDurationText,
          deliveryStatus: deliveryMode === 'local_delivery' ? 'pending_pickup' : 'self_pickup',
        })
        .returning();

      await db.insert(notifications).values({
        userUid: uid,
        title: deliveryMode === 'local_delivery' ? 'Delivery Route & Quote Logged' : 'Quotation Request Logged',
        message: `Requested a ${deliveryMode.replace('_', ' ')} quotation for "${listing.title}"${estimatedDistanceText ? ` (${estimatedDistanceText}${estimatedDurationText ? ` · ${estimatedDurationText}` : ''})` : ''}. Online payments remain disabled until verified processors are configured.`,
        category: 'marketplace',
      });

      res.status(201).json({ order });
    } catch (error) {
      console.error('Service order error:', error);
      res.status(500).json({ error: 'Failed to submit order quotation request.' });
    }
  });

  app.patch('/api/service-orders/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: 'Invalid service order ID.' });
      }

      const [existing] = await db
        .select()
        .from(serviceOrders)
        .where(and(eq(serviceOrders.id, id), eq(serviceOrders.buyerUid, uid)))
        .limit(1);

      if (!existing) {
        return res.status(404).json({ error: 'Delivery order not found.' });
      }

      const allowedDeliveryStatuses = new Set([
        'self_pickup',
        'pending_pickup',
        'courier_assigned',
        'in_transit',
        'delivered',
      ]);
      const nextDeliveryStatus =
        typeof req.body?.deliveryStatus === 'string' &&
        allowedDeliveryStatuses.has(req.body.deliveryStatus)
          ? req.body.deliveryStatus
          : existing.deliveryStatus;

      const nextStatus =
        nextDeliveryStatus === 'delivered'
          ? 'completed'
          : nextDeliveryStatus === 'in_transit' || nextDeliveryStatus === 'courier_assigned'
            ? 'scheduled'
            : existing.status;

      const [updated] = await db
        .update(serviceOrders)
        .set({
          deliveryStatus: nextDeliveryStatus,
          status: nextStatus,
          pickupAddress:
            typeof req.body?.pickupAddress === 'string' && req.body.pickupAddress.trim()
              ? req.body.pickupAddress.trim().slice(0, 240)
              : existing.pickupAddress,
          pickupPlaceId:
            typeof req.body?.pickupPlaceId === 'string'
              ? req.body.pickupPlaceId.trim().slice(0, 180)
              : existing.pickupPlaceId,
          dropoffAddress:
            typeof req.body?.dropoffAddress === 'string' && req.body.dropoffAddress.trim()
              ? req.body.dropoffAddress.trim().slice(0, 240)
              : existing.dropoffAddress,
          dropoffPlaceId:
            typeof req.body?.dropoffPlaceId === 'string'
              ? req.body.dropoffPlaceId.trim().slice(0, 180)
              : existing.dropoffPlaceId,
          estimatedDistanceText:
            typeof req.body?.estimatedDistanceText === 'string'
              ? req.body.estimatedDistanceText.trim().slice(0, 40)
              : existing.estimatedDistanceText,
          estimatedDurationText:
            typeof req.body?.estimatedDurationText === 'string'
              ? req.body.estimatedDurationText.trim().slice(0, 40)
              : existing.estimatedDurationText,
        })
        .where(and(eq(serviceOrders.id, id), eq(serviceOrders.buyerUid, uid)))
        .returning();

      res.json({ order: updated });
    } catch (error) {
      console.error('Service order patch error:', error);
      res.status(500).json({ error: 'Failed to update delivery order status.' });
    }
  });

  // Knowledge Library — Add Resource
  app.post('/api/knowledge', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'General';
      const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
      const contentExcerpt =
        typeof req.body?.contentExcerpt === 'string' ? req.body.contentExcerpt.trim() : '';
      const licenseNote =
        typeof req.body?.licenseNote === 'string' && req.body.licenseNote.trim()
          ? req.body.licenseNote.trim()
          : 'CC BY-NC 4.0 Educational';

      if (!title || !summary || !contentExcerpt) {
        return res.status(400).json({ error: 'Title, summary, and study notes are required.' });
      }

      const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

      const [created] = await db
        .insert(knowledgeResources)
        .values({
          title: title.slice(0, 140),
          subject,
          authorName: user?.fullName ?? 'OlymGate Contributor',
          contributorUid: uid,
          licenseNote,
          summary: summary.slice(0, 300),
          contentExcerpt: contentExcerpt.slice(0, 4000),
          rating: 5,
          bookmarkCount: 1,
        })
        .returning();

      res.status(201).json({ resource: created });
    } catch (error) {
      console.error('Knowledge resource error:', error);
      res.status(500).json({ error: 'Failed to publish study resource.' });
    }
  });

  // Universal Search
  app.get('/api/search', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const isAuthenticated = !req.isGuest && Boolean(req.user?.uid);
      const uid = isAuthenticated ? req.user!.uid : EPHEMERAL_GUEST_UID;
      const q = String(req.query.q ?? '');
      const data = await getAllWorkspaceData(uid);

      const items: SearchableItem[] = [
        ...data.users.map((u) => ({
          id: `user-${u.uid}`,
          type: 'person' as const,
          title: u.fullName,
          subtitle: `${u.role.replace(/_/g, ' ')} · ${u.country}`,
          tags: [...u.interests, ...u.skillsToTeach],
        })),
        ...data.mentorships.map((m) => ({
          id: `mentor-${m.id}`,
          type: 'mentor' as const,
          title: m.mentorName,
          subtitle: `${m.expertise} · ${m.organization}`,
          tags: [m.expertise, m.sessionType],
        })),
        ...data.communities.map((c) => ({
          id: `community-${c.id}`,
          type: 'community' as const,
          title: c.name,
          subtitle: `${c.category} · ${c.memberCount} members`,
          tags: [c.category, c.agePolicy],
        })),
        ...data.projects.map((p) => ({
          id: `project-${p.id}`,
          type: 'project' as const,
          title: p.title,
          subtitle: `${p.field} · ${p.stage}`,
          tags: [p.field, p.stage],
        })),
        ...data.opportunities.map((o) => ({
          id: `opp-${o.id}`,
          type: 'opportunity' as const,
          title: o.title,
          subtitle: `${o.organization} · ${o.category} · Due ${o.deadline}`,
          tags: [o.category, o.organization],
        })),
        ...data.marketplaceListings.map((l) => ({
          id: `market-${l.id}`,
          type: 'marketplace' as const,
          title: l.title,
          subtitle: `${l.listingType.replace(/_/g, ' ')} · ${l.priceDisplay}`,
          tags: [l.listingType, l.location],
        })),
        ...data.knowledgeResources.map((k) => ({
          id: `resource-${k.id}`,
          type: 'resource' as const,
          title: k.title,
          subtitle: `${k.subject} · ${k.authorName}`,
          tags: [k.subject, k.licenseNote],
        })),
      ];

      res.json({ results: rankUniversalSearch(items, q).slice(0, 20) });
    } catch (error) {
      console.error('Universal search error:', error);
      res.status(500).json({ error: 'Search failed.' });
    }
  });

  // Notifications — Mark all read
  app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userUid, uid));
      res.json({ ok: true });
    } catch (error) {
      console.error('Notification mark read error:', error);
      res.status(500).json({ error: 'Failed to update notifications.' });
    }
  });

  // Moderation reports & Admin verification toggle
  app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const targetType = typeof req.body?.targetType === 'string' ? req.body.targetType : 'general';
      const targetLabel =
        typeof req.body?.targetLabel === 'string' ? req.body.targetLabel.trim() : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (!targetLabel || !reason) {
        return res.status(400).json({ error: 'Provide the item being reported and a reason.' });
      }

      const [report] = await db
        .insert(moderationReports)
        .values({ reporterUid: uid, targetType, targetLabel, reason })
        .returning();

      res.status(201).json({ report });
    } catch (error) {
      console.error('Report submit error:', error);
      res.status(500).json({ error: 'Failed to submit moderation report.' });
    }
  });

  const requireAdmin = async (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const email = req.user?.email?.toLowerCase();
    if (email === ADMIN_EMAIL.toLowerCase()) return next();
    if (req.user?.uid) {
      const [row] = await db.select().from(users).where(eq(users.uid, req.user.uid)).limit(1);
      if (row?.role === 'admin') return next();
    }
    return res.status(403).json({ error: 'Administrator privileges are required for this action.' });
  };

  app.patch('/api/admin/reports/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid report ID.' });
      const status = ['open', 'resolved', 'dismissed'].includes(req.body?.status)
        ? req.body.status
        : 'resolved';

      const [updated] = await db
        .update(moderationReports)
        .set({ status })
        .where(eq(moderationReports.id, id))
        .returning();

      res.json({ report: updated });
    } catch (error) {
      console.error('Admin report update error:', error);
      res.status(500).json({ error: 'Failed to update report.' });
    }
  });

  app.patch('/api/admin/verify-user/:uid', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const targetUid = req.params.uid;
      const isVerified = Boolean(req.body?.isVerified);

      const [updated] = await db
        .update(users)
        .set({ isVerified, updatedAt: new Date() })
        .where(eq(users.uid, targetUid))
        .returning();

      if (!updated) return res.status(404).json({ error: 'User not found.' });
      res.json({ user: updated });
    } catch (error) {
      console.error('Admin verify toggle error:', error);
      res.status(500).json({ error: 'Failed to update verification status.' });
    }
  });

  // Permission-Controlled Public Sharing Endpoints (strictly public-safe fields only; never leaks PII or private chats)
  app.get('/api/share/profile/:username', async (req, res) => {
    try {
      await ensureSeeded();
      const rawUsername = typeof req.params.username === 'string' ? req.params.username.trim() : '';
      if (!rawUsername || rawUsername.length > 64) {
        return res.status(400).json({ error: 'Invalid profile link.' });
      }
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.username, rawUsername))
        .limit(1);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Shared profile not found.' });
      }
      const owner = rows[0];
      if (isSeedOrGuestUid(owner.uid)) {
        return res.status(404).json({ error: 'Shared profile not found.' });
      }
      const ownerProjects = await db
        .select({
          id: innovationProjects.id,
          title: innovationProjects.title,
          field: innovationProjects.field,
          stage: innovationProjects.stage,
          solutionSummary: innovationProjects.solutionSummary,
        })
        .from(innovationProjects)
        .where(eq(innovationProjects.creatorUid, owner.uid));

      res.json({
        type: 'profile',
        profile: buildPublicShareProfile(owner),
        projects: ownerProjects,
      });
    } catch (error) {
      console.error('Public share profile error:', error);
      res.status(500).json({ error: 'Unable to load shared profile.' });
    }
  });

  app.get('/api/share/project/:id', async (req, res) => {
    try {
      await ensureSeeded();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid project link.' });
      }
      const rows = await db
        .select()
        .from(innovationProjects)
        .where(eq(innovationProjects.id, id))
        .limit(1);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Shared project not found.' });
      }
      const p = rows[0];
      res.json({
        type: 'project',
        project: {
          id: p.id,
          title: p.title,
          creatorName: p.creatorName,
          field: p.field,
          stage: p.stage,
          problemStatement: p.problemStatement,
          solutionSummary: p.solutionSummary,
          teamMembersCount: Array.isArray(p.teamMembers) ? p.teamMembers.length : 1,
        },
      });
    } catch (error) {
      console.error('Public share project error:', error);
      res.status(500).json({ error: 'Unable to load shared project.' });
    }
  });

  app.get('/api/share/resource/:id', async (req, res) => {
    try {
      await ensureSeeded();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid resource link.' });
      }
      const rows = await db
        .select()
        .from(knowledgeResources)
        .where(eq(knowledgeResources.id, id))
        .limit(1);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Shared educational resource not found.' });
      }
      const r = rows[0];
      res.json({
        type: 'resource',
        resource: {
          id: r.id,
          title: r.title,
          subject: r.subject,
          authorName: r.authorName,
          licenseNote: r.licenseNote,
          summary: r.summary,
          contentExcerpt: r.contentExcerpt,
        },
      });
    } catch (error) {
      console.error('Public share resource error:', error);
      res.status(500).json({ error: 'Unable to load shared resource.' });
    }
  });

  // Secure Account Deletion — permanently erases only the authenticated caller's private data & account
  app.delete('/api/account', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid || isSeedOrGuestUid(uid)) {
        return res.status(403).json({
          error: 'Sign in with a personal account to delete your account.',
        });
      }

      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        revokeOtpSessionToken(authHeader.slice(7).trim());
      }

      await Promise.all([
        db
          .delete(messages)
          .where(
            or(
              eq(messages.senderUid, uid),
              and(eq(messages.channelType, 'direct'), eq(messages.channelId, uid))
            )
          ),
        db.delete(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)),
        db.delete(aiUsageLogs).where(eq(aiUsageLogs.userUid, uid)),
        db.delete(notifications).where(eq(notifications.userUid, uid)),
        db.delete(actionApplications).where(eq(actionApplications.userUid, uid)),
        db.delete(serviceOrders).where(eq(serviceOrders.buyerUid, uid)),
        db
          .delete(connections)
          .where(or(eq(connections.requesterUid, uid), eq(connections.targetUid, uid))),
      ]);

      await db.delete(users).where(eq(users.uid, uid));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Account deletion error:', error);
      res.status(500).json({ error: 'Unable to delete account right now.' });
    }
  });

  // OMNARIS Autonomous Multi-Step Deep Research Pipeline (SSE streaming proof-of-work)
  app.post('/api/ai/deep-research', optionalAuth, async (req: AuthRequest, res) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'English';
    if (topic.length < 4 || topic.length > 1000) {
      return res.status(400).json({ error: 'Please provide a research topic (4 to 1,000 characters).' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, no-transform, private');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event: string, payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keep-alive\n\n');
      }
    }, 8000);

    try {
      const result = await runAutonomousDeepResearch(topic, language, (step) => {
        writeEvent('step', step);
      });
      writeEvent('done', result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Deep Research failed right now.';
      writeEvent('error', { error: message });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  });

  // OMNARIS Decisions API — Calibrated zero-output-token rubric scoring & classification (gemini-decision-1)
  app.post('/api/ai/decide', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const presetId = typeof req.body?.presetId === 'string' ? req.body.presetId.trim() : 'academic_evaluator';
      const inputText = typeof req.body?.inputText === 'string' ? req.body.inputText.trim() : '';
      if (!inputText || inputText.length > 16000) {
        return res.status(400).json({ error: 'Provide content between 1 and 16,000 characters to evaluate.' });
      }
      const imageBase64 =
        typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length <= 5_000_000
          ? req.body.imageBase64.replace(/^data:image\/[a-z+]+;base64,/i, '')
          : undefined;
      const imageMimeType =
        typeof req.body?.imageMimeType === 'string' &&
        /^image\/(png|jpeg|webp)$/i.test(req.body.imageMimeType.trim())
          ? req.body.imageMimeType.trim().toLowerCase()
          : undefined;

      const evaluation = await runCalibratedDecisionEvaluation({
        presetId,
        inputText,
        imageBase64,
        imageMimeType,
      });
      res.json({ evaluation });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Decision evaluation failed.';
      res.status(502).json({ error: message });
    }
  });

  // OMNARIS Semantic & Multimodal Embedding Search (gemini-embedding-2) — strictly isolated per user
  app.post('/api/ai/semantic-search', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const uid = !req.isGuest && req.user?.uid ? req.user.uid : undefined;
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const imageBase64 =
        typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length <= 5_000_000
          ? req.body.imageBase64.replace(/^data:image\/[a-z+]+;base64,/i, '')
          : undefined;
      const imageMimeType =
        typeof req.body?.imageMimeType === 'string' &&
        /^image\/(png|jpeg|webp)$/i.test(req.body.imageMimeType.trim())
          ? req.body.imageMimeType.trim().toLowerCase()
          : undefined;

      if (!query && !imageBase64) {
        return res.status(400).json({ error: 'Enter a semantic query or attach an image.' });
      }

      const [opps, projs, resources, listings, ownMemories] = await Promise.all([
        db.select().from(opportunities).limit(12),
        db.select().from(innovationProjects).limit(8),
        db.select().from(knowledgeResources).limit(8),
        db.select().from(marketplaceListings).limit(8),
        uid
          ? db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)).limit(8)
          : Promise.resolve([]),
      ]);

      const candidates: SemanticSearchCandidateItem[] = [
        ...opps.map((o) => ({
          id: `opp-${o.id}`,
          kind: 'opportunity' as const,
          title: o.title,
          subtitle: `${o.category} · ${o.organization} · Deadline ${o.deadline}`,
          snippet: o.description.slice(0, 180),
          textForEmbedding: `${o.title}. ${o.category} by ${o.organization}. ${o.description}. Eligibility: ${o.eligibility}. Award: ${o.rewardOrGrant}`,
        })),
        ...projs.map((p) => ({
          id: `proj-${p.id}`,
          kind: 'project' as const,
          title: p.title,
          subtitle: `${p.field} · ${p.stage} · by ${p.creatorName}`,
          snippet: p.solutionSummary.slice(0, 180),
          textForEmbedding: `${p.title}. Field: ${p.field}. Problem: ${p.problemStatement}. Solution: ${p.solutionSummary}`,
        })),
        ...resources.map((r) => ({
          id: `res-${r.id}`,
          kind: 'resource' as const,
          title: r.title,
          subtitle: `${r.subject} · ${r.authorName}`,
          snippet: r.summary.slice(0, 180),
          textForEmbedding: `${r.title}. Subject: ${r.subject}. ${r.summary} ${r.contentExcerpt}`,
        })),
        ...listings.map((l) => ({
          id: `mkt-${l.id}`,
          kind: 'marketplace' as const,
          title: l.title,
          subtitle: `${l.listingType} · ${l.priceDisplay} · ${l.location}`,
          snippet: l.description.slice(0, 180),
          textForEmbedding: `${l.title}. ${l.listingType}. ${l.description}`,
        })),
        ...ownMemories.map((m) => ({
          id: `mem-${m.id}`,
          kind: 'memory' as const,
          title: 'Personal AI Memory',
          subtitle: m.category,
          snippet: m.content.slice(0, 180),
          textForEmbedding: `${m.category}: ${m.content}`,
        })),
      ];

      const result = await runSemanticEmbeddingSearch({
        query,
        imageBase64,
        imageMimeType,
        candidates,
        topK: 8,
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Semantic search failed.';
      res.status(502).json({ error: message });
    }
  });

  registerPlatformExpansionRoutes(app);
  registerAiTutoringRoutes(app);
  registerOmnarisV2Routes(app);
  registerVoiceStudioRoutes(app);
  registerLiveNewsRoutes(app);
  registerOlymGateControlRoutes(app);
  registerReliabilityRoutes(app);

  const httpServer = createHttpServer(app);
  // Prevent Cloud Run / reverse-proxy 408/502 socket race on reused keep-alive connections
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 70_000;
  httpServer.requestTimeout = 0;
  const nexusHub = attachNexusWebSocket(httpServer);
  registerNexusRoutes(app, nexusHub);
  const studyRoomHub = attachStudyRoomWebSocket(httpServer);
  registerStudyRoomRoutes(app, studyRoomHub);
  attachLiveVoiceWebSocket(httpServer);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`OlymGate full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OlymGate server:', err);
  process.exit(1);
});
