import type { EcosystemSection, WorkspaceSection } from '../types/olymgate.ts';

export interface NavItemConfig {
  id: EcosystemSection;
  label: string;
  shortLabel: string;
  description: string;
  quickPrompt: string;
}

export const ECOSYSTEM_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    description: 'Your unified command bar, active missions, study progress, and key deadlines',
    quickPrompt: 'Summarize my top priorities for today and suggest one focused mission.',
  },
  {
    id: 'ai',
    label: 'Omnaris',
    shortLabel: 'Omnaris',
    description: 'Omnaris — AI build & development intelligence coordinating learning, coding, research, and missions',
    quickPrompt: 'Help me build, debug, or solve a problem step by step.',
  },
  {
    id: 'ai-tutoring',
    label: 'AI Tutoring',
    shortLabel: 'AI Tutor',
    description: 'Subject-based OMNARIS AI Tutor with Live Voice AI, Live Educational Images, Audio Studio, and Text Making',
    quickPrompt: 'Start an interactive tutoring session in Physics, Math, Coding, or Science.',
  },
  {
    id: 'study-rooms',
    label: 'Study Rooms',
    shortLabel: 'Study Rooms',
    description: 'Real-time collaborative peer study rooms with topic channels, live shared notes, doubt solving, and AI moderation',
    quickPrompt: 'Join a collaborative peer study room to share notes and solve doubts with AI moderation.',
  },
  {
    id: 'skills-arena',
    label: 'Skills Arena',
    shortLabel: 'Skills Arena',
    description: 'Paper trading simulator, world leadership crisis scenarios, daily student responsibility tasks, and real-life problem solver',
    quickPrompt: 'Challenge me with a real-world trading risk or leadership decision scenario.',
  },
  {
    id: 'nexus',
    label: 'NEXUS',
    shortLabel: 'NEXUS',
    description: 'Global Communication Network — connect worldwide, real-time chat, live translation, voice/video calls, global rooms & meeting intelligence',
    quickPrompt: 'Summarize our global collaboration room discussion and list clear action items.',
  },
  {
    id: 'universal-lab',
    label: 'Universal Lab',
    shortLabel: '3D Lab',
    description: 'Live 3D interactive science & engineering lab: Car aerodynamics, Semiconductor chip fab, Physics, Chemistry, Math, Biology & AI',
    quickPrompt: 'Design a 3D physics, EV car aerodynamics, or semiconductor chip experiment and explain the math.',
  },
  {
    id: 'learning',
    label: 'Learn',
    shortLabel: 'Learn',
    description: 'Homework tutor, exam prep, mock quizzes, Global Solution Memory, and study planner',
    quickPrompt: 'Create a 5-question practice quiz with clear explanations for my next exam.',
  },
  {
    id: 'connections',
    label: 'Connect',
    shortLabel: 'Connect',
    description: 'Complementary peer matching, study partners, project collaborators, and communities',
    quickPrompt: 'Find peers with complementary skills to form a focused project team.',
  },
  {
    id: 'discover',
    label: 'Discover',
    shortLabel: 'Discover',
    description: 'Verified scholarships, competitions, career roadmaps, mentors, and Application Assistant',
    quickPrompt: 'Find scholarships, hackathons, and career roadmaps relevant to my interests.',
  },
  {
    id: 'missions',
    label: 'Missions',
    shortLabel: 'Missions',
    description: 'Transform any goal into an actionable mission connecting knowledge, people, and milestones',
    quickPrompt: 'Turn my current goal into a 5-milestone mission plan with resources.',
  },
  {
    id: 'create',
    label: 'Create',
    shortLabel: 'Create',
    description: 'Innovation Lab, 8-step Business Builder, Creative Studio, and Skills Hub',
    quickPrompt: 'Help me validate an innovation idea and design a realistic prototype plan.',
  },
  {
    id: 'launchpad',
    label: 'Launchpad',
    shortLabel: 'Launch',
    description: 'Deploy & showcase Gen-Z products, AI models, video demos, and startup pitches to mentors, buyers & investors',
    quickPrompt: 'Review my product launch pitch, spot gaps, and suggest a real deployment & go-to-market plan.',
  },
  {
    id: 'marketplace',
    label: 'Marketplace',
    shortLabel: 'Market',
    description: 'Safe student economy for textbooks, original notes, tutoring, and local services',
    quickPrompt: 'Help me prepare a clear, honest listing or printing checklist for my project.',
  },
  {
    id: 'profile',
    label: 'Profile',
    shortLabel: 'Profile',
    description: 'Your student profile, editable AI context, privacy controls, and data export',
    quickPrompt: 'Help me write an authentic, concise student profile bio.',
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    shortLabel: '3D Portfolio',
    description: '3D interactive showcase of your projects, achievements, earnings, skills, and personal identity',
    quickPrompt: 'Help me craft a standout 3D portfolio presentation of my projects, achievements, and skills.',
  },
];

