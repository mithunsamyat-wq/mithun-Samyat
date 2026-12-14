/**
 * OlymGate Digital Skill Badges & Timeline Task Rules Engine.
 *
 * Pure TypeScript, zero external dependencies, ESM `.ts`-safe for both
 * Node 22 server and Vite browser runtimes.
 *
 * Automatically evaluates completed Missions, Mission Milestones, Projects,
 * Portfolio Showcase builds, and Timeline Tasks to award verified Digital
 * Skill Badges displayed in the student's Profile.
 */

export type SkillBadgeCategory =
  | 'missions'
  | 'projects'
  | 'engineering'
  | 'research'
  | 'discipline';

export type SkillBadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type SkillBadgeIconKey =
  | 'target'
  | 'trophy'
  | 'rocket'
  | 'cpu'
  | 'flask'
  | 'calendar'
  | 'layers'
  | 'sparkles';

export interface SkillBadgeMissionInput {
  id: string;
  title: string;
  objective?: string;
  status: 'active' | 'completed';
  progressPct: number;
  requiredKnowledge?: string[];
  milestones?: Array<{ id: string; title: string; done: boolean }>;
  updatedAt?: string;
}

export interface SkillBadgeProjectInput {
  id: string | number;
  title: string;
  field?: string;
  stage?: string;
  milestones?: Array<{ id: string; title: string; done: boolean }>;
  createdAt?: string | Date;
}

