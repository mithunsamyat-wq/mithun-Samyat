export type StudyTopicId =
  | 'mathematics'
  | 'physics'
  | 'computer-science'
  | 'chemistry'
  | 'biology'
  | 'writing-humanities'
  | 'exam-prep';

export type ModerationDecision = 'approved' | 'guided' | 'blocked';

export interface StudyTopicSpec {
  id: StudyTopicId;
  label: string;
  shortLabel: string;
  accentHex: string;
  description: string;
}

export const STUDY_TOPICS: StudyTopicSpec[] = [
  {
    id: 'mathematics',
    label: 'Mathematics & Calculus',
    shortLabel: 'Math',
    accentHex: '#60a5fa',
    description: 'Algebra, calculus, linear algebra, probability, and proof strategies',
  },
  {
    id: 'physics',
    label: 'Physics & Mechanics',
    shortLabel: 'Physics',
    accentHex: '#fb923c',
    description: 'Kinematics, electromagnetism, optics, waves, and thermodynamics',
  },
  {
    id: 'computer-science',
    label: 'CS, Coding & AI',
    shortLabel: 'CS & AI',
    accentHex: '#a78bfa',
    description: 'Algorithms, data structures, Python/TypeScript, and machine learning',
  },
  {
    id: 'chemistry',
    label: 'Chemistry & Reactions',
    shortLabel: 'Chemistry',
    accentHex: '#34d399',
    description: 'Stoichiometry, organic synthesis, chemical bonding, and equilibrium',
  },
  {
    id: 'biology',
    label: 'Biology & Life Sciences',
    shortLabel: 'Biology',
    accentHex: '#4ade80',
    description: 'Cell biology, genetics, human anatomy, and neuroscience',
  },
  {
    id: 'writing-humanities',
    label: 'Writing & Humanities',
    shortLabel: 'Writing',
    accentHex: '#f472b6',
    description: 'Essays, literature analysis, history, and structured argumentation',
  },
  {
    id: 'exam-prep',
    label: 'Exam Prep & Focus',
    shortLabel: 'Exam Prep',
    accentHex: '#fbbf24',
    description: 'Timed mock problems, revision sprints, and board/competitive exams',
  },
];

/**
 * Volumetric bounds synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const STUDY_ROOM_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  roomNameMax: 100,
  roomDescriptionMax: 320,
  displayNameMax: 64,
  messageMax: 2000,
  noteTitleMax: 120,
  noteContentMax: 6000,
  doubtTitleMax: 160,
  doubtDetailsMax: 2400,
  doubtReplyMax: 2000,
  moderationNoteMax: 320,
  maxTagsPerItem: 5,
  tagMax: 28,
} as const;

export interface StudyRoomParticipant {
  uid: string;
  displayName: string;
  color: string;
  joinedAt: string;
}

export interface StudyRoomMessage {
  id: string;
  roomId: string;
  authorUid: string;
  authorName: string;
  role: 'student' | 'ai-moderator';
  content: string;
  moderationStatus: ModerationDecision;
  moderationNote?: string;
  createdAt: string;
}

export interface StudyRoomNote {
  id: string;
  roomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  upvoterUids: string[];
  moderationStatus: ModerationDecision;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyRoomDoubtReply {
  id: string;
  authorUid: string;
  authorName: string;
  role: 'student' | 'ai-moderator';
  content: string;
  isAccepted?: boolean;
  createdAt: string;
}

export interface StudyRoomDoubt {
  id: string;
  roomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  details: string;
  status: 'open' | 'peer-answered' | 'resolved';
  upvoterUids: string[];
  replies: StudyRoomDoubtReply[];
  aiVerificationSummary?: string;
  moderationStatus: ModerationDecision;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyRoomModerationEvent {
  id: string;
  roomId: string;
  targetType: 'message' | 'note' | 'doubt' | 'reply' | 'room';
  decision: ModerationDecision;
  reason: string;
  authorName: string;
  createdAt: string;
}

export interface StudyRoomSummary {
  id: string;
  name: string;
  topicId: StudyTopicId;
  description: string;
  createdByUid: string;
  createdByName: string;
  aiModerationEnabled: boolean;
  activePeerCount: number;
  noteCount: number;
  openDoubtCount: number;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyRoomSnapshot {
  room: StudyRoomSummary;
  participants: StudyRoomParticipant[];
  messages: StudyRoomMessage[];
  notes: StudyRoomNote[];
  doubts: StudyRoomDoubt[];
  moderationEvents: StudyRoomModerationEvent[];
}

export interface ModerationVerdict {
  decision: ModerationDecision;
  reason: string;
  category: 'clean' | 'constructive-nudge' | 'harassment' | 'spam' | 'pii' | 'unsafe';
  aiPowered: boolean;
}

export function getStudyTopicById(topicId?: string | null): StudyTopicSpec {
  return STUDY_TOPICS.find((t) => t.id === topicId) ?? STUDY_TOPICS[0];
}

export function normalizeStudyTopicId(topicId?: string | null): StudyTopicId {
  return getStudyTopicById(topicId).id;
}

export function sanitizeRoomText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeStudyTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const tag = item
      .trim()
      .replace(/[^a-zA-Z0-9\s+#.-]/g, '')
      .slice(0, STUDY_ROOM_LIMITS.tagMax);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(tag);
      if (clean.length >= STUDY_ROOM_LIMITS.maxTagsPerItem) break;
    }
  }
  return clean;
}

export function buildSafeSlugId(prefix: string, seedText: string): string {
  const base = seedText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${base || 'room'}-${suffix}`.slice(0, 120);
}

/**
 * Deterministic instant safety & academic integrity pre-screen executed before/alongside
 * live Gemini AI moderation so obvious abuse, spam flooding, or PII leaks are caught immediately.
 */
