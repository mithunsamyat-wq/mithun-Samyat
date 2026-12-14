import { getTutorSubjectById, type TutorLevel, type TutorSubjectId } from './aiTutoringRules.ts';

export type FlashcardDifficulty = 'easy' | 'medium' | 'hard';
export type FlashcardMastery = 'new' | 'learning' | 'mastered';
export type FlashcardSourceType = 'tutor-session' | 'uploaded-notes' | 'pasted-notes';

export interface StudyFlashcard {
  id: string;
  front: string;
  back: string;
  hint: string;
  topicTag: string;
  difficulty: FlashcardDifficulty;
  mastery: FlashcardMastery;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subjectId: TutorSubjectId;
  subjectName: string;
  sourceType: FlashcardSourceType;
  sourceLabel: string;
  cards: StudyFlashcard[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Volumetric bounds synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const FLASHCARD_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  deckTitleMax: 120,
  sourceLabelMax: 120,
  frontMax: 420,
  backMax: 900,
  hintMax: 240,
  topicTagMax: 40,
  maxCardsPerDeck: 20,
  minCardsPerDeck: 1,
  cardsJsonMax: 24000,
  notesTextMax: 18000,
} as const;

export function sanitizeFlashcardText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
}

export function clampFlashcardCount(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return 8;
  return Math.max(4, Math.min(16, Math.round(n)));
}

export function buildFlashcardGenerationPrompts(params: {
  subjectId: string;
  level: TutorLevel;
  sourceType: FlashcardSourceType;
  sourceLabel?: string;
  cardCount: number;
  sessionMessages?: Array<{ role: 'user' | 'assistant'; text: string }>;
  notesText?: string;
  hasImageAttachment?: boolean;
}): { systemInstruction: string; userPrompt: string } {
  const subject = getTutorSubjectById(params.subjectId);
  const targetCount = clampFlashcardCount(params.cardCount);

  const systemInstruction = [
    `You are OlymGate AI Flashcard Architect specializing in ${subject.name} at the ${params.level} level.`,
    `Generate exactly ${targetCount} high-retention active-recall study flashcards from the provided tutoring session, notes, or uploaded study image.`,
    'Return ONLY valid minified JSON with this exact schema (no markdown fences, no commentary):',
    '{"deckTitle":"Concise descriptive deck title","cards":[{"front":"Clear, specific recall question or prompt","back":"Concise, accurate answer with key formula or example","hint":"Short 1-line memory cue","topicTag":"Short sub-topic","difficulty":"easy"|"medium"|"hard"}]}',
    'Quality rules:',
    '- Each card must test ONE distinct concept, formula, definition, proof step, or misconception from the source material.',
    '- Write math/science cleanly using Unicode or plain notation (e.g., ΣF = m·a, x², √(b² - 4ac)) — NEVER wrap equations in raw $...$ LaTeX delimiters.',
    '- Keep fronts crisp (1–2 sentences) and backs high-signal (1–4 lines).',
    '- Never fabricate facts contradicting the uploaded notes or tutoring discussion.',
  ].join('\n');

  const sections: string[] = [
    `Subject: ${subject.name}`,
    `Difficulty Level: ${params.level}`,
    `Source Type: ${params.sourceType}`,
  ];

  if (params.sourceLabel?.trim()) {
    sections.push(`Source Label: ${params.sourceLabel.trim().slice(0, 100)}`);
  }

  if (params.sessionMessages && params.sessionMessages.length > 0) {
    const transcript = params.sessionMessages
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-14)
      .map((m) => `${m.role === 'user' ? 'Student' : 'AI Tutor'}: ${m.text.trim().slice(0, 1200)}`)
      .join('\n\n');
    sections.push(`Current AI Tutoring Session Transcript:\n${transcript}`);
  }

  if (params.notesText?.trim()) {
    sections.push(
      `Uploaded / Pasted Study Notes:\n${params.notesText.trim().slice(0, FLASHCARD_LIMITS.notesTextMax)}`
    );
  }

  if (params.hasImageAttachment) {
    sections.push(
      'An image of handwritten/printed study notes is attached. Extract every key definition, formula, diagram relationship, and concept from the image into clear flashcards.'
    );
  }

  return {
    systemInstruction,
    userPrompt: sections.join('\n\n'),
  };
}

