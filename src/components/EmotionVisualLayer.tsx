import React, { useMemo } from 'react';
import type { VisualReactionPlan } from '../utils/omnarisVisualReactionEngine';

interface EmotionVisualLayerProps {
  reaction: VisualReactionPlan | null;
  burstKey: number;
}

interface EmojiParticle {
  id: string;
  emoji: string;
  leftPct: number;
  delayMs: number;
  durationMs: number;
  sizePx: number;
  driftPx: number;
  rotateDeg: number;
}

/**
 * Lightweight, GPU-composited (`transform` + `opacity` only) contextual emoji overlay.
 * Renders at most 12 particles per burst with deterministic paths and zero JS animation loops
 * so the main UI thread and audio playback never stutter or leak memory.
 */
export const EmotionVisualLayer: React.FC<EmotionVisualLayerProps> = React.memo(
  ({ reaction, burstKey }) => {
    const particles = useMemo<EmojiParticle[]>(() => {
      if (!reaction || burstKey <= 0 || reaction.particleCount <= 0 || reaction.emojis.length === 0) {
        return [];
      }
      const count = Math.min(12, Math.max(4, reaction.particleCount));
      const list: EmojiParticle[] = [];
      for (let i = 0; i < count; i += 1) {
        const seed = (burstKey * 37 + i * 73) % 1000;
        const leftPct = 8 + ((i * (84 / count) + (seed % 7)) % 84);
        const delayMs = (i % 5) * 140 + (seed % 90);
        const isSad = reaction.emotion === 'sad';
        const durationMs = isSad ? 2700 + (seed % 600) : 2100 + (seed % 700);
        const sizePx = 22 + (seed % 14);
        const driftPx = ((seed % 2 === 0 ? 1 : -1) * (14 + (seed % 24)));
        const rotateDeg = ((seed % 2 === 0 ? 1 : -1) * (8 + (seed % 18)));
        list.push({
          id: `${burstKey}-${i}`,
          emoji: reaction.emojis[i % reaction.emojis.length],
          leftPct: Math.round(leftPct * 10) / 10,
          delayMs,
          durationMs,
          sizePx,
          driftPx,
          rotateDeg,
        });
      }
      return list;
    }, [reaction, burstKey]);

    if (!reaction || particles.length === 0 || reaction.emojiMotion === 'none') {
      return null;
    }

    const isFalling = reaction.emojiMotion === 'fall';

    return (
      <div
        aria-hidden="true"
        data-testid="live-voice-emoji-layer"
        data-emotion={reaction.emotion}
        data-motion={reaction.emojiMotion}
        className="pointer-events-none fixed inset-0 z-[60] overflow-hidden select-none"
      >
        {particles.map((p) => (
          <span
            key={p.id}
            className={isFalling ? 'og-emoji-fall' : 'og-emoji-float'}
            style={
              {
                left: `${p.leftPct}%`,
                fontSize: `${p.sizePx}px`,
                animationDelay: `${p.delayMs}ms`,
                animationDuration: `${p.durationMs}ms`,
                '--og-drift-x': `${p.driftPx}px`,
                '--og-rot': `${p.rotateDeg}deg`,
              } as React.CSSProperties
            }
          >
            {p.emoji}
          </span>
        ))}
      </div>
    );
  }
);

EmotionVisualLayer.displayName = 'EmotionVisualLayer';
