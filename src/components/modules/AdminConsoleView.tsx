import React, { useState } from 'react';
import { LogIn, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export const AdminConsoleView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace, signInWithGoogle } = useWorkspace();
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!data) return null;

  const handleResolveReport = async (id: number, status: 'resolved' | 'dismissed') => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Admin sign-in required.');
    }
  };

  const handleToggleVerify = async (uid: string, isVerified: boolean) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/verify-user/${uid}`, {
        method: 'PATCH',
        body: JSON.stringify({ isVerified: !isVerified }),
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Admin sign-in required.');
    }
  };

  const totalTokens = data.usage.reduce((sum, u) => sum + u.promptTokens + u.responseTokens, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Governance &amp; Platform Trust</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">
            Administration &amp; Moderation
          </h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
            Manage account verification, community moderation reports, marketplace oversight, and
            real AI token usage across OlymGate.
          </p>
        </div>
        {!data.isAdmin && (
          <button
            type="button"
            onClick={signInWithGoogle}
            className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap self-start sm:self-auto"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in as Administrator</span>
          </button>
        )}
      </div>

      {!data.isAdmin && (
        <div className="notice-pane p-4 font-mono text-xs text-[#f0f0ff]/85">
          Viewing read-only safety metrics. Account verification toggles and moderation actions are
          enforced server-side and require signing in with an administrator account.
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className="border border-rose-400/50 bg-rose-950/50 p-4 font-mono text-xs text-rose-200"
        >
          {feedback}
        </div>
      )}

      {/* Platform Analytics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-4">
          <p className="meta-label">Accounts</p>
          <p className="mt-1.5 font-mono tabular-nums text-3xl font-bold text-white">
            {data.users.length}
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-4">
          <p className="meta-label">Open Reports</p>
          <p className="mt-1.5 font-mono tabular-nums text-3xl font-bold text-[#9d8df1]">
            {data.moderationReports.filter((r) => r.status === 'open').length}
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-4">
          <p className="meta-label">Projects</p>
          <p className="mt-1.5 font-mono tabular-nums text-3xl font-bold text-white">
            {data.projects.length}
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-4">
          <p className="meta-label">Listings</p>
          <p className="mt-1.5 font-mono tabular-nums text-3xl font-bold text-white">
            {data.marketplaceListings.length}
          </p>
        </div>
        <div className="bg-white/[0.04] backdrop-blur-md border border-[#9d8df1]/30 p-4">
          <p className="meta-label">AI Tokens Logged</p>
          <p className="mt-1.5 font-mono tabular-nums text-3xl font-bold text-[#9d8df1]">
            {totalTokens.toLocaleString()}
          </p>
        </div>
      </div>

      {/* User Accounts & Verification Table */}
      <section className="galactic-card p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#9d8df1]" />
          <span>Account Verification &amp; Role Oversight</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#9d8df1]/30 text-[#9d8df1] font-mono uppercase">
              <tr>
                <th className="py-2.5 pr-4 font-normal">Member</th>
                <th className="py-2.5 pr-4 font-normal">Role</th>
                <th className="py-2.5 pr-4 font-normal">Age Tier</th>
                <th className="py-2.5 pr-4 font-normal">Reputation</th>
                <th className="py-2.5 text-right font-normal">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#9d8df1]/20">
              {data.users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-white">{u.fullName}</p>
                    <p className="text-[11px] text-[#f0f0ff]/60">{u.email}</p>
                  </td>
                  <td className="py-3 pr-4 capitalize text-[#f0f0ff]/80">
                    {u.role.replace(/_/g, ' ')}
                  </td>
                  <td className="py-3 pr-4 text-[#f0f0ff]/65">{u.ageTier.replace(/_/g, ' ')}</td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-white">
                    {u.reputationPoints}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleVerify(u.uid, u.isVerified)}
                      className={`px-3 py-1.5 text-xs font-mono border ${
                        u.isVerified
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-400/50'
                          : 'btn-orbit'
                      }`}
                    >
                      {u.isVerified ? 'Verified' : 'Verify Account'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Moderation Reports Queue */}
      <section className="galactic-card p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-white">
          Moderation Reports ({data.moderationReports.length})
        </h2>
        <div className="divide-y divide-[#9d8df1]/20">
          {data.moderationReports.map((rep) => (
            <div
              key={rep.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-white">{rep.targetLabel}</p>
                <p className="text-xs text-[#f0f0ff]/65 mt-0.5">
                  {rep.targetType} · {rep.reason} · Status: {rep.status}
                </p>
              </div>
              {rep.status === 'open' && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleResolveReport(rep.id, 'resolved')}
                    className="btn-orbit-solid px-3.5 py-1.5 text-xs"
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveReport(rep.id, 'dismissed')}
                    className="btn-orbit px-3.5 py-1.5 text-xs"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
