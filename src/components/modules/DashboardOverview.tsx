import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  Brain,
  Check,
  Compass,
  Lightbulb,
  Mic,
  Repeat,
  Search,
  Shield,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { computeSkillMatches, type SearchableItem } from '../../utils/ecosystemRules';
import type { WorkspaceSection } from '../../types/olymgate';

interface DashboardOverviewProps {
  onNavigate: (section: WorkspaceSection) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ onNavigate }) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchableItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  const skillMatches = useMemo(() => {
    if (!data) return [];
    return computeSkillMatches(data.profile, data.users).slice(0, 3);
  }, [data]);

  if (!data) return null;

  const { profile, notifications, opportunities, projects, applications, mentorships, usage } = data;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const totalTokens = usage.reduce((sum, u) => sum + u.promptTokens + u.responseTokens, 0);

  const handleUniversalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await apiFetch<{ results: SearchableItem[] }>(
        `/api/search?q=${encodeURIComponent(searchQuery.trim())}`
      );
      setSearchResults(res.results);
    } finally {
      setSearching(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    await apiFetch('/api/notifications/read', { method: 'POST' });
    await refreshWorkspace();
  };

  const mapTypeToSection = (type: SearchableItem['type']): WorkspaceSection => {
    switch (type) {
      case 'person':
      case 'community':
        return 'mindlink';
      case 'mentor':
        return 'mentors';
      case 'skill':
        return 'skills';
      case 'project':
        return 'innovation';
      case 'opportunity':
        return 'opportunities';
      case 'marketplace':
        return 'marketplace';
      case 'resource':
        return 'library';
    }
  };

  return (
    <div className="space-y-10">
      {/* Header & Universal Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#9d8df1]/25 pb-8">
        <div>
          <p className="meta-label">
            {profile.role.replace(/_/g, ' ')}
            {profile.age ? ` · Age ${profile.age}` : ''}
            {profile.qualifications ? ` · ${profile.qualifications}` : ''}
            {` · ${profile.country}`}
          </p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">
            Welcome back, {profile.fullName}
          </h1>
          {(profile.aboutDetails || profile.bio) && (
            <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl leading-relaxed">
              {profile.aboutDetails || profile.bio}
            </p>
          )}
        </div>

        <form
          onSubmit={handleUniversalSearch}
          className="flex items-end gap-3 w-full lg:w-[410px]"
        >
          <label htmlFor="universal-search-input" className="sr-only">
            Universal search across OlymGate
          </label>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9d8df1] absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="universal-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setSearchResults(null);
              }}
              placeholder="Search people, mentors, skills, scholarships..."
              className="w-full pl-6 pr-2 py-2 bg-transparent border-b border-[#9d8df1]/50 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="btn-orbit-solid px-4 py-2 text-xs whitespace-nowrap shrink-0"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>
      </div>

      {/* Youth Safety Banner if Minor */}
      {profile.ageTier !== 'adult_18_plus' && (
        <div className="notice-pane p-4 flex items-start gap-3">
          <Shield className="w-4 h-4 text-[#9d8df1] shrink-0 mt-0.5" />
          <div className="text-sm text-[#f0f0ff]/85">
            <span className="font-mono font-bold text-[#9d8df1] uppercase">
              Youth Safety Mode Active:
            </span>{' '}
            Unrestricted adult-to-minor direct messaging is disabled, and external applications
            require guardian consent ({profile.guardianEmail || 'not yet added'}).
          </div>
        </div>
      )}

      {/* Universal Search Results Panel */}
      {searchResults !== null && (
        <section aria-label="Universal search results" className="galactic-card p-6">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#9d8df1]/25">
            <h2 className="font-display text-2xl font-bold text-white">
              Universal Search Results ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults(null);
              }}
              className="meta-label hover:text-white"
            >
              Clear results
            </button>
          </div>
          {searchResults.length === 0 ? (
            <p className="text-sm text-[#f0f0ff]/65">
              No matching records found for &ldquo;{searchQuery}&rdquo;. Try another keyword.
            </p>
          ) : (
            <div className="divide-y divide-[#9d8df1]/20">
              {searchResults.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                    <p className="text-xs text-[#f0f0ff]/60 truncate">
                      {item.type} · {item.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(mapTypeToSection(item.type))}
                    className="btn-orbit px-3 py-1 text-[11px] whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-5">
          <p className="meta-label">Verified Reputation</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-white">
            {profile.reputationPoints}
          </p>
          <p className="mt-1 text-xs text-[#f0f0ff]/60">
            {profile.skillsToTeach.length} taught · {profile.skillsToLearn.length} learning
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-5">
          <p className="meta-label">Active Applications</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-white">
            {applications.length}
          </p>
          <p className="mt-1 text-xs text-[#f0f0ff]/60">
            {opportunities.length} verified opportunities live
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-5">
          <p className="meta-label">Innovation Projects</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-white">
            {projects.length}
          </p>
          <p className="mt-1 text-xs text-[#f0f0ff]/60">Collaborators active across labs</p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-5">
          <p className="meta-label">AI Usage Tracked</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-[#9d8df1]">
            {totalTokens.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#f0f0ff]/60">
            Tokens across {data.connectedModels.length} connected models
          </p>
        </div>
      </div>

      {/* Central Intelligence Quick Launchers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
        <button
          type="button"
          onClick={() => onNavigate('ai-engine')}
          className="text-left galactic-card galactic-card-hover p-6 group"
        >
          <div className="flex items-center justify-between">
            <Brain className="w-5 h-5 text-[#9d8df1]" />
            <ArrowRight className="w-4 h-4 text-[#f0f0ff]/45 group-hover:text-[#9d8df1] transition-colors" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
            OlymGate AI Engine
          </h2>
          <p className="mt-2 text-sm font-light text-[#f0f0ff]/75 leading-relaxed">
            Clarity explanations, study note analysis, idea feasibility, and parallel model compare.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('voice-ai')}
          className="text-left galactic-card galactic-card-hover p-6 group"
        >
          <div className="flex items-center justify-between">
            <Mic className="w-5 h-5 text-[#9d8df1]" />
            <ArrowRight className="w-4 h-4 text-[#f0f0ff]/45 group-hover:text-[#9d8df1] transition-colors" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
            OlymGate Voice AI
          </h2>
          <p className="mt-2 text-sm font-light text-[#f0f0ff]/75 leading-relaxed">
            Talk with microphone input, multilingual transcription, and natural interruptible audio.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('action-agent')}
          className="text-left galactic-card galactic-card-hover p-6 group"
        >
          <div className="flex items-center justify-between">
            <Compass className="w-5 h-5 text-[#9d8df1]" />
            <ArrowRight className="w-4 h-4 text-[#f0f0ff]/45 group-hover:text-[#9d8df1] transition-colors" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-extrabold text-white">Action Agent</h2>
          <p className="mt-2 text-sm font-light text-[#f0f0ff]/75 leading-relaxed">
            Prepare scholarship &amp; hackathon applications with explicit data-sharing review.
          </p>
        </button>
      </div>

      {/* Main Two-Column Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-8">
          {/* Mutual Skill Matches */}
          <section className="galactic-card p-6">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#9d8df1]/25">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2 min-w-0">
                <Repeat className="w-4 h-4 text-[#9d8df1] shrink-0" />
                <span className="truncate">Recommended Skill Matches</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('skills')}
                className="meta-label hover:text-white whitespace-nowrap shrink-0"
              >
                View all
              </button>
            </div>
            {skillMatches.length === 0 ? (
              <p className="text-sm text-[#f0f0ff]/65">
                Add skills you teach and want to learn in Creative Studio to unlock mutual matches.
              </p>
            ) : (
              <div className="divide-y divide-[#9d8df1]/20">
                {skillMatches.map((match) => (
                  <div
                    key={match.uid}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{match.fullName}</p>
                      <p className="text-xs text-[#f0f0ff]/65 mt-0.5">
                        {match.theyTeachYou.length > 0 &&
                          `Teaches you: ${match.theyTeachYou.join(', ')}`}
                        {match.theyTeachYou.length > 0 && match.youTeachThem.length > 0 && ' · '}
                        {match.youTeachThem.length > 0 &&
                          `Wants to learn: ${match.youTeachThem.join(', ')}`}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#9d8df1] shrink-0">
                      {match.isMutual ? 'Mutual Match' : 'Skill Match'} · {match.matchScore}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Innovation Projects */}
          <section className="galactic-card p-6">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#9d8df1]/25">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2 min-w-0">
                <Lightbulb className="w-4 h-4 text-[#9d8df1] shrink-0" />
                <span className="truncate">Active Innovation Projects</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('innovation')}
                className="meta-label hover:text-white whitespace-nowrap shrink-0"
              >
                Open Lab
              </button>
            </div>
            <div className="divide-y divide-[#9d8df1]/20">
              {projects.slice(0, 3).map((proj) => {
                const doneCount = proj.milestones.filter((m) => m.done).length;
                return (
                  <div key={proj.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{proj.title}</p>
                      <p className="text-xs text-[#f0f0ff]/65 mt-0.5">
                        {proj.field} · Stage: {proj.stage} · {proj.teamMembers.length} team members
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-[#9d8df1] shrink-0">
                      {doneCount}/{proj.milestones.length} milestones
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Notifications & Mentors */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white/[0.04] backdrop-blur-xl border border-[#9d8df1]/30 p-6">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#9d8df1]/25">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 text-[#9d8df1] shrink-0" />
                <span className="truncate">Notifications ({unreadCount})</span>
              </h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="inline-flex items-center gap-1 meta-label hover:text-white whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark read</span>
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-[#f0f0ff]/65">You are caught up on all activity.</p>
            ) : (
              <div className="divide-y divide-[#9d8df1]/20">
                {notifications.slice(0, 4).map((note) => (
                  <div key={note.id} className="py-3">
                    <p
                      className={`text-sm font-semibold ${
                        note.isRead ? 'text-[#f0f0ff]/50' : 'text-white'
                      }`}
                    >
                      {note.title}
                    </p>
                    <p className="text-xs text-[#f0f0ff]/70 mt-0.5 leading-relaxed">
                      {note.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white/[0.04] backdrop-blur-xl border border-[#9d8df1]/30 p-6">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#9d8df1]/25">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-[#9d8df1] shrink-0" />
                <span className="truncate">Passport &amp; Mentors</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('mentors')}
                className="meta-label hover:text-white whitespace-nowrap shrink-0"
              >
                Book Mentor
              </button>
            </div>
            <p className="text-xs text-[#f0f0ff]/70 leading-relaxed">
              Reputation reflects verified contributions: skill teaching sessions, documented
              research, completed milestones, and community support.
            </p>
            <div className="mt-4 divide-y divide-[#9d8df1]/20">
              {mentorships.slice(0, 2).map((m) => (
                <div key={m.id} className="py-3">
                  <p className="text-sm font-semibold text-white">{m.mentorName}</p>
                  <p className="text-xs text-[#f0f0ff]/65 mt-0.5">
                    {m.expertise} · {m.availability}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
