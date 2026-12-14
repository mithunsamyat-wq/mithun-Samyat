import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLASHCARD_LIMITS,
  buildFlashcardGenerationPrompts,
  clampFlashcardCount,
  computeDeckMasteryStats,
  exportDeckToCsv,
  exportDeckToMarkdown,
  parseGeneratedFlashcards,
  rateFlashcard,
  type FlashcardDeck,
} from './flashcardRules';

test('clampFlashcardCount enforces safe bounds', () => {
  assert.equal(clampFlashcardCount(2), 4);
  assert.equal(clampFlashcardCount(10), 10);
  assert.equal(clampFlashcardCount(50), 16);
  assert.equal(clampFlashcardCount('bad'), 8);
});

test('buildFlashcardGenerationPrompts includes session transcript, notes, and image guidance cleanly', () => {
  const fromSession = buildFlashcardGenerationPrompts({
    subjectId: 'physics',
    level: 'intermediate',
    sourceType: 'tutor-session',
    cardCount: 6,
    sessionMessages: [
      { role: 'user', text: 'Explain Newton second law' },
      { role: 'assistant', text: 'Net force equals mass times acceleration: F = m·a.' },
    ],
  });
  assert.match(fromSession.systemInstruction, /Physics/);
  assert.match(fromSession.userPrompt, /Student: Explain Newton second law/);

  const fromNotes = buildFlashcardGenerationPrompts({
    subjectId: 'biology',
    level: 'advanced',
    sourceType: 'uploaded-notes',
    sourceLabel: 'mitosis-notes.md',
    cardCount: 8,
    notesText: 'Prophase condenses chromatin into chromosomes.',
    hasImageAttachment: true,
  });
  assert.match(fromNotes.userPrompt, /mitosis-notes\.md/);
  assert.match(fromNotes.userPrompt, /Prophase condenses chromatin/);
  assert.match(fromNotes.userPrompt, /image of handwritten/i);
});

test('parseGeneratedFlashcards strips fences, deduplicates fronts, and enforces limits', () => {
  const raw = [
    '```json',
    JSON.stringify({
      deckTitle: 'Kinematics Core Review',
      cards: [
        {
          front: 'What is Newton second law?',
          back: 'ΣF = m·a',
          hint: 'Relates force, mass, acceleration',
          topicTag: 'Dynamics',
          difficulty: 'easy',
        },
        {
          front: 'What is Newton second law?',
          back: 'Duplicate should be removed',
          hint: 'dup',
          topicTag: 'Dynamics',
          difficulty: 'easy',
        },
        {
          front: 'How do you find displacement from a velocity-time graph?',
          back: 'Compute the signed area under the v-t curve.',
          hint: 'Think integration',
          topicTag: 'Graphs',
          difficulty: 'medium',
        },
      ],
    }),
    '```',
  ].join('\n');

  const parsed = parseGeneratedFlashcards(raw, 'Fallback Deck');
  assert.ok(parsed);
  assert.equal(parsed.deckTitle, 'Kinematics Core Review');
  assert.equal(parsed.cards.length, 2);
  assert.equal(parsed.cards[0].difficulty, 'easy');
  assert.equal(parsed.cards[1].topicTag, 'Graphs');
  assert.ok(parsed.cards[0].front.length <= FLASHCARD_LIMITS.frontMax);

  assert.equal(parseGeneratedFlashcards('no json here', 'Fallback'), null);
});

test('rateFlashcard, computeDeckMasteryStats, and CSV/Markdown exports work accurately', () => {
  const parsed = parseGeneratedFlashcards(
    JSON.stringify({
      deckTitle: 'Algebra Deck',
      cards: [
        { front: 'Quadratic formula?', back: 'x = (-b ± √(b² - 4ac)) / 2a', hint: 'Discriminant', topicTag: 'Quadratics', difficulty: 'medium' },
        { front: 'Slope intercept form?', back: 'y = mx + b', hint: 'Line equation', topicTag: 'Linear', difficulty: 'easy' },
      ],
    }),
    'Algebra'
  )!;

  let cards = rateFlashcard(parsed.cards, parsed.cards[0].id, 'mastered');
  cards = rateFlashcard(cards, cards[1].id, 'good');

  const stats = computeDeckMasteryStats(cards);
  assert.deepEqual(stats, {
    total: 2,
    mastered: 1,
    learning: 1,
    fresh: 0,
    percentMastered: 50,
  });

  const deck: FlashcardDeck = {
    id: 'deck-1',
    title: parsed.deckTitle,
    subjectId: 'mathematics',
    subjectName: 'Mathematics',
    sourceType: 'tutor-session',
    sourceLabel: 'Math Tutoring Session',
    cards,
    createdAt: '2026-12-09T01:30:00Z',
    updatedAt: '2026-12-09T01:30:00Z',
  };

  const csv = exportDeckToCsv(deck);
  assert.match(csv, /^Front,Back,Hint,Tag,Difficulty/);
  assert.match(csv, /Quadratic formula\?/);

  const md = exportDeckToMarkdown(deck);
  assert.match(md, /# Algebra Deck/);
  assert.match(md, /\*\*Front:\*\* Slope intercept form\?/);
});
