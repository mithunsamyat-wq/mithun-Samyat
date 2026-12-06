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
        className={`${dim.box} shrink-0 bg-[#0d0d20] border-2 border-[#9d8df1]/50 p-1 flex items-center justify-center overflow-hidden shadow-[0_0_18px_rgba(157,141,241,0.3)]`}
      >
        {customLogoUrl ? (
          <img
            src={customLogoUrl}
            alt="OlymGate brand logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : (
          <svg
            viewBox="0 0 200 200"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full"
            aria-label="OlymGate OG monogram"
          >
            <rect width="200" height="200" rx="16" fill="#070714" />
            <path
              d="M106 34H172V104H146V60L116 74V132C116 149 125 157 139 157C148 157 154 154 157 148V130H136V110H172V164C162 174 148 179 133 179C113 179 98 168 95 148L90 133H103L106 119C100 112 91 112 85 119L88 133H93L88 149C84 169 70 179 52 179C30 179 18 158 18 128C18 98 34 78 65 51L76 62H86V50H97V40H106V34Z"
              fill="#9d8df1"
            />
            <ellipse cx="54" cy="125" rx="16" ry="28" fill="#070714" />
            <path
              d="M68 85C79 71 106 71 118 85C106 99 79 99 68 85Z"
              fill="#070714"
            />
            <circle cx="93" cy="85" r="11" fill="#ffffff" />
            <circle cx="98" cy="82" r="5" fill="#070714" />
            <circle cx="93" cy="124" r="10" fill="#070714" />
            <path d="M87 132L77 180H109L99 132H87Z" fill="#070714" />
          </svg>
        )}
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
