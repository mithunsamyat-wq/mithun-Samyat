import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEXUS_SUPPORTED_LANGUAGES,
  buildDirectChannelId,
  getLanguageLabel,
  isCommunicationBlocked,
  mergeNexusMessages,
  validateNexusMediaDataUrl,
} from './nexusRules';

test('NEXUS_SUPPORTED_LANGUAGES provides 20+ real world languages', () => {
  assert.ok(NEXUS_SUPPORTED_LANGUAGES.length >= 20);
  assert.match(getLanguageLabel('hi'), /Hindi/i);
  assert.match(getLanguageLabel('ja'), /Japanese/i);
});

test('buildDirectChannelId is symmetric and deterministic', () => {
  assert.equal(buildDirectChannelId('uid_b', 'uid_a'), 'dm:uid_a:uid_b');
  assert.equal(buildDirectChannelId('uid_a', 'uid_b'), 'dm:uid_a:uid_b');
  assert.equal(buildDirectChannelId('', 'uid_b'), '');
});

test('validateNexusMediaDataUrl allows safe image/pdf/voice and rejects SVG/HTML/oversized payloads', () => {
  assert.equal(validateNexusMediaDataUrl('text', null).valid, true);
  assert.equal(
    validateNexusMediaDataUrl('image', 'data:image/png;base64,iVBORw0KGgo=').valid,
    true
  );
  assert.equal(
    validateNexusMediaDataUrl('image', 'data:image/svg+xml;base64,PHN2Zz4=').valid,
    false
  );
  assert.equal(
    validateNexusMediaDataUrl('document', 'data:application/pdf;base64,JVBERi0=').valid,
    true
  );
  assert.equal(
    validateNexusMediaDataUrl('document', 'data:text/html;base64,PHNjcmlwdD4=').valid,
    false
  );
  assert.equal(
    validateNexusMediaDataUrl('voice', 'data:audio/webm;codecs=opus;base64,GkXfo59ChoEB').valid,
    true
  );
});

test('isCommunicationBlocked checks bidirectional blocks', () => {
  const blocks = [{ blockerUid: 'u1', blockedUid: 'u2' }];
  assert.equal(isCommunicationBlocked('u1', 'u2', blocks), true);
  assert.equal(isCommunicationBlocked('u2', 'u1', blocks), true);
  assert.equal(isCommunicationBlocked('u1', 'u3', blocks), false);
});

test('mergeNexusMessages deduplicates by id and sorts chronologically', () => {
  const merged = mergeNexusMessages(
    [
      { id: 2, createdAt: '2026-01-01T00:02:00Z' },
      { id: 1, createdAt: '2026-01-01T00:01:00Z' },
    ],
    [
      { id: 2, createdAt: '2026-01-01T00:02:00Z' },
      { id: 3, createdAt: '2026-01-01T00:03:00Z' },
    ]
  );
  assert.deepEqual(
    merged.map((m) => m.id),
    [1, 2, 3]
  );
});