export interface TimelineTaskItem {
  id: string;
  title: string;
  notes: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  category: 'study' | 'mission' | 'project' | 'research' | 'personal';
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  linkedMissionId?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface PersistedBadgeGrant {
  badgeId: string;
  earnedAt: string;
  triggerLabel: string;
}

export interface EvaluatedSkillBadge {
  id: string;
  title: string;
  subtitle: string;
  category: SkillBadgeCategory;
  tier: SkillBadgeTier;
  iconKey: SkillBadgeIconKey;
  accentHex: string;
  criteriaText: string;
  earned: boolean;
  earnedAt: string | null;
  triggerLabel: string | null;
  progressCurrent: number;
  progressTarget: number;
  progressPct: number;
  xpReward: number;
}

export interface SkillBadgeSummary {
  earnedCount: number;
  totalCount: number;
  completionPct: number;
  totalBadgeXp: number;
  completedMissionsCount: number;
  completedProjectsCount: number;
  completedTasksCount: number;
}

export interface SkillBadgeEvaluationResult {
  summary: SkillBadgeSummary;
  earnedBadges: EvaluatedSkillBadge[];
  inProgressBadges: EvaluatedSkillBadge[];
  allBadges: EvaluatedSkillBadge[];
  newlyEarnedIds: string[];
}

export interface BadgeEvaluationInput {
  missions: SkillBadgeMissionInput[];
  projects: SkillBadgeProjectInput[];
  timelineTasks?: TimelineTaskItem[];
  labRunsCount?: number;
  existingGrants?: PersistedBadgeGrant[];
  nowIso?: string;
}

interface BadgeDefinition {
  id: string;
  title: string;
  subtitle: string;
  category: SkillBadgeCategory;
  tier: SkillBadgeTier;
  iconKey: SkillBadgeIconKey;
  accentHex: string;
  criteriaText: string;
  target: number;
  xpReward: number;
  evaluate: (ctx: NormalizedBadgeContext) => {
    current: number;
    triggerLabel: string | null;
  };
}

interface NormalizedBadgeContext {
  completedMissions: SkillBadgeMissionInput[];
  allMissions: SkillBadgeMissionInput[];
  completedMilestonesCount: number;
  projects: SkillBadgeProjectInput[];
  advancedProjects: SkillBadgeProjectInput[];
  stemAiMatches: Array<{ label: string }>;
  completedTasks: TimelineTaskItem[];
  labRunsCount: number;
}

const STEM_AI_KEYWORDS =
  /\b(ai|ml|machine learning|neural|robot|robotics|physics|math|calculus|quantum|algorithm|code|coding|software|app|system|chip|energy|chemistry|bio|science|data|engineering)\b/i;

function isMissionCompleted(m: SkillBadgeMissionInput): boolean {
  if (m.status === 'completed' || m.progressPct >= 100) return true;
  if (Array.isArray(m.milestones) && m.milestones.length > 0) {
    return m.milestones.every((step) => Boolean(step.done));
  }
  return false;
}

function isProjectShippedOrAdvanced(p: SkillBadgeProjectInput): boolean {
  const stage = (p.stage || '').toLowerCase();
  if (['prototype', 'testing', 'launched', 'shipped', 'completed', 'production', 'mvp'].includes(stage)) {
    return true;
  }
  if (Array.isArray(p.milestones) && p.milestones.length > 0) {
    return p.milestones.every((m) => Boolean(m.done));
  }
  return false;
}

const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'mission-finisher',
    title: 'Mission Finisher',
    subtitle: 'Problem to Achievement',
    category: 'missions',
    tier: 'bronze',
    iconKey: 'target',
    accentHex: '#ff6b00',
    criteriaText: 'Complete 1 full student mission (100% milestones done).',
    target: 1,
    xpReward: 150,
    evaluate: (ctx) => ({
      current: ctx.completedMissions.length,
      triggerLabel: ctx.completedMissions[0]
        ? `Mission: ${ctx.completedMissions[0].title}`
        : null,
    }),
  },
  {
    id: 'relentless-executor',
    title: 'Relentless Executor',
    subtitle: 'Multi-Mission Mastery',
    category: 'missions',
    tier: 'gold',
    iconKey: 'trophy',
    accentHex: '#f59e0b',
    criteriaText: 'Complete 3 independent missions end-to-end.',
    target: 3,
    xpReward: 400,
    evaluate: (ctx) => ({
      current: ctx.completedMissions.length,
      triggerLabel:
        ctx.completedMissions.length >= 3
          ? `${ctx.completedMissions.length} missions completed`
          : null,
    }),
  },
  {
    id: 'milestone-sprinter',
    title: 'Milestone Sprinter',
    subtitle: 'Consistent Step Execution',
    category: 'discipline',
    tier: 'bronze',
    iconKey: 'layers',
    accentHex: '#38bdf8',
    criteriaText: 'Complete at least 5 actionable mission milestones.',
    target: 5,
    xpReward: 120,
    evaluate: (ctx) => ({
      current: ctx.completedMilestonesCount,
      triggerLabel:
        ctx.completedMilestonesCount >= 5
          ? `${ctx.completedMilestonesCount} mission milestones completed`
          : null,
    }),
  },
  {
    id: 'project-builder',
    title: 'Project Builder',
    subtitle: 'Innovation Lab Creator',
    category: 'projects',
    tier: 'bronze',
    iconKey: 'rocket',
    accentHex: '#a855f7',
    criteriaText: 'Create or publish 1 project to your portfolio or Innovation Lab.',
    target: 1,
    xpReward: 150,
    evaluate: (ctx) => ({
      current: ctx.projects.length,
      triggerLabel: ctx.projects[0] ? `Project: ${ctx.projects[0].title}` : null,
    }),
  },
  {
    id: 'prototype-shipper',
    title: 'Prototype Shipper',
    subtitle: 'Build to Working Prototype',
    category: 'projects',
    tier: 'silver',
    iconKey: 'sparkles',
    accentHex: '#ec4899',
    criteriaText: 'Advance a project to Prototype, Testing, or Launched stage (or complete all its milestones).',
    target: 1,
    xpReward: 250,
    evaluate: (ctx) => ({
      current: ctx.advancedProjects.length,
      triggerLabel: ctx.advancedProjects[0]
        ? `Prototype: ${ctx.advancedProjects[0].title}`
        : null,
    }),
  },
  {
    id: 'ai-stem-pioneer',
    title: 'AI & STEM Architect',
    subtitle: 'Technical & Scientific Innovation',
    category: 'engineering',
    tier: 'silver',
    iconKey: 'cpu',
    accentHex: '#10b981',
    criteriaText: 'Complete a STEM, AI, robotics, math, or software mission or build a matching project.',
    target: 1,
    xpReward: 220,
    evaluate: (ctx) => ({
      current: ctx.stemAiMatches.length,
      triggerLabel: ctx.stemAiMatches[0]?.label ?? null,
    }),
  },
  {
    id: 'timeline-disciplinarian',
    title: 'Timeline Master',
    subtitle: 'Scheduled Execution & Focus',
    category: 'discipline',
    tier: 'silver',
    iconKey: 'calendar',
    accentHex: '#6366f1',
    criteriaText: 'Complete 3 scheduled tasks in your Timeline & Tasks planner.',
    target: 3,
    xpReward: 180,
    evaluate: (ctx) => ({
      current: ctx.completedTasks.length,
      triggerLabel:
        ctx.completedTasks.length >= 3
          ? `${ctx.completedTasks.length} timeline tasks completed`
          : null,
    }),
  },
  {
    id: 'lab-experimenter',
    title: 'Universal Lab Pioneer',
    subtitle: 'Applied Scientific Simulation',
    category: 'research',
    tier: 'gold',
    iconKey: 'flask',
    accentHex: '#14b8a6',
    criteriaText: 'Run 2 simulations in the Universal Lab or complete 2 projects & 1 mission.',
    target: 2,
    xpReward: 300,
    evaluate: (ctx) => {
      const hybridScore =
        ctx.labRunsCount >= 2
          ? ctx.labRunsCount
          : Math.min(2, ctx.labRunsCount + (ctx.completedMissions.length > 0 && ctx.projects.length >= 2 ? 2 : 0));
      return {
        current: hybridScore,
        triggerLabel:
          ctx.labRunsCount >= 2
            ? `${ctx.labRunsCount} Universal Lab runs logged`
            : ctx.completedMissions.length > 0 && ctx.projects.length >= 2
              ? 'Cross-disciplinary Mission + Projects synergy'
              : null,
      };
    },
  },
];

