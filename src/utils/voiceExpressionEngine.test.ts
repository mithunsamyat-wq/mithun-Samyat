import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_VOICE_EXPRESSIONS,
  buildSpeechExpressionPlan,
  classifyVoiceExpression,
  normalizeVoiceExpressionSettings,
} from './voiceExpressionEngine';
import { buildSpeakerIdentityStyleAnchor } from './liveVoiceIdentity';
import { resolveLockedTtsModelChain } from '../server/geminiService';

test('ALL_VOICE_EXPRESSIONS covers all 27 emotional and vocal performance expressions', () => {
  assert.equal(ALL_VOICE_EXPRESSIONS.length, 27);
  const ids = new Set(ALL_VOICE_EXPRESSIONS.map((e) => e.id));
  for (const required of [
    'happiness',
    'excitement',
    'genuine_laughter',
    'soft_laughter',
    'giggles',
    'humour',
    'comedy',
    'singing',
    'dramatic_dialogue',
    'surprise',
    'curiosity',
    'sadness',
    'concern',
    'empathy',
    'compassion',
    'calmness',
    'confidence',
    'seriousness',
    'suspense',
    'wonder',
    'storytelling',
    'character_voice',
    'mild_frustration',
    'confusion',
    'sarcasm',
    'playfulness',
    'whisper',
  ]) {
    assert.ok(ids.has(required as never), `Missing expression: ${required}`);
  }
});

test('classifyVoiceExpression picks empathy, concern, singing, comedy, dramatic_dialogue, mild_frustration, humour, seriousness, laughter, and confidence accurately', () => {
  assert.equal(
    classifyVoiceExpression({ text: 'Take a breath, I am here for you on this tough day.' }),
    'empathy'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Let us double-check that before you submit it.',
      userPrompt: 'I am really worried about my exam tomorrow and nervous it might go wrong.',
    }),
    'concern'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Late night coffee, city lights glow — chill maadu macha, let the rhythm flow!',
      userPrompt: 'Sing a fun song in Kanglish slang for me',
    }),
    'singing'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Storms do not scare someone who learned to build in the dark — watch what comes next.',
      userPrompt: 'Tell me a mass cinematic dialogue',
    }),
    'dramatic_dialogue'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Arey macha, alarm set at six, woke up at ten — Olympic gold medal in snoozing!',
      userPrompt: 'Do some comedy in slang and make me laugh',
    }),
    'comedy'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Yeah, that keeps breaking again and it is genuinely frustrating — let us fix it cleanly.',
      userPrompt: 'Ugh this build keeps breaking again, so annoying!',
    }),
    'mild_frustration'
  );
  assert.equal(
    classifyVoiceExpression({
      text: 'Okay, that is actually pretty hilarious — plot twist of the week.',
    }),
    'humour'
  );
  assert.equal(
    classifyVoiceExpression({ text: 'Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu!' }),
    'soft_laughter'
  );
  assert.equal(
    classifyVoiceExpression({ text: 'Here is the algorithm and database architecture step 1.' }),
    'confidence'
  );
  assert.equal(
    classifyVoiceExpression({ text: 'Critical warning: check this security constraint first.' }),
    'seriousness'
  );
});

