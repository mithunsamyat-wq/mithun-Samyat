/**
 * OlymGate 10 Independent, Transparent Intelligence Engines
 * Pure, deterministic, testable algorithms operating exclusively on real user & platform records.
 * Never fabricates users, mentors, investors, or unverifiable claims.
 */

export interface EngineSocialPost {
  id: number;
  authorUid: string;
  authorName: string;
  authorRole: string;
  postType: string;
  title: string;
  body: string;
  mediaUrl: string | null;
  mediaType: string | null;
  hashtags: string[];
  category: string;
  visibility: string;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  shareCount: number;
  createdAt: string;
}

export interface PersonalizationSignals {
  userUid: string | null;
  selectedInterests: string[];
  learningGoals: string[];
  followingUids: string[];
  savedPostIds: number[];
  hiddenPostIds: number[];
  hiddenCategories: string[];
  blockedUids: string[];
  personalizationEnabled: boolean;
  searchTopics?: string[];
}

export interface RankedSocialPost extends EngineSocialPost {
  oaieScore: number;
  whyRecommended: string;
  matchedTopics: string[];
}

export interface LearningProviderRecommendation {
  id: string;
  title: string;
  provider: string;
  trackCategory: string;
  officialUrl: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  tags: string[];
  description: string;
  whyRecommended: string;
  matchScore: number;
}

export interface SkillGraphPeerInput {
  uid: string;
  fullName: string;
  username: string;
  country: string;
  learningLevel: string;
  interests: string[];
  skillsToTeach: string[];
  skillsToLearn: string[];
}

export interface SkillGraphMatch {
  uid: string;
  fullName: string;
  username: string;
  country: string;
  complementarySkills: string[];
  sharedInterests: string[];
  score: number;
  whyRecommended: string;
}

export interface OpportunityInput {
  id: number;
  title: string;
  organization: string;
  category: string;
  description: string;
  eligibility: string;
  deadline: string;
  rewardOrGrant: string;
}

export interface RankedOpportunity extends OpportunityInput {
  matchScore: number;
  whyRecommended: string;
}

export interface ProductListingInput {
  id: number;
  title: string;
  listingType: string;
  sellerName: string;
  priceDisplay: string;
  location: string;
  description: string;
  academicIntegrityConfirmed: boolean;
}

export interface RankedProductListing extends ProductListingInput {
  discoveryScore: number;
  whyRecommended: string;
}

export interface WorkRequestInput {
  id: number;
  title: string;
  category: string;
  description: string;
  budgetDisplay: string;
  locationLabel: string;
  status: string;
  platformFeePct: number;
}

export interface WorkAllocationMatch {
  requestId: number;
  providerUid: string;
  providerName: string;
  score: number;
  matchedSkills: string[];
  transparentFeeSummary: string;
  whyRecommended: string;
}

export interface KnowledgeNodeInput {
  id: string;
  kind: 'post' | 'project' | 'resource' | 'community';
  title: string;
  tags: string[];
}

export interface KnowledgeConnectionLink {
  sourceId: string;
  targetId: string;
  targetKind: KnowledgeNodeInput['kind'];
  targetTitle: string;
  sharedConcepts: string[];
  whyRecommended: string;
}

export interface PersonalGrowthInput {
  skillsToTeach: string[];
  skillsToLearn: string[];
  completedLabRuns: number;
  projectsCount: number;
  postsPublished: number;
  reputationPoints: number;
}

export interface PersonalGrowthReport {
  growthStage: 'Explorer' | 'Builder' | 'Creator' | 'Innovator';
  momentumScore: number;
  strengths: string[];
  nextMilestones: string[];
}

export interface ProductReadinessInput {
  productName: string;
  problemClear: boolean;
  targetUsersInterviewed: number;
  prototypeBuilt: boolean;
  technicalTestsPassing: boolean;
  pricingTransparent: boolean;
  legalAgeChecked: boolean;
  privacySecurityReviewed: boolean;
  supportDisputePlan: boolean;
  analyticsFeedbackReady: boolean;
  launchAnnouncementDrafted: boolean;
}

