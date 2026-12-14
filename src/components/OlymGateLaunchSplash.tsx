import React, { useEffect, useRef } from 'react';
import {
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  type AppearanceMode,
} from '../utils/olymgateAiConfig';
import {
  isOmnarisAudioReady,
  playOmnarisBirdsGatheredSound,
  unlockOmnarisAudio,
} from '../utils/omnarisAudioEngine';
import { OmnarisFlockConvergence } from './OmnarisFlockConvergence';

interface OlymGateLaunchSplashProps {
  visible: boolean;
  onComplete: () => void;
  appearance?: AppearanceMode;
  accentHex?: string;
}

/**
 * Flagship OlymGate Launch Reveal:
 * Drops the official OlymGate OG emblem from the top while flipping in 3D,
 * locks smoothly into dead center with an expanding precision ring and the
 * converging Omnaris flock + birds-gathered chime, then opens directly into the app.
 */
export const OlymGateLaunchSplash: React.FC<OlymGateLaunchSplashProps> = ({
  visible,
  onComplete,
  appearance = 'dark',
  accentHex = '#ff6b00',
}) => {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!visible) return;
    if (isOmnarisAudioReady()) {
      playOmnarisBirdsGatheredSound({ volume: 0.88 });
    }
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 1850);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  const isLight = appearance === 'light';

  return (
    <div
      data-testid="olymgate-launch-splash"
      role="presentation"
      onClick={() => {
        unlockOmnarisAudio();
        playOmnarisBirdsGatheredSound({ fromGesture: true, volume: 0.88 });
        onComplete();
      }}
      className={`og-splash-curtain fixed inset-0 z-[120] flex items-center justify-center overflow-hidden cursor-pointer select-none ${
        isLight ? 'bg-[#f6f8fc]' : 'bg-[#07090f]'
      }`}
      aria-label={`Opening ${OLYMGATE_BRAND_NAME}`}
    >
      {/* Atmospheric focal spotlight matched to the user's chosen accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${accentHex}29 0%, rgba(1, 3, 74, 0.22) 38%, transparent 68%)`,
        }}
      />

      {/* Precision shockwave rings when OlymGate locks into center */}
      <div
        aria-hidden="true"
        className="og-center-ring pointer-events-none absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border"
        style={{ borderColor: `${accentHex}66` }}
      />
      <div
        aria-hidden="true"
        className="og-center-ring-delayed pointer-events-none absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-white/25"
      />

      {/* Converging Omnaris Flock + Flipping OlymGate Core Emblem */}
      <div className="relative flex flex-col items-center justify-center">
        <OmnarisFlockConvergence trigger={1} />

        {/* OlymGate Official Logo Flipping Down From Top Into Center */}
        <div
          data-testid="olymgate-flip-down-logo"
          className="og-flip-down-center relative z-10 flex flex-col items-center gap-4"
        >
          <div
            className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] overflow-hidden border-2 shadow-2xl"
            style={{
              backgroundColor: '#01034A',
              borderColor: `${accentHex}88`,
              boxShadow: `0 24px 70px rgba(0, 0, 0, 0.65), 0 0 42px ${accentHex}44`,
            }}
          >
            <img
              src={OLYMGATE_LOGO_URL}
              alt={`${OLYMGATE_BRAND_NAME} official logo`}
              loading="eager"
              decoding="sync"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="og-splash-wordmark flex flex-col items-center gap-1 text-center">
            <span
              className={`font-display text-2xl sm:text-3xl font-bold tracking-tight ${
                isLight ? 'text-slate-950' : 'text-white'
              }`}
            >
              {OLYMGATE_BRAND_NAME}
            </span>
            <span
              className={`text-[11px] font-medium tracking-wide ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {OLYMGATE_ATTRIBUTION}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