export function normalizeWorkspaceSection(section: WorkspaceSection): EcosystemSection {
  switch (section) {
    case 'dashboard':
      return 'home';
    case 'ai-engine':
    case 'voice-ai':
    case 'voice-studio':
      return 'ai';
    case 'library':
      return 'learning';
    case 'mindlink':
    case 'communities':
      return 'connections';
    case 'opportunities':
    case 'action-agent':
    case 'career':
    case 'mentorship':
    case 'mentors':
      return 'discover';
    case 'skills':
    case 'innovation':
    case 'business':
    case 'creative':
    case 'studio':
      return 'create';
    case 'services':
      return 'marketplace';
    case 'admin':
      return 'profile';
    default:
      return section;
  }
}

export function getNavItemById(id: EcosystemSection): NavItemConfig {
  return ECOSYSTEM_NAV_ITEMS.find((item) => item.id === id) ?? ECOSYSTEM_NAV_ITEMS[0];
}

// --- Customizable Home Dashboard Widgets (Section 4) ---
export type HomeWidgetId =
  | 'aiShortcut'
  | 'learningProgress'
  | 'upcomingDeadlines'
  | 'recommendedOpportunities'
  | 'recommendedConnections'
  | 'activeProjects'
  | 'recentActivities'
  | 'savedResources';

export interface HomeWidgetConfig {
  id: HomeWidgetId;
  label: string;
  enabled: boolean;
}

export const DEFAULT_HOME_WIDGETS: HomeWidgetConfig[] = [
  { id: 'aiShortcut', label: 'AI Assistant Shortcut', enabled: true },
  { id: 'learningProgress', label: 'Learning Progress', enabled: true },
  { id: 'upcomingDeadlines', label: 'Upcoming Exams & Deadlines', enabled: true },
  { id: 'recommendedOpportunities', label: 'Recommended Opportunities', enabled: true },
  { id: 'recommendedConnections', label: 'Recommended Connections', enabled: true },
  { id: 'activeProjects', label: 'Active Projects', enabled: true },
  { id: 'recentActivities', label: 'Recent Activities', enabled: false },
  { id: 'savedResources', label: 'Saved Resources', enabled: false },
];

export function toggleHomeWidget(
  widgets: HomeWidgetConfig[],
  id: HomeWidgetId
): HomeWidgetConfig[] {
  return widgets.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w));
}

// --- 8-Step Guided Startup Builder (Section 13) ---
export interface StartupStepSpec {
  stepNumber: number;
  key: string;
  title: string;
  shortTitle: string;
  promptHint: string;
  placeholder: string;
  checklist: string[];
}

