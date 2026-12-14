import React from 'react';
import {
  ArrowRight,
  AudioLines,
  Bookmark,
  CalendarClock,
  FolderKanban,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { EcosystemSection } from '../types/olymgate';
import { getNavItemById } from '../utils/ecosystemNavRules';
import { OmnarisLogo } from './OmnarisLogo';

interface EcosystemRightPanelProps {
  activeSection: EcosystemSection;
  aiName: string;
  savedItemTitles: string[];
  onClose: () => void;
  onNavigate: (section: EcosystemSection) => void;
  onAskAi: (prompt: string) => void;
  onOpenLiveVoice: () => void;
}

export const EcosystemRightPanel: React.FC<EcosystemRightPanelProps> = ({
  activeSection,
  aiName,
  savedItemTitles,
  onClose,
  onNavigate,
  onAskAi,
  onOpenLiveVoice,
}) => {
  const { data } = useWorkspace();
  const currentMeta = getNavItemById(activeSection);

  return (
    <aside
      aria-label="Contextual Workspace Panel"
      className="hidden xl:flex w-72 shrink-0 h-full flex-col border-l border-[var(--og-border)] bg-[var(--og-sidebar)]"
    >
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--og-border)] shrink-0">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
          Context &amp; Shortcuts
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide right context panel"
          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Contextual AI Action */}
        <section className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
            <OmnarisLogo sizeClass="w-5 h-5" alt={`${aiName} logo`} />
            <span>{aiName} for {currentMeta.label}</span>
          </div>
          <p className="text-xs text-[var(--og-muted)] leading-relaxed">
            {currentMeta.description}
          </p>
          <div className="flex flex-col gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onAskAi(currentMeta.quickPrompt)}
              className="galaxy-btn-primary text-xs w-full justify-between"
            >
              <span className="truncate">Run quick AI helper</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onOpenLiveVoice}
              className="galaxy-btn text-xs w-full"
            >
              <AudioLines className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>Start Live Voice</span>
            </button>
          </div>
        </section>

        {/* Upcoming Deadlines */}
        {data && data.opportunities.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="meta-label inline-flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                Upcoming Deadlines
              </span>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="text-[11px] text-[var(--og-accent)] hover:underline cursor-pointer"
              >
                All
              </button>
            </div>
            <div className="space-y-1.5">
              {data.opportunities.slice(0, 3).map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="w-full text-left rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] px-3 py-2 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-medium text-[var(--og-text-strong)] truncate">
                    {opp.title}
                  </p>
                  <p className="text-[11px] text-[var(--og-muted)] mt-0.5">{opp.deadline}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Active Projects Snapshot */}
        {data && data.projects.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="meta-label inline-flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                Active Projects
              </span>
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="text-[11px] text-[var(--og-accent)] hover:underline cursor-pointer"
              >
                Create
              </button>
            </div>
            <div className="space-y-1.5">
              {data.projects.slice(0, 2).map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onNavigate('create')}
                  className="w-full text-left rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] px-3 py-2 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-medium text-[var(--og-text-strong)] truncate">
                    {proj.title}
                  </p>
                  <p className="text-[11px] text-[var(--og-muted)] mt-0.5 capitalize">
                    {proj.field} · {proj.stage}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Saved Items */}
        <section className="space-y-2">
          <span className="meta-label inline-flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5" />
            Saved Items ({savedItemTitles.length})
          </span>
          {savedItemTitles.length === 0 ? (
            <p className="text-xs text-[var(--og-muted)] rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3">
              Bookmark opportunities or study resources to keep them pinned here.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {savedItemTitles.slice(0, 4).map((title) => (
                <li
                  key={title}
                  className="text-xs text-[var(--og-text)] rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-3 py-2 truncate"
                >
                  {title}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
};
