import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  Globe2,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  INITIAL_MARKET_ASSETS,
  LEADERSHIP_SCENARIOS,
  SKILLS_ARENA_STORAGE_KEY,
  STUDENT_PROBLEM_BLUEPRINTS,
  TRADING_SKILL_LESSONS,
  advanceMarketTick,
  applyLeadershipDelta,
  computeDailyXpProgress,
  computePortfolioSummary,
  createInitialPortfolio,
  evaluateLeadershipResult,
  executePaperOrder,
  parseSkillsArenaState,
  type LeadershipMetrics,
  type MarketAsset,
  type SkillsArenaSavedState,
} from '../../utils/skillsArenaRules';

interface SkillsArenaViewProps {
  onAskAi: (prompt: string) => void;
}

type ArenaTab = 'trading' | 'leadership' | 'daily';

function renderPriceSparkline(history: number[], positive: boolean) {
  if (history.length < 2) return null;
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(0.0001, max - min);
  const width = 460;
  const height = 136;
  const padX = 8;
  const padY = 12;

  const points = history.map((v, i) => {
    const x = padX + (i / (history.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - min) / span) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const stroke = positive ? '#10b981' : '#f43f5e';
  const fillId = positive ? 'arenaChartGreen' : 'arenaChartRed';
  const areaPoints = `${padX},${height - padY} ${points.join(' ')} ${width - padX},${height - padY}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-36 overflow-visible"
      role="img"
      aria-label="Simulated price history chart"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${fillId})`} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
    </svg>
  );
}

