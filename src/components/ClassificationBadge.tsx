import React from 'react';
import type { MoveClassification } from '../types/chess';

export interface ClassificationMeta {
  key: MoveClassification;
  label: string;
  shortGlyph: string;
  color: string;
  textColor: string;
  description: string;
}

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const CLASSIFICATION_META: Record<
  MoveClassification,
  ClassificationMeta
> = {
  brilliant: {
    key: 'brilliant',
    label: 'Sacrifice',
    shortGlyph: '!!',
    color: '#06b6d4',
    textColor: '#ffffff',
    description: 'Sound material sacrifice that seizes the initiative',
  },
  great: {
    key: 'great',
    label: 'Critical',
    shortGlyph: '!',
    color: '#3b82f6',
    textColor: '#ffffff',
    description: 'Only strong move in a sharp, critical position',
  },
  best: {
    key: 'best',
    label: 'Best',
    shortGlyph: '★',
    color: '#7fa36b',
    textColor: '#12100e',
    description: 'Top engine move according to analysis',
  },
  excellent: {
    key: 'excellent',
    label: 'Strong',
    shortGlyph: '✓',
    color: '#93b47e',
    textColor: '#12100e',
    description: 'Nearly identical in evaluation to the top move',
  },
  good: {
    key: 'good',
    label: 'Solid',
    shortGlyph: '•',
    color: '#64748b',
    textColor: '#ffffff',
    description: 'Playable move, though slightly sharper options existed',
  },
  book: {
    key: 'book',
    label: 'Theory',
    shortGlyph: 'T',
    color: '#8b5cf6',
    textColor: '#ffffff',
    description: 'Known opening book move',
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    shortGlyph: '?!',
    color: '#eab308',
    textColor: '#0f172a',
    description: 'Concedes a small portion of advantage',
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    shortGlyph: '?',
    color: '#f97316',
    textColor: '#ffffff',
    description: 'Significant error that drops measurable edge',
  },
  miss: {
    key: 'miss',
    label: 'Missed Win',
    shortGlyph: '✕',
    color: '#f43f5e',
    textColor: '#ffffff',
    description: 'Overlooked a tactical strike or forced mate',
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    shortGlyph: '??',
    color: '#dc2626',
    textColor: '#ffffff',
    description: 'Major error that swings the outcome',
  },
};

interface BadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const ClassificationBadge: React.FC<BadgeProps> = ({
  classification,
  size = 'sm',
  className = '',
}) => {
  const meta = CLASSIFICATION_META[classification];

  const sizeMap = {
    xs: 'w-4 h-4 text-[9px] rounded-[4px]',
    sm: 'w-5 h-5 text-[10px] rounded-[5px]',
    md: 'w-7 h-7 text-xs rounded-md',
    lg: 'w-9 h-9 text-sm rounded-lg',
  };

  return (
    <span
      title={`${meta.label} — ${meta.description}`}
      className={`inline-flex items-center justify-center font-extrabold leading-none shadow-md select-none shrink-0 ${sizeMap[size]} ${className}`}
      style={{
        backgroundColor: meta.color,
        color: meta.textColor,
      }}
    >
      {classification === 'book' ? (
        <svg viewBox="0 0 16 16" className="w-[58%] h-[58%] fill-current">
          <path d="M2.5 2.5A1.5 1.5 0 0 1 4 1h8a1.5 1.5 0 0 1 1.5 1.5v11a.5.5 0 0 1-.8.4L10 12H4a1.5 1.5 0 0 1-1.5-1.5v-8zm1.5 0v7.5h6.5l1.5 1.1V2.5H4z" />
        </svg>
      ) : classification === 'best' ? (
        <svg viewBox="0 0 16 16" className="w-[62%] h-[62%] fill-current">
          <path d="M8 1.3l2.06 4.18 4.61.67-3.34 3.25.79 4.59L8 11.82l-4.12 2.17.79-4.59L1.33 6.15l4.61-.67L8 1.3z" />
        </svg>
      ) : classification === 'good' ? (
        <svg viewBox="0 0 16 16" className="w-[56%] h-[56%] fill-current">
          <circle cx="8" cy="8" r="3.2" />
        </svg>
      ) : (
        <span>{meta.shortGlyph}</span>
      )}
    </span>
  );
};
