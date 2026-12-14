import type { Express } from 'express';
import { and, desc, eq, or } from 'drizzle-orm';
import { GoogleGenAI } from '@google/genai';
import { db } from '../db/index.ts';
import {
  communities,
  moderationReports,
  nexusCommPrefs,
  nexusMeetingNotes,
  nexusMessages,
  nexusRooms,
  nexusUserBlocks,
  users,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getOrCreateUserProfile } from '../db/repository.ts';
import { canSendDirectMessage, type AgeGroupTier } from '../utils/ecosystemRules.ts';
import {
  NEXUS_SUPPORTED_LANGUAGES,
  buildDirectChannelId,
  getLanguageLabel,
  isCommunicationBlocked,
  validateNexusMediaDataUrl,
  type NexusMediaType,
} from '../utils/nexusRules.ts';
import type { NexusRealtimeHub } from './nexusRealtime.ts';

function getStandardGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      timeout: 10000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

async function generateNexusJsonWithFallback(
  ai: GoogleGenAI,
  contents: string
): Promise<{ text: string; modelUsed: string }> {
  const models = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ] as const;

  let lastErr: unknown = null;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          responseMimeType: 'application/json',
        },
      });
      const text = (response.text ?? '').trim();
      if (text) {
        return { text, modelUsed: model };
      }
      lastErr = new Error(`${model} returned empty JSON`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gemini request failed.');
}

function isRealMemberUid(uid: string): boolean {
  return (
    Boolean(uid) &&
    !uid.startsWith('seed-') &&
    uid !== 'olymgate-explorer-guest'
  );
}

