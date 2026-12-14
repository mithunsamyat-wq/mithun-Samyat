import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Download,
  FlaskConical,
  FolderKanban,
  Layers,
  Lock,
  LogOut,
  Rocket,
  Save,
  Shield,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemSection } from '../../types/olymgate';
import {
  evaluateDigitalSkillBadges,
  type EvaluatedSkillBadge,
  type SkillBadgeEvaluationResult,
  type SkillBadgeIconKey,
  type TimelineTaskItem,
} from '../../utils/skillBadgesRules';

const GUEST_TASKS_STORAGE_KEY = 'olymgate_guest_timeline_tasks_v1';
const GUEST_MISSIONS_STORAGE_KEY = 'olymgate_guest_missions_v1';

interface ProfilePortfolioViewProps {
  onNavigate?: (section: EcosystemSection) => void;
}

function renderBadgeIcon(iconKey: SkillBadgeIconKey, className = 'w-5 h-5') {
  switch (iconKey) {
    case 'target':
      return <Target className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'calendar':
      return <CalendarClock className={className} />;
    case 'layers':
      return <Layers className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function formatEarnedDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const ProfilePortfolioView: React.FC<ProfilePortfolioViewProps> = ({ onNavigate }) => {
  const { data, apiFetch, refreshWorkspace, signOut } = useWorkspace();
  const profile = data?.profile;
  const isGuest = !profile?.uid || profile.uid.startsWith('guest');

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [learningLevel, setLearningLevel] = useState<'beginner' | 'intermediate' | 'advanced'>(
    profile?.learningLevel ?? 'intermediate'
  );
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [interestsText, setInterestsText] = useState((profile?.interests ?? []).join(', '));
  const [teachText, setTeachText] = useState((profile?.skillsToTeach ?? []).join(', '));
  const [learnText, setLearnText] = useState((profile?.skillsToLearn ?? []).join(', '));
  const [allowDirectMessages, setAllowDirectMessages] = useState(
    profile?.allowDirectMessages ?? true
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [badgeData, setBadgeData] = useState<SkillBadgeEvaluationResult | null>(null);
  const [badgesLoading, setBadgesLoading] = useState(true);
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'earned' | 'progress'>('all');

  const myProjects = useMemo(() => {
    if (!data || !profile) return [];
    return data.projects.filter(
      (p) => p.creatorUid === profile.uid || p.teamMembers.includes(profile.fullName)
    );
  }, [data, profile]);

  const loadDigitalBadges = useCallback(async () => {
    if (!profile) return;
    setBadgesLoading(true);
    try {
      if (isGuest) {
        let guestTasks: TimelineTaskItem[] = [];
        let guestMissions: Array<{
          id: string;
          title: string;
          objective?: string;
          status: 'active' | 'completed';
          progressPct: number;
          requiredKnowledge?: string[];
          milestones?: Array<{ id: string; title: string; done: boolean }>;
        }> = [];
        try {
          const rawTasks = localStorage.getItem(GUEST_TASKS_STORAGE_KEY);
          if (rawTasks) guestTasks = JSON.parse(rawTasks);
          const rawMissions = localStorage.getItem(GUEST_MISSIONS_STORAGE_KEY);
          if (rawMissions) guestMissions = JSON.parse(rawMissions);
        } catch {
          // ignore local parse issues
        }
        const computed = evaluateDigitalSkillBadges({
          missions: guestMissions,
          projects: myProjects,
          timelineTasks: guestTasks,
          labRunsCount: 0,
        });
        setBadgeData(computed);
      } else {
        const res = await apiFetch<SkillBadgeEvaluationResult>('/api/profile/badges');
        setBadgeData(res);
      }
    } catch {
      const fallback = evaluateDigitalSkillBadges({
        missions: [],
        projects: myProjects,
        timelineTasks: [],
      });
      setBadgeData(fallback);
    } finally {
      setBadgesLoading(false);
    }
  }, [apiFetch, isGuest, myProjects, profile]);

  useEffect(() => {
    void loadDigitalBadges();
  }, [loadDigitalBadges]);

  if (!data || !profile) return null;

  const parseCsv = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim() || profile.fullName,
          country: country.trim(),
          learningLevel,
          bio: bio.trim(),
          interests: parseCsv(interestsText),
          skillsToTeach: parseCsv(teachText),
          skillsToLearn: parseCsv(learnText),
          allowDirectMessages,
        }),
      });
      await refreshWorkspace();
      setStatus({ type: 'success', text: 'Profile and privacy settings saved.' });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      platform: 'OlymGate',
      profile: {
        fullName: profile.fullName,
        username: profile.username,
        country: profile.country,
        learningLevel: profile.learningLevel,
        bio: profile.bio,
        interests: profile.interests,
        skillsToTeach: profile.skillsToTeach,
        skillsToLearn: profile.skillsToLearn,
        reputationPoints: profile.reputationPoints,
      },
      digitalSkillBadges: badgeData?.earnedBadges ?? [],
      memories: data.memory,
      projects: myProjects,
      applications: data.applications,
      serviceOrders: data.serviceOrders,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `olymgate-portfolio-${profile.username || 'student'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ type: 'success', text: 'Your OlymGate portfolio & data export was downloaded.' });
  };

  const visibleBadges: EvaluatedSkillBadge[] = useMemo(() => {
    if (!badgeData) return [];
    if (badgeFilter === 'earned') return badgeData.earnedBadges;
    if (badgeFilter === 'progress') return badgeData.inProgressBadges;
    return [...badgeData.earnedBadges, ...badgeData.inProgressBadges];
  }, [badgeData, badgeFilter]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="meta-label">Student Portfolio &amp; Digital Credentials</p>
          <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">My Profile</h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Track verified digital skill badges earned from completed missions and projects, showcase your work, and manage privacy.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportData} className="galaxy-btn text-xs">
            <Download className="w-4 h-4" />
            <span>Export My Data</span>
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="galaxy-btn text-xs text-rose-400 border-rose-500/30"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Portfolio Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="galaxy-card p-4">
          <p className="meta-label">Skill Badges</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
            <Trophy className="w-5 h-5 text-[var(--og-accent)]" />
            <span>
              {badgeData?.summary.earnedCount ?? 0}
              <span className="text-sm font-normal text-[var(--og-muted)]">
                /{badgeData?.summary.totalCount ?? 8}
              </span>
            </span>
          </p>
        </div>
        <div className="galaxy-card p-4">
          <p className="meta-label">Reputation</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
            <Award className="w-5 h-5 text-[var(--og-accent)]" />
            {profile.reputationPoints + (isGuest ? (badgeData?.summary.totalBadgeXp ?? 0) : 0)}
          </p>
        </div>
        <div className="galaxy-card p-4">
          <p className="meta-label">Projects</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
            <FolderKanban className="w-5 h-5 text-[var(--og-accent)]" />
            {myProjects.length}
          </p>
        </div>
        <div className="galaxy-card p-4">
          <p className="meta-label">Privacy</p>
          <p className="mt-1.5 text-sm font-semibold text-emerald-400 inline-flex items-center gap-1.5">
            <Shield className="w-4 h-4" />
            Protected
          </p>
        </div>
      </div>

      {/* Verified Digital Skill Badges Showcase */}
      <section
        data-testid="digital-skill-badges-section"
        className="galaxy-card p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="meta-label">Automatically Awarded on Mission &amp; Project Completion</p>
            <h2 className="mt-1 text-lg font-semibold text-[var(--og-text-strong)]">
              Digital Skill Badges
            </h2>
            <p className="mt-0.5 text-xs text-[var(--og-muted)]">
              Complete missions, timeline tasks, and innovation projects to unlock verified credentials on your profile.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Filter skill badges"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)]"
            >
              {(
                [
                  { id: 'all', label: `All (${badgeData?.summary.totalCount ?? 8})` },
                  { id: 'earned', label: `Earned (${badgeData?.summary.earnedCount ?? 0})` },
                  {
                    id: 'progress',
                    label: `Locked (${badgeData?.inProgressBadges.length ?? 0})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={badgeFilter === tab.id}
                  onClick={() => setBadgeFilter(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    badgeFilter === tab.id
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="galaxy-btn text-xs"
              >
                <span>Open Missions &amp; Tasks</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Overall Badge Progress Bar */}
        {badgeData && (
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--og-text-strong)]">
                  Credential Mastery ({badgeData.summary.completionPct}%)
                </span>
                <span className="font-mono text-[var(--og-muted)]">
                  +{badgeData.summary.totalBadgeXp} Badge XP · {badgeData.summary.completedMissionsCount} Missions · {badgeData.summary.completedTasksCount} Tasks
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--og-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#ff6b00] via-[#ec4899] to-[#38bdf8] transition-all duration-500"
                  style={{ width: `${Math.max(4, badgeData.summary.completionPct)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {badgesLoading ? (
          <div className="py-8 text-center text-xs text-[var(--og-muted)]">
            Evaluating your missions and projects for skill badges…
          </div>
        ) : visibleBadges.length === 0 ? (
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-6 text-center space-y-2">
            <Trophy className="w-7 h-7 mx-auto text-[var(--og-muted)]" />
            <p className="text-sm font-semibold text-[var(--og-text-strong)]">
              No earned badges in this filter yet
            </p>
            <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
              Complete a mission, check off 3 timeline tasks, or publish a project in Innovation Lab to earn your first verified Digital Skill Badge.
            </p>
            {onNavigate && (
              <div className="pt-1 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('missions')}
                  className="galaxy-btn-primary text-xs"
                >
                  Start a Mission
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('create')}
                  className="galaxy-btn text-xs"
                >
                  Build a Project
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleBadges.map((badge) => (
              <article
                key={badge.id}
                data-testid={`skill-badge-${badge.id}`}
                data-earned={badge.earned ? 'true' : 'false'}
                className={`rounded-xl border p-4 transition-all ${
                  badge.earned
                    ? 'bg-[var(--og-bg)] border-[var(--og-border-strong)] shadow-sm'
                    : 'bg-[var(--og-bg)]/60 border-[var(--og-border)] opacity-85'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                    style={
                      badge.earned
                        ? {
                            backgroundColor: `${badge.accentHex}1f`,
                            borderColor: `${badge.accentHex}66`,
                            color: badge.accentHex,
                            boxShadow: `0 0 18px ${badge.accentHex}2a`,
                          }
                        : {
                            backgroundColor: 'var(--og-surface-2)',
                            borderColor: 'var(--og-border)',
                            color: 'var(--og-muted)',
                          }
                    }
                  >
                    {renderBadgeIcon(badge.iconKey, 'w-5 h-5')}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                          {badge.title}
                        </h3>
                        <p className="text-[11px] text-[var(--og-muted)] truncate">
                          {badge.subtitle} · <span className="capitalize">{badge.tier}</span> · +{badge.xpReward} XP
                        </p>
                      </div>

                      {badge.earned ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Earned</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--og-muted)] shrink-0">
                          <Lock className="w-3 h-3" />
                          <span className="font-mono">
                            {badge.progressCurrent}/{badge.progressTarget}
                          </span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[var(--og-text)] leading-relaxed">
                      {badge.earned && badge.triggerLabel
                        ? badge.triggerLabel
                        : badge.criteriaText}
                    </p>

                    {badge.earned ? (
                      <p className="text-[11px] text-[var(--og-muted)] font-mono">
                        Verified on OlymGate{badge.earnedAt ? ` · ${formatEarnedDate(badge.earnedAt)}` : ''}
                      </p>
                    ) : (
                      <div className="pt-1 space-y-1">
                        <div className="h-1.5 rounded-full bg-[var(--og-surface-2)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${badge.progressPct}%`,
                              backgroundColor: badge.accentHex,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {status && (
        <div
          role="status"
          className={`galaxy-card px-4 py-3 text-xs ${
            status.type === 'success'
              ? 'border-emerald-500/40 text-emerald-300'
              : 'border-rose-500/40 text-rose-300'
          }`}
        >
          {status.text}
        </div>
      )}

      {/* Editable Profile & Privacy Form */}
      <form onSubmit={handleSaveProfile} className="galaxy-card p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
          Profile &amp; Academic Identity
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-fullname" className="meta-label block mb-1.5">
              Full Name
            </label>
            <input
              id="prof-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="galaxy-input"
            />
          </div>
          <div>
            <label htmlFor="prof-country" className="meta-label block mb-1.5">
              Country / Region
            </label>
            <input
              id="prof-country"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="galaxy-input"
            />
          </div>
          <div>
            <label htmlFor="prof-level" className="meta-label block mb-1.5">
              Education / Learning Level
            </label>
            <select
              id="prof-level"
              value={learningLevel}
              onChange={(e) =>
                setLearningLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')
              }
              className="galaxy-input"
            >
              <option value="beginner">Beginner (School / Foundations)</option>
              <option value="intermediate">Intermediate (High School / Undergrad)</option>
              <option value="advanced">Advanced (Research / Honors / Grad)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="prof-bio" className="meta-label block mb-1.5">
            Portfolio Bio
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your learning goals, favorite projects, and what you want to build..."
            className="galaxy-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-interests" className="meta-label block mb-1.5">
              Interests (comma-separated)
            </label>
            <input
              id="prof-interests"
              type="text"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              className="galaxy-input"
            />
          </div>
          <div>
            <label htmlFor="prof-teach" className="meta-label block mb-1.5">
              Skills I Can Teach
            </label>
            <input
              id="prof-teach"
              type="text"
              value={teachText}
              onChange={(e) => setTeachText(e.target.value)}
              className="galaxy-input"
            />
          </div>
          <div>
            <label htmlFor="prof-learn" className="meta-label block mb-1.5">
              Skills I Want to Learn
            </label>
            <input
              id="prof-learn"
              type="text"
              value={learnText}
              onChange={(e) => setLearnText(e.target.value)}
              className="galaxy-input"
            />
          </div>
        </div>

        {/* Privacy Controls */}
        <div className="pt-4 border-t border-[var(--og-border)] space-y-3">
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] cursor-pointer">
            <input
              type="checkbox"
              checked={allowDirectMessages}
              onChange={(e) => setAllowDirectMessages(e.target.checked)}
              className="mt-0.5 accent-[var(--og-accent)]"
            />
            <span className="text-xs text-[var(--og-text)]">
              <strong className="text-[var(--og-text-strong)] block">
                Allow direct messages from connected students
              </strong>
              Email addresses, phone numbers, and guardian contacts are never shown in peer search results.
            </span>
          </label>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="galaxy-btn-primary">
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile & Privacy'}</span>
          </button>
        </div>
      </form>

      {/* Portfolio Projects Showcase */}
      {myProjects.length > 0 && (
        <section className="galaxy-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
            Portfolio Projects &amp; Collaborations
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {myProjects.map((proj) => (
              <div
                key={proj.id}
                className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[var(--og-text-strong)]">{proj.title}</p>
                  <span className="galaxy-chip capitalize">{proj.stage}</span>
                </div>
                <p className="text-xs text-[var(--og-muted)]">{proj.field}</p>
                <p className="text-xs text-[var(--og-text)] line-clamp-2">
                  {proj.solutionSummary}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
