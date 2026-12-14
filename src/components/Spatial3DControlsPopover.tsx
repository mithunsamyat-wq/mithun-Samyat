import React from 'react';
import {
  Atom,
  Box,
  Compass,
  Expand,
  Orbit,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  SPATIAL_REALMS,
  getRealmConfig,
  type Spatial3DPreferences,
  type SpatialIntensity,
  type SpatialQualityMode,
  type SpatialRealmId,
} from '../utils/spatial3dRules';

interface Spatial3DControlsPopoverProps {
  open: boolean;
  prefs: Spatial3DPreferences;
  accentHex: string;
  onClose: () => void;
  onToggleEnabled: () => void;
  onSelectRealm: (realm: SpatialRealmId) => void;
  onSelectIntensity: (intensity: SpatialIntensity) => void;
  onSelectQuality?: (quality: SpatialQualityMode) => void;
  onToggleDepthTilt: () => void;
  onEnterExplore: () => void;
  onPulseCore: () => void;
}

function renderRealmIcon(id: SpatialRealmId) {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'real-cosmos':
      return <Sun className={cls} />;
    case 'mirror-dimension':
      return <Box className={cls} />;
    case 'quantum-lattice':
      return <Atom className={cls} />;
    case 'singularity-portal':
      return <Orbit className={cls} />;
    case 'cyber-sanctum':
      return <Compass className={cls} />;
  }
}

export const Spatial3DControlsPopover: React.FC<Spatial3DControlsPopoverProps> = ({
  open,
  prefs,
  accentHex,
  onClose,
  onToggleEnabled,
  onSelectRealm,
  onSelectIntensity,
  onSelectQuality,
  onToggleDepthTilt,
  onEnterExplore,
  onPulseCore,
}) => {
  if (!open) return null;

  const currentRealm = getRealmConfig(prefs.realm);
  const realCosmos = SPATIAL_REALMS[0];
  const surrealRealms = SPATIAL_REALMS.slice(1);

  return (
    <div
      data-testid="spatial-3d-popover"
      role="dialog"
      aria-label="3D spatial experience controls"
      className="absolute right-4 top-14 z-30 w-[356px] max-w-[92vw] max-h-[82vh] overflow-y-auto rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-4 space-y-3.5 text-[var(--og-text)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
            3D Spatial World
          </h2>
          <p className="text-xs text-[var(--og-muted)] truncate">
            {prefs.enabled ? currentRealm.label : '2D flat canvas mode'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            aria-label="Toggle 3D spatial world"
            data-testid="spatial-3d-enabled-toggle"
            onClick={onToggleEnabled}
            className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--og-border-strong)] bg-[var(--og-surface-2)] transition-colors cursor-pointer"
            style={{ backgroundColor: prefs.enabled ? accentHex : '' }}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                prefs.enabled ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D controls"
            className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Real-Space Natural 3D Featured Option */}
      <div className={`space-y-2 transition-opacity ${prefs.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
          3D Environment
        </p>

        {realCosmos && (
          <button
            type="button"
            data-testid={`spatial-realm-${realCosmos.id}`}
            aria-pressed={prefs.realm === realCosmos.id}
            onClick={() => onSelectRealm(realCosmos.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
              prefs.realm === realCosmos.id
                ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]/60'
            }`}
            style={{ borderColor: prefs.realm === realCosmos.id ? accentHex : '' }}
          >
            <span style={{ color: prefs.realm === realCosmos.id ? accentHex : realCosmos.primaryHex }}>
              {renderRealmIcon(realCosmos.id)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-[var(--og-text-strong)]">
                {realCosmos.label}
              </span>
              <span className="block text-[11px] text-[var(--og-muted)]">
                Real Milky Way panorama, solar photosphere & orbiting Earth
              </span>
            </span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          {surrealRealms.map((realm) => {
            const active = prefs.realm === realm.id;
            return (
              <button
                key={realm.id}
                type="button"
                data-testid={`spatial-realm-${realm.id}`}
                aria-pressed={active}
                onClick={() => onSelectRealm(realm.id)}
                className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                    : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]/60'
                }`}
                style={{ borderColor: active ? accentHex : '' }}
              >
                <span
                  className="mt-0.5"
                  style={{ color: active ? accentHex : realm.secondaryHex }}
                >
                  {renderRealmIcon(realm.id)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold truncate text-[var(--og-text-strong)]">
                    {realm.label}
                  </span>
                  <span className="block text-[11px] text-[var(--og-muted)] truncate">
                    {realm.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Motion & Depth Intensity + Device GPU Quality */}
      <div className={`grid grid-cols-2 gap-2.5 transition-opacity ${prefs.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
            Depth Motion
          </p>
          <div className="grid grid-cols-3 gap-0.5 bg-[var(--og-bg)] p-1 rounded-xl border border-[var(--og-border)]">
            {(['subtle', 'immersive', 'hyper'] as SpatialIntensity[]).map((level) => {
              const active = prefs.intensity === level;
              return (
                <button
                  key={level}
                  type="button"
                  data-testid={`spatial-intensity-${level}`}
                  onClick={() => onSelectIntensity(level)}
                  className={`px-1 py-1 rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {level === 'immersive' ? 'Med' : level === 'subtle' ? 'Low' : 'High'}
                </button>
              );
            })}
          </div>
        </div>

        {onSelectQuality && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
              GPU Quality
            </p>
            <div className="grid grid-cols-3 gap-0.5 bg-[var(--og-bg)] p-1 rounded-xl border border-[var(--og-border)]">
              {(['auto', 'ultra', 'balanced'] as SpatialQualityMode[]).map((q) => {
                const active = prefs.qualityMode === q;
                return (
                  <button
                    key={q}
                    type="button"
                    data-testid={`spatial-quality-${q}`}
                    onClick={() => onSelectQuality(q)}
                    className={`px-1 py-1 rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    {q === 'balanced' ? 'Eco' : q}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Spatial UI Perspective Tilt Toggle */}
      <div
        className={`pt-2.5 border-t border-[var(--og-border)] flex items-center justify-between gap-3 transition-opacity ${
          prefs.enabled ? '' : 'opacity-45 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--og-text-strong)]">
            Spatial UI Depth Tilt
          </p>
          <p className="text-[11px] text-[var(--og-muted)]">
            Subtle cursor parallax on floating panels
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.depthTilt}
          aria-label="Toggle 3D UI depth tilt"
          data-testid="spatial-3d-tilt-toggle"
          onClick={onToggleDepthTilt}
          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--og-border-strong)] bg-[var(--og-surface-2)] transition-colors cursor-pointer"
          style={{ backgroundColor: prefs.depthTilt ? accentHex : '' }}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              prefs.depthTilt ? 'translate-x-5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Interactive Actions */}
      <div
        className={`pt-2.5 border-t border-[var(--og-border)] flex items-center gap-2 transition-opacity ${
          prefs.enabled ? '' : 'opacity-45 pointer-events-none'
        }`}
      >
        <button
          type="button"
          data-testid="spatial-3d-explore-btn"
          onClick={onEnterExplore}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: accentHex }}
        >
          <Expand className="w-3.5 h-3.5" />
          <span>Explore 3D Space</span>
        </button>
        <button
          type="button"
          data-testid="spatial-3d-pulse-btn"
          onClick={onPulseCore}
          title="Send solar flare / pulse wave through 3D space"
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)] transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: accentHex }} />
          <span>Pulse</span>
        </button>
      </div>
    </div>
  );
};
