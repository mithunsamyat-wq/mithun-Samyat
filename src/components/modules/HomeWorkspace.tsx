import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Briefcase,
  CalendarClock,
  FolderKanban,
  Mic,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemSection } from '../../types/olymgate';
import {
  DEFAULT_HOME_WIDGETS,
  toggleHomeWidget,
  type HomeWidgetConfig,
  type HomeWidgetId,
} from '../../utils/ecosystemNavRules';
import { OmnarisLogo } from '../OmnarisLogo';
import { SocialFeedHub } from './SocialFeedHub';

const HOME_WIDGETS_KEY_PREFIX = 'olymgate_home_widgets_v1:';

function loadHomeWidgets(uid: string | null): HomeWidgetConfig[] {
  if (!uid) return DEFAULT_HOME_WIDGETS;
  try {
    const raw = localStorage.getItem(`${HOME_WIDGETS_KEY_PREFIX}${uid}`);
    if (!raw) return DEFAULT_HOME_WIDGETS;
    const parsed = JSON.parse(raw) as HomeWidgetConfig[];
    if (!Array.isArray(parsed)) return DEFAULT_HOME_WIDGETS;
    const map = new Map(parsed.map((w) => [w.id, Boolean(w.enabled)]));
    return DEFAULT_HOME_WIDGETS.map((def) => ({
      ...def,
      enabled: map.has(def.id) ? Boolean(map.get(def.id)) : def.enabled,
    }));
  } catch {
    return DEFAULT_HOME_WIDGETS;
  }
}

interface HomeWorkspaceProps {
  aiName: string;
  onNavigate: (section: EcosystemSection) => void;
  onAskAi: (prompt: string) => void;
  onOpenLiveVoice: () => void;
  savedItemTitles: string[];
}

