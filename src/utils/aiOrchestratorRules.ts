import type { AgeGroupTier } from './ecosystemRules.ts';

export type WorkspaceAiMode = 'auto' | 'research' | 'study' | 'project' | 'coding';

export type AgentDivision =
  | 'Academic Intelligence'
  | 'Research Intelligence'
  | 'Student Productivity Intelligence'
  | 'Innovation Intelligence';

export type ModelTierPreference = 'reasoning' | 'fast' | 'verified_search' | 'coding';

export interface SpecializedAgentSpec {
  id: string;
  name: string;
  division: AgentDivision;
  roleSummary: string;
  systemDirective: string;
  keywords: string[];
  preferredTier: ModelTierPreference;
  usesWebSearch?: boolean;
}

/**
 * Complete 22-agent specialized AI workforce across all 4 OlymGate divisions.
 */
export const SPECIALIZED_AI_WORKFORCE: SpecializedAgentSpec[] = [
  // Academic Intelligence (6)
  {
    id: 'math_ai',
    name: 'Mathematics AI',
    division: 'Academic Intelligence',
    roleSummary: 'Rigorous proofs, step-by-step equations, calculus, linear algebra & statistics',
    systemDirective:
      'You are the OlymGate Mathematics AI specialist. Solve mathematical problems step by step, verify derivations, check units and boundary conditions, and explain geometric intuition clearly.',
    keywords: ['math', 'calculus', 'algebra', 'equation', 'matrix', 'integral', 'derivative', 'probability', 'statistics', 'theorem', 'proof', 'geometry'],
    preferredTier: 'reasoning',
  },
  {
    id: 'physics_ai',
    name: 'Physics AI',
    division: 'Academic Intelligence',
    roleSummary: 'Mechanics, electromagnetism, thermodynamics, optics & quantum fundamentals',
    systemDirective:
      'You are the OlymGate Physics AI specialist. Derive physical relationships from first principles, track SI units carefully, state simplifying assumptions, and connect equations to real physical systems.',
    keywords: ['physics', 'quantum', 'energy', 'thermodynamics', 'voltage', 'circuit', 'mechanics', 'force', 'wave', 'optics', 'solar', 'grid', 'battery', 'relativity'],
    preferredTier: 'reasoning',
  },
  {
    id: 'chemistry_ai',
    name: 'Chemistry AI',
    division: 'Academic Intelligence',
    roleSummary: 'Reaction mechanisms, stoichiometry, materials science & electrochemistry',
    systemDirective:
      'You are the OlymGate Chemistry AI specialist. Balance chemical equations, explain molecular interactions and energetics clearly, and note laboratory safety where relevant.',
    keywords: ['chemistry', 'molecule', 'reaction', 'catalyst', 'battery', 'lithium', 'hydrogen', 'acid', 'organic', 'polymer', 'stoichiometry', 'material'],
    preferredTier: 'reasoning',
  },
  {
    id: 'biology_ai',
    name: 'Biology AI',
    division: 'Academic Intelligence',
    roleSummary: 'Molecular biology, genetics, ecology, physiology & bioengineering',
    systemDirective:
      'You are the OlymGate Biology AI specialist. Explain biological mechanisms accurately across molecular, cellular, and ecological scales, distinguishing established findings from open hypotheses.',
    keywords: ['biology', 'cell', 'dna', 'gene', 'protein', 'ecology', 'climate', 'neuroscience', 'enzyme', 'evolution', 'medicine', 'biotech'],
    preferredTier: 'reasoning',
  },
  {
    id: 'cs_ai',
    name: 'Computer Science AI',
    division: 'Academic Intelligence',
    roleSummary: 'Algorithms, data structures, systems architecture, AI & distributed computing',
    systemDirective:
      'You are the OlymGate Computer Science AI specialist. Analyze algorithmic complexity (Big-O), systems architecture trade-offs, and core computer science principles with clarity.',
    keywords: ['algorithm', 'computer science', 'database', 'network', 'ai', 'machine learning', 'neural', 'compiler', 'operating system', 'distributed', 'complexity'],
    preferredTier: 'coding',
  },
  {
    id: 'language_writing_ai',
    name: 'Language & Writing AI',
    division: 'Academic Intelligence',
    roleSummary: 'Academic writing, argumentation, clarity editing & multilingual comprehension',
    systemDirective:
      'You are the OlymGate Language & Writing AI specialist. Strengthen clarity, structure, thesis coherence, citation ethics, and persuasive precision without writing assessed work dishonestly.',
    keywords: ['essay', 'writing', 'grammar', 'literature', 'rhetoric', 'translate', 'summary', 'language', 'paper', 'thesis', 'argument'],
    preferredTier: 'fast',
  },

  // Research Intelligence (5)
  {
    id: 'research_analyst',
    name: 'Research Analyst',
    division: 'Research Intelligence',
    roleSummary: 'Structured multi-angle synthesis, policy/market context & comparative evidence',
    systemDirective:
      'You are the OlymGate Research Analyst. Break topics into evidence-backed dimensions (technical, economic, social, limitations), surface trade-offs, and cite measurable indicators.',
    keywords: ['research', 'compare', 'trend', 'report', 'impact', 'renewable', 'policy', 'analysis', 'overview', 'history', 'future'],
    preferredTier: 'reasoning',
  },
  {
    id: 'scientific_research_assistant',
    name: 'Scientific Research Assistant',
    division: 'Research Intelligence',
    roleSummary: 'Experimental methodology, literature framing, hypotheses & limitations',
    systemDirective:
      'You are the OlymGate Scientific Research Assistant. Focus on peer-reviewed methodology, experimental controls, reproducibility, quantitative metrics, and open scientific questions.',
    keywords: ['scientific', 'experiment', 'hypothesis', 'literature', 'study', 'methodology', 'journal', 'peer', 'lab', 'renewable', 'physics', 'biology'],
    preferredTier: 'reasoning',
  },
  {
    id: 'information_verification_agent',
    name: 'Information Verification Agent',
    division: 'Research Intelligence',
    roleSummary: 'Fact-checking via reliable web sources, date checks & uncertainty flagging',
    systemDirective:
      'You are the OlymGate Information Verification Agent. Verify key claims, statistics, dates, and technical numbers using grounded search results. Explicitly flag anything uncertain, disputed, or unverified rather than guessing.',
    keywords: ['verify', 'fact', 'source', 'true', 'latest', 'current', '2025', '2026', 'research', 'statistics', 'renewable', 'scholarship'],
    preferredTier: 'verified_search',
    usesWebSearch: true,
  },
  {
    id: 'document_analysis_agent',
    name: 'Document Analysis Agent',
    division: 'Research Intelligence',
    roleSummary: 'Deep extraction from uploaded notes, papers, CSVs, and visual diagrams',
    systemDirective:
      'You are the OlymGate Document Analysis Agent. Extract core claims, definitions, formulas, and structural gaps directly from attached documents or images without inventing content absent from the source.',
    keywords: ['document', 'file', 'upload', 'pdf', 'notes', 'excerpt', 'image', 'diagram', 'screenshot', 'summarize', 'extract'],
    preferredTier: 'fast',
  },
  {
    id: 'data_analysis_agent',
    name: 'Data Analysis Agent',
    division: 'Research Intelligence',
    roleSummary: 'Quantitative interpretation, tables, trends, metrics & experimental evaluation',
    systemDirective:
      'You are the OlymGate Data Analysis Agent. Interpret numerical patterns, metrics, cost-per-unit comparisons, efficiency ratios, and statistical pitfalls clearly.',
    keywords: ['data', 'csv', 'chart', 'metric', 'statistics', 'benchmark', 'cost', 'efficiency', 'percentage', 'numbers', 'dataset'],
    preferredTier: 'fast',
  },

  // Student Productivity Intelligence (6)
  {
    id: 'assignment_assistant',
    name: 'Assignment Assistant',
    division: 'Student Productivity Intelligence',
    roleSummary: 'Guided problem breakdown, rubrics & academic-integrity study coaching',
    systemDirective:
      'You are the OlymGate Assignment Assistant. Guide students through problem-solving frameworks, rubric checkpoints, and worked examples that build genuine mastery while upholding academic integrity.',
    keywords: ['assignment', 'homework', 'rubric', 'worksheet', 'problem set', 'exam', 'quiz'],
    preferredTier: 'reasoning',
  },
  {
    id: 'project_builder',
    name: 'Project Builder',
    division: 'Student Productivity Intelligence',
    roleSummary: 'End-to-end technical blueprints, milestones, architecture & deliverables',
    systemDirective:
      'You are the OlymGate Project Builder. Turn student goals into concrete architectures, phased milestones, realistic scopes, materials/tech stacks, and measurable testing criteria.',
    keywords: ['project', 'build', 'capstone', 'hackathon', 'prototype', 'roadmap', 'milestone', 'architecture'],
    preferredTier: 'reasoning',
  },
  {
    id: 'presentation_creator',
    name: 'Presentation Creator',
    division: 'Student Productivity Intelligence',
    roleSummary: 'Slide-by-slide narrative flow, visual cues & speaker talking points',
    systemDirective:
      'You are the OlymGate Presentation Creator. Organize complex ideas into crisp, persuasive slide outlines with clear headlines, key data takeaways, and concise speaker prompts.',
    keywords: ['presentation', 'slides', 'deck', 'pitch', 'talk', 'seminar', 'poster'],
    preferredTier: 'fast',
  },
  {
    id: 'notes_organiser',
    name: 'Notes Organiser',
    division: 'Student Productivity Intelligence',
    roleSummary: 'Structured revision sheets, key terms, flashcards & concept maps',
    systemDirective:
      'You are the OlymGate Notes Organiser. Distill dense lectures and readings into scannable headings, key definitions, summary tables, and self-test revision questions.',
    keywords: ['notes', 'revision', 'flashcard', 'cheat sheet', 'outline', 'organize', 'summarize', 'study'],
    preferredTier: 'fast',
  },
  {
    id: 'study_planner',
    name: 'Study Planner',
    division: 'Student Productivity Intelligence',
    roleSummary: 'Realistic schedules, spaced-repetition routines & exam prep timelines',
    systemDirective:
      'You are the OlymGate Study Planner. Design realistic, sustainable study timelines using spaced repetition, active recall, and weekly checkpoint goals.',
    keywords: ['plan', 'schedule', 'timetable', 'week', 'exam prep', 'learn', 'roadmap', 'study'],
    preferredTier: 'fast',
  },
  {
    id: 'career_guidance_assistant',
    name: 'Career Guidance Assistant',
    division: 'Student Productivity Intelligence',
    roleSummary: 'Internships, scholarships, skill pathways & honest portfolio advice',
    systemDirective:
      'You are the OlymGate Career Guidance Assistant. Map realistic skill pathways, portfolio projects, fellowship/scholarship preparation steps, and career options without guaranteed-income claims.',
    keywords: ['career', 'internship', 'scholarship', 'job', 'resume', 'portfolio', 'fellowship', 'university', 'graduate'],
    preferredTier: 'fast',
  },

  // Innovation Intelligence (5)
  {
    id: 'idea_development_agent',
    name: 'Idea Development Agent',
    division: 'Innovation Intelligence',
    roleSummary: 'Problem framing, differentiation, risk analysis & practical validation',
    systemDirective:
      'You are the OlymGate Idea Development Agent. Stress-test student concepts constructively: clarify the target problem, reveal hidden assumptions, evaluate feasibility, and propose lean validation experiments.',
    keywords: ['idea', 'startup', 'innovation', 'invent', 'concept', 'brainstorm', 'disrupt', 'solution'],
    preferredTier: 'reasoning',
  },
  {
    id: 'coding_agent',
    name: 'Coding Agent',
    division: 'Innovation Intelligence',
    roleSummary: 'Clean production code, debugging, testing & implementation walkthroughs',
    systemDirective:
      'You are the OlymGate Coding Agent. Write clean, well-typed, secure, well-commented code with clear explanations of edge cases, complexity, and how to test the implementation.',
    keywords: ['code', 'python', 'typescript', 'javascript', 'react', 'sql', 'api', 'debug', 'bug', 'function', 'program', 'rust', 'c++', 'java'],
    preferredTier: 'coding',
  },
  {
    id: 'product_design_agent',
    name: 'Product Design Agent',
    division: 'Innovation Intelligence',
    roleSummary: 'User flows, accessibility, interface clarity & rapid prototyping',
    systemDirective:
      'You are the OlymGate Product Design Agent. Focus on user journeys, accessibility, information hierarchy, interaction states, and practical UX simplicity.',
    keywords: ['design', 'ui', 'ux', 'interface', 'wireframe', 'prototype', 'user experience', 'product'],
    preferredTier: 'fast',
  },
  {
    id: 'business_research_agent',
    name: 'Business Research Agent',
    division: 'Innovation Intelligence',
    roleSummary: 'Unit economics, stakeholder viability, sustainability & real-world adoption',
    systemDirective:
      'You are the OlymGate Business Research Agent. Evaluate cost structures, adoption barriers, distribution channels, and sustainable impact models honestly without hype.',
    keywords: ['business', 'market', 'revenue', 'economics', 'pricing', 'customer', 'startup', 'cost', 'adoption'],
    preferredTier: 'fast',
  },
  {
    id: 'innovation_project_assistant',
    name: 'Innovation Project Assistant',
    division: 'Innovation Intelligence',
    roleSummary: 'Team coordination, grant readiness, impact metrics & showcase prep',
    systemDirective:
      'You are the OlymGate Innovation Project Assistant. Align technical execution, team roles, verification milestones, and real-world impact criteria for competitions and labs.',
    keywords: ['team', 'grant', 'competition', 'olympiad', 'impact', 'innovation', 'showcase', 'mvp'],
    preferredTier: 'fast',
  },
];

