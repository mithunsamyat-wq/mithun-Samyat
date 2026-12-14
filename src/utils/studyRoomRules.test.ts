import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY_TOPICS,
  STUDY_ROOM_LIMITS,
  getStudyTopicById,
  sanitizeRoomText,
  sanitizeStudyTags,
  preScreenStudyContent,
  parseAiModerationVerdict,
  buildAiDoubtSolverPrompt,
  buildRoomNotesSummaryPrompt,
  upsertById,
  toggleUpvoteList,
  sortRoomNotes,
  sortRoomDoubts,
  type StudyRoomNote,
  type StudyRoomDoubt,
} from './studyRoomRules';

test('STUDY_TOPICS exposes 7 distinct topic categories and falls back safely', () => {
  assert.equal(STUDY_TOPICS.length, 7);
  assert.equal(getStudyTopicById('physics').label, 'Physics & Mechanics');
  assert.equal(getStudyTopicById('nonexistent').id, 'mathematics');
});

test('sanitizeRoomText and sanitizeStudyTags enforce volumetric blueprint bounds', () => {
  const huge = 'a'.repeat(500);
  assert.equal(sanitizeRoomText(huge, STUDY_ROOM_LIMITS.roomNameMax).length, 100);
  assert.equal(sanitizeRoomText('  hello\r\nworld\u0000 ', 50), 'hello\nworld');

  const tags = sanitizeStudyTags(['Calculus', 'calculus', 'Derivatives', 'Exam', 'Chain-Rule', 'Extra1', 'Extra2']);
  assert.equal(tags.length, STUDY_ROOM_LIMITS.maxTagsPerItem);
  assert.deepEqual(tags.slice(0, 3), ['Calculus', 'Derivatives', 'Exam']);
});

test('preScreenStudyContent blocks abuse/spam/cheating, guides PII, and passes clean study questions', () => {
  assert.equal(preScreenStudyContent('How do we integrate x * e^x by parts?'), null);

  const abuse = preScreenStudyContent('shut up stupid');
  assert.equal(abuse?.decision, 'blocked');
  assert.equal(abuse?.category, 'harassment');

  const spam = preScreenStudyContent('aaaaaaaaaaaaaaaaaaaa');
  assert.equal(spam?.decision, 'blocked');
  assert.equal(spam?.category, 'spam');

  const pii = preScreenStudyContent('Call me at 987-654-3210 or student@example.com');
  assert.equal(pii?.decision, 'guided');
  assert.equal(pii?.category, 'pii');
});

test('parseAiModerationVerdict parses JSON verdicts cleanly and falls back safely on malformed text', () => {
  const parsed = parseAiModerationVerdict(
    '```json\n{"decision":"guided","category":"constructive-nudge","reason":"Try sharing your first step so peers can guide you."}\n```'
  );
  assert.equal(parsed.decision, 'guided');
  assert.equal(parsed.category, 'constructive-nudge');
  assert.match(parsed.reason, /first step/i);

  const fallback = parseAiModerationVerdict('not valid json');
  assert.equal(fallback.decision, 'approved');
  assert.equal(fallback.aiPowered, true);
});

test('buildAiDoubtSolverPrompt and buildRoomNotesSummaryPrompt include context cleanly', () => {
  const doubtPrompt = buildAiDoubtSolverPrompt({
    roomName: 'Mechanics Sprint',
    topicLabel: 'Physics & Mechanics',
    doubtTitle: 'Why is centripetal force directed inward?',
    doubtDetails: 'Velocity keeps changing direction around the circle.',
    peerReplies: [{ authorName: 'Aarav', content: 'Because delta-v points toward the center.' }],
  });
  assert.match(doubtPrompt.systemInstruction, /Mechanics Sprint/);
  assert.match(doubtPrompt.userPrompt, /Aarav/);

  const summaryPrompt = buildRoomNotesSummaryPrompt({
    roomName: 'Calculus Lab',
    topicLabel: 'Mathematics & Calculus',
    notes: [{ title: 'Chain Rule', content: 'd/dx f(g(x)) = f\'(g(x))*g\'(x)', authorName: 'Riya' }],
    doubts: [{ title: 'Implicit differentiation sign', status: 'open' }],
  });
  assert.match(summaryPrompt.userPrompt, /Chain Rule/);
  assert.match(summaryPrompt.userPrompt, /Implicit differentiation sign/);
});

test('upsertById is idempotent and note/doubt sorting prioritizes pinned/open and upvotes', () => {
  const initial = [{ id: 'm1', text: 'first' }];
  const dup = upsertById(initial, { id: 'm1', text: 'first-updated' });
  assert.equal(dup.length, 1);
  assert.equal(dup[0].text, 'first-updated');

  const added = upsertById(dup, { id: 'm2', text: 'second' });
  assert.equal(added.length, 2);

  assert.deepEqual(toggleUpvoteList(['u1'], 'u2'), ['u1', 'u2']);
  assert.deepEqual(toggleUpvoteList(['u1', 'u2'], 'u1'), ['u2']);

  const notes: StudyRoomNote[] = [
    {
      id: 'n1',
      roomId: 'r1',
      authorUid: 'u1',
      authorName: 'A',
      title: 'Regular',
      content: 'Body',
      tags: [],
      pinned: false,
      upvoterUids: ['u1', 'u2'],
      moderationStatus: 'approved',
      createdAt: '2026-12-09T01:00:00Z',
      updatedAt: '2026-12-09T01:00:00Z',
    },
    {
      id: 'n2',
      roomId: 'r1',
      authorUid: 'u2',
      authorName: 'B',
      title: 'Pinned Formula Sheet',
      content: 'Body',
      tags: [],
      pinned: true,
      upvoterUids: [],
      moderationStatus: 'approved',
      createdAt: '2026-12-09T00:50:00Z',
      updatedAt: '2026-12-09T00:50:00Z',
    },
  ];
  assert.equal(sortRoomNotes(notes)[0].id, 'n2');

  const doubts: StudyRoomDoubt[] = [
    {
      id: 'd1',
      roomId: 'r1',
      authorUid: 'u1',
      authorName: 'A',
      title: 'Solved one',
      details: 'd',
      status: 'resolved',
      upvoterUids: ['u1', 'u2', 'u3'],
      replies: [],
      moderationStatus: 'approved',
      createdAt: '2026-12-09T01:00:00Z',
      updatedAt: '2026-12-09T01:00:00Z',
    },
    {
      id: 'd2',
      roomId: 'r1',
      authorUid: 'u2',
      authorName: 'B',
      title: 'Open doubt',
      details: 'd',
      status: 'open',
      upvoterUids: [],
      replies: [],
      moderationStatus: 'approved',
      createdAt: '2026-12-09T00:55:00Z',
      updatedAt: '2026-12-09T00:55:00Z',
    },
  ];
  assert.equal(sortRoomDoubts(doubts)[0].id, 'd2');
});
