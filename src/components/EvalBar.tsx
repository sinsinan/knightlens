import React from 'react';
import type { EvalScore } from '../types/chess';
import { evalToDisplay, evalToWhiteWinProb } from '../engine/classifier';

interface EvalBarProps {
  score: EvalScore;
  flipped: boolean;
  orientation?: 'vertical' | 'horizontal';
}

export const EvalBar: React.FC<EvalBarProps> = ({
  score,
  flipped,
  orientation = 'vertical',
}) => {
  const whitePct = evalToWhiteWinProb(score);
  const label = evalToDisplay(score);
  const whiteAdvantage = whitePct >= 50;

  if (orientation === 'horizontal') {
    const labelOnLeft =
      (!flipped && whiteAdvantage) || (flipped && !whiteAdvantage);

    return (
      <div
        className="relative w-full h-5 rounded-[3px] overflow-hidden bg-[#1c1815] border border-[#ede6d6]/[0.12] select-none flex items-center justify-between px-2 shrink-0"
        title={`Evaluation: ${label}`}
      >
        <div
          className={`absolute top-0 bottom-0 bg-[#ede6d6] transition-all duration-300 ease-out ${
            flipped ? 'right-0' : 'left-0'
          }`}
          style={{ width: `${whitePct}%` }}
        />

        <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[#756c60]/45 z-10 pointer-events-none" />

        <span
          className={`relative z-20 font-mono text-[10px] font-semibold tracking-tight tabular-nums ${
            labelOnLeft
              ? whiteAdvantage
                ? 'text-[#14110e]'
                : 'text-[#ede6d6]'
              : 'opacity-0'
          }`}
        >
          {labelOnLeft ? label : ''}
        </span>

        <span
          className={`relative z-20 font-mono text-[10px] font-semibold tracking-tight tabular-nums ${
            !labelOnLeft
              ? whiteAdvantage
                ? 'text-[#14110e]'
                : 'text-[#ede6d6]'
              : 'opacity-0'
          }`}
        >
          {!labelOnLeft ? label : ''}
        </span>
      </div>
    );
  }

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
