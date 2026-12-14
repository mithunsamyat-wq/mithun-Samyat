import type {
  KnowledgeResourceRecord,
  MentorRecord,
  OpportunityRecord,
  ProjectRecord,
  UserProfile,
} from '../types/olymgate.ts';

export type CommandIntent =
  | 'learn'
  | 'connect'
  | 'discover'
  | 'mission'
  | 'create'
  | 'marketplace'
  | 'general';

export interface StudentContextSummary {
  uid: string;
  fullName: string;
  learningLevel: 'beginner' | 'intermediate' | 'advanced';
  ageTier: string;
  country: string;
  interests: string[];
  skillsToTeach: string[];
  skillsToLearn: string[];
}

export interface ProblemAnalysis {
  primaryIntent: CommandIntent;
  secondaryIntents: CommandIntent[];
  keywords: string[];
  shouldSuggestMission: boolean;
  requiresApprovalFor: string[];
}

export interface MatchedPeer {
  uid: string;
  fullName: string;
  username: string;
  country: string;
  learningLevel: string;
  sharedInterests: string[];
  complementarySkills: string[];
  matchReason: string;
  score: number;
}

export interface RetrievedResource {
  id: number;
  title: string;
  subject: string;
  authorName: string;
  licenseNote: string;
  provenance: 'Verified Resource' | 'Peer Contribution';
  summary: string;
}

export interface RankedOpportunity {
  id: number;
  title: string;
  organization: string;
  category: string;
  deadline: string;
  rewardOrGrant: string;
  officialUrl: string;
  verified: boolean;
  eligibility: string;
}

export interface CoordinatedEcosystemBundle {
  analysis: ProblemAnalysis;
  matchedPeers: MatchedPeer[];
  resources: RetrievedResource[];
  opportunities: RankedOpportunity[];
  mentors: Array<{ id: number; mentorName: string; expertise: string; organization: string }>;
  relatedProjects: Array<{ id: number; title: string; field: string; stage: string }>;
  suggestedMissionTitle: string | null;
}

export interface MissionMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface MissionRecord {
  id: string;
  userUid: string;
  title: string;
  objective: string;
  currentSituation: string;
  requiredKnowledge: string[];
  recommendedActions: string[];
  relevantPeople: MatchedPeer[];
  availableResources: RetrievedResource[];
  relevantOpportunities: RankedOpportunity[];
  milestones: MissionMilestone[];
  progressPct: number;
  resultsNote: string;
  status: 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'about', 'want', 'need',
  'help', 'find', 'make', 'build', 'create', 'show', 'give', 'please', 'could', 'would',
  'should', 'have', 'what', 'how', 'when', 'where', 'which', 'their', 'there', 'your',
  'mine', 'some', 'more', 'best', 'good', 'like', 'just', 'very', 'also', 'can', 'will',
  'friends', 'people', 'student', 'students', 'interested', 'qualify', 'prepare', 'develop',
]);

export function extractDomainKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s+-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 10);
}

// A. Student Context Engine
export function buildStudentContext(profile: UserProfile): StudentContextSummary {
  return {
    uid: profile.uid,
    fullName: profile.fullName,
    learningLevel: profile.learningLevel ?? 'intermediate',
    ageTier: profile.ageTier ?? 'adult',
    country: profile.country ?? '',
    interests: Array.isArray(profile.interests) ? profile.interests : [],
    skillsToTeach: Array.isArray(profile.skillsToTeach) ? profile.skillsToTeach : [],
    skillsToLearn: Array.isArray(profile.skillsToLearn) ? profile.skillsToLearn : [],
  };
}

