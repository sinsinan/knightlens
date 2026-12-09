import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_PGN } from '../../data/defaultGame';
import { parseGamePgn } from '../../engine/pgnUtils';
import { buildForkPgn, replayUciLine } from '../forkGame';

describe('forkGame helpers', () => {
  it('replays a UCI line from a standard prefix and produces valid combined PGN', () => {
    const parsedSource = parseGamePgn(DEFAULT_GAME_PGN);
    const prefix = parsedSource.plies.slice(0, 4); // 1. e4 e5 2. Nf3 d6
    const forkStartFen = prefix[prefix.length - 1].fenAfter;

    const replayed = replayUciLine(forkStartFen, ['f1c4', 'b8c6', 'e1g1']);
    expect(replayed.moves).toHaveLength(3);
    expect(replayed.moves.map((m) => m.san)).toEqual(['Bc4', 'Nc6', 'O-O']);

    const pgn = buildForkPgn({
      white: 'Morphy, Paul',
      black: 'Stockfish (1200)',
      initialFen: parsedSource.initialFen,
      isStandardStart: true,
      prefixPlies: prefix,
      forkMoves: replayed.moves,
      result: '*',
    });

    const parsedCombined = parseGamePgn(pgn);
    expect(parsedCombined.plies).toHaveLength(7);
    expect(parsedCombined.plies[6].san).toBe('O-O');
    expect(parsedCombined.plies[6].moveNumber).toBe(4);
    expect(parsedCombined.plies[6].fenAfter).toBe(replayed.finalFen);
  });

  it('builds parseable FEN-based forked PGNs for both White-to-move and Black-to-move positions', () => {
    const whiteTurnFen =
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const whiteReplay = replayUciLine(whiteTurnFen, ['f1b5', 'a7a6']);
    const whitePgn = buildForkPgn({
      white: 'Player',
      black: 'Bot',
      initialFen: whiteTurnFen,
      isStandardStart: false,
      prefixPlies: [],
      forkMoves: whiteReplay.moves,
      result: '*',
    });
    const parsedWhite = parseGamePgn(whitePgn);
    expect(parsedWhite.initialFen).toBe(whiteTurnFen);
    expect(parsedWhite.plies).toHaveLength(2);
    expect(parsedWhite.plies[0].moveNumber).toBe(3);
    expect(parsedWhite.plies[0].color).toBe('w');
    expect(parsedWhite.plies[1].fenAfter).toBe(whiteReplay.finalFen);

    const blackTurnFen =
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const blackReplay = replayUciLine(blackTurnFen, ['b8c6', 'f1c4']);
    expect(blackReplay.moves[0].moveNumber).toBe(2);
    expect(blackReplay.moves[0].color).toBe('b');
    expect(blackReplay.moves[1].moveNumber).toBe(3);
    expect(blackReplay.moves[1].color).toBe('w');

    const blackPgn = buildForkPgn({
      white: 'Bot',
      black: 'Player',
      initialFen: blackTurnFen,
      isStandardStart: false,
      prefixPlies: [],
      forkMoves: blackReplay.moves,
      result: '*',
    });
    const parsedBlack = parseGamePgn(blackPgn);
    expect(parsedBlack.initialFen).toBe(blackTurnFen);
    expect(parsedBlack.plies).toHaveLength(2);
    expect(parsedBlack.plies[0].moveNumber).toBe(2);
    expect(parsedBlack.plies[0].color).toBe('b');
    expect(parsedBlack.plies[1].moveNumber).toBe(3);
    expect(parsedBlack.plies[1].fenAfter).toBe(blackReplay.finalFen);

    expect(new Chess(parsedBlack.plies[1].fenAfter).fen()).toBe(
      blackReplay.finalFen,
    );
  });
});