export function evaluateDigitalSkillBadges(
  input: BadgeEvaluationInput
): SkillBadgeEvaluationResult {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const missions = Array.isArray(input.missions) ? input.missions : [];
  const projects = Array.isArray(input.projects) ? input.projects : [];
  const timelineTasks = Array.isArray(input.timelineTasks) ? input.timelineTasks : [];
  const labRunsCount = Math.max(0, Number(input.labRunsCount ?? 0) || 0);

  const grantById = new Map<string, PersistedBadgeGrant>();
  for (const grant of input.existingGrants ?? []) {
    if (grant?.badgeId) grantById.set(grant.badgeId, grant);
  }

  const completedMissions = missions.filter(isMissionCompleted);
  const completedMilestonesCount = missions.reduce((sum, m) => {
    const doneSteps = Array.isArray(m.milestones)
      ? m.milestones.filter((step) => Boolean(step.done)).length
      : 0;
    return sum + doneSteps;
  }, 0);

  const advancedProjects = projects.filter(isProjectShippedOrAdvanced);
  const completedTasks = timelineTasks.filter((t) => t.status === 'completed');

  const stemAiMatches: Array<{ label: string }> = [];
  for (const m of completedMissions) {
    const haystack = [m.title, m.objective || '', ...(m.requiredKnowledge || [])].join(' ');
    if (STEM_AI_KEYWORDS.test(haystack)) {
      stemAiMatches.push({ label: `Mission: ${m.title}` });
    }
  }
  for (const p of projects) {
    const haystack = [p.title, p.field || ''].join(' ');
    if (STEM_AI_KEYWORDS.test(haystack)) {
      stemAiMatches.push({ label: `Project: ${p.title}` });
    }
  }

  const ctx: NormalizedBadgeContext = {
    completedMissions,
    allMissions: missions,
    completedMilestonesCount,
    projects,
    advancedProjects,
    stemAiMatches,
    completedTasks,
    labRunsCount,
  };

  const allBadges: EvaluatedSkillBadge[] = [];
  const newlyEarnedIds: string[] = [];

  for (const def of BADGE_CATALOG) {
    const { current, triggerLabel } = def.evaluate(ctx);
    const existing = grantById.get(def.id);
    const meetsCriteria = current >= def.target;
    const earned = meetsCriteria || Boolean(existing);

    if (meetsCriteria && !existing) {
      newlyEarnedIds.push(def.id);
    }

    const cappedCurrent = earned ? Math.max(def.target, current) : Math.min(current, def.target);
    const progressPct = earned
      ? 100
      : Math.min(99, Math.round((cappedCurrent / Math.max(1, def.target)) * 100));

    allBadges.push({
      id: def.id,
      title: def.title,
      subtitle: def.subtitle,
      category: def.category,
      tier: def.tier,
      iconKey: def.iconKey,
      accentHex: def.accentHex,
      criteriaText: def.criteriaText,
      earned,
      earnedAt: earned ? (existing?.earnedAt ?? nowIso) : null,
      triggerLabel: earned ? (existing?.triggerLabel ?? triggerLabel ?? def.criteriaText) : null,
      progressCurrent: cappedCurrent,
      progressTarget: def.target,
      progressPct,
      xpReward: def.xpReward,
    });
  }

  const earnedBadges = allBadges.filter((b) => b.earned);
  const inProgressBadges = allBadges
    .filter((b) => !b.earned)
    .sort((a, b) => b.progressPct - a.progressPct);

  const totalBadgeXp = earnedBadges.reduce((sum, b) => sum + b.xpReward, 0);
  const completionPct =
    allBadges.length > 0 ? Math.round((earnedBadges.length / allBadges.length) * 100) : 0;

  return {
    summary: {
      earnedCount: earnedBadges.length,
      totalCount: allBadges.length,
      completionPct,
      totalBadgeXp,
      completedMissionsCount: completedMissions.length,
      completedProjectsCount: projects.length,
      completedTasksCount: completedTasks.length,
    },
    earnedBadges,
    inProgressBadges,
    allBadges,
    newlyEarnedIds,
  };
}

export function groupTimelineTasks(
  tasks: TimelineTaskItem[],
  todayIsoDate: string
): {
  today: TimelineTaskItem[];
  upcoming: TimelineTaskItem[];
  completed: TimelineTaskItem[];
} {
  const sorted = [...tasks].sort((a, b) => {
    const aKey = `${a.dueDate || '9999-12-31'} ${a.dueTime || '23:59'}`;
    const bKey = `${b.dueDate || '9999-12-31'} ${b.dueTime || '23:59'}`;
    return aKey.localeCompare(bKey);
  });

  const completed = sorted.filter((t) => t.status === 'completed');
  const active = sorted.filter((t) => t.status !== 'completed');
  const today = active.filter((t) => !t.dueDate || t.dueDate <= todayIsoDate);
  const upcoming = active.filter((t) => Boolean(t.dueDate) && t.dueDate > todayIsoDate);

  return { today, upcoming, completed };
}