export const HomeWorkspace: React.FC<HomeWorkspaceProps> = ({
  aiName,
  onNavigate,
  onAskAi,
  onOpenLiveVoice,
  savedItemTitles,
}) => {
  const { data } = useWorkspace();
  const activeUid = data?.isAuthenticated && data?.profile?.uid ? data.profile.uid : null;
  const [widgets, setWidgets] = useState<HomeWidgetConfig[]>(() => loadHomeWidgets(activeUid));
  const [showCustomize, setShowCustomize] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [homeMode, setHomeMode] = useState<'social' | 'overview'>('social');

  useEffect(() => {
    setWidgets(loadHomeWidgets(activeUid));
  }, [activeUid]);

  const isEnabled = (id: HomeWidgetId) => widgets.find((w) => w.id === id)?.enabled ?? false;

  const handleToggleWidget = (id: HomeWidgetId) => {
    setWidgets((prev) => {
      const next = toggleHomeWidget(prev, id);
      if (activeUid) {
        try {
          localStorage.setItem(`${HOME_WIDGETS_KEY_PREFIX}${activeUid}`, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const firstName = useMemo(() => {
    const name = data?.profile.fullName?.trim() || 'Explorer';
    return name.split(/\s+/)[0];
  }, [data?.profile.fullName]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed) {
      onNavigate('ai');
      return;
    }
    setQuickPrompt('');
    onAskAi(trimmed);
  };

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12 text-center text-sm text-[var(--og-muted)]">
        Loading OlymGate workspace...
      </div>
    );
  }

  const upcomingOpportunities = data.opportunities.slice(0, 3);
  const recommendedPeers = data.users.filter((u) => u.uid !== data.profile.uid).slice(0, 3);
  const activeProjects = data.projects.slice(0, 3);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="meta-label">OlymGate Ecosystem Home</p>
          <h1 className="galaxy-heading text-2xl sm:text-3xl">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-2xl">
            Your unified command center for Omnaris AI, global peers, 3D STEM labs, opportunities, and missions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Home workspace mode"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={homeMode === 'social'}
              onClick={() => setHomeMode('social')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                homeMode === 'social'
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              Social Feed
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={homeMode === 'overview'}
              onClick={() => setHomeMode('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                homeMode === 'overview'
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              Overview
            </button>
          </div>

          {homeMode === 'overview' && (
            <button
              type="button"
              onClick={() => setShowCustomize((v) => !v)}
              className="galaxy-btn text-xs sm:text-sm shrink-0 whitespace-nowrap"
              aria-expanded={showCustomize}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Customize</span>
            </button>
          )}
        </div>
      </div>

      {homeMode === 'social' ? (
        <SocialFeedHub onNavigate={onNavigate} onAskAi={onAskAi} />
      ) : (
        <>
          {showCustomize && (
            <section
              aria-label="Customize Home Dashboard Widgets"
              className="galaxy-card p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                    Customize Dashboard Widgets
                  </h2>
                  <p className="text-xs text-[var(--og-muted)]">
                    Toggle which OlymGate modules appear on your Overview grid.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomize(false)}
                  className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] cursor-pointer"
                  aria-label="Close customize panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                {widgets.map((widget) => (
                  <label
                    key={widget.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--og-border)] bg-[var(--og-bg)] text-xs text-[var(--og-text)] cursor-pointer hover:border-[var(--og-border-strong)]"
                  >
                    <input
                      type="checkbox"
                      checked={widget.enabled}
                      onChange={() => handleToggleWidget(widget.id)}
                      className="accent-[var(--og-accent)]"
                    />
                    <span>{widget.label}</span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Omnaris Quick Command Bar */}
          {isEnabled('aiShortcut') && (
            <section className="galaxy-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <OmnarisLogo sizeClass="w-8 h-8" alt={`${aiName} logo`} />
                  <div>
                    <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                      {aiName} Command Bar
                    </h2>
                    <p className="text-xs text-[var(--og-muted)]">
                      Launch research, coding, 3D labs, trading sims, or voice mode instantly.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  className="galaxy-btn text-xs"
                >
                  <Mic className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Live Voice AI</span>
                </button>
              </div>

              <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="home-ai-shortcut-input" className="sr-only">
                  Ask {aiName}
                </label>
                <input
                  id="home-ai-shortcut-input"
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder={`Ask ${aiName} anything — research, code, math, missions, or live news...`}
                  className="galaxy-input flex-1 text-sm"
                />
                <button type="submit" className="galaxy-btn-primary whitespace-nowrap text-xs">
                  <Sparkles className="w-4 h-4" />
                  <span>Ask {aiName}</span>
                </button>
              </form>
            </section>
          )}

          {/* Overview Widgets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {isEnabled('learningProgress') && (
              <section className="galaxy-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--og-accent)]" />
                    <span>Learning &amp; 3D Labs</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('learning')}
                    className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <span>Open Learn</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[var(--og-muted)]">
                  Education level: <strong className="capitalize text-[var(--og-text-strong)]">{data.profile.learningLevel}</strong> · Reputation: <strong className="tabular-nums text-[var(--og-text-strong)]">{data.profile.reputationPoints}</strong>
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('ai-tutoring')}
                    className="galaxy-btn text-xs"
                  >
                    AI Tutoring
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('universal-lab')}
                    className="galaxy-btn text-xs"
                  >
                    Universal 3D Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('skills-arena')}
                    className="galaxy-btn text-xs"
                  >
                    Skills Arena
                  </button>
                </div>
              </section>
            )}

            {isEnabled('upcomingDeadlines') && (
              <section className="galaxy-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[var(--og-accent)]" />
                    <span>Upcoming Deadlines</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('discover')}
                    className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
                  >
                    Discover all
                  </button>
                </div>
                <div className="space-y-2">
                  {upcomingOpportunities.map((opp) => (
                    <div
                      key={opp.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs"
                    >
                      <span className="truncate font-medium text-[var(--og-text-strong)]">
                        {opp.title}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--og-muted)] shrink-0">
                        {opp.deadline}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isEnabled('recommendedOpportunities') && (
              <section className="galaxy-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-[var(--og-accent)]" />
                    <span>Recommended Opportunities</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('discover')}
                    className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <div className="space-y-2">
                  {upcomingOpportunities.map((opp) => (
                    <div
                      key={opp.id}
                      className="px-3 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] space-y-0.5"
                    >
                      <p className="text-xs font-semibold text-[var(--og-text-strong)]">{opp.title}</p>
                      <p className="text-[11px] text-[var(--og-muted)]">
                        {opp.organization} · {opp.rewardOrGrant}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isEnabled('recommendedConnections') && (
              <section className="galaxy-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[var(--og-accent)]" />
                    <span>Recommended Connections</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('connections')}
                    className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
                  >
                    Open Connect
                  </button>
                </div>
                <div className="space-y-2">
                  {recommendedPeers.map((peer) => (
                    <div
                      key={peer.uid}
                      className="px-3 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--og-text-strong)] truncate">
                          {peer.fullName}
                        </p>
                        <p className="text-[11px] text-[var(--og-muted)] truncate">
                          {peer.country} · {(peer.interests ?? []).slice(0, 2).join(', ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('connections')}
                        className="galaxy-btn text-[11px] py-1 px-2.5 shrink-0"
                      >
                        Connect
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isEnabled('activeProjects') && (
              <section className="galaxy-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                    <FolderKanban className="w-4 h-4 text-[var(--og-accent)]" />
                    <span>Active Projects</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('create')}
                    className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
                  >
                    Open Create
                  </button>
                </div>
                <div className="space-y-2">
                  {activeProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="px-3 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)]"
                    >
                      <p className="text-xs font-semibold text-[var(--og-text-strong)]">{proj.title}</p>
                      <p className="text-[11px] text-[var(--og-muted)]">
                        {proj.field} · Stage: {proj.stage}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isEnabled('savedResources') && (
              <section className="galaxy-card p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[var(--og-accent)]" />
                  <span>Saved Resources</span>
                </h2>
                {savedItemTitles.length === 0 ? (
                  <p className="text-xs text-[var(--og-muted)]">
                    Bookmark opportunities or study materials to access them quickly here.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-[var(--og-text)]">
                    {savedItemTitles.slice(0, 5).map((title) => (
                      <li key={title} className="truncate">
                        • {title}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
};
