import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecommendationExplanation,
  extractHashtags,
  runAdaptiveInterestEngine,
  runKnowledgeConnectionEngine,
  runLaunchpadRankingEngine,
  runLearningPredictionEngine,
  runMindMatchEngine,
  runOpportunityMatchingEngine,
  runPersonalGrowthEngine,
  runProductDiscoveryEngine,
  runProductReadinessEngine,
  runSkillGraphEngine,
  runSmartWorkAllocationEngine,
  type EngineSocialPost,
} from './intelligenceEngines';

const samplePosts: EngineSocialPost[] = [
  {
    id: 1,
    authorUid: 'u-alice',
    authorName: 'Alice',
    authorRole: 'student',
    postType: 'project_demo',
    title: 'Solar Drone Prototype Telemetry',
    body: 'Built a lightweight #robotics and #physics flight controller.',
    mediaUrl: null,
    mediaType: null,
    hashtags: ['robotics', 'physics'],
    category: 'engineering',
    visibility: 'public',
    likeCount: 12,
    commentCount: 4,
    saveCount: 3,
    shareCount: 1,
    createdAt: '2026-12-06T12:00:00.000Z',
  },
  {
    id: 2,
    authorUid: 'u-bob',
    authorName: 'Bob',
    authorRole: 'creator',
    postType: 'education',
    title: 'Calculus Integration Notes',
    body: 'Step-by-step substitution tricks for #jee and #mathematics.',
    mediaUrl: null,
    mediaType: null,
    hashtags: ['jee', 'mathematics'],
    category: 'education',
    visibility: 'public',
    likeCount: 2,
    commentCount: 1,
    saveCount: 0,
    shareCount: 0,
    createdAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 3,
    authorUid: 'u-blocked',
    authorName: 'Spammer',
    authorRole: 'student',
    postType: 'article',
    title: 'Blocked post',
    body: 'Should never appear.',
    mediaUrl: null,
    mediaType: null,
    hashtags: [],
    category: 'general',
    visibility: 'public',
    likeCount: 100,
    commentCount: 50,
    saveCount: 20,
    shareCount: 10,
    createdAt: '2026-12-07T01:00:00.000Z',
  },
];

test('Engine 1 (OAIE): ranks by explicit interests, follows, and strictly excludes blocked/hidden', () => {
  const now = Date.parse('2026-12-07T02:00:00.000Z');
  const ranked = runAdaptiveInterestEngine(
    samplePosts,
    {
      userUid: 'u-me',
      selectedInterests: ['robotics', 'physics'],
      learningGoals: ['engineering'],
      followingUids: ['u-alice'],
      savedPostIds: [],
      hiddenPostIds: [],
      hiddenCategories: [],
      blockedUids: ['u-blocked'],
      personalizationEnabled: true,
    },
    now
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, 1);
  assert.match(ranked[0].whyRecommended, /Alice/i);
  assert.ok(ranked.every((p) => p.authorUid !== 'u-blocked'));
});

test('Engine 1 (OAIE): respects personalizationEnabled=false by returning chronological order', () => {
  const now = Date.parse('2026-12-07T02:00:00.000Z');
  const ranked = runAdaptiveInterestEngine(
    samplePosts,
    {
      userUid: 'u-me',
      selectedInterests: ['robotics'],
      learningGoals: [],
      followingUids: ['u-alice'],
      savedPostIds: [],
      hiddenPostIds: [3],
      hiddenCategories: [],
      blockedUids: [],
      personalizationEnabled: false,
    },
    now
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, 2);
  assert.match(ranked[0].whyRecommended, /personalization paused/i);
});

test('Engine 2 (OLPE): surfaces JEE/NEET tracks transparently when aligned with user goals', () => {
  const recs = runLearningPredictionEngine({
    interests: ['physics', 'chemistry'],
    learningGoals: ['JEE'],
    learningLevel: 'intermediate',
  });
  assert.ok(recs.length >= 4);
  assert.equal(recs[0].provider, 'Physics Wallah');
  assert.match(recs[0].whyRecommended, /Recommended because/i);
});