export interface ProductReadinessAssessment {
  productName: string;
  readinessScore: number;
  stageLabel: 'Concept Stage' | 'Early Prototype' | 'Pilot Ready' | 'Launch Prepared';
  completedStages: number;
  totalStages: 10;
  stageBreakdown: Array<{ stage: number; name: string; passed: boolean; actionHint: string }>;
  honestDisclaimer: string;
}

// Curated directory of real, well-known open/educational platforms (transparently labeled, never claiming exclusive endorsement)
const REAL_EDUCATIONAL_TRACKS: Array<{
  id: string;
  title: string;
  provider: string;
  trackCategory: string;
  officialUrl: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  tags: string[];
  description: string;
}> = [
  {
    id: 'pw-jee-neet',
    title: 'JEE & NEET Structured Physics, Chemistry & Math Tracks',
    provider: 'Physics Wallah',
    trackCategory: 'Competitive Exams',
    officialUrl: 'https://www.pw.live',
    level: 'intermediate',
    tags: ['jee', 'neet', 'physics', 'chemistry', 'mathematics', 'engineering', 'medical', 'exam'],
    description: 'Concept lectures, chapter-wise test series, and doubt sessions for JEE & NEET preparation.',
  },
  {
    id: 'aakash-medical-eng',
    title: 'NEET & JEE Classroom / Digital Test Foundations',
    provider: 'Aakash Institute',
    trackCategory: 'Competitive Exams',
    officialUrl: 'https://www.aakash.ac.in',
    level: 'intermediate',
    tags: ['neet', 'jee', 'biology', 'medical', 'physics', 'chemistry', 'foundation', 'exam'],
    description: 'Structured test prep modules, NCERT-aligned practice papers, and diagnostic assessments.',
  },
  {
    id: 'khan-stem-core',
    title: 'Interactive Math, Physics, Chemistry & Computing Mastery',
    provider: 'Khan Academy',
    trackCategory: 'Open Foundation',
    officialUrl: 'https://www.khanacademy.org',
    level: 'beginner',
    tags: ['mathematics', 'calculus', 'physics', 'chemistry', 'biology', 'sat', 'algebra', 'beginner'],
    description: 'Free mastery-based exercises and visual video walkthroughs from middle school to early university.',
  },
  {
    id: 'nptel-university',
    title: 'IIT & IISc Engineering, Science & AI Open Courses',
    provider: 'NPTEL (SWAYAM)',
    trackCategory: 'University STEM',
    officialUrl: 'https://nptel.ac.in',
    level: 'advanced',
    tags: ['engineering', 'computer science', 'ai', 'robotics', 'electronics', 'data science', 'university'],
    description: 'University-level engineering and computer science video lectures and proctored certification tracks.',
  },
  {
    id: 'mit-ocw-stem',
    title: 'Open University Courseware in CS, AI, Physics & Economics',
    provider: 'MIT OpenCourseWare',
    trackCategory: 'University Open Access',
    officialUrl: 'https://ocw.mit.edu',
    level: 'advanced',
    tags: ['ai', 'computer science', 'algorithms', 'physics', 'mathematics', 'startup', 'research'],
    description: 'Full lecture notes, problem sets, and exams published openly for independent learners worldwide.',
  },
  {
    id: 'cs50-builders',
    title: 'CS50 Computer Science, Web & AI Builder Curriculum',
    provider: 'Harvard CS50 Open',
    trackCategory: 'Software & AI Building',
    officialUrl: 'https://cs50.harvard.edu',
    level: 'all',
    tags: ['coding', 'programming', 'python', 'web', 'ai', 'software', 'startup', 'computer science'],
    description: 'Project-driven introduction to algorithms, web applications, databases, and applied AI.',
  },
];

