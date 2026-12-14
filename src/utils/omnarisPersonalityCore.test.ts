import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOmnarisIntelligenceDirective,
  detectInputLanguage,
  isTeluguEnglishCodeSwitch,
  planOmnarisIntelligence,
  resolveBcp47ForLanguage,
} from './omnarisPersonalityCore';

test('detectInputLanguage recognizes Kannada, Kanglish, Telugu, Telugu+Kannada, Tamil, Tanglish, Malayalam, Manglish, Hindi, Hinglish, and English accurately', () => {
  assert.equal(detectInputLanguage('ನಮಸ್ಕಾರ, ಇವತ್ತು ಬೆಂಗಳೂರಿನಲ್ಲಿ ಹವಾಮಾನ ಹೇಗಿದೆ?'), 'kannada');
  assert.equal(detectInputLanguage('Naanu ninna love madtini'), 'kanglish');
  assert.equal(detectInputLanguage('Macha yen samachara, chill maadu guru'), 'kanglish');
  assert.equal(detectInputLanguage('నమస్కారం, ఈ రోజు ఎలా ఉన్నావు?'), 'telugu');
  assert.equal(detectInputLanguage('Ela unnavu ra, ninna kelasa aaytha macha?'), 'telugu_kannada');
  assert.equal(detectInputLanguage('வணக்கம், இன்று எப்படி இருக்கீங்க?'), 'tamil');
  assert.equal(detectInputLanguage('Semma machan, coding vera level ah irukku!'), 'tanglish');
  assert.equal(detectInputLanguage('നമസ്കാരം, ഇന്ന് സുഖമാണോ?'), 'malayalam');
  assert.equal(detectInputLanguage('Adipoli machane, pwoli idea aanu!'), 'manglish');
  assert.equal(detectInputLanguage('नमस्ते, आज का मौसम कैसा है?'), 'hindi');
  assert.equal(detectInputLanguage('Bhai kya haal hai yaar, bahut mast lag raha hai'), 'hinglish');
  assert.equal(detectInputLanguage('Explain quantum entanglement clearly.'), 'english');
});

test('isTeluguEnglishCodeSwitch and planOmnarisIntelligence handle colloquial Telugu-English (Tenglish) and Kannada-English (Kanglish) naturally', () => {
  assert.equal(
    isTeluguEnglishCodeSwitch('Arey mava, coding project start chesa but konchem tension ga undi'),
    true
  );
  assert.equal(isTeluguEnglishCodeSwitch('Explain quantum mechanics step by step'), false);

  const tenglishPlan = planOmnarisIntelligence({
    prompt: 'Arey mava, coding project start chesa but konchem tension ga undi, ela cheyyali?',
  });
  assert.equal(tenglishPlan.detectedLanguage, 'telugu');
  assert.equal(tenglishPlan.isTeluguEnglishMix, true);
  assert.equal(tenglishPlan.socialPsychology.socialIntent, 'balanced_support');

  const tenglishDirective = buildOmnarisIntelligenceDirective({
    aiName: 'Omnaris',
    plan: tenglishPlan,
    isLiveVoice: true,
  });
  assert.match(tenglishDirective, /Telugu-English \(Tenglish\)/i);
  assert.match(tenglishDirective, /Human Psychology & Social Intelligence Core/i);
  assert.match(tenglishDirective, /NEVER diagnose mental health/i);

  const kanglishPlan = planOmnarisIntelligence({
    prompt: 'Scene illa macha, naale exam ide but overthinking aagthide — plan maadona?',
  });
  assert.equal(kanglishPlan.detectedLanguage, 'kanglish');
  assert.ok(kanglishPlan.socialPsychology.detectedBiases.includes('analysis_paralysis'));
});

test('planOmnarisIntelligence activates OMNARIS playful banter for Kanglish affection prompt', () => {
  const plan = planOmnarisIntelligence({ prompt: 'Naanu ninna love madtini.' });
  assert.equal(plan.detectedLanguage, 'kanglish');
  assert.equal(plan.isFlirtOrAffectionBanter, true);
  assert.equal(plan.register, 'playful_witty');
  assert.ok(plan.exampleAnchor && plan.exampleAnchor.includes('buildup kodbeda'));
});