export const STARTUP_STEPS: StartupStepSpec[] = [
  {
    stepNumber: 1,
    key: 'idea',
    title: '1. Idea',
    shortTitle: 'Idea',
    promptHint: 'Define the real problem you noticed, who faces it, and your core solution.',
    placeholder: 'Problem statement, target student/customer segment, and simple 1-sentence value proposition...',
    checklist: ['Clear real-world problem statement', 'Specific target audience identified', 'Simple value proposition'],
  },
  {
    stepNumber: 2,
    key: 'research',
    title: '2. Research',
    shortTitle: 'Research',
    promptHint: 'Document interviews, existing alternatives, and evidence that people actually want this.',
    placeholder: 'What existing solutions do users rely on today? What did at least 5 real people say when asked?',
    checklist: ['Reviewed 3+ existing alternatives', 'Collected real feedback from potential users', 'Listed key assumptions to test'],
  },
  {
    stepNumber: 3,
    key: 'businessDesign',
    title: '3. Business Design',
    shortTitle: 'Design',
    promptHint: 'Map how your idea sustains itself: costs, pricing hypothesis, and fair value exchange.',
    placeholder: 'Expected costs (tools, materials, printing), realistic pricing hypothesis, and distribution channel...',
    checklist: ['Estimated startup & monthly costs', 'Pricing hypothesis documented', 'Identified first customer channel'],
  },
  {
    stepNumber: 4,
    key: 'team',
    title: '4. Team',
    shortTitle: 'Team',
    promptHint: 'List roles needed, clear responsibilities, and fair contribution attribution.',
    placeholder: 'Founder roles (product, tech, design, outreach), advisor/mentor needs, and collaboration agreement...',
    checklist: ['Defined roles & responsibilities', 'Agreed on contribution attribution', 'Identified mentor or parent/guardian advisor if under 18'],
  },
  {
    stepNumber: 5,
    key: 'prototype',
    title: '5. Prototype',
    shortTitle: 'Prototype',
    promptHint: 'Build the smallest testable version (mockup, clickable demo, sample batch, or pilot service).',
    placeholder: 'Describe your Minimum Viable Prototype (MVP) and what metric proves users find it useful...',
    checklist: ['Scoped smallest testable MVP', 'Tested prototype with real users', 'Logged top 3 improvements from testing'],
  },
  {
    stepNumber: 6,
    key: 'branding',
    title: '6. Branding',
    shortTitle: 'Branding',
    promptHint: 'Craft a clear name, honest positioning, visual identity, and pitch summary.',
    placeholder: 'Project name, tagline, core visual style, and 60-second pitch summary...',
    checklist: ['Checked name uniqueness & clarity', 'Created clean tagline & pitch summary', 'Prepared visual or landing page draft'],
  },
  {
    stepNumber: 7,
    key: 'launch',
    title: '7. Launch',
    shortTitle: 'Launch',
    promptHint: 'Plan a safe, focused initial release to your first 10–50 early adopters.',
    placeholder: 'Launch date, target first 20 users, feedback form, and support contact...',
    checklist: ['Prepared clear launch announcement', 'Verified local legal / guardian requirements', 'Set up feedback collection'],
  },
  {
    stepNumber: 8,
    key: 'operations',
    title: '8. Operations',
    shortTitle: 'Operations',
    promptHint: 'Outline weekly execution rhythm, quality control, budgeting, and honest customer support.',
    placeholder: 'Weekly review cadence, delivery/fulfillment workflow, basic bookkeeping, and risk checklist...',
    checklist: ['Weekly metrics & task rhythm', 'Basic expense/income log', 'Customer support & refund/dispute policy'],
  },
];

export type StartupDraftMap = Record<string, { notes: string; completedChecks: string[] }>;

export function computeStartupCompletionPct(drafts: StartupDraftMap): number {
  const totalSteps = STARTUP_STEPS.length;
  if (totalSteps === 0) return 0;
  let score = 0;
  for (const step of STARTUP_STEPS) {
    const entry = drafts[step.key];
    if (!entry) continue;
    const hasNotes = entry.notes.trim().length >= 15;
    const checkRatio =
      step.checklist.length > 0
        ? Math.min(1, entry.completedChecks.length / step.checklist.length)
        : 0;
    score += (hasNotes ? 0.5 : 0) + checkRatio * 0.5;
  }
  return Math.round((score / totalSteps) * 100);
}

// --- Study Planner & Level Adaptation (Sections 5 & 6) ---
export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
}

export function computeStudyProgress(tasks: StudyTask[]): {
  total: number;
  completed: number;
  remaining: number;
  percent: number;
} {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const remaining = total - completed;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { total, completed, remaining, percent };
}

export function adaptPromptForEducationLevel(
  question: string,
  level: 'beginner' | 'intermediate' | 'advanced'
): string {
  const cleanQ = question.trim();
  if (!cleanQ) return '';
  if (level === 'beginner') {
    return `${cleanQ}\n\n[Student Level: Beginner — explain with simple language, everyday analogies, and clear step-by-step reasoning.]`;
  }
  if (level === 'advanced') {
    return `${cleanQ}\n\n[Student Level: Advanced — provide rigorous technical depth, formal proofs or citations where applicable, and edge cases.]`;
  }
  return `${cleanQ}\n\n[Student Level: Intermediate — explain concepts clearly with structured examples and a quick check-your-understanding question.]`;
}

// --- Privacy-Safe Search Sanitizer (Section 20 & 22) ---
export interface RawSearchUser {
  uid: string;
  fullName: string;
  username: string;
  country?: string;
  learningLevel?: string;
  interests?: string[];
  email?: string;
  phoneNumber?: string | null;
  guardianEmail?: string | null;
}

export interface SafeSearchUser {
  uid: string;
  fullName: string;
  username: string;
  country: string;
  learningLevel: string;
  interests: string[];
}

export function sanitizePublicSearchUsers(users: RawSearchUser[]): SafeSearchUser[] {
  return users.map((u) => ({
    uid: u.uid,
    fullName: u.fullName,
    username: u.username,
    country: u.country ?? '',
    learningLevel: u.learningLevel ?? 'intermediate',
    interests: Array.isArray(u.interests) ? u.interests.slice(0, 6) : [],
  }));
}
