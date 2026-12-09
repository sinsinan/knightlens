import { describe, expect, it } from 'vitest';
import {
  computeMachineTargetElo,
  getBotSearchConfig,
  selectMoveForTargetElo,
} from '../botPlayer';
import type { EngineLine, GameMeta } from '../../types/chess';

const SAMPLE_META: GameMeta = {
  event: 'Rated Rapid',
  site: 'Local',
  date: '2026.01.15',
  white: 'PlayerWhite',
  black: 'PlayerBlack',
  whiteElo: '533',
  blackElo: '529',
  result: '1-0',
  eco: 'C00',
  ecoUrl: '',
  opening: 'French Defense',
  timeControl: '600',
  termination: '',
  link: '',
  whiteUrl: '',
  blackUrl: '',
};

describe('Elo-calibrated botPlayer', () => {
  it('computes opponent Elo + 50 with sensible fallbacks', () => {
    const info = computeMachineTargetElo(SAMPLE_META, 'w', 'b');
    expect(info.opponentName).toBe('PlayerBlack');
    expect(info.opponentElo).toBe(529);
    expect(info.targetElo).toBe(579);

    const blackUser = computeMachineTargetElo(
      { ...SAMPLE_META, white: 'RivalPlayer', whiteElo: '547', black: 'TestUser' },
      'b',
      'w',
    );
    expect(blackUser.opponentName).toBe('RivalPlayer');
    expect(blackUser.targetElo).toBe(597);

    const missingElo = computeMachineTargetElo(
      { ...SAMPLE_META, blackElo: '' },
      'w',
      'b',
    );
    expect(missingElo.opponentElo).toBeNull();
    expect(missingElo.targetElo).toBe(650);
  });

  it('scales Stockfish search depth, multiPv, and Skill Level across ratings', () => {
    const low = getBotSearchConfig(579);
    const mid = getBotSearchConfig(1200);
    const high = getBotSearchConfig(2400);

    expect(low.depth).toBeLessThan(mid.depth);
    expect(mid.depth).toBeLessThan(high.depth);
    expect(low.multiPv).toBeGreaterThan(high.multiPv);
    expect(low.skillLevel).toBe(0);
    expect(high.skillLevel).toBeGreaterThanOrEqual(15);
  });

  it('selects top move at high Elo and samples realistic candidates at low Elo', () => {
    const fen = 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const lines: EngineLine[] = [
      {
        multipv: 1,
        depth: 4,
        score: { cp: 45, mate: null },
        pvUci: ['d2d4'],
        pvSan: ['d4'],
      },
      {
        multipv: 2,
        depth: 4,
        score: { cp: 15, mate: null },
        pvUci: ['g1f3'],
        pvSan: ['Nf3'],
      },
      {
        multipv: 3,
        depth: 4,
        score: { cp: -40, mate: null },
        pvUci: ['b1c3'],
        pvSan: ['Nc3'],
      },
    ];

    expect(selectMoveForTargetElo(lines, fen, 2300, () => 0.99)).toBe('d2d4');

    const pickedLow = new Set<string | null>([
      selectMoveForTargetElo(lines, fen, 550, () => 0.05),
      selectMoveForTargetElo(lines, fen, 550, () => 0.55),
      selectMoveForTargetElo(lines, fen, 550, () => 0.95),
    ]);
    expect(pickedLow.size).toBeGreaterThanOrEqual(2);
    for (const uci of pickedLow) {
      expect(['d2d4', 'g1f3', 'b1c3']).toContain(uci);
    }
  });
});
