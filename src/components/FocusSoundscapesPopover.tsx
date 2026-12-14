import React from 'react';
import {
  CloudRain,
  Coffee,
  Headphones,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Timer,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  FOCUS_SOUNDSCAPES,
  FOCUS_TIMER_PRESETS,
  formatFocusCountdown,
  getSoundscapeMeta,
  type FocusAudioPreferences,
  type FocusSoundscapeId,
} from '../utils/focusSoundscapeRules';

interface FocusSoundscapesPopoverProps {
  open: boolean;
  prefs: FocusAudioPreferences;
  isPlaying: boolean;
  accentHex: string;
  timerRunning: boolean;
  remainingSeconds: number;
  onClose: () => void;
  onSelectSoundscape: (id: FocusSoundscapeId) => void;
  onTogglePlay: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleSfx: () => void;
  onSelectTimerDuration: (minutes: number) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
}

function renderSoundscapeIcon(id: FocusSoundscapeId) {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'rain':
      return <CloudRain className={cls} />;
    case 'brown-noise':
      return <Waves className={cls} />;
    case 'cafe':
      return <Coffee className={cls} />;
    case 'lofi-drone':
      return <Headphones className={cls} />;
    case 'binaural-focus':
      return <Radio className={cls} />;
    case 'forest-night':
      return <Trees className={cls} />;
  }
}

export const FocusSoundscapesPopover: React.FC<FocusSoundscapesPopoverProps> = ({
  open,
  prefs,
  isPlaying,
  accentHex,
  timerRunning,
  remainingSeconds,
  onClose,
  onSelectSoundscape,
  onTogglePlay,
  onChangeVolume,
  onToggleSfx,
  onSelectTimerDuration,
  onToggleTimer,
  onResetTimer,
}) => {
  if (!open) return null;

  const activeMeta = getSoundscapeMeta(prefs.activeSoundscapeId);
  const volumePercent = Math.round(prefs.ambientVolume * 100);

  return (
    <div
      data-testid="focus-audio-popover"
      role="dialog"
      aria-label="Focus study soundscapes and sound effects"
      className="absolute right-4 top-14 z-30 w-[340px] max-w-[92vw] rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-4 space-y-4 text-[var(--og-text)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">Focus Audio</h2>
          <p className="text-xs text-[var(--og-muted)] truncate">
            {isPlaying ? `Playing ${activeMeta.label}` : 'Ambient soundscapes for study'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="focus-audio-play-toggle"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause soundscape' : 'Play soundscape'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: accentHex }}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close focus audio"
            className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Soundscapes Grid */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
          Study Soundscapes
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {FOCUS_SOUNDSCAPES.map((item) => {
            const isSelected = prefs.activeSoundscapeId === item.id;
            const isActivePlaying = isSelected && isPlaying;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`soundscape-option-${item.id}`}
                aria-pressed={isActivePlaying}
                onClick={() => onSelectSoundscape(item.id)}
                className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                    : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]/60'
                }`}
                style={{ borderColor: isSelected ? accentHex : '' }}
              >
                <span
                  className="mt-0.5"
                  style={{ color: isSelected ? accentHex : item.accentHint }}
                >
                  {renderSoundscapeIcon(item.id)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold truncate text-[var(--og-text-strong)]">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-[var(--og-muted)] truncate">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ambient Volume Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor="focus-ambient-volume-slider"
            className="font-medium text-[var(--og-text)]"
          >
            Ambient Volume
          </label>
          <span
            data-testid="focus-ambient-volume-value"
            className="font-mono text-[11px] tabular-nums text-[var(--og-muted)]"
          >
            {volumePercent}%
          </span>
        </div>
        <input
          id="focus-ambient-volume-slider"
          data-testid="focus-ambient-volume"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumePercent}
          onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
          aria-label="Ambient soundscape volume"
          className="w-full h-1.5 rounded-lg appearance-none bg-[var(--og-surface-2)] cursor-pointer"
          style={{ accentColor: accentHex }}
        />
      </div>

      {/* Focus Session Timer */}
      <div className="pt-3 border-t border-[var(--og-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--og-text)]">
            <Timer className="w-3.5 h-3.5 text-[var(--og-muted)]" />
            <span>Focus Timer</span>
          </div>
          {prefs.focusDurationMinutes > 0 && (
            <span
              data-testid="focus-timer-display"
              className="font-mono text-xs font-semibold tabular-nums text-[var(--og-text-strong)]"
            >
              {formatFocusCountdown(remainingSeconds)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[var(--og-bg)] p-1 rounded-xl border border-[var(--og-border)]">
            {FOCUS_TIMER_PRESETS.map((mins) => {
              const selected = prefs.focusDurationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  data-testid={`focus-timer-preset-${mins}`}
                  onClick={() => onSelectTimerDuration(mins)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {mins === 0 ? 'Off' : `${mins}m`}
                </button>
              );
            })}
          </div>

          {prefs.focusDurationMinutes > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="focus-timer-toggle"
                onClick={onToggleTimer}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] text-xs font-medium text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)] transition-colors cursor-pointer"
              >
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={onResetTimer}
                aria-label="Reset focus timer"
                className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sound Effects Toggle */}
      <div className="pt-3 border-t border-[var(--og-border)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {prefs.sfxEnabled ? (
            <Volume2 className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
          ) : (
            <VolumeX className="w-4 h-4 shrink-0 text-[var(--og-muted)]" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--og-text-strong)]">Sound Effects</p>
            <p className="text-[11px] text-[var(--og-muted)] truncate">
              UI chimes, focus bells &amp; alerts
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.sfxEnabled}
          aria-label="Toggle workspace sound effects"
          data-testid="focus-sfx-toggle"
          onClick={onToggleSfx}
          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--og-border-strong)] bg-[var(--og-surface-2)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--og-accent)]"
          style={{
            backgroundColor: prefs.sfxEnabled ? accentHex : '',
          }}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              prefs.sfxEnabled ? 'translate-x-5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