test('Engine 3 (Skill Graph): matches complementary teach/learn skills', () => {
  const matches = runSkillGraphEngine(
    {
      uid: 'u-me',
      fullName: 'Me',
      username: 'me',
      country: 'India',
      learningLevel: 'intermediate',
      interests: ['AI', 'Robotics'],
      skillsToTeach: ['UI Design'],
      skillsToLearn: ['Python'],
    },
    [
      {
        uid: 'u-2',
        fullName: 'Peer Two',
        username: 'peer2',
        country: 'India',
        learningLevel: 'advanced',
        interests: ['AI'],
        skillsToTeach: ['Python'],
        skillsToLearn: ['UI Design'],
      },
    ]
  );
  assert.equal(matches.length, 1);
  assert.ok(matches[0].score >= 55);
  assert.ok(matches[0].complementarySkills.includes('Python'));
});

test('Engine 4 & 5: Opportunity Matching & Product Discovery enforce relevance and academic integrity', () => {
  const opps = runOpportunityMatchingEngine(
    [
      {
        id: 1,
        title: 'AI Robotics Challenge',
        organization: 'STEM Guild',
        category: 'competition',
        description: 'Build autonomous robotics systems.',
        eligibility: 'Students',
        deadline: '2026-12-30',
        rewardOrGrant: '$5,000',
      },
    ],
    ['robotics'],
    ['ai']
  );
  assert.ok(opps[0].matchScore > 50);

  const products = runProductDiscoveryEngine(
    [
      {
        id: 1,
        title: 'Physics Notes',
        listingType: 'senior_notes',
        sellerName: 'A',
        priceDisplay: '$5',
        location: 'Campus',
        description: 'Original physics revision notes',
        academicIntegrityConfirmed: true,
      },
      {
        id: 2,
        title: 'Unverified Exam Paper',
        listingType: 'senior_notes',
        sellerName: 'B',
        priceDisplay: '$50',
        location: 'Campus',
        description: 'Violates integrity',
        academicIntegrityConfirmed: false,
      },
    ],
    ['physics']
  );
  assert.equal(products.length, 1);
  assert.equal(products[0].id, 1);
});

test('Engine 6 (Smart Work Allocation): includes transparent fee calculation', () => {
  const matches = runSmartWorkAllocationEngine(
    {
      id: 9,
      title: 'Python debugging tutoring session',
      category: 'tutoring',
      description: 'Help explain Python recursion and unit tests.',
      budgetDisplay: '$15',
      locationLabel: 'Remote',
      status: 'open',
      platformFeePct: 5,
    },
    [
      {
        uid: 'u-prov',
        fullName: 'Dev Mentor',
        username: 'devmentor',
        country: 'US',
        learningLevel: 'advanced',
        interests: ['Computer Science'],
        skillsToTeach: ['Python'],
        skillsToLearn: [],
      },
    ]
  );
  assert.equal(matches.length, 1);
  assert.match(matches[0].transparentFeeSummary, /5%.*95%/);
});