// B. Problem Understanding Engine
export function analyzeUserIntent(prompt: string): ProblemAnalysis {
  const lower = prompt.toLowerCase();
  const scores: Record<CommandIntent, number> = {
    learn: 0,
    connect: 0,
    discover: 0,
    mission: 0,
    create: 0,
    marketplace: 0,
    general: 0,
  };

  if (/\b(homework|exam|test|quiz|study|revise|revision|schedule|syllabus|explain|notes|concept|calculus|physics|chemistry|biology)\b/.test(lower)) {
    scores.learn += 3;
  }
  if (/\b(friend|friends|peer|peers|partner|collaborator|collaborators|team|teammate|community|study group|connect|match)\b/.test(lower)) {
    scores.connect += 3;
  }
  if (/\b(scholarship|scholarships|competition|hackathon|internship|grant|opportunity|opportunities|college|career|mentor|workshop|qualify)\b/.test(lower)) {
    scores.discover += 3;
  }
  if (/\b(mission|goal|achieve|roadmap|plan|prepare for|step by step plan)\b/.test(lower)) {
    scores.mission += 3;
  }
  if (/\b(startup|business|prototype|project|idea|venture|launch|brand|product|robotics|app|invent|build a)\b/.test(lower)) {
    scores.create += 3;
    scores.mission += 2;
  }
  if (/\b(book|textbook|buy|sell|marketplace|stationery|printing|print|delivery|tutoring|supplier)\b/.test(lower)) {
    scores.marketplace += 3;
  }

  const ranked = (Object.entries(scores) as Array<[CommandIntent, number]>)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1]);

  const primaryIntent: CommandIntent = ranked[0]?.[0] ?? 'general';
  const secondaryIntents = ranked.slice(1, 3).map(([intent]) => intent);

  const requiresApprovalFor: string[] = [];
  if (/\b(message|invite|contact|email|send to)\b/.test(lower)) {
    requiresApprovalFor.push('Contacting or messaging another user');
  }
  if (/\b(apply|submit application|register)\b/.test(lower)) {
    requiresApprovalFor.push('Submitting an external application');
  }
  if (/\b(publish|post publicly|launch)\b/.test(lower)) {
    requiresApprovalFor.push('Publishing content publicly');
  }
  if (/\b(buy|pay|purchase|order)\b/.test(lower)) {
    requiresApprovalFor.push('Any financial transaction or order');
  }

  const shouldSuggestMission =
    scores.mission >= 2 ||
    scores.create >= 3 ||
    (ranked.length >= 2 && prompt.trim().length >= 18);

  return {
    primaryIntent,
    secondaryIntents,
    keywords: extractDomainKeywords(prompt),
    shouldSuggestMission,
    requiresApprovalFor,
  };
}