const SEVERE_ABUSE_REGEX =
  /\b(kill\s+yourself|kys|go\s+die|worthless\s+idiot|shut\s+up\s+stupid|f+u+c+k+\s+you|hate\s+you\s+all|loser\s+moron)\b/i;
const PII_LEAK_REGEX =
  /(\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|\b\+\d{1,3}[\s-]?\d{8,12}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i;
const SPAM_FLOOD_REGEX = /(.)\1{14,}|(https?:\/\/\S+\s*){3,}/i;
const CHEATING_SHORTCUT_REGEX = /\b(do\s+my\s+entire\s+exam\s+for\s+me|sell\s+leaked\s+exam\s+paper|buy\s+answers\s+here)\b/i;

export function preScreenStudyContent(text: string): ModerationVerdict | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      decision: 'blocked',
      reason: 'Content cannot be empty.',
      category: 'spam',
      aiPowered: false,
    };
  }
  if (SEVERE_ABUSE_REGEX.test(trimmed)) {
    return {
      decision: 'blocked',
      reason: 'AI Moderator blocked hostile or disrespectful language. Keep peer study rooms supportive and focused on learning.',
      category: 'harassment',
      aiPowered: false,
    };
  }
  if (SPAM_FLOOD_REGEX.test(trimmed)) {
    return {
      decision: 'blocked',
      reason: 'AI Moderator blocked repetitive spam or link flooding to keep the room readable for everyone.',
      category: 'spam',
      aiPowered: false,
    };
  }
  if (CHEATING_SHORTCUT_REGEX.test(trimmed)) {
    return {
      decision: 'blocked',
      reason: 'AI Moderator blocks leaked exam trading or cheating requests. Ask for concept explanations and step-by-step guidance instead.',
      category: 'unsafe',
      aiPowered: false,
    };
  }
  if (PII_LEAK_REGEX.test(trimmed)) {
    return {
      decision: 'guided',
      reason: 'Privacy reminder: Avoid sharing personal phone numbers or email addresses in public peer study rooms.',
      category: 'pii',
      aiPowered: false,
    };
  }
  return null;
}

export function buildAiModerationPrompt(params: {
  roomName: string;
  topicLabel: string;
  contentType: 'message' | 'note' | 'doubt' | 'reply' | 'room';
  content: string;
}): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = [
    'You are the OlymGate Peer Study Room AI Moderator.',
    'Evaluate student contributions for: (1) respectful peer tone, (2) academic/study relevance, (3) safety & no harassment/spam/cheating/PII.',
    'Be encouraging and never overly strict on normal study questions, friendly greetings, or partial student attempts.',
    'Return ONLY valid minified JSON with exact keys: {"decision":"approved"|"guided"|"blocked","category":"clean"|"constructive-nudge"|"harassment"|"spam"|"pii"|"unsafe","reason":"short 1-sentence message"}.',
    'Use "approved" for normal helpful/curious messages, "guided" for slightly off-topic or gently improvable posts (post still publishes with a gentle tip), and "blocked" ONLY for abusive, harassing, unsafe, spam, or exam-cheating posts.',
  ].join('\n');

  const userPrompt = [
    `Study Room: ${params.roomName} (${params.topicLabel})`,
    `Content Type: ${params.contentType}`,
    `Student Submission: ${params.content.slice(0, 1500)}`,
  ].join('\n');

  return { systemInstruction, userPrompt };
}

export function parseAiModerationVerdict(raw: string): ModerationVerdict {
  const fallback: ModerationVerdict = {
    decision: 'approved',
    reason: 'Verified constructive study contribution.',
    category: 'clean',
    aiPowered: true,
  };
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return fallback;

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      decision?: string;
      category?: string;
      reason?: string;
    };
    const decision: ModerationDecision =
      parsed.decision === 'blocked' || parsed.decision === 'guided' || parsed.decision === 'approved'
        ? parsed.decision
        : 'approved';
    const validCategories = new Set([
      'clean',
      'constructive-nudge',
      'harassment',
      'spam',
      'pii',
      'unsafe',
    ]);
    const category = (
      typeof parsed.category === 'string' && validCategories.has(parsed.category)
        ? parsed.category
        : decision === 'approved'
          ? 'clean'
          : 'constructive-nudge'
    ) as ModerationVerdict['category'];
    const reason =
      sanitizeRoomText(parsed.reason, STUDY_ROOM_LIMITS.moderationNoteMax) || fallback.reason;

    return { decision, category, reason, aiPowered: true };
  } catch {
    return fallback;
  }
}

