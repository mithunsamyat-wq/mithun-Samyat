/**
 * Pure domain logic for OlymGate Skills Arena:
 * 1. Educational Paper Trading & Risk-Management Simulator
 * 2. Global Leadership & Geopolitical Crisis Decision Engine
 * 3. Daily Student Responsibility Tasks & Real-Life Problem Solver
 */

export const SKILLS_ARENA_STORAGE_KEY = 'olymgate_skills_arena_v1';

// ============================================================================
// 1. PAPER TRADING SIMULATOR (Simulated Educational Markets Only)
// ============================================================================

export interface MarketAsset {
  symbol: string;
  name: string;
  category: 'Index' | 'Stock' | 'Crypto' | 'Commodity';
  price: number;
  openPrice: number;
  volatility: number;
  history: number[];
}

export interface PaperHolding {
  symbol: string;
  shares: number;
  avgCost: number;
}

export interface PaperTradeRecord {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  shares: number;
  price: number;
  total: number;
  timestamp: string;
}

export interface PaperPortfolio {
  cash: number;
  startingCash: number;
  holdings: Record<string, PaperHolding>;
  trades: PaperTradeRecord[];
}

export const INITIAL_MARKET_ASSETS: MarketAsset[] = [
  {
    symbol: 'NIFTY50',
    name: 'Nifty 50 Index (Sim)',
    category: 'Index',
    price: 24480,
    openPrice: 24350,
    volatility: 0.0045,
    history: [24190, 24235, 24210, 24280, 24315, 24350, 24395, 24370, 24420, 24455, 24440, 24480],
  },
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corp (Sim)',
    category: 'Stock',
    price: 138.4,
    openPrice: 135.8,
    volatility: 0.011,
    history: [131.2, 132.5, 133.1, 132.4, 134.8, 135.8, 136.4, 135.9, 137.2, 137.9, 137.5, 138.4],
  },
  {
    symbol: 'AAPL',
    name: 'Apple Inc (Sim)',
    category: 'Stock',
    price: 229.6,
    openPrice: 228.1,
    volatility: 0.0065,
    history: [226.4, 226.9, 227.5, 227.1, 227.8, 228.1, 228.4, 228.9, 228.6, 229.1, 229.3, 229.6],
  },
  {
    symbol: 'BTC',
    name: 'Bitcoin USD (Sim)',
    category: 'Crypto',
    price: 89450,
    openPrice: 88100,
    volatility: 0.014,
    history: [86800, 87100, 86950, 87400, 87900, 88100, 88450, 88200, 88750, 89100, 88900, 89450],
  },
  {
    symbol: 'GOLD',
    name: 'Gold Spot (Sim)',
    category: 'Commodity',
    price: 2685,
    openPrice: 2672,
    volatility: 0.0038,
    history: [2658, 2661, 2664, 2662, 2668, 2672, 2675, 2673, 2678, 2680, 2682, 2685],
  },
];

export function createInitialPortfolio(startingCash = 10000): PaperPortfolio {
  return {
    cash: startingCash,
    startingCash,
    holdings: {},
    trades: [],
  };
}

/**
 * Deterministic-friendly market tick step (accepts randomFactor in [-1, 1] for unit testing).
 */
export function advanceMarketTick(
  assets: MarketAsset[],
  randomFn: () => number = () => Math.random() * 2 - 1
): MarketAsset[] {
  return assets.map((asset) => {
    const deltaPct = randomFn() * asset.volatility;
    const rawNext = asset.price * (1 + deltaPct);
    const nextPrice =
      asset.price >= 1000
        ? Math.max(10, Math.round(rawNext * 10) / 10)
        : Math.max(1, Math.round(rawNext * 100) / 100);
    const history = [...asset.history.slice(-23), nextPrice];
    return {
      ...asset,
      price: nextPrice,
      history,
    };
  });
}

