import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Globe,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { OmnarisLogo } from './OmnarisLogo';
import {
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  OMNARIS_BRAND_NAME,
} from '../utils/olymgateAiConfig';

export interface ParsedShareTarget {
  type: 'profile' | 'project' | 'resource';
  id: string;
}

export function parseShareQuery(search: string): ParsedShareTarget | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('share')?.trim();
    if (!raw) return null;
    const colonIdx = raw.indexOf(':');
    if (colonIdx <= 0) return null;
    const type = raw.slice(0, colonIdx).toLowerCase();
    const id = raw.slice(colonIdx + 1).trim();
    if (!id) return null;
    if (type === 'profile' || type === 'project' || type === 'resource') {
      return { type, id };
    }
    return null;
  } catch {
    return null;
  }
}

interface PublicProfilePayload {
  profile: {
    fullName: string;
    username: string;
    role: string;
    learningLevel: string;
    country: string;
    bio: string;
    interests: string[];
    skillsToTeach: string[];
    skillsToLearn: string[];
    isVerified: boolean;
    reputationPoints: number;
  };
  projects: Array<{
    id: number;
    title: string;
    field: string;
    stage: string;
    solutionSummary: string;
  }>;
}

interface PublicProjectPayload {
  project: {
    id: number;
    title: string;
    creatorName: string;
    field: string;
    stage: string;
    problemStatement: string;
    solutionSummary: string;
    teamMembersCount: number;
  };
}

interface PublicResourcePayload {
  resource: {
    id: number;
    title: string;
    subject: string;
    authorName: string;
    licenseNote: string;
    summary: string;
    contentExcerpt: string;
  };
}

interface PublicShareViewProps {
  target: ParsedShareTarget;
  onExitShare: () => void;
}

