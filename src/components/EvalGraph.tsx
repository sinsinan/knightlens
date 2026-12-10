import React, { useMemo, useState } from 'react';
import type { AnalyzedMove } from '../types/chess';
import { evalToDisplay, evalToWhiteWinProb } from '../engine/classifier';
import { CLASSIFICATION_META } from './ClassificationBadge';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  moves,
  currentPly,
  onSelectPly,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 400;
  const height = 104;

  const points = useMemo(() => {
    const arr: {
      ply: number;
      label: string;
      evalText: string;
      winPct: number;
      x: number;
      y: number;
      markerColor?: string;
    }[] = [
      {
        ply: 0,
        label: 'Start',
        evalText: '+0.2',
        winPct: 52,
        x: 0,
        y: height * (1 - 0.52),
      },
    ];

    const total = Math.max(moves.length, 1);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const winPct = evalToWhiteWinProb(m.evalAfter);
      const x = ((i + 1) / total) * width;
      const y = height * (1 - winPct / 100);
      const showDot =
        m.classification === 'blunder' ||
        m.classification === 'mistake' ||
        m.classification === 'miss' ||
        m.classification === 'brilliant' ||
        m.classification === 'great';
      arr.push({
        ply: m.ply,
        label: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`,
        evalText: evalToDisplay(m.evalAfter),
        winPct,
        x,
        y,
        markerColor: showDot ? CLASSIFICATION_META[m.classification].color : undefined,
      });
    }
    return arr;
  }, [moves]);

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const lineParts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    return `M 0,${height} L ${lineParts.join(' L ')} L ${width},${height} Z`;
  }, [points]);

  const strokePath = useMemo(() => {
    if (points.length === 0) return '';
    return `M ${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')}`;
  }, [points]);

  const activePoint =
    points.find((p) => p.ply === currentPly) ?? points[0];
  const hoveredPoint = hoverIdx !== null ? points[hoverIdx] : null;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (moves.length === 0) return;
    if (e.type === 'pointerdown') {
      (e.currentTarget as SVGSVGElement).setPointerCapture?.(e.pointerId);
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * moves.length);
    setHoverIdx(idx);
    if (e.buttons === 1 || e.type === 'pointerdown' || e.pointerType === 'touch') {
      onSelectPly(idx);
    }
  };

  return (
    <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-3">
      <div className="flex items-center justify-between mb-1.5 px-0.5">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#a89f91]">
          Evaluation Advantage
        </span>
        <span className="font-mono text-xs font-medium text-[#ede6d6] tabular-nums">
          {hoveredPoint
            ? `${hoveredPoint.label} (${hoveredPoint.evalText})`
            : activePoint
              ? `${activePoint.label} (${activePoint.evalText})`
              : '—'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        onPointerDown={handlePointer}
        onPointerMove={handlePointer}
        onPointerUp={() => setHoverIdx(null)}
        onPointerCancel={() => setHoverIdx(null)}
        onPointerLeave={() => setHoverIdx(null)}
        className="w-full h-24 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.06] cursor-pointer block overflow-visible touch-none"
      >
        {/* White advantage fill */}
        <path d={areaPath} fill="#ede6d6" fillOpacity="0.82" />
        {/* Curve edge */}
        <path
          d={strokePath}
          fill="none"
          stroke="#ede6d6"
          strokeWidth="1.2"
          strokeOpacity="0.7"
        />
        {/* Equal midline */}
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#4a4138"
          strokeWidth="0.8"
          strokeDasharray="3 3"
        />

        {/* Key classification markers */}
        {points.map((p) =>
          p.markerColor ? (
            <circle
              key={`m-${p.ply}`}
              cx={p.x}
              cy={p.y}
              r={p.ply === currentPly ? 4.5 : 3.2}
              fill={p.markerColor}
              stroke="#12100e"
              strokeWidth="1"
            />
          ) : null,
        )}

        {/* Current ply cursor */}
        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              y1={0}
              x2={activePoint.x}
              y2={height}
              stroke="#c9964a"
              strokeWidth="2"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4.2"
              fill="#c9964a"
              stroke="#12100e"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>
    </div>
  );
};