export function executePaperOrder(params: {
  portfolio: PaperPortfolio;
  symbol: string;
  side: 'buy' | 'sell';
  shares: number;
  price: number;
  nowIso?: string;
}): { ok: boolean; error?: string; portfolio: PaperPortfolio } {
  const { portfolio, symbol, side, price } = params;
  const shares = Math.round(params.shares * 10000) / 10000;
  if (!Number.isFinite(shares) || shares <= 0) {
    return { ok: false, error: 'Enter a valid quantity greater than zero.', portfolio };
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, error: 'Invalid market price.', portfolio };
  }

  const total = Math.round(shares * price * 100) / 100;
  const existing = portfolio.holdings[symbol];

  if (side === 'buy') {
    if (total > portfolio.cash + 0.001) {
      return {
        ok: false,
        error: `Insufficient paper cash. Need $${total.toLocaleString()} (available $${portfolio.cash.toLocaleString()}).`,
        portfolio,
      };
    }
    const prevShares = existing?.shares ?? 0;
    const prevCost = prevShares * (existing?.avgCost ?? 0);
    const newShares = Math.round((prevShares + shares) * 10000) / 10000;
    const newAvgCost = Math.round(((prevCost + total) / newShares) * 100) / 100;

    const trade: PaperTradeRecord = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol,
      side: 'buy',
      shares,
      price,
      total,
      timestamp: params.nowIso ?? new Date().toISOString(),
    };

    return {
      ok: true,
      portfolio: {
        ...portfolio,
        cash: Math.max(0, Math.round((portfolio.cash - total) * 100) / 100),
        holdings: {
          ...portfolio.holdings,
          [symbol]: { symbol, shares: newShares, avgCost: newAvgCost },
        },
        trades: [trade, ...portfolio.trades].slice(0, 25),
      },
    };
  }

  // Sell order
  if (!existing || existing.shares < shares - 0.0001) {
    return {
      ok: false,
      error: `You hold ${existing?.shares ?? 0} units of ${symbol}. Reduce sell quantity.`,
      portfolio,
    };
  }

  const remainingShares = Math.round((existing.shares - shares) * 10000) / 10000;
  const nextHoldings = { ...portfolio.holdings };
  if (remainingShares <= 0.0001) {
    delete nextHoldings[symbol];
  } else {
    nextHoldings[symbol] = { ...existing, shares: remainingShares };
  }

  const trade: PaperTradeRecord = {
    id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol,
    side: 'sell',
    shares,
    price,
    total,
    timestamp: params.nowIso ?? new Date().toISOString(),
  };

  return {
    ok: true,
    portfolio: {
      ...portfolio,
      cash: Math.round((portfolio.cash + total) * 100) / 100,
      holdings: nextHoldings,
      trades: [trade, ...portfolio.trades].slice(0, 25),
    },
  };
}

export function computePortfolioSummary(
  portfolio: PaperPortfolio,
  assets: MarketAsset[]
): {
  cash: number;
  holdingsValue: number;
  totalEquity: number;
  totalPnl: number;
  totalPnlPct: number;
} {
  const priceMap = new Map(assets.map((a) => [a.symbol, a.price]));
  let holdingsValue = 0;
  for (const h of Object.values(portfolio.holdings)) {
    const px = priceMap.get(h.symbol) ?? h.avgCost;
    holdingsValue += h.shares * px;
  }
  holdingsValue = Math.round(holdingsValue * 100) / 100;
  const totalEquity = Math.round((portfolio.cash + holdingsValue) * 100) / 100;
  const totalPnl = Math.round((totalEquity - portfolio.startingCash) * 100) / 100;
  const totalPnlPct =
    portfolio.startingCash > 0
      ? Math.round((totalPnl / portfolio.startingCash) * 10000) / 100
      : 0;
  return {
    cash: portfolio.cash,
    holdingsValue,
    totalEquity,
    totalPnl,
    totalPnlPct,
  };
}

export const TRADING_SKILL_LESSONS = [
  {
    id: 'risk-rule',
    title: 'The 1%–2% Risk Rule',
    summary: 'Never risk more than 1%–2% of your capital on a single trade so one bad call never wipes you out.',
  },
  {
    id: 'stop-loss',
    title: 'Define Stop-Loss Before Entry',
    summary: 'Always decide your exit price before buying. Discipline beats emotion when markets move fast.',
  },
  {
    id: 'diversify',
    title: 'Diversify Across Asset Classes',
    summary: 'Balancing broad indices, tech stocks, and defensive assets like Gold smooths volatility over time.',
  },
];

