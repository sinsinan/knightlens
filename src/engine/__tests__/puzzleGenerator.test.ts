import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_PGN } from '../../data/defaultGame';
import { STARTER_PUZZLES } from '../../data/starterPuzzles';
import type { AnalyzedMove, EngineLine } from '../../types/chess';
import { parseGamePgn } from '../pgnUtils';
import {
  classifyPuzzleThemes,
  createPuzzleFromAnalyzedMove,
  verifyAndBuildPuzzleFromPosition,
  type EvaluatorLike,
} from '../puzzleGenerator';

describe('Starter tactical puzzles & Stockfish puzzle generator', () => {
  it('validates all starter puzzles against chess.js', () => {
    expect(STARTER_PUZZLES.length).toBeGreaterThanOrEqual(6);

    for (const p of STARTER_PUZZLES) {
      if (p.setupFen && p.setupMoveUci) {
        const setupChess = new Chess(p.setupFen);
        const appliedSetup = setupChess.move({
          from: p.setupMoveUci.slice(0, 2),
          to: p.setupMoveUci.slice(2, 4),
          promotion:
            p.setupMoveUci.length > 4 ? p.setupMoveUci[4] : undefined,
        });
        expect(appliedSetup).toBeTruthy();
        expect(setupChess.fen()).toBe(p.fen);
      }

      const chess = new Chess(p.fen);
      expect(chess.turn()).toBe(p.solverColor);
      expect(p.solutionUci.length).toBeGreaterThanOrEqual(1);
      expect(p.solutionUci.length % 2).toBe(1); // Must end on solver's move

      const playedSans: string[] = [];
      for (const uci of p.solutionUci) {
        const m = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        expect(m).toBeTruthy();
        if (m) playedSans.push(m.san);
      }
      expect(playedSans).toEqual(p.solutionSan);

      if (
        p.themes.includes('mate_in_1') ||
        p.themes.includes('mate_in_2') ||
        p.themes.includes('mate_in_3')
      ) {
        expect(chess.isCheckmate()).toBe(true);
      }
    }
  });

  it('classifies mate-in-2 sacrifices accurately without leaking moves in hintText', () => {
    const opera = STARTER_PUZZLES.find((p) => p.id === 'builtin-opera-finale')!;
    const res = classifyPuzzleThemes(opera.fen, opera.solutionUci, {
      cp: null,
      mate: 2,
    });
    expect(res.themes).toContain('mate_in_2');
    expect(res.themes).toContain('sacrifice');
    expect(res.hintText.toLowerCase()).not.toContain('qb8');
  });

  it('accepts uniquely winning tactics and rejects ambiguous positions', async () => {
    const opera = STARTER_PUZZLES.find((p) => p.id === 'builtin-opera-finale')!;

    const winningMockEngine: EvaluatorLike = {
      async evaluatePosition(fen: string): Promise<EngineLine[]> {
        if (fen === opera.fen) {
          return [
            {
              multipv: 1,
              depth: 12,
              score: { cp: null, mate: 2 },
              pvUci: ['b3b8'],
              pvSan: ['Qb8+'],
            },
            {
              multipv: 2,
              depth: 12,
              score: { cp: -120, mate: null },
              pvUci: ['d1d7'],
              pvSan: ['Rxd7'],
            },
          ];
        }
        if (fen.includes('1Q2kb1r')) {
          return [
            {
              multipv: 1,
              depth: 12,
              score: { cp: null, mate: -1 },
              pvUci: ['d7b8'],
              pvSan: ['Nxb8'],
            },
          ];
        }
        return [
          {
            multipv: 1,
            depth: 12,
            score: { cp: null, mate: 1 },
            pvUci: ['d1d8'],
            pvSan: ['Rd8#'],
          },
          {
            multipv: 2,
            depth: 12,
            score: { cp: 0, mate: null },
            pvUci: ['d1d2'],
            pvSan: ['Rd2'],
          },
        ];
      },
    };

    const built = await verifyAndBuildPuzzleFromPosition(winningMockEngine, {
      fen: opera.fen,
      sourceGameId: 'opera-1858',
      sourceMovePly: 30,
      opponentName: 'Count',
    });
    expect(built).not.toBeNull();
    expect(built!.solutionSan).toEqual(['Qb8+', 'Nxb8', 'Rd8#']);

    const ambiguousMockEngine: EvaluatorLike = {
      async evaluatePosition(): Promise<EngineLine[]> {
        return [
          {
            multipv: 1,
            depth: 12,
            score: { cp: 35, mate: null },
            pvUci: ['e2e4'],
            pvSan: ['e4'],
          },
          {
            multipv: 2,
            depth: 12,
            score: { cp: 30, mate: null },
            pvUci: ['d2d4'],
            pvSan: ['d4'],
          },
        ];
      },
    };

    const rejected = await verifyAndBuildPuzzleFromPosition(
      ambiguousMockEngine,
      {
        fen: new Chess().fen(),
      },
    );
    expect(rejected).toBeNull();
  });

  it('punishes opponent blunders (e.g. Opera Game 15... Nxd7) via afterCandidate in createPuzzleFromAnalyzedMove', async () => {
    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    const prevPly = parsed.plies[28]; // 15. Bxd7+
    const blunderPly = parsed.plies[29]; // 15... Nxd7
    const operaFinaleFen = blunderPly.fenAfter;

    const blunderMove: AnalyzedMove = {
      ...blunderPly,
      evalBefore: { cp: null, mate: 2 }, // Mate against Black before 15... Nxd7
      evalAfter: { cp: null, mate: 2 },
      winProbBefore: 5, // Blunderer (Black) is already getting mated
      winProbAfter: 0,
      winLoss: 5,
      accuracy: 40,
      classification: 'mistake',
      bestMoveUci: null,
      bestMoveSan: null,
      bestLineUci: [],
      bestLineSan: [],
      secondBestEval: null,
      coachTitle: 'Nxd7 loses by force',
      coachComment: 'Allows Qb8+ deflection.',
      isKeyMoment: true,
    };

    const mockEngine: EvaluatorLike = {
      async evaluatePosition(fen: string): Promise<EngineLine[]> {
        if (fen === operaFinaleFen) {
          return [
            {
              multipv: 1,
              depth: 12,
              score: { cp: null, mate: 2 },
              pvUci: ['b3b8'],
              pvSan: ['Qb8+'],
            },
            {
              multipv: 2,
              depth: 12,
              score: { cp: -100, mate: null },
              pvUci: ['b3c3'],
              pvSan: ['Qc3'],
            },
          ];
        }
        if (fen.includes('1Q2kb1r')) {
          return [
            {
              multipv: 1,
              depth: 12,
              score: { cp: null, mate: -1 },
              pvUci: ['d7b8'],
              pvSan: ['Nxb8'],
            },
          ];
        }
        return [
          {
            multipv: 1,
            depth: 12,
            score: { cp: null, mate: 1 },
            pvUci: ['d1d8'],
            pvSan: ['Rd8#'],
          },
          {
            multipv: 2,
            depth: 12,
            score: { cp: 0, mate: null },
            pvUci: ['d1d2'],
            pvSan: ['Rd2'],
          },
        ];
      },
    };

    const puzzle = await createPuzzleFromAnalyzedMove(
      mockEngine,
      blunderMove,
      prevPly,
      parsed.meta,
      'opera-test',
      undefined,
      'w', // White is the student; Black just played 15... Nxd7
    );
    expect(puzzle).not.toBeNull();
    expect(puzzle!.solverColor).toBe('w');
    expect(puzzle!.themes).toContain('mate_in_2');
    expect(puzzle!.solutionSan).toEqual(['Qb8+', 'Nxb8', 'Rd8#']);
  });
});
