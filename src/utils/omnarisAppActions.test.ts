import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAppActionIntent, detectLiveResearchIntent } from './omnarisAppActions.ts';

test('detectAppActionIntent parses WhatsApp message to father with saved contact', () => {
  const action = detectAppActionIntent(
    'open whatsapp and write message to my father im in college',
    [{ id: 'c1', label: 'Father', phone: '+91 9876543210' }]
  );
  assert.ok(action);
  assert.equal(action.appId, 'whatsapp');
  assert.equal(action.actionType, 'send_message');
  assert.equal(action.recipientLabel, 'Father');
  assert.equal(action.prefilledMessage, "I'm in college");
  assert.equal(action.launchUrl, 'https://wa.me/919876543210?text=I\'m%20in%20college');
});

test('detectAppActionIntent parses WhatsApp message even without saved number', () => {
  const action = detectAppActionIntent(
    'open whatsaap and wrute message to my father im in college',
    []
  );
  assert.ok(action);
  assert.equal(action.appId, 'whatsapp');
  assert.equal(action.recipientLabel, 'Father');
  assert.equal(action.prefilledMessage, "I'm in college");
  assert.ok(action.launchUrl.startsWith('https://wa.me/?text='));
});

test('detectAppActionIntent parses open YouTube and YouTube search', () => {
  const openYt = detectAppActionIntent('open youtube');
  assert.ok(openYt);
  assert.equal(openYt.appId, 'youtube');
  assert.equal(openYt.launchUrl, 'https://www.youtube.com/');

  const searchYt = detectAppActionIntent('open youtube and search quantum physics lectures');
  assert.ok(searchYt);
  assert.equal(searchYt.appId, 'youtube');
  assert.equal(searchYt.actionType, 'search_app');
  assert.ok(searchYt.launchUrl.includes('quantum%20physics%20lectures'));
});

test('detectAppActionIntent ignores conceptual questions about apps', () => {
  assert.equal(detectAppActionIntent('How does the YouTube recommendation algorithm work?'), null);
  assert.equal(detectAppActionIntent('Explain WhatsApp end to end encryption'), null);
});

test('detectLiveResearchIntent flags Karnataka news today and social trends', () => {
  const res1 = detectLiveResearchIntent('what is the news today in Karnataka');
  assert.equal(res1.needsLiveSearch, true);
  assert.equal(res1.isBreakingNews, true);

  const res2 = detectLiveResearchIntent('what is trending on youtube today');
  assert.equal(res2.needsLiveSearch, true);
  assert.equal(res2.includesSocialContext, true);

  const res3 = detectLiveResearchIntent('solve 2x + 5 = 15');
  assert.equal(res3.needsLiveSearch, false);
});
