import React, { useState } from 'react';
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

  if (!data) return null;

  const filtered = data.opportunities.filter((o) => {
    if (category !== 'all' && o.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      o.title.toLowerCase().includes(q) ||
      o.organization.toLowerCase().includes(q) ||
      o.description.toLowerCase().includes(q)
    );
  });

  const handleToggleBookmark = async (id: number) => {
    await apiFetch(`/api/opportunities/${id}/bookmark`, { method: 'POST' });
    await refreshWorkspace();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Verified Grants &amp; Skill-Based Work</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">
            Opportunities &amp; Earning Hub
          </h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
            Verified scholarships, hackathons, research internships, and skill-based work with clear
            age-eligibility requirements. Earnings reflect delivered work; no guaranteed income is
            ever claimed.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('action-agent')}
          className="btn-orbit-solid px-5 py-2.5 text-xs whitespace-nowrap self-start lg:self-auto"
        >
          Open Action Agent Tracker
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 text-xs capitalize whitespace-nowrap ${
                category === cat ? 'btn-orbit-solid' : 'btn-orbit border-[#9d8df1]/40 text-[#f0f0ff]/80'
              }`}
            >
              {cat === 'freelance' ? 'Earning & Contracts' : cat}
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
            placeholder="Search grants, organizations, deadlines..."
            className="w-full py-2 bg-transparent border-b border-[#9d8df1]/50 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
        {filtered.map((opp) => {
          const isBookmarked = opp.bookmarkedBy.includes(data.profile.uid);
          const eligible = isEligibleForOpportunity(data.profile.ageTier, opp.minAgeTier);
          return (
            <article
              key={opp.id}
              className="galactic-card galactic-card-hover p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="meta-label">
                      {opp.category} · Due <span className="tabular-nums">{opp.deadline}</span>
                      {opp.verified ? ' · Verified' : ''}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                      {opp.title}
                    </h2>
                    <p className="font-mono text-xs text-[#f0f0ff]/65">{opp.organization}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(opp.id)}
                    aria-label={
                      isBookmarked ? `Remove bookmark for ${opp.title}` : `Bookmark ${opp.title}`
                    }
                    className={`p-2 border transition-colors ${
                      isBookmarked
                        ? 'border-[#9d8df1] bg-[#9d8df1]/20 text-[#9d8df1]'
                        : 'border-[#9d8df1]/30 text-[#f0f0ff]/55 hover:text-white'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm font-light text-[#f0f0ff]/80 leading-relaxed">
                  {opp.description}
                </p>
                <p className="text-xs text-[#f0f0ff]/70">
                  <span className="text-white font-semibold">Eligibility:</span> {opp.eligibility}
                </p>
                <p className="font-mono tabular-nums text-sm font-bold text-[#9d8df1]">
                  {opp.rewardOrGrant}
                </p>
              </div>

              <div className="pt-4 border-t border-[#9d8df1]/25 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs flex items-center gap-1.5 text-[#f0f0ff]/70">
                  <ShieldCheck className="w-4 h-4 text-[#9d8df1]" />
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
                    className="inline-flex items-center gap-1 font-mono text-xs text-[#f0f0ff]/75 hover:text-[#9d8df1]"
                  >
                    <span>Official Site</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('action-agent')}
                    className="btn-orbit px-4 py-1.5 text-xs whitespace-nowrap"
                  >
                    Prepare via Agent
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
