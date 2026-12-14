import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSafeFilename,
  buildWordDocHtml,
  DEFAULT_AI_PREFERENCES,
  deriveThreadTitle,
  detectCallIntent,
  normalizePhoneNumber,
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_CHAT_DISCLAIMER,
  OMNARIS_BRAND_NAME,
  OMNARIS_LOGO_URL,
  parsePersonalAiPrefs,
  resolveParallelPipelines,
  sanitizeAiName,
  sanitizeGeneratedSvg,
  serializePersonalAiPrefs,
  validateAnyAgeOnboarding,
} from './olymgateAiConfig';

test('serializePersonalAiPrefs and parsePersonalAiPrefs round-trip dark/light preferences for Girl (Kore) and Boy (Puck) youth voices', () => {
  const encoded = serializePersonalAiPrefs({
    aiName: 'Omnaris',
    appearance: 'light',
    accentHex: '#4285F4',
    voiceName: 'Fenrir',
  });
  const parsed = parsePersonalAiPrefs(encoded);
  assert.equal(parsed.aiName, 'Omnaris');
  assert.equal(parsed.appearance, 'light');
  assert.equal(parsed.accentHex, '#4285f4');
  assert.equal(parsed.voiceName, 'Puck');

  // Female legacy voice IDs deterministically normalize to canonical Girl voice Kore
  const legacyAoede = parsePersonalAiPrefs(
    serializePersonalAiPrefs({
      aiName: 'Omnaris',
      appearance: 'dark',
      accentHex: '#4285F4',
      voiceName: 'Aoede',
    })
  );
  assert.equal(legacyAoede.voiceName, 'Kore');
});

test('sanitizeAiName normalizes legacy OlymGate AI defaults to Omnaris while preserving custom names', () => {
  assert.equal(sanitizeAiName('OlymGate AI'), OMNARIS_BRAND_NAME);
  assert.equal(sanitizeAiName('OlymGate'), OMNARIS_BRAND_NAME);
  assert.equal(sanitizeAiName(''), OMNARIS_BRAND_NAME);
  assert.equal(sanitizeAiName('Orion'), 'Orion');
});

test('parsePersonalAiPrefs migrates legacy theme strings safely', () => {
  const legacy = parsePersonalAiPrefs('ogv2|sunset-clouds|#ff6b00|Kore|OlymGate AI');
  assert.equal(legacy.aiName, OMNARIS_BRAND_NAME);
  assert.equal(legacy.appearance, 'dark');

  const ancient = parsePersonalAiPrefs('galaxy-vision');
  assert.deepEqual(ancient, DEFAULT_AI_PREFERENCES);
  assert.equal(OMNARIS_LOGO_URL, '/assets/omnaris-bird-gemini.png');
});

test('validateAnyAgeOnboarding allows any age with parent approval for under 18', () => {
  const childWithoutApproval = validateAnyAgeOnboarding({
    fullName: 'Aarav',
    age: 6,
    parentApproved: false,
    skills: ['Drawing'],
    careerGoal: 'Designer',
    aiName: 'OlymGate',
  });
  assert.equal(childWithoutApproval.valid, false);
  assert.equal(childWithoutApproval.requiresParentApproval, true);

  const childWithApproval = validateAnyAgeOnboarding({
    fullName: 'Aarav',
    age: 6,
    parentApproved: true,
    skills: ['Drawing'],
    careerGoal: 'Designer',
    aiName: 'OlymGate',
  });
  assert.equal(childWithApproval.valid, true);
});

test('resolveParallelPipelines handles smart auto-routing, OS Control, Documents, and All-in-One', () => {
  const all = resolveParallelPipelines('Solar city concept', 'all');
  assert.deepEqual(all, {
    text: true,
    document: true,
    os: false,
    image: true,
    video: true,
    web: true,
  });

  const osAuto = resolveParallelPipelines(
    'Prepare my project report document and get ready for my Google Meet',
    'smart'
  );
  assert.equal(osAuto.text, true);
  assert.equal(osAuto.document, true);
  assert.equal(osAuto.os, true);

  const visualAuto = resolveParallelPipelines('Create a cinematic portrait image and video clip', 'smart');
  assert.equal(visualAuto.image, true);
  assert.equal(visualAuto.video, true);
});

test('detectCallIntent extracts phone numbers, relation labels, and resolves saved contacts', () => {
  assert.equal(normalizePhoneNumber('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhoneNumber('123'), '');

  const explicit = detectCallIntent('Call my father +91 98765 43210 right now');
  assert.ok(explicit);
  assert.equal(explicit.contactLabel, 'Father');
  assert.equal(explicit.phoneNumber, '+919876543210');
  assert.equal(explicit.telUri, 'tel:+919876543210');
  assert.equal(explicit.autoSaved, true);

  const fromSaved = detectCallIntent('Please call dad', [
    { id: 'c1', label: 'Father', phone: '+919876543210' },
  ]);
  assert.ok(fromSaved);
  assert.equal(fromSaved.contactLabel, 'Father');
  assert.equal(fromSaved.phoneNumber, '+919876543210');
  assert.equal(fromSaved.autoSaved, false);

  assert.equal(detectCallIntent('What is the capital of France?'), null);
});

test('sanitizeGeneratedSvg strips scripts and inline handlers while preserving valid SVG', () => {
  const dirty =
    '<svg width="400" height="300" onload="alert(1)"><script>evil()</script><rect width="100" height="100" fill="#ff6b00"/></svg>';
  const clean = sanitizeGeneratedSvg(dirty);
  assert.ok(clean);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onload='), false);
  assert.equal(clean.includes('viewBox='), true);
});

test('buildWordDocHtml and buildSafeFilename produce safe downloadable Word HTML', () => {
  const html = buildWordDocHtml({
    title: 'Q3 Launch <Brief>',
    category: 'Executive Report',
    summary: 'Summary',
    markdownBody: '# Overview\n- Action item 1\nBody paragraph.',
    filenameBase: 'q3-launch',
  });
  assert.equal(html.includes('&lt;Brief&gt;'), true);
  assert.equal(html.includes('<h1>Overview</h1>'), true);
  assert.equal(buildSafeFilename('My Project Plan 2026!'), 'my-project-plan-2026');
  assert.equal(deriveThreadTitle('   Solve calculus integral step by step   '), 'Solve calculus integral step by step');
});

test('brand constants match exact required wording', () => {
  assert.equal(OLYMGATE_BRAND_NAME, 'OlymGate');
  assert.equal(OLYMGATE_ATTRIBUTION, 'Powered by Morpheous Rockefeller');
  assert.equal(OLYMGATE_CHAT_DISCLAIMER, 'OlymGate can make mistakes, but not distractions.');
});
