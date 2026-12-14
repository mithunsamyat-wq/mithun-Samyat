import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { isEligibleForOpportunity } from '../../utils/ecosystemRules';
import type { WorkspaceSection } from '../../types/olymgate';

interface OpportunitiesEarningViewProps {
  onNavigate: (section: WorkspaceSection) => void;
}

const CATEGORIES = ['all', 'scholarship', 'hackathon', 'internship', 'freelance'];

export const OpportunitiesEarningView: React.FC<OpportunitiesEarningViewProps> = ({
  onNavigate,
}) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const items = data?.opportunities ?? [];
    return items.filter((opp) => {
      if (category !== 'all' && opp.category !== category) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        opp.title.toLowerCase().includes(q) ||
        opp.organization.toLowerCase().includes(q) ||
        opp.description.toLowerCase().includes(q)
      );
    });
  }, [data?.opportunities, category, query]);

  if (!data) return null;

  const handleToggleBookmark = async (id: number) => {
    await apiFetch(`/api/opportunities/${id}/bookmark`, { method: 'POST' });
    await refreshWorkspace();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--og-border)] pb-5">
        <div>
          <p className="meta-label">Discover · Global Opportunities</p>
          <h1 className="mt-1.5 galaxy-heading text-2xl sm:text-3xl">
            Verified Scholarships, Hackathons &amp; Grants
          </h1>
          <p className="mt-1.5 text-sm text-[var(--og-muted)] max-w-2xl">
            Curated opportunities with transparent eligibility checks, bookmarking, and direct official links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('action-agent')}
          className="galaxy-btn-primary text-xs whitespace-nowrap self-start lg:self-auto"
        >
          Open Application Assistant
        </button>
      </div>

      {/* Category & Search Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs capitalize whitespace-nowrap cursor-pointer transition-colors ${
                category === cat
                  ? 'bg-[var(--og-accent)] text-white font-medium'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {cat === 'freelance' ? 'Skill Projects' : cat}
            </button>
          ))}
        </div>

        <div className="sm:w-72">
          <label htmlFor="opp-search" className="sr-only">
            Search opportunities
          </label>
          <input
            id="opp-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title or organization..."
            className="galaxy-input text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((opp) => {
          const isBookmarked = opp.bookmarkedBy.includes(data.profile.uid);
          const eligible = isEligibleForOpportunity(data.profile.ageTier, opp.minAgeTier);
          return (
            <article
              key={opp.id}
              className="galaxy-card p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-[var(--og-muted)]">
                      <span className="capitalize">{opp.category}</span> · Due{' '}
                      <span className="tabular-nums">{opp.deadline}</span>
                      {opp.verified && (
                        <span className="text-emerald-400"> · Verified</span>
                      )}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--og-text-strong)]">
                      {opp.title}
                    </h2>
                    <p className="text-xs text-[var(--og-muted)]">{opp.organization}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleBookmark(opp.id)}
                    aria-label={
                      isBookmarked ? `Remove bookmark for ${opp.title}` : `Bookmark ${opp.title}`
                    }
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      isBookmarked
                        ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-accent)]'
                        : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[var(--og-text)] leading-relaxed">
                  {opp.description}
                </p>
                <p className="text-xs text-[var(--og-muted)]">
                  <strong className="text-[var(--og-text-strong)]">Eligibility:</strong>{' '}
                  {opp.eligibility}
                </p>
                <p className="font-mono tabular-nums text-xs font-semibold text-[var(--og-accent)]">
                  {opp.rewardOrGrant}
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--og-border)] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs flex items-center gap-1.5 text-[var(--og-muted)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--og-accent)]" />
                  <span>
                    {eligible
                      ? 'Age-tier eligible'
                      : `Requires ${opp.minAgeTier.replace(/_/g, ' ')}`}
                  </span>
                </span>
                <div className="flex items-center gap-3">
                  <a
                    href={opp.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-accent)]"
                  >
                    <span>Official Site</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('action-agent')}
                    className="galaxy-btn text-xs py-1 px-3 whitespace-nowrap"
                  >
                    Draft Checklist
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
