import test from 'node:test';
import assert from 'node:assert/strict';
import { runLocalOfflineAi } from './localOfflineAiEngine';

test('resolves offline route query with exact distance and localMapSpec', () => {
  const res = runLocalOfflineAi({
    prompt: 'Distance and route from Bengaluru to Mysuru',
  });
  assert.equal(res.category, 'local-maps');
  assert.ok(res.localMapSpec);
  assert.equal(res.localMapSpec?.routeOriginId, 'bengaluru');
  assert.equal(res.localMapSpec?.routeDestinationId, 'mysuru');
  assert.equal(res.localMapSpec?.region, 'karnataka');
  assert.match(res.answer, /Bengaluru → Mysuru/);
  assert.match(res.answer, /km/);
});

test('solves compound quadratic equation and Celsius-to-Fahrenheit unit conversion offline', () => {
  const res = runLocalOfflineAi({
    prompt: 'Solve x^2 - 5x + 6 = 0 and convert 100 C to F',
  });
  assert.equal(res.category, 'math-science');
  assert.match(res.answer, /x₁ = 3/);
  assert.match(res.answer, /x₂ = 2/);
  assert.match(res.answer, /212 °F/);
});

test('resolves verified founder identity offline without fabrication', () => {
  const res = runLocalOfflineAi({
    prompt: 'Who is Mithun and what is his second name?',
  });
  assert.equal(res.category, 'founder');
  assert.match(res.answer, /Mithun/);
  assert.match(res.answer, /Morpheous Rockefeller/);
});

test('looks up periodic table element by atomic number and name offline', () => {
  const byNumber = runLocalOfflineAi({ prompt: 'Element 79' });
  assert.equal(byNumber.category, 'chemistry');
  assert.match(byNumber.answer, /Gold \(Au\)/);

  const byName = runLocalOfflineAi({ prompt: 'Tell me about Silicon element' });
  assert.equal(byName.category, 'chemistry');
  assert.match(byName.answer, /Silicon \(Si\)/);
  assert.match(byName.answer, /28\.085/);
});

test('provides offline coding debug guidance for TypeError and 503', () => {
  const typeErr = runLocalOfflineAi({
    prompt: 'How do I fix TypeError: Cannot read properties of undefined?',
  });
  assert.equal(typeErr.category, 'coding-debug');
  assert.match(typeErr.answer, /optional chaining/i);

  const err503 = runLocalOfflineAi({
    prompt: 'Explain 503 service unavailable error',
  });
  assert.equal(err503.category, 'coding-debug');
  assert.match(err503.answer, /503/);
});

test('generates offline flashcards from pasted study notes', () => {
  const res = runLocalOfflineAi({
    prompt:
      'Make flashcards from: Mitochondria generate ATP through cellular respiration. Chloroplasts capture sunlight to run photosynthesis in plant cells.',
  });
  assert.equal(res.category, 'study-tools');
  assert.match(res.answer, /Offline Study Flashcards/);
  assert.match(res.answer, /Mitochondria/);
});

test('recalls locally cached user notes offline', () => {
  const res = runLocalOfflineAi({
    prompt: 'Search my saved notes for thermodynamics',
    localNotesSnippets: [
      'Physics Deck: First law of thermodynamics ΔU = Q - W',
      'History Deck: Vijayanagara Empire in Hampi',
    ],
  });
  assert.equal(res.category, 'local-memory');
  assert.match(res.answer, /thermodynamics/);
});

test('returns device local time offline deterministically', () => {
  const res = runLocalOfflineAi({
    prompt: 'What time and date is it today?',
    now: new Date('2026-07-04T10:30:00Z'),
  });
  assert.equal(res.category, 'time-utility');
  assert.match(res.answer, /2026/);
});

test('answers STEM knowledge queries like Newton laws with real-world examples offline', () => {
  const res = runLocalOfflineAi({
    prompt: 'Explain Newton’s laws of motion with clear real-world examples',
  });
  assert.equal(res.category, 'knowledge');
  assert.match(res.answer, /Inertia/i);
  assert.match(res.answer, /F = m/);
  assert.ok(!/not available/i.test(res.answer));
});

test('resolves multi-turn follow-up prompts using conversation history offline', () => {
  const first = runLocalOfflineAi({ prompt: 'Explain photosynthesis' });
  const followUp = runLocalOfflineAi({
    prompt: 'Quiz me on that',
    history: [
      { role: 'user', text: 'Explain photosynthesis' },
      { role: 'assistant', text: first.answer },
    ],
  });
  assert.equal(followUp.category, 'conversation');
  assert.match(followUp.answer, /Quick Self-Quiz: Photosynthesis/i);
});

test('builds interactive web apps (webHtml), downloadable docs (documentSpec), and SVG visuals (imageSvg) offline', () => {
  const web = runLocalOfflineAi({ prompt: 'Build a calculator web app' });
  assert.equal(web.category, 'web-creation');
  assert.ok(web.webHtml && web.webHtml.includes('<!doctype html>'));
  assert.ok(web.webTitle);

  const doc = runLocalOfflineAi({ prompt: 'Write a 7-day study plan for Physics' });
  assert.equal(doc.category, 'document');
  assert.ok(doc.documentSpec);
  assert.match(doc.documentSpec?.markdownBody ?? '', /Physics/i);

  const visual = runLocalOfflineAi({ prompt: 'Draw a diagram of the Solar System' });
  assert.equal(visual.category, 'visual');
  assert.ok(visual.imageSvg && visual.imageSvg.startsWith('<svg'));
});

test('generates runnable code offline and analyzes attached text files', () => {
  const code = runLocalOfflineAi({ prompt: 'Write a Python function for fibonacci' });
  assert.equal(code.category, 'coding-debug');
  assert.match(code.answer, /def fibonacci/);

  const fileRes = runLocalOfflineAi({
    prompt: 'Summarize this file',
    attachmentName: 'notes.txt',
    attachmentText:
      'Active recall forces the brain to retrieve information from memory. Spaced repetition reviews material at expanding intervals to prevent forgetting.',
  });
  assert.equal(fileRes.category, 'study-tools');
  assert.match(fileRes.answer, /notes\.txt/);
  assert.match(fileRes.answer, /Active recall/i);
});

test('supports offline app launch intents and never returns a dead-end refusal for general topics', () => {
  const appAct = runLocalOfflineAi({ prompt: 'Open YouTube' });
  assert.equal(appAct.category, 'app-action');
  assert.equal(appAct.appAction?.appId, 'youtube');

  const openEnded = runLocalOfflineAi({ prompt: 'How do I plan a robotics hackathon project?' });
  assert.equal(openEnded.category, 'knowledge');
  assert.match(openEnded.answer, /robotics hackathon project/i);
  assert.ok(!/open-ended cloud queries aren/i.test(openEnded.answer));
});