// ============================================================================
// 2. GLOBAL LEADERSHIP & GEOPOLITICAL CRISIS SIMULATOR
// ============================================================================

export interface LeadershipMetrics {
  diplomacy: number;
  economy: number;
  humanitarian: number;
  stability: number;
}

export interface CrisisOption {
  id: string;
  label: string;
  detail: string;
  delta: LeadershipMetrics;
  outcome: string;
}

export interface CrisisStage {
  stageNumber: number;
  headline: string;
  briefing: string;
  options: CrisisOption[];
}

export interface LeadershipScenario {
  id: string;
  title: string;
  roleTitle: string;
  category: string;
  summary: string;
  initialMetrics: LeadershipMetrics;
  stages: CrisisStage[];
}

export const LEADERSHIP_SCENARIOS: LeadershipScenario[] = [
  {
    id: 'geopolitical-conflict',
    title: 'Major Geopolitical Conflict (Russia–Ukraine Crisis)',
    roleTitle: 'President of the United States',
    category: 'Geopolitics & Diplomacy',
    summary:
      'Step into the Oval Office during an active European conflict. Balance deterrence, international diplomacy, humanitarian protection, and global energy/food stability.',
    initialMetrics: { diplomacy: 60, economy: 62, humanitarian: 58, stability: 55 },
    stages: [
      {
        stageNumber: 1,
        headline: 'Stage 1: Immediate 72-Hour Response',
        briefing:
          'Allies are requesting urgent coordination as civilian infrastructure is threatened and global energy prices spike 18% overnight.',
        options: [
          {
            id: 'coalition-sanctions',
            label: 'Build Allied Coalition + Targeted Sanctions & Humanitarian Airlift',
            detail: 'Coordinate NATO, EU, and neutral partners on economic leverage while funding medical & refugee relief.',
            delta: { diplomacy: 14, economy: -4, humanitarian: 16, stability: 10 },
            outcome: 'Allies unite behind a coordinated diplomatic front and civilian aid corridors open within 48 hours.',
          },
          {
            id: 'direct-escalation',
            label: 'Unilateral Rapid Military Escalation Without Summit',
            detail: 'Move aggressively without waiting for allied consensus.',
            delta: { diplomacy: -18, economy: -12, humanitarian: -10, stability: -16 },
            outcome: 'Escalation fears rattle global markets and fracture diplomatic channels needed for de-escalation.',
          },
          {
            id: 'backchannel-freeze',
            label: 'Immediate Bilateral Ceasefire Summit + Grain Corridor Deal',
            detail: 'Convene emergency neutral mediators to protect global food exports and negotiate a temporary truce.',
            delta: { diplomacy: 16, economy: 8, humanitarian: 12, stability: 8 },
            outcome: 'Neutral nations back the food-security corridor, easing inflation across developing economies.',
          },
        ],
      },
      {
        stageNumber: 2,
        headline: 'Stage 2: Global Energy & Inflation Shock',
        briefing:
          'Winter is approaching. Citizens face higher fuel and grocery bills while allies need resilient energy supplies.',
        options: [
          {
            id: 'clean-grid-sprint',
            label: 'Strategic Reserve Release + Accelerated Clean Energy Pact',
            detail: 'Stabilize short-term fuel prices while investing heavily in solar, nuclear, and grid resilience.',
            delta: { diplomacy: 8, economy: 14, humanitarian: 6, stability: 12 },
            outcome: 'Fuel prices cool down and long-term energy independence strengthens across partner nations.',
          },
          {
            id: 'export-ban',
            label: 'Restrict Domestic Energy Exports Completely',
            detail: 'Keep all supply strictly inside domestic borders.',
            delta: { diplomacy: -14, economy: 6, humanitarian: -6, stability: -4 },
            outcome: 'Domestic gas prices dip slightly, but European allies face severe winter shortages and trust drops.',
          },
          {
            id: 'targeted-relief',
            label: 'Targeted Household Relief + Diplomatic Price Cap',
            detail: 'Protect low-income families while negotiating supply agreements with global producers.',
            delta: { diplomacy: 10, economy: 10, humanitarian: 12, stability: 8 },
            outcome: 'Vulnerable families are cushioned from inflation while diplomatic unity holds firm.',
          },
        ],
      },
      {
        stageNumber: 3,
        headline: 'Stage 3: Long-Term Peace & Reconstruction Architecture',
        briefing:
          'Negotiators from 30 countries arrive for a peace framework summit. Your final policy sets the next decade of stability.',
        options: [
          {
            id: 'marshall-reconstruct',
            label: 'Verified Security Guarantees + International Reconstruction Fund',
            detail: 'Pair enforceable ceasefire monitoring with rebuilding schools, hospitals, and power grids.',
            delta: { diplomacy: 14, economy: 10, humanitarian: 16, stability: 16 },
            outcome: 'A durable peace architecture takes root, inspiring global confidence and economic recovery.',
          },
          {
            id: 'status-quo-stall',
            label: 'Indefinite Frozen Conflict Without Reconstruction Plan',
            detail: 'Maintain stalemate with minimal diplomatic engagement.',
            delta: { diplomacy: -6, economy: -4, humanitarian: -8, stability: -6 },
            outcome: 'Uncertainty drags on for years, weighing on displaced families and global trade.',
          },
          {
            id: 'regional-trade-pact',
            label: 'Neutrality Verification + Open Black Sea & Regional Trade Compact',
            detail: 'Tie phased economic normalization to independently verified de-escalation milestones.',
            delta: { diplomacy: 12, economy: 14, humanitarian: 10, stability: 12 },
            outcome: 'Trade lanes reopen steadily and milestone-based verification builds lasting accountability.',
          },
        ],
      },
    ],
  },
  {
    id: 'climate-grid-emergency',
    title: 'National Heatwave & Clean-Grid Crisis',
    roleTitle: 'Chief National Infrastructure Leader',
    category: 'Climate & Engineering',
    summary:
      'Record 47°C temperatures strain water reserves and city power grids. Lead rapid emergency engineering without leaving rural communities behind.',
    initialMetrics: { diplomacy: 64, economy: 60, humanitarian: 60, stability: 58 },
    stages: [
      {
        stageNumber: 1,
        headline: 'Stage 1: Peak Power Blackout Prevention',
        briefing: 'Hospital backup generators are running low across three metro regions during peak afternoon demand.',
        options: [
          {
            id: 'microgrid-priority',
            label: 'Activate Hospital Microgrids + Smart Industrial Load Shifting',
            detail: 'Prioritize medical facilities and pay factories to shift heavy power loads to midnight hours.',
            delta: { diplomacy: 8, economy: 8, humanitarian: 18, stability: 14 },
            outcome: 'Zero hospital outages occur and grid frequency stabilizes within 6 hours.',
          },
          {
            id: 'rolling-cuts',
            label: 'Unannounced Citywide Rolling Blackouts',
            detail: 'Cut residential neighborhoods abruptly to save transmission lines.',
            delta: { diplomacy: -6, economy: -8, humanitarian: -14, stability: -12 },
            outcome: 'Grid hardware survives, but public anger surges and heat-stroke emergencies rise.',
          },
        ],
      },
      {
        stageNumber: 2,
        headline: 'Stage 2: Long-Term Water & Solar Resilience',
        briefing: 'You have budget approval for one flagship 5-year resilience initiative.',
        options: [
          {
            id: 'rooftop-water',
            label: 'National Rooftop Solar + Urban Cooling & Rainwater Mandate',
            detail: 'Empower every college, apartment, and village to generate solar power and harvest monsoon rain.',
            delta: { diplomacy: 12, economy: 14, humanitarian: 14, stability: 14 },
            outcome: 'Cities cool by 2°C, electricity bills drop, and thousands of green-tech jobs open for students.',
          },
          {
            id: 'short-term-coal',
            label: 'Expand Emergency Fossil Plants Only',
            detail: 'Focus exclusively on legacy thermal generators.',
            delta: { diplomacy: -10, economy: 4, humanitarian: -6, stability: 2 },
            outcome: 'Power returns briefly, but air quality worsens and long-term heat risks intensify.',
          },
        ],
      },
    ],
  },
];