test('planOmnarisIntelligence detects sarcasm, distress empathy, serious technical, and live news', () => {
  const sarcasm = planOmnarisIntelligence({ prompt: 'Oh great, wow genius, slow clap for that bug!' });
  assert.equal(sarcasm.sarcasmDetected, true);
  assert.equal(sarcasm.register, 'sarcastic_banter');

  const sad = planOmnarisIntelligence({ prompt: 'I am feeling really overwhelmed and sad today' });
  assert.equal(sad.register, 'empathetic_support');

  const tech = planOmnarisIntelligence({
    prompt: 'Debug this TypeScript async race condition in our SQL database architecture step by step',
  });
  assert.equal(tech.register, 'serious_focused');
  assert.equal(tech.cognitiveDepth, 'multi_step');
  assert.ok(tech.activeModules.includes('knowledge'));

  const news = planOmnarisIntelligence({ prompt: 'What is the latest breaking Karnataka news today?' });
  assert.equal(news.requiresLiveSearch, true);
  assert.ok(news.activeModules.includes('live_intelligence'));
});

test('buildOmnarisIntelligenceDirective enforces OMNARIS naming (zero BUJJI), AI emotion honesty, and live-search truthfulness', () => {
  const plan = planOmnarisIntelligence({ prompt: 'Naanu ninna love madtini.' });
  const directive = buildOmnarisIntelligenceDirective({
    aiName: 'Omnaris',
    plan,
    hasLiveSearchAttached: false,
  });
  assert.match(directive, /NEVER claim to experience genuine biological human emotions/i);
  assert.match(directive, /NEVER invent breaking news/i);
  assert.match(directive, /OMNARIS/i);
  assert.equal(/bujji/i.test(directive), false);
});

test('resolveBcp47ForLanguage maps Kannada, Kanglish, Telugu, Tenglish, Tamil, Tanglish, Malayalam, Manglish, Hindi, and Auto correctly', () => {
  assert.equal(resolveBcp47ForLanguage('Kannada'), 'kn-IN');
  assert.equal(resolveBcp47ForLanguage('Kanglish'), 'kn-IN');
  assert.equal(resolveBcp47ForLanguage('Telugu'), 'te-IN');
  assert.equal(resolveBcp47ForLanguage('Tenglish'), 'te-IN');
  assert.equal(resolveBcp47ForLanguage('TelKannada'), 'kn-IN');
  assert.equal(resolveBcp47ForLanguage('Tamil'), 'ta-IN');
  assert.equal(resolveBcp47ForLanguage('Tanglish'), 'ta-IN');
  assert.equal(resolveBcp47ForLanguage('Malayalam'), 'ml-IN');
  assert.equal(resolveBcp47ForLanguage('Manglish'), 'ml-IN');
  assert.equal(resolveBcp47ForLanguage('Hindi'), 'hi-IN');
  assert.equal(resolveBcp47ForLanguage('Auto', 'kanglish'), 'kn-IN');
  assert.equal(resolveBcp47ForLanguage('Auto', 'telugu'), 'te-IN');
  assert.equal(resolveBcp47ForLanguage('Auto', 'tanglish'), 'ta-IN');
  assert.equal(resolveBcp47ForLanguage('Auto', 'manglish'), 'ml-IN');
  assert.equal(resolveBcp47ForLanguage('English'), 'en-US');

  const tamilPlan = planOmnarisIntelligence({
    prompt: 'Tell me a short story in Tanglish machan!',
  });
  assert.equal(tamilPlan.detectedLanguage, 'tanglish');
  assert.equal(tamilPlan.vocalPlan.speakingMode, 'storytelling');
  assert.equal(tamilPlan.vocalPlan.languageProfile.bcp47, 'ta-IN');
});