test('buildSpeechExpressionPlan supports singing, comedy, dramatic dialogues, and keeps ONE locked TTS model without laughter on singing/concern', () => {
  const singingPlan = buildSpeechExpressionPlan({
    text: 'Late night coffee, city lights glow — chill maadu macha, let the rhythm flow!',
    userPrompt: 'Sing a short slang song for me',
    language: 'Kanglish',
    settings: { laughterFrequency: 'playful', expressiveness: 90, speechMode: 'expressive' },
  });
  assert.equal(singingPlan.expression, 'singing');
  assert.equal(singingPlan.recommendedTtsModel, 'gemini-3.8-flash-tts');
  assert.equal(singingPlan.includeNaturalLaughterCue, false);
  assert.match(singingPlan.stylePrompt, /Sing melodically/i);
  assert.match(singingPlan.stylePrompt, /EXACT SAME locked speaker voice/i);

  const comedyPlan = buildSpeechExpressionPlan({
    text: 'Arey macha, alarm set at six, woke up at ten — Olympic gold medal in snoozing!',
    userPrompt: 'Crack a comedy slang joke',
    language: 'Kanglish',
    settings: { laughterFrequency: 'natural', expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(comedyPlan.expression, 'comedy');
  assert.equal(comedyPlan.recommendedTtsModel, 'gemini-3.8-flash-tts');
  assert.equal(comedyPlan.includeNaturalLaughterCue, true);
  assert.match(comedyPlan.stylePrompt, /stand-up comedy timing/i);

  const dialoguePlan = buildSpeechExpressionPlan({
    text: 'Storms do not scare someone who learned to build in the dark — watch what comes next.',
    userPrompt: 'Give me a dramatic cinematic dialogue',
    language: 'English',
    settings: { laughterFrequency: 'playful', expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(dialoguePlan.expression, 'dramatic_dialogue');
  assert.equal(dialoguePlan.recommendedTtsModel, 'gemini-3.8-flash-tts');
  assert.equal(dialoguePlan.includeNaturalLaughterCue, false);
  assert.match(dialoguePlan.stylePrompt, /cinematic dialogue/i);

  const anchored = buildSpeakerIdentityStyleAnchor({
    voiceId: 'Kore',
    expressionStyle: singingPlan.stylePrompt,
  });
  assert.match(anchored, /STRICT SINGLE SPEAKER LOCK \(Kore\)/);
  assert.match(anchored, /Sing melodically/i);

  const modelChain = resolveLockedTtsModelChain('gemini-3.8-flash-tts', new Map(), Date.now());
  assert.deepEqual(modelChain, ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);

  const playfulPlan = buildSpeechExpressionPlan({
    text: 'Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu!',
    language: 'Kanglish',
    settings: { laughterFrequency: 'natural', expressiveness: 80, speechMode: 'expressive' },
  });
  assert.equal(playfulPlan.expression, 'soft_laughter');
  assert.equal(playfulPlan.includeNaturalLaughterCue, true);
  assert.equal(playfulPlan.recommendedTtsModel, 'gemini-3.8-flash-tts');
  assert.ok(playfulPlan.formattedSpeechText.includes('<laugh>'));
  assert.match(playfulPlan.stylePrompt, /Kannada-English/i);
  assert.match(playfulPlan.stylePrompt, /avoid flat monotone/i);

  const tenglishPlan = buildSpeechExpressionPlan({
    text: 'Arey lite teesko mava, okka step mundu start cheddam — pressure pettukoku?',
    language: 'Tenglish',
    userPrompt: 'Konchem tension ga undi project gurinchi',
    settings: { laughterFrequency: 'playful', expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(tenglishPlan.expression, 'empathy');
  assert.match(tenglishPlan.stylePrompt, /Telugu-English/i);
  assert.match(tenglishPlan.stylePrompt, /Lift intonation naturally/i);
  assert.equal(tenglishPlan.includeNaturalLaughterCue, false);
  assert.ok(!tenglishPlan.formattedSpeechText.includes('<laugh>'));

  const concernPlan = buildSpeechExpressionPlan({
    text: 'I hear why you are worried about tomorrow — let us take it step by step safely.',
    userPrompt: 'I am anxious about my health checkup tomorrow.',
    settings: { laughterFrequency: 'playful', expressiveness: 95, speechMode: 'expressive' },
  });
  assert.equal(concernPlan.expression, 'concern');
  assert.equal(concernPlan.includeNaturalLaughterCue, false);
  assert.ok(!concernPlan.formattedSpeechText.includes('<laugh>'));

  const frustrationPlan = buildSpeechExpressionPlan({
    text: 'Ugh, that bug keeps breaking right when you need it — let us trace it cleanly.',
    userPrompt: 'Still not working, so annoying!',
    settings: { laughterFrequency: 'playful', expressiveness: 95, speechMode: 'expressive' },
  });
  assert.equal(frustrationPlan.expression, 'mild_frustration');
  assert.equal(frustrationPlan.includeNaturalLaughterCue, false);
  assert.ok(!frustrationPlan.formattedSpeechText.includes('<laugh>'));

  const neutralPlan = buildSpeechExpressionPlan({
    text: 'Haha that was funny!',
    settings: { speechMode: 'neutral', speakingSpeed: 1.25 },
  });
  assert.equal(neutralPlan.includeNaturalLaughterCue, false);
  assert.equal(neutralPlan.recommendedTtsModel, 'gemini-3.8-flash-lite-tts');
  assert.equal(neutralPlan.playbackRate, 1.25);
});

test('classifyVoiceExpression & buildSpeechExpressionPlan support compassion, suspense, wonder, storytelling, character_voice, <gasp>/<breath> cues, and Tamil/Malayalam prosody', () => {
  const compassionPlan = buildSpeechExpressionPlan({
    text: 'Be gentle with yourself tonight — healing takes time, and you deserve peace.',
    settings: { expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(compassionPlan.expression, 'compassion');
  assert.equal(compassionPlan.vocalBurstTag, '<breath>');
  assert.ok(compassionPlan.formattedSpeechText.startsWith('<breath>'));

  const suspensePlan = buildSpeechExpressionPlan({
    text: 'Silence fell across the hallway — suddenly the locked door swung open!',
    settings: { expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(suspensePlan.expression, 'suspense');
  assert.equal(suspensePlan.vocalBurstTag, '<gasp>');
  assert.ok(suspensePlan.formattedSpeechText.startsWith('<gasp>'));

  const wonderPlan = buildSpeechExpressionPlan({
    text: 'Imagine standing beneath ancient stars — truly breathtaking cosmic wonder.',
    settings: { expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(wonderPlan.expression, 'wonder');
  assert.equal(wonderPlan.vocalBurstTag, '<gasp>');

  const storyPlan = buildSpeechExpressionPlan({
    text: 'Once upon a rainy monsoon evening in Kochi, a lantern flickered by the pier.',
    userPrompt: 'Tell me a short story',
    language: 'Manglish',
    settings: { expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(storyPlan.expression, 'storytelling');
  assert.equal(storyPlan.vocalBurstTag, '<breath>');
  assert.match(storyPlan.stylePrompt, /Malayalam-English/i);

  const charPlan = buildSpeechExpressionPlan({
    text: 'Ahoy, curious traveler — step aboard!',
    userPrompt: 'Speak like a pirate captain',
    language: 'Tanglish',
    settings: { expressiveness: 85, speechMode: 'expressive' },
  });
  assert.equal(charPlan.expression, 'character_voice');
  assert.match(charPlan.stylePrompt, /Tamil-English/i);

  const singingHonest = buildSpeechExpressionPlan({
    text: 'Late night coffee, city lights glow — let the rhythm flow!',
    userPrompt: 'Sing a song for me',
  });
  assert.match(singingHonest.aiExpressionNotice, /lyria-3-clip-preview/i);
});

test('normalizeVoiceExpressionSettings clamps invalid out-of-range values safely', () => {
  const normalized = normalizeVoiceExpressionSettings({
    intensity: 200,
    speakingSpeed: 9,
    expressiveness: -10,
    laughterFrequency: 'invalid' as never,
  });
  assert.equal(normalized.intensity, 100);
  assert.equal(normalized.speakingSpeed, 1.5);
  assert.equal(normalized.expressiveness, 0);
  assert.equal(normalized.laughterFrequency, 'natural');
});