function normalizeTokens(items: string[]): string[] {
  return Array.from(
    new Set(
      items
        .flatMap((s) => String(s || '').toLowerCase().split(/[\s,/#]+/))
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    )
  );
}

/**
 * Engine 10: Transparent Recommendation Explanation Engine
 */
export function buildRecommendationExplanation(reasons: string[]): string {
  const clean = reasons.map((r) => r.trim()).filter(Boolean);
  if (clean.length === 0) {
    return 'Shown in chronological discovery order because personalization is off or no specific filters matched.';
  }
  return `Recommended because: ${clean.slice(0, 3).join(' · ')}.`;
}

/**
 * Engine 1: OlymGate Adaptive Interest Engine (OAIE)
 * Transparently ranks real social posts based on explicit interests, follows, saves, freshness, and user controls.
 */
export function runAdaptiveInterestEngine(
  posts: EngineSocialPost[],
  signals: PersonalizationSignals,
  nowMs = Date.now()
): RankedSocialPost[] {
  const blockedSet = new Set(signals.blockedUids);
  const hiddenPostSet = new Set(signals.hiddenPostIds);
  const hiddenCatSet = new Set(signals.hiddenCategories.map((c) => c.toLowerCase()));
  const followingSet = new Set(signals.followingUids);
  const savedSet = new Set(signals.savedPostIds);
  const interestTokens = normalizeTokens([
    ...signals.selectedInterests,
    ...signals.learningGoals,
    ...(signals.searchTopics ?? []),
  ]);

  const visible = posts.filter((post) => {
    if (blockedSet.has(post.authorUid)) return false;
    if (hiddenPostSet.has(post.id)) return false;
    if (hiddenCatSet.has(post.category.toLowerCase())) return false;
    if (post.visibility === 'private' && post.authorUid !== signals.userUid) return false;
    return true;
  });

  const ranked = visible.map((post) => {
    const createdMs = Date.parse(post.createdAt) || nowMs;
    const ageHours = Math.max(0, (nowMs - createdMs) / 3_600_000);
    const freshnessScore = Math.max(0, 30 - Math.min(30, ageHours * 0.5));

    if (!signals.personalizationEnabled) {
      return {
        ...post,
        oaieScore: Number((freshnessScore + 10).toFixed(2)),
        matchedTopics: [],
        whyRecommended: buildRecommendationExplanation(['Recent community post (personalization paused)']),
      };
    }

    const postTokens = new Set(
      normalizeTokens([post.title, post.body, post.category, post.postType, ...post.hashtags])
    );
    const matchedTopics = interestTokens.filter((t) => postTokens.has(t));
    const reasons: string[] = [];

    let score = freshnessScore;
    if (followingSet.has(post.authorUid)) {
      score += 35;
      reasons.push(`you follow ${post.authorName}`);
    }
    if (matchedTopics.length > 0) {
      score += Math.min(40, matchedTopics.length * 14);
      reasons.push(`matches your interests (${matchedTopics.slice(0, 3).join(', ')})`);
    }
    if (savedSet.has(post.id)) {
      score += 10;
      reasons.push('in your saved items');
    }
    const engagementBoost = Math.min(
      20,
      post.likeCount * 1.5 + post.commentCount * 2.5 + post.saveCount * 3
    );
    score += engagementBoost;
    if (engagementBoost >= 6 && reasons.length < 2) {
      reasons.push('active peer discussion');
    }
    if (reasons.length === 0) {
      reasons.push('fresh publication in OlymGate Social');
    }

    return {
      ...post,
      oaieScore: Number(score.toFixed(2)),
      matchedTopics: matchedTopics.slice(0, 4),
      whyRecommended: buildRecommendationExplanation(reasons),
    };
  });

  return ranked.sort((a, b) => {
    if (!signals.personalizationEnabled) {
      return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    }
    if (b.oaieScore !== a.oaieScore) return b.oaieScore - a.oaieScore;
    return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
  });
}

/**
 * Engine 2: OlymGate Learning Prediction Engine (OLPE)
 * Transparently aligns user learning goals & level with structured learning tracks (without unverifiable "best" claims).
 */
export function runLearningPredictionEngine(params: {
  interests: string[];
  learningGoals: string[];
  learningLevel: 'beginner' | 'intermediate' | 'advanced';
}): LearningProviderRecommendation[] {
  const goalTokens = normalizeTokens([...params.interests, ...params.learningGoals]);

  return REAL_EDUCATIONAL_TRACKS.map((track) => {
    const matched = track.tags.filter((tag) =>
      goalTokens.some((gt) => gt === tag || tag.includes(gt) || gt.includes(tag))
    );
    let score = 20 + matched.length * 18;
    const reasons: string[] = [];

    if (matched.length > 0) {
      reasons.push(`aligns with your topics (${matched.slice(0, 3).join(', ')})`);
    }
    if (track.level === params.learningLevel || track.level === 'all') {
      score += 15;
      reasons.push(`suited for ${params.learningLevel} level`);
    }
    if (reasons.length === 0) {
      reasons.push(`open ${track.trackCategory.toLowerCase()} study path`);
    }

    return {
      ...track,
      matchScore: Math.min(100, score),
      whyRecommended: buildRecommendationExplanation(reasons),
    };
  }).sort((a, b) => b.matchScore - a.matchScore);
}

/**
 * Engine 3: Skill Graph Engine
 * Connects opted-in real users based on complementary teach/learn skills and shared interests.
 */
export function runSkillGraphEngine(
  me: SkillGraphPeerInput,
  peers: SkillGraphPeerInput[]
): SkillGraphMatch[] {
  const myLearn = new Set(me.skillsToLearn.map((s) => s.toLowerCase()));
  const myTeach = new Set(me.skillsToTeach.map((s) => s.toLowerCase()));
  const myInterests = new Set(me.interests.map((s) => s.toLowerCase()));

  return peers
    .filter((p) => p.uid !== me.uid)
    .map((peer) => {
      const canTeachMe = peer.skillsToTeach.filter((s) => myLearn.has(s.toLowerCase()));
      const wantsMySkill = peer.skillsToLearn.filter((s) => myTeach.has(s.toLowerCase()));
      const sharedInterests = peer.interests.filter((i) => myInterests.has(i.toLowerCase()));
      const complementary = Array.from(new Set([...canTeachMe, ...wantsMySkill]));
      const score = canTeachMe.length * 30 + wantsMySkill.length * 25 + sharedInterests.length * 15;
      const reasons: string[] = [];
      if (canTeachMe.length > 0) reasons.push(`can teach ${canTeachMe.slice(0, 2).join(', ')}`);
      if (wantsMySkill.length > 0) reasons.push(`wants to learn ${wantsMySkill.slice(0, 2).join(', ')}`);
      if (sharedInterests.length > 0) reasons.push(`shared interest in ${sharedInterests.slice(0, 2).join(', ')}`);
      if (reasons.length === 0) reasons.push('active real member in OlymGate');

      return {
        uid: peer.uid,
        fullName: peer.fullName,
        username: peer.username,
        country: peer.country,
        complementarySkills: complementary,
        sharedInterests,
        score,
        whyRecommended: buildRecommendationExplanation(reasons),
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Engine 4: Opportunity Matching Engine
 */
export function runOpportunityMatchingEngine(
  opportunities: OpportunityInput[],
  interests: string[],
  learningGoals: string[]
): RankedOpportunity[] {
  const tokens = normalizeTokens([...interests, ...learningGoals]);
  return opportunities
    .map((opp) => {
      const oppTokens = new Set(
        normalizeTokens([opp.title, opp.category, opp.description, opp.eligibility, opp.organization])
      );
      const hits = tokens.filter((t) => oppTokens.has(t));
      const score = Math.min(100, 30 + hits.length * 16);
      const reasons =
        hits.length > 0
          ? [`matches ${hits.slice(0, 3).join(', ')}`, `deadline ${opp.deadline}`]
          : [`verified ${opp.category} opportunity`, `deadline ${opp.deadline}`];
      return {
        ...opp,
        matchScore: score,
        whyRecommended: buildRecommendationExplanation(reasons),
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

/**
 * Engine 5: Product Discovery Engine
 */
export function runProductDiscoveryEngine(
  listings: ProductListingInput[],
  interests: string[]
): RankedProductListing[] {
  const tokens = normalizeTokens(interests);
  return listings
    .filter((l) => l.academicIntegrityConfirmed)
    .map((listing) => {
      const lTokens = new Set(
        normalizeTokens([listing.title, listing.listingType, listing.description, listing.location])
      );
      const hits = tokens.filter((t) => lTokens.has(t));
      const score = Math.min(100, 35 + hits.length * 18);
      const reasons =
        hits.length > 0
          ? [`matches ${hits.slice(0, 2).join(', ')}`, 'academic integrity confirmed']
          : [`${listing.listingType.replace(/_/g, ' ')} listing`, 'academic integrity confirmed'];
      return {
        ...listing,
        discoveryScore: score,
        whyRecommended: buildRecommendationExplanation(reasons),
      };
    })
    .sort((a, b) => b.discoveryScore - a.discoveryScore);
}

/**
 * Engine 6: Smart Work Allocation Engine (OlymGate Work — Rapido-inspired transparent matching)
 */
export function runSmartWorkAllocationEngine(
  request: WorkRequestInput,
  providers: SkillGraphPeerInput[]
): WorkAllocationMatch[] {
  const reqTokens = new Set(normalizeTokens([request.title, request.category, request.description]));
  const feePct = Math.max(0, Math.min(20, request.platformFeePct));

  return providers
    .map((prov) => {
      const skillHits = prov.skillsToTeach.filter((s) =>
        normalizeTokens([s]).some((t) => reqTokens.has(t))
      );
      const interestHits = prov.interests.filter((i) =>
        normalizeTokens([i]).some((t) => reqTokens.has(t))
      );
      const matchedSkills = Array.from(new Set([...skillHits, ...interestHits]));
      const score = Math.min(100, 25 + skillHits.length * 30 + interestHits.length * 15);
      return {
        requestId: request.id,
        providerUid: prov.uid,
        providerName: prov.fullName,
        score,
        matchedSkills,
        transparentFeeSummary: `Platform service fee: ${feePct}% (provider keeps ${100 - feePct}%)`,
        whyRecommended: buildRecommendationExplanation(
          matchedSkills.length > 0
            ? [`verified skills in ${matchedSkills.slice(0, 3).join(', ')}`, `location ${prov.country}`]
            : [`available community member in ${prov.country}`]
        ),
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Engine 7: Knowledge Connection Engine
 */
export function runKnowledgeConnectionEngine(
  nodes: KnowledgeNodeInput[],
  focusNodeId: string
): KnowledgeConnectionLink[] {
  const focus = nodes.find((n) => n.id === focusNodeId);
  if (!focus) return [];
  const focusTags = new Set(normalizeTokens([focus.title, ...focus.tags]));

  return nodes
    .filter((n) => n.id !== focusNodeId)
    .map((target) => {
      const targetTags = normalizeTokens([target.title, ...target.tags]);
      const shared = targetTags.filter((t) => focusTags.has(t));
      return {
        sourceId: focusNodeId,
        targetId: target.id,
        targetKind: target.kind,
        targetTitle: target.title,
        sharedConcepts: Array.from(new Set(shared)).slice(0, 4),
        whyRecommended: buildRecommendationExplanation(
          shared.length > 0
            ? [`shared concepts: ${Array.from(new Set(shared)).slice(0, 3).join(', ')}`]
            : ['related ecosystem resource']
        ),
      };
    })
    .filter((link) => link.sharedConcepts.length > 0)
    .sort((a, b) => b.sharedConcepts.length - a.sharedConcepts.length)
    .slice(0, 5);
}

/**
 * Engine 8: Personal Growth Engine
 */
export function runPersonalGrowthEngine(input: PersonalGrowthInput): PersonalGrowthReport {
  const rawScore =
    input.skillsToTeach.length * 12 +
    input.completedLabRuns * 10 +
    input.projectsCount * 18 +
    input.postsPublished * 8 +
    Math.min(30, Math.floor(input.reputationPoints / 20));
  const momentumScore = Math.min(100, Math.max(10, rawScore));

  const growthStage: PersonalGrowthReport['growthStage'] =
    momentumScore >= 80
      ? 'Innovator'
      : momentumScore >= 55
        ? 'Creator'
        : momentumScore >= 30
          ? 'Builder'
          : 'Explorer';

  const strengths: string[] = [];
  if (input.skillsToTeach.length > 0) strengths.push(`${input.skillsToTeach.length} teachable skill(s) documented`);
  if (input.completedLabRuns > 0) strengths.push(`${input.completedLabRuns} virtual lab experiment(s) logged`);
  if (input.projectsCount > 0) strengths.push(`${input.projectsCount} active innovation project(s)`);
  if (input.postsPublished > 0) strengths.push(`${input.postsPublished} knowledge post(s) shared`);
  if (strengths.length === 0) strengths.push('Fresh OlymGate profile ready for your first milestone');

  const nextMilestones: string[] = [];
  if (input.completedLabRuns === 0) nextMilestones.push('Run and save your first interactive Virtual Lab experiment');
  if (input.postsPublished === 0) nextMilestones.push('Publish a study note, visual demo, or question to OlymGate Social');
  if (input.projectsCount === 0) nextMilestones.push('Launch a prototype in Innovation Lab or Build Your Business');
  if (input.skillsToLearn.length > 0) {
    nextMilestones.push(`Practice next skill goal: ${input.skillsToLearn[0]}`);
  }

  return {
    growthStage,
    momentumScore,
    strengths,
    nextMilestones: nextMilestones.slice(0, 3),
  };
}

/**
 * Engine 9: Product Readiness Engine (10-stage transparent assessment — never claims commercial validation)
 */
export function runProductReadinessEngine(
  input: ProductReadinessInput
): ProductReadinessAssessment {
  const checks: Array<{ stage: number; name: string; passed: boolean; actionHint: string }> = [
    {
      stage: 1,
      name: 'Problem Definition',
      passed: input.problemClear,
      actionHint: 'Write a crisp 1-sentence problem statement grounded in real user pain.',
    },
    {
      stage: 2,
      name: 'User Discovery Interviews (5+)',
      passed: input.targetUsersInterviewed >= 5,
      actionHint: `Interview at least ${Math.max(0, 5 - input.targetUsersInterviewed)} more target users before scaling.`,
    },
    {
      stage: 3,
      name: 'Working Prototype / MVP',
      passed: input.prototypeBuilt,
      actionHint: 'Build a testable minimum viable prototype users can click or try.',
    },
    {
      stage: 4,
      name: 'Technical & Quality Verification',
      passed: input.technicalTestsPassing,
      actionHint: 'Verify core workflows and fix critical bugs before inviting early users.',
    },
    {
      stage: 5,
      name: 'Transparent Pricing & Cost Model',
      passed: input.pricingTransparent,
      actionHint: 'Document clear costs, fees, and pricing without hidden charges.',
    },
    {
      stage: 6,
      name: 'Legal, Tax & Age Compliance',
      passed: input.legalAgeChecked,
      actionHint: 'Confirm local business/tax rules and parent/guardian consent if under 18.',
    },
    {
      stage: 7,
      name: 'Privacy & Security Review',
      passed: input.privacySecurityReviewed,
      actionHint: 'Protect user data, minimize PII, and avoid exposing private credentials.',
    },
    {
      stage: 8,
      name: 'Customer Support & Refund Policy',
      passed: input.supportDisputePlan,
      actionHint: 'Define a clear dispute, cancellation, and refund workflow.',
    },
    {
      stage: 9,
      name: 'Feedback & Learning Loop',
      passed: input.analyticsFeedbackReady,
      actionHint: 'Add a simple mechanism to collect honest user feedback after launch.',
    },
    {
      stage: 10,
      name: 'Honest Launch Communication',
      passed: input.launchAnnouncementDrafted,
      actionHint: 'Draft a clear launch post for OlymGate Social & Launch Showcase.',
    },
  ];

  const completedStages = checks.filter((c) => c.passed).length;
  const readinessScore = completedStages * 10;
  const stageLabel: ProductReadinessAssessment['stageLabel'] =
    readinessScore >= 90
      ? 'Launch Prepared'
      : readinessScore >= 60
        ? 'Pilot Ready'
        : readinessScore >= 30
          ? 'Early Prototype'
          : 'Concept Stage';

  return {
    productName: input.productName.trim() || 'Untitled Product',
    readinessScore,
    stageLabel,
    completedStages,
    totalStages: 10,
    stageBreakdown: checks,
    honestDisclaimer:
      'Educational readiness checklist only. Scoring reflects self-reported preparation and does not guarantee commercial demand, legal approval, or financial profitability.',
  };
}

/**
 * Engine 11: AI Mind-Match Compatibility Engine
 * Connects students, founders, creators, mentors, and investors with compatible mindsets & complementary skills.
 */
export interface MindMatchCandidate {
  uid: string;
  fullName: string;
  username: string;
  role: string;
  country: string;
  learningLevel: string;
  bio: string;
  interests: string[];
  skillsToTeach: string[];
  skillsToLearn: string[];
}

export interface MindMatchResult {
  uid: string;
  fullName: string;
  username: string;
  role: string;
  country: string;
  compatibilityScore: number;
  sharedMindsetTopics: string[];
  complementarySkills: string[];
  whyMatched: string;
  icebreakerPrompt: string;
}

export function runMindMatchEngine(
  self: MindMatchCandidate,
  candidates: MindMatchCandidate[]
): MindMatchResult[] {
  const selfInterests = new Set(self.interests.map((s) => s.toLowerCase().trim()).filter(Boolean));
  const selfTeach = new Set(self.skillsToTeach.map((s) => s.toLowerCase().trim()).filter(Boolean));
  const selfLearn = new Set(self.skillsToLearn.map((s) => s.toLowerCase().trim()).filter(Boolean));

  const results: MindMatchResult[] = [];
  for (const peer of candidates) {
    if (peer.uid === self.uid) continue;

    const sharedMindsetTopics = peer.interests.filter((i) =>
      selfInterests.has(i.toLowerCase().trim())
    );
    const peerTeachesMe = peer.skillsToTeach.filter((s) =>
      selfLearn.has(s.toLowerCase().trim())
    );
    const iTeachPeer = peer.skillsToLearn.filter((s) =>
      selfTeach.has(s.toLowerCase().trim())
    );
    const complementarySkills = Array.from(new Set([...peerTeachesMe, ...iTeachPeer]));

    let score = 20; // respectful base for real verified members
    score += Math.min(35, sharedMindsetTopics.length * 14);
    score += Math.min(35, complementarySkills.length * 15);

    const roleSynergy =
      (self.role === 'student' && (peer.role === 'mentor' || peer.role === 'investor')) ||
      (self.role === 'founder' && (peer.role === 'investor' || peer.role === 'mentor')) ||
      self.learningLevel === peer.learningLevel;
    if (roleSynergy) score += 10;

    const clamped = Math.min(99, Math.round(score));
    const reasons: string[] = [];
    if (sharedMindsetTopics.length > 0) {
      reasons.push(`Shared focus on ${sharedMindsetTopics.slice(0, 2).join(' & ')}`);
    }
    if (peerTeachesMe.length > 0) {
      reasons.push(`Can help you with ${peerTeachesMe[0]}`);
    }
    if (iTeachPeer.length > 0) {
      reasons.push(`Interested in learning ${iTeachPeer[0]} from you`);
    }
    if (reasons.length === 0) {
      reasons.push(`Active OlymGate ${peer.role || 'member'} open to collaboration`);
    }

    const topicForIcebreaker =
      sharedMindsetTopics[0] ?? peerTeachesMe[0] ?? peer.interests[0] ?? 'your current project';

    results.push({
      uid: peer.uid,
      fullName: peer.fullName,
      username: peer.username,
      role: peer.role,
      country: peer.country,
      compatibilityScore: clamped,
      sharedMindsetTopics,
      complementarySkills,
      whyMatched: reasons.join(' · '),
      icebreakerPrompt: `Hi ${peer.fullName.split(' ')[0]}! I noticed our overlap in ${topicForIcebreaker} on OlymGate — would love to collaborate or swap ideas.`,
    });
  }

  return results.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
}

/**
 * Engine 12: Launchpad Product, AI Model & Startup Showcase Ranking Engine
 * Ranks real builder launches transparently by user interests, deployment proof (demo/video), and community interest.
 */
export interface LaunchpadItemInput {
  id: number;
  title: string;
  tagline: string;
  category: string;
  stage: string;
  description: string;
  demoUrl: string | null;
  videoUrl: string | null;
  tags: string[];
  supportNeeded: string[];
  upvoteCount: number;
  interestCount: number;
  createdAt: string;
}

export interface RankedLaunchpadItem extends LaunchpadItemInput {
  launchScore: number;
  whyRecommended: string;
}

export function runLaunchpadRankingEngine(
  items: LaunchpadItemInput[],
  userInterests: string[],
  searchQuery = '',
  nowMs = Date.now()
): RankedLaunchpadItem[] {
  const normalizedInterests = userInterests.map((t) => t.toLowerCase().trim()).filter(Boolean);
  const q = searchQuery.trim().toLowerCase();

  return items
    .filter((item) => {
      if (!q) return true;
      const haystack = `${item.title} ${item.tagline} ${item.description} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    })
    .map((item) => {
      const haystack = `${item.title} ${item.tagline} ${item.description} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      const matched = normalizedInterests.filter((t) => haystack.includes(t));

      let score = 20;
      score += Math.min(35, matched.length * 14);
      if (item.demoUrl) score += 12;
      if (item.videoUrl) score += 10;
      if (item.stage === 'live_product') score += 10;
      else if (item.stage === 'deployed_beta') score += 8;
      else if (item.stage === 'prototype') score += 5;

      const ageHours = Math.max(0, (nowMs - Date.parse(item.createdAt || '')) / 3_600_000);
      const freshness = Number.isFinite(ageHours) ? Math.max(0, 12 - Math.floor(ageHours / 12)) : 4;
      score += freshness;
      score += Math.min(18, item.upvoteCount * 2 + item.interestCount * 4);

      const reasons: string[] = [];
      if (matched.length > 0) reasons.push(`Matches your interest in ${matched.slice(0, 2).join(', ')}`);
      if (item.demoUrl) reasons.push('Includes live demo / deployment link');
      if (item.videoUrl) reasons.push('Includes video walkthrough');
      if (item.supportNeeded.length > 0) reasons.push(`Seeking: ${item.supportNeeded.slice(0, 2).join(', ')}`);

      return {
        ...item,
        launchScore: Math.min(100, Math.round(score)),
        whyRecommended: reasons.length > 0 ? reasons.join(' · ') : 'Recent OlymGate builder launch',
      };
    })
    .sort((a, b) => b.launchScore - a.launchScore);
}

/**
 * Helper: Extract normalized hashtags from user post text & explicit tags
 */
export function extractHashtags(text: string, explicitTags: string[] = []): string[] {
  const fromBody = Array.from(text.matchAll(/#([a-zA-Z0-9_-]{2,32})/g)).map((m) =>
    m[1].toLowerCase()
  );
  const fromExplicit = explicitTags
    .map((t) => t.replace(/^#/, '').trim().toLowerCase())
    .filter((t) => /^[a-z0-9_-]{2,32}$/.test(t));
  return Array.from(new Set([...fromExplicit, ...fromBody])).slice(0, 8);
}
