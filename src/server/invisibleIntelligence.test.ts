import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeUserIntent,
  buildMissionBlueprint,
  buildStudentContext,
  computeMissionProgressPct,
  coordinateEcosystemResponse,
  matchComplementaryPeers,
} from './invisibleIntelligence';
import type { UserProfile } from '../types/olymgate';

const baseUser: UserProfile = {
  uid: 'u-me',
  email: 'me@private.test',
  phoneNumber: '+15551112222',
  fullName: 'Aarav Sharma',
  username: 'aarav',
  role: 'student',
  age: 19,
  ageTier: 'adult_18_plus',
  guardianEmail: null,
  guardianConsentVerified: true,
  qualifications: 'Undergrad',
  aboutDetails: '',
  onboardingCompleted: true,
  bio: 'Building clean energy robotics',
  country: 'India',
  learningLevel: 'intermediate',
  interests: ['Robotics', 'Clean Energy'],
  skillsToTeach: ['Python', 'CAD'],
  skillsToLearn: ['Embedded C++', 'PCB Design'],
  avatarUrl: null,
  customLogoUrl: null,
  bannerUrl: null,
  dashboardBgUrl: null,
  themePreset: 'obsidian',
  isVerified: true,
  allowDirectMessages: true,
  reputationPoints: 200,
  createdAt: '2026-01-01T00:00:00Z',
};

const peerComplementary: UserProfile = {
  ...baseUser,
  uid: 'u-comp',
  email: 'secret-comp@private.test',
  phoneNumber: '+15559990000',
  fullName: 'Maya Lin',
  username: 'mayalin',
  interests: ['Robotics', 'Hardware'],
  skillsToTeach: ['Embedded C++', 'PCB Design'],
  skillsToLearn: ['Python'],
};

const peerIdentical: UserProfile = {
  ...baseUser,
  uid: 'u-same',
  email: 'secret-same@private.test',
  fullName: 'Sam Twin',
  username: 'samtwin',
  interests: ['Robotics', 'Clean Energy'],
  skillsToTeach: ['Python', 'CAD'],
  skillsToLearn: ['Embedded C++'],
};

test('analyzeUserIntent detects connect, discover, create, and approval gates accurately', () => {
  const a1 = analyzeUserIntent('Find friends interested in robotics');
  assert.equal(a1.primaryIntent, 'connect');
  assert.ok(a1.keywords.includes('robotics'));

  const a2 = analyzeUserIntent('Find scholarships I qualify for and submit application');
  assert.equal(a2.primaryIntent, 'discover');
  assert.ok(a2.requiresApprovalFor.some((r) => r.includes('application')));

  const a3 = analyzeUserIntent('Help me build a robotics startup');
  assert.equal(a3.primaryIntent, 'create');
  assert.equal(a3.shouldSuggestMission, true);
});

test('matchComplementaryPeers prioritizes complementary skills over identical profiles and strips private data', () => {
  const ctx = buildStudentContext(baseUser);
  const matches = matchComplementaryPeers(ctx, [peerIdentical, peerComplementary], ['robotics']);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].uid, 'u-comp');
  assert.match(matches[0].matchReason, /Complementary/i);
  assert.equal('email' in matches[0], false);
  assert.equal('phoneNumber' in matches[0], false);
});

test('coordinateEcosystemResponse and buildMissionBlueprint assemble a complete mission with milestones', () => {
  const bundle = coordinateEcosystemResponse({
    prompt: 'Help me build a robotics startup',
    profile: baseUser,
    users: [baseUser, peerComplementary],
    resources: [
      {
        id: 1,
        title: 'Embedded Robotics Control Guide',
        subject: 'Robotics',
        authorName: 'Dr. Rao',
        contributorUid: 'u-doc',
        licenseNote: 'CC BY 4.0',
        summary: 'PID control loops for student rovers.',
        contentExcerpt: 'Proportional integral derivative tuning steps.',
        rating: 5,
        bookmarkCount: 12,
      },
    ],
    opportunities: [
      {
        id: 10,
        title: 'Global Robotics Prototype Grant',
        organization: 'STEM Alliance',
        category: 'hackathon',
        description: 'Build autonomous robotics prototypes.',
        eligibility: 'High school & university students',
        officialUrl: 'https://example.org/grant',
        deadline: '2027-02-01',
        rewardOrGrant: '$5,000',
        minAgeTier: 'minor_13_to_17',
        verified: true,
        bookmarkedBy: [],
      },
    ],
    mentors: [],
    projects: [],
  });

  assert.equal(bundle.matchedPeers.length, 1);
  assert.equal(bundle.resources[0].provenance, 'Verified Resource');
  assert.equal(bundle.opportunities[0].title, 'Global Robotics Prototype Grant');

  const mission = buildMissionBlueprint({
    id: 'mission-1',
    goal: 'Build a robotics startup prototype',
    profile: baseUser,
    bundle,
  });
  assert.ok(mission.milestones.length >= 4);
  assert.equal(computeMissionProgressPct(mission.milestones), 0);
  mission.milestones[0].done = true;
  assert.ok(computeMissionProgressPct(mission.milestones) > 0);
});
