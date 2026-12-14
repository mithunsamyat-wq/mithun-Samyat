import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LiveVoiceDirectiveStripper,
  resolveStickyConversationLanguage,
  resolveVisualReactionPlan,
  stripLeadingVisualDirective,
} from './omnarisVisualReactionEngine.ts';
import { planEmotionalIntelligence } from './omnarisEmotionalIntelligenceEngine.ts';

test('LiveVoiceDirectiveStripper strips leading [[EMO:...|REACT:...|LANG:...]] across chunked deltas with zero leakage', () => {
  const stripper = new LiveVoiceDirectiveStripper();
  const r1 = stripper.push('[[EMO:laugh');
  assert.equal(r1.text, '');
  assert.equal(r1.directive, null);

  const r2 = stripper.push('ing|REACT:bounce|LANG:kanglish]] Haha, ');
  assert.equal(r2.text, 'Haha, ');
  assert.equal(r2.directive?.emotion, 'laughing');
  assert.equal(r2.directive?.reaction, 'bounce');
  assert.equal(r2.directive?.language, 'kanglish');

  const r3 = stripper.push('aythu buildup kodbeda!');
  assert.equal(r3.text, 'aythu buildup kodbeda!');
  assert.equal(r3.directive, null);
});

test('LiveVoiceDirectiveStripper passes plain non-tag text immediately with zero buffering delay', () => {
  const stripper = new LiveVoiceDirectiveStripper();
  const r1 = stripper.push('Hey there!');
  assert.equal(r1.text, 'Hey there!');
  assert.equal(r1.directive, null);
});

test('resolveVisualReactionPlan triggers playful shake + dismissal card on Kannada-English pushback or space requests', () => {
  const kanglishDismiss = resolveVisualReactionPlan({
    userPrompt: 'Muchu bayi aythu, buildup kodbeda loafer',
    replyText: 'Aythu aythu, chill maadu! Start a fresh chat when you are ready!',
  });
  assert.equal(kanglishDismiss.emotion, 'playful_dismiss');
  assert.equal(kanglishDismiss.screenReaction, 'shake');
  assert.equal(kanglishDismiss.showDismissalCard, true);
  assert.ok(kanglishDismiss.dismissalMessage);
  assert.ok(kanglishDismiss.emojis.length > 0);

  const spaceReq = resolveVisualReactionPlan({
    userPrompt: "I don't want to talk right now",
    replyText: "Okay, I'll give you some space.",
  });
  assert.equal(spaceReq.showDismissalCard, true);
  assert.equal(spaceReq.screenReaction, 'shake');
  assert.match(spaceReq.dismissalMessage ?? '', /give you some space/i);
});

test('resolveVisualReactionPlan maps LLM directives and contextual emotions cleanly and stays neutral without evidence', () => {
  const { cleanText, directive } = stripLeadingVisualDirective(
    '[[EMO:angry|REACT:shake|LANG:english]] Hey, take a breath — let us sort this out calmly.'
  );
  assert.equal(cleanText, 'Hey, take a breath — let us sort this out calmly.');
  const angryPlan = resolveVisualReactionPlan({
    userPrompt: 'This is so annoying!',
    replyText: cleanText,
    llmDirective: directive,
  });
  assert.equal(angryPlan.emotion, 'angry');
  assert.equal(angryPlan.emojiMotion, 'fall');
  assert.ok(angryPlan.emojis.includes('😠'));
  assert.equal(angryPlan.source, 'llm_directive');

  const sadEmo = planEmotionalIntelligence({ prompt: 'I had a really rough day and feel sad.' });
  const sadPlan = resolveVisualReactionPlan({
    userPrompt: 'I had a really rough day and feel sad.',
    replyText: "I'm sorry you're going through that. Take it slow.",
    emotionalPlan: sadEmo,
  });
  assert.equal(sadPlan.emotion, 'sad');
  assert.equal(sadPlan.emojiMotion, 'fall');

  // Neutral factual question must NOT fabricate a fake emotion or emoji rain
  const neutralPlan = resolveVisualReactionPlan({
    userPrompt: 'What is the boiling point of water?',
    replyText: 'Water boils at 100 degrees Celsius at sea level.',
  });
  assert.equal(neutralPlan.emotion, 'neutral');
  assert.equal(neutralPlan.particleCount, 0);
  assert.equal(neutralPlan.screenReaction, 'none');
});

test('resolveStickyConversationLanguage switches cleanly between English, Kannada, Telugu, and Hindi without losing context on short follow-ups', () => {
  assert.equal(
    resolveStickyConversationLanguage({ detected: 'kannada', prompt: 'ಹೇಗಿದ್ದೀಯಾ?' }),
    'Kannada'
  );
  assert.equal(
    resolveStickyConversationLanguage({ detected: 'telugu', prompt: 'Nuuvu ela unnav?' }),
    'Telugu'
  );
  assert.equal(
    resolveStickyConversationLanguage({ detected: 'hindi', prompt: 'आप कैसे हैं?' }),
    'Hindi'
  );
  // Short ambiguous follow-up keeps previous language
  assert.equal(
    resolveStickyConversationLanguage({
      detected: 'english',
      prompt: 'okay',
      previousLanguage: 'Telugu',
    }),
    'Telugu'
  );
  // Explicit English sentence switches back to English
  assert.equal(
    resolveStickyConversationLanguage({
      detected: 'english',
      prompt: 'Now explain photosynthesis in simple English.',
      previousLanguage: 'Telugu',
    }),
    'English'
  );
});
