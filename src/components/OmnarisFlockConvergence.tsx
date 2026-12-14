import React, { useEffect, useState } from 'react';
import { OMNARIS_LOGO_URL } from '../utils/olymgateAiConfig';

interface OmnarisFlockConvergenceProps {
  /** Incrementing this triggers 14 parallel phoenix/falcon birds (7 left, 7 right) streaking into the center emblem. */
  trigger: number;
}

interface FlockBirdSpec {
  id: string;
  side: 'left' | 'right';
  startX: string;
  startY: string;
  tilt: string;
  delay: string;
  sizeClass: string;
  glowColor: string;
}

const PARALLEL_FLOCK_BIRDS: FlockBirdSpec[] = [
  // 7 Parallel Intelligence Birds converging from the LEFT
  {
    id: 'l-1',
    side: 'left',
    startX: '-390px',
    startY: '-165px',
    tilt: '24deg',
    delay: '0ms',
    sizeClass: 'w-11 h-11 sm:w-13 sm:h-13',
    glowColor: 'rgba(56, 189, 248, 0.96)',
  },
  {
    id: 'l-2',
    side: 'left',
    startX: '-460px',
    startY: '-95px',
    tilt: '15deg',
    delay: '55ms',
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16',
    glowColor: 'rgba(99, 102, 241, 0.96)',
  },
  {
    id: 'l-3',
    side: 'left',
    startX: '-490px',
    startY: '-24px',
    tilt: '6deg',
    delay: '105ms',
    sizeClass: 'w-15 h-15 sm:w-18 sm:h-18',
    glowColor: 'rgba(168, 85, 247, 0.96)',
  },
  {
    id: 'l-4',
    side: 'left',
    startX: '-430px',
    startY: '38px',
    tilt: '-6deg',
    delay: '155ms',
    sizeClass: 'w-12 h-12 sm:w-14 sm:h-14',
    glowColor: 'rgba(236, 72, 153, 0.96)',
  },
  {
    id: 'l-5',
    side: 'left',
    startX: '-370px',
    startY: '102px',
    tilt: '-15deg',
    delay: '200ms',
    sizeClass: 'w-11 h-11 sm:w-13 sm:h-13',
    glowColor: 'rgba(255, 107, 0, 0.96)',
  },
  {
    id: 'l-6',
    side: 'left',
    startX: '-295px',
    startY: '162px',
    tilt: '-25deg',
    delay: '245ms',
    sizeClass: 'w-10 h-10 sm:w-12 sm:h-12',
    glowColor: 'rgba(250, 204, 21, 0.95)',
  },
  {
    id: 'l-7',
    side: 'left',
    startX: '-255px',
    startY: '-190px',
    tilt: '32deg',
    delay: '130ms',
    sizeClass: 'w-9 h-9 sm:w-11 sm:h-11',
    glowColor: 'rgba(16, 185, 129, 0.95)',
  },
  // 7 Parallel Intelligence Birds converging from the RIGHT
  {
    id: 'r-1',
    side: 'right',
    startX: '390px',
    startY: '-165px',
    tilt: '24deg',
    delay: '0ms',
    sizeClass: 'w-11 h-11 sm:w-13 sm:h-13',
    glowColor: 'rgba(16, 185, 129, 0.96)',
  },
  {
    id: 'r-2',
    side: 'right',
    startX: '460px',
    startY: '-95px',
    tilt: '15deg',
    delay: '55ms',
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16',
    glowColor: 'rgba(56, 189, 248, 0.96)',
  },
  {
    id: 'r-3',
    side: 'right',
    startX: '490px',
    startY: '-24px',
    tilt: '6deg',
    delay: '105ms',
    sizeClass: 'w-15 h-15 sm:w-18 sm:h-18',
    glowColor: 'rgba(255, 107, 0, 0.96)',
  },
  {
    id: 'r-4',
    side: 'right',
    startX: '430px',
    startY: '38px',
    tilt: '-6deg',
    delay: '155ms',
    sizeClass: 'w-12 h-12 sm:w-14 sm:h-14',
    glowColor: 'rgba(168, 85, 247, 0.96)',
  },
  {
    id: 'r-5',
    side: 'right',
    startX: '370px',
    startY: '102px',
    tilt: '-15deg',
    delay: '200ms',
    sizeClass: 'w-11 h-11 sm:w-13 sm:h-13',
    glowColor: 'rgba(236, 72, 153, 0.96)',
  },
  {
    id: 'r-6',
    side: 'right',
    startX: '295px',
    startY: '162px',
    tilt: '-25deg',
    delay: '245ms',
    sizeClass: 'w-10 h-10 sm:w-12 sm:h-12',
    glowColor: 'rgba(250, 204, 21, 0.95)',
  },
  {
    id: 'r-7',
    side: 'right',
    startX: '255px',
    startY: '-190px',
    tilt: '32deg',
    delay: '130ms',
    sizeClass: 'w-9 h-9 sm:w-11 sm:h-11',
    glowColor: 'rgba(99, 102, 241, 0.95)',
  },
];

/**
 * Parallel Intelligence Flock Convergence Effect:
 * 14 glowing 3D birds (7 from the left, 7 from the right) streak inward in layered
 * depth arcs and fuse into the central always-shining OMNARIS hero emblem with a
 * volumetric rainbow core burst — symbolizing parallel multi-engine intelligence uniting.
 */
export const OmnarisFlockConvergence: React.FC<OmnarisFlockConvergenceProps> = ({ trigger }) => {
  const [activeKey, setActiveKey] = useState<number>(0);

  useEffect(() => {
    if (trigger <= 0) return;
    setActiveKey(trigger);
    const timer = window.setTimeout(() => {
      setActiveKey(0);
    }, 1650);
    return () => window.clearTimeout(timer);
  }, [trigger]);

  if (activeKey === 0) return null;

  return (
    <div
      key={activeKey}
      data-testid="omnaris-flock-convergence"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible z-20"
    >
      {/* Volumetric Rainbow Fusion Burst at Exact Center When 14 Parallel Birds Merge */}
      <span
        className="og-fusion-core-burst absolute w-56 h-56 rounded-full blur-2xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.96) 0%, rgba(56,189,248,0.86) 24%, rgba(168,85,247,0.78) 52%, rgba(255,107,0,0.72) 76%, transparent 100%)',
        }}
      />

      {/* 14 Converging Parallel Phoenix Birds (7 Left + 7 Right) */}
      {PARALLEL_FLOCK_BIRDS.map((bird) => (
        <span
          key={bird.id}
          className={`absolute flex items-center justify-center ${
            bird.side === 'left' ? 'og-bird-converge-left' : 'og-bird-converge-right'
          }`}
          style={
            {
              '--bird-start-x': bird.startX,
              '--bird-start-y': bird.startY,
              '--bird-tilt': bird.tilt,
              '--bird-delay': bird.delay,
            } as React.CSSProperties
          }
        >
          {/* Glowing Rainbow Flight Trail Aura */}
          <span
            className="absolute -inset-2.5 rounded-full blur-md opacity-90"
            style={{ background: bird.glowColor }}
          />
          <img
            src={OMNARIS_LOGO_URL}
            alt=""
            draggable={false}
            className={`relative z-10 object-contain ${bird.sizeClass}`}
            style={{
              filter: `drop-shadow(0 0 14px ${bird.glowColor}) drop-shadow(0 0 28px rgba(255,107,0,0.72))`,
            }}
          />
        </span>
      ))}
    </div>
  );
};
