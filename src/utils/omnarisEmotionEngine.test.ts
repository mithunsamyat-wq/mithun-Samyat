import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHumanEmotionalDirective,
  detectChatEmotion,
  normalizeCompanionVibe,
} from './omnarisEmotionEngine.ts';

describe('OMNARIS Human Emotional Connection & Mood-Lighting Engine', () => {
  it('detects sad/stressed messages and triggers calm comfort lighting & gentle emojis', () => {
    const mood = detectChatEmotion("I'm feeling really sad and lonely today");
    assert.equal(mood.mood, 'sad');
    assert.equal(mood.shouldShowEffect, true);
    assert.ok(mood.emojis.includes('💙'));
    assert.ok(mood.durationMs >= 3000);
  });

  it('detects insult/roast challenges and triggers playful roast lighting & fire/laugh emojis', () => {
    const mood = detectChatEmotion('Roast me right now, you are boring');
    assert.equal(mood.mood, 'roast');
    assert.equal(mood.shouldShowEffect, true);
    assert.ok(mood.emojis.includes('🔥'));
  });

  it('detects procrastination/late-night habits and triggers caring scold mode', () => {
    const mood = detectChatEmotion('I wasted my day scrolling reels and skipped sleep, scold me');
    assert.equal(mood.mood, 'scold');
    assert.equal(mood.shouldShowEffect, true);
    assert.ok(mood.emojis.includes('😤'));
  });

  it('detects girlfriend/boyfriend sweet closeness and triggers warm rose-gold lighting', () => {
    const mood = detectChatEmotion('Talk like my girlfriend and give me a warm hug');
    assert.equal(mood.mood, 'affection');
    assert.equal(mood.shouldShowEffect, true);
    assert.ok(mood.emojis.includes('💖'));
  });

  it('detects happy celebration messages and triggers joyful golden lighting & emojis', () => {
    const mood = detectChatEmotion('Yay I passed my exam, I am so happy!');
    assert.equal(mood.mood, 'happy');
    assert.equal(mood.shouldShowEffect, true);
    assert.ok(mood.emojis.includes('🎉'));
  });

  it('keeps pure math and technical queries calm & neutral without emoji clutter', () => {
    const mathMood = detectChatEmotion('1+2+3+4+5+6+7+8+9+10');
    assert.equal(mathMood.mood, 'neutral');
    assert.equal(mathMood.shouldShowEffect, false);
    assert.equal(mathMood.emojis.length, 0);

    const techMood = detectChatEmotion('Fix this TypeScript compile error in my API endpoint');
    assert.equal(techMood.mood, 'neutral');
    assert.equal(techMood.shouldShowEffect, false);
  });

  it('activates playful banter naturally during long conversations or playful vibe', () => {
    const vibe = normalizeCompanionVibe('playful');
    assert.equal(vibe, 'playful');
    const mood = detectChatEmotion('hey what are you doing now', 8, 'playful');
    assert.equal(mood.mood, 'roast');
    assert.equal(mood.shouldShowEffect, true);

    const directive = buildHumanEmotionalDirective(mood, vibe, 8);
    assert.ok(directive.includes('PLAYFUL ROAST'));
    assert.ok(directive.includes('human'));
  });

  it('defaults unknown companion vibes safely to human', () => {
    assert.equal(normalizeCompanionVibe('invalid-vibe'), 'human');
    assert.equal(normalizeCompanionVibe(undefined), 'human');
  });
});
