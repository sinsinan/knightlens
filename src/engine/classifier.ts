import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  EvalScore,
  GameMeta,
  GameReviewSummary,
  MoveClassification,
  PieceColor,
  PieceType,
  PlayerStats,
} from '../types/chess';
import { countBoardPieces } from './pgnUtils';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Converts a White-perspective EvalScore to White's win probability in [0, 100].
 * Uses the open-source Lichess logistic win-probability curve on centipawns.
 */
export function evalToWhiteWinProb(score: EvalScore): number {
  if (score.terminalWinner === 'w') return 100;
  if (score.terminalWinner === 'b') return 0;
  if (score.isDraw) return 50;

  if (score.mate !== null) {
    if (score.mate > 0) return 100;
    if (score.mate < 0) return 0;
  }

  const cp = clamp(score.cp ?? 0, -1500, 1500);
  const win = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return clamp(win, 0, 100);
}

export function evalToMoverWinProb(score: EvalScore, mover: PieceColor): number {
  const w = evalToWhiteWinProb(score);
  return mover === 'w' ? w : 100 - w;
}

export function evalToDisplay(score: EvalScore): string {
  if (score.terminalWinner === 'w') return '1-0';
  if (score.terminalWinner === 'b') return '0-1';
  if (score.isDraw) return '0.0';
  if (score.mate !== null) {
    return score.mate > 0 ? `M${score.mate}` : `-M${Math.abs(score.mate)}`;
  }
  const pawns = (score.cp ?? 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function computeMoveAccuracy(winLoss: number): number {
  const loss = Math.max(0, winLoss);
  if (loss <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return clamp(raw, 0, 100);
}

const PIECE_WORTH: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function getMaterialForSide(fen: string, side: PieceColor): number {
  const chess = new Chess(fen);
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === side) {
        total += PIECE_WORTH[sq.type];
      }
    }
  }
  return total;
}

/**
 * Checks whether a move constitutes a real tactical/positional sacrifice
 * (e.g., placing a non-pawn piece onto an attacked square or giving up net material
 * on the move/next capture while remaining winning).
 */
function isSacrificeMove(
  fenBefore: string,
  fenAfter: string,
  from: string,
  to: string,
  color: PieceColor,
  piece: PieceType,
  captured?: PieceType,
): boolean {
  if (piece === 'p' || piece === 'k') return false;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  const chessAfter = new Chess(fenAfter);

  // If the moved piece is immediately attacked on its destination square by a lesser piece
  // or undefended while worth more than whatever it captured
  const isAttacked = chessAfter.isAttacked(to as never, enemy);
  if (!isAttacked) return false;

  const capWorth = captured ? PIECE_WORTH[captured] : 0;
  const movedWorth = PIECE_WORTH[piece];
  if (movedWorth > capWorth) {
    // Also ensure it wasn't just moving out of an attack on `from` unless it goes into a new sacrifice
    const matBefore = getMaterialForSide(fenBefore, color);
    const matAfter = getMaterialForSide(fenAfter, color);
    if (matAfter <= matBefore && from !== to) {
      return true;
    }
  }
  return false;
}

export interface ClassifyMoveInput {
  fenBefore: string;
  fenAfter: string;
  uci: string;
  from: string;
  to: string;
  color: PieceColor;
  piece: PieceType;
  captured?: PieceType;
  isCheckmate: boolean;
  isBook: boolean;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  bestMoveUci: string | null;
  secondBestEval: EvalScore | null;
  prevMoveClassification?: MoveClassification;
}

export interface ClassificationResult {
  classification: MoveClassification;
  winProbBefore: number;
  winProbAfter: number;
  winLoss: number;
  accuracy: number;
}

