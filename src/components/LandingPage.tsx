import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  RotateCw,
  Sparkles,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { useWorkspace, type OtpRequestResponse } from '../context/WorkspaceContext';
import type { UserProfile } from '../types/olymgate';
import type { OtpChannel } from '../utils/ecosystemRules';
import {
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  OMNARIS_BRAND_NAME,
  OMNARIS_TAGLINE,
  type AppearanceMode,
} from '../utils/olymgateAiConfig';
import { OmnarisLogo } from './OmnarisLogo';
import { unlockOmnarisAudio } from '../utils/omnarisAudioEngine';

interface LandingPageProps {
  onContinueToSetup: (draftName?: string) => void;
  onAuthenticated: (profile: UserProfile, draftName?: string) => void;
  appearance: AppearanceMode;
  accentHex: string;
}

type CardFace = 'login' | 'signup';

export const LandingPage: React.FC<LandingPageProps> = ({
  onContinueToSetup,
  onAuthenticated,
  accentHex,
}) => {
  const { signInWithGoogle, requestOtp, verifyOtp, authBusy, authError, apiFetch } =
    useWorkspace();

  const [face, setFace] = useState<CardFace>('login');
  const [forgotMode, setForgotMode] = useState(false);
  const [channel, setChannel] = useState<OtpChannel>('email');
  const [identifier, setIdentifier] = useState('');
  const [signupName, setSignupName] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<OtpRequestResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [heroSpin, setHeroSpin] = useState(0);

  const flipTo = (nextFace: CardFace) => {
    unlockOmnarisAudio();
    setFace(nextFace);
    setForgotMode(false);
    setOtpChallenge(null);
    setOtpCode('');
    setLocalError(null);
    setRecoveryNotice(null);
  };

  const openForgot = () => {
    setFace('login');
    setForgotMode(true);
    setOtpChallenge(null);
    setOtpCode('');
    setLocalError(null);
    setRecoveryNotice(null);
  };

  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 8).toFixed(2)),
      ry: Number((px * 9).toFixed(2)),
    });
  };

  const handleCardMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const handleGoogleSignIn = async () => {
    unlockOmnarisAudio();
    setLocalError(null);
    const signedProfile = await signInWithGoogle();
    if (signedProfile) {
      onAuthenticated(signedProfile, signupName.trim() || undefined);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockOmnarisAudio();
    setLocalError(null);
    setRecoveryNotice(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setLocalError(
        channel === 'email'
          ? 'Please enter your email address.'
          : 'Please enter your mobile number.'
      );
      return;
    }

    try {
      if (forgotMode) {
        const res = await apiFetch<OtpRequestResponse & { message?: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ identifier: trimmed, channel }),
          }
        );
        setOtpChallenge(res);
        setRecoveryNotice(
          res.message || 'Recovery code generated. Enter it below to sign back in.'
        );
      } else {
        const res = await requestOtp(trimmed, channel);
        setOtpChallenge(res);
      }
      setOtpCode('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to send verification code.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    unlockOmnarisAudio();
    setLocalError(null);
    try {
      const signedProfile = await verifyOtp(otpChallenge.challengeId, otpCode);
      setOtpChallenge(null);
      setOtpCode('');
      onAuthenticated(signedProfile, signupName.trim() || undefined);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  const combinedError = localError || authError;

  const renderChannelToggle = () => (
    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--og-bg)]/85 border border-[var(--og-border)]">
      <button
        type="button"
        onClick={() => {
          setChannel('email');
          setIdentifier('');
          setLocalError(null);
        }}
        className={`py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
          channel === 'email'
            ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] shadow-sm'
            : 'text-[var(--og-muted)] hover:text-[var(--og-text)]'
        }`}
      >
        <Mail className="w-3.5 h-3.5" />
        <span>Email / Gmail</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setChannel('phone');
          setIdentifier('');
          setLocalError(null);
        }}
        className={`py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
          channel === 'phone'
            ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] shadow-sm'
            : 'text-[var(--og-muted)] hover:text-[var(--og-text)]'
        }`}
      >
        <Phone className="w-3.5 h-3.5" />
        <span>Phone Number</span>
      </button>
    </div>
  );

  const renderOtpVerifyForm = (ctaLabel: string) => (
    <form onSubmit={handleVerifyOtp} className="space-y-4">
      {recoveryNotice && <p className="text-xs text-[var(--og-text)]">{recoveryNotice}</p>}

      {otpChallenge && (
        <div className="p-3 rounded-xl bg-[var(--og-bg)]/90 border border-[var(--og-border-strong)] flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--og-muted)] truncate">
            Code for{' '}
            <strong className="text-[var(--og-text-strong)]">
              {otpChallenge.normalizedIdentifier}
            </strong>
            :{' '}
            <span className="font-mono font-bold text-[var(--og-text-strong)] tracking-widest">
              {otpChallenge.previewCode}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setOtpCode(otpChallenge.previewCode)}
            className="font-semibold underline cursor-pointer shrink-0"
            style={{ color: accentHex }}
          >
            Auto-Fill
          </button>
        </div>
      )}

      <div>
        <label
          htmlFor={`auth-otp-${face}`}
          className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
        >
          6-Digit Verification Code
        </label>
        <input
          id={`auth-otp-${face}`}
          type="text"
          inputMode="numeric"
          maxLength={6}
          required
          autoFocus
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          className="w-full px-4 py-2.5 rounded-xl bg-[var(--og-bg)]/90 border border-[var(--og-border-strong)] text-lg font-mono tracking-[0.35em] text-center text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setOtpChallenge(null);
            setOtpCode('');
          }}
          className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text)] cursor-pointer whitespace-nowrap"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={authBusy || otpCode.length !== 6}
          className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: accentHex }}
        >
          {authBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          <span>{ctaLabel}</span>
        </button>
      </div>
    </form>
  );

  return (
    <div className="relative min-h-screen w-full bg-[var(--og-bg)] text-[var(--og-text)] flex flex-col justify-between overflow-x-hidden">
      {/* Full-Viewport Volumetric Rainbow Club & Gemini Ambient Lighting (Zero Sharp Lines) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="og-volumetric-drift absolute -inset-12 opacity-60"
          style={{
            background:
              'radial-gradient(ellipse 56% 44% at 22% 14%, rgba(56,189,248,0.34) 0%, rgba(99,102,241,0.22) 34%, transparent 70%), radial-gradient(ellipse 52% 46% at 84% 18%, rgba(168,85,247,0.3) 0%, rgba(236,72,153,0.18) 38%, transparent 72%)',
          }}
        />
        <div
          className="og-volumetric-drift-alt absolute -inset-12 opacity-60"
          style={{
            background:
              'radial-gradient(ellipse 54% 46% at 78% 88%, rgba(255,107,0,0.32) 0%, rgba(236,72,153,0.2) 36%, transparent 70%), radial-gradient(ellipse 48% 44% at 14% 82%, rgba(16,185,129,0.26) 0%, rgba(56,189,248,0.16) 36%, transparent 70%)',
          }}
        />
      </div>

      {/* Clean Minimal Top Header */}
      <header className="relative z-10 px-6 sm:px-10 py-5 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={OLYMGATE_LOGO_URL}
            alt="OlymGate logo"
            className="w-9 h-9 rounded-xl object-cover ring-1 ring-[#ff6b00]/45 shadow-[0_0_20px_rgba(255,107,0,0.4)]"
          />
          <span className="font-display og-text-3d text-lg font-bold tracking-tight text-[var(--og-text-strong)] whitespace-nowrap">
            {OLYMGATE_BRAND_NAME}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            unlockOmnarisAudio();
            onContinueToSetup(signupName.trim() || undefined);
          }}
          className="text-xs font-medium text-[var(--og-muted)] hover:text-[var(--og-text-strong)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Quick Setup →
        </button>
      </header>

      {/* Main 1440px Balanced 3D Showcase + Flipping Rainbow Auth Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-10 py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Stage: 3D Floating OMNARIS Bird & 3D OlymGate Identity */}
          <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
            <OmnarisLogo
              variant="hero"
              sizeClass="w-36 sm:w-44 h-auto"
              spinTrigger={heroSpin}
              onClick={() => setHeroSpin((n) => n + 1)}
              title={`Tap to spin ${OMNARIS_BRAND_NAME}`}
            />

            <div className="space-y-3">
              <h1 className="font-display og-text-3d text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.06]">
                <span className="omnaris-gemini-text">{OLYMGATE_BRAND_NAME}</span>
              </h1>
              <p className="text-base sm:text-lg text-[var(--og-text)] max-w-md leading-relaxed">
                Sign in once, set your colors, sounds, and 3D style, then open straight into{' '}
                <strong className="text-[var(--og-text-strong)]">{OMNARIS_BRAND_NAME}</strong> every time.
              </p>
              <p className="text-xs text-[var(--og-muted)] tracking-wide">
                {OMNARIS_TAGLINE} · {OLYMGATE_ATTRIBUTION}
              </p>
            </div>
          </div>

          {/* Right Stage: 3D Volumetric Rainbow Flipping Auth Card (Log In <-> Sign Up) */}
          <div className="lg:col-span-6 flex flex-col items-center">
              <div className="w-full max-w-md space-y-4">
                {/* 3D Flip Mode Switcher */}
                <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-lg">
                  <button
                    type="button"
                    onClick={() => flipTo('login')}
                    className={`py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                      face === 'login'
                        ? 'text-white shadow-md'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                    style={face === 'login' ? { backgroundColor: accentHex } : undefined}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Log In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => flipTo('signup')}
                    className={`py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                      face === 'signup'
                        ? 'text-white shadow-md'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                    style={
                      face === 'signup'
                        ? {
                            background:
                              'linear-gradient(100deg, #3b82f6 0%, #8b5cf6 52%, #ec4899 100%)',
                          }
                        : undefined
                    }
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create Account</span>
                  </button>
                </div>

                {/* 3D Mouse-Tilt + 180° Y-Axis Flipping Rainbow Card */}
                <div
                  className="og-flip-perspective relative w-full"
                  onMouseMove={handleCardMouseMove}
                  onMouseLeave={handleCardMouseLeave}
                >
                  <div
                    aria-hidden="true"
                    className="og-auth-rainbow-halo pointer-events-none absolute -inset-2 rounded-[34px] blur-2xl opacity-60 -z-10"
                  />
                  <div
                    className="transition-transform duration-200 ease-out"
                    style={{
                      transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <div className={`og-flip-inner ${face === 'signup' ? 'is-flipped' : ''}`}>
                      {/* FRONT FACE: LOG IN */}
                      <div
                        aria-hidden={face !== 'login'}
                        className={`og-flip-face relative rounded-[29px] p-[1.5px] og-auth-rainbow-halo shadow-[0_24px_70px_rgba(0,0,0,0.58)] ${
                          face !== 'login' ? 'pointer-events-none' : ''
                        }`}
                      >
                        <div className="relative rounded-[27.5px] bg-[var(--og-surface)] p-6 sm:p-7 space-y-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              {forgotMode ? (
                                <button
                                  type="button"
                                  onClick={() => setForgotMode(false)}
                                  className="inline-flex items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] mb-1 cursor-pointer"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                  <span>Back to Log In</span>
                                </button>
                              ) : null}
                              <h2 className="font-display og-text-3d text-2xl font-bold text-[var(--og-text-strong)]">
                                {forgotMode ? 'Recover Account' : `Log In to ${OLYMGATE_BRAND_NAME}`}
                              </h2>
                              <p className="text-xs text-[var(--og-muted)] mt-0.5">
                                {forgotMode
                                  ? 'Verify your email or mobile number to restore access.'
                                  : 'Instant passwordless sign-in via Email, Phone, or Google.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => flipTo('signup')}
                              title="Flip card to Create Account"
                              className="p-2 rounded-xl bg-[var(--og-bg)]/80 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] transition-transform hover:rotate-180 cursor-pointer shrink-0"
                            >
                              <RotateCw className="w-4 h-4" />
                            </button>
                          </div>

                          {!otpChallenge ? (
                            <form onSubmit={handleRequestOtp} className="space-y-4">
                              {renderChannelToggle()}

                              <div>
                                <label
                                  htmlFor="auth-identifier-login"
                                  className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
                                >
                                  {channel === 'email' ? 'Email Address' : 'Mobile Number'}
                                </label>
                                <input
                                  id="auth-identifier-login"
                                  type={channel === 'email' ? 'email' : 'tel'}
                                  required
                                  value={identifier}
                                  onChange={(e) => setIdentifier(e.target.value)}
                                  placeholder={
                                    channel === 'email' ? 'you@gmail.com' : '+1 555 234 5678'
                                  }
                                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--og-bg)]/90 border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={authBusy}
                                className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer shadow-[0_8px_28px_rgba(255,107,0,0.36)]"
                                style={{ backgroundColor: accentHex }}
                              >
                                {authBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <ArrowRight className="w-4 h-4" />
                                )}
                                <span>{forgotMode ? 'Send Recovery Code' : 'Continue with Code'}</span>
                              </button>
                            </form>
                          ) : face === 'login' ? (
                            renderOtpVerifyForm(`Verify & Enter ${OLYMGATE_BRAND_NAME}`)
                          ) : null}

                          <div className="relative flex items-center justify-center">
                            <span className="w-full border-t border-[var(--og-border)]" />
                            <span className="px-3 text-[11px] text-[var(--og-muted)] bg-[var(--og-surface)] absolute">
                              or
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={handleGoogleSignIn}
                            className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-[var(--og-bg)]/90 hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border border-[var(--og-border-strong)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" style={{ color: accentHex }} />
                            <span>Continue with Google</span>
                          </button>

                          {combinedError && face === 'login' && (
                            <p role="alert" className="text-xs font-medium text-rose-400">
                              {combinedError}
                            </p>
                          )}

                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--og-muted)] border-t border-[var(--og-border)]">
                            <button
                              type="button"
                              onClick={openForgot}
                              className="hover:text-[var(--og-text-strong)] underline underline-offset-4 cursor-pointer"
                            >
                              Forgot Password?
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                unlockOmnarisAudio();
                                onContinueToSetup(signupName.trim() || undefined);
                              }}
                              className="font-semibold text-[var(--og-text-strong)] hover:underline underline-offset-4 cursor-pointer"
                            >
                              Continue without account
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => flipTo('signup')}
                            className="w-full py-2 rounded-xl text-xs font-medium text-[var(--og-text)] bg-[var(--og-bg)]/60 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>New to {OLYMGATE_BRAND_NAME}?</span>
                            <span className="font-semibold omnaris-gemini-text">
                              Flip to Create Account →
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* BACK FACE: CREATE ACCOUNT / SIGN UP (180° 3D Flip) */}
                      <div
                        aria-hidden={face !== 'signup'}
                        className={`og-flip-face og-flip-face-back relative rounded-[29px] p-[1.5px] og-auth-rainbow-halo shadow-[0_24px_70px_rgba(0,0,0,0.58)] ${
                          face !== 'signup' ? 'pointer-events-none' : ''
                        }`}
                      >
                        <div className="relative h-full rounded-[27.5px] bg-[var(--og-surface)] p-6 sm:p-7 space-y-4 flex flex-col justify-between">
                          <div className="space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h2 className="font-display og-text-3d text-2xl font-bold text-[var(--og-text-strong)]">
                                  Create Account
                                </h2>
                                <p className="text-xs text-[var(--og-muted)] mt-0.5">
                                  Launch your personal {OMNARIS_BRAND_NAME} AI, 3D Lab, and Portfolio.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => flipTo('login')}
                                title="Flip card back to Log In"
                                className="p-2 rounded-xl bg-[var(--og-bg)]/80 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] transition-transform hover:-rotate-180 cursor-pointer shrink-0"
                              >
                                <RotateCw className="w-4 h-4" />
                              </button>
                            </div>

                            {!otpChallenge ? (
                              <form onSubmit={handleRequestOtp} className="space-y-3.5">
                                {renderChannelToggle()}

                                <div>
                                  <label
                                    htmlFor="auth-signup-name"
                                    className="block text-xs font-medium text-[var(--og-muted)] mb-1"
                                  >
                                    Your Name
                                  </label>
                                  <input
                                    id="auth-signup-name"
                                    type="text"
                                    value={signupName}
                                    onChange={(e) => setSignupName(e.target.value)}
                                    placeholder="Alex Rivera"
                                    className="w-full px-4 py-2 rounded-xl bg-[var(--og-bg)]/90 border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                                  />
                                </div>

                                <div>
                                  <label
                                    htmlFor="auth-identifier-signup"
                                    className="block text-xs font-medium text-[var(--og-muted)] mb-1"
                                  >
                                    {channel === 'email' ? 'Email Address' : 'Mobile Number'}
                                  </label>
                                  <input
                                    id="auth-identifier-signup"
                                    type={channel === 'email' ? 'email' : 'tel'}
                                    required
                                    value={identifier}
                                    onChange={(e) => setIdentifier(e.target.value)}
                                    placeholder={
                                      channel === 'email' ? 'you@gmail.com' : '+1 555 234 5678'
                                    }
                                    className="w-full px-4 py-2 rounded-xl bg-[var(--og-bg)]/90 border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                                  />
                                </div>

                                <button
                                  type="submit"
                                  disabled={authBusy}
                                  className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer shadow-[0_8px_28px_rgba(139,92,246,0.4)]"
                                  style={{
                                    background:
                                      'linear-gradient(100deg, #3b82f6 0%, #8b5cf6 52%, #ec4899 100%)',
                                  }}
                                >
                                  {authBusy ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <UserPlus className="w-4 h-4" />
                                  )}
                                  <span>Create Free Account</span>
                                </button>
                              </form>
                            ) : face === 'signup' ? (
                              renderOtpVerifyForm(`Activate ${OLYMGATE_BRAND_NAME} Account`)
                            ) : null}

                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={handleGoogleSignIn}
                              className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-[var(--og-bg)]/90 hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border border-[var(--og-border-strong)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4 text-sky-400" />
                              <span>Sign Up with Google</span>
                            </button>

                            {combinedError && face === 'signup' && (
                              <p role="alert" className="text-xs font-medium text-rose-400">
                                {combinedError}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => flipTo('login')}
                              className="w-full py-2 rounded-xl text-xs font-medium text-[var(--og-text)] bg-[var(--og-bg)]/60 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <span>Already have an account?</span>
                              <span className="font-semibold" style={{ color: accentHex }}>
                                ← Flip to Log In
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 px-6 text-center text-xs text-[var(--og-muted)]">
        {OLYMGATE_BRAND_NAME} · {OLYMGATE_ATTRIBUTION}
      </footer>
    </div>
  );
};
