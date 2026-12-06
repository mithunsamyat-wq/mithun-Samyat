import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiCacheKey,
  canSendDirectMessage,
  computeSkillMatches,
  deriveAgeTierFromAge,
  isEligibleForOpportunity,
  isSafeExternalUrl,
  normalizeOtpIdentifier,
  rankUniversalSearch,
  requiresGuardianConsent,
  validateActionConsent,
  validateWhoAreYouPayload,
} from './ecosystemRules';

test('computeSkillMatches finds mutual Teach <-> Learn exchanges first', () => {
  const me = {
    uid: 'u1',
    fullName: 'Aarav',
    skillsToTeach: ['Python', 'Data Analysis'],
    skillsToLearn: ['Graphic Design', 'UI Prototyping'],
  };

  const matches = computeSkillMatches(me, [
    {
      uid: 'u2',
      fullName: 'Maya',
      skillsToTeach: ['Graphic Design'],
      skillsToLearn: ['Python'],
    },
    {
      uid: 'u3',
      fullName: 'Liam',
      skillsToTeach: ['Graphic Design'],
      skillsToLearn: ['Rust'],
    },
    {
      uid: 'u4',
      fullName: 'NoMatch',
      skillsToTeach: ['Accounting'],
      skillsToLearn: ['French'],
    },
  ]);

  assert.equal(matches.length, 2);
  assert.equal(matches[0].uid, 'u2');
  assert.equal(matches[0].isMutual, true);
  assert.equal(matches[0].matchScore, 100);
  assert.equal(matches[1].uid, 'u3');
  assert.equal(matches[1].isMutual, false);
});

test('youth safety blocks unrestricted adult-to-minor direct messaging', () => {
  const adultToMinor = canSendDirectMessage('adult_18_plus', 'minor_13_to_17', true);
  assert.equal(adultToMinor.allowed, false);
  assert.match(adultToMinor.reason ?? '', /Youth Safety Policy/);

  const minorToMinor = canSendDirectMessage('minor_13_to_17', 'minor_13_to_17', true);
  assert.equal(minorToMinor.allowed, true);

  const disabledDm = canSendDirectMessage('adult_18_plus', 'adult_18_plus', false);
  assert.equal(disabledDm.allowed, false);
});

test('age-tier eligibility and guardian consent rules enforce safeguards', () => {
  assert.equal(requiresGuardianConsent('minor_under_13'), true);
  assert.equal(requiresGuardianConsent('minor_13_to_17'), true);
  assert.equal(requiresGuardianConsent('adult_18_plus'), false);

  assert.equal(isEligibleForOpportunity('minor_13_to_17', 'adult_18_plus'), false);
  assert.equal(isEligibleForOpportunity('adult_18_plus', 'minor_13_to_17'), true);
});

test('Action Agent consent validation rejects unapproved or unverified minor sharing', () => {
  const missingConsent = validateActionConsent({
    consentGranted: false,
    sharedFields: ['Full Name'],
    ageTier: 'adult_18_plus',
    guardianConsentVerified: true,
  });
  assert.equal(missingConsent.valid, false);

  const minorUnverified = validateActionConsent({
    consentGranted: true,
    sharedFields: ['Full Name'],
    ageTier: 'minor_13_to_17',
    guardianConsentVerified: false,
  });
  assert.equal(minorUnverified.valid, false);

  const validAdult = validateActionConsent({
    consentGranted: true,
    sharedFields: ['Full Name', 'Academic Interests'],
    ageTier: 'adult_18_plus',
    guardianConsentVerified: true,
  });
  assert.equal(validAdult.valid, true);
});

test('URL sanitizer blocks javascript and data protocols', () => {
  assert.equal(isSafeExternalUrl('https://scholarships.example.org/apply'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('universal search ranks title and tag matches accurately', () => {
  const results = rankUniversalSearch(
    [
      {
        id: '1',
        type: 'opportunity',
        title: 'Global STEM Scholarship 2026',
        subtitle: 'Merit grant for students',
        tags: ['scholarship', 'stem'],
      },
      {
        id: '2',
        type: 'project',
        title: 'Solar Microgrid Lab',
        subtitle: 'Clean energy engineering team',
        tags: ['hardware', 'climate'],
      },
    ],
    'scholarship'
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].id, '1');
});

test('AI cache key normalizes whitespace and casing', () => {
  const k1 = buildAiCacheKey('gemini-4-hydrogen', 'clarity', 'beginner', '  Explain   Quantum  ');
  const k2 = buildAiCacheKey('gemini-4-hydrogen', 'clarity', 'beginner', 'explain quantum');
  assert.equal(k1, k2);
});

test('normalizeOtpIdentifier validates and normalizes phone numbers and Gmail/email addresses', () => {
  const phoneOk = normalizeOtpIdentifier('+91 (98765) 43210', 'phone');
  assert.equal(phoneOk.valid, true);
  assert.equal(phoneOk.normalized, '+919876543210');

  const phoneBad = normalizeOtpIdentifier('1234', 'phone');
  assert.equal(phoneBad.valid, false);

  const emailOk = normalizeOtpIdentifier('  Priya.Nair@Gmail.com ', 'email');
  assert.equal(emailOk.valid, true);
  assert.equal(emailOk.normalized, 'priya.nair@gmail.com');

  const emailBad = normalizeOtpIdentifier('not-an-email', 'email');
  assert.equal(emailBad.valid, false);
});

test('deriveAgeTierFromAge maps numeric age into youth safety tiers', () => {
  assert.equal(deriveAgeTierFromAge(11), 'minor_under_13');
  assert.equal(deriveAgeTierFromAge(16), 'minor_13_to_17');
  assert.equal(deriveAgeTierFromAge(18), 'adult_18_plus');
});

test('validateWhoAreYouPayload enforces name, age, guardian email for minors, skills, and bio', () => {
  const minorWithoutGuardian = validateWhoAreYouPayload({
    fullName: 'Rohan Das',
    age: 15,
    qualifications: 'High School Sophomore',
    skillsToTeach: ['Arduino'],
    skillsToLearn: ['Python'],
    aboutDetails: 'Excited to build robotics projects and join olympiads.',
  });
  assert.equal(minorWithoutGuardian.valid, false);
  assert.match(minorWithoutGuardian.error ?? '', /guardian email/i);

  const validAdult = validateWhoAreYouPayload({
    fullName: 'Priya Nair',
    age: 21,
    qualifications: 'B.Tech Computer Science',
    skillsToTeach: ['Python', 'TypeScript'],
    skillsToLearn: ['Graphic Design'],
    aboutDetails: 'Building open-source AI tools and looking for research mentors.',
  });
  assert.equal(validAdult.valid, true);
  assert.equal(validAdult.ageTier, 'adult_18_plus');
});