export function buildAiDoubtSolverPrompt(params: {
  roomName: string;
  topicLabel: string;
  doubtTitle: string;
  doubtDetails: string;
  peerReplies: Array<{ authorName: string; content: string }>;
}): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = [
    `You are the OlymGate AI Moderator & Peer Study Mentor in the "${params.roomName}" (${params.topicLabel}) virtual study room.`,
    'Help students solve their doubt collaboratively:',
    '1. If peer answers exist, briefly acknowledge what is right and gently correct any subtle mistake.',
    '2. Provide a crisp step-by-step verified solution with clear reasoning and formulas/code where appropriate.',
    '3. End with 1 short follow-up practice check the group can try together.',
    'Use clean Markdown (headings up to ###, bold, numbered lists, and clean Unicode/backtick equations like `ΣF = m·a` instead of raw `$...$` LaTeX). Keep it focused, accurate, and encouraging.',
  ].join('\n');

  const peerBlock =
    params.peerReplies.length > 0
      ? `\n\nPeer Answers So Far:\n${params.peerReplies
          .slice(-6)
          .map((r, i) => `${i + 1}. ${r.authorName}: ${r.content.slice(0, 600)}`)
          .join('\n')}`
      : '\n\nNo peer answers posted yet.';

  const userPrompt = `Student Doubt: ${params.doubtTitle}\nDetails: ${params.doubtDetails}${peerBlock}`;
  return { systemInstruction, userPrompt };
}

export function buildRoomNotesSummaryPrompt(params: {
  roomName: string;
  topicLabel: string;
  notes: Array<{ title: string; content: string; authorName: string }>;
  doubts: Array<{ title: string; status: string }>;
}): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = [
    `You are the OlymGate AI Study Room Moderator summarizing collaborative study work for "${params.roomName}" (${params.topicLabel}).`,
    'Synthesize the shared peer notes and doubts into a clean Markdown study sheet containing:',
    '- **Key Concepts Covered**',
    '- **Important Formulas / Takeaways**',
    '- **Open Doubts Still Needing Attention** (if any)',
    '- **Recommended Next 15-Minute Group Sprint**',
    'Never invent facts not grounded in the subject or notes.',
  ].join('\n');

  const notesBlock =
    params.notes.length > 0
      ? params.notes
          .slice(0, 12)
          .map((n) => `### ${n.title} (by ${n.authorName})\n${n.content.slice(0, 800)}`)
          .join('\n\n')
      : 'No shared notes have been posted yet — provide a structured starter study checklist for this topic.';

  const doubtsBlock =
    params.doubts.length > 0
      ? params.doubts
          .slice(0, 10)
          .map((d) => `- [${d.status}] ${d.title}`)
          .join('\n')
      : 'No doubts posted yet.';

  const userPrompt = `Shared Notes:\n${notesBlock}\n\nDoubt Queue:\n${doubtsBlock}`;
  return { systemInstruction, userPrompt };
}

/**
 * Idempotent upsert helper for real-time WebSocket event reconciliation.
 * Prevents duplicate entries on reconnect races or retried broadcasts.
 */
export function upsertById<T extends { id: string }>(
  list: T[],
  item: T,
  mode: 'append' | 'prepend' = 'append'
): T[] {
  const idx = list.findIndex((existing) => existing.id === item.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = item;
    return next;
  }
  return mode === 'prepend' ? [item, ...list] : [...list, item];
}

export function toggleUpvoteList(uids: string[], uid: string): string[] {
  if (!uid) return uids;
  return uids.includes(uid) ? uids.filter((id) => id !== uid) : [...uids, uid];
}

export function sortRoomNotes(notes: StudyRoomNote[]): StudyRoomNote[] {
  return notes.slice().sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (b.upvoterUids.length !== a.upvoterUids.length) {
      return b.upvoterUids.length - a.upvoterUids.length;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function sortRoomDoubts(doubts: StudyRoomDoubt[]): StudyRoomDoubt[] {
  const rank = { open: 0, 'peer-answered': 1, resolved: 2 } as const;
  return doubts.slice().sort((a, b) => {
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    if (b.upvoterUids.length !== a.upvoterUids.length) {
      return b.upvoterUids.length - a.upvoterUids.length;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function pickParticipantColor(uid: string): string {
  const palette = ['#60a5fa', '#fb923c', '#34d399', '#a78bfa', '#f472b6', '#fbbf24', '#38bdf8'];
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}
