import React from 'react';

interface OlymGateLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  showPoweredBy?: boolean;
  customLogoUrl?: string | null;
  stacked?: boolean;
}

const SIZES = {
  xs: { box: 'w-8 h-8', title: 'text-2xl', sub: 'text-[10px]' },
  sm: { box: 'w-10 h-10', title: 'text-3xl', sub: 'text-[10px]' },
  md: { box: 'w-12 h-12', title: 'text-4xl', sub: 'text-xs' },
  lg: { box: 'w-16 h-16', title: 'text-5xl', sub: 'text-xs' },
};

export const OlymGateLogo: React.FC<OlymGateLogoProps> = ({
  size = 'sm',
  showWordmark = true,
  showPoweredBy = true,
  customLogoUrl = null,
  stacked = false,
}) => {
  const dim = SIZES[size];

  return (
    <div
      className={`inline-flex ${
        stacked ? 'flex-col items-center text-center gap-3' : 'flex-row items-center gap-3'
      }`}
    >
      <div
        className={`${dim.box} shrink-0 rounded-xl bg-[#01034A] border border-[#ff6b00]/35 flex items-center justify-center overflow-hidden shadow-[0_6px_22px_rgba(255,107,0,0.22)]`}
      >
        <img
          src={customLogoUrl || '/olymgate-logo-512.png'}
          alt="OlymGate brand logo"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      {(showWordmark || showPoweredBy) && (
        <div className={`flex flex-col ${stacked ? 'items-center' : 'items-start'}`}>
          {showWordmark && (
            <span className={`${dim.title} logo-3d leading-none whitespace-nowrap`}>
              OLYM<span className="text-[#9d8df1]">_</span>GATE
            </span>
          )}
          {showPoweredBy && (
            <span className={`${dim.sub} mt-1 font-mono uppercase tracking-[0.14em] text-[#f0f0ff]/60 whitespace-nowrap`}>
              Powered by <span className="text-[#9d8df1]">Morpheous Rockefeller</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
};
