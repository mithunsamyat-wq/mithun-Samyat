import React from 'react';
import { AlertTriangle, Loader2, Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import {
  SPEECH_SPEED_OPTIONS,
  type VoicePlaybackSnapshot,
} from '../utils/voiceStateMachine';

interface VoiceControlBarProps {
  snapshot: VoicePlaybackSnapshot;
  isActiveTurn: boolean;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReplay: () => void;
  onChangeRate: (rate: number) => void;
}

export const VoiceControlBar: React.FC<VoiceControlBarProps> = ({
  snapshot,
  isActiveTurn,
  onPlay,
  onPause,
  onResume,
  onStop,
  onReplay,
  onChangeRate,
}) => {
  const phase = isActiveTurn ? snapshot.phase : 'IDLE';
  const isPlaying = phase === 'PLAYING';
  const isGenerating = phase === 'GENERATING';
  const isPaused = phase === 'PAUSED';
  const isActive = isPlaying || isGenerating || isPaused;
  const diag = isActiveTurn ? snapshot.diagnostics : null;
  const showIncompleteWarning = Boolean(
    !isActive && diag && (diag.mismatchDetected || diag.completionStatus === 'error')
  );

  if (!isActive) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onPlay}
          aria-label="Read aloud"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--og-surface-2)] hover:text-[var(--og-text-strong)] text-xs cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>
            {phase === 'COMPLETED' || phase === 'CANCELLED'
              ? 'Replay'
              : phase === 'FAILED'
                ? 'Retry'
                : 'Listen'}
          </span>
        </button>

        {showIncompleteWarning && (
          <button
            type="button"
            onClick={onReplay}
            data-testid="voice-retry-incomplete-btn"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] hover:bg-amber-500/25 cursor-pointer"
            title={diag?.lastError || 'Voice playback did not finish completely'}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>
              {diag?.autoplayBlocked
                ? 'Tap to play audio'
                : phase === 'FAILED'
                  ? 'Voice failed · Retry'
                  : 'Audio incomplete · Retry'}
            </span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Voice playback controls"
      data-testid="voice-control-bar-active"
      className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--og-surface-2)] border border-[var(--og-border-strong)] text-xs text-[var(--og-text-strong)]"
    >
      {isGenerating && (
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--og-muted)] pr-1">
          <Loader2 className="w-3 h-3 animate-spin text-[var(--og-accent)]" />
          Preparing voice…
        </span>
      )}

      {(isPlaying || isGenerating) && (
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause voice playback"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[var(--og-surface-hover)] cursor-pointer"
        >
          <Pause className="w-3 h-3" />
          <span>Pause</span>
        </button>
      )}

      {isPaused && (
        <button
          type="button"
          onClick={onResume}
          aria-label="Resume voice playback"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--og-accent)] text-white cursor-pointer"
        >
          <Play className="w-3 h-3" />
          <span>Resume</span>
        </button>
      )}

      <button
        type="button"
        onClick={onStop}
        aria-label="Stop voice playback"
        data-testid="voice-stop-btn"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white font-medium cursor-pointer"
      >
        <Square className="w-3 h-3" />
        <span>Stop</span>
      </button>

      <button
        type="button"
        onClick={onReplay}
        aria-label="Replay voice response"
        className="p-1 rounded-full hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
      </button>

      <select
        aria-label="Voice speaking speed"
        value={snapshot.rate}
        onChange={(e) => onChangeRate(Number(e.target.value))}
        className="bg-transparent text-[11px] font-mono text-[var(--og-muted)] focus:outline-none cursor-pointer"
      >
        {SPEECH_SPEED_OPTIONS.map((spd) => (
          <option key={spd} value={spd} className="bg-[var(--og-surface)] text-[var(--og-text-strong)]">
            {spd}x
          </option>
        ))}
      </select>

      {snapshot.chunks.length > 1 && (
        <span
          data-testid="voice-chunk-progress"
          className="text-[10px] font-mono text-[var(--og-muted)] pl-1 tabular-nums"
        >
          {snapshot.currentChunkIndex + 1}/{snapshot.chunks.length}
        </span>
      )}

      {diag?.activeExpressionLabel && isPlaying && (
        <span className="hidden sm:inline text-[10px] text-[var(--og-muted)] pl-1">
          · {diag.activeExpressionLabel}
        </span>
      )}
    </div>
  );
};
