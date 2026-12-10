import React from 'react';
import type { PieceColor, PieceType } from '../types/chess';
import { ChessPiece } from './ChessPieces';

interface PlayerBarProps {
  name: string;
  elo?: string;
  color: PieceColor;
  isUser: boolean;
  isActiveTurn: boolean;
  capturedPieces: PieceType[];
  materialAdvantage: number;
  accuracy?: number;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  name,
  elo,
  color,
  isUser,
  isActiveTurn,
  capturedPieces,
  materialAdvantage,
  accuracy,
}) => {
  const capturedPieceColor: PieceColor = color === 'w' ? 'b' : 'w';

  const hasCaptures = capturedPieces.length > 0 || materialAdvantage > 0;

  return (
    <div className="flex items-center justify-between gap-2 py-1 lg:py-2 px-0.5">
      <div className="flex items-center gap-2 lg:gap-2.5 min-w-0">
        <span
          className={`w-3 h-3 lg:w-3.5 lg:h-3.5 rounded-[2px] shrink-0 border ${
            color === 'w'
              ? 'bg-[#ede6d6] border-[#ede6d6]/40'
              : 'bg-[#1c1815] border-[#ede6d6]/30'
          }`}
        />

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 lg:gap-2 flex-nowrap min-w-0">
            <span className="font-medium text-[13px] lg:text-sm text-[#ede6d6] truncate max-w-[140px] sm:max-w-[230px]">
              {name}
            </span>
            {elo && (
              <span className="font-mono text-[11px] lg:text-xs text-[#a89f91] tabular-nums shrink-0">
                {elo}
              </span>
            )}
            {isUser && (
              <span className="font-mono text-[9.5px] lg:text-[10px] uppercase tracking-wider text-[#c9964a] shrink-0">
                You
              </span>
            )}
            {isActiveTurn && (
              <span
                title="To move"
                className="w-1.5 h-1.5 rounded-full bg-[#c9964a] shrink-0"
              />
            )}
          </div>

          <div
            className={`${
              hasCaptures ? 'flex' : 'hidden lg:flex'
            } items-center gap-0.5 min-h-[16px] mt-0.5`}
          >
            {capturedPieces.map((piece, idx) => (
              <div key={`${piece}-${idx}`} className="w-3.5 h-3.5 lg:w-4 lg:h-4 -ml-0.5 first:ml-0">
                <ChessPiece color={capturedPieceColor} type={piece} />
              </div>
            ))}
            {materialAdvantage > 0 && (
              <span className="ml-1 font-mono text-[10.5px] lg:text-[11px] font-medium text-[#a89f91] tabular-nums">
                +{materialAdvantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {typeof accuracy === 'number' && (
        <div className="shrink-0 flex items-center gap-1.5 px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09]">
          <span className="text-[11px] text-[#756c60] hidden sm:inline">
            Accuracy
          </span>
          <span className="font-mono text-[11px] lg:text-sm font-medium text-[#ede6d6] tabular-nums">
            {accuracy.toFixed(1)}%
          </span>
        </div>
      )}
    </div>
  );
};
