/**
 * Pure domain helpers for the 3D Interactive Personal Portfolio Showcase.
 */

export type PortfolioEntryType = 'project' | 'achievement' | 'earning' | 'talent';

export interface PortfolioEntryRecord {
  id: number;
  userUid: string;
  entryType: PortfolioEntryType;
  title: string;
  subtitle: string;
  description: string;
  amountUsd: number;
  metricLabel: string;
  accentHex: string;
  linkUrl: string | null;
  createdAt: string;
}

export interface PortfolioSummaryStats {
  totalEarningsUsd: number;
  projectCount: number;
  achievementCount: number;
  talentCount: number;
  earningEntriesCount: number;
  orbitItems: Array<{
    id: string;
    entryType: PortfolioEntryType;
    title: string;
    valueText: string;
    accentHex: string;
  }>;
}

export const PORTFOLIO_TYPE_META: Record<
  PortfolioEntryType,
  { label: string; defaultAccent: string; shortTag: string }
> = {
  project: { label: 'Projects Built', defaultAccent: '#38bdf8', shortTag: 'PROJECT' },
  achievement: { label: 'Achievements', defaultAccent: '#a855f7', shortTag: 'AWARD' },
  earning: { label: 'Money Earned', defaultAccent: '#10b981', shortTag: 'EARNED' },
  talent: { label: 'Skills & Talents', defaultAccent: '#ff6b00', shortTag: 'TALENT' },
};

export function formatUsdCompact(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  if (safe >= 1_000_000) return `$${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 1_000) return `$${(safe / 1_000).toFixed(1)}K`;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

export function sanitizePortfolioPayload(raw: {
  entryType?: unknown;
  title?: unknown;
  subtitle?: unknown;
  description?: unknown;
  amountUsd?: unknown;
  metricLabel?: unknown;
  accentHex?: unknown;
  linkUrl?: unknown;
}):
  | {
      ok: true;
      data: {
        entryType: PortfolioEntryType;
        title: string;
        subtitle: string;
        description: string;
        amountUsd: number;
        metricLabel: string;
        accentHex: string;
        linkUrl: string | null;
      };
    }
  | { ok: false; error: string } {
  const validTypes: PortfolioEntryType[] = ['project', 'achievement', 'earning', 'talent'];
  const entryType = validTypes.includes(raw.entryType as PortfolioEntryType)
    ? (raw.entryType as PortfolioEntryType)
    : 'project';

  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 100) : '';
  if (title.length < 2) {
    return { ok: false, error: 'Title must be at least 2 characters.' };
  }

  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim().slice(0, 120) : '';
  const description =
    typeof raw.description === 'string' ? raw.description.trim().slice(0, 600) : '';
  const metricLabel =
    typeof raw.metricLabel === 'string' ? raw.metricLabel.trim().slice(0, 40) : '';

  const parsedAmount = Number(raw.amountUsd ?? 0);
  const amountUsd =
    Number.isFinite(parsedAmount) && parsedAmount >= 0
      ? Math.min(1_000_000_000, Math.round(parsedAmount))
      : 0;

  const accentCandidate = typeof raw.accentHex === 'string' ? raw.accentHex.trim() : '';
  const accentHex = /^#[0-9a-fA-F]{6}$/.test(accentCandidate)
    ? accentCandidate
    : PORTFOLIO_TYPE_META[entryType].defaultAccent;

  let linkUrl: string | null = null;
  if (typeof raw.linkUrl === 'string' && raw.linkUrl.trim()) {
    const trimmed = raw.linkUrl.trim().slice(0, 300);
    if (/^https?:\/\//i.test(trimmed)) {
      linkUrl = trimmed;
    } else {
      return { ok: false, error: 'Link URL must start with https:// or http://.' };
    }
  }

  return {
    ok: true,
    data: {
      entryType,
      title,
      subtitle,
      description,
      amountUsd,
      metricLabel,
      accentHex,
      linkUrl,
    },
  };
}

export function computePortfolioSummary(
  entries: PortfolioEntryRecord[],
  extraWorkspaceProjects: Array<{ id: number; title: string; field: string }> = [],
  extraSkills: string[] = []
): PortfolioSummaryStats {
  const earningEntries = entries.filter((e) => e.entryType === 'earning');
  const totalEarningsUsd = earningEntries.reduce((sum, e) => sum + Math.max(0, e.amountUsd || 0), 0);
  const projectEntries = entries.filter((e) => e.entryType === 'project');
  const achievementEntries = entries.filter((e) => e.entryType === 'achievement');
  const talentEntries = entries.filter((e) => e.entryType === 'talent');

  const orbitItems: PortfolioSummaryStats['orbitItems'] = [];

  // Always include top-level live KPI slabs for the 3D carousel
  orbitItems.push({
    id: 'kpi-earnings',
    entryType: 'earning',
    title: 'Total Earnings',
    valueText: formatUsdCompact(totalEarningsUsd),
    accentHex: '#10b981',
  });

  orbitItems.push({
    id: 'kpi-projects',
    entryType: 'project',
    title: 'Projects Built',
    valueText: `${projectEntries.length + extraWorkspaceProjects.length} Live`,
    accentHex: '#38bdf8',
  });

  orbitItems.push({
    id: 'kpi-achievements',
    entryType: 'achievement',
    title: 'Achievements',
    valueText: `${achievementEntries.length} Earned`,
    accentHex: '#a855f7',
  });

  orbitItems.push({
    id: 'kpi-talents',
    entryType: 'talent',
    title: 'Core Talents',
    valueText: `${talentEntries.length + extraSkills.length} Skills`,
    accentHex: '#ff6b00',
  });

  // Add up to 6 specific user entries into the 3D orbit so their real work moves in 3D space!
  for (const item of entries.slice(0, 6)) {
    orbitItems.push({
      id: `entry-${item.id}`,
      entryType: item.entryType,
      title: item.title,
      valueText:
        item.entryType === 'earning' && item.amountUsd > 0
          ? formatUsdCompact(item.amountUsd)
          : item.metricLabel || item.subtitle || PORTFOLIO_TYPE_META[item.entryType].shortTag,
      accentHex: item.accentHex || PORTFOLIO_TYPE_META[item.entryType].defaultAccent,
    });
  }

  return {
    totalEarningsUsd,
    projectCount: projectEntries.length + extraWorkspaceProjects.length,
    achievementCount: achievementEntries.length,
    talentCount: talentEntries.length + extraSkills.length,
    earningEntriesCount: earningEntries.length,
    orbitItems,
  };
}
