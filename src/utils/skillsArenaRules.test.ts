import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_MARKET_ASSETS,
  LEADERSHIP_SCENARIOS,
  advanceMarketTick,
  applyLeadershipDelta,
  computeDailyXpProgress,
  computePortfolioSummary,
  createDefaultSkillsArenaState,
  createInitialPortfolio,
  evaluateLeadershipResult,
  executePaperOrder,
  parseSkillsArenaState,
} from './skillsArenaRules.ts';

test('executePaperOrder handles buy, sell, average cost, and cash guards cleanly', () => {
  const p0 = createInitialPortfolio(10000);
  const buyRes = executePaperOrder({
    portfolio: p0,
    symbol: 'NVDA',
    side: 'buy',
    shares: 10,
    price: 140,
  });
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.portfolio.cash, 8600);
  assert.equal(buyRes.portfolio.holdings.NVDA.shares, 10);
  assert.equal(buyRes.portfolio.holdings.NVDA.avgCost, 140);

  // Overspend rejected
  const badBuy = executePaperOrder({
    portfolio: buyRes.portfolio,
    symbol: 'BTC',
    side: 'buy',
    shares: 1,
    price: 90000,
  });
  assert.equal(badBuy.ok, false);

  // Sell partial at profit
  const sellRes = executePaperOrder({
    portfolio: buyRes.portfolio,
    symbol: 'NVDA',
    side: 'sell',
    shares: 4,
    price: 150,
  });
  assert.equal(sellRes.ok, true);
  assert.equal(sellRes.portfolio.cash, 9200);
  assert.equal(sellRes.portfolio.holdings.NVDA.shares, 6);

  const summary = computePortfolioSummary(sellRes.portfolio, [
    { ...INITIAL_MARKET_ASSETS[1], price: 150 },
  ]);
  assert.equal(summary.totalEquity, 10100);
  assert.equal(summary.totalPnl, 100);
});

test('advanceMarketTick moves prices deterministically and keeps history bounded', () => {
  const next = advanceMarketTick(INITIAL_MARKET_ASSETS, () => 0.5);
  assert.equal(next.length, INITIAL_MARKET_ASSETS.length);
  assert.ok(next[0].price > INITIAL_MARKET_ASSETS[0].price);
  assert.ok(next[0].history.length <= 24);
});

test('leadership simulator clamps metrics and evaluates strategic archetypes', () => {
  const scenario = LEADERSHIP_SCENARIOS[0];
  assert.equal(scenario.id, 'geopolitical-conflict');
  const after = applyLeadershipDelta(scenario.initialMetrics, {
    diplomacy: 30,
    economy: 25,
    humanitarian: 30,
    stability: 30,
  });
  assert.ok(after.diplomacy <= 100);
  const evalRes = evaluateLeadershipResult(after);
  assert.equal(evalRes.archetype, 'Visionary Statesperson');
  assert.ok(evalRes.overallScore >= 82);
});

test('parseSkillsArenaState and computeDailyXpProgress recover cleanly from corrupted storage', () => {
  const fallback = parseSkillsArenaState('{bad-json');
  assert.equal(fallback.portfolio.cash, 10000);
  assert.ok(fallback.dailyTasks.length >= 4);

  const state = createDefaultSkillsArenaState();
  state.dailyTasks[0].completed = true;
  const xp = computeDailyXpProgress(state.dailyTasks);
  assert.equal(xp.completedCount, 1);
  assert.equal(xp.earnedXp, state.dailyTasks[0].xp);
});
