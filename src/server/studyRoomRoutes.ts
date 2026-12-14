import type { Express } from 'express';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { classifyAiError } from '../utils/aiErrorClassifier.ts';
import {
  STUDY_ROOM_LIMITS,
  buildAiDoubtSolverPrompt,
  buildAiModerationPrompt,
  buildRoomNotesSummaryPrompt,
  buildSafeSlugId,
  getStudyTopicById,
  normalizeStudyTopicId,
  parseAiModerationVerdict,
  preScreenStudyContent,
  sanitizeRoomText,
  sanitizeStudyTags,
  toggleUpvoteList,
  type ModerationVerdict,
  type StudyRoomDoubt,
  type StudyRoomMessage,
  type StudyRoomNote,
} from '../utils/studyRoomRules.ts';
import { generateParallelFast } from './multiProviderEngine.ts';
import type { StudyRoomRealtimeHub } from './studyRoomRealtime.ts';

function resolveActor(req: AuthRequest): { uid: string; displayName: string } {
  const authUid = req.user?.uid;
  const bodyUid = sanitizeRoomText(req.body?.authorUid, 128);
  const uid =
    authUid ||
    (bodyUid && STUDY_ROOM_LIMITS.idPattern.test(bodyUid)
      ? bodyUid
      : `student-${Date.now().toString(36)}`);
  const displayName =
    sanitizeRoomText(req.body?.authorName, STUDY_ROOM_LIMITS.displayNameMax) ||
    sanitizeRoomText(req.user?.name, STUDY_ROOM_LIMITS.displayNameMax) ||
    'Student';
  return { uid, displayName };
}

async function moderateStudySubmission(params: {
  roomName: string;
  topicLabel: string;
  contentType: 'message' | 'note' | 'doubt' | 'reply' | 'room';
  content: string;
  aiModerationEnabled: boolean;
}): Promise<ModerationVerdict> {
  // 1. Instant deterministic pre-screen for explicit abuse, spam flooding, exam cheating, or PII
  const preVerdict = preScreenStudyContent(params.content);
  if (preVerdict) {
    return preVerdict;
  }

  if (!params.aiModerationEnabled) {
    return {
      decision: 'approved',
      reason: 'Published to study room.',
      category: 'clean',
      aiPowered: false,
    };
  }

  // 2. Live Gemini AI Moderation check (fast lane, graceful fail-open on transient network hiccup so learners aren't stalled)
  try {
    const { systemInstruction, userPrompt } = buildAiModerationPrompt({
      roomName: params.roomName,
      topicLabel: params.topicLabel,
      contentType: params.contentType,
      content: params.content,
    });
    const raw = await generateParallelFast({
      systemInstruction,
      userPrompt,
      preferredModel: 'gemini-3.5-flash-lite',
      thinkingLevel: 'MINIMAL',
      maxTokens: 220,
      fastRace: false,
    });
    return parseAiModerationVerdict(raw);
  } catch {
    return {
      decision: 'approved',
      reason: 'Approved via safety pre-screen.',
      category: 'clean',
      aiPowered: false,
    };
  }
}

