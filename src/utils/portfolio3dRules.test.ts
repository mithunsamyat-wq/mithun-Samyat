import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePortfolioSummary,
  formatUsdCompact,
  sanitizePortfolioPayload,
  type PortfolioEntryRecord,
} from './portfolio3dRules';

test('formatUsdCompact formats currency cleanly across scales', () => {
  assert.equal(formatUsdCompact(0), '$0');
  assert.equal(formatUsdCompact(850), '$850');
  assert.equal(formatUsdCompact(14500), '$14.5K');
  assert.equal(formatUsdCompact(2350000), '$2.35M');
});

test('sanitizePortfolioPayload validates titles, URLs, and amounts safely', () => {
  const badTitle = sanitizePortfolioPayload({ title: 'A' });
  assert.equal(badTitle.ok, false);

  const badUrl = sanitizePortfolioPayload({ title: 'My App', linkUrl: 'javascript:alert(1)' });
  assert.equal(badUrl.ok, false);

  const good = sanitizePortfolioPayload({
    entryType: 'earning',
    title: 'AI Freelance Sprint',
    amountUsd: 2400,
    linkUrl: 'https://olymgate.app/demo',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.data.amountUsd, 2400);
    assert.equal(good.data.accentHex, '#10b981');
  }
});

test('computePortfolioSummary aggregates earnings, projects, achievements, and 3D orbit items', () => {
  const entries: PortfolioEntryRecord[] = [
    {
      id: 1,
      userUid: 'u1',
      entryType: 'earning',
      title: 'Grant Award',
      subtitle: 'STEM Prize',
      description: 'Won national robotics challenge',
      amountUsd: 5000,
      metricLabel: '$5K',
      accentHex: '#10b981',
      linkUrl: null,
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 2,
      userUid: 'u1',
      entryType: 'project',
      title: 'Solar Drone',
      subtitle: 'Autonomous UAV',
      description: 'Long-range telemetry drone',
      amountUsd: 0,
      metricLabel: 'Prototype',
      accentHex: '#38bdf8',
      linkUrl: null,
      createdAt: '2026-12-02T00:00:00Z',
    },
  ];
  const stats = computePortfolioSummary(entries, [{ id: 9, title: 'Chip Sim', field: 'EE' }], ['Three.js']);
  assert.equal(stats.totalEarningsUsd, 5000);
  assert.equal(stats.projectCount, 2);
  assert.equal(stats.talentCount, 1);
  assert.equal(stats.orbitItems.length, 6); // 4 core KPI slabs + 2 entries
});