export function classifyMove(input: ClassifyMoveInput): ClassificationResult {
  const winProbBefore = evalToMoverWinProb(input.evalBefore, input.color);
  const winProbAfter = evalToMoverWinProb(input.evalAfter, input.color);
  const winLoss = Math.max(0, winProbBefore - winProbAfter);
  const accuracy = input.isBook
    ? 100
    : input.isCheckmate
      ? 100
      : computeMoveAccuracy(winLoss);

  if (input.isBook) {
    return {
      classification: 'book',
      winProbBefore,
      winProbAfter,
      winLoss: 0,
      accuracy: 100,
    };
  }

  if (input.isCheckmate) {
    return {
      classification: 'best',
      winProbBefore,
      winProbAfter: 100,
      winLoss: 0,
      accuracy: 100,
    };
  }

  const isEngineBest =
    input.bestMoveUci === input.uci || winLoss <= 0.35;

  const mateBeforeForMover =
    input.evalBefore.mate !== null &&
    ((input.color === 'w' && input.evalBefore.mate > 0) ||
      (input.color === 'b' && input.evalBefore.mate < 0));

  const mateAfterAgainstMover =
    (input.evalAfter.mate !== null &&
      ((input.color === 'w' && input.evalAfter.mate < 0) ||
        (input.color === 'b' && input.evalAfter.mate > 0))) ||
    (input.evalAfter.terminalWinner != null &&
      input.evalAfter.terminalWinner !== input.color);

  const mateBeforeAgainstMover =
    input.evalBefore.mate !== null &&
    ((input.color === 'w' && input.evalBefore.mate < 0) ||
      (input.color === 'b' && input.evalBefore.mate > 0));

  // Check Brilliant: sound sacrifice keeping >=55% win prob, wasn't already completely trivial >=92%
  if (
    winLoss <= 2.2 &&
    winProbAfter >= 55 &&
    winProbBefore < 92 &&
    isSacrificeMove(
      input.fenBefore,
      input.fenAfter,
      input.from,
      input.to,
      input.color,
      input.piece,
      input.captured,
    )
  ) {
    return {
      classification: 'brilliant',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  // Check Great: only/uniquely strong move with >= 12% gap over second best
  if (isEngineBest && input.secondBestEval && winProbAfter >= 45 && winProbBefore <= 92) {
    const secondWin = evalToMoverWinProb(input.secondBestEval, input.color);
    if (winProbAfter - secondWin >= 12 || winProbBefore - secondWin >= 12) {
      return {
        classification: 'great',
        winProbBefore,
        winProbAfter,
        winLoss,
        accuracy,
      };
    }
  }

  // Check Miss: missed forced mate or big chance after opponent blunder while still okay/equal
  const missedForcedMate =
    mateBeforeForMover &&
    input.evalAfter.mate === null &&
    input.evalAfter.terminalWinner !== input.color;

  const opponentJustErred =
    input.prevMoveClassification === 'blunder' ||
    input.prevMoveClassification === 'mistake';

  if (
    (missedForcedMate && winProbAfter >= 45) ||
    (opponentJustErred && winProbBefore >= 72 && winLoss >= 16 && winProbAfter >= 42)
  ) {
    return {
      classification: 'miss',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  // Blunder
  if (
    winLoss >= 20 ||
    (!mateBeforeAgainstMover && mateAfterAgainstMover && winLoss >= 8)
  ) {
    return {
      classification: 'blunder',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  if (winLoss >= 10) {
    return {
      classification: 'mistake',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  if (winLoss >= 5) {
    return {
      classification: 'inaccuracy',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  if (winLoss >= 2) {
    return {
      classification: 'good',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  if (isEngineBest) {
    return {
      classification: 'best',
      winProbBefore,
      winProbAfter,
      winLoss,
      accuracy,
    };
  }

  return {
    classification: 'excellent',
    winProbBefore,
    winProbAfter,
    winLoss,
    accuracy,
  };
}

function emptyCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function meanAccuracy(moves: AnalyzedMove[]): number | null {
  if (moves.length === 0) return null;
  const total = moves.reduce((sum, m) => sum + m.accuracy, 0);
  return Math.round((total / moves.length) * 10) / 10;
}

function computePlayerAccuracy(moves: AnalyzedMove[]): number {
  if (moves.length === 0) return 0;
  // Blend arithmetic mean with volatility-weighted mean across non-book moves
  const arith = moves.reduce((s, m) => s + m.accuracy, 0) / moves.length;
  const nonBook = moves.filter((m) => m.classification !== 'book');
  if (nonBook.length === 0) return 100;

  let weightSum = 0;
  let weighted = 0;
  for (const m of nonBook) {
    // Higher weight in sharper / critical positions
    const volatility =
      1 + Math.abs(m.winProbBefore - 50) / 50 + (m.winLoss > 8 ? 0.5 : 0);
    weightSum += volatility;
    weighted += m.accuracy * volatility;
  }
  const volMean = weighted / Math.max(weightSum, 1);
  const blended = 0.55 * arith + 0.45 * volMean;
  return Math.round(clamp(blended, 0, 100) * 10) / 10;
}

function computeEstimatedElo(
  accuracy: number,
  ownEloRaw: string,
  oppEloRaw: string,
  didWin: boolean,
  didDraw: boolean,
): number {
  const ownElo = parseInt(ownEloRaw, 10) || 800;
  const oppElo = parseInt(oppEloRaw, 10) || ownElo;
  const avgElo = (ownElo + oppElo) / 2;

  // Performance estimate centered on game's rating band and modulated by accuracy
  const accDelta = (accuracy - 68) * 15;
  const resultBonus = didWin ? 140 : didDraw ? 0 : -110;
  const raw = avgElo + accDelta + resultBonus;
  const rounded = Math.round(clamp(raw, 200, 2900) / 50) * 50;
  return rounded;
}

export function summarizeGame(
  moves: AnalyzedMove[],
  meta: GameMeta,
): GameReviewSummary {
  const buildPlayerStats = (side: PieceColor): PlayerStats => {
    const sideMoves = moves.filter((m) => m.color === side);
    const counts = emptyCounts();
    for (const m of sideMoves) {
      counts[m.classification]++;
    }

    const openingMoves = sideMoves.filter((m) => m.ply <= 16);
    const middlegameMoves = sideMoves.filter(
      (m) => m.ply > 16 && countBoardPieces(m.fenBefore) > 12 && m.ply <= 46,
    );
    const endgameMoves = sideMoves.filter(
      (m) => m.ply > 46 || (m.ply > 16 && countBoardPieces(m.fenBefore) <= 12),
    );

    const accuracy = computePlayerAccuracy(sideMoves);
    const didWin =
      (side === 'w' && meta.result === '1-0') ||
      (side === 'b' && meta.result === '0-1');
    const didDraw = meta.result === '1/2-1/2';

    const estimatedElo = computeEstimatedElo(
      accuracy,
      side === 'w' ? meta.whiteElo : meta.blackElo,
      side === 'w' ? meta.blackElo : meta.whiteElo,
      didWin,
      didDraw,
    );

    return {
      accuracy,
      estimatedElo,
      counts,
      openingAcc: meanAccuracy(openingMoves),
      middlegameAcc: meanAccuracy(middlegameMoves),
      endgameAcc: meanAccuracy(endgameMoves),
    };
  };

  const keyMoments = moves
    .filter((m) => m.isKeyMoment)
    .map((m) => m.ply);

  return {
    white: buildPlayerStats('w'),
    black: buildPlayerStats('b'),
    keyMoments,
  };
}
