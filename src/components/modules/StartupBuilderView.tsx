import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import {
  STARTUP_STEPS,
  computeStartupCompletionPct,
  type StartupDraftMap,
} from '../../utils/ecosystemNavRules';

const STARTUP_STORAGE_KEY_PREFIX = 'olymgate_startup_builder_v1:';

interface StartupSavedState {
  ventureName: string;
  field: string;
  drafts: StartupDraftMap;
}

const EMPTY_STARTUP_STATE: StartupSavedState = {
  ventureName: '',
  field: 'EdTech & Student Tools',
  drafts: {},
};

function loadStartupState(uid: string | null): StartupSavedState {
  if (!uid) return EMPTY_STARTUP_STATE;
  try {
    const raw = localStorage.getItem(`${STARTUP_STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) return EMPTY_STARTUP_STATE;
    const parsed = JSON.parse(raw) as StartupSavedState;
    return {
      ventureName: parsed.ventureName || '',
      field: parsed.field || 'EdTech & Student Tools',
      drafts: parsed.drafts || {},
    };
  } catch {
    return EMPTY_STARTUP_STATE;
  }
}

export const StartupBuilderView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const activeUid = data?.isAuthenticated && data?.profile?.uid ? data.profile.uid : null;
  const [state, setState] = useState<StartupSavedState>(() => loadStartupState(activeUid));
  const [stepIdx, setStepIdx] = useState(0);
  const [aiFeedback, setAiFeedback] = useState<Record<string, string>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [readinessChecks, setReadinessChecks] = useState({
    problemClear: true,
    targetUsersInterviewed: 3,
    prototypeBuilt: false,
    technicalTestsPassing: false,
    pricingTransparent: false,
    legalAgeChecked: false,
    privacySecurityReviewed: false,
    supportDisputePlan: false,
    analyticsFeedbackReady: false,
    launchAnnouncementDrafted: false,
  });
  const [readinessReport, setReadinessReport] = useState<{
    readinessScore: number;
    stageLabel: string;
    completedStages: number;
    totalStages: number;
    stageBreakdown: Array<{ stage: number; name: string; passed: boolean; actionHint: string }>;
    honestDisclaimer: string;
  } | null>(null);
  const [readinessBusy, setReadinessBusy] = useState(false);

  useEffect(() => {
    setState(loadStartupState(activeUid));
    setAiFeedback({});
    setStatusMsg(null);
  }, [activeUid]);

  const currentStep = STARTUP_STEPS[stepIdx];
  const currentDraft = state.drafts[currentStep.key] ?? { notes: '', completedChecks: [] };
  const completionPct = useMemo(
    () => computeStartupCompletionPct(state.drafts),
    [state.drafts]
  );

  const saveState = (next: StartupSavedState) => {
    setState(next);
    if (!activeUid) return;
    try {
      localStorage.setItem(`${STARTUP_STORAGE_KEY_PREFIX}${activeUid}`, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const updateStepNotes = (notes: string) => {
    saveState({
      ...state,
      drafts: {
        ...state.drafts,
        [currentStep.key]: { ...currentDraft, notes },
      },
    });
  };

  const toggleChecklistItem = (item: string) => {
    const exists = currentDraft.completedChecks.includes(item);
    const nextChecks = exists
      ? currentDraft.completedChecks.filter((c) => c !== item)
      : [...currentDraft.completedChecks, item];
    saveState({
      ...state,
      drafts: {
        ...state.drafts,
        [currentStep.key]: { ...currentDraft, completedChecks: nextChecks },
      },
    });
  };

  const handleAskStepCoach = async () => {
    setAiLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/omnigen', {
        method: 'POST',
        body: JSON.stringify({
          prompt: `Act as an honest, practical student startup mentor for Step ${currentStep.title} of "${state.ventureName || 'Untitled Student Venture'}" (Field: ${state.field}).
Student notes so far: "${currentDraft.notes || '(No notes yet)'}".
Give 3 concrete, actionable improvements, 2 tough assumptions to validate with real users, and any relevant legal/age/safety reminders. Do not promise guaranteed revenue or success.`,
          aiName: 'OlymGate Venture Coach',
        }),
      });
      setAiFeedback((prev) => ({ ...prev, [currentStep.key]: res.text || '' }));
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reach AI step coach.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handlePublishToInnovationLab = async () => {
    const title = state.ventureName.trim();
    const ideaNotes = state.drafts.idea?.notes?.trim() || currentDraft.notes.trim();
    if (!title || !ideaNotes) {
      setStatusMsg({
        type: 'error',
        text: 'Add a venture name and at least a brief Step 1 Idea summary before publishing to Innovation Lab.',
      });
      return;
    }
    setPublishing(true);
    setStatusMsg(null);
    try {
      const solution =
        state.drafts.prototype?.notes?.trim() ||
        state.drafts.businessDesign?.notes?.trim() ||
        ideaNotes;
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title,
          field: state.field || 'Entrepreneurship',
          problemStatement: ideaNotes,
          solutionSummary: solution,
          stage: completionPct >= 60 ? 'prototype' : 'concept',
        }),
      });
      await refreshWorkspace();
      setStatusMsg({
        type: 'success',
        text: `"${title}" has been published to the Innovation Lab so teammates and mentors can collaborate.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not publish venture.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleRunReadinessAssessment = async () => {
    setReadinessBusy(true);
    try {
      const res = await apiFetch<{
        assessment: {
          readinessScore: number;
          stageLabel: string;
          completedStages: number;
          totalStages: number;
          stageBreakdown: Array<{ stage: number; name: string; passed: boolean; actionHint: string }>;
          honestDisclaimer: string;
        };
      }>('/api/engines/product-readiness', {
        method: 'POST',
        body: JSON.stringify({
          productName: state.ventureName || 'Student Venture',
          ...readinessChecks,
        }),
      });
      setReadinessReport(res.assessment);
    } catch {
      // ignore error
    } finally {
      setReadinessBusy(false);
    }
  };

  const isMinor = (data?.profile.age ?? 18) < 18;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="meta-label">Guided 8-Step Startup Builder</p>
          <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">Build Your Business</h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Move systematically from problem discovery to prototype, branding, launch, and safe operations.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePublishToInnovationLab}
          disabled={publishing}
          className="galaxy-btn-primary text-xs sm:text-sm"
        >
          {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
          <span>Publish to Innovation Lab</span>
        </button>
      </div>

      {/* Honest Legal, Age & Non-Profitability Guidance (Section 13) */}
      <div className="galaxy-card p-4 flex items-start gap-3 border-amber-500/30">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--og-text)] leading-relaxed">
          <strong className="text-[var(--og-text-strong)]">Responsible Entrepreneurship Notice:</strong>{' '}
          Starting a business involves real risk and financial profitability is never guaranteed.
          {isMinor
            ? ' Because you are under 18, consult a parent or legal guardian before signing contracts, opening payment accounts, or registering a legal entity.'
            : ' Always verify local business registration, tax rules, consumer laws, and payment compliance before accepting customer money.'}
        </p>
      </div>

      {/* Venture Header + Completion Progress */}
      <section className="galaxy-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7">
            <label htmlFor="startup-venture-name" className="meta-label block mb-1.5">
              Venture / Project Name
            </label>
            <input
              id="startup-venture-name"
              type="text"
              value={state.ventureName}
              onChange={(e) => saveState({ ...state, ventureName: e.target.value })}
              placeholder="e.g., CampusPrint Eco, StudyLens Robotics..."
              className="galaxy-input"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="startup-venture-field" className="meta-label block mb-1.5">
              Industry / Sector
            </label>
            <input
              id="startup-venture-field"
              type="text"
              value={state.field}
              onChange={(e) => saveState({ ...state, field: e.target.value })}
              placeholder="e.g., EdTech, Clean Energy, Local Services"
              className="galaxy-input"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--og-muted)]">8-Step Builder Completion</span>
            <span className="font-mono font-semibold text-[var(--og-accent)]">{completionPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--og-bg)] border border-[var(--og-border)] overflow-hidden">
            <div
              className="h-full bg-[var(--og-accent)] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </section>

      {statusMsg && (
        <div
          role="status"
          className={`galaxy-card px-4 py-3 text-xs ${
            statusMsg.type === 'success'
              ? 'border-emerald-500/40 text-emerald-300'
              : 'border-rose-500/40 text-rose-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* 8-Step Horizontal Stepper */}
      <nav aria-label="Startup Builder Steps" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {STARTUP_STEPS.map((step, idx) => {
          const entry = state.drafts[step.key];
          const done =
            entry &&
            entry.notes.trim().length >= 15 &&
            entry.completedChecks.length === step.checklist.length;
          const active = idx === stepIdx;
          return (
            <button
              key={step.key}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--og-accent)] text-white border-[var(--og-accent)]'
                  : done
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-[var(--og-text-strong)]'
                    : 'bg-[var(--og-surface)] border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] opacity-80 font-mono">
                <span>STEP {step.stepNumber}</span>
                {done && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
              </div>
              <p className="mt-0.5 text-xs font-semibold truncate">{step.shortTitle}</p>
            </button>
          );
        })}
      </nav>

      {/* Active Step Editor */}
      <section className="galaxy-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--og-text-strong)]">
              {currentStep.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--og-muted)]">{currentStep.promptHint}</p>
          </div>
          <button
            type="button"
            onClick={handleAskStepCoach}
            disabled={aiLoading}
            className="galaxy-btn text-xs"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />}
            <span>{aiLoading ? 'Reviewing...' : 'AI Critique This Step'}</span>
          </button>
        </div>

        <div>
          <label htmlFor={`step-notes-${currentStep.key}`} className="meta-label block mb-1.5">
            Your Working Notes
          </label>
          <textarea
            id={`step-notes-${currentStep.key}`}
            rows={5}
            value={currentDraft.notes}
            onChange={(e) => updateStepNotes(e.target.value)}
            placeholder={currentStep.placeholder}
            className="galaxy-input"
          />
        </div>

        {/* Step Verification Checklist */}
        <div className="space-y-2">
          <p className="meta-label">Step Readiness Checklist</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {currentStep.checklist.map((item) => {
              const checked = currentDraft.completedChecks.includes(item);
              return (
                <label
                  key={item}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer hover:border-[var(--og-border-strong)]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleChecklistItem(item)}
                    className="mt-0.5 accent-[var(--og-accent)]"
                  />
                  <span>{item}</span>
                </label>
              );
            })}
          </div>
        </div>

        {aiFeedback[currentStep.key] && (
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2">
            <p className="meta-label">OlymGate Venture Coach Feedback</p>
            <AiFormattedAnswer content={aiFeedback[currentStep.key]} />
          </div>
        )}

        {/* Prev / Next Navigation */}
        <div className="flex items-center justify-between pt-2 border-t border-[var(--og-border)]">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="galaxy-btn text-xs"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous Step</span>
          </button>
          <span className="text-xs text-[var(--og-muted)] font-mono">
            Step {stepIdx + 1} of {STARTUP_STEPS.length}
          </span>
          <button
            type="button"
            disabled={stepIdx === STARTUP_STEPS.length - 1}
            onClick={() => setStepIdx((i) => Math.min(STARTUP_STEPS.length - 1, i + 1))}
            className="galaxy-btn-primary text-xs"
          >
            <span>Next Step</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Engine 9: 10-Stage Product Readiness Engine */}
      <section className="galaxy-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="meta-label">Product Readiness Engine (10-Stage Check)</p>
            <h2 className="mt-0.5 text-base font-semibold text-[var(--og-text-strong)]">
              Evaluate Launch Preparedness Honestly
            </h2>
            <p className="text-xs text-[var(--og-muted)] mt-0.5">
              Self-audit 10 practical engineering, legal, safety, and user-discovery milestones before public launch.
            </p>
          </div>
          <button
            type="button"
            disabled={readinessBusy}
            onClick={() => void handleRunReadinessAssessment()}
            className="galaxy-btn-primary text-xs"
          >
            {readinessBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Run 10-Stage Readiness Audit</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)]">
            <span className="text-[var(--og-text)]">Users Interviewed</span>
            <input
              type="number"
              min={0}
              max={200}
              value={readinessChecks.targetUsersInterviewed}
              onChange={(e) =>
                setReadinessChecks((prev) => ({
                  ...prev,
                  targetUsersInterviewed: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-16 px-2 py-1 rounded bg-[var(--og-surface)] border border-[var(--og-border)] text-right font-mono text-[var(--og-text-strong)]"
            />
          </label>
          {(
            [
              ['problemClear', '1. Problem clearly defined'],
              ['prototypeBuilt', '3. Working prototype built'],
              ['technicalTestsPassing', '4. Quality tests passing'],
              ['pricingTransparent', '5. Pricing & fees transparent'],
              ['legalAgeChecked', '6. Legal & age rules checked'],
              ['privacySecurityReviewed', '7. Privacy & security reviewed'],
              ['supportDisputePlan', '8. Support & refund plan'],
              ['analyticsFeedbackReady', '9. User feedback loop ready'],
              ['launchAnnouncementDrafted', '10. Launch post drafted'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] cursor-pointer text-[var(--og-text)]"
            >
              <input
                type="checkbox"
                checked={readinessChecks[key]}
                onChange={(e) =>
                  setReadinessChecks((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                className="accent-[var(--og-accent)]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        {readinessReport && (
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                Score: <span className="text-[var(--og-accent)] font-mono">{readinessReport.readinessScore}/100</span> · {readinessReport.stageLabel} ({readinessReport.completedStages}/{readinessReport.totalStages} stages)
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {readinessReport.stageBreakdown
                .filter((s) => !s.passed)
                .slice(0, 4)
                .map((s) => (
                  <div
                    key={s.stage}
                    className="p-2.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)]"
                  >
                    <p className="font-semibold text-[var(--og-text-strong)]">
                      Next Action #{s.stage}: {s.name}
                    </p>
                    <p className="text-[var(--og-muted)] mt-0.5">{s.actionHint}</p>
                  </div>
                ))}
            </div>
            <p className="text-[11px] text-[var(--og-muted)] leading-relaxed">
              {readinessReport.honestDisclaimer}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
