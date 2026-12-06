import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ActionApplicationRecord, OpportunityRecord } from '../../types/olymgate';

const SHAREABLE_FIELDS = [
  'Full Name',
  'Email Address',
  'Country & Academic Level',
  'Interests & Skills Summary',
  'Project Portfolio Highlights',
];

export const ActionAgentView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [selectedOpp, setSelectedOpp] = useState<OpportunityRecord | null>(null);
  const [sharedFields, setSharedFields] = useState<string[]>([
    'Full Name',
    'Country & Academic Level',
    'Interests & Skills Summary',
  ]);
  const [consentGranted, setConsentGranted] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  if (!data) return null;

  const toggleField = (field: string) => {
    setSharedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handlePrepareApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/action-agent/prepare', {
        method: 'POST',
        body: JSON.stringify({
          opportunityId: selectedOpp.id,
          consentGranted,
          sharedFields,
          customNote,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Application packet prepared for ${selectedOpp.title}. Review it below before opening the official portal manually.`,
      });
      setSelectedOpp(null);
      setConsentGranted(false);
      setCustomNote('');
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to prepare application.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (app: ActionApplicationRecord, status: string) => {
    await apiFetch(`/api/action-agent/applications/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await refreshWorkspace();
  };

  const handleToggleChecklist = async (app: ActionApplicationRecord, index: number) => {
    const next = app.documentsChecklist.map((item, idx) =>
      idx === index ? { ...item, ready: !item.ready } : item
    );
    await apiFetch(`/api/action-agent/applications/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ documentsChecklist: next }),
    });
    await refreshWorkspace();
  };

  return (
    <div className="space-y-9">
      <div className="border-b border-[#9d8df1]/25 pb-6">
        <p className="meta-label">Connected Application Assistant</p>
        <h1 className="mt-3 galaxy-heading text-5xl sm:text-[4.25rem]">ACTION AGENT</h1>
        <p className="mt-4 text-sm sm:text-base font-light text-[#f0f0ff]/75 max-w-2xl leading-relaxed">
          Prepare scholarship, hackathon, and internship applications with structured checklists and
          draft statements. Action Agent always asks explicit permission, shows every shared field,
          and hands off to the official website for your manual login, CAPTCHA, and final submission.
        </p>
      </div>

      {/* User Control Protocol Notice Pane (Variation 9 Signature) */}
      <div className="notice-pane p-5 flex items-start gap-3.5">
        <ShieldCheck className="w-5 h-5 text-[#9d8df1] shrink-0 mt-0.5" />
        <p className="font-mono text-xs sm:text-[0.8rem] text-[#f0f0ff]/90 leading-relaxed">
          <span className="font-bold text-[#9d8df1]">USER CONTROL PROTOCOL:</span> OlymGate never
          stores third-party passwords, never bypasses CAPTCHAs or website authentication, and never
          submits an external application without your direct manual confirmation.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`border p-4 text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Permission & Consent Preparation Form */}
      {selectedOpp && (
        <form onSubmit={handlePrepareApplication} className="galactic-card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#9d8df1]/30 pb-4">
            <div>
              <p className="meta-label">Permission &amp; Data-Sharing Review</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                {selectedOpp.title}
              </h2>
              <p className="text-xs text-[#f0f0ff]/65 mt-0.5">
                {selectedOpp.organization} · Eligibility: {selectedOpp.eligibility}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedOpp(null)}
              className="meta-label hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div>
            <p className="text-xs font-mono uppercase tracking-[0.1em] text-[#9d8df1] mb-2.5">
              1. Choose exactly which profile fields to include in this packet:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SHAREABLE_FIELDS.map((field) => (
                <label
                  key={field}
                  className="flex items-center gap-2.5 p-2.5 bg-[#0a0a18] border border-[#9d8df1]/30 text-xs text-[#f0f0ff] cursor-pointer hover:border-[#9d8df1]"
                >
                  <input
                    type="checkbox"
                    checked={sharedFields.includes(field)}
                    onChange={() => toggleField(field)}
                    className="accent-[#9d8df1]"
                  />
                  <span>{field}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="action-custom-note" className="block meta-label mb-1.5">
              2. Goals or achievements to emphasize (optional)
            </label>
            <textarea
              id="action-custom-note"
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Mention relevant coursework, prototypes, or research focus..."
              className="w-full p-3 bg-[#0a0a18] border border-[#9d8df1]/35 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>

          <label className="flex items-start gap-3 p-3.5 notice-pane text-xs text-[#f0f0ff]/90 cursor-pointer">
            <input
              type="checkbox"
              checked={consentGranted}
              onChange={(e) => setConsentGranted(e.target.checked)}
              className="mt-0.5 accent-[#9d8df1]"
            />
            <span>
              I explicitly permit OlymGate Action Agent to prepare an application packet using the
              checked fields above. I understand final login, CAPTCHA verification, and submission
              take place manually on the official organization website.
            </span>
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setSelectedOpp(null)}
              className="btn-orbit px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2 text-xs"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Prepare Authorized Packet</span>
            </button>
          </div>
        </form>
      )}

      {/* Supported Scholarships & Registrations Grid (Signature Galactic Cards) */}
      <section className="space-y-5">
        <h2 className="font-display text-2xl font-extrabold text-white">
          Supported Scholarships &amp; Registrations
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {data.opportunities.map((opp) => (
            <div
              key={opp.id}
              className="galactic-card galactic-card-hover p-7 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <p className="meta-label">
                  {opp.category} · Due {opp.deadline}
                </p>
                <h3 className="font-display text-2xl font-extrabold text-white leading-tight">
                  {opp.title}
                </h3>
                <p className="font-mono text-xs text-[#f0f0ff]/65">{opp.organization}</p>
                <p className="text-sm font-light text-[#f0f0ff]/75 leading-relaxed">
                  {opp.eligibility}
                </p>
              </div>
              <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#9d8df1]/25">
                <span className="font-mono tabular-nums text-base font-bold text-[#9d8df1]">
                  {opp.rewardOrGrant}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOpp(opp);
                    setFeedback(null);
                  }}
                  className="btn-orbit px-4 py-2 text-xs whitespace-nowrap"
                >
                  Prepare Packet
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Saved Application Packets & Final Review Tracker */}
      <section className="space-y-5 pt-2">
        <h2 className="font-display text-2xl font-extrabold text-white">
          Your Application Tracker ({data.applications.length})
        </h2>
        {data.applications.length === 0 ? (
          <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-10 text-center">
            <FileCheck2 className="w-8 h-8 text-[#9d8df1]/60 mx-auto mb-3" />
            <p className="text-sm font-semibold text-white">No application drafts yet</p>
            <p className="mt-1 text-xs text-[#f0f0ff]/65">
              Choose a verified scholarship, hackathon, or internship above to prepare a
              permission-reviewed packet.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {data.applications.map((app) => {
              const opp = data.opportunities.find((o) => o.id === app.opportunityId);
              return (
                <div key={app.id} className="galactic-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#9d8df1]/25 pb-3">
                    <div>
                      <h3 className="font-display text-xl font-extrabold text-white">
                        {app.opportunityTitle}
                      </h3>
                      <p className="font-mono text-[11px] text-[#f0f0ff]/65 mt-0.5">
                        Status: {app.status.replace(/_/g, ' ')} · Shared:{' '}
                        {app.sharedFields.join(', ')}
                      </p>
                    </div>
                    {opp && (
                      <a
                        href={opp.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleUpdateStatus(app, 'manual_portal_opened')}
                        className="btn-orbit inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap"
                      >
                        <span>Open Official Portal (Manual)</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="text-xs font-light text-[#f0f0ff]/85 leading-relaxed whitespace-pre-wrap bg-[#090918] border border-[#9d8df1]/25 p-4">
                    {app.draftSummary}
                  </div>

                  <div>
                    <p className="meta-label mb-2">Required Documents &amp; Final Review</p>
                    <div className="space-y-1.5">
                      {app.documentsChecklist.map((doc, idx) => (
                        <label
                          key={doc.name}
                          className="flex items-center gap-2.5 text-xs text-[#f0f0ff]/85 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={doc.ready}
                            onChange={() => handleToggleChecklist(app, idx)}
                            className="accent-[#9d8df1]"
                          />
                          <span className={doc.ready ? 'line-through text-[#f0f0ff]/40' : ''}>
                            {doc.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#9d8df1]/25">
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(app, 'submitted')}
                      className="btn-orbit-solid px-4 py-2 text-xs"
                    >
                      Mark Submitted After Manual Review
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