export function registerStudyRoomRoutes(app: Express, hub: StudyRoomRealtimeHub): void {
  /**
   * GET /api/study-rooms
   * Lists all topic-based virtual study rooms with real connected peer counts.
   */
  app.get('/api/study-rooms', optionalAuth, (req, res) => {
    const topicId = typeof req.query.topicId === 'string' ? req.query.topicId : undefined;
    res.json({ rooms: hub.listRooms(topicId) });
  });

  /**
   * POST /api/study-rooms
   * Creates a new AI-moderated topic-based virtual study room.
   */
  app.post('/api/study-rooms', optionalAuth, async (req: AuthRequest, res) => {
    const name = sanitizeRoomText(req.body?.name, STUDY_ROOM_LIMITS.roomNameMax);
    const description = sanitizeRoomText(
      req.body?.description,
      STUDY_ROOM_LIMITS.roomDescriptionMax
    );
    const topicId = normalizeStudyTopicId(
      typeof req.body?.topicId === 'string' ? req.body.topicId : undefined
    );
    const aiModerationEnabled = req.body?.aiModerationEnabled !== false;

    if (name.length < 3) {
      return res.status(400).json({ error: 'Room name must be at least 3 characters.' });
    }
    if (description.length < 6) {
      return res.status(400).json({ error: 'Add a short study goal description for your room.' });
    }

    const topic = getStudyTopicById(topicId);
    const actor = resolveActor(req);

    const verdict = await moderateStudySubmission({
      roomName: name,
      topicLabel: topic.label,
      contentType: 'room',
      content: `${name}\n${description}`,
      aiModerationEnabled: true,
    });

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const id = buildSafeSlugId('room', name);
    const room = hub.createRoom({
      id,
      name,
      topicId,
      description,
      createdByUid: actor.uid,
      createdByName: actor.displayName,
      aiModerationEnabled,
    });

    return res.status(201).json({ room, moderation: verdict });
  });

  /**
   * GET /api/study-rooms/:roomId
   * Fetches full authoritative room state (participants, messages, shared notes, doubts, moderation events).
   */
  app.get('/api/study-rooms/:roomId', optionalAuth, (req, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    return res.json(snapshot);
  });

  /**
   * POST /api/study-rooms/:roomId/messages
   * Posts an AI-moderated message to the room and broadcasts live via WebSockets.
   * Mentions of @AI / @moderator trigger a real Gemini collaborative response.
   */
  app.post('/api/study-rooms/:roomId/messages', optionalAuth, async (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }

    const content = sanitizeRoomText(req.body?.content, STUDY_ROOM_LIMITS.messageMax);
    if (!content) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const actor = resolveActor(req);
    const topic = getStudyTopicById(snapshot.room.topicId);

    const verdict = await moderateStudySubmission({
      roomName: snapshot.room.name,
      topicLabel: topic.label,
      contentType: 'message',
      content,
      aiModerationEnabled: snapshot.room.aiModerationEnabled,
    });

    if (verdict.decision !== 'approved') {
      hub.recordModerationEvent(roomId, {
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        targetType: 'message',
        decision: verdict.decision,
        reason: verdict.reason,
        authorName: actor.displayName,
        createdAt: new Date().toISOString(),
      });
    }

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const message: StudyRoomMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomId,
      authorUid: actor.uid,
      authorName: actor.displayName,
      role: 'student',
      content,
      moderationStatus: verdict.decision,
      moderationNote: verdict.decision === 'guided' ? verdict.reason : undefined,
      createdAt: new Date().toISOString(),
    };

    hub.addMessage(roomId, message);

    // If student tags @AI or @moderator, trigger a live Gemini moderator reply asynchronously and broadcast it
    if (/(^|\s)@(ai|moderator|omnaris|tutor)\b/i.test(content)) {
      const recentContext = snapshot.messages
        .slice(-6)
        .map((m) => `${m.authorName}: ${m.content.slice(0, 300)}`)
        .join('\n');

      void generateParallelFast({
        systemInstruction: [
          `You are OMNARIS AI Moderator assisting a collaborative peer study room: "${snapshot.room.name}" (${topic.label}).`,
          'Give a clear, accurate, concise answer (3–8 lines of clean Markdown) that helps the peers move forward together.',
        ].join('\n'),
        userPrompt: `Recent room context:\n${recentContext}\n\n${actor.displayName} asked:\n${content}`,
        preferredModel: 'gemini-3.5-flash-lite',
        thinkingLevel: 'MINIMAL',
        maxTokens: 700,
        fastRace: true,
      })
        .then((aiText) => {
          const cleanAi = sanitizeRoomText(aiText, STUDY_ROOM_LIMITS.messageMax);
          if (!cleanAi) return;
          hub.addMessage(roomId, {
            id: `msg-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            roomId,
            authorUid: 'omnaris-ai-moderator',
            authorName: 'OMNARIS AI Moderator',
            role: 'ai-moderator',
            content: cleanAi,
            moderationStatus: 'approved',
            createdAt: new Date().toISOString(),
          });
        })
        .catch(() => undefined);
    }

    return res.status(201).json({ message, moderation: verdict });
  });

  /**
   * POST /api/study-rooms/:roomId/notes
   * Creates a shared collaborative note inside the study room with AI moderation.
   */
  app.post('/api/study-rooms/:roomId/notes', optionalAuth, async (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }

    const title = sanitizeRoomText(req.body?.title, STUDY_ROOM_LIMITS.noteTitleMax);
    const content = sanitizeRoomText(req.body?.content, STUDY_ROOM_LIMITS.noteContentMax);
    const tags = sanitizeStudyTags(req.body?.tags);

    if (!title || !content) {
      return res.status(400).json({ error: 'Both note title and note content are required.' });
    }

    const actor = resolveActor(req);
    const topic = getStudyTopicById(snapshot.room.topicId);

    const verdict = await moderateStudySubmission({
      roomName: snapshot.room.name,
      topicLabel: topic.label,
      contentType: 'note',
      content: `${title}\n${content}`,
      aiModerationEnabled: snapshot.room.aiModerationEnabled,
    });

    if (verdict.decision !== 'approved') {
      hub.recordModerationEvent(roomId, {
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        targetType: 'note',
        decision: verdict.decision,
        reason: verdict.reason,
        authorName: actor.displayName,
        createdAt: new Date().toISOString(),
      });
    }

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const now = new Date().toISOString();
    const note: StudyRoomNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomId,
      authorUid: actor.uid,
      authorName: actor.displayName,
      title,
      content,
      tags,
      pinned: false,
      upvoterUids: [actor.uid],
      moderationStatus: verdict.decision,
      moderationNote: verdict.decision === 'guided' ? verdict.reason : undefined,
      createdAt: now,
      updatedAt: now,
    };

    hub.addNote(roomId, note);
    return res.status(201).json({ note, moderation: verdict });
  });

  /**
   * PATCH /api/study-rooms/:roomId/notes/:noteId
   * Updates note content, toggles pin, or toggles upvote live across all room peers.
   */
  app.patch('/api/study-rooms/:roomId/notes/:noteId', optionalAuth, async (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const noteId = sanitizeRoomText(req.params.noteId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    const existing = snapshot.notes.find((n) => n.id === noteId);
    if (!existing) {
      return res.status(404).json({ error: 'Shared note not found.' });
    }

    const actor = resolveActor(req);
    const action = typeof req.body?.action === 'string' ? req.body.action : 'edit';

    if (action === 'upvote') {
      const updated = hub.updateNote(roomId, noteId, (n) => ({
        ...n,
        upvoterUids: toggleUpvoteList(n.upvoterUids, actor.uid),
        updatedAt: new Date().toISOString(),
      }));
      return res.json({ note: updated });
    }

    if (action === 'pin') {
      const updated = hub.updateNote(roomId, noteId, (n) => ({
        ...n,
        pinned: !n.pinned,
        updatedAt: new Date().toISOString(),
      }));
      return res.json({ note: updated });
    }

    const nextTitle = sanitizeRoomText(req.body?.title, STUDY_ROOM_LIMITS.noteTitleMax) || existing.title;
    const nextContent = sanitizeRoomText(req.body?.content, STUDY_ROOM_LIMITS.noteContentMax) || existing.content;
    const nextTags = Array.isArray(req.body?.tags) ? sanitizeStudyTags(req.body.tags) : existing.tags;
    const topic = getStudyTopicById(snapshot.room.topicId);

    const verdict = await moderateStudySubmission({
      roomName: snapshot.room.name,
      topicLabel: topic.label,
      contentType: 'note',
      content: `${nextTitle}\n${nextContent}`,
      aiModerationEnabled: snapshot.room.aiModerationEnabled,
    });

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const updated = hub.updateNote(roomId, noteId, (n) => ({
      ...n,
      title: nextTitle,
      content: nextContent,
      tags: nextTags,
      moderationStatus: verdict.decision,
      moderationNote: verdict.decision === 'guided' ? verdict.reason : undefined,
      updatedAt: new Date().toISOString(),
    }));

    return res.json({ note: updated, moderation: verdict });
  });

  /**
   * DELETE /api/study-rooms/:roomId/notes/:noteId
   */
  app.delete('/api/study-rooms/:roomId/notes/:noteId', optionalAuth, (req, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const noteId = sanitizeRoomText(req.params.noteId, 128);
    const ok = hub.deleteNote(roomId, noteId);
    if (!ok) {
      return res.status(404).json({ error: 'Shared note not found.' });
    }
    return res.json({ deleted: true, noteId });
  });

  /**
   * POST /api/study-rooms/:roomId/doubts
   * Posts a new doubt to the collaborative Doubt Solver board with AI moderation.
   */
  app.post('/api/study-rooms/:roomId/doubts', optionalAuth, async (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }

    const title = sanitizeRoomText(req.body?.title, STUDY_ROOM_LIMITS.doubtTitleMax);
    const details = sanitizeRoomText(req.body?.details, STUDY_ROOM_LIMITS.doubtDetailsMax);
    if (!title || !details) {
      return res.status(400).json({ error: 'Please include both a doubt title and question details.' });
    }

    const actor = resolveActor(req);
    const topic = getStudyTopicById(snapshot.room.topicId);

    const verdict = await moderateStudySubmission({
      roomName: snapshot.room.name,
      topicLabel: topic.label,
      contentType: 'doubt',
      content: `${title}\n${details}`,
      aiModerationEnabled: snapshot.room.aiModerationEnabled,
    });

    if (verdict.decision !== 'approved') {
      hub.recordModerationEvent(roomId, {
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        targetType: 'doubt',
        decision: verdict.decision,
        reason: verdict.reason,
        authorName: actor.displayName,
        createdAt: new Date().toISOString(),
      });
    }

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const now = new Date().toISOString();
    const doubt: StudyRoomDoubt = {
      id: `doubt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomId,
      authorUid: actor.uid,
      authorName: actor.displayName,
      title,
      details,
      status: 'open',
      upvoterUids: [actor.uid],
      replies: [],
      moderationStatus: verdict.decision,
      moderationNote: verdict.decision === 'guided' ? verdict.reason : undefined,
      createdAt: now,
      updatedAt: now,
    };

    hub.addDoubt(roomId, doubt);
    return res.status(201).json({ doubt, moderation: verdict });
  });

  /**
   * POST /api/study-rooms/:roomId/doubts/:doubtId/reply
   * Adds an AI-moderated peer answer to a doubt and broadcasts live.
   */
  app.post('/api/study-rooms/:roomId/doubts/:doubtId/reply', optionalAuth, async (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const doubtId = sanitizeRoomText(req.params.doubtId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    const existing = snapshot.doubts.find((d) => d.id === doubtId);
    if (!existing) {
      return res.status(404).json({ error: 'Doubt not found.' });
    }

    const content = sanitizeRoomText(req.body?.content, STUDY_ROOM_LIMITS.doubtReplyMax);
    if (!content) {
      return res.status(400).json({ error: 'Answer cannot be empty.' });
    }

    const actor = resolveActor(req);
    const topic = getStudyTopicById(snapshot.room.topicId);

    const verdict = await moderateStudySubmission({
      roomName: snapshot.room.name,
      topicLabel: topic.label,
      contentType: 'reply',
      content,
      aiModerationEnabled: snapshot.room.aiModerationEnabled,
    });

    if (verdict.decision !== 'approved') {
      hub.recordModerationEvent(roomId, {
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        targetType: 'reply',
        decision: verdict.decision,
        reason: verdict.reason,
        authorName: actor.displayName,
        createdAt: new Date().toISOString(),
      });
    }

    if (verdict.decision === 'blocked') {
      return res.status(422).json({
        error: verdict.reason,
        blocked: true,
        moderation: verdict,
      });
    }

    const now = new Date().toISOString();
    const updated = hub.updateDoubt(roomId, doubtId, (d) => ({
      ...d,
      status: d.status === 'open' ? 'peer-answered' : d.status,
      replies: [
        ...d.replies,
        {
          id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          authorUid: actor.uid,
          authorName: actor.displayName,
          role: 'student',
          content,
          createdAt: now,
        },
      ],
      updatedAt: now,
    }));

    return res.status(201).json({ doubt: updated, moderation: verdict });
  });

  /**
   * PATCH /api/study-rooms/:roomId/doubts/:doubtId
   * Toggles doubt upvote or marks doubt resolved/open.
   */
  app.patch('/api/study-rooms/:roomId/doubts/:doubtId', optionalAuth, (req: AuthRequest, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const doubtId = sanitizeRoomText(req.params.doubtId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    const actor = resolveActor(req);
    const action = typeof req.body?.action === 'string' ? req.body.action : 'resolve';

    if (action === 'upvote') {
      const updated = hub.updateDoubt(roomId, doubtId, (d) => ({
        ...d,
        upvoterUids: toggleUpvoteList(d.upvoterUids, actor.uid),
        updatedAt: new Date().toISOString(),
      }));
      if (!updated) return res.status(404).json({ error: 'Doubt not found.' });
      return res.json({ doubt: updated });
    }

    if (action === 'accept-reply') {
      const replyId = sanitizeRoomText(req.body?.replyId, 128);
      const updated = hub.updateDoubt(roomId, doubtId, (d) => ({
        ...d,
        status: 'resolved',
        replies: d.replies.map((r) => ({ ...r, isAccepted: r.id === replyId })),
        updatedAt: new Date().toISOString(),
      }));
      if (!updated) return res.status(404).json({ error: 'Doubt not found.' });
      return res.json({ doubt: updated });
    }

    const updated = hub.updateDoubt(roomId, doubtId, (d) => ({
      ...d,
      status: d.status === 'resolved' ? 'open' : 'resolved',
      updatedAt: new Date().toISOString(),
    }));
    if (!updated) return res.status(404).json({ error: 'Doubt not found.' });
    return res.json({ doubt: updated });
  });

  /**
   * POST /api/study-rooms/:roomId/doubts/:doubtId/ai-solve
   * Live Gemini AI Moderator verifies peer answers and posts a step-by-step verified solution to everyone in the room.
   */
  app.post('/api/study-rooms/:roomId/doubts/:doubtId/ai-solve', optionalAuth, async (req, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const doubtId = sanitizeRoomText(req.params.doubtId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    const doubt = snapshot.doubts.find((d) => d.id === doubtId);
    if (!doubt) {
      return res.status(404).json({ error: 'Doubt not found.' });
    }

    const topic = getStudyTopicById(snapshot.room.topicId);
    try {
      const { systemInstruction, userPrompt } = buildAiDoubtSolverPrompt({
        roomName: snapshot.room.name,
        topicLabel: topic.label,
        doubtTitle: doubt.title,
        doubtDetails: doubt.details,
        peerReplies: doubt.replies
          .filter((r) => r.role === 'student')
          .map((r) => ({ authorName: r.authorName, content: r.content })),
      });

      const aiAnswer = await generateParallelFast({
        systemInstruction,
        userPrompt,
        preferredModel: 'gemini-3.5-flash-lite',
        thinkingLevel: 'MINIMAL',
        maxTokens: 1600,
        fastRace: true,
      });

      const cleanAnswer = sanitizeRoomText(aiAnswer, 4000);
      const now = new Date().toISOString();
      const updated = hub.updateDoubt(roomId, doubtId, (d) => ({
        ...d,
        status: 'resolved',
        aiVerificationSummary: 'Verified by OMNARIS AI Moderator',
        replies: [
          ...d.replies,
          {
            id: `rep-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            authorUid: 'omnaris-ai-moderator',
            authorName: 'OMNARIS AI Moderator',
            role: 'ai-moderator',
            content: cleanAnswer,
            isAccepted: true,
            createdAt: now,
          },
        ],
        updatedAt: now,
      }));

      return res.json({ doubt: updated });
    } catch (err) {
      const classified = classifyAiError(err, 'AI Moderator is momentarily busy. Please retry.');
      return res.status(classified.httpStatus ?? 500).json({ error: classified.message });
    }
  });

  /**
   * POST /api/study-rooms/:roomId/ai-summary
   * Synthesizes all shared notes and doubts in the virtual room into a study sheet.
   */
  app.post('/api/study-rooms/:roomId/ai-summary', optionalAuth, async (req, res) => {
    const roomId = sanitizeRoomText(req.params.roomId, 128);
    const snapshot = hub.getRoomSnapshot(roomId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Study room not found.' });
    }
    const topic = getStudyTopicById(snapshot.room.topicId);

    try {
      const { systemInstruction, userPrompt } = buildRoomNotesSummaryPrompt({
        roomName: snapshot.room.name,
        topicLabel: topic.label,
        notes: snapshot.notes.map((n) => ({
          title: n.title,
          content: n.content,
          authorName: n.authorName,
        })),
        doubts: snapshot.doubts.map((d) => ({ title: d.title, status: d.status })),
      });

      const summary = await generateParallelFast({
        systemInstruction,
        userPrompt,
        preferredModel: 'gemini-3.5-flash-lite',
        thinkingLevel: 'MINIMAL',
        maxTokens: 1600,
        fastRace: true,
      });

      return res.json({
        roomId,
        roomName: snapshot.room.name,
        summary: summary.trim(),
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const classified = classifyAiError(err, 'Unable to generate room study summary right now.');
      return res.status(classified.httpStatus ?? 500).json({ error: classified.message });
    }
  });
}