test('Engine 7, 8, 9, 10: Knowledge links, Personal Growth, 10-Stage Product Readiness & hashtags', () => {
  const links = runKnowledgeConnectionEngine(
    [
      { id: 'post-1', kind: 'post', title: 'Solar Circuit Notes', tags: ['physics', 'circuits'] },
      { id: 'proj-2', kind: 'project', title: 'Solar Microgrid', tags: ['physics', 'solar'] },
    ],
    'post-1'
  );
  assert.equal(links.length, 1);
  assert.ok(links[0].sharedConcepts.includes('physics'));

  const growth = runPersonalGrowthEngine({
    skillsToTeach: ['Python', 'Calculus'],
    skillsToLearn: ['Three.js'],
    completedLabRuns: 3,
    projectsCount: 1,
    postsPublished: 2,
    reputationPoints: 250,
  });
  assert.ok(growth.momentumScore >= 80);
  assert.equal(growth.growthStage, 'Innovator');

  const readiness = runProductReadinessEngine({
    productName: 'StudyLens',
    problemClear: true,
    targetUsersInterviewed: 6,
    prototypeBuilt: true,
    technicalTestsPassing: true,
    pricingTransparent: true,
    legalAgeChecked: true,
    privacySecurityReviewed: true,
    supportDisputePlan: false,
    analyticsFeedbackReady: false,
    launchAnnouncementDrafted: false,
  });
  assert.equal(readiness.completedStages, 7);
  assert.equal(readiness.readinessScore, 70);
  assert.equal(readiness.stageLabel, 'Pilot Ready');
  assert.match(readiness.honestDisclaimer, /does not guarantee commercial demand/i);

  assert.deepEqual(extractHashtags('Studying #Physics and #JEE_2026 today!', ['#physics', 'AI']), [
    'physics',
    'ai',
    'jee_2026',
  ]);
  assert.match(buildRecommendationExplanation([]), /chronological/i);
});

test('Engine 11 (Mind-Match): ranks peers by shared mindset and complementary skills with icebreaker', () => {
  const matches = runMindMatchEngine(
    {
      uid: 'u-founder',
      fullName: 'Aarav',
      username: 'aarav',
      role: 'founder',
      country: 'India',
      learningLevel: 'advanced',
      bio: 'Building clean energy hardware',
      interests: ['Robotics', 'Climate Tech', 'AI'],
      skillsToTeach: ['Electronics'],
      skillsToLearn: ['Fundraising', 'Machine Learning'],
    },
    [
      {
        uid: 'u-investor',
        fullName: 'Maya Chen',
        username: 'mayachen',
        role: 'investor',
        country: 'Singapore',
        learningLevel: 'advanced',
        bio: 'Deep-tech seed investor',
        interests: ['Climate Tech', 'AI'],
        skillsToTeach: ['Fundraising'],
        skillsToLearn: ['Electronics'],
      },
      {
        uid: 'u-other',
        fullName: 'Liam',
        username: 'liam',
        role: 'student',
        country: 'UK',
        learningLevel: 'beginner',
        bio: 'History enthusiast',
        interests: ['History'],
        skillsToTeach: ['Writing'],
        skillsToLearn: ['Drawing'],
      },
    ]
  );

  assert.equal(matches.length, 2);
  assert.equal(matches[0].uid, 'u-investor');
  assert.ok(matches[0].compatibilityScore > matches[1].compatibilityScore);
  assert.match(matches[0].whyMatched, /Climate Tech/i);
  assert.match(matches[0].icebreakerPrompt, /Maya/);
});

test('Engine 12 (Launchpad Ranking): prioritizes interest alignment and live demo/video proof', () => {
  const now = Date.parse('2026-12-07T02:00:00.000Z');
  const ranked = runLaunchpadRankingEngine(
    [
      {
        id: 10,
        title: 'EdgeVision Crop AI',
        tagline: 'Offline leaf disease detector for small farms',
        category: 'ai_model',
        stage: 'deployed_beta',
        description: 'Lightweight vision model running on low-cost phones.',
        demoUrl: 'https://demo.example.com/crop',
        videoUrl: 'https://video.example.com/crop',
        tags: ['ai', 'agriculture'],
        supportNeeded: ['Mentor Feedback', 'Early Buyers'],
        upvoteCount: 6,
        interestCount: 2,
        createdAt: '2026-12-07T00:00:00.000Z',
      },
      {
        id: 11,
        title: 'Notebook Doodle Concept',
        tagline: 'Early sketch idea',
        category: 'physical_product',
        stage: 'idea',
        description: 'Simple concept note without demo yet.',
        demoUrl: null,
        videoUrl: null,
        tags: ['art'],
        supportNeeded: [],
        upvoteCount: 0,
        interestCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    ['ai', 'agriculture'],
    '',
    now
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, 10);
  assert.ok(ranked[0].launchScore > ranked[1].launchScore);
  assert.match(ranked[0].whyRecommended, /live demo/i);
});