export function registerNexusRoutes(app: Express, nexusHub: NexusRealtimeHub) {
  /**
   * GET /api/nexus/overview
   * Returns real authenticated members (excluding seeds and blocked accounts), real WebSocket online UIDs,
   * real global rooms / collaboration sessions / communities, meeting intelligence notes, and user's comm prefs.
   */
  app.get('/api/nexus/overview', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const viewerUid = req.user?.uid ?? null;
      const [allUsers, allRooms, allCommunities, allBlocks, userPrefsRows, recentNotes] =
        await Promise.all([
          db.select().from(users).orderBy(desc(users.createdAt)).limit(120),
          db.select().from(nexusRooms).orderBy(desc(nexusRooms.createdAt)).limit(100),
          db.select().from(communities).orderBy(desc(communities.createdAt)).limit(60),
          viewerUid
            ? db
                .select()
                .from(nexusUserBlocks)
                .where(
                  or(
                    eq(nexusUserBlocks.blockerUid, viewerUid),
                    eq(nexusUserBlocks.blockedUid, viewerUid)
                  )
                )
            : Promise.resolve([]),
          viewerUid
            ? db
                .select()
                .from(nexusCommPrefs)
                .where(eq(nexusCommPrefs.userUid, viewerUid))
                .limit(1)
            : Promise.resolve([]),
          db.select().from(nexusMeetingNotes).orderBy(desc(nexusMeetingNotes.createdAt)).limit(30),
        ]);

      const allPrefs = await db.select().from(nexusCommPrefs).limit(150);
      const prefsByUid = new Map(allPrefs.map((p) => [p.userUid, p]));

      const onlineUids = nexusHub.getOnlineUids();
      const onlineSet = new Set(onlineUids);
      const roomCounts = nexusHub.getRoomParticipantCounts();

      const blockedByMe = viewerUid
        ? allBlocks.filter((b) => b.blockerUid === viewerUid).map((b) => b.blockedUid)
        : [];

      const members = allUsers
        .filter((u) => isRealMemberUid(u.uid))
        .filter((u) => !viewerUid || !isCommunicationBlocked(viewerUid, u.uid, allBlocks))
        .map((u) => {
          const comm = prefsByUid.get(u.uid);
          return {
            uid: u.uid,
            fullName: u.fullName,
            username: u.username,
            role: u.role,
            country: comm?.country || u.country || 'Global',
            preferredLanguage: comm?.preferredLanguage || 'en',
            spokenLanguages: comm?.spokenLanguages?.length ? comm.spokenLanguages : ['en'],
            interests: Array.isArray(u.interests) ? u.interests.slice(0, 6) : [],
            bio: u.bio || '',
            avatarUrl: u.avatarUrl,
            allowDirectMessages: u.allowDirectMessages,
            allowCalls: comm ? comm.allowCalls : true,
            allowGlobalConnect: comm ? comm.allowGlobalConnect : true,
            isOnline: onlineSet.has(u.uid),
          };
        })
        .filter((m) => m.uid === viewerUid || m.allowGlobalConnect);

      const prefs = userPrefsRows[0] ?? {
        userUid: viewerUid ?? '',
        preferredLanguage: 'en',
        country: 'Global',
        spokenLanguages: ['en'],
        allowCalls: true,
        allowGlobalConnect: true,
      };

      res.json({
        onlineUids,
        roomCounts,
        supportedLanguages: NEXUS_SUPPORTED_LANGUAGES,
        members,
        rooms: allRooms.map((r) => ({
          ...r,
          activeCount: roomCounts[`room:${r.id}`] ?? 0,
        })),
        communities: allCommunities,
        meetingNotes: recentNotes,
        blockedUids: blockedByMe,
        prefs,
      });
    } catch (err) {
      console.error('GET /api/nexus/overview error:', err);
      res.status(500).json({ error: 'Unable to load NEXUS Global Communication Network.' });
    }
  });

  /**
   * PUT /api/nexus/prefs
   * Updates user's preferred translation language, country, spoken languages, and calling/connect permissions.
   */
  app.put('/api/nexus/prefs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const preferredLanguage = String(req.body?.preferredLanguage ?? 'en').trim().slice(0, 12);
      const country = String(req.body?.country ?? 'Global').trim().slice(0, 60);
      const spokenLanguages = Array.isArray(req.body?.spokenLanguages)
        ? req.body.spokenLanguages
            .map((l: unknown) => String(l).trim().slice(0, 12))
            .filter(Boolean)
            .slice(0, 8)
        : [preferredLanguage];
      const allowCalls = req.body?.allowCalls !== false;
      const allowGlobalConnect = req.body?.allowGlobalConnect !== false;

      const existing = await db
        .select()
        .from(nexusCommPrefs)
        .where(eq(nexusCommPrefs.userUid, uid))
        .limit(1);

      if (existing.length > 0) {
        const [updated] = await db
          .update(nexusCommPrefs)
          .set({
            preferredLanguage,
            country,
            spokenLanguages,
            allowCalls,
            allowGlobalConnect,
            updatedAt: new Date(),
          })
          .where(eq(nexusCommPrefs.userUid, uid))
          .returning();
        return res.json({ prefs: updated });
      }

      const [inserted] = await db
        .insert(nexusCommPrefs)
        .values({
          userUid: uid,
          preferredLanguage,
          country,
          spokenLanguages,
          allowCalls,
          allowGlobalConnect,
        })
        .returning();
      res.json({ prefs: inserted });
    } catch (err) {
      console.error('PUT /api/nexus/prefs error:', err);
      res.status(500).json({ error: 'Failed to save NEXUS communication preferences.' });
    }
  });

  /**
   * POST /api/nexus/block & DELETE /api/nexus/block/:targetUid
   * Real privacy blocking persisted in Cloud SQL and enforced in messaging & WebRTC calls.
   */
  app.post('/api/nexus/block', requireAuth, async (req: AuthRequest, res) => {
    try {
      const blockerUid = req.user!.uid;
      const blockedUid = String(req.body?.targetUid ?? '').trim();
      const reason = String(req.body?.reason ?? '').trim().slice(0, 240);
      const alsoReport = req.body?.alsoReport === true;

      if (!blockedUid || blockedUid === blockerUid) {
        return res.status(400).json({ error: 'Valid target user ID required.' });
      }

      const existing = await db
        .select()
        .from(nexusUserBlocks)
        .where(
          and(
            eq(nexusUserBlocks.blockerUid, blockerUid),
            eq(nexusUserBlocks.blockedUid, blockedUid)
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await db.insert(nexusUserBlocks).values({ blockerUid, blockedUid, reason });
      }

      if (alsoReport) {
        await db.insert(moderationReports).values({
          reporterUid: blockerUid,
          targetType: 'nexus_user',
          targetLabel: blockedUid,
          reason: reason || 'Reported from NEXUS Global Communication Network',
        });
      }

      res.json({ blocked: true, targetUid: blockedUid });
    } catch (err) {
      console.error('POST /api/nexus/block error:', err);
      res.status(500).json({ error: 'Failed to update block list.' });
    }
  });

  app.delete('/api/nexus/block/:targetUid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const blockerUid = req.user!.uid;
      const blockedUid = String(req.params.targetUid ?? '').trim();
      await db
        .delete(nexusUserBlocks)
        .where(
          and(
            eq(nexusUserBlocks.blockerUid, blockerUid),
            eq(nexusUserBlocks.blockedUid, blockedUid)
          )
        );
      res.json({ unblocked: true, targetUid: blockedUid });
    } catch (err) {
      console.error('DELETE /api/nexus/block error:', err);
      res.status(500).json({ error: 'Failed to unblock user.' });
    }
  });

  /**
   * GET /api/nexus/rooms & POST /api/nexus/rooms
   * Global Rooms, Meet & Collaborate sessions, and Global Communities persisted in Cloud SQL.
   */
  app.get('/api/nexus/rooms', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const roomType = typeof req.query.roomType === 'string' ? req.query.roomType.trim() : '';
      const rows = roomType
        ? await db
            .select()
            .from(nexusRooms)
            .where(eq(nexusRooms.roomType, roomType))
            .orderBy(desc(nexusRooms.createdAt))
            .limit(80)
        : await db.select().from(nexusRooms).orderBy(desc(nexusRooms.createdAt)).limit(100);
      const roomCounts = nexusHub.getRoomParticipantCounts();
      res.json({
        rooms: rows.map((r) => ({ ...r, activeCount: roomCounts[`room:${r.id}`] ?? 0 })),
      });
    } catch (err) {
      console.error('GET /api/nexus/rooms error:', err);
      res.status(500).json({ error: 'Failed to load NEXUS rooms.' });
    }
  });

  app.post('/api/nexus/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });
      const name = String(req.body?.name ?? '').trim().slice(0, 100);
      const topic = String(req.body?.topic ?? 'Global Discussion').trim().slice(0, 60);
      const country = String(req.body?.country ?? 'Global').trim().slice(0, 60);
      const language = String(req.body?.language ?? 'en').trim().slice(0, 12);
      const rawType = String(req.body?.roomType ?? 'global_room');
      const roomType =
        rawType === 'meet_collab' || rawType === 'community' ? rawType : 'global_room';
      const description = String(req.body?.description ?? '').trim().slice(0, 500);
      const agenda = String(req.body?.agenda ?? '').trim().slice(0, 500);

      if (name.length < 3) {
        return res.status(400).json({ error: 'Room or community name must be at least 3 characters.' });
      }

      const [room] = await db
        .insert(nexusRooms)
        .values({
          name,
          topic,
          country,
          language,
          roomType,
          description,
          agenda,
          creatorUid: profile.uid,
          creatorName: profile.fullName,
        })
        .returning();

      res.status(201).json({ room: { ...room, activeCount: 0 } });
    } catch (err) {
      console.error('POST /api/nexus/rooms error:', err);
      res.status(500).json({ error: 'Failed to create NEXUS room.' });
    }
  });

  /**
   * GET /api/nexus/messages?channelType=room|direct&channelId=...
   * Fetches persisted Universal Chat messages. Direct channels strictly enforce participant-only access.
   */
  app.get('/api/nexus/messages', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const channelType = req.query.channelType === 'direct' ? 'direct' : 'room';
      const channelId = String(req.query.channelId ?? '').trim().slice(0, 140);
      if (!channelId) {
        return res.status(400).json({ error: 'channelId is required.' });
      }

      if (channelType === 'direct') {
        const viewerUid = req.user?.uid;
        if (!viewerUid) {
          return res.status(401).json({ error: 'Sign in to view direct messages.' });
        }
        const parts = channelId.split(':');
        if (parts.length !== 3 || parts[0] !== 'dm' || (parts[1] !== viewerUid && parts[2] !== viewerUid)) {
          return res.status(403).json({ error: 'You do not have access to this direct conversation.' });
        }
      }

      const rows = await db
        .select()
        .from(nexusMessages)
        .where(
          and(
            eq(nexusMessages.channelType, channelType),
            eq(nexusMessages.channelId, channelId)
          )
        )
        .orderBy(desc(nexusMessages.createdAt))
        .limit(80);

      // Hide messages from blocked users if signed in
      let blockedSet = new Set<string>();
      if (req.user?.uid) {
        const blocks = await db
          .select()
          .from(nexusUserBlocks)
          .where(
            or(
              eq(nexusUserBlocks.blockerUid, req.user.uid),
              eq(nexusUserBlocks.blockedUid, req.user.uid)
            )
          );
        for (const b of blocks) {
          blockedSet.add(b.blockerUid === req.user.uid ? b.blockedUid : b.blockerUid);
        }
      }

      const filtered = rows
        .reverse()
        .filter((m) => !blockedSet.has(m.senderUid));

      res.json({ messages: filtered });
    } catch (err) {
      console.error('GET /api/nexus/messages error:', err);
      res.status(500).json({ error: 'Failed to load messages.' });
    }
  });

  /**
   * POST /api/nexus/messages
   * Persists Universal Chat text, image, document, or voice note in Cloud SQL & broadcasts in real time over /ws/nexus.
   */
  app.post('/api/nexus/messages', requireAuth, async (req: AuthRequest, res) => {
    try {
      const sender = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      const channelType = req.body?.channelType === 'direct' ? 'direct' : 'room';
      let channelId = String(req.body?.channelId ?? '').trim().slice(0, 140);
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      const content = String(req.body?.content ?? '').trim().slice(0, 4000);
      const rawMediaType = String(req.body?.mediaType ?? 'text');
      const mediaType: NexusMediaType =
        rawMediaType === 'image' || rawMediaType === 'document' || rawMediaType === 'voice'
          ? rawMediaType
          : 'text';
      const mediaName = String(req.body?.mediaName ?? '').trim().slice(0, 140);
      const mediaDataUrl =
        typeof req.body?.mediaDataUrl === 'string' ? req.body.mediaDataUrl.trim() : null;
      const sourceLanguage = String(req.body?.sourceLanguage ?? 'auto').trim().slice(0, 12);

      if (mediaType === 'text' && !content) {
        return res.status(400).json({ error: 'Message content cannot be empty.' });
      }

      const validation = validateNexusMediaDataUrl(mediaType, mediaDataUrl);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.reason || 'Invalid attachment.' });
      }

      let recipientUids: string[] | undefined;

      if (channelType === 'direct') {
        const peerUid = targetUid || (() => {
          const parts = channelId.split(':');
          if (parts.length === 3 && parts[0] === 'dm') {
            return parts[1] === sender.uid ? parts[2] : parts[1];
          }
          return '';
        })();

        if (!peerUid || peerUid === sender.uid) {
          return res.status(400).json({ error: 'Valid recipient user is required for direct messaging.' });
        }

        const [targetRows, blocks] = await Promise.all([
          db.select().from(users).where(eq(users.uid, peerUid)).limit(1),
          db
            .select()
            .from(nexusUserBlocks)
            .where(
              or(
                eq(nexusUserBlocks.blockerUid, sender.uid),
                eq(nexusUserBlocks.blockedUid, sender.uid)
              )
            ),
        ]);

        if (isCommunicationBlocked(sender.uid, peerUid, blocks)) {
          return res.status(403).json({ error: 'Direct messaging is blocked between these accounts.' });
        }

        const recipient = targetRows[0];
        if (!recipient) {
          return res.status(404).json({ error: 'Recipient account not found.' });
        }

        const dmPolicy = canSendDirectMessage(
          (sender.ageTier || 'adult_18_plus') as AgeGroupTier,
          (recipient.ageTier || 'adult_18_plus') as AgeGroupTier,
          recipient.allowDirectMessages
        );
        if (!dmPolicy.allowed) {
          return res.status(403).json({ error: dmPolicy.reason || 'Direct messaging is restricted.' });
        }

        channelId = buildDirectChannelId(sender.uid, peerUid);
        recipientUids = [sender.uid, peerUid];
      } else if (!channelId) {
        return res.status(400).json({ error: 'Room channelId is required.' });
      }

      const [saved] = await db
        .insert(nexusMessages)
        .values({
          channelType,
          channelId,
          senderUid: sender.uid,
          senderName: sender.fullName,
          content,
          mediaType,
          mediaName,
          mediaDataUrl: mediaType === 'text' ? null : mediaDataUrl,
          sourceLanguage,
        })
        .returning();

      const serialized = {
        ...saved,
        createdAt: saved.createdAt.toISOString(),
      };

      nexusHub.broadcastMessage(serialized, recipientUids);
      res.status(201).json({ message: serialized });
    } catch (err) {
      console.error('POST /api/nexus/messages error:', err);
      res.status(500).json({ error: 'Failed to send message.' });
    }
  });

  /**
   * POST /api/nexus/translate
   * Real translation via active Gemini Flash models. Never returns fake/simulated translations.
   */
  app.post('/api/nexus/translate', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const text = String(req.body?.text ?? '').trim().slice(0, 3500);
      const targetLanguage = String(req.body?.targetLanguage ?? 'en').trim().slice(0, 24);
      const sourceLanguage = String(req.body?.sourceLanguage ?? 'auto').trim().slice(0, 24);

      if (!text) {
        return res.status(400).json({ error: 'Text to translate is required.' });
      }

      const ai = getStandardGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Live Translation requires GEMINI_API_KEY configured on the server.',
        });
      }

      const targetLabel = getLanguageLabel(targetLanguage);
      const sourceHint =
        sourceLanguage && sourceLanguage !== 'auto'
          ? `The source language is ${getLanguageLabel(sourceLanguage)}.`
          : 'Auto-detect the source language.';

      const { text: raw, modelUsed } = await generateNexusJsonWithFallback(
        ai,
        [
          'You are NEXUS Live Translate, a precise multilingual interpreter.',
          sourceHint,
          `Translate the following message accurately and naturally into ${targetLabel}.`,
          'Return ONLY valid JSON with keys: {"detectedSourceLanguage":"<language name>","translatedText":"<translated message>"}.',
          'Do not wrap in markdown code fences.',
          `Message:\n${text}`,
        ].join('\n')
      );
      let parsed: { detectedSourceLanguage?: string; translatedText?: string } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { detectedSourceLanguage: sourceLanguage, translatedText: raw };
      }

      if (!parsed.translatedText) {
        return res.status(502).json({ error: 'Translation service returned an empty response.' });
      }

      res.json({
        translatedText: parsed.translatedText,
        detectedSourceLanguage: parsed.detectedSourceLanguage || sourceLanguage,
        targetLanguage,
        targetLanguageLabel: targetLabel,
        provider: modelUsed,
      });
    } catch (err) {
      console.error('POST /api/nexus/translate error:', err);
      res.status(502).json({ error: 'Live translation request failed. Please try again.' });
    }
  });

  /**
   * POST /api/nexus/meeting-intelligence
   * Optional OMNARIS-powered meeting summary, key decisions, and action items from real room history or notes.
   */
  app.post('/api/nexus/meeting-intelligence', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      const roomId = req.body?.roomId ? Number(req.body.roomId) : null;
      const title = String(req.body?.title ?? 'NEXUS Meeting Summary').trim().slice(0, 120);
      let transcript = String(req.body?.transcript ?? '').trim().slice(0, 12000);

      if (!transcript && roomId && Number.isFinite(roomId)) {
        const roomMsgs = await db
          .select()
          .from(nexusMessages)
          .where(
            and(
              eq(nexusMessages.channelType, 'room'),
              eq(nexusMessages.channelId, `room:${roomId}`)
            )
          )
          .orderBy(desc(nexusMessages.createdAt))
          .limit(60);

        transcript = roomMsgs
          .reverse()
          .filter((m) => m.content.trim().length > 0)
          .map((m) => `${m.senderName}: ${m.content}`)
          .join('\n');
      }

      if (transcript.length < 20) {
        return res.status(400).json({
          error:
            'Provide at least 20 characters of meeting notes or select a room with real conversation messages.',
        });
      }

      const ai = getStandardGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Meeting Intelligence requires GEMINI_API_KEY configured on the server.',
        });
      }

      const { text: raw } = await generateNexusJsonWithFallback(
        ai,
        [
          'You are OMNARIS Meeting Intelligence inside OlymGate NEXUS.',
          'Analyze the following real discussion transcript and produce ONLY valid JSON with keys:',
          '{"summary":"concise 2-4 sentence executive summary","decisions":["decision 1"],"actionItems":["owner + concrete next step"]}',
          'Never invent attendees or commitments that are not present in the transcript.',
          `Transcript:\n${transcript}`,
        ].join('\n')
      );
      let parsed: { summary?: string; decisions?: string[]; actionItems?: string[] };
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { summary: raw, decisions: [], actionItems: [] };
      }

      const summary = String(parsed.summary || '').trim();
      const decisions = Array.isArray(parsed.decisions)
        ? parsed.decisions.map((d) => String(d).trim()).filter(Boolean).slice(0, 10)
        : [];
      const actionItems = Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((a) => String(a).trim()).filter(Boolean).slice(0, 12)
        : [];

      const [saved] = await db
        .insert(nexusMeetingNotes)
        .values({
          roomId: roomId && Number.isFinite(roomId) ? roomId : null,
          authorUid: profile.uid,
          authorName: profile.fullName,
          title,
          summary: summary || 'Summary generated.',
          decisions,
          actionItems,
        })
        .returning();

      res.status(201).json({ note: saved });
    } catch (err) {
      console.error('POST /api/nexus/meeting-intelligence error:', err);
      res.status(502).json({ error: 'Unable to generate meeting intelligence right now.' });
    }
  });
}