export function parseGeneratedFlashcards(
  raw: string,
  fallbackTitle: string
): { deckTitle: string; cards: StudyFlashcard[] } | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      deckTitle?: unknown;
      cards?: unknown;
    };
    if (!Array.isArray(parsed.cards)) return null;

    const seenFronts = new Set<string>();
    const cards: StudyFlashcard[] = [];

    for (let i = 0; i < parsed.cards.length; i += 1) {
      const entry = parsed.cards[i] as Record<string, unknown> | null;
      if (!entry || typeof entry !== 'object') continue;
      const front = sanitizeFlashcardText(entry.front, FLASHCARD_LIMITS.frontMax);
      const back = sanitizeFlashcardText(entry.back, FLASHCARD_LIMITS.backMax);
      if (!front || !back) continue;

      const dedupeKey = front.toLowerCase();
      if (seenFronts.has(dedupeKey)) continue;
      seenFronts.add(dedupeKey);

      const hint =
        sanitizeFlashcardText(entry.hint, FLASHCARD_LIMITS.hintMax) ||
        'Recall the core definition or first principle step.';
      const topicTag =
        sanitizeFlashcardText(entry.topicTag, FLASHCARD_LIMITS.topicTagMax) || 'Core Concept';
      const rawDiff = entry.difficulty;
      const difficulty: FlashcardDifficulty =
        rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard' ? rawDiff : 'medium';

      cards.push({
        id: `fc-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        front,
        back,
        hint,
        topicTag,
        difficulty,
        mastery: 'new',
      });

      if (cards.length >= FLASHCARD_LIMITS.maxCardsPerDeck) break;
    }

    if (cards.length === 0) return null;

    const deckTitle =
      sanitizeFlashcardText(parsed.deckTitle, FLASHCARD_LIMITS.deckTitleMax) ||
      sanitizeFlashcardText(fallbackTitle, FLASHCARD_LIMITS.deckTitleMax) ||
      'AI Study Flashcards';

    return { deckTitle, cards };
  } catch {
    return null;
  }
}

export function computeDeckMasteryStats(cards: StudyFlashcard[]): {
  total: number;
  mastered: number;
  learning: number;
  fresh: number;
  percentMastered: number;
} {
  const total = cards.length;
  const mastered = cards.filter((c) => c.mastery === 'mastered').length;
  const learning = cards.filter((c) => c.mastery === 'learning').length;
  const fresh = total - mastered - learning;
  const percentMastered = total === 0 ? 0 : Math.round((mastered / total) * 100);
  return { total, mastered, learning, fresh, percentMastered };
}

export function rateFlashcard(
  cards: StudyFlashcard[],
  cardId: string,
  rating: 'again' | 'good' | 'mastered'
): StudyFlashcard[] {
  const nextMastery: FlashcardMastery =
    rating === 'mastered' ? 'mastered' : rating === 'good' ? 'learning' : 'new';
  return cards.map((card) => (card.id === cardId ? { ...card, mastery: nextMastery } : card));
}

export function exportDeckToCsv(deck: FlashcardDeck): string {
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['Front', 'Back', 'Hint', 'Tag', 'Difficulty'].join(',');
  const rows = deck.cards.map((c) =>
    [c.front, c.back, c.hint, c.topicTag, c.difficulty].map(escapeCsv).join(',')
  );
  return [header, ...rows].join('\n');
}

export function exportDeckToMarkdown(deck: FlashcardDeck): string {
  const lines = [
    `# ${deck.title}`,
    `Subject: ${deck.subjectName} · Source: ${deck.sourceLabel} · ${deck.cards.length} Cards`,
    '',
  ];
  deck.cards.forEach((c, idx) => {
    lines.push(`## Card ${idx + 1} (${c.topicTag} · ${c.difficulty})`);
    lines.push(`**Front:** ${c.front}`);
    lines.push(`**Back:** ${c.back}`);
    if (c.hint) lines.push(`**Hint:** ${c.hint}`);
    lines.push('');
  });
  return lines.join('\n');
}
