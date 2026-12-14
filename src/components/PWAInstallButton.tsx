import React, { useEffect, useState } from 'react';
import { Download, WifiOff, X, CheckCircle2 } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { OLYMGATE_BRAND_NAME, OLYMGATE_LOGO_URL } from '../utils/olymgateAiConfig';

export const PWAInstallButton: React.FC<{
  compact?: boolean;
  fullWidth?: boolean;
  label?: string;
}> = ({ compact = false, fullWidth = false, label }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) return null;

  const buttonLabel = label ?? (isInstallable ? 'Install OlymGate' : isIOS ? 'Install on iOS' : 'Install App');

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--og-border-strong)] bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-[13px]'
        } ${fullWidth ? 'w-full justify-start' : ''}`}
      >
        <Download className="w-4 h-4 text-[var(--og-accent)] shrink-0" />
        <span className="truncate">{buttonLabel}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--og-border)] bg-[var(--og-surface-2)]/70 hover:bg-[var(--og-surface-hover)] text-[var(--og-text)] hover:text-[var(--og-text-strong)] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-[13px]'
        } ${fullWidth ? 'w-full justify-start' : ''}`}
      >
        <Download className="w-4 h-4 text-[var(--og-accent)] shrink-0" />
        <span className="truncate">{buttonLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Install ${OLYMGATE_BRAND_NAME} App`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-6 text-[var(--og-text)] space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--og-border)]">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={OLYMGATE_LOGO_URL}
                  alt={`${OLYMGATE_BRAND_NAME} app icon`}
                  className="w-10 h-10 rounded-xl object-cover border border-[var(--og-border-strong)] shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-display font-bold tracking-tight text-[var(--og-text-strong)] truncate">
                    Install {OLYMGATE_BRAND_NAME}
                  </h3>
                  <p className="text-xs text-[var(--og-muted)]">
                    Standalone desktop &amp; mobile app icon
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="pwa-install-close"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm text-[var(--og-text)] leading-relaxed">
              {isIOS ? (
                <p>
                  In Safari, tap the <strong>Share</strong> button in the toolbar, then scroll down and select{' '}
                  <strong>Add to Home Screen</strong> to install {OLYMGATE_BRAND_NAME} with its official icon.
                </p>
              ) : (
                <p>
                  Click the <strong>Install</strong> icon in your Chrome address bar (or open{' '}
                  <strong>Chrome Menu → Cast, save, and share → Install page as app</strong>) to pin{' '}
                  {OLYMGATE_BRAND_NAME} directly to your home screen, dock, or taskbar.
                </p>
              )}
              <div className="flex items-center gap-2 text-xs text-[var(--og-muted)] pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Includes official 512px &amp; maskable OlymGate app icons + offline Local AI.</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-12 left-4 z-50 flex items-center gap-2 rounded-xl bg-[var(--og-surface)] px-3.5 py-2 text-xs font-medium text-[var(--og-text-strong)] border border-[var(--og-border-strong)] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-emerald-400" />
      <span>Offline — Local AI active</span>
    </div>
  );
};