export function applyLeadershipDelta(
  current: LeadershipMetrics,
  delta: LeadershipMetrics
): LeadershipMetrics {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return {
    diplomacy: clamp(current.diplomacy + delta.diplomacy),
    economy: clamp(current.economy + delta.economy),
    humanitarian: clamp(current.humanitarian + delta.humanitarian),
    stability: clamp(current.stability + delta.stability),
  };
}

export function evaluateLeadershipResult(metrics: LeadershipMetrics): {
  overallScore: number;
  archetype: string;
  feedback: string;
} {
  const overallScore = Math.round(
    (metrics.diplomacy + metrics.economy + metrics.humanitarian + metrics.stability) / 4
  );
  if (overallScore >= 82) {
    return {
      overallScore,
      archetype: 'Visionary Statesperson',
      feedback:
        'You balanced human protection, global alliances, and long-term economic stability with calm strategic discipline.',
    };
  }
  if (overallScore >= 68) {
    return {
      overallScore,
      archetype: 'Strategic Stabilizer',
      feedback:
        'Strong practical leadership under pressure. You protected core systems while keeping negotiation channels open.',
    };
  }
  return {
    overallScore,
    archetype: 'High-Risk Challenger',
    feedback:
      'Bold moves created significant friction. Review how coalition diplomacy and civilian resilience reinforce stability.',
  };
}

