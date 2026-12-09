import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_PGN } from '../../data/defaultGame';
import { lookupOpeningPrefix } from '../../data/openings';
import {
  classifyMove,
  computeMoveAccuracy,
  evalToDisplay,
  evalToWhiteWinProb,
  summarizeGame,
} from '../classifier';
import {
  exportAnnotatedPgn,
  getMaterialState,
  parseGamePgn,
  splitMultiGamePgn,
  uciLineToSan,
} from '../pgnUtils';
import {
  getTerminalPositionScore,
  normalizeScoreToWhite,
  parseUciInfoLine,
} from '../uciWorker';
import type { AnalyzedMove } from '../../types/chess';

describe('PGN parsing & Opera Game verification', () => {
  it('parses the public-domain 17-move Opera Game with exact final checkmate FEN', () => {
    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    expect(parsed.meta.white).toBe('Morphy, Paul');
    expect(parsed.meta.black).toBe('Duke Karl / Count Isouard');
    expect(parsed.meta.result).toBe('1-0');
    expect(parsed.plies.length).toBe(33); // 16 full moves + 17. Rd8# = 33 plies

    const lastPly = parsed.plies[parsed.plies.length - 1];
    expect(lastPly.san).toBe('Rd8#');
    expect(lastPly.isCheckmate).toBe(true);
    expect(lastPly.fenAfter).toBe(
      '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17',
    );
  });

  it('recognizes Philidor / King Knight opening prefix', () => {
    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    const hit = lookupOpeningPrefix(parsed.plies.map((p) => p.san));
    expect(hit.eco).toBe('C40');
    expect(hit.name).toContain("King's Knight");
    expect(hit.bookPlyCount).toBeGreaterThanOrEqual(2);
  });

  it('computes captured material accurately at the final position', () => {
    const mat = getMaterialState(
      '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17',
    );
    expect(mat.whiteAdvantage).toBeLessThan(0);
    expect(mat.capturedByWhite.length).toBeGreaterThan(0);
    expect(mat.capturedByBlack.length).toBeGreaterThan(0);
  });

  it('converts UCI lines to SAN cleanly', () => {
    const san = uciLineToSan(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      ['e2e4', 'e7e6', 'd2d4'],
    );
    expect(san).toEqual(['e4', 'e6', 'd4']);
  });
});

describe('Stockfish UCI normalization & terminal detection', () => {
  it('normalizes Black-to-move centipawn & mate scores to White perspective', () => {
    const whiteTurn = normalizeScoreToWhite({ cp: 150, mate: null }, 'w');
    expect(whiteTurn.cp).toBe(150);

    const blackTurn = normalizeScoreToWhite({ cp: 150, mate: null }, 'b');
    expect(blackTurn.cp).toBe(-150);

    const blackMate = normalizeScoreToWhite({ cp: null, mate: 2 }, 'b');
    expect(blackMate.mate).toBe(-2);
  });

  it('parses UCI info lines with MultiPV correctly', () => {
    const fen = 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const parsed = parseUciInfoLine(
      'info depth 12 seldepth 16 multipv 1 score cp 35 nodes 12000 pv d2d4 d7d5',
      fen,
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.depth).toBe(12);
    expect(parsed?.multipv).toBe(1);
    expect(parsed?.score.cp).toBe(35);
    expect(parsed?.pvSan).toEqual(['d4', 'd5']);
  });

  it('detects terminal checkmate position without needing engine search', () => {
    const terminal = getTerminalPositionScore(
      '2r2kr1/pp1pnQ1p/n2P4/2q1pp1B/7P/2P5/PP3P2/R3K1NR b KQ - 2 25',
    );
    expect(terminal).not.toBeNull();
    expect(terminal?.[0].score.terminalWinner).toBe('w');
    expect(evalToDisplay(terminal![0].score)).toBe('1-0');
    expect(evalToWhiteWinProb(terminal![0].score)).toBe(100);
  });
});

