import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmotionAudioControl,
  mapExpressionToCanonicalEmotion,
  type CanonicalEmotionDelivery,
} from './emotionAudioController.ts';
import type { VoiceExpressionType } from './voiceExpressionEngine.ts';

test('maps diverse voice expressions into all 8 canonical speech emotions accurately', () => {
  assert.equal(mapExpressionToCanonicalEmotion('happiness', 'Great news!'), 'HAPPY');
  assert.equal(mapExpressionToCanonicalEmotion('excitement', 'Woohoo!'), 'EXCITED');
  assert.equal(mapExpressionToCanonicalEmotion('sadness', 'I am sorry to hear that.'), 'SAD');
  assert.equal(mapExpressionToCanonicalEmotion('seriousness', 'This requires urgent care.'), 'SERIOUS');
  assert.equal(mapExpressionToCanonicalEmotion('curiosity', 'Wait, seriously? What happened?'), 'CURIOUS');
  assert.equal(mapExpressionToCanonicalEmotion('calmness', 'Take a deep breath.'), 'CALM');
  assert.equal(mapExpressionToCanonicalEmotion('dramatic_dialogue', 'And then everything changed.'), 'DRAMATIC');
  assert.equal(mapExpressionToCanonicalEmotion('empathy', 'I understand how heavy that feels.'), 'EMPATHETIC');
});

test('buildEmotionAudioControl produces concise (<340 char) gender-locked TTS style prompts for all 8 emotions', () => {
  const cases: Array<{ expr: VoiceExpressionType; expected: CanonicalEmotionDelivery }> = [
    { expr: 'happiness', expected: 'HAPPY' },
    { expr: 'sadness', expected: 'SAD' },
    { expr: 'excitement', expected: 'EXCITED' },
    { expr: 'seriousness', expected: 'SERIOUS' },
    { expr: 'curiosity', expected: 'CURIOUS' },
    { expr: 'calmness', expected: 'CALM' },
    { expr: 'dramatic_dialogue', expected: 'DRAMATIC' },
    { expr: 'empathy', expected: 'EMPATHETIC' },
  ];

  for (const { expr, expected } of cases) {
    const girlCtrl = buildEmotionAudioControl({
      expression: expr,
      voiceName: 'Kore',
      spokenText: expected === 'CURIOUS' ? 'Wait, seriously? What happened?' : 'Testing natural speech delivery.',
    });
    assert.equal(girlCtrl.emotion, expected);
    assert.ok(
      girlCtrl.ttsStylePrompt.length <= 340,
      `Expected concise style prompt <= 340 chars for ${expected}, got ${girlCtrl.ttsStylePrompt.length}`
    );
    assert.match(girlCtrl.ttsStylePrompt, /Natural warm adult feminine voice/i);
    assert.ok(girlCtrl.sentencePauseMs >= 80 && girlCtrl.sentencePauseMs <= 360);

    const boyCtrl = buildEmotionAudioControl({
      expression: expr,
      voiceName: 'Puck',
      spokenText: 'Testing natural boy voice delivery.',
    });
    assert.match(boyCtrl.ttsStylePrompt, /Natural warm adult masculine voice/i);
  }
});

test('adds rising questioning intonation cue when text contains a question mark', () => {
  const ctrl = buildEmotionAudioControl({
    expression: 'curiosity',
    voiceName: 'Kore',
    spokenText: 'Wait, seriously? What happened?',
  });
  assert.equal(ctrl.emotion, 'CURIOUS');
  assert.match(ctrl.ttsStylePrompt, /question|intonation|rising/i);
});

test('supports deeper and softer tone modifiers and whisper/humour/sadness acoustic cues', () => {
  const deeperBoy = buildEmotionAudioControl({
    expression: 'confidence',
    voiceName: 'Puck',
    toneModifier: 'deeper',
    spokenText: 'You have got this, trust your work.',
  });
  assert.match(deeperBoy.ttsStylePrompt, /deeper|richer/i);
  assert.match(deeperBoy.ttsStylePrompt, /adult masculine voice/i);
  assert.ok(deeperBoy.ttsStylePrompt.length <= 340);

  const softerGirl = buildEmotionAudioControl({
    expression: 'empathy',
    voiceName: 'Kore',
    toneModifier: 'softer',
    spokenText: 'Take your time, I am listening quietly.',
  });
  assert.match(softerGirl.ttsStylePrompt, /softer|gentle/i);
  assert.match(softerGirl.ttsStylePrompt, /adult feminine voice/i);

  const sarcastic = buildEmotionAudioControl({
    expression: 'sarcasm',
    voiceName: 'Puck',
    spokenText: 'Oh yeah sure, totally believable story.',
  });
  assert.match(sarcastic.ttsStylePrompt, /sarcastic|deadpan|ironic|witty|playful/i);
});