// ============================================================================
// 3. DAILY STUDENT RESPONSIBILITY TASKS & REAL-LIFE PROBLEM SOLVER
// ============================================================================

export interface DailyResponsibilityTask {
  id: string;
  title: string;
  category: 'Focus' | 'Finance' | 'Leadership' | 'Health';
  xp: number;
  completed: boolean;
}

export const DEFAULT_DAILY_TASKS: DailyResponsibilityTask[] = [
  {
    id: 'task-deep-work',
    title: 'Complete one 25-minute phone-free deep study block',
    category: 'Focus',
    xp: 35,
    completed: false,
  },
  {
    id: 'task-budget',
    title: 'Log today’s expenses & review one market/finance concept',
    category: 'Finance',
    xp: 25,
    completed: false,
  },
  {
    id: 'task-help-peer',
    title: 'Help a classmate or family member solve one real problem',
    category: 'Leadership',
    xp: 40,
    completed: false,
  },
  {
    id: 'task-news-verify',
    title: 'Read 1 global headline and verify it from 2 independent sources',
    category: 'Leadership',
    xp: 30,
    completed: false,
  },
  {
    id: 'task-sleep',
    title: 'Put screens away 30 minutes before sleep tonight',
    category: 'Health',
    xp: 25,
    completed: false,
  },
];

export interface StudentProblemBlueprint {
  id: string;
  title: string;
  tag: string;
  steps: string[];
  aiCoachPrompt: string;
}

