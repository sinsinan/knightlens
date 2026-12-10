import React from 'react';

interface BrandMarkProps {
  showWordmark?: boolean;
  compact?: boolean;
}

/**
 * Bespoke KnightLens crest: Staunton knight profile framed inside a subtle
 * optical aperture arc and beveled brass registration ticks.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  showWordmark = false,
  compact = false,
}) => {
  const boxSize = compact ? 'w-8 h-8' : 'w-9 h-9';

  return (
    <div className={`inline-flex items-center ${compact ? 'gap-2 sm:gap-3' : 'gap-3'} shrink-0 group`}>
      <div
        className={`${boxSize} relative flex items-center justify-center rounded-[5px] bg-[#12100e] border border-[#c9964a]/45 group-hover:border-[#c9964a]/80 transition shrink-0`}
      >
        <svg
          viewBox="0 0 36 36"
          className="w-full h-full"
          aria-hidden="true"
        >
          {/* Corner registration hairlines */}
          <path
            d="M4.5 8.5V4.5H8.5M27.5 4.5H31.5V8.5M31.5 27.5V31.5H27.5M8.5 31.5H4.5V27.5"
            fill="none"
            stroke="#c9964a"
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeLinecap="square"
          />
          {/* Subtle lens reticle arc */}
          <circle
            cx="18"
            cy="18"
            r="11.2"
            fill="none"
            stroke="#c9964a"
            strokeOpacity="0.32"
            strokeWidth="0.9"
            strokeDasharray="19 7"
          />
          {/* Refined Staunton knight silhouette & plinth */}
          <path
            d="M11.8 27.2h12.4M13.6 24.8c.3-2.6 1.5-4.4 3.4-5.7-.9-.2-1.8 0-2.6.4l-1.1-.8-.9-1.9 3.6-4 .8-2.2 2.2 1.4c2.7.5 4.5 2.7 4.9 5.5.3 2.3-.4 4.7-1.5 7.3H13.6z"
            fill="#ede6d6"
            stroke="#c9964a"
            strokeOpacity="0.6"
            strokeWidth="0.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Brass eye & bridle accent */}
          <circle cx="17.2" cy="14" r="0.7" fill="#12100e" />
        </svg>
      </div>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="font-serif text-[19px] font-medium tracking-[-0.02em] text-[#ede6d6] leading-none">
            KnightLens
          </span>
          <span className="text-[9px] font-mono uppercase tracking-[0.22em] text-[#756c60] mt-1">
            CHESS STUDY
          </span>
        </div>
      )}
    </div>
  );
};
