import React, { useEffect, useMemo, useState } from 'react';
import type { DetectedChatMood } from '../utils/omnarisEmotionEngine';

interface ChatMoodEffectsProps {
  mood: DetectedChatMood | null;
  triggerId: number;
}

interface EmojiParticle {
  id: string;
  emoji: string;
  leftPct: number;
  delayMs: number;
  durationSec: number;
  sizeClass: string;
  driftX: string;
  rotStart: string;
  rotEnd: string;
}

/**
 * Non-intrusive, GPU-accelerated ambient mood lighting & falling emojis overlay
 * triggered dynamically by emotional chat moments (sad comfort, joyful wins,
 * playful roasts, caring scolding, and warm affectionate connection).
 */
export const ChatMoodEffects: React.FC<ChatMoodEffectsProps> = ({ mood, triggerId }) => {
  const [visibleKey, setVisibleKey] = useState<number>(0);

  useEffect(() => {
    if (!mood || !mood.shouldShowEffect || triggerId <= 0) return;
    setVisibleKey(triggerId);
    const timer = window.setTimeout(() => {
      setVisibleKey(0);
    }, Math.max(2800, mood.durationMs + 450));
    return () => window.clearTimeout(timer);
  }, [mood, triggerId]);

  const particles = useMemo<EmojiParticle[]>(() => {
    if (!mood || mood.emojis.length === 0 || visibleKey === 0) return [];
    const count = 16;
    const sizes = ['text-xl sm:text-2xl', 'text-2xl sm:text-3xl', 'text-lg sm:text-xl'];
    return Array.from({ length: count }, (_, idx) => {
      const emoji = mood.emojis[idx % mood.emojis.length];
      // Deterministic organic spread across viewport width (avoid cluttering center text heavily)
      const lane = ((idx * 17 + visibleKey * 11) % 88) + 6;
      const delayMs = (idx % 6) * 165 + Math.floor(idx / 6) * 280;
      const durationSec = 2.6 + ((idx * 7) % 10) * 0.14;
      const driftPx = ((idx % 2 === 0 ? 1 : -1) * (14 + ((idx * 13) % 28)));
      return {
        id: `${visibleKey}-${idx}`,
        emoji,
        leftPct: lane,
        delayMs,
        durationSec,
        sizeClass: sizes[idx % sizes.length],
        driftX: `${driftPx}px`,
        rotStart: `${idx % 2 === 0 ? -18 : 18}deg`,
        rotEnd: `${idx % 2 === 0 ? 28 : -28}deg`,
      };
    });
  }, [mood, visibleKey]);

  if (!mood || !mood.shouldShowEffect || visibleKey === 0) return null;

  return (
    <div
      key={visibleKey}
      data-testid="chat-mood-effects"
      data-mood={mood.mood}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
    >
      {/* Seamless Edge-Soft Ambient Mood Lighting Wash */}
      <div
        className="og-mood-ambient-wash absolute inset-0"
        style={
          {
            '--mood-dur': `${(mood.durationMs / 1000).toFixed(2)}s`,
            background: `radial-gradient(ellipse 75% 42% at 50% 0%, ${mood.glowPrimary} 0%, transparent 72%), radial-gradient(ellipse 68% 45% at 50% 100%, ${mood.glowSecondary} 0%, transparent 74%)`,
          } as React.CSSProperties
        }
      />

      {/* Gently Falling Mood Emojis */}
      {particles.map((p) => (
        <span
          key={p.id}
          className={`og-mood-emoji-fall absolute top-0 ${p.sizeClass}`}
          style={
            {
              left: `${p.leftPct}%`,
              '--emoji-delay': `${p.delayMs}ms`,
              '--emoji-dur': `${p.durationSec.toFixed(2)}s`,
              '--emoji-drift-x': p.driftX,
              '--emoji-rot-start': p.rotStart,
              '--emoji-rot-end': p.rotEnd,
              filter: `drop-shadow(0 0 12px ${mood.glowPrimary})`,
            } as React.CSSProperties
          }
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
};