export const STUDENT_PROBLEM_BLUEPRINTS: StudentProblemBlueprint[] = [
  {
    id: 'exam-anxiety',
    title: 'Exam Stress & Blank-Out Fear',
    tag: 'Academics',
    steps: [
      'Switch from passive re-reading to 15-minute active recall quizzes on your weakest 2 chapters.',
      'Use 4-4-4 box breathing for 60 seconds before opening a practice paper to calm cortisol.',
      'Simulate real timed exam conditions once every 3 days so your brain treats exam hall pressure as familiar.',
    ],
    aiCoachPrompt:
      'I am feeling exam anxiety and need a calm, high-impact 7-day active recall revision plan. Ask me my subject and build the timetable.',
  },
  {
    id: 'procrastination',
    title: 'Phone Distraction & Procrastination',
    tag: 'Focus',
    steps: [
      'Apply the 2-Minute Launch Rule: open the notebook and solve just 1 small problem before judging your motivation.',
      'Place your phone in another room or grayscale mode and turn on OlymGate Focus Audio (Brown Noise / Lo-Fi).',
      'End every study block by writing the exact first line of tomorrow’s task so you never start cold.',
    ],
    aiCoachPrompt:
      'Help me break phone procrastination today. Design a practical 3-block Pomodoro routine with clear accountability milestones.',
  },
  {
    id: 'money-skills',
    title: 'Student Money & Smart Investing Basics',
    tag: 'Finance',
    steps: [
      'Follow the 50/30/20 student budget rule: essentials, learning/life, and savings/emergency buffer.',
      'Practice risk management in the Paper Trading simulator before ever putting real money in volatile markets.',
      'Learn compounding, index funds, and avoiding get-rich-quick traps early in college.',
    ],
    aiCoachPrompt:
      'Teach me practical student personal finance, budgeting, and safe long-term investing fundamentals step by step.',
  },
  {
    id: 'career-clarity',
    title: 'Career Confusion & Skill Roadmap',
    tag: 'Future',
    steps: [
      'Pick 1 high-demand core skill (AI engineering, product design, finance, biotech, or robotics) for a 90-day sprint.',
      'Build 2 real public portfolio projects instead of collecting passive certificates.',
      'Reach out to 3 seniors or mentors with one specific thoughtful question each week.',
    ],
    aiCoachPrompt:
      'I want clear career direction. Interview me with 4 quick questions about my strengths and build a 90-day skill & project roadmap.',
  },
];

export interface SkillsArenaSavedState {
  portfolio: PaperPortfolio;
  dailyTasks: DailyResponsibilityTask[];
  streakDays: number;
  completedScenarios: string[];
}

export function createDefaultSkillsArenaState(): SkillsArenaSavedState {
  return {
    portfolio: createInitialPortfolio(10000),
    dailyTasks: DEFAULT_DAILY_TASKS.map((t) => ({ ...t })),
    streakDays: 1,
    completedScenarios: [],
  };
}

export function parseSkillsArenaState(raw: string | null | undefined): SkillsArenaSavedState {
  if (!raw || typeof raw !== 'string') return createDefaultSkillsArenaState();
  try {
    const parsed = JSON.parse(raw) as Partial<SkillsArenaSavedState>;
    const fallback = createDefaultSkillsArenaState();
    return {
      portfolio:
        parsed.portfolio && typeof parsed.portfolio.cash === 'number'
          ? {
              cash: parsed.portfolio.cash,
              startingCash: parsed.portfolio.startingCash || 10000,
              holdings: parsed.portfolio.holdings || {},
              trades: Array.isArray(parsed.portfolio.trades) ? parsed.portfolio.trades.slice(0, 25) : [],
            }
          : fallback.portfolio,
      dailyTasks:
        Array.isArray(parsed.dailyTasks) && parsed.dailyTasks.length > 0
          ? parsed.dailyTasks
          : fallback.dailyTasks,
      streakDays:
        typeof parsed.streakDays === 'number' && parsed.streakDays >= 1
          ? Math.floor(parsed.streakDays)
          : 1,
      completedScenarios: Array.isArray(parsed.completedScenarios)
        ? parsed.completedScenarios.filter((s): s is string => typeof s === 'string')
        : [],
    };
  } catch {
    return createDefaultSkillsArenaState();
  }
}

export function computeDailyXpProgress(tasks: DailyResponsibilityTask[]): {
  earnedXp: number;
  totalXp: number;
  completedCount: number;
  totalCount: number;
  percent: number;
} {
  const totalCount = tasks.length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const totalXp = tasks.reduce((sum, t) => sum + t.xp, 0);
  const earnedXp = tasks.filter((t) => t.completed).reduce((sum, t) => sum + t.xp, 0);
  const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  return { earnedXp, totalXp, completedCount, totalCount, percent };
}
