import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  analyzeBoardThreats,
  describeEvalPlainEnglish,
  describeMovePlainEnglish,
  detectMovePrinciple,
} from '../chessHelpers';

const START_FEN = new Chess().fen();

describe('chessHelpers plain-English beginner coaching utilities', () => {
  describe('describeMovePlainEnglish', () => {
    it('describes standard piece moves, captures, and checks in plain English', () => {
      expect(describeMovePlainEnglish(START_FEN, 'e2e4')).toBe(
        'Pawn moves to e4',
      );
      expect(describeMovePlainEnglish(START_FEN, 'g1f3')).toBe(
        'Knight moves to f3',
      );

      const captureFen =
        'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
      expect(describeMovePlainEnglish(captureFen, 'e4d5')).toBe(
        'Pawn takes Pawn on d5',
      );

      // Scholar's Mate finish
      const mateFen =
        'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
      expect(describeMovePlainEnglish(mateFen, 'h5f7')).toBe(
        'Queen takes Pawn on f7 — checkmate!',
      );
    });

    it('describes castling and promotions', () => {
      const castleFen =
        'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
      expect(describeMovePlainEnglish(castleFen, 'e1g1')).toBe(
        'Castles kingside (tucks your king safe)',
      );

      const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
      expect(describeMovePlainEnglish(promoFen, 'a7a8q')).toContain(
        'Pawn promotes to a Queen on a8',
      );
    });

    it('returns empty string for invalid or empty input', () => {
      expect(describeMovePlainEnglish(START_FEN, '')).toBe('');
      expect(describeMovePlainEnglish(START_FEN, null)).toBe('');
      expect(describeMovePlainEnglish(START_FEN, 'e2e5')).toBe('');
    });
  });

  describe('describeEvalPlainEnglish', () => {
    it('explains terminal outcomes and forced mates clearly', () => {
      expect(
        describeEvalPlainEnglish({ cp: null, mate: null, terminalWinner: 'w' }, 'w'),
      ).toMatchObject({
        headline: 'You win by checkmate!',
        tone: 'good',
      });

      expect(
        describeEvalPlainEnglish({ cp: null, mate: 2 }, 'b'),
      ).toMatchObject({
        headline: 'Watch out: mate in 2',
        tone: 'bad',
      });

      expect(
        describeEvalPlainEnglish({ cp: null, mate: null, isDraw: true }),
      ).toMatchObject({
        headline: 'Draw',
        tone: 'even',
      });
    });

    it('interprets centipawn advantage from White or Black perspective', () => {
      expect(describeEvalPlainEnglish({ cp: 15, mate: null }, 'w')).toMatchObject({
        headline: 'About equal',
        tone: 'even',
      });

      expect(describeEvalPlainEnglish({ cp: 350, mate: null }, 'w')).toMatchObject({
        headline: "You're completely winning",
        tone: 'good',
      });

      expect(describeEvalPlainEnglish({ cp: 350, mate: null }, 'b')).toMatchObject({
        headline: 'Opponent is winning',
        tone: 'bad',
      });

      expect(describeEvalPlainEnglish({ cp: -180, mate: null }, 'b')).toMatchObject({
        headline: 'You have a clear edge',
        tone: 'good',
      });
    });
  });

  describe('analyzeBoardThreats', () => {
    it('reports no threats from the starting position or checkmate', () => {
      expect(analyzeBoardThreats(START_FEN)).toEqual({
        undefendedSquares: [],
        vulnerableSquares: [],
        allThreatSquares: [],
        summary: null,
      });

      const mateFen =
        'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
      expect(analyzeBoardThreats(mateFen)).toEqual({
        undefendedSquares: [],
        vulnerableSquares: [],
        allThreatSquares: [],
        summary: null,
      });
    });

    it('detects undefended attacked pieces and pieces attacked by a lesser piece', () => {
      // Black queen on d5 is undefended and attacked by White knight on c3; White to move.
      const undefendedQueenFen = '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1';
      const undefRes = analyzeBoardThreats(undefendedQueenFen);
      expect(undefRes.undefendedSquares).toContain('d5');
      expect(undefRes.allThreatSquares).toContain('d5');
      expect(undefRes.summary).toContain('d5');

      // White queen on d4 is defended by a rook on d1, but attacked by a pawn on e5 (lower value!).
      const pawnAttackFen = '4k3/8/8/4p3/3Q4/8/8/3RK3 w - - 0 1';
      const vulnRes = analyzeBoardThreats(pawnAttackFen);
      expect(vulnRes.vulnerableSquares).toContain('d4');
      expect(vulnRes.summary).toContain('d4');
    });
  });

  describe('detectMovePrinciple', () => {
    it('recognizes castling, promotion, clean captures, and minor-piece development', () => {
      const castleBefore =
        'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
      const castleChess = new Chess(castleBefore);
      castleChess.move({ from: 'e1', to: 'g1' });
      expect(
        detectMovePrinciple(castleBefore, 'e1g1', castleChess.fen()),
      ).toContain('Castles');

      const devChess = new Chess(START_FEN);
      devChess.move({ from: 'g1', to: 'f3' });
      expect(
        detectMovePrinciple(START_FEN, 'g1f3', devChess.fen()),
      ).toContain('Develops the knight');

      const capBefore = '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1';
      const capChess = new Chess(capBefore);
      capChess.move({ from: 'c3', to: 'd5' });
      expect(
        detectMovePrinciple(capBefore, 'c3d5', capChess.fen()),
      ).toContain('winning a Queen');

      expect(detectMovePrinciple(START_FEN, 'bad', START_FEN)).toBeNull();
    });
  });
});
