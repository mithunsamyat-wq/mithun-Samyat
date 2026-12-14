import React, { useEffect, useRef, useState } from 'react';
import { OMNARIS_BRAND_NAME, OMNARIS_LOGO_URL } from '../utils/olymgateAiConfig';
import { playOmnarisEagleArrival } from '../utils/omnarisAudioEngine';

interface OmnarisLogoProps {
  variant?: 'icon' | 'hero' | 'poster';
  sizeClass?: string;
  className?: string;
  alt?: string;
  onClick?: () => void;
  title?: string;
  /** Kept for prop compatibility; ambient dots are intentionally disabled for a clean halo. */
  showParticles?: boolean;
  /** Incrementing this triggers a smooth 360-degree rotation returning cleanly to upright standing pose. */
  spinTrigger?: number;
  /** Enables subtle glowing bird flight glide inside chat messages. */
  flying?: boolean;
  /** Enables compact luminous pulse for the pure-icon Live Voice trigger. */
  voicePulse?: boolean;
}

/**
 * Clean 3D Omnaris phoenix emblem:
 * - Zero floating dots, zero inner overexposure wash.
 * - Outer surroundings glow softly around the perimeter while the phoenix face
 *   stays crisp, natural, and true-to-color.
 * - Users can grab & rotate it a full 360° in 3D, and on release it smoothly springs
 *   right back to its exact upright standing position (0°, 0°).
 * - Tapping triggers a crisp 360° rotation + deep Golden Eagle/Falcon arrival sound.
 */
export const OmnarisLogo: React.FC<OmnarisLogoProps> = ({
  variant = 'icon',
  sizeClass,
  className = '',
  alt = `${OMNARIS_BRAND_NAME} phoenix logo`,
  onClick,
  title,
  spinTrigger = 0,
  flying = false,
  voicePulse = false,
}) => {
  const [isSpinning360, setIsSpinning360] = useState(false);
  const [rotation, setRotation] = useState({ rx: 0, ry: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    movedPx: number;
  } | null>(null);

  useEffect(() => {
    if (spinTrigger <= 0) return;
    setIsSpinning360(true);
    const timer = window.setTimeout(() => setIsSpinning360(false), 1250);
    return () => window.clearTimeout(timer);
  }, [spinTrigger]);

  const triggerClean360Spin = () => {
    setRotation({ rx: 0, ry: 0 });
    setIsSpinning360(true);
    playOmnarisEagleArrival({ force: true, volume: 0.94 });
    window.setTimeout(() => setIsSpinning360(false), 1250);
    onClick?.();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (variant !== 'hero' && variant !== 'poster') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsSpinning360(false);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      movedPx: 0,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || !state.active) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    state.movedPx = Math.max(state.movedPx, Math.hypot(dx, dy));
    const nextRy = Math.max(-360, Math.min(360, dx * 1.45));
    const nextRx = Math.max(-42, Math.min(42, -dy * 0.55));
    setRotation({ rx: nextRx, ry: nextRy });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || !state.active) return;
    const wasTap = state.movedPx < 8;
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore if capture already released
    }
    if (wasTap) {
      triggerClean360Spin();
    } else {
      setRotation({ rx: 0, ry: 0 });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerClean360Spin();
    }
  };

  if (variant === 'hero' || variant === 'poster') {
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid="omnaris-3d-hero"
        data-rot-x={Math.round(rotation.rx)}
        data-rot-y={Math.round(rotation.ry)}
        data-dragging={isDragging ? 'true' : 'false'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        title={title ?? `Drag to rotate ${OMNARIS_BRAND_NAME} 360° or tap to spin`}
        aria-label={title ?? `Standing 3D ${OMNARIS_BRAND_NAME} emblem — drag to rotate 360° or tap to spin`}
        className={`omnaris-stage omnaris-hero-interactive group relative inline-flex flex-col items-center justify-center rounded-3xl p-3 select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6b00]/70 ${className}`}
      >
        {/* Outer Surroundings Ring Glow ONLY (center masked clear so emblem never washes out) */}
        <span
          aria-hidden="true"
          className={`omnaris-outer-surround-glow pointer-events-none absolute -inset-9 rounded-full blur-2xl transition-all duration-500 ${
            isSpinning360 || isDragging ? 'opacity-90 scale-108' : 'opacity-72 scale-100'
          }`}
        />

        {/* Calm Standing 3D Gimbal Wrapper (Full 360° Drag + Smooth Spring Back to 0°,0°) */}
        <div
          className="relative z-10 flex items-center justify-center"
          style={{
            transformStyle: 'preserve-3d',
            transform: `perspective(1100px) rotateX(${rotation.rx}deg) rotateY(${rotation.ry}deg) scale(${
              isDragging ? 1.04 : 1
            })`,
            transition: isDragging
              ? 'none'
              : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Subtle Dark-Backed 3D Depth Slice (adds physical thickness during 360° rotation without brightening face) */}
          <img
            src={OMNARIS_LOGO_URL}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={`pointer-events-none absolute inset-0 object-contain opacity-30 ${sizeClass ?? 'w-32 sm:w-40 h-auto'}`}
            style={{
              transform: 'translateZ(-4px)',
              filter: 'brightness(0.75) drop-shadow(0 0 12px rgba(56,189,248,0.45))',
            }}
          />

          {/* Crisp, True-to-Color Standing 3D Phoenix Emblem (Outer Rim Glow Only) */}
          <img
            src={OMNARIS_LOGO_URL}
            alt={alt}
            draggable={false}
            className={`${
              isSpinning360
                ? 'omnaris-spin-360-standing'
                : isDragging
                  ? 'omnaris-drag-shine'
                  : 'omnaris-hero-standing-3d'
            } relative z-10 object-contain pointer-events-none ${sizeClass ?? 'w-32 sm:w-40 h-auto'}`}
            style={{ transform: 'translateZ(0px)' }}
          />
        </div>

        {/* Subtle Ground Reflection */}
        <span
          aria-hidden="true"
          className="omnaris-float-shadow relative z-0 mt-2 block h-2 w-20 sm:w-28 rounded-full blur-md opacity-60"
        />
      </div>
    );
  }

  const iconAnimClass = isSpinning360
    ? 'omnaris-spin-360-standing'
    : voicePulse
      ? 'omnaris-voice-glow'
      : flying
        ? 'omnaris-chat-glide'
        : 'omnaris-icon-glow';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sizeClass ?? 'w-7 h-7'} ${className}`}
    >
      {voicePulse && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 rounded-full omnaris-outer-surround-glow blur-md opacity-75"
        />
      )}
      <img
        src={OMNARIS_LOGO_URL}
        alt={alt}
        draggable={false}
        className={`relative z-10 w-full h-full object-contain ${iconAnimClass}`}
      />
    </span>
  );
};