export const SkillsArenaView: React.FC<SkillsArenaViewProps> = ({ onAskAi }) => {
  const [activeTab, setActiveTab] = useState<ArenaTab>('trading');
  const [arenaState, setArenaState] = useState<SkillsArenaSavedState>(() => {
    if (typeof window === 'undefined') return parseSkillsArenaState(null);
    try {
      return parseSkillsArenaState(localStorage.getItem(SKILLS_ARENA_STORAGE_KEY));
    } catch {
      return parseSkillsArenaState(null);
    }
  });

  // Persist Arena state locally
  useEffect(() => {
    try {
      localStorage.setItem(SKILLS_ARENA_STORAGE_KEY, JSON.stringify(arenaState));
    } catch {
      // ignore storage quota errors
    }
  }, [arenaState]);

  // 1. Paper Trading Simulator State
  const [assets, setAssets] = useState<MarketAsset[]>(() =>
    INITIAL_MARKET_ASSETS.map((a) => ({ ...a, history: [...a.history] }))
  );
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NVDA');
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [orderQty, setOrderQty] = useState<string>('2');
  const [tradeNotice, setTradeNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [liveTicksOn, setLiveTicksOn] = useState<boolean>(true);

  useEffect(() => {
    if (!liveTicksOn || activeTab !== 'trading') return;
    const timer = window.setInterval(() => {
      setAssets((prev) => advanceMarketTick(prev));
    }, 2600);
    return () => window.clearInterval(timer);
  }, [liveTicksOn, activeTab]);

  const activeAsset = useMemo(
    () => assets.find((a) => a.symbol === selectedSymbol) ?? assets[0],
    [assets, selectedSymbol]
  );

  const portfolioSummary = useMemo(
    () => computePortfolioSummary(arenaState.portfolio, assets),
    [arenaState.portfolio, assets]
  );

  const handlePlaceOrder = () => {
    const qty = Number(orderQty);
    const res = executePaperOrder({
      portfolio: arenaState.portfolio,
      symbol: activeAsset.symbol,
      side: orderSide,
      shares: qty,
      price: activeAsset.price,
    });
    if (!res.ok) {
      setTradeNotice({ kind: 'err', text: res.error || 'Order could not be placed.' });
      return;
    }
    setArenaState((prev) => ({ ...prev, portfolio: res.portfolio }));
    setTradeNotice({
      kind: 'ok',
      text: `${orderSide === 'buy' ? 'Bought' : 'Sold'} ${qty} ${activeAsset.symbol} at $${activeAsset.price.toLocaleString()} (Paper Trade)`,
    });
  };

  const handleResetPortfolio = () => {
    setArenaState((prev) => ({ ...prev, portfolio: createInitialPortfolio(10000) }));
    setTradeNotice({ kind: 'ok', text: 'Paper portfolio reset to $10,000 simulated cash.' });
  };

  // 2. Global Leadership & Crisis Simulator State
  const [scenarioId, setScenarioId] = useState<string>(LEADERSHIP_SCENARIOS[0].id);
  const activeScenario = useMemo(
    () => LEADERSHIP_SCENARIOS.find((s) => s.id === scenarioId) ?? LEADERSHIP_SCENARIOS[0],
    [scenarioId]
  );
  const [stageIdx, setStageIdx] = useState<number>(0);
  const [metrics, setMetrics] = useState<LeadershipMetrics>(() => ({
    ...LEADERSHIP_SCENARIOS[0].initialMetrics,
  }));
  const [decisionLog, setDecisionLog] = useState<Array<{ stage: string; choice: string; outcome: string }>>([]);

  const handleSelectScenario = (id: string) => {
    const found = LEADERSHIP_SCENARIOS.find((s) => s.id === id) ?? LEADERSHIP_SCENARIOS[0];
    setScenarioId(found.id);
    setStageIdx(0);
    setMetrics({ ...found.initialMetrics });
    setDecisionLog([]);
  };

  const handleCrisisChoice = (optionId: string) => {
    const currentStage = activeScenario.stages[stageIdx];
    if (!currentStage) return;
    const picked = currentStage.options.find((o) => o.id === optionId);
    if (!picked) return;

    const nextMetrics = applyLeadershipDelta(metrics, picked.delta);
    setMetrics(nextMetrics);
    setDecisionLog((prev) => [
      ...prev,
      { stage: currentStage.headline, choice: picked.label, outcome: picked.outcome },
    ]);

    const nextStage = stageIdx + 1;
    setStageIdx(nextStage);
    if (nextStage >= activeScenario.stages.length) {
      setArenaState((prev) => ({
        ...prev,
        completedScenarios: prev.completedScenarios.includes(activeScenario.id)
          ? prev.completedScenarios
          : [...prev.completedScenarios, activeScenario.id],
      }));
    }
  };

  const isScenarioDone = stageIdx >= activeScenario.stages.length;
  const leadershipEval = useMemo(() => evaluateLeadershipResult(metrics), [metrics]);

  // 3. Daily Student Responsibility Tasks & Problem Solver
  const [newTaskText, setNewTaskText] = useState('');
  const [expandedProblemId, setExpandedProblemId] = useState<string>(STUDENT_PROBLEM_BLUEPRINTS[0].id);

  const xpStats = useMemo(
    () => computeDailyXpProgress(arenaState.dailyTasks),
    [arenaState.dailyTasks]
  );

  const handleToggleTask = (taskId: string) => {
    setArenaState((prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.map((t) =>
        t.id === taskId ? { ...t, completed: !t.completed } : t
      ),
    }));
  };

  const handleAddDailyTask = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskText.trim();
    if (!cleaned) return;
    setArenaState((prev) => ({
      ...prev,
      dailyTasks: [
        ...prev.dailyTasks,
        {
          id: `custom-${Date.now()}`,
          title: cleaned.slice(0, 110),
          category: 'Leadership',
          xp: 30,
          completed: false,
        },
      ],
    }));
    setNewTaskText('');
  };

  const assetDeltaPct =
    activeAsset.openPrice > 0
      ? ((activeAsset.price - activeAsset.openPrice) / activeAsset.openPrice) * 100
      : 0;
  const assetPositive = assetDeltaPct >= 0;

  return (
    <div
      data-testid="skills-arena-view"
      className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--og-text-strong)]">
            Skills &amp; Life Arena
          </h1>
          <p className="mt-1 text-sm text-[var(--og-muted)] max-w-2xl">
            Practice real-world market discipline, test presidential leadership in global crises, and conquer daily student challenges.
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] self-start sm:self-auto">
          <button
            type="button"
            data-testid="arena-tab-trading"
            onClick={() => setActiveTab('trading')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'trading'
                ? 'bg-[var(--og-accent)] text-white'
                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Trading Lab</span>
          </button>
          <button
            type="button"
            data-testid="arena-tab-leadership"
            onClick={() => setActiveTab('leadership')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'leadership'
                ? 'bg-[var(--og-accent)] text-white'
                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>World Leader Sim</span>
          </button>
          <button
            type="button"
            data-testid="arena-tab-daily"
            onClick={() => setActiveTab('daily')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'daily'
                ? 'bg-[var(--og-accent)] text-white'
                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Daily &amp; Life Solver</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: EDUCATIONAL PAPER TRADING SIMULATOR                            */}
      {/* ===================================================================== */}
      {activeTab === 'trading' && (
        <div className="space-y-5">
          {/* Portfolio Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4">
              <p className="text-xs text-[var(--og-muted)]">Paper Equity (Simulated)</p>
              <p
                data-testid="arena-total-equity"
                className="mt-1 text-xl font-bold text-[var(--og-text-strong)] tabular-nums"
              >
                ${portfolioSummary.totalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4">
              <p className="text-xs text-[var(--og-muted)]">Available Paper Cash</p>
              <p className="mt-1 text-xl font-bold text-[var(--og-text-strong)] tabular-nums">
                ${portfolioSummary.cash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4">
              <p className="text-xs text-[var(--og-muted)]">Open Positions Value</p>
              <p className="mt-1 text-xl font-bold text-[var(--og-text-strong)] tabular-nums">
                ${portfolioSummary.holdingsValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4">
              <p className="text-xs text-[var(--og-muted)]">Simulated P&amp;L</p>
              <p
                className={`mt-1 text-xl font-bold tabular-nums ${
                  portfolioSummary.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {portfolioSummary.totalPnl >= 0 ? '+' : ''}
                ${portfolioSummary.totalPnl.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-xs font-semibold">
                  ({portfolioSummary.totalPnlPct >= 0 ? '+' : ''}
                  {portfolioSummary.totalPnlPct}%)
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Watchlist & Chart */}
            <div className="lg:col-span-2 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-[var(--og-text-strong)]">
                      {activeAsset.symbol}
                    </h2>
                    <span className="text-xs text-[var(--og-muted)]">{activeAsset.name}</span>
                  </div>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <span className="text-2xl font-bold text-[var(--og-text-strong)] tabular-nums">
                      ${activeAsset.price.toLocaleString()}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                        assetPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {assetPositive ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {assetPositive ? '+' : ''}
                      {assetDeltaPct.toFixed(2)}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLiveTicksOn((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
                  >
                    {liveTicksOn ? 'Pause Sim Feed' : 'Resume Sim Feed'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssets((prev) => advanceMarketTick(prev))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Next Tick</span>
                  </button>
                </div>
              </div>

              {/* Sparkline Chart */}
              <div className="rounded-xl bg-[var(--og-bg)]/60 border border-[var(--og-border)] p-3">
                {renderPriceSparkline(activeAsset.history, assetPositive)}
              </div>

              {/* Asset Switcher */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {assets.map((asset) => {
                  const pct = ((asset.price - asset.openPrice) / asset.openPrice) * 100;
                  const active = asset.symbol === activeAsset.symbol;
                  return (
                    <button
                      key={asset.symbol}
                      type="button"
                      data-testid={`arena-asset-${asset.symbol}`}
                      onClick={() => setSelectedSymbol(asset.symbol)}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                          : 'bg-[var(--og-bg)]/40 border-[var(--og-border)] hover:bg-[var(--og-surface-2)]/60'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--og-text-strong)]">{asset.symbol}</p>
                      <p className="text-xs text-[var(--og-text)] tabular-nums mt-0.5">
                        ${asset.price.toLocaleString()}
                      </p>
                      <p
                        className={`text-[11px] font-medium tabular-nums ${
                          pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pct >= 0 ? '+' : ''}
                        {pct.toFixed(2)}%
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Order Ticket */}
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                    Paper Trade Ticket
                  </h3>
                  <button
                    type="button"
                    onClick={handleResetPortfolio}
                    className="text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Reset $10k
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)]">
                  <button
                    type="button"
                    data-testid="arena-side-buy"
                    onClick={() => setOrderSide('buy')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      orderSide === 'buy'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    Buy {activeAsset.symbol}
                  </button>
                  <button
                    type="button"
                    data-testid="arena-side-sell"
                    onClick={() => setOrderSide('sell')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      orderSide === 'sell'
                        ? 'bg-rose-600 text-white'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    Sell {activeAsset.symbol}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--og-muted)]">
                    Quantity (units / fractional supported)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.5"
                    data-testid="arena-qty-input"
                    value={orderQty}
                    onChange={(e) => setOrderQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                  />
                  <p className="text-xs text-[var(--og-muted)]">
                    Estimated order:{' '}
                    <span className="font-semibold text-[var(--og-text-strong)] tabular-nums">
                      ${Math.max(0, (Number(orderQty) || 0) * activeAsset.price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  </p>
                  <p className="text-[11px] text-[var(--og-muted)]">
                    Holding: {arenaState.portfolio.holdings[activeAsset.symbol]?.shares ?? 0} {activeAsset.symbol}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="arena-place-order-btn"
                  onClick={handlePlaceOrder}
                  className={`w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer ${
                    orderSide === 'buy' ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {orderSide === 'buy' ? `Buy ${activeAsset.symbol} (Paper)` : `Sell ${activeAsset.symbol} (Paper)`}
                </button>

                {tradeNotice && (
                  <p
                    data-testid="arena-trade-notice"
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      tradeNotice.kind === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {tradeNotice.text}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  onAskAi(
                    `Teach me smart risk management and position sizing for trading ${activeAsset.name} (${activeAsset.symbol}) as a beginner student using a paper trading account.`
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs font-semibold text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Ask Omnaris for Trade Risk Lesson</span>
              </button>
            </div>
          </div>

          {/* Core Risk Lessons + Recent Trades */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {TRADING_SKILL_LESSONS.map((lesson) => (
              <div
                key={lesson.id}
                className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4 space-y-1.5"
              >
                <p className="text-xs font-semibold text-[var(--og-accent)]">{lesson.title}</p>
                <p className="text-xs text-[var(--og-muted)] leading-relaxed">{lesson.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: GLOBAL LEADERSHIP & CRISIS RESPONSIBILITY SIMULATOR            */}
      {/* ===================================================================== */}
      {activeTab === 'leadership' && (
        <div className="space-y-5">
          {/* Scenario Selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {LEADERSHIP_SCENARIOS.map((sc) => {
              const active = sc.id === activeScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  data-testid={`arena-scenario-${sc.id}`}
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                      : 'bg-[var(--og-surface)] border-[var(--og-border)] hover:bg-[var(--og-surface-2)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-accent)]">
                      {sc.roleTitle}
                    </span>
                    {arenaState.completedScenarios.includes(sc.id) && (
                      <span className="text-[11px] text-emerald-400 font-semibold">Completed</span>
                    )}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-[var(--og-text-strong)]">{sc.title}</h2>
                  <p className="mt-1 text-xs text-[var(--og-muted)] leading-relaxed">{sc.summary}</p>
                </button>
              );
            })}
          </div>

          {/* 4 Live Leadership Gauges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                { key: 'diplomacy', label: 'Diplomacy', value: metrics.diplomacy, bar: '#38bdf8' },
                { key: 'economy', label: 'Economy', value: metrics.economy, bar: '#f59e0b' },
                { key: 'humanitarian', label: 'Humanitarian', value: metrics.humanitarian, bar: '#10b981' },
                { key: 'stability', label: 'Global Stability', value: metrics.stability, bar: '#a855f7' },
              ] as const
            ).map((g) => (
              <div
                key={g.key}
                className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--og-muted)]">{g.label}</span>
                  <span className="text-sm font-bold text-[var(--og-text-strong)] tabular-nums">
                    {g.value}/100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--og-bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${g.value}%`, backgroundColor: g.bar }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Active Crisis Briefing OR Final Debrief */}
          {!isScenarioDone ? (
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-accent)]">
                  <Shield className="w-4 h-4" />
                  <span>
                    {activeScenario.stages[stageIdx].headline} · Step {stageIdx + 1} of{' '}
                    {activeScenario.stages.length}
                  </span>
                </div>
                <p className="text-sm sm:text-base text-[var(--og-text-strong)] leading-relaxed">
                  {activeScenario.stages[stageIdx].briefing}
                </p>
              </div>

              <div className="space-y-2.5">
                {activeScenario.stages[stageIdx].options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`arena-choice-${opt.id}`}
                    onClick={() => handleCrisisChoice(opt.id)}
                    className="w-full p-4 rounded-xl bg-[var(--og-bg)]/60 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-left transition-colors cursor-pointer space-y-1"
                  >
                    <p className="text-sm font-semibold text-[var(--og-text-strong)]">{opt.label}</p>
                    <p className="text-xs text-[var(--og-muted)]">{opt.detail}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              data-testid="arena-leadership-debrief"
              className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-accent)]/60 p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-accent)]">
                    Leadership Debrief
                  </p>
                  <h3 className="text-2xl font-bold text-[var(--og-text-strong)] mt-0.5">
                    {leadershipEval.archetype} · {leadershipEval.overallScore}/100
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectScenario(activeScenario.id)}
                    className="px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs font-semibold text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Replay Scenario
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAskAi(
                        `I completed the "${activeScenario.title}" leadership simulation as ${activeScenario.roleTitle} and earned ${leadershipEval.overallScore}/100 (${leadershipEval.archetype}). My choices were: ${decisionLog
                          .map((d) => d.choice)
                          .join(' -> ')}. Give me real-world historical lessons and leadership mentorship to sharpen my decision making.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--og-accent)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Debrief with Omnaris</span>
                  </button>
                </div>
              </div>
              <p className="text-sm text-[var(--og-text)] leading-relaxed">{leadershipEval.feedback}</p>
            </div>
          )}

          {/* Decision Impact Log */}
          {decisionLog.length > 0 && (
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                Situation Room Log
              </p>
              <div className="space-y-2.5">
                {decisionLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[var(--og-bg)]/50 border border-[var(--og-border)] space-y-1"
                  >
                    <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                      {entry.stage}: {entry.choice}
                    </p>
                    <p className="text-xs text-[var(--og-muted)]">{entry.outcome}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: DAILY STUDENT RESPONSIBILITY & REAL-LIFE PROBLEM SOLVER        */}
      {/* ===================================================================== */}
      {activeTab === 'daily' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Daily Responsibility Missions */}
          <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--og-text-strong)]">
                  Daily Responsibility Tasks
                </h2>
                <p className="text-xs text-[var(--og-muted)]">
                  Build real discipline one honest commitment per day
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs font-semibold text-[var(--og-text-strong)]">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span>{xpStats.earnedXp} / {xpStats.totalXp} XP</span>
              </div>
            </div>

            <div className="h-2 rounded-full bg-[var(--og-bg)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${xpStats.percent}%`, backgroundColor: 'var(--og-accent)' }}
              />
            </div>

            <div className="space-y-2">
              {arenaState.dailyTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  data-testid={`arena-task-${task.id}`}
                  onClick={() => handleToggleTask(task.id)}
                  className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    task.completed
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-[var(--og-bg)]/50 border-[var(--og-border)] hover:bg-[var(--og-surface-2)]'
                  }`}
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-[var(--og-muted)] shrink-0 mt-0.5" />
                  )}
                  <span className="flex-1 min-w-0">
                    <span
                      className={`block text-xs sm:text-sm font-medium ${
                        task.completed
                          ? 'line-through text-[var(--og-muted)]'
                          : 'text-[var(--og-text-strong)]'
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-[11px] text-[var(--og-muted)]">
                      {task.category} · +{task.xp} XP
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddDailyTask} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Add your own daily responsibility task..."
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--og-accent)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Everyday Student Problem Solver */}
          <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[var(--og-accent)]" />
              <div>
                <h2 className="text-base font-bold text-[var(--og-text-strong)]">
                  Student Real-Life Problem Solver
                </h2>
                <p className="text-xs text-[var(--og-muted)]">
                  Instant practical blueprints for everyday student pressure
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {STUDENT_PROBLEM_BLUEPRINTS.map((bp) => {
                const open = expandedProblemId === bp.id;
                return (
                  <div
                    key={bp.id}
                    className="rounded-xl bg-[var(--og-bg)]/50 border border-[var(--og-border)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedProblemId(open ? '' : bp.id)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--og-surface-2)]/60 cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[var(--og-text-strong)]">
                        {bp.title}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--og-accent)] shrink-0">
                        {bp.tag}
                      </span>
                    </button>
                    {open && (
                      <div className="px-4 pb-4 space-y-3 border-t border-[var(--og-border)] pt-3">
                        <ol className="space-y-2 text-xs text-[var(--og-text)] list-decimal pl-4">
                          {bp.steps.map((step, i) => (
                            <li key={i} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                        <button
                          type="button"
                          onClick={() => onAskAi(bp.aiCoachPrompt)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--og-accent)' }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Build My Personal Plan with Omnaris</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
