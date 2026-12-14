import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVocalIntelligenceDirective,
  detectVocalLanguageProfile,
  planVocalIntelligence,
} from './omnarisVocalIntelligenceEngine';

test('planVocalIntelligence routes all 8 Dynamic Voice Personality Modes and Dialogue Performance types accurately', () => {
  const casual = planVocalIntelligence({ prompt: 'Hey, how is your day going?' });
  assert.equal(casual.speakingMode, 'casual');
  assert.equal(casual.responseIntent, 'conversation');

  const pro = planVocalIntelligence({
    prompt: 'Review this distributed SQL database architecture and TypeScript service layer.',
  });
  assert.equal(pro.speakingMode, 'professional');
  assert.equal(pro.voiceParameters.intensityHint, 'subtle');

  const cinematic = planVocalIntelligence({
    prompt: 'Deliver a heroic cinematic monologue about rising from failure.',
  });
  assert.equal(cinematic.speakingMode, 'cinematic');
  assert.equal(cinematic.dialoguePerformance, 'cinematic_monologue');
  assert.equal(cinematic.audioGenerationMode, 'dialogue_performance');
  assert.ok(cinematic.vocalBehaviors.includes('dramatic_dialogue'));

  const motivational = planVocalIntelligence({
    prompt: 'Give me a motivational speech to rally before the final match!',
  });
  assert.equal(motivational.speakingMode, 'cinematic');
  assert.equal(motivational.dialoguePerformance, 'motivational_speech');
  assert.ok(motivational.vocalBehaviors.includes('expressive_shout'));

  const emotional = planVocalIntelligence({
    prompt: 'I feel heartbroken and crying after a really tough day.',
  });
  assert.equal(emotional.speakingMode, 'emotional');
  assert.ok(emotional.vocalBehaviors.includes('crying_performance'));
  assert.ok(emotional.vocalBehaviors.includes('sigh'));
  assert.equal(emotional.voiceParameters.supportedVocalBurstTag, '<breath>');

  const comedy = planVocalIntelligence({
    prompt: 'Crack a stand-up comedy slang joke about Monday mornings!',
  });
  assert.equal(comedy.speakingMode, 'comedy');
  assert.equal(comedy.dialoguePerformance, 'comedy_dialogue');
  assert.equal(comedy.voiceParameters.supportedVocalBurstTag, '<laugh>');

  const story = planVocalIntelligence({
    prompt: 'Tell me a short story about a quiet lantern in old Mysore.',
  });
  assert.equal(story.speakingMode, 'storytelling');
  assert.equal(story.dialoguePerformance, 'story_narration');
  assert.ok(story.vocalBehaviors.includes('storytelling_narration'));

  const character = planVocalIntelligence({
    prompt: 'Speak like a pirate captain discovering a glowing compass!',
  });
  assert.equal(character.speakingMode, 'character');
  assert.equal(character.dialoguePerformance, 'character_roleplay');
  assert.equal(character.characterStyleHint, 'pirate captain discovering a glowing');
  assert.ok(character.vocalBehaviors.includes('character_voice'));
});

test('Singing Mode is strictly honest about TTS-only limitation and reports required music model', () => {
  const singing = planVocalIntelligence({
    prompt: 'Sing a fun late-night coffee song in Kanglish slang for me!',
  });
  assert.equal(singing.speakingMode, 'singing');
  assert.equal(singing.audioGenerationMode, 'singing_lyrics_only_needs_music_model');
  assert.equal(singing.singingAudioCapability.dedicatedMusicModelConnected, false);
  assert.equal(singing.singingAudioCapability.requiredModel, 'lyria-3-clip-preview');
  assert.equal(singing.singingAudioCapability.currentSpeechModel, 'gemini-3.8-flash-tts');
  assert.match(singing.singingAudioCapability.honestNotice, /lyria-3-clip-preview/i);

  const directive = buildVocalIntelligenceDirective(singing);
  assert.match(directive, /Honest Singing Capability Rule/i);
  assert.match(directive, /DO NOT claim you synthesized a studio-sung vocal track/i);
  assert.match(directive, /lyria-3-clip-preview/i);
});

test('detectVocalLanguageProfile detects all 6 priority languages and regional code-switching cleanly', () => {
  assert.equal(detectVocalLanguageProfile('Explain black holes simply.').primaryLanguage, 'english');
  assert.equal(detectVocalLanguageProfile('ನಮಸ್ಕಾರ, ಹೇಗಿದ್ದೀಯ?').primaryLanguage, 'kannada');
  assert.equal(detectVocalLanguageProfile('Scene illa macha, chill maadu guru!').primaryLanguage, 'kanglish');
  assert.equal(detectVocalLanguageProfile('नमस्ते, आज कैसा दिन है?').primaryLanguage, 'hindi');
  assert.equal(detectVocalLanguageProfile('Bhai kya haal hai yaar, bahut mast!').primaryLanguage, 'hinglish');
  assert.equal(detectVocalLanguageProfile('வணக்கம், எப்படி இருக்கீங்க?').primaryLanguage, 'tamil');
  assert.equal(detectVocalLanguageProfile('Semma work machan, vera level coding!').primaryLanguage, 'tanglish');
  assert.equal(detectVocalLanguageProfile('నమస్కారం, ఎలా ఉన్నావు?').primaryLanguage, 'telugu');
  assert.equal(detectVocalLanguageProfile('Arey lite teesko mava, project pakka!').primaryLanguage, 'tenglish');
  assert.equal(detectVocalLanguageProfile('നമസ്കാരം, സുഖമാണോ?').primaryLanguage, 'malayalam');
  assert.equal(detectVocalLanguageProfile('Adipoli machane, pwoli idea aanu!').primaryLanguage, 'manglish');
  assert.equal(detectVocalLanguageProfile('Adipoli machane, pwoli idea aanu!').bcp47, 'ml-IN');
  assert.equal(detectVocalLanguageProfile('Semma work machan!').bcp47, 'ta-IN');
});