export const PublicShareView: React.FC<PublicShareViewProps> = ({ target, onExitShare }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<PublicProfilePayload | null>(null);
  const [projectData, setProjectData] = useState<PublicProjectPayload | null>(null);
  const [resourceData, setResourceData] = useState<PublicResourcePayload | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const endpoint =
          target.type === 'profile'
            ? `/api/share/profile/${encodeURIComponent(target.id)}`
            : target.type === 'project'
              ? `/api/share/project/${encodeURIComponent(target.id)}`
              : `/api/share/resource/${encodeURIComponent(target.id)}`;
        const res = await fetch(endpoint);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Shared item not found.');
        }
        if (!active) return;
        if (target.type === 'profile') setProfileData(body as PublicProfilePayload);
        if (target.type === 'project') setProjectData(body as PublicProjectPayload);
        if (target.type === 'resource') setResourceData(body as PublicResourcePayload);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load shared content.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [target.id, target.type]);

  const handleCopyUrl = () => {
    try {
      void navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-[var(--og-bg)] text-[var(--og-text)] flex flex-col">
      <header className="h-14 px-4 sm:px-6 border-b border-[var(--og-border)] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExitShare}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--og-text-strong)] hover:opacity-85 cursor-pointer"
        >
          <img
            src={OLYMGATE_LOGO_URL}
            alt="OlymGate logo"
            className="w-7 h-7 rounded-full object-cover"
          />
          <span className="font-display font-semibold">{OLYMGATE_BRAND_NAME}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-text-strong)] cursor-pointer"
          >
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedLink ? 'Link Copied' : 'Copy Share Link'}</span>
          </button>
          <button
            type="button"
            onClick={onExitShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--og-accent)] text-white hover:opacity-90 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open {OLYMGATE_BRAND_NAME}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-10 flex flex-col items-center">
        <div className="mb-6">
          <OmnarisLogo
            variant="hero"
            sizeClass="w-24 sm:w-28 h-auto"
            onClick={onExitShare}
            title={`Open ${OMNARIS_BRAND_NAME}`}
          />
        </div>

        {loading ? (
          <div className="flex flex-col items-center gap-3 py-10 text-sm text-[var(--og-muted)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--og-accent)]" />
            <span>Loading shared {target.type}...</span>
          </div>
        ) : error ? (
          <div className="w-full rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-6 text-center space-y-4">
            <p className="text-base font-semibold text-[var(--og-text-strong)]">{error}</p>
            <p className="text-xs text-[var(--og-muted)]">
              Private profiles, chats, and personal data are never exposed on public links.
            </p>
            <button
              type="button"
              onClick={onExitShare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--og-accent)] text-white cursor-pointer"
            >
              Return to {OLYMGATE_BRAND_NAME}
            </button>
          </div>
        ) : profileData ? (
          <div className="w-full rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-6 space-y-5 omnaris-fade-in">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[var(--og-accent)] flex items-center justify-center text-white text-xl font-bold shrink-0">
                {profileData.profile.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-semibold text-[var(--og-text-strong)]">
                    {profileData.profile.fullName}
                  </h1>
                  {profileData.profile.isVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400">
                      <ShieldCheck className="w-3 h-3" />
                      Verified Student
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--og-muted)] mt-0.5">
                  @{profileData.profile.username}
                  {profileData.profile.learningLevel ? ` · ${profileData.profile.learningLevel}` : ''}
                  {profileData.profile.country ? ` · ${profileData.profile.country}` : ''}
                </p>
              </div>
            </div>

            {profileData.profile.bio && (
              <p className="text-sm leading-relaxed text-[var(--og-text)]">
                {profileData.profile.bio}
              </p>
            )}

            {profileData.profile.skillsToTeach.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                  Skills Shared
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profileData.profile.skillsToTeach.map((skill) => (
                    <span key={skill} className="galaxy-chip">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profileData.profile.interests.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                  Interests
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profileData.profile.interests.map((interest) => (
                    <span key={interest} className="galaxy-chip">
                      {interest}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profileData.projects.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--og-border)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                  Public Projects ({profileData.projects.length})
                </p>
                <div className="space-y-2">
                  {profileData.projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                          {proj.title}
                        </p>
                        <span className="text-[11px] text-[var(--og-muted)]">
                          {proj.field} · {proj.stage}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--og-muted)]">{proj.solutionSummary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : projectData ? (
          <div className="w-full rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-6 space-y-4 omnaris-fade-in">
            <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
              <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
              <span>Shared Student Project · {projectData.project.field}</span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-[var(--og-text-strong)]">
              {projectData.project.title}
            </h1>
            <div className="space-y-2 text-sm leading-relaxed text-[var(--og-text)]">
              <p>{projectData.project.problemStatement}</p>
              <p className="text-[var(--og-muted)]">{projectData.project.solutionSummary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--og-muted)]">
              <span className="galaxy-chip">Created by {projectData.project.creatorName}</span>
              <span className="galaxy-chip">Stage: {projectData.project.stage}</span>
              <span className="galaxy-chip">
                <UserCircle2 className="w-3.5 h-3.5" />
                {projectData.project.teamMembersCount} members
              </span>
            </div>
          </div>
        ) : resourceData ? (
          <div className="w-full rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-6 space-y-4 omnaris-fade-in">
            <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
              <BookOpen className="w-4 h-4 text-[var(--og-accent)]" />
              <span>
                Shared Learning Resource · {resourceData.resource.subject}
              </span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-[var(--og-text-strong)]">
              {resourceData.resource.title}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--og-text)]">
              {resourceData.resource.summary}
            </p>
            {resourceData.resource.contentExcerpt && (
              <div className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 text-xs leading-relaxed text-[var(--og-muted)]">
                {resourceData.resource.contentExcerpt}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="galaxy-chip">Author: {resourceData.resource.authorName}</span>
              <span className="galaxy-chip">{resourceData.resource.licenseNote}</span>
            </div>
          </div>
        ) : null}

        <p className="mt-8 inline-flex items-center gap-1.5 text-[11px] text-[var(--og-muted)]">
          <Globe className="w-3.5 h-3.5" />
          <span>Public permission-controlled preview · {OLYMGATE_ATTRIBUTION}</span>
        </p>
      </main>
    </div>
  );
};
