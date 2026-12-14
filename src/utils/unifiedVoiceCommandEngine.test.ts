import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyVoicePerformanceRoute,
  createDefaultUnifiedVoiceState,
  getVoiceIdentityDisplayName,
  parseVoiceCommand,
} from './unifiedVoiceCommandEngine.ts';

test('Test 1–4: Boy voice -> Switch to girl voice -> continued conversation -> Switch back to previous/boy voice', () => {
  // Start in Boy Voice (Puck)
  const initial = createDefaultUnifiedVoiceState('Puck');
  assert.equal(initial.activeVoiceId, 'Puck');
  assert.equal(getVoiceIdentityDisplayName(initial.activeVoiceId), 'Boy Voice');

  // Switch to girl voice
  const toGirl = parseVoiceCommand('Switch to girl voice', initial);
  assert.equal(toGirl.matched, true);
  assert.equal(toGirl.commandKind, 'switch_girl');
  assert.equal(toGirl.nextState.activeVoiceId, 'Kore');
  assert.equal(toGirl.nextState.previousVoiceId, 'Puck');
  assert.ok(toGirl.confirmationReply && toGirl.confirmationReply.length > 0);
  assert.equal(toGirl.remainingPrompt, undefined);

  // Continue normal conversation — stays locked to Girl Voice (Kore)
  const normalTurn = parseVoiceCommand('Tell me what makes a great friendship.', toGirl.nextState);
  assert.equal(normalTurn.matched, false);
  assert.equal(normalTurn.nextState.activeVoiceId, 'Kore');

  // Switch back to previous voice -> returns to Boy Voice (Puck)
  const backPrev = parseVoiceCommand('Switch back to previous voice', normalTurn.nextState);
  assert.equal(backPrev.matched, true);
  assert.equal(backPrev.commandKind, 'previous_voice');
  assert.equal(backPrev.nextState.activeVoiceId, 'Puck');
  assert.equal(backPrev.nextState.previousVoiceId, 'Kore');

  // Toggle ("Change your voice") flips Boy -> Girl cleanly
  const toggled = parseVoiceCommand('Change your voice', backPrev.nextState);
  assert.equal(toggled.matched, true);
  assert.equal(toggled.commandKind, 'toggle_voice');
  assert.equal(toggled.nextState.activeVoiceId, 'Kore');
});

test('Tone modifiers (deeper, softer, normal) and speed commands preserve active voice identity', () => {
  const boy = createDefaultUnifiedVoiceState('Puck');

  const deeper = parseVoiceCommand('Speak in a deeper voice', boy);
  assert.equal(deeper.matched, true);
  assert.equal(deeper.commandKind, 'deeper_voice');
  assert.equal(deeper.nextState.activeVoiceId, 'Puck');
  assert.equal(deeper.nextState.toneModifier, 'deeper');

  const softer = parseVoiceCommand('Speak in a softer voice', deeper.nextState);
  assert.equal(softer.matched, true);
  assert.equal(softer.commandKind, 'softer_voice');
  assert.equal(softer.nextState.activeVoiceId, 'Puck');
  assert.equal(softer.nextState.toneModifier, 'softer');

  const normal = parseVoiceCommand('Use your normal voice', softer.nextState);
  assert.equal(normal.matched, true);
  assert.equal(normal.commandKind, 'normal_voice');
  assert.equal(normal.nextState.toneModifier, 'normal');
  assert.equal(normal.nextState.speechRate, 1.0);

  const faster = parseVoiceCommand('Speak faster', normal.nextState);
  assert.equal(faster.matched, true);
  assert.ok(faster.nextState.speechRate > 1.0);

  const slower = parseVoiceCommand('Speak slower', normal.nextState);
  assert.equal(slower.matched, true);
  assert.ok(slower.nextState.speechRate < 1.0);
});

test('Inline voice command extracts remaining prompt after switching voice immediately', () => {
  const boy = createDefaultUnifiedVoiceState('Puck');
  const inline = parseVoiceCommand(
    'Switch to girl voice and deliver a dramatic cinema dialogue',
    boy
  );
  assert.equal(inline.matched, true);
  assert.equal(inline.nextState.activeVoiceId, 'Kore');
  assert.ok(
    inline.remainingPrompt && /dramatic cinema dialogue/i.test(inline.remainingPrompt),
    `Expected remaining prompt, got: ${inline.remainingPrompt}`
  );
});

test('Test 5 & 6: Performance router separates singing from dialogue and normal conversation', () => {
  const song1 = classifyVoicePerformanceRoute('Sing me an original romantic song in Kannada and English');
  assert.equal(song1.route, 'singing');

  const song2 = classifyVoicePerformanceRoute('Compose a melodic rap song about Bengaluru rain');
  assert.equal(song2.route, 'singing');

  const dialogue = classifyVoicePerformanceRoute('Deliver a dramatic movie dialogue about never giving up');
  assert.equal(dialogue.route, 'dialogue');
  assert.equal(dialogue.expressionHint, 'dramatic_dialogue');

  const comedy = classifyVoicePerformanceRoute('Do a comedy monologue about Bangalore traffic');
  assert.equal(comedy.route, 'dialogue');
  assert.equal(comedy.expressionHint, 'comedy');

  const convo = classifyVoicePerformanceRoute('Macha what is the plan for dinner tonight?');
  assert.equal(convo.route, 'conversation');
});

test('Test 9: 20 consecutive conversation turns keep voice identity 100% locked with zero drift', () => {
  let state = createDefaultUnifiedVoiceState('Kore');
  const prompts = [
    'Hey how are you doing today?',
    'Macha weather is super chill in Bengaluru right now.',
    'Wait seriously? Tell me more about that!',
    'Haha that is hilarious, tell another one.',
    'I am feeling a little tired after work.',
    'Can you motivate me to finish my project?',
    'Explain how black holes bend light simply.',
    'What should I cook for dinner in 15 minutes?',
    'Oh really, so that is how it works?',
    'Tell me a short bedtime story.',
    'Hey yaar give me three quick study tips.',
    'What is 25% of 840?',
    'Whisper something calm and reassuring.',
    'Give me a witty sarcastic comeback for being late.',
    'How do you say good morning in Kannada, Hindi, and Telugu?',
    'Suggest a chill weekend road trip from Mysore.',
    'Wait why did the sky turn orange at sunset?',
    'Give me a quick pep talk before my interview.',
    'Any fun movie trivia for tonight?',
    'Goodnight, talk to you tomorrow!',
  ];

  for (let i = 0; i < prompts.length; i += 1) {
    const res = parseVoiceCommand(prompts[i], state);
    assert.equal(res.matched, false, `Turn ${i + 1} should not accidentally trigger a voice switch`);
    state = res.nextState;
    assert.equal(state.activeVoiceId, 'Kore', `Voice drifted on turn ${i + 1}`);
  }
});