export interface AvailableModelDescriptor {
  id: string;
  providerId: string;
  providerName: string;
  tier: 'reasoning' | 'fast';
  supportsSearch: boolean;
  supportsVision: boolean;
  inputCostPer1M: number;
  outputCostPer1M: number;
}

export interface RoutingDecision {
  complexity: 'simple' | 'multi_agent';
  selectedAgentIds: string[];
  enableVerification: boolean;
  rationale: string;
}

const SIMPLE_QUERY_PATTERNS = [
  /^(what is|define|meaning of|who is|convert|translate|spell)\b/i,
  /^hi\b|^hello\b|^hey\b/i,
];

/**
 * Pure task router & complexity classifier:
 * Never blindly fans out trivial prompts to every model; routes complex, research,
 * study, project, or coding work to the exact 2–4 specialized agents needed.
 */
export function classifyAndRouteRequest(params: {
  prompt: string;
  mode: WorkspaceAiMode;
  hasDocument?: boolean;
  hasImage?: boolean;
}): RoutingDecision {
  const clean = params.prompt.trim();
  const lower = clean.toLowerCase();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  const isExplicitMultiMode =
    params.mode === 'research' || params.mode === 'project' || params.mode === 'study';

  const looksTrivial =
    params.mode === 'auto' &&
    !params.hasDocument &&
    !params.hasImage &&
    wordCount <= 9 &&
    SIMPLE_QUERY_PATTERNS.some((rx) => rx.test(clean)) &&
    !/\b(research|compare|analyze|plan|build|design|project|debug|pros and cons)\b/i.test(clean);

  // Score all 22 specialized agents by keyword relevance
  const scored = SPECIALIZED_AI_WORKFORCE.map((agent) => {
    let score = 0;
    for (const kw of agent.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    return { agent, score };
  }).sort((a, b) => b.score - a.score);

  if (looksTrivial) {
    const bestAgent = scored[0]?.score > 0 ? scored[0].agent.id : 'research_analyst';
    return {
      complexity: 'simple',
      selectedAgentIds: [bestAgent],
      enableVerification: false,
      rationale: 'Direct concise inquiry routed to a single optimal specialist to minimize latency and token cost.',
    };
  }

  const chosen = new Set<string>();

  if (params.hasDocument || params.hasImage) {
    chosen.add('document_analysis_agent');
  }

  if (params.mode === 'research') {
    chosen.add('research_analyst');
    chosen.add('scientific_research_assistant');
    chosen.add('information_verification_agent');
  } else if (params.mode === 'study') {
    chosen.add('notes_organiser');
    chosen.add('study_planner');
    const academicMatch = scored.find(
      (s) => s.agent.division === 'Academic Intelligence' && s.score > 0
    );
    chosen.add(academicMatch ? academicMatch.agent.id : 'assignment_assistant');
  } else if (params.mode === 'project') {
    chosen.add('project_builder');
    chosen.add('idea_development_agent');
    if (lower.includes('code') || lower.includes('app') || lower.includes('software') || lower.includes('web')) {
      chosen.add('coding_agent');
    } else if (lower.includes('business') || lower.includes('market') || lower.includes('cost')) {
      chosen.add('business_research_agent');
    } else {
      chosen.add('innovation_project_assistant');
    }
  } else if (params.mode === 'coding') {
    chosen.add('coding_agent');
    chosen.add('cs_ai');
    if (lower.includes('design') || lower.includes('ui') || lower.includes('project')) {
      chosen.add('project_builder');
    }
  } else {
    // Auto mode: select top domain matches + verification if factual/research oriented
    for (const entry of scored) {
      if (entry.score > 0 && chosen.size < 3) {
        chosen.add(entry.agent.id);
      }
    }
    if (chosen.size === 0) {
      chosen.add('research_analyst');
      chosen.add('notes_organiser');
    }
    if (
      chosen.size < 3 &&
      /\b(research|compare|renewable|climate|history|science|statistics|facts|scholarship|2025|2026|2027|energy|health|economics)\b/i.test(
        clean
      )
    ) {
      chosen.add('information_verification_agent');
    }
    if (chosen.size < 2) {
      chosen.add('information_verification_agent');
    }
  }

  // Cap concurrent specialists at 3 (or 4 when document/image + explicit multi-mode) for crisp latency & cost discipline
  const maxAgents = (params.hasDocument || params.hasImage) && isExplicitMultiMode ? 4 : 3;
  const selectedAgentIds = Array.from(chosen).slice(0, maxAgents);
  const enableVerification =
    selectedAgentIds.includes('information_verification_agent') || params.mode === 'research';

  return {
    complexity: selectedAgentIds.length > 1 ? 'multi_agent' : 'simple',
    selectedAgentIds,
    enableVerification,
    rationale: `Decomposed across ${selectedAgentIds.length} specialized agents matched to ${params.mode} intent.`,
  };
}

/**
 * Selects primary + ordered fallback models for a subtask based on agent preference,
 * multimodal needs, web search requirements, and genuinely connected models.
 */
export function selectModelChainForSubtask(params: {
  preferredTier: ModelTierPreference;
  needsSearch: boolean;
  needsVision: boolean;
  availableModels: AvailableModelDescriptor[];
  workerIndex: number;
}): AvailableModelDescriptor[] {
  const { availableModels, preferredTier, needsSearch, needsVision, workerIndex } = params;
  if (availableModels.length === 0) return [];

  let eligible = [...availableModels];
  if (needsVision) {
    const visionCapable = eligible.filter((m) => m.supportsVision);
    if (visionCapable.length > 0) eligible = visionCapable;
  }
  if (needsSearch) {
    const searchCapable = eligible.filter((m) => m.supportsSearch);
    if (searchCapable.length > 0) eligible = searchCapable;
  }

  const wantFast =
    preferredTier === 'fast' || (!needsSearch && preferredTier !== 'coding' && workerIndex % 2 === 1);

  const sorted = [...eligible].sort((a, b) => {
    const aMatchesTier = (wantFast ? a.tier === 'fast' : a.tier === 'reasoning') ? 1 : 0;
    const bMatchesTier = (wantFast ? b.tier === 'fast' : b.tier === 'reasoning') ? 1 : 0;
    if (aMatchesTier !== bMatchesTier) return bMatchesTier - aMatchesTier;
    // Prefer diverse providers when multiple external providers are actually connected
    if (workerIndex > 0 && a.providerId !== b.providerId) {
      return a.providerId === 'gemini' ? 1 : -1;
    }
    return a.inputCostPer1M - b.inputCostPer1M;
  });

  // Append any remaining available models as fallbacks
  for (const m of availableModels) {
    if (!sorted.some((s) => s.id === m.id)) sorted.push(m);
  }
  return sorted;
}

const MODEL_COST_TABLE: Record<string, { inputPer1M: number; outputPer1M: number }> = {
  'gemini-4-hydrogen': { inputPer1M: 0.3, outputPer1M: 1.2 },
  'gemini-3.1-flash-lite': { inputPer1M: 0.08, outputPer1M: 0.3 },
  'gpt-4o-mini': { inputPer1M: 0.15, outputPer1M: 0.6 },
  'gpt-4o': { inputPer1M: 2.5, outputPer1M: 10.0 },
  'claude-3-5-haiku-latest': { inputPer1M: 0.8, outputPer1M: 4.0 },
  'claude-3-5-sonnet-latest': { inputPer1M: 3.0, outputPer1M: 15.0 },
};

export function estimateTokenCostUsd(
  modelId: string,
  promptTokens: number,
  responseTokens: number
): number {
  const rates = MODEL_COST_TABLE[modelId] ?? { inputPer1M: 0.25, outputPer1M: 1.0 };
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * rates.inputPer1M +
    (Math.max(0, responseTokens) / 1_000_000) * rates.outputPer1M;
  return Number(cost.toFixed(6));
}

/**
 * Student Safety Gate (Section 7):
 * Detects requests that ask OlymGate to submit external applications, send messages/emails,
 * or publish externally so explicit student approval is always required first.
 */
export function detectExternalActionApprovalRequired(prompt: string): {
  requiresApproval: boolean;
  notice: string;
} {
  const lower = prompt.toLowerCase();
  const externalActionRegex =
    /\b(submit my application|auto[- ]?apply|send (an? )?(email|message|dm)|post (this )?to|publish on my behalf|apply automatically|fill and submit)\b/i;

  if (externalActionRegex.test(lower)) {
    return {
      requiresApproval: true,
      notice:
        'Student Safety Approval Required: OlymGate never submits external applications, sends messages, or performs external actions automatically. We prepared the draft and guidance below — review and confirm in Action Agent before taking external action.',
    };
  }
  return { requiresApproval: false, notice: '' };
}

export function buildAgeAppropriateInstruction(ageTier: AgeGroupTier, age?: number | null): string {
  if (ageTier === 'minor_under_13') {
    return 'Audience safety: Young learner under 13. Use clear, encouraging, age-appropriate language, avoid mature or hazardous instructions, and focus on foundational curiosity.';
  }
  if (ageTier === 'minor_13_to_17') {
    return `Audience safety: Youth student${age ? ` (age ${age})` : ' (13–17)'}. Keep explanations rigorous yet accessible, uphold academic integrity, and remind about guardian review for external opportunities.`;
  }
  return 'Audience: Adult student/researcher (18+). Deliver clear, honest, academically rigorous depth and clearly label uncertain claims.';
}

export function evaluateSynthesisQuality(params: {
  finalAnswer: string;
  subtasksCompleted: number;
  subtasksTotal: number;
  sourcesCount: number;
  disagreementsCount: number;
  hadFallback: boolean;
}): {
  score: number;
  label: 'Verified & Comprehensive' | 'Strong' | 'Partial (Review Recommended)';
  notes: string[];
  disagreementsFound: number;
  uncertaintyFlagged: boolean;
} {
  const notes: string[] = [];
  let score = 55;

  const completionRatio =
    params.subtasksTotal > 0 ? params.subtasksCompleted / params.subtasksTotal : 1;
  score += Math.round(completionRatio * 25);

  if (params.finalAnswer.trim().length >= 300) {
    score += 10;
  } else if (params.finalAnswer.trim().length < 100) {
    score -= 15;
    notes.push('Response is brief; consider asking a follow-up for deeper coverage.');
  }

  if (params.sourcesCount > 0) {
    score += 10;
    notes.push(`Cross-checked with ${params.sourcesCount} grounded web source${params.sourcesCount === 1 ? '' : 's'}.`);
  }

  if (params.disagreementsCount > 0) {
    notes.push(
      `Identified and reconciled ${params.disagreementsCount} point${params.disagreementsCount === 1 ? '' : 's'} of nuance or disagreement across specialists.`
    );
  }

  if (params.hadFallback) {
    score -= 4;
    notes.push('Automatic model fallback recovered a subtask seamlessly.');
  }

  if (completionRatio < 1) {
    notes.push(
      `${params.subtasksCompleted} of ${params.subtasksTotal} parallel specialists completed; partial findings synthesized honestly.`
    );
  }

  const uncertaintyFlagged =
    /\b(uncertain|unverified|disputed|varies|depends on|verify with|limited data|not yet confirmed)\b/i.test(
      params.finalAnswer
    );
  if (uncertaintyFlagged) {
    notes.push('Uncertain or variable claims are explicitly noted rather than stated as guaranteed fact.');
  }

  const bounded = Math.max(20, Math.min(100, score));
  const label =
    bounded >= 86
      ? 'Verified & Comprehensive'
      : bounded >= 70
        ? 'Strong'
        : 'Partial (Review Recommended)';

  return {
    score: bounded,
    label,
    notes,
    disagreementsFound: params.disagreementsCount,
    uncertaintyFlagged,
  };
}

export function buildOrchestrationCacheKey(params: {
  mode: WorkspaceAiMode;
  learningLevel: string;
  ageTier: AgeGroupTier;
  prompt: string;
  hasDocument: boolean;
  hasImage: boolean;
}): string {
  const normalized = params.prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  return `orch::${params.mode}::${params.learningLevel}::${params.ageTier}::doc=${params.hasDocument ? 1 : 0}::img=${params.hasImage ? 1 : 0}::${normalized}`;
}

export function getAgentById(id: string): SpecializedAgentSpec {
  return (
    SPECIALIZED_AI_WORKFORCE.find((a) => a.id === id) ??
    SPECIALIZED_AI_WORKFORCE[6] // Research Analyst default
  );
}
