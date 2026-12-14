import React, { useRef } from 'react';

export type AmbientGlowMode = 'rainbow' | 'accent' | 'off';

interface AmbientRgbAuraFrameProps {
  mode: AmbientGlowMode;
  accentHex: string;
  isAiChatActive: boolean;
  onDoubleTapToggle: () => void;
  toastMessage: string | null;
}

/**
 * Full Volumetric Rainbow & Pub/Club Ambient Lighting (ZERO sharp border lines).
 * - Replaces hard thin RGB edge lines with extended, soft feathered radial light washes
 *   that glow inward from all 4 sides and corners while leaving the central text crystal clear.
 * - Double-clicking or double-tapping any glowing screen edge toggles the aura ON/OFF cleanly.
 * - Uses zero backdrop-filter so WebGL 3D canvases remain crisp and unobstructed.
 */
export const AmbientRgbAuraFrame: React.FC<AmbientRgbAuraFrameProps> = ({
  mode,
  accentHex,
  isAiChatActive,
  onDoubleTapToggle,
  toastMessage,
}) => {
  const lastTapRef = useRef<number>(0);

  const handleTouchEnd = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 340) {
      lastTapRef.current = 0;
      onDoubleTapToggle();
    } else {
      lastTapRef.current = now;
    }
  };

  const isOn = mode !== 'off';
  const useAccentPalette = mode === 'accent';
  const containerOpacity = !isOn ? 0 : isAiChatActive ? 0.96 : 0.78;

  const topWash = useAccentPalette
    ? `radial-gradient(ellipse 68% 100% at 24% 0%, ${accentHex}44 0%, transparent 72%), radial-gradient(ellipse 64% 100% at 78% 0%, rgba(168, 85, 247, 0.34) 0%, transparent 72%)`
    : 'radial-gradient(ellipse 46% 100% at 15% 0%, rgba(56, 189, 248, 0.36) 0%, transparent 72%), radial-gradient(ellipse 46% 100% at 50% 0%, rgba(168, 85, 247, 0.34) 0%, transparent 72%), radial-gradient(ellipse 46% 100% at 85% 0%, rgba(236, 72, 153, 0.34) 0%, transparent 72%)';

  const bottomWash = useAccentPalette
    ? `radial-gradient(ellipse 65% 100% at 30% 100%, rgba(56, 189, 248, 0.3) 0%, transparent 72%), radial-gradient(ellipse 65% 100% at 75% 100%, ${accentHex}46 0%, transparent 72%)`
    : 'radial-gradient(ellipse 46% 100% at 18% 100%, rgba(16, 185, 129, 0.32) 0%, transparent 72%), radial-gradient(ellipse 48% 100% at 52% 100%, rgba(255, 107, 0, 0.34) 0%, transparent 72%), radial-gradient(ellipse 46% 100% at 86% 100%, rgba(99, 102, 241, 0.34) 0%, transparent 72%)';

  const leftWash = useAccentPalette
    ? `radial-gradient(ellipse 100% 58% at 0% 32%, ${accentHex}38 0%, transparent 74%), radial-gradient(ellipse 100% 54% at 0% 74%, rgba(56, 189, 248, 0.3) 0%, transparent 74%)`
    : 'radial-gradient(ellipse 100% 48% at 0% 24%, rgba(66, 133, 244, 0.34) 0%, transparent 74%), radial-gradient(ellipse 100% 48% at 0% 62%, rgba(236, 72, 153, 0.3) 0%, transparent 74%), radial-gradient(ellipse 100% 42% at 0% 92%, rgba(16, 185, 129, 0.3) 0%, transparent 74%)';

  const rightWash = useAccentPalette
    ? `radial-gradient(ellipse 100% 56% at 100% 26%, rgba(168, 85, 247, 0.34) 0%, transparent 74%), radial-gradient(ellipse 100% 56% at 100% 76%, ${accentHex}3c 0%, transparent 74%)`
    : 'radial-gradient(ellipse 100% 48% at 100% 22%, rgba(255, 107, 0, 0.34) 0%, transparent 74%), radial-gradient(ellipse 100% 48% at 100% 58%, rgba(139, 92, 246, 0.32) 0%, transparent 74%), radial-gradient(ellipse 100% 44% at 100% 90%, rgba(56, 189, 248, 0.34) 0%, transparent 74%)';

  return (
    <>
      {/* Full Volumetric Feathered Rainbow / Pub Ambient Lighting — ZERO sharp border lines */}
      <div
        aria-hidden="true"
        data-glow-mode={mode}
        style={
          {
            '--og-user-glow': accentHex,
            opacity: containerOpacity,
            transition: 'opacity 360ms ease',
          } as React.CSSProperties
        }
        className="fixed inset-0 pointer-events-none z-40 overflow-hidden"
      >
        {/* Top Extended Volumetric Wash */}
        <div
          className="absolute -top-6 -left-8 -right-8 h-36 sm:h-44 og-volumetric-drift"
          style={{ background: topWash }}
        />

        {/* Bottom Extended Volumetric Wash */}
        <div
          className="absolute -bottom-6 -left-8 -right-8 h-36 sm:h-44 og-volumetric-drift-alt"
          style={{ background: bottomWash }}
        />

        {/* Left Extended Volumetric Wash */}
        <div
          className="absolute -top-8 -bottom-8 -left-6 w-32 sm:w-44 og-volumetric-drift-alt"
          style={{ background: leftWash }}
        />

        {/* Right Extended Volumetric Wash */}
        <div
          className="absolute -top-8 -bottom-8 -right-6 w-32 sm:w-44 og-volumetric-drift"
          style={{ background: rightWash }}
        />
      </div>

      {/* Ultra-thin interactive outer edge hit-zones for double-tap / double-click ON/OFF toggle */}
      <div
        role="button"
        tabIndex={-1}
        aria-label="Double-tap top glowing edge to toggle volumetric rainbow aura"
        title="Double-click glowing edge to toggle rainbow aura on/off"
        onDoubleClick={onDoubleTapToggle}
        onTouchEnd={handleTouchEnd}
        className="fixed top-0 left-4 right-4 h-2.5 z-40 cursor-pointer"
      />
      <div
        role="button"
        tabIndex={-1}
        aria-label="Double-tap bottom glowing edge to toggle volumetric rainbow aura"
        title="Double-click glowing edge to toggle rainbow aura on/off"
        onDoubleClick={onDoubleTapToggle}
        onTouchEnd={handleTouchEnd}
        className="fixed bottom-0 left-4 right-4 h-2.5 z-40 cursor-pointer"
      />
      <div
        role="button"
        tabIndex={-1}
        aria-label="Double-tap left glowing edge to toggle volumetric rainbow aura"
        title="Double-click glowing edge to toggle rainbow aura on/off"
        onDoubleClick={onDoubleTapToggle}
        onTouchEnd={handleTouchEnd}
        className="fixed top-4 bottom-4 left-0 w-2.5 z-40 cursor-pointer"
      />
      <div
        role="button"
        tabIndex={-1}
        aria-label="Double-tap right glowing edge to toggle volumetric rainbow aura"
        title="Double-click glowing edge to toggle rainbow aura on/off"
        onDoubleClick={onDoubleTapToggle}
        onTouchEnd={handleTouchEnd}
        className="fixed top-4 bottom-4 right-0 w-2.5 z-40 cursor-pointer"
      />

      {/* Subtle status toast when user toggles RGB aura */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-xl text-xs font-medium text-[var(--og-text-strong)] pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
};