// C. Human Matching Engine (Complementary skills + shared interests, privacy-safe!)
export function matchComplementaryPeers(
  currentUser: StudentContextSummary,
  candidates: UserProfile[],
  keywords: string[] = [],
  limit = 3
): MatchedPeer[] {
  const myLearn = new Set(currentUser.skillsToLearn.map((s) => s.toLowerCase()));
  const myTeach = new Set(currentUser.skillsToTeach.map((s) => s.toLowerCase()));
  const myInterests = new Set(currentUser.interests.map((s) => s.toLowerCase()));
  const kwSet = new Set(keywords.map((k) => k.toLowerCase()));

  const scored: MatchedPeer[] = [];

  for (const peer of candidates) {
    if (peer.uid === currentUser.uid) continue;

    const peerTeach = peer.skillsToTeach ?? [];
    const peerLearn = peer.skillsToLearn ?? [];
    const peerInterests = peer.interests ?? [];

    // Complementary skills: peer teaches what I want to learn or need for this task,
    // OR peer wants to learn what I can teach (mutual exchange!)
    const complementary = peerTeach.filter((s) => {
      const sl = s.toLowerCase();
      return (
        myLearn.has(sl) ||
        Array.from(kwSet).some((k) => sl.includes(k))
      );
    });
    const reciprocal = peerLearn.filter((s) => myTeach.has(s.toLowerCase()));

    const shared = peerInterests.filter((i) => {
      const il = i.toLowerCase();
      return myInterests.has(il) || Array.from(kwSet).some((k) => il.includes(k));
    });

    const keywordHits = [...peerTeach, ...peerInterests, peer.bio || '']
      .join(' ')
      .toLowerCase();
    const directKwScore = Array.from(kwSet).reduce(
      (acc, kw) => acc + (keywordHits.includes(kw) ? 4 : 0),
      0
    );

    // Reward complementary skills HIGHER than identical profiles
    const score =
      complementary.length * 6 +
      reciprocal.length * 4 +
      shared.length * 3 +
      directKwScore;

    if (score <= 0 && keywords.length > 0) continue;

    let matchReason = 'Shared academic direction';
    if (complementary.length > 0 && reciprocal.length > 0) {
      matchReason = `Complementary exchange: teaches ${complementary[0]}, learning ${reciprocal[0]}`;
    } else if (complementary.length > 0) {
      matchReason = `Complementary skill match: strong in ${complementary.slice(0, 2).join(', ')}`;
    } else if (shared.length > 0) {
      matchReason = `Shared focus in ${shared.slice(0, 2).join(', ')}`;
    }

    // Privacy guarantee: NEVER include email, phoneNumber, guardianEmail, or precise location
    scored.push({
      uid: peer.uid,
      fullName: peer.fullName,
      username: peer.username,
      country: peer.country || '',
      learningLevel: peer.learningLevel || 'intermediate',
      sharedInterests: shared.slice(0, 4),
      complementarySkills: Array.from(new Set([...complementary, ...peerTeach])).slice(0, 4),
      matchReason,
      score,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// D. Knowledge Intelligence Engine
export function retrieveRelevantKnowledge(
  resources: KnowledgeResourceRecord[],
  keywords: string[],
  interests: string[],
  limit = 3
): RetrievedResource[] {
  const terms = Array.from(
    new Set([...keywords, ...interests.map((i) => i.toLowerCase())])
  ).filter(Boolean);

  return resources
    .map((r) => {
      const hay = `${r.title} ${r.subject} ${r.summary} ${r.contentExcerpt}`.toLowerCase();
      const score = terms.reduce((acc, t) => acc + (hay.includes(t) ? 3 : 0), 0) + (r.rating ?? 0);
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ r }) => ({
      id: r.id,
      title: r.title,
      subject: r.subject,
      authorName: r.authorName,
      licenseNote: r.licenseNote,
      provenance:
        /cc|mit|open|verified|academic/i.test(r.licenseNote)
          ? 'Verified Resource'
          : 'Peer Contribution',
      summary: r.summary,
    }));
}

// E. Opportunity Intelligence Engine
export function rankRelevantOpportunities(
  opportunities: OpportunityRecord[],
  keywords: string[],
  interests: string[],
  limit = 3
): RankedOpportunity[] {
  const terms = Array.from(
    new Set([...keywords, ...interests.map((i) => i.toLowerCase())])
  ).filter(Boolean);

  return opportunities
    .map((o) => {
      const hay = `${o.title} ${o.organization} ${o.category} ${o.description} ${o.eligibility}`.toLowerCase();
      const score =
        terms.reduce((acc, t) => acc + (hay.includes(t) ? 4 : 0), 0) +
        (o.verified ? 2 : 0);
      return { o, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ o }) => ({
      id: o.id,
      title: o.title,
      organization: o.organization,
      category: o.category,
      deadline: o.deadline,
      rewardOrGrant: o.rewardOrGrant,
      officialUrl: o.officialUrl,
      verified: o.verified,
      eligibility: o.eligibility,
    }));
}

// F. Solution Coordination Engine
export function coordinateEcosystemResponse(params: {
  prompt: string;
  profile: UserProfile;
  users: UserProfile[];
  resources: KnowledgeResourceRecord[];
  opportunities: OpportunityRecord[];
  mentors: MentorRecord[];
  projects: ProjectRecord[];
}): CoordinatedEcosystemBundle {
  const ctx = buildStudentContext(params.profile);
  const analysis = analyzeUserIntent(params.prompt);
  const allIntents = new Set<CommandIntent>([
    analysis.primaryIntent,
    ...analysis.secondaryIntents,
  ]);

  const matchedPeers =
    allIntents.has('connect') || allIntents.has('create') || allIntents.has('mission')
      ? matchComplementaryPeers(ctx, params.users, analysis.keywords, 3)
      : [];

  const resources =
    allIntents.has('learn') || allIntents.has('create') || allIntents.has('mission')
      ? retrieveRelevantKnowledge(params.resources, analysis.keywords, ctx.interests, 3)
      : [];

  const opportunities =
    allIntents.has('discover') || allIntents.has('create') || allIntents.has('mission')
      ? rankRelevantOpportunities(params.opportunities, analysis.keywords, ctx.interests, 3)
      : [];

  const mentors =
    allIntents.has('discover') || allIntents.has('create')
      ? params.mentors
          .filter((m) => {
            if (analysis.keywords.length === 0) return true;
            const hay = `${m.mentorName} ${m.expertise} ${m.bio}`.toLowerCase();
            return analysis.keywords.some((k) => hay.includes(k));
          })
          .slice(0, 2)
          .map((m) => ({
            id: m.id,
            mentorName: m.mentorName,
            expertise: m.expertise,
            organization: m.organization,
          }))
      : [];

  const relatedProjects =
    allIntents.has('create') || allIntents.has('mission')
      ? params.projects.slice(0, 2).map((p) => ({
          id: p.id,
          title: p.title,
          field: p.field,
          stage: p.stage,
        }))
      : [];

  const cleanTitle = params.prompt.trim().replace(/[?.!]+$/, '').slice(0, 68);
  const suggestedMissionTitle = analysis.shouldSuggestMission
    ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)
    : null;

  return {
    analysis,
    matchedPeers,
    resources,
    opportunities,
    mentors,
    relatedProjects,
    suggestedMissionTitle,
  };
}

export function computeMissionProgressPct(milestones: MissionMilestone[]): number {
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.done).length;
  return Math.round((done / milestones.length) * 100);
}

export function buildMissionBlueprint(params: {
  id: string;
  goal: string;
  currentSituation?: string;
  profile: UserProfile;
  bundle: CoordinatedEcosystemBundle;
  aiPlan?: {
    title?: string;
    objective?: string;
    requiredKnowledge?: string[];
    recommendedActions?: string[];
    milestones?: string[];
  };
}): MissionRecord {
  const now = new Date().toISOString();
  const cleanGoal = params.goal.trim();
  const fallbackTitle = cleanGoal.length > 64 ? `${cleanGoal.slice(0, 61)}...` : cleanGoal;

  const rawMilestones =
    params.aiPlan?.milestones && params.aiPlan.milestones.length >= 3
      ? params.aiPlan.milestones.slice(0, 6)
      : [
          `Clarify core scope & success criteria for "${fallbackTitle}"`,
          'Review foundational study guides and verified references',
          'Connect with 1–2 complementary peers or a verified mentor',
          'Build and test your first working draft or prototype',
          'Evaluate outcomes, document learnings, and share results',
        ];

  const milestones: MissionMilestone[] = rawMilestones.map((title, idx) => ({
    id: `m-${idx + 1}`,
    title: String(title).trim(),
    done: false,
  }));

  const requiredKnowledge =
    params.aiPlan?.requiredKnowledge && params.aiPlan.requiredKnowledge.length > 0
      ? params.aiPlan.requiredKnowledge.slice(0, 5)
      : [
          ...params.bundle.analysis.keywords.slice(0, 3).map((k) => `Core fundamentals of ${k}`),
          'Practical execution planning & verification',
        ];

  const recommendedActions =
    params.aiPlan?.recommendedActions && params.aiPlan.recommendedActions.length > 0
      ? params.aiPlan.recommendedActions.slice(0, 5)
      : [
          'Start with Milestone 1 and dedicate a focused 45-minute session today.',
          'Review the matched Knowledge Library guides before diving into implementation.',
          'Optionally invite a complementary peer (requires your explicit confirmation).',
        ];

  return {
    id: params.id,
    userUid: params.profile.uid,
    title: (params.aiPlan?.title || fallbackTitle).trim(),
    objective: (params.aiPlan?.objective || cleanGoal).trim(),
    currentSituation:
      params.currentSituation?.trim() ||
      `${params.profile.learningLevel.charAt(0).toUpperCase() + params.profile.learningLevel.slice(1)} student starting with interests in ${params.profile.interests.slice(0, 3).join(', ') || 'interdisciplinary learning'}.`,
    requiredKnowledge,
    recommendedActions,
    relevantPeople: params.bundle.matchedPeers,
    availableResources: params.bundle.resources,
    relevantOpportunities: params.bundle.opportunities,
    milestones,
    progressPct: 0,
    resultsNote: '',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}
