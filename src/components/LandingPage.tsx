import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Mic,
  Phone,
  Repeat,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Nature3DBackground } from './Nature3DBackground';
import { useWorkspace, type OtpRequestResponse } from '../context/WorkspaceContext';
import type { UserProfile, WorkspaceSection } from '../types/olymgate';
import type { OtpChannel } from '../utils/ecosystemRules';

interface LandingPageProps {
  onEnterWorkspace: (section?: WorkspaceSection) => void;
  onAuthenticated: (profile: UserProfile) => void;
  onOpenWhoAreYou: () => void;
  isAuthenticated: boolean;
  profile?: UserProfile;
  customLogoUrl?: string | null;
}

const HOME_AGENT_PROMPTS = [
  'Build me a 4-week study plan for Python & AI',
  'How do I swap my skills with peers on OlymGate?',
  'Which scholarships and hackathons are open right now?',
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterWorkspace,
  onAuthenticated,
  onOpenWhoAreYou,
  isAuthenticated,
  profile,
  customLogoUrl,
}) => {
  const { signInWithGoogle, requestOtp, verifyOtp, signOut, authBusy, authError, apiFetch } =
    useWorkspace();

  const [zenMode, setZenMode] = useState(false);
  const [authTab, setAuthTab] = useState<'otp' | 'gmail'>('otp');
  const [otpChannel, setOtpChannel] = useState<OtpChannel>('phone');
  const [identifier, setIdentifier] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<OtpRequestResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [localAuthError, setLocalAuthError] = useState<string | null>(null);

  // Interactive Home Agent state
  const [agentInput, setAgentInput] = useState('');
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentReply, setAgentReply] = useState<{ question: string; answer: string } | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  // Keyboard shortcut H to toggle unobstructed 3D Nature View (when not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isTyping && (e.key === 'h' || e.key === 'H')) {
        setZenMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleAskHomeAgent = async (questionText?: string) => {
    const query = (questionText ?? agentInput).trim();
    if (!query || agentLoading) return;
    setAgentLoading(true);
    setAgentError(null);
    if (!questionText) setAgentInput('');
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: query,
          mode: 'clarity',
          learningLevel: profile?.learningLevel || 'intermediate',
        }),
      });
      setAgentReply({ question: query, answer: res.text });
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Home Agent is temporarily busy.');
    } finally {
      setAgentLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalAuthError(null);
    const signedProfile = await signInWithGoogle();
    if (signedProfile) {
      onAuthenticated(signedProfile);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalAuthError(null);
    try {
      const res = await requestOtp(identifier, otpChannel);
      setOtpChallenge(res);
      setOtpCode('');
    } catch (err) {
      setLocalAuthError(err instanceof Error ? err.message : 'Could not send OTP.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setLocalAuthError(null);
    try {
      const signedProfile = await verifyOtp(otpChallenge.challengeId, otpCode);
      setOtpChallenge(null);
      setOtpCode('');
      onAuthenticated(signedProfile);
    } catch (err) {
      setLocalAuthError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  const combinedAuthError = localAuthError || authError;

  return (
    <div className="relative min-h-screen text-[#f5f8f5] flex flex-col overflow-x-hidden">
      {/* Live High-Graphics 3D Nature World (Terrain, Lake, Pine/Oak Forest, Soaring Birds & Roaming Wildlife) */}
      <Nature3DBackground zenMode={zenMode} />

      {/* Top Navigation Bar — Solid translucent dark surface (no backdrop-filter over WebGL) */}
      <header className="relative z-20 shrink-0 bg-[#071319]/86 border-b border-emerald-200/20">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            {customLogoUrl && (
              <img
                src={customLogoUrl}
                alt="Custom OlymGate logo"
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain border border-emerald-200/35 bg-[#0b1c24] p-0.5 shrink-0"
              />
            )}
            <span className="logo-3d text-xl sm:text-3xl leading-none whitespace-nowrap">
              OLYM<span className="text-amber-300">_</span>GATE
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setZenMode((prev) => !prev)}
              aria-label={zenMode ? 'Show Home Agent' : 'Nature View'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#0b1f29]/90 border border-emerald-200/30 text-emerald-100 hover:border-amber-300 hover:text-amber-200 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap"
            >
              {zenMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {zenMode ? 'Show Home Agent' : 'Nature View'}
              </span>
              <span className="sm:hidden">{zenMode ? 'Agent' : '3D View'}</span>
            </button>

            <button
              type="button"
              onClick={() => onEnterWorkspace('dashboard')}
              className="px-3 sm:px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.1em] transition-colors whitespace-nowrap"
            >
              {isAuthenticated ? 'Workspace' : 'Explore'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      {zenMode ? (
        <main className="relative z-10 flex-1 flex items-end justify-between p-6 sm:p-10 pointer-events-none">
          <div className="bg-[#071319]/82 border border-emerald-200/25 px-5 py-3.5 max-w-md pointer-events-auto">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-300">
              OlymGate 3D Nature Sanctuary
            </p>
            <p className="mt-1 text-sm text-emerald-50/85">
              Move your pointer to pan across the sunlit alpine lake, soaring birds, grazing deer,
              and meadow wildlife. Press <span className="font-mono text-amber-200">H</span> or
              click Show Home Agent anytime.
            </p>
          </div>
        </main>
      ) : (
        <main className="relative z-10 flex-1 flex items-center py-8 sm:py-12 px-4 sm:px-8">
          <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* LEFT: OLYMGATE HOME AGENT DASHBOARD */}
            <section
              aria-label="OlymGate Home Agent"
              className="lg:col-span-7 bg-[#071319]/84 border border-emerald-200/25 shadow-[0_24px_64px_rgba(0,0,0,0.48)] p-6 sm:p-8 flex flex-col gap-6"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-300 inline-flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>OlymGate Home Agent · Global Human Potential Ecosystem</span>
                </p>
                <h1 className="mt-3 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06]">
                  {greeting}
                  {isAuthenticated && profile?.fullName ? `, ${profile.fullName}` : ''}.
                  <span className="block text-emerald-200 font-light text-2xl sm:text-3xl mt-1.5">
                    What would you like to learn, build, or discover today?
                  </span>
                </h1>
              </div>

              {/* Interactive Home Agent Prompt Box */}
              <div className="bg-[#0b1d26]/92 border border-emerald-200/25 p-4 sm:p-5 space-y-3.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskHomeAgent();
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <label htmlFor="home-agent-prompt" className="sr-only">
                    Ask your OlymGate Home Agent
                  </label>
                  <input
                    id="home-agent-prompt"
                    type="text"
                    value={agentInput}
                    onChange={(e) => setAgentInput(e.target.value)}
                    placeholder="Ask OlymGate Home Agent anything (study plan, skills, scholarships, ideas)..."
                    className="flex-1 min-w-0 px-3.5 py-2.5 bg-[#061117] border border-white/20 text-sm text-white placeholder:text-emerald-100/45 focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="submit"
                    disabled={agentLoading || !agentInput.trim()}
                    className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55 shrink-0"
                  >
                    {agentLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Ask Agent</span>
                  </button>
                </form>

                {/* Quick Agent Prompts */}
                <div className="flex flex-wrap gap-2">
                  {HOME_AGENT_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={agentLoading}
                      onClick={() => void handleAskHomeAgent(q)}
                      className="text-left px-2.5 py-1 bg-[#081720] border border-emerald-200/20 text-xs text-emerald-100/85 hover:border-amber-300 hover:text-amber-200 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {agentError && (
                  <p className="text-xs font-mono text-rose-300 bg-rose-950/60 border border-rose-400/35 px-3 py-2">
                    {agentError}
                  </p>
                )}

                {agentReply && (
                  <div className="bg-[#061117] border border-amber-300/35 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-amber-300">
                        Home Agent Response · {agentReply.question}
                      </p>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace('ai-engine')}
                        className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-300 hover:text-white whitespace-nowrap"
                      >
                        Open AI Engine &rarr;
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed whitespace-pre-wrap max-h-44 overflow-y-auto">
                      {agentReply.answer}
                    </p>
                  </div>
                )}
              </div>

              {/* 4 Quick Workspace Sector Launchers */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('ai-engine')}
                  className="text-left p-3.5 bg-[#0a1a22]/90 border border-white/15 hover:border-amber-300 transition-colors group"
                >
                  <Brain className="w-4 h-4 text-amber-300" />
                  <p className="mt-2 text-sm font-bold text-white group-hover:text-amber-200">
                    AI Engine
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/65">Multi-model clarity</p>
                </button>

                <button
                  type="button"
                  onClick={() => onEnterWorkspace('voice-ai')}
                  className="text-left p-3.5 bg-[#0a1a22]/90 border border-white/15 hover:border-amber-300 transition-colors group"
                >
                  <Mic className="w-4 h-4 text-emerald-300" />
                  <p className="mt-2 text-sm font-bold text-white group-hover:text-amber-200">
                    Voice AI
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/65">Talk live via mic</p>
                </button>

                <button
                  type="button"
                  onClick={() => onEnterWorkspace('skills')}
                  className="text-left p-3.5 bg-[#0a1a22]/90 border border-white/15 hover:border-amber-300 transition-colors group"
                >
                  <Repeat className="w-4 h-4 text-sky-300" />
                  <p className="mt-2 text-sm font-bold text-white group-hover:text-amber-200">
                    Skill Swap
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/65">Mutual peer match</p>
                </button>

                <button
                  type="button"
                  onClick={() => onEnterWorkspace('opportunities')}
                  className="text-left p-3.5 bg-[#0a1a22]/90 border border-white/15 hover:border-amber-300 transition-colors group"
                >
                  <Compass className="w-4 h-4 text-amber-300" />
                  <p className="mt-2 text-sm font-bold text-white group-hover:text-amber-200">
                    Opportunities
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/65">Grants &amp; mentors</p>
                </button>
              </div>
            </section>

            {/* RIGHT: SIGN UP / LOGIN GATEWAY (GMAIL OR PHONE / EMAIL OTP) */}
            <section
              aria-label="Account sign up and login"
              className="lg:col-span-5 bg-[#071319]/88 border border-amber-300/35 shadow-[0_24px_64px_rgba(0,0,0,0.55)] p-6 sm:p-7"
            >
              {isAuthenticated && profile ? (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/12">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Signed In to OlymGate</span>
                      </p>
                      <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white">
                        {profile.fullName}
                      </h2>
                      <p className="text-xs font-mono text-emerald-100/70 mt-0.5">
                        {profile.phoneNumber ? profile.phoneNumber : profile.email}
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#0b1c25] border border-white/12 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono uppercase text-emerald-100/60">Age</span>
                      <span className="text-white font-semibold">
                        {profile.age ? `${profile.age} yrs` : 'Not set yet'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono uppercase text-emerald-100/60">Qualifications</span>
                      <span className="text-white font-semibold text-right truncate">
                        {profile.qualifications || 'Not set yet'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono uppercase text-emerald-100/60">Skills</span>
                      <span className="text-amber-200 text-right truncate">
                        {profile.skillsToTeach.length > 0
                          ? profile.skillsToTeach.join(', ')
                          : 'Add your skills'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {!profile.onboardingCompleted ? (
                      <button
                        type="button"
                        onClick={onOpenWhoAreYou}
                        className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Complete Who Are You? Profile</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace('dashboard')}
                        className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>Enter OlymGate Workspace</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={onOpenWhoAreYou}
                        className="py-2.5 px-3 bg-[#0c1e28] border border-emerald-200/30 text-emerald-100 hover:border-amber-300 font-mono text-[11px] uppercase tracking-[0.1em]"
                      >
                        Edit Who Are You
                      </button>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={signOut}
                        className="py-2.5 px-3 bg-[#0c1e28] border border-white/15 text-white/75 hover:text-white font-mono text-[11px] uppercase tracking-[0.1em]"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-300">
                      Step 1 of 2 · Sign Up or Sign In
                    </p>
                    <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white">
                      Join OlymGate Sanctuary
                    </h2>
                    <p className="mt-1 text-xs text-emerald-100/75 leading-relaxed">
                      Sign in with your Mobile Number / Gmail OTP or Google account. Next, share who
                      you are to unlock your personalized ecosystem.
                    </p>
                  </div>

                  {/* Primary Auth Mode Tabs */}
                  <div className="grid grid-cols-2 bg-[#0b1c25] border border-white/15 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('otp');
                        setLocalAuthError(null);
                      }}
                      className={`py-2 px-3 font-mono text-[11px] uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 transition-colors ${
                        authTab === 'otp'
                          ? 'bg-amber-400 text-[#071319] font-bold'
                          : 'text-emerald-100/75 hover:text-white'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Number / OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('gmail');
                        setLocalAuthError(null);
                      }}
                      className={`py-2 px-3 font-mono text-[11px] uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 transition-colors ${
                        authTab === 'gmail'
                          ? 'bg-amber-400 text-[#071319] font-bold'
                          : 'text-emerald-100/75 hover:text-white'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Gmail Login</span>
                    </button>
                  </div>

                  {authTab === 'otp' ? (
                    <div className="space-y-4">
                      {/* Phone vs Email OTP Channel Toggle */}
                      {!otpChallenge && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpChannel('phone');
                              setIdentifier('');
                              setLocalAuthError(null);
                            }}
                            className={`flex-1 py-2 px-3 border font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 ${
                              otpChannel === 'phone'
                                ? 'border-emerald-300 bg-emerald-500/20 text-white font-semibold'
                                : 'border-white/15 bg-[#0b1b24] text-white/65 hover:text-white'
                            }`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Phone Number</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpChannel('email');
                              setIdentifier('');
                              setLocalAuthError(null);
                            }}
                            className={`flex-1 py-2 px-3 border font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 ${
                              otpChannel === 'email'
                                ? 'border-emerald-300 bg-emerald-500/20 text-white font-semibold'
                                : 'border-white/15 bg-[#0b1b24] text-white/65 hover:text-white'
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Gmail / Email</span>
                          </button>
                        </div>
                      )}

                      {!otpChallenge ? (
                        <form onSubmit={handleSendOtp} className="space-y-3">
                          <div>
                            <label
                              htmlFor="otp-identifier-input"
                              className="block font-mono text-[11px] uppercase tracking-[0.12em] text-emerald-100/80 mb-1.5"
                            >
                              {otpChannel === 'phone'
                                ? 'Mobile Number (with country code)'
                                : 'Gmail or Email Address'}
                            </label>
                            <input
                              id="otp-identifier-input"
                              type={otpChannel === 'phone' ? 'tel' : 'email'}
                              required
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                              placeholder={
                                otpChannel === 'phone' ? '+91 98765 43210' : 'yourname@gmail.com'
                              }
                              className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/25 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={authBusy}
                            className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                          >
                            {authBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <KeyRound className="w-4 h-4" />
                            )}
                            <span>Send 6-Digit OTP</span>
                          </button>
                        </form>
                      ) : (
                        <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                          <div className="p-3 bg-emerald-950/75 border border-emerald-300/35 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-200">
                                Preview OTP Delivery · {otpChallenge.normalizedIdentifier}
                              </span>
                              <button
                                type="button"
                                onClick={() => setOtpCode(otpChallenge.previewCode)}
                                className="font-mono text-[10px] uppercase tracking-[0.1em] text-amber-300 hover:text-amber-200 underline"
                              >
                                Auto-Fill
                              </button>
                            </div>
                            <p className="font-mono text-lg font-bold tracking-[0.25em] text-white">
                              {otpChallenge.previewCode}
                            </p>
                            <p className="text-[11px] text-emerald-100/70">
                              Preview mode displays the server-generated OTP directly (no external
                              SMS/SMTP gateway configured). Expires in 5 minutes.
                            </p>
                          </div>

                          <div>
                            <label
                              htmlFor="otp-code-input"
                              className="block font-mono text-[11px] uppercase tracking-[0.12em] text-emerald-100/80 mb-1.5"
                            >
                              Enter 6-Digit Verification Code
                            </label>
                            <input
                              id="otp-code-input"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              required
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="123456"
                              className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-amber-300/60 text-white font-mono text-lg tracking-[0.3em] text-center placeholder:text-white/30 focus:outline-none focus:border-amber-300"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={authBusy || otpCode.length !== 6}
                            className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55"
                          >
                            {authBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4" />
                            )}
                            <span>Verify OTP &amp; Continue</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOtpChallenge(null);
                              setOtpCode('');
                              setLocalAuthError(null);
                            }}
                            className="w-full text-center font-mono text-[11px] uppercase tracking-[0.1em] text-emerald-200/75 hover:text-white"
                          >
                            Change number / request new OTP
                          </button>
                        </form>
                      )}

                      <div className="relative py-1 flex items-center gap-3">
                        <div className="flex-1 h-px bg-white/15" />
                        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">
                          or instant gmail
                        </span>
                        <div className="flex-1 h-px bg-white/15" />
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleGoogleSignIn}
                        className="w-full py-2.5 px-4 bg-[#0d222d] hover:bg-[#132f3d] border border-emerald-200/35 text-white font-mono text-xs uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                      >
                        <Mail className="w-4 h-4 text-amber-300" />
                        <span>Continue with Gmail (Google)</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 bg-[#0b1d26] border border-white/15 space-y-2">
                        <p className="text-sm font-semibold text-white">
                          One-click Gmail Account Sign-In
                        </p>
                        <p className="text-xs text-emerald-100/75 leading-relaxed">
                          Authenticate securely via Google Sign-In. Immediately after signing in,
                          we&apos;ll ask who you are (name, age, skills, qualifications &amp; goals)
                          to personalize your workspace.
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleGoogleSignIn}
                        className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                      >
                        {authBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Mail className="w-4 h-4" />
                        )}
                        <span>Continue with Gmail (Google)</span>
                      </button>
                    </div>
                  )}

                  {combinedAuthError && (
                    <div className="px-3.5 py-2.5 bg-rose-950/80 border border-rose-400/45 text-xs font-mono text-rose-200">
                      {combinedAuthError}
                    </div>
                  )}

                  <div className="pt-3 border-t border-white/12 flex items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-100/60 font-mono text-[10px] uppercase tracking-[0.1em]">
                      Youth-Safe &amp; Private
                    </span>
                    <button
                      type="button"
                      onClick={() => onEnterWorkspace('dashboard')}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
                    >
                      <span>Preview as Guest</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      )}
    </div>
  );
};
