import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Globe,
  HelpCircle,
  Loader2,
  Play,
  Terminal,
  Video,
} from 'lucide-react';
import type { CreationMode, OsControlPlan, ReadyDocumentSpec } from '../utils/olymgateAiConfig';
import { buildSafeFilename, buildWordDocHtml } from '../utils/olymgateAiConfig';

interface OsControllerPanelProps {
  accentHex: string;
  busy: boolean;
  latestOsPlan: OsControlPlan | null;
  latestDocument: ReadyDocumentSpec | null;
  onRunCommand: (prompt: string, mode: CreationMode) => void;
  onJumpToSection: (section: 'chat' | 'documents' | 'doubt') => void;
}

interface VirtualApp {
  id: string;
  name: string;
  subtitle: string;
  status: string;
  icon: React.ComponentType<{ className?: string }>;
  quickPrompt: string;
  mode: CreationMode;
  externalUrl?: string;
}

const OS_APPS: VirtualApp[] = [
  {
    id: 'documents',
    name: 'Documents Studio',
    subtitle: 'Draft, polish & export Word/MD docs',
    status: 'Ready',
    icon: FileText,
    quickPrompt:
      'Prepare a complete executive project report document ready to present and download',
    mode: 'document',
    externalUrl: 'https://docs.google.com/document/u/0/',
  },
  {
    id: 'inmeet',
    name: 'In-Meet & Meetings',
    subtitle: 'Join Meet, agenda, talking points & live Q&A',
    status: 'Standby',
    icon: Video,
    quickPrompt:
      'Get me completely ready for my upcoming Google Meet: prepare my agenda, talking points, ready document, and live doubt-solving FAQ',
    mode: 'os',
    externalUrl: 'https://meet.google.com/new',
  },
  {
    id: 'doubt-solver',
    name: 'Live Doubt Solver',
    subtitle: 'Instant step-by-step problem & exam solver',
    status: 'Active',
    icon: HelpCircle,
    quickPrompt:
      'Explain and solve Bayes Theorem and conditional probability step-by-step with a worked example',
    mode: 'doubt',
  },
  {
    id: 'calendar',
    name: 'Schedule & Calendar',
    subtitle: 'Plan meetings, deadlines & study blocks',
    status: 'Synced',
    icon: Calendar,
    quickPrompt:
      'Create an organized weekly productivity schedule and meeting preparation checklist document',
    mode: 'os',
    externalUrl: 'https://calendar.google.com/',
  },
  {
    id: 'browser',
    name: 'Web & App Builder',
    subtitle: 'Build and launch interactive web tools',
    status: 'Ready',
    icon: Globe,
    quickPrompt:
      'Build a clean interactive personal productivity dashboard web page with task tracker and meeting timer',
    mode: 'web',
  },
  {
    id: 'media',
    name: 'Visual & Video Studio',
    subtitle: 'Generate artwork & 16:9 motion reels',
    status: 'Ready',
    icon: Film,
    quickPrompt:
      'Create a high-impact editorial visual poster and 16:9 motion video reel for a modern tech product launch',
    mode: 'all',
  },
  {
    id: 'files',
    name: 'File & Folder Scripts',
    subtitle: 'Generate macOS .sh & Windows .ps1 launchers',
    status: 'Safe Mode',
    icon: FolderOpen,
    quickPrompt:
      'Create an OS desktop workflow script to organize my project folders, open Docs, and launch my meeting workspace',
    mode: 'os',
  },
  {
    id: 'terminal',
    name: 'Automation Terminal',
    subtitle: 'Cross-app workflow commands & scripts',
    status: 'Ready',
    icon: Terminal,
    quickPrompt:
      'Prepare my study notes document, open Google Meet, and build a desktop automation script for my study session',
    mode: 'os',
  },
];

