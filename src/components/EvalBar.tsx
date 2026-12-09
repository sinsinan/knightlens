import React from 'react';
import type { EvalScore } from '../types/chess';
import { evalToDisplay, evalToWhiteWinProb } from '../engine/classifier';

interface EvalBarProps {
  score: EvalScore;
  flipped: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({ score, flipped }) => {
  const whitePct = evalToWhiteWinProb(score);
  const label = evalToDisplay(score);
  const whiteAdvantage = whitePct >= 50;

  return (
    <div
      className="relative w-6 sm:w-7 h-full min-h-[260px] rounded-[3px] overflow-hidden bg-[#1c1815] border border-[#ede6d6]/12 select-none flex flex-col justify-between shrink-0"
      title={`Evaluation: ${label}`}
    >
      <div
        className={`absolute left-0 right-0 bg-[#ede6d6] transition-all duration-300 ease-out ${
          flipped ? 'top-0' : 'bottom-0'
        }`}
        style={{ height: `${whitePct}%` }}
      />

      <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-[#756c60]/45 z-10 pointer-events-none" />

      <div className="relative z-20 pt-1 text-center">
        {((!flipped && !whiteAdvantage) || (flipped && whiteAdvantage)) && (
          <span
            className={`font-mono text-[9.5px] font-medium tracking-tight tabular-nums ${
              flipped ? 'text-[#14110e]' : 'text-[#ede6d6]'
            }`}
          >
            {label}
          </span>
        )}
      </div>

      <div className="relative z-20 pb-1 text-center">
        {((!flipped && whiteAdvantage) || (flipped && !whiteAdvantage)) && (
          <span
            className={`font-mono text-[9.5px] font-medium tracking-tight tabular-nums ${
              flipped ? 'text-[#ede6d6]' : 'text-[#14110e]'
            }`}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  );
};
