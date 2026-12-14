import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNED_ROBOTIC_FILLERS,
  COMPLEX_EMOTIONS,
  NEGATIVE_EMOTIONS,
  POSITIVE_EMOTIONS,
  buildEmotionalIntelligenceDirective,
  planEmotionalIntelligence,
  recognizeFullSpectrumEmotion,
  selectAutomaticOmnarisMode,
} from './omnarisEmotionalIntelligenceEngine';
import {
  buildOmnarisIntelligenceDirective,
  planOmnarisIntelligence,
} from './omnarisPersonalityCore';
import { buildEmotionAudioControl } from './emotionAudioController';
import { buildLiveTtsVerbatimDirective } from '../server/geminiService';
import { getProviderRegistryStatus } from '../server/aiProviders';

test('emotion spectrum covers 20 positive, 18 negative, and 15 complex unique emotions', () => {
  assert.equal(POSITIVE_EMOTIONS.length, 20);
  assert.equal(NEGATIVE_EMOTIONS.length, 18);
  assert.equal(COMPLEX_EMOTIONS.length, 15);
  const all = new Set([...POSITIVE_EMOTIONS, ...NEGATIVE_EMOTIONS, ...COMPLEX_EMOTIONS]);
  assert.equal(all.size, 53);
});

test('recognizes simultaneous mixed emotions with epistemic humility', () => {
  const hopefulAnxiety = recognizeFullSpectrumEmotion(
    "I'm super anxious and stressed about tomorrow's exam, yet weirdly hopeful too!"
  );
  assert.equal(hopefulAnxiety.isMixed, true);
  assert.equal(hopefulAnxiety.primaryEmotion, 'hopeful_anxiety');
  assert.match(hopefulAnxiety.epistemicCue, /possible|sounds like|without assuming certainty/i);

  const bittersweet = recognizeFullSpectrumEmotion(
    'Thinking about childhood memories makes me nostalgic and a little sad, yet so grateful.'
  );
  assert.equal(bittersweet.isMixed, true);
  assert.equal(bittersweet.primaryEmotion, 'bittersweetness');
});

test('plans smooth emotional transitions without abrupt jumps', () => {
  const sadPlan = planEmotionalIntelligence({
    prompt: 'I had a rough day and feel really sad and lonely right now.',
  });
  assert.equal(sadPlan.recognition.primaryEmotion, 'sadness');
  assert.deepEqual(sadPlan.transition.arcSteps, ['sadness', 'empathy', 'gentle_encouragement']);
  assert.equal(sadPlan.automaticMode, 'empathetic_support');
  assert.equal(sadPlan.voiceDelivery.profileId, 'SADNESS');

  const curiosityPlan = planEmotionalIntelligence({
    prompt: 'How does quantum entanglement work across light-years of cosmos?',
  });
  assert.deepEqual(curiosityPlan.transition.arcSteps, ['curiosity', 'wonder', 'enthusiasm']);
  assert.equal(curiosityPlan.voiceDelivery.profileId, 'CURIOSITY');

  const bridgePlan = planEmotionalIntelligence({
    prompt: 'Phew, finally fixed it! Feeling so relieved and happy now!',
    history: [{ role: 'user', text: 'Ugh I am so frustrated and stressed about this bug.' }],
  });
  assert.equal(bridgePlan.transition.previousEmotion, 'frustration');
  assert.equal(bridgePlan.transition.arcSteps[0], 'frustration');
});

test('automatic mode selection picks correct mode without manual toggles', () => {
  assert.equal(
    selectAutomaticOmnarisMode({
      prompt: 'Sing a fun Kanglish song about late-night coding!',
      recognition: recognizeFullSpectrumEmotion('Sing a fun Kanglish song about late-night coding!'),
    }),
    'singing'
  );
  assert.equal(
    selectAutomaticOmnarisMode({
      prompt: 'Give me an epic mass dialogue for a sci-fi hero!',
      recognition: recognizeFullSpectrumEmotion('Give me an epic mass dialogue for a sci-fi hero!'),
    }),
    'cinematic_dialogue'
  );
  assert.equal(
    selectAutomaticOmnarisMode({
      prompt: 'Tell me a story about a futuristic city in the clouds.',
      recognition: recognizeFullSpectrumEmotion('Tell me a story about a futuristic city in the clouds.'),
    }),
    'storytelling'
  );
  assert.equal(
    selectAutomaticOmnarisMode({
      prompt: 'Debug this TypeScript database architecture error.',
      recognition: recognizeFullSpectrumEmotion('Debug this TypeScript database architecture error.'),
    }),
    'serious_professional'
  );
  assert.equal(
    selectAutomaticOmnarisMode({
      prompt: 'Yeah right, sure buddy, totally believable.',
      recognition: recognizeFullSpectrumEmotion('Yeah right, sure buddy, totally believable.'),
    }),
    'playful_witty'
  );
});

