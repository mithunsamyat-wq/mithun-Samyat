import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTOR_SUBJECTS,
  buildLiveImageSvgPrompts,
  buildTextMakingPrompts,
  buildTutorConversationPrompt,
  buildTutorSystemInstruction,
  getImageDimensionsForAspect,
  getTutorSubjectById,
  normalizeTutorLevel,
  normalizeTutorStyle,
  sanitizeTutorSvg,
} from './aiTutoringRules';

test('TUTOR_SUBJECTS provides 8 distinct subjects with starter prompts and lookup fallback', () => {
  assert.equal(TUTOR_SUBJECTS.length, 8);
  const ids = new Set(TUTOR_SUBJECTS.map((s) => s.id));
  assert.equal(ids.size, 8);
  for (const subject of TUTOR_SUBJECTS) {
    assert.ok(subject.starterPrompts.length >= 3);
    assert.ok(subject.sampleImagePrompt.length > 10);
    assert.ok(subject.sampleTextTopic.length > 5);
  }
  assert.equal(getTutorSubjectById('physics').name, 'Physics');
  assert.equal(getTutorSubjectById('unknown-id').id, 'mathematics');
});

test('buildTutorSystemInstruction and buildTutorConversationPrompt incorporate subject, level, style, and history', () => {
  assert.equal(normalizeTutorLevel('advanced'), 'advanced');
  assert.equal(normalizeTutorLevel('invalid'), 'intermediate');
  assert.equal(normalizeTutorStyle('socratic'), 'socratic');
  assert.equal(normalizeTutorStyle('unknown'), 'mentor');

  const sys = buildTutorSystemInstruction({
    subjectId: 'computer-science',
    level: 'beginner',
    style: 'socratic',
    studentName: 'Mithun',
  });
  assert.match(sys, /Computer Science & AI/);
  assert.match(sys, /Mithun/);
  assert.match(sys, /Socratic/);
  assert.match(sys, /everyday language/);

  const convo = buildTutorConversationPrompt('Why is binary search O(log n)?', [
    { role: 'user', text: 'What is binary search?' },
    { role: 'assistant', text: 'It halves a sorted list on each step.' },
  ]);
  assert.match(convo, /Student: What is binary search\?/);
  assert.match(convo, /Tutor: It halves a sorted list/);
  assert.match(convo, /Why is binary search O\(log n\)\?/);
});

test('sanitizeTutorSvg strips scripts, event handlers, and foreignObject while keeping valid SVG', () => {
  const dirty =
    '```svg\n<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>evil()</script><rect width="100" height="100" onclick="bad()"/><foreignObject><div>x</div></foreignObject><text x="10" y="20">F = ma</text></svg>\n```';
  const clean = sanitizeTutorSvg(dirty);
  assert.ok(clean);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/onload=/i.test(clean), false);
  assert.equal(/onclick=/i.test(clean), false);
  assert.equal(/foreignObject/i.test(clean), false);
  assert.match(clean, /viewBox="0 0 960 540"/);
  assert.match(clean, /F = ma/);
  assert.equal(sanitizeTutorSvg('no svg here'), null);
});

test('buildLiveImageSvgPrompts and buildTextMakingPrompts configure dimensions and format directives', () => {
  assert.deepEqual(getImageDimensionsForAspect('16:9'), { width: 960, height: 540 });
  assert.deepEqual(getImageDimensionsForAspect('4:3'), { width: 880, height: 660 });
  assert.deepEqual(getImageDimensionsForAspect('1:1'), { width: 760, height: 760 });

  const imgPrompts = buildLiveImageSvgPrompts({
    prompt: 'Newton second law free body diagram',
    subjectId: 'physics',
    style: 'scientific-diagram',
    aspect: '16:9',
  });
  assert.match(imgPrompts.systemInstruction, /viewBox="0 0 960 540"/);
  assert.match(imgPrompts.userPrompt, /Physics/);

  const textPrompts = buildTextMakingPrompts({
    topic: 'Photosynthesis light reactions',
    subjectId: 'biology',
    format: 'flashcards',
    length: 'concise',
    level: 'intermediate',
    extraInstructions: 'Focus on chlorophyll and ATP.',
  });
  assert.match(textPrompts.systemInstruction, /flashcards/i);
  assert.match(textPrompts.userPrompt, /Biology/);
  assert.match(textPrompts.userPrompt, /Focus on chlorophyll/);
});
