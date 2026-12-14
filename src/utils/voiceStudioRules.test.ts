import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteVoiceProfileFromList,
  estimateBase64Bytes,
  OMNARIS_BASE_VOICE_OPTIONS,
  setDefaultVoiceProfileInList,
  updateVoiceProfileInList,
  validateVoiceEnrollmentInput,
  type CustomVoiceProfile,
} from './voiceStudioRules';

const SAMPLE_VALID_B64 = Buffer.alloc(3200, 1).toString('base64');

test('validateVoiceEnrollmentInput strictly blocks missing consent or unauthorized samples', () => {
  const noConsent = validateVoiceEnrollmentInput({
    profileName: 'Mithun Natural',
    mimeType: 'audio/webm',
    base64Audio: SAMPLE_VALID_B64,
    consentConfirmed: false,
    speakerDeclaration: 'Mithun',
  });
  assert.equal(noConsent.valid, false);
  assert.match(noConsent.error || '', /consent/i);

  const badMime = validateVoiceEnrollmentInput({
    profileName: 'Mithun Natural',
    mimeType: 'application/pdf',
    base64Audio: SAMPLE_VALID_B64,
    consentConfirmed: true,
    speakerDeclaration: 'I authorize my own voice',
  });
  assert.equal(badMime.valid, false);
  assert.match(badMime.error || '', /Unsupported audio format/i);

  const tooShort = validateVoiceEnrollmentInput({
    profileName: 'Mithun Natural',
    mimeType: 'audio/wav',
    base64Audio: Buffer.alloc(100).toString('base64'),
    consentConfirmed: true,
    speakerDeclaration: 'I authorize my own voice',
  });
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.error || '', /too short/i);
});

test('validateVoiceEnrollmentInput accepts valid authorised recording cleanly', () => {
  const res = validateVoiceEnrollmentInput({
    profileName: '  Mithun Studio Voice  ',
    mimeType: 'audio/webm;codecs=opus',
    base64Audio: SAMPLE_VALID_B64,
    consentConfirmed: true,
    speakerDeclaration: 'I confirm this is my own voice',
    sampleDurationSec: 5.2,
  });
  assert.equal(res.valid, true);
  assert.equal(res.sanitizedName, 'Mithun Studio Voice');
  assert.equal(res.normalizedMime, 'audio/webm');
  assert.equal(estimateBase64Bytes(SAMPLE_VALID_B64), 3200);
});

test('setDefaultVoiceProfileInList, updateVoiceProfileInList, and deleteVoiceProfileFromList manage custom female voices cleanly', () => {
  assert.equal(OMNARIS_BASE_VOICE_OPTIONS.length, 1);
  assert.equal(OMNARIS_BASE_VOICE_OPTIONS[0].id, 'Kore');
  const base: CustomVoiceProfile[] = [
    {
      id: 'v1',
      ownerUid: 'u1',
      name: 'Voice One',
      provider: 'gemini_voice_design',
      providerLabel: 'OMNARIS Expressive Voice Design',
      baseVoiceName: 'Kore',
      acousticStyleSummary: 'Warm balanced female voice',
      languages: ['English', 'Kannada'],
      status: 'ready',
      isDefault: true,
      consentConfirmed: true,
      consentStatement: 'Authorized',
      consentTimestamp: new Date().toISOString(),
      sampleDurationSec: 6,
      createdAt: new Date().toISOString(),
      honestyNote: 'Acoustic-matched OMNARIS Voice Design profile',
    },
    {
      id: 'v2',
      ownerUid: 'u1',
      name: 'Voice Two',
      provider: 'gemini_voice_design',
      providerLabel: 'OMNARIS Expressive Voice Design',
      baseVoiceName: 'Kore',
      acousticStyleSummary: 'Energetic female voice',
      languages: ['English', 'Telugu'],
      status: 'ready',
      isDefault: false,
      consentConfirmed: true,
      consentStatement: 'Authorized',
      consentTimestamp: new Date().toISOString(),
      sampleDurationSec: 7,
      createdAt: new Date().toISOString(),
      honestyNote: 'Acoustic-matched OMNARIS Voice Design profile',
    },
  ];

  const edited = updateVoiceProfileInList(base, 'v1', {
    name: 'Mithun Custom <script>',
    baseVoiceName: 'Fenrir',
    acousticStyleSummary: 'Warm, expressive Bengaluru & Hyderabad conversational rhythm',
    languages: ['Kannada', 'Telugu', 'English', 'Kanglish'],
  });
  assert.equal(edited[0].name, 'Mithun Custom script');
  assert.equal(edited[0].baseVoiceName, 'Kore');
  assert.equal(edited[0].acousticStyleSummary, 'Warm, expressive Bengaluru & Hyderabad conversational rhythm');
  assert.deepEqual(edited[0].languages, ['Kannada', 'Telugu', 'English', 'Kanglish']);

  const switched = setDefaultVoiceProfileInList(edited, 'v2');
  assert.equal(switched[0].isDefault, false);
  assert.equal(switched[1].isDefault, true);

  const afterDelete = deleteVoiceProfileFromList(switched, 'v2');
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, 'v1');
  assert.equal(afterDelete[0].isDefault, true);
});
