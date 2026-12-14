import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicShareProfile,
  filterVisibleMessagesForUser,
  isSeedOrGuestUid,
  isSyntheticTestUser,
  sanitizeDirectoryUsers,
} from './privacyIsolationRules.ts';

test('isSeedOrGuestUid detects fabricated seed and guest accounts', () => {
  assert.equal(isSeedOrGuestUid('seed-maya-lin'), true);
  assert.equal(isSeedOrGuestUid('olymgate-explorer-guest'), true);
  assert.equal(isSeedOrGuestUid('guest-ephemeral'), true);
  assert.equal(isSeedOrGuestUid('otp_b983b66b7cdb0d1dc3e5'), false);
  assert.equal(isSeedOrGuestUid('vew62Ky9fPRHxX4MKnaRiTyfSD73'), false);
});

test('sanitizeDirectoryUsers strips private PII for other users and removes fabricated seed profiles', () => {
  const users = [
    {
      uid: 'user-a',
      email: 'alice@student.edu',
      phoneNumber: '+15551112222',
      guardianEmail: 'parent.a@example.com',
      fullName: 'Alice Student',
      username: 'alice_s',
      role: 'student',
      bio: 'Robotics',
      country: 'India',
      learningLevel: 'intermediate',
      interests: ['AI'],
      skillsToTeach: ['Python'],
      skillsToLearn: ['Rust'],
      isVerified: true,
      allowDirectMessages: true,
      reputationPoints: 300,
    },
    {
      uid: 'user-b',
      email: 'bob@student.edu',
      phoneNumber: '+15553334444',
      guardianEmail: 'parent.b@example.com',
      fullName: 'Bob Student',
      username: 'bob_s',
      role: 'student',
      bio: 'Physics',
      country: 'UK',
      learningLevel: 'advanced',
      interests: ['Physics'],
      skillsToTeach: ['Math'],
      skillsToLearn: ['Go'],
      isVerified: false,
      allowDirectMessages: true,
      reputationPoints: 250,
    },
    {
      uid: 'seed-maya-lin',
      email: 'maya@olymgate.org',
      phoneNumber: null,
      guardianEmail: null,
      fullName: 'Maya Lin',
      username: 'maya_designs',
      role: 'mentor',
      bio: 'Seed',
      country: 'UK',
      learningLevel: 'advanced',
      interests: [],
      skillsToTeach: [],
      skillsToLearn: [],
      isVerified: true,
      allowDirectMessages: true,
      reputationPoints: 600,
    },
  ];

  const sanitized = sanitizeDirectoryUsers(users, 'user-a');
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized.some((u) => u.uid === 'seed-maya-lin'), false);
  assert.equal(sanitized[0].email, 'alice@student.edu');
  assert.equal(sanitized[0].phoneNumber, '+15551112222');
  assert.equal(sanitized[1].email, '');
  assert.equal(sanitized[1].phoneNumber, null);
  assert.equal(sanitized[1].guardianEmail, null);
  assert.equal(sanitized[1].fullName, 'Bob Student');
});

test('filterVisibleMessagesForUser strictly isolates olymgate_chat_thread, olymgate_mission, and direct messages', () => {
  const messages = [
    { id: 1, channelType: 'olymgate_chat_thread', channelId: 't1', senderUid: 'u1', senderName: 'user', content: 'u1 secret chat' },
    { id: 2, channelType: 'olymgate_chat_thread', channelId: 't2', senderUid: 'u2', senderName: 'user', content: 'u2 secret chat' },
    { id: 3, channelType: 'olymgate_mission', channelId: 'm1', senderUid: 'u2', senderName: 'Bob', content: 'u2 private mission' },
    { id: 4, channelType: 'direct', channelId: 'u2', senderUid: 'u1', senderName: 'Alice', content: 'hi bob' },
    { id: 5, channelType: 'direct', channelId: 'u3', senderUid: 'u2', senderName: 'Bob', content: 'bob to charlie' },
    { id: 6, channelType: 'community', channelId: '1', senderUid: 'u3', senderName: 'Charlie', content: 'public room post' },
  ];

  const visibleToU1 = filterVisibleMessagesForUser(messages, 'u1');
  assert.deepEqual(
    visibleToU1.map((m) => m.id),
    [1, 4, 6]
  );

  const visibleToU2 = filterVisibleMessagesForUser(messages, 'u2');
  assert.deepEqual(
    visibleToU2.map((m) => m.id),
    [2, 3, 4, 5, 6]
  );

  const visibleToGuest = filterVisibleMessagesForUser(messages, 'guest-ephemeral');
  assert.deepEqual(
    visibleToGuest.map((m) => m.id),
    [6]
  );
});

test('buildPublicShareProfile omits all private PII fields', () => {
  const publicProfile = buildPublicShareProfile({
    uid: 'user-a',
    email: 'private@student.edu',
    phoneNumber: '+15559990000',
    guardianEmail: 'guardian@example.com',
    fullName: 'Alice Student',
    username: 'alice_s',
    role: 'student',
    bio: 'Robotics builder',
    country: 'India',
    learningLevel: 'intermediate',
    interests: ['AI'],
    skillsToTeach: ['Python'],
    skillsToLearn: ['Rust'],
    isVerified: true,
    allowDirectMessages: true,
    reputationPoints: 300,
  });

  assert.equal('email' in publicProfile, false);
  assert.equal('phoneNumber' in publicProfile, false);
  assert.equal('guardianEmail' in publicProfile, false);
  assert.equal('uid' in publicProfile, false);
  assert.equal(publicProfile.username, 'alice_s');
  assert.equal(publicProfile.fullName, 'Alice Student');
});

test('isSyntheticTestUser strips leftover test/audit accounts while preserving real members', () => {
  assert.equal(isSyntheticTestUser({ uid: 'otp_test1', email: 'launch.1796912651715@example.com', fullName: 'Launch Test', username: 'launch' }), true);
  assert.equal(isSyntheticTestUser({ uid: 'otp_test2', email: 'mithun.r4.1796913249221@olymgate.edu', fullName: 'Mithun R4', username: 'mithun_r4' }), true);
  assert.equal(isSyntheticTestUser({ uid: 'otp_test3', email: 'audit_user_a@olymgate.test', fullName: 'Audit A', username: 'audit_a' }), true);
  assert.equal(isSyntheticTestUser({ uid: 'otp_test4', email: 'member.442469@phone.olymgate.org', fullName: 'Member 2469', username: 'member_2469' }), true);
  assert.equal(isSyntheticTestUser({ uid: 'vew62Ky9fPRHxX4MKnaRiTyfSD73', email: 'mithunsamyat@gmail.com', fullName: 'mithun Samyat', username: 'mithunsamyat' }), false);
});
