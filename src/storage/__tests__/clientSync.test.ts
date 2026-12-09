import { describe, expect, it } from 'vitest';
import {
  normalizeChessComGameId,
  normalizeLichessGameId,
  parseChessComGame,
  parseLichessGame,
} from '../clientSync';

describe('clientSync parsers', () => {
  it('normalizes Chess.com and Lichess links into stable IDs', () => {
    expect(
      normalizeChessComGameId('https://www.chess.com/game/live/188110622392'),
    ).toBe('chesscom:live:188110622392');
    expect(normalizeLichessGameId('AbC123Xy')).toBe('lichess:AbC123Xy');
  });

  it('parses a Chess.com raw game for the target user and detects castling', () => {
    const rec = parseChessComGame(
      {
        rules: 'chess',
        url: 'https://www.chess.com/game/live/999888777',
        time_class: 'rapid',
        time_control: '600',
        end_time: 1700000000,
        white: { username: 'AliceChess', rating: 1320, result: 'win' },
        black: { username: 'BobOpponent', rating: 1295, result: 'resigned' },
        accuracies: { white: 84.5, black: 71.2 },
        pgn: `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.01.10"]
[White "AliceChess"]
[Black "BobOpponent"]
[Result "1-0"]
[ECO "C50"]
[Opening "Italian Game"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 1-0`,
      },
      'alicechess',
    );

    expect(rec).not.toBeNull();
    expect(rec?.id).toBe('chesscom:live:999888777');
    expect(rec?.userColor).toBe('w');
    expect(rec?.resultForUser).toBe('win');
    expect(rec?.castledByMove12Fast).toBe(true);
    expect(rec?.openingEco).toBe('C50');
    expect(rec?.chessComAccuracy).toBe(84.5);
  });

  it('parses a Lichess standard game for black with loss detail', () => {
    const rec = parseLichessGame(
      {
        id: 'Lichess99',
        variant: 'standard',
        winner: 'white',
        status: 'mate',
        speed: 'blitz',
        lastMoveAt: 1700000500000,
        clock: { initial: 180, increment: 2 },
        opening: { eco: 'B20', name: 'Sicilian Defense' },
        players: {
          white: { user: { name: 'WhiteGM' }, rating: 1500 },
          black: { user: { name: 'StudentHero' }, rating: 1450 },
        },
        pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 1-0',
      },
      'studenthero',
    );

    expect(rec).not.toBeNull();
    expect(rec?.id).toBe('lichess:Lichess99');
    expect(rec?.userColor).toBe('b');
    expect(rec?.resultForUser).toBe('loss');
    expect(rec?.userResultDetail).toBe('checkmated');
    expect(rec?.castledByMove12Fast).toBe(false);
    expect(rec?.openingName).toBe('Sicilian Defense');
  });

  it('skips non-standard variants or empty PGNs', () => {
    expect(
      parseChessComGame(
        { rules: 'chess960', pgn: '1. e4 e5' },
        'alicechess',
      ),
    ).toBeNull();
    expect(
      parseLichessGame(
        { id: 'x1', variant: 'crazyhouse', pgn: '1. e4 e5' },
        'alicechess',
      ),
    ).toBeNull();
  });
});
