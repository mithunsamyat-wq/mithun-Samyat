import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Check,
  Copy,
  DollarSign,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Rocket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemSection } from '../../types/olymgate';
import {
  PORTFOLIO_TYPE_META,
  computePortfolioSummary,
  formatUsdCompact,
  type PortfolioEntryRecord,
  type PortfolioEntryType,
} from '../../utils/portfolio3dRules';
import { Portfolio3DCanvas } from './Portfolio3DCanvas';

interface Portfolio3DShowcaseViewProps {
  onNavigate?: (section: EcosystemSection) => void;
  onAskAi?: (prompt: string) => void;
}

const ACCENT_PRESETS = ['#ff6b00', '#38bdf8', '#a855f7', '#10b981', '#ec4899', '#facc15'];

export const Portfolio3DShowcaseView: React.FC<Portfolio3DShowcaseViewProps> = ({ onAskAi }) => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const currentUser = data?.profile;

  const [entries, setEntries] = useState<PortfolioEntryRecord[]>([]);
  const [labRunsCount, setLabRunsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | PortfolioEntryType>('all');
  const [presentMode, setPresentMode] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  // Add entry form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [entryType, setEntryType] = useState<PortfolioEntryType>('project');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [amountUsd, setAmountUsd] = useState('');
  const [metricLabel, setMetricLabel] = useState('');
  const [accentHex, setAccentHex] = useState('#38bdf8');
  const [linkUrl, setLinkUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ entries: PortfolioEntryRecord[]; labRunsCount: number }>(
        '/api/portfolio'
      );
      setEntries(Array.isArray(res.entries) ? res.entries : []);
      setLabRunsCount(Number(res.labRunsCount) || 0);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio, isAuthenticated]);

  const workspaceProjects = useMemo(
    () =>
      (data?.projects ?? [])
        .filter((p) => currentUser?.uid && p.creatorUid === currentUser.uid)
        .map((p) => ({ id: p.id, title: p.title, field: p.field })),
    [data?.projects, currentUser?.uid]
  );

  const profileSkills = useMemo(
    () => Array.from(new Set([...(currentUser?.skillsToTeach ?? []), ...(currentUser?.interests ?? [])])),
    [currentUser?.skillsToTeach, currentUser?.interests]
  );

  const summary = useMemo(
    () => computePortfolioSummary(entries, workspaceProjects, profileSkills),
    [entries, workspaceProjects, profileSkills]
  );

  const filteredEntries = useMemo(
    () =>
      activeFilter === 'all' ? entries : entries.filter((item) => item.entryType === activeFilter),
    [entries, activeFilter]
  );

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setErrorMessage('Sign in to publish items to your live 3D Portfolio.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await apiFetch('/api/portfolio', {
        method: 'POST',
        body: JSON.stringify({
          entryType,
          title,
          subtitle,
          description,
          amountUsd: entryType === 'earning' ? Number(amountUsd) || 0 : 0,
          metricLabel,
          accentHex,
          linkUrl: linkUrl.trim() || undefined,
        }),
      });
      setTitle('');
      setSubtitle('');
      setDescription('');
      setAmountUsd('');
      setMetricLabel('');
      setLinkUrl('');
      setShowAddForm(false);
      setStatusMessage('Added to your live 3D Portfolio Showcase.');
      await loadPortfolio();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save portfolio entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (id: number) => {
    try {
      await apiFetch(`/api/portfolio/${id}`, { method: 'DELETE' });
      setEntries((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete portfolio entry.');
    }
  };

  const handleCopyShowcaseCard = async () => {
    const owner = currentUser?.fullName || 'OlymGate Creator';
    const text = [
      `${owner} — OlymGate 3D Portfolio`,
      `Money Earned: ${formatUsdCompact(summary.totalEarningsUsd)}`,
      `Projects Built: ${summary.projectCount} | Achievements: ${summary.achievementCount} | Skills & Talents: ${summary.talentCount}`,
      entries.length > 0
        ? `Highlights: ${entries
            .slice(0, 4)
            .map((e) => e.title)
            .join(', ')}`
        : 'Building projects & experiments on OlymGate.',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      setStatusMessage('Portfolio summary ready to share.');
    }
  };

  const ownerName = currentUser?.fullName || 'Your 3D Identity';
  const ownerRole = currentUser?.country
    ? `OlymGate Builder · ${currentUser.country}`
    : currentUser?.learningLevel
      ? `OlymGate Creator · ${currentUser.learningLevel}`
      : 'Creator · Innovator · Student';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="meta-label">OlymGate · Interactive 3D Identity &amp; Proof of Work</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[var(--og-text-strong)] og-text-3d">
            {ownerName}&apos;s 3D Portfolio
          </h1>
          <p className="text-xs sm:text-sm text-[var(--og-muted)] mt-1 max-w-2xl">
            Present who you are, what you&apos;ve built, achievements earned, total money earned, and real talents inside a live luminous 3D showcase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPresentMode((v) => !v)}
            className="galaxy-btn text-xs py-2 px-3"
          >
            {presentMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{presentMode ? 'Standard View' : 'Present Mode'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyShowcaseCard()}
            className="galaxy-btn text-xs py-2 px-3"
          >
            {copiedCard ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedCard ? 'Copied Summary' : 'Share Portfolio Card'}</span>
          </button>
          {onAskAi && (
            <button
              type="button"
              onClick={() =>
                onAskAi(
                  `Create a sharp 60-second executive pitch introducing ${ownerName} (${ownerRole}) with ${summary.projectCount} projects, ${summary.achievementCount} achievements, ${formatUsdCompact(summary.totalEarningsUsd)} earned, and ${summary.talentCount} core skills.`
                )
              }
              className="galaxy-btn text-xs py-2 px-3"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>OMNARIS Pitch</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setErrorMessage(null);
            }}
            className="galaxy-btn-primary text-xs py-2 px-3.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add to 3D Portfolio</span>
          </button>
        </div>
      </div>

      {/* Live 4 KPI Luminous Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Money Earned',
            value: formatUsdCompact(summary.totalEarningsUsd),
            sub: `${summary.earningEntriesCount} verified record${summary.earningEntriesCount === 1 ? '' : 's'}`,
            icon: <DollarSign className="w-4 h-4 text-emerald-400" />,
            glow: 'border-emerald-500/30',
          },
          {
            label: 'Projects Built',
            value: String(summary.projectCount),
            sub: `${labRunsCount} virtual lab experiment${labRunsCount === 1 ? '' : 's'}`,
            icon: <Rocket className="w-4 h-4 text-sky-400" />,
            glow: 'border-sky-500/30',
          },
          {
            label: 'Achievements',
            value: String(summary.achievementCount),
            sub: 'Awards, certifications & milestones',
            icon: <Award className="w-4 h-4 text-purple-400" />,
            glow: 'border-purple-500/30',
          },
          {
            label: 'Talents & Skills',
            value: String(summary.talentCount),
            sub: 'Core capabilities & expertise',
            icon: <Briefcase className="w-4 h-4 text-[var(--og-accent)]" />,
            glow: 'border-[var(--og-accent)]/35',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`galaxy-card p-4 border ${kpi.glow} space-y-1.5`}
          >
            <div className="flex items-center justify-between text-xs text-[var(--og-muted)]">
              <span>{kpi.label}</span>
              {kpi.icon}
            </div>
            <p className="text-2xl font-bold font-mono text-[var(--og-text-strong)] og-text-3d">
              {kpi.value}
            </p>
            <p className="text-[11px] text-[var(--og-muted)] truncate">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Interactive 3D Kinetic Data Stage */}
      <Portfolio3DCanvas
        ownerName={ownerName}
        ownerRole={ownerRole}
        headlineStat={`${formatUsdCompact(summary.totalEarningsUsd)} · ${summary.projectCount} Projects`}
        orbitItems={summary.orbitItems}
        presentMode={presentMode}
      />

      {statusMessage && (
        <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-2.5">
          {errorMessage}
        </p>
      )}

      {/* Add Portfolio Item Form */}
      {showAddForm && (
        <form onSubmit={(e) => void handleAddEntry(e)} className="galaxy-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Add New Project, Achievement, Earning, or Talent to Your 3D Orbit
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['project', 'achievement', 'earning', 'talent'] as PortfolioEntryType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setEntryType(t);
                  setAccentHex(PORTFOLIO_TYPE_META[t].defaultAccent);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  entryType === t
                    ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                    : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                }`}
              >
                {PORTFOLIO_TYPE_META[t].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Title *</span>
              <input
                required
                minLength={2}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  entryType === 'earning'
                    ? 'e.g., Freelance Robotics Firmware Contract'
                    : entryType === 'achievement'
                      ? 'e.g., 1st Place National AI Hackathon'
                      : entryType === 'talent'
                        ? 'e.g., Full-Stack TypeScript & 3D WebGL'
                        : 'e.g., Autonomous Drone Navigation Stack'
                }
                className="galaxy-input text-xs py-2"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Organization / Subtitle</span>
              <input
                maxLength={120}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g., OlymGate Launchpad · 2026"
                className="galaxy-input text-xs py-2"
              />
            </label>

            {entryType === 'earning' ? (
              <label className="space-y-1 text-xs">
                <span className="text-[var(--og-muted)]">Amount Earned (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={amountUsd}
                  onChange={(e) => setAmountUsd(e.target.value)}
                  placeholder="e.g., 2500"
                  className="galaxy-input text-xs py-2 font-mono"
                />
              </label>
            ) : (
              <label className="space-y-1 text-xs">
                <span className="text-[var(--og-muted)]">3D Slab Highlight Metric</span>
                <input
                  maxLength={40}
                  value={metricLabel}
                  onChange={(e) => setMetricLabel(e.target.value)}
                  placeholder="e.g., 10K Users, Gold Medal, 98% Accuracy"
                  className="galaxy-input text-xs py-2"
                />
              </label>
            )}

            <label className="space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Proof / Live Link (optional)</span>
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="galaxy-input text-xs py-2"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-[var(--og-muted)]">Impact &amp; Story</span>
            <textarea
              rows={2}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what you built, solved, or achieved so mentors, recruiters, and investors immediately see your value..."
              className="galaxy-input text-xs py-2"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--og-muted)]">3D Slab Glow Color:</span>
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentHex(hex)}
                  aria-label={`Select accent ${hex}`}
                  className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-transform ${
                    accentHex === hex ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="galaxy-btn-primary text-xs py-2 px-4"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Launch Into 3D Portfolio</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs & Portfolio Records Grid */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'all', label: `All (${entries.length})` },
              { id: 'project', label: 'Projects' },
              { id: 'achievement', label: 'Achievements' },
              { id: 'earning', label: 'Money Earned' },
              { id: 'talent', label: 'Skills & Talents' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  activeFilter === tab.id
                    ? 'border-[var(--og-accent)] bg-[var(--og-accent)] text-white'
                    : 'border-[var(--og-border)] bg-[var(--og-surface)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="galaxy-card p-8 flex items-center justify-center gap-2 text-xs text-[var(--og-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
            <span>Loading your 3D portfolio records…</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="galaxy-card p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-[var(--og-text-strong)]">
              Your 3D Portfolio Stage is Ready
            </p>
            <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
              Add your real projects, achievements, money earned, and core skills to launch glowing interactive 3D slabs into your live showcase above.
            </p>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="galaxy-btn-primary text-xs py-2 px-4 mx-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Your First 3D Portfolio Item</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredEntries.map((item) => {
              const meta = PORTFOLIO_TYPE_META[item.entryType];
              return (
                <article
                  key={item.id}
                  className="galaxy-card p-4 flex flex-col justify-between gap-3 border hover:border-[var(--og-accent)]/50 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase"
                        style={{
                          backgroundColor: `${item.accentHex}22`,
                          color: item.accentHex,
                        }}
                      >
                        {meta.shortTag}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEntry(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-[var(--og-text-strong)]">
                        {item.title}
                      </h3>
                      {item.subtitle && (
                        <p className="text-[11px] text-[var(--og-muted)]">{item.subtitle}</p>
                      )}
                    </div>

                    {(item.amountUsd > 0 || item.metricLabel) && (
                      <p
                        className="text-base font-bold font-mono"
                        style={{ color: item.accentHex }}
                      >
                        {item.entryType === 'earning' && item.amountUsd > 0
                          ? formatUsdCompact(item.amountUsd)
                          : item.metricLabel}
                      </p>
                    )}

                    {item.description && (
                      <p className="text-xs text-[var(--og-text)] leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {item.linkUrl && (
                    <a
                      href={item.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--og-accent)] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Inspect Proof / Project</span>
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
