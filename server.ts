import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { and, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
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
} from './src/db/schema.ts';
import {
  ensureSeeded,
  getAllWorkspaceData,
  getOrCreateUserProfile,
} from './src/db/repository.ts';
import {
  ADMIN_EMAIL,
  AuthRequest,
  GUEST_WORKSPACE_UID,
  optionalAuth,
  requireAuth,
} from './src/middleware/auth.ts';
import {
  getConnectedModels,
  getExtensibleProviderStatus,
  runOlymGateAI,
  runParallelComparison,
  synthesizeSpeech,
  transcribeAudioBase64,
} from './src/server/geminiService.ts';
import {
  AgeGroupTier,
  canSendDirectMessage,
  deriveAgeTierFromAge,
  isEligibleForOpportunity,
  isSafeExternalUrl,
  OtpChannel,
  rankUniversalSearch,
  requiresGuardianConsent,
  SearchableItem,
  validateActionConsent,
} from './src/utils/ecosystemRules.ts';
import {
  createOtpSessionToken,
  issueOtpChallenge,
  verifyOtpChallenge,
} from './src/server/otpAuthService.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'OlymGate Ecosystem API' });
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

  // Phone or Gmail/Email OTP Authentication — Verify 6-digit OTP & issue signed Bearer session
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

      res.json({ token, profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'OTP verification failed.';
      res.status(400).json({ error: msg });
    }
  });

  // Bootstrap full workspace state (works for Firebase, OTP sessions, and Guest Explorer)
  app.get('/api/bootstrap', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
      const profile = await getOrCreateUserProfile({
        uid,
        email: req.user?.email ?? 'explorer@olymgate.org',
        displayName: req.user?.name,
        phoneNumber: req.user?.phoneNumber ?? null,
      });

      const data = await getAllWorkspaceData(uid);
      res.json({
        isAuthenticated: !req.isGuest,
        isAdmin:
          profile.role === 'admin' ||
          profile.email.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
        profile,
        connectedModels: getConnectedModels(),
        providerStatus: getExtensibleProviderStatus(),
        paymentsEnabled: false,
        ...data,
      });
    } catch (error) {
      console.error('Bootstrap error:', error);
      res.status(500).json({ error: 'Unable to load workspace data. Please retry.' });
    }
  });

  // Profile, "Who Are You?" Onboarding & Editable Brand Identity update
  app.put('/api/profile', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
        if (!Number.isInteger(parsedAge) || parsedAge < 8 || parsedAge > 110) {
          return res.status(400).json({ error: 'Please enter a valid age between 8 and 110.' });
        }
        nextAge = parsedAge;
        requestedAgeTier = deriveAgeTierFromAge(parsedAge);
      }

      const guardianEmail =
        typeof body.guardianEmail === 'string' ? body.guardianEmail.trim() : current.guardianEmail;

      if (requiresGuardianConsent(requestedAgeTier) && !guardianEmail) {
        return res.status(400).json({
          error: 'Guardian email is required for youth accounts under 18.',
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
          guardianConsentVerified:
            requestedAgeTier === 'adult_18_plus'
              ? true
              : Boolean(body.guardianConsentVerified ?? current.guardianConsentVerified),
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
            typeof body.themePreset === 'string' ? body.themePreset.slice(0, 40) : current.themePreset,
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

  // AI Memory CRUD
  app.post('/api/ai/memory', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

  app.delete('/api/ai/memory/:id', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

      const memories = await db
        .select()
        .from(aiMemoryItems)
        .where(eq(aiMemoryItems.userUid, uid));

      const result = await runOlymGateAI({
        prompt,
        mode,
        learningLevel,
        modelId,
        documentText,
        language,
        memoryItems: memories.filter((m) => m.isActive).map((m) => `[${m.category}] ${m.content}`),
      });

      const [log] = await db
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
        .returning();

      res.json({ ...result, usageLog: log });
    } catch (error: unknown) {
      console.error('AI chat error:', error);
      const message =
        error instanceof Error ? error.message : 'AI service temporarily unavailable.';
      res.status(500).json({ error: message });
    }
  });

  // OlymGate AI Engine — Parallel multi-model comparison
  app.post('/api/ai/compare', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'clarity';
      const learningLevel =
        typeof req.body?.learningLevel === 'string' ? req.body.learningLevel : 'intermediate';
      const documentText =
        typeof req.body?.documentText === 'string' ? req.body.documentText : undefined;

      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a prompt to compare models.' });
      }

      const memories = await db
        .select()
        .from(aiMemoryItems)
        .where(eq(aiMemoryItems.userUid, uid));

      const comparisons = await runParallelComparison({
        prompt,
        mode,
        learningLevel,
        documentText,
        memoryItems: memories.filter((m) => m.isActive).map((m) => `[${m.category}] ${m.content}`),
      });

      const logs = await Promise.all(
        comparisons.map((c) =>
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
      );

      res.json({ comparisons, usageLogs: logs });
    } catch (error: unknown) {
      console.error('AI compare error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Parallel model comparison failed.',
      });
    }
  });

  // Voice AI — Gemini 3.8 TTS
  app.post('/api/ai/tts', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const voiceName = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Kore';
      const style = typeof req.body?.style === 'string' ? req.body.style : undefined;

      if (!text) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }

      const audio = await synthesizeSpeech({ text, voiceName, style });
      res.json(audio);
    } catch (error: unknown) {
      console.error('TTS error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Speech synthesis failed.',
      });
    }
  });

  // Voice AI — Gemini 3.5 Audio Transcription
  app.post('/api/ai/transcribe', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const base64Audio =
        typeof req.body?.base64Audio === 'string' ? req.body.base64Audio : '';
      const mimeType =
        typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
      const language = typeof req.body?.language === 'string' ? req.body.language : undefined;

      if (!base64Audio) {
        return res.status(400).json({ error: 'Audio recording data is required.' });
      }

      const result = await transcribeAudioBase64({ base64Audio, mimeType, language });
      res.json(result);
    } catch (error: unknown) {
      console.error('Transcribe error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Audio transcription failed.',
      });
    }
  });

  // MindLink — Connection Request
  app.post('/api/mindlink/connect', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';

      if (!targetUid || targetUid === uid) {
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
  app.post('/api/mindlink/communities', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/mindlink/messages', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
      const channelType = req.body?.channelType === 'direct' ? 'direct' : 'community';
      const channelId = String(req.body?.channelId ?? '').trim();
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

      if (!channelId || !content) {
        return res.status(400).json({ error: 'Message content and channel are required.' });
      }

      const [sender] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
      if (!sender) return res.status(404).json({ error: 'Sender profile not found.' });

      if (channelType === 'direct') {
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
  app.post('/api/skills', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

  app.patch('/api/skills/:id', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/mentors/:id/book', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/projects', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

      const [created] = await db
        .insert(innovationProjects)
        .values({
          title: title.slice(0, 120),
          field,
          problemStatement: problemStatement.slice(0, 600),
          solutionSummary: solutionSummary.slice(0, 600),
          stage: 'idea',
          creatorUid: uid,
          creatorName,
          teamMembers: [creatorName],
          milestones: [
            { id: 'm1', title: 'Problem validation & literature scan', done: false },
            { id: 'm2', title: 'Initial prototype specification', done: false },
          ],
        })
        .returning();

      res.status(201).json({ project: created });
    } catch (error) {
      console.error('Project create error:', error);
      res.status(500).json({ error: 'Failed to publish innovation project.' });
    }
  });

  app.patch('/api/projects/:id', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

      res.json({ project: updated });
    } catch (error) {
      console.error('Project patch error:', error);
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });

  // Opportunities — Bookmark toggle
  app.post('/api/opportunities/:id/bookmark', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/action-agent/prepare', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

  app.patch('/api/action-agent/applications/:id', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/marketplace', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

  app.post('/api/service-orders', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
      const listingId = Number(req.body?.listingId);
      const deliveryMode = req.body?.deliveryMode === 'local_delivery' ? 'local_delivery' : 'pickup';
      const quotationNote =
        typeof req.body?.quotationNote === 'string' ? req.body.quotationNote.trim() : '';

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
        })
        .returning();

      await db.insert(notifications).values({
        userUid: uid,
        title: 'Quotation Request Logged',
        message: `Requested a ${deliveryMode.replace('_', ' ')} quotation for "${listing.title}". Online payments remain disabled until verified processors are configured.`,
        category: 'marketplace',
      });

      res.status(201).json({ order });
    } catch (error) {
      console.error('Service order error:', error);
      res.status(500).json({ error: 'Failed to submit order quotation request.' });
    }
  });

  // Knowledge Library — Add Resource
  app.post('/api/knowledge', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/notifications/read', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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
  app.post('/api/reports', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.effectiveUid ?? GUEST_WORKSPACE_UID;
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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OlymGate full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OlymGate server:', err);
  process.exit(1);
});