test('personality core integrates futuristic witty OMNARIS directive without copyrighted character leakage and bans robotic fillers', () => {
  const plan = planOmnarisIntelligence({
    prompt: 'Macha, give me a witty futuristic comeback!',
    selectedLanguage: 'Auto',
  });
  const directive = buildOmnarisIntelligenceDirective({
    aiName: 'OMNARIS',
    plan,
    isLiveVoice: true,
  });
  assert.match(directive, /Futuristic Witty Companion/i);
  assert.match(directive, /NEVER copy copyrighted/i);
  assert.equal(/bujji/i.test(directive), false);
  assert.match(directive, /I understand\./);
  assert.match(directive, /How can I help you\?/);
  assert.ok(BANNED_ROBOTIC_FILLERS.length >= 5);

  const standalone = buildEmotionalIntelligenceDirective(plan.emotionalIntelligence, 'OMNARIS');
  assert.match(standalone, /Emotional Intelligence Engine v2\.0/i);
});

test('emotion audio controller applies Stage 4 emotional cues cleanly within concise length', () => {
  const nostalgiaPlan = planEmotionalIntelligence({
    prompt: 'I miss those good old childhood memories so much.',
  });
  const audioSpec = buildEmotionAudioControl({
    expression: 'calmness',
    spokenText: 'Those warm evenings really stick with you.',
    voiceName: 'Kore',
    emotionalVoiceCue: nostalgiaPlan.voiceDelivery.ttsVoiceCue,
  });
  assert.match(audioSpec.ttsStylePrompt, /nostalgic/i);
  assert.ok(audioSpec.ttsStylePrompt.length <= 320);
});

test('buildLiveTtsVerbatimDirective strips raw vocal XML tags, avoids <speak> echo, and delivers expressive human voice-actor cues', () => {
  const girlDir = buildLiveTtsVerbatimDirective(
    '<laugh> Okay, that comeback actually caught me off guard! <breath>',
    'Natural warm adult feminine voice.',
    'Kore'
  );
  assert.equal(girlDir.userTurnText.includes('<laugh>'), false);
  assert.equal(girlDir.userTurnText.includes('<breath>'), false);
  assert.equal(girlDir.userTurnText.includes('<speak>'), false);
  assert.equal(girlDir.userTurnText, 'haha, Okay, that comeback actually caught me off guard!');
  assert.match(girlDir.systemInstruction, /human chuckle/i);
  assert.match(girlDir.systemInstruction, /young adult woman/i);
  assert.match(girlDir.systemInstruction, /NEVER flat, NEVER robotic/i);

  const boyDir = buildLiveTtsVerbatimDirective(
    'Machaa, let us ship this right now!',
    'Natural warm adult masculine voice.',
    'Puck'
  );
  assert.equal(boyDir.userTurnText, 'Machaa, let us ship this right now!');
  assert.match(boyDir.systemInstruction, /young adult man/i);
});

test('provider registry accurately reports active Gemini models and never falsely marks OpenAI connected without a real key', () => {
  const prevOpenAi = process.env.OPENAI_API_KEY;
  try {
    process.env.OPENAI_API_KEY = 'YOUR_OPENAI_API_KEY';
    const statuses = getProviderRegistryStatus();
    const openai = statuses.find((s) => s.id === 'openai');
    assert.ok(openai);
    assert.equal(openai.connected, false);

    const gemini = statuses.find((s) => s.id === 'gemini');
    assert.ok(gemini);
    if (gemini.connected) {
      assert.ok(gemini.models.includes('gemini-3.5-flash-lite'));
      assert.ok(gemini.models.includes('gemini-4-live'));
      assert.equal(gemini.models.includes('gemini-3.1-flash-lite'), false);
    }
  } finally {
    if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAi;
  }
});