function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export const OsControllerPanel: React.FC<OsControllerPanelProps> = ({
  accentHex,
  busy,
  latestOsPlan,
  latestDocument,
  onRunCommand,
  onJumpToSection,
}) => {
  const [commandInput, setCommandInput] = useState('');
  const [meetingTopic, setMeetingTopic] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [completedStepIds, setCompletedStepIds] = useState<Record<string, boolean>>({});
  const [activeAppId, setActiveAppId] = useState<string>('inmeet');

  const handleRunOsCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const q = commandInput.trim();
    if (!q || busy) return;
    setCommandInput('');
    onRunCommand(q, 'os');
  };

  const handlePrepareInMeet = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const topic = meetingTopic.trim() || 'Team Project Review & Live Q&A';
    const linkPart = meetingUrl.trim() ? ` Meeting link: ${meetingUrl.trim()}.` : '';
    onRunCommand(
      `Prepare everything for going into my meeting ("${topic}").${linkPart} Make my briefing document ready, prepare clear talking points, agenda, and instant doubt-solving Q&A, plus app launch steps.`,
      'os'
    );
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Natural-Language OS Command Bar */}
      <section className="rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: accentHex }}>
              <Cpu className="w-4 h-4" />
              <span>OlymGate Software OS Controller</span>
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--og-text-strong)]">
              Control Apps, Documents, Meetings &amp; Doubts in One Command
            </h2>
            <p className="mt-1 text-sm text-[var(--og-muted)] max-w-2xl">
              Orchestrate documents, launch web apps, prep before joining In-Meet / Google Meet,
              solve doubts live, and export ready-to-run macOS &amp; Windows automation scripts.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onJumpToSection('documents')}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
            >
              Documents Ready
            </button>
            <button
              type="button"
              onClick={() => onJumpToSection('doubt')}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
            >
              Doubt Solver
            </button>
          </div>
        </div>

        <form onSubmit={handleRunOsCommand} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="os-command-input" className="sr-only">
            Tell OlymGate OS what to control
          </label>
          <input
            id="os-command-input"
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="e.g., Make my internship pitch document ready, prepare my Google Meet talking points, and build a launch script..."
            className="flex-1 px-4 py-3 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
          />
          <button
            type="submit"
            disabled={busy || !commandInput.trim()}
            className="px-5 py-3 rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
            style={{ backgroundColor: accentHex }}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>Run OS Command</span>
          </button>
        </form>
      </section>

      {/* In-Meet & Instant Meeting Readiness Copilot */}
      <section className="rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: accentHex }}
            >
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--og-text-strong)]">
                Going to In-Meet? Instant Meeting &amp; Document Prep
              </h3>
              <p className="text-xs text-[var(--og-muted)]">
                Prepares your documents, agenda, talking points, and live doubt-solving answers before you join.
              </p>
            </div>
          </div>

          <a
            href={meetingUrl.trim().startsWith('https://') ? meetingUrl.trim() : 'https://meet.google.com/new'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] border border-[var(--og-border)]"
          >
            <span>Open Meet</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <form onSubmit={handlePrepareInMeet} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={meetingTopic}
            onChange={(e) => setMeetingTopic(e.target.value)}
            placeholder="Meeting topic (e.g., AI Startup Demo, Client Pitch, Viva)"
            aria-label="Meeting topic"
            className="sm:col-span-5 px-4 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
          />
          <input
            type="url"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            placeholder="Meet / Zoom URL (optional)"
            aria-label="Optional meeting URL"
            className="sm:col-span-4 px-4 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
          />
          <button
            type="submit"
            disabled={busy}
            className="sm:col-span-3 py-2.5 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: accentHex }}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
            <span>Make Docs &amp; Meet Ready</span>
          </button>
        </form>
      </section>

      {/* Active Software OS Plan & Script Runner (appears as soon as a workflow runs) */}
      {latestOsPlan && (
        <section className="rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: accentHex }}>
                Active OS Execution Plan
              </p>
              <h3 className="font-display text-xl font-bold text-[var(--og-text-strong)] mt-0.5">
                {latestOsPlan.objective}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    latestOsPlan.macShellScript,
                    `${buildSafeFilename(latestOsPlan.objective, 'olymgate-os')}.sh`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>macOS / Linux (.sh)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    latestOsPlan.windowsPsScript,
                    `${buildSafeFilename(latestOsPlan.objective, 'olymgate-os')}.ps1`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Windows (.ps1)</span>
              </button>
              {latestDocument && (
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      buildWordDocHtml(latestDocument),
                      `${latestDocument.filenameBase}.doc`,
                      'application/msword'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: accentHex }}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download Ready Doc</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {latestOsPlan.steps.map((step) => {
              const done = step.status === 'done' || Boolean(completedStepIds[step.id]);
              return (
                <div
                  key={step.id}
                  className="p-4 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                      {step.app}
                    </p>
                    <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                      {step.action}
                    </p>
                    <p className="text-xs text-[var(--og-muted)]">{step.commandOrDetail}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCompletedStepIds((prev) => ({ ...prev, [step.id]: !done }))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        done
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{done ? 'Done' : 'Run'}</span>
                    </button>
                    {step.launchUrl && (
                      <a
                        href={step.launchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] underline text-[var(--og-muted)] hover:text-[var(--og-text-strong)]"
                      >
                        <span>Launch</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {latestOsPlan.meetingPrep && (
            <div className="p-4 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)] mb-2">
                  In-Meet Agenda &amp; Talking Points
                </p>
                <ul className="space-y-1.5 text-sm text-[var(--og-text)] list-disc pl-5">
                  {latestOsPlan.meetingPrep.talkingPoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)] mb-2">
                  Instant Live Doubt Q&amp;A
                </p>
                <div className="space-y-2">
                  {latestOsPlan.meetingPrep.quickDoubtFaq.map((qa, i) => (
                    <div key={i} className="text-xs">
                      <p className="font-semibold text-[var(--og-text-strong)]">{qa.question}</p>
                      <p className="text-[var(--og-muted)] mt-0.5">{qa.answer}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Controlled Apps Matrix */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-bold text-[var(--og-text-strong)]">
          Controlled Apps &amp; System Modules
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {OS_APPS.map((app) => {
            const Icon = app.icon;
            const isSelected = activeAppId === app.id;
            return (
              <div
                key={app.id}
                className={`rounded-2xl p-4 bg-[var(--og-surface)] border transition-colors flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-[var(--og-accent)]'
                    : 'border-[var(--og-border)] hover:border-[var(--og-border-strong)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[var(--og-surface-2)] flex items-center justify-center text-[var(--og-text-strong)]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--og-bg)] text-[var(--og-muted)]">
                      {app.status}
                    </span>
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-[var(--og-text-strong)]">{app.name}</p>
                    <p className="text-xs text-[var(--og-muted)] mt-0.5">{app.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActiveAppId(app.id);
                      onRunCommand(app.quickPrompt, app.mode);
                    }}
                    className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: accentHex }}
                  >
                    Control Now
                  </button>
                  {app.externalUrl && (
                    <a
                      href={app.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${app.name} in browser`}
                      className="p-1.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
