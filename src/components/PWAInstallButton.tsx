import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean; fullWidth?: boolean }> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`btn-orbit inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1 text-[11px]' : 'px-4 py-2 text-xs'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`btn-orbit inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1 text-[11px]' : 'px-4 py-2 text-xs'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install iOS' : 'Install PWA'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install OlymGate Progressive Web App"
        >
          <div className="w-full max-w-md galactic-card p-6 text-[#f0f0ff]">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-[#9d8df1]/30">
              <h3 className="text-xl font-display font-extrabold tracking-tight text-white">
                Install OlymGate PWA
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 text-[#f0f0ff]/60 hover:text-[#9d8df1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#f0f0ff]/75 leading-relaxed">
              {isIOS
                ? 'In Safari, tap the Share button in the toolbar and choose Add to Home Screen to launch OlymGate like a native app.'
                : 'Use your browser address bar Install icon (or Browser Menu -> Install OlymGate) to pin OlymGate to your desktop or home screen with offline shell support.'}
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn-orbit-solid px-5 py-2 text-xs"
              >
                Done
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
      className="fixed bottom-12 left-4 z-50 flex items-center gap-2 bg-[#0d0d20] px-4 py-2 text-xs font-mono text-[#f0f0ff] border border-[#9d8df1]"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#9d8df1]" />
      <span>Offline mode — showing cached interface</span>
    </div>
  );
};