describe('Move classification & accuracy bounds', () => {
  it('keeps accuracy strictly within [0, 100]', () => {
    expect(computeMoveAccuracy(0)).toBe(100);
    expect(computeMoveAccuracy(50)).toBeGreaterThanOrEqual(0);
    expect(computeMoveAccuracy(200)).toBe(0);
  });

  it('classifies book, best, blunder, and checkmate properly', () => {
    const startFen =
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const afterE4 =
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

    const bookRes = classifyMove({
      fenBefore: startFen,
      fenAfter: afterE4,
      uci: 'e2e4',
      from: 'e2',
      to: 'e4',
      color: 'w',
      piece: 'p',
      isCheckmate: false,
      isBook: true,
      evalBefore: { cp: 20, mate: null },
      evalAfter: { cp: 20, mate: null },
      bestMoveUci: 'e2e4',
      secondBestEval: null,
    });
    expect(bookRes.classification).toBe('book');

    const blunderRes = classifyMove({
      fenBefore: startFen,
      fenAfter: afterE4,
      uci: 'g2g4',
      from: 'g2',
      to: 'g4',
      color: 'w',
      piece: 'p',
      isCheckmate: false,
      isBook: false,
      evalBefore: { cp: 150, mate: null },
      evalAfter: { cp: -400, mate: null },
      bestMoveUci: 'e2e4',
      secondBestEval: null,
    });
    expect(blunderRes.classification).toBe('blunder');

    const mateRes = classifyMove({
      fenBefore: startFen,
      fenAfter: afterE4,
      uci: 'e2e4',
      from: 'e2',
      to: 'e4',
      color: 'w',
      piece: 'q',
      isCheckmate: true,
      isBook: false,
      evalBefore: { cp: 500, mate: 1 },
      evalAfter: { cp: null, mate: 0, terminalWinner: 'w' },
      bestMoveUci: 'e2e4',
      secondBestEval: null,
    });
    expect(mateRes.classification).toBe('best');
    expect(mateRes.accuracy).toBe(100);
  });

  it('summarizes game stats and exports valid annotated PGN', () => {
    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    const mockMoves: AnalyzedMove[] = parsed.plies.map((p, idx) => ({
      ...p,
      evalBefore: { cp: 30, mate: null },
      evalAfter: p.isCheckmate
        ? { cp: null, mate: 0, terminalWinner: 'w' }
        : { cp: idx % 2 === 0 ? 40 : 30, mate: null },
      winProbBefore: 53,
      winProbAfter: p.isCheckmate ? 100 : 54,
      winLoss: 0,
      accuracy: 98,
      classification: idx < 2 ? 'book' : 'best',
      bestMoveUci: p.uci,
      bestMoveSan: p.san,
      bestLineUci: [p.uci],
      bestLineSan: [p.san],
      secondBestEval: null,
      coachTitle: `${p.san} is good`,
      coachComment: 'Solid move.',
      isKeyMoment: p.isCheckmate,
    }));

    const summary = summarizeGame(mockMoves, parsed.meta);
    expect(summary.white.accuracy).toBeGreaterThan(90);
    expect(summary.black.accuracy).toBeGreaterThan(90);
    expect(summary.keyMoments).toContain(33);

    const pgnOut = exportAnnotatedPgn(parsed.meta, mockMoves);
    expect(pgnOut).toContain('[White "Morphy, Paul"]');
    expect(pgnOut).toContain('[%eval #]');
    expect(pgnOut).toContain('17. Rd8#');
  });

  it('splits single and multi-game PGN collections accurately', () => {
    expect(splitMultiGamePgn(DEFAULT_GAME_PGN)).toHaveLength(1);

    const g2 = `[Event "Mini 2"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

    const g3 = `[Event "Mini 3"]
[White "Carol"]
[Black "Dave"]
[Result "1/2-1/2"]

1. d4 d5 2. c4 e6 1/2-1/2`;

    const combined = `${DEFAULT_GAME_PGN}\n\n${g2}\n\n${g3}`;
    const chunks = splitMultiGamePgn(combined);
    expect(chunks).toHaveLength(3);
    expect(parseGamePgn(chunks[0]).meta.white).toBe('Morphy, Paul');
    expect(parseGamePgn(chunks[1]).meta.white).toBe('Alice');
    expect(parseGamePgn(chunks[2]).plies).toHaveLength(4);
  });
});
