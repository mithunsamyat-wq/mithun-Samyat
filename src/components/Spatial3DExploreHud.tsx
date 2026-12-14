import React, { useEffect } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import {
  SPATIAL_REALMS,
  getRealmConfig,
  type SpatialRealmId,
} from '../utils/spatial3dRules';

interface Spatial3DExploreHudProps {
  visible: boolean;
  realm: SpatialRealmId;
  accentHex: string;
  onSelectRealm: (realm: SpatialRealmId) => void;
  onPulse: () => void;
  onExit: () => void;
}

export const Spatial3DExploreHud: React.FC<Spatial3DExploreHudProps> = ({
  visible,
  realm,
  accentHex,
  onSelectRealm,
  onPulse,
  onExit,
}) => {
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onExit]);

  if (!visible) return null;

  const activeRealm = getRealmConfig(realm);

  return (
    <div
      data-testid="spatial-3d-explore-hud"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl max-w-[94vw]"
    >
      <div className="pr-2 border-r border-[var(--og-border)] hidden sm:block">
        <p className="text-xs font-semibold text-[var(--og-text-strong)]">{activeRealm.label}</p>
        <p className="text-[11px] text-[var(--og-muted)]">Drag to orbit · Scroll to zoom</p>
      </div>

      <div className="flex items-center gap-1">
        {SPATIAL_REALMS.map((r) => {
          const active = r.id === realm;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRealm(r.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                  : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
              style={{ borderBottom: active ? `2px solid ${accentHex}` : '2px solid transparent' }}
            >
              {r.label.split(' ')[0]}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onPulse}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--og-surface-2)] text-xs font-medium text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)] transition-colors cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5" style={{ color: accentHex }} />
        <span>Pulse</span>
      </button>

      <button
        type="button"
        data-testid="spatial-3d-exit-explore"
        onClick={onExit}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
        style={{ backgroundColor: accentHex }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Workspace</span>
      </button>
    </div>
  );
};
