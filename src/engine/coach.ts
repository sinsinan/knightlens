import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  GameMeta,
  PieceColor,
  PieceType,
} from '../types/chess';
import { evalToDisplay } from './classifier';
import { detectMovePrinciple } from './chessHelpers';

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function findBestMoveCapture(
  fenBefore: string,
  bestMoveUci: string | null,
): PieceType | undefined {
  if (!bestMoveUci || bestMoveUci.length < 4) return undefined;
  try {
    const chess = new Chess(fenBefore);
    const m = chess.move({
      from: bestMoveUci.slice(0, 2),
      to: bestMoveUci.slice(2, 4),
      promotion: bestMoveUci.length > 4 ? bestMoveUci[4] : undefined,
    });
    return m?.captured as PieceType | undefined;
  } catch {
    return undefined;
  }
}

function findOpponentReplyCapture(
  fenAfter: string,
  bestLineAfterUci: string[],
): PieceType | undefined {
  if (bestLineAfterUci.length === 0) return undefined;
  const uci = bestLineAfterUci[0];
  if (!uci || uci.length < 4) return undefined;
  try {
    const chess = new Chess(fenAfter);
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return m?.captured as PieceType | undefined;
  } catch {
    return undefined;
  }
}

export function generateCoachFeedback(
  move: Omit<AnalyzedMove, 'coachTitle' | 'coachComment'>,
  userColor: PieceColor | null,
  meta: GameMeta,
  bestReplyAfterUci: string[] = [],
): { coachTitle: string; coachComment: string } {
  const playerName =
    move.color === userColor
      ? 'You'
      : move.color === 'w'
        ? meta.white
        : meta.black;
  const poss = move.color === userColor ? 'your' : `${playerName}'s`;
  const bestSan = move.bestMoveSan;
  const evalStr = evalToDisplay(move.evalAfter);
  const mateBeforeForMover =
    move.evalBefore.mate !== null &&
    ((move.color === 'w' && move.evalBefore.mate > 0) ||
      (move.color === 'b' && move.evalBefore.mate < 0));
  const mateAfterForMover =
    move.evalAfter.mate !== null &&
    ((move.color === 'w' && move.evalAfter.mate > 0) ||
      (move.color === 'b' && move.evalAfter.mate < 0));

  if (move.isCheckmate) {
    return {
      coachTitle: `${move.san} is Checkmate!`,
      coachComment: `${playerName} delivered checkmate on ${move.to} to seal the victory!`,
    };
  }

  if (move.classification === 'book') {
    const opLabel = move.openingName ? ` in the ${move.openingName}` : '';
    return {
      coachTitle: `${move.san} is opening theory`,
      coachComment: `Standard opening theory${opLabel}. Development and central control are on track.`,
    };
  }

  if (move.classification === 'brilliant') {
    return {
      coachTitle: `${move.san} is a Sacrifice!`,
      coachComment: `A sharp sacrifice! ${playerName} puts material on the line to seize the initiative (${evalStr}).`,
    };
  }

  if (move.classification === 'great') {
    return {
      coachTitle: `${move.san} is a Critical move!`,
      coachComment: `The only strong move in a critical position! Finding ${move.san} keeps the advantage (${evalStr}).`,
    };
  }

  if (move.classification === 'best') {
    if (mateAfterForMover) {
      return {
        coachTitle: `${move.san} is the best move`,
        coachComment: `Deadly precision — ${playerName} spots the forced mate sequence (${evalStr})!`,
      };
    }
    const principle = detectMovePrinciple(
      move.fenBefore,
      move.uci,
      move.fenAfter,
    );
    const lineNote =
      move.bestLineSan.length > 1
        ? ` Next strongest: ${move.bestLineSan.slice(1, 4).join(' ')}.`
        : '';
    return {
      coachTitle: `${move.san} is the best move`,
      coachComment: principle
        ? `${principle} (${evalStr}).${lineNote}`
        : `Strongest move in this position (${evalStr}).${lineNote}`,
    };
  }

  if (move.classification === 'excellent') {
    const principle = detectMovePrinciple(
      move.fenBefore,
      move.uci,
      move.fenAfter,
    );
    return {
      coachTitle: `${move.san} is an excellent move`,
      coachComment: `${principle ?? 'Solid and accurate move'} (${evalStr}).${bestSan && bestSan !== move.san ? ` ${bestSan} was slightly sharper.` : ''}`,
    };
  }

  if (move.classification === 'good') {
    const principle = detectMovePrinciple(
      move.fenBefore,
      move.uci,
      move.fenAfter,
    );
    return {
      coachTitle: `${move.san} is a good move`,
      coachComment: `${principle ?? 'A reasonable practical choice'} (${evalStr}), though ${bestSan ?? 'another option'} kept a bit more edge.`,
    };
  }

  // Inaccuracy, Mistake, Miss, Blunder
  const missedCap = findBestMoveCapture(move.fenBefore, move.bestMoveUci);
  const replyCap = findOpponentReplyCapture(move.fenAfter, bestReplyAfterUci);

  if (move.classification === 'miss') {
    if (mateBeforeForMover && bestSan) {
      return {
        coachTitle: `${move.san} is a Missed Win`,
        coachComment: `${playerName} missed a forced checkmate! Playing ${bestSan} would have ended the game much faster.`,
      };
    }
    if (missedCap && bestSan) {
      return {
        coachTitle: `${move.san} is a Missed Win`,
        coachComment: `${playerName} missed a chance to win the ${PIECE_NAMES[missedCap]} with ${bestSan}.`,
      };
    }
    return {
      coachTitle: `${move.san} is a Missed Win`,
      coachComment: `There was a decisive tactical shot here${bestSan ? `: ${bestSan}` : ''}.`,
    };
  }

  if (move.classification === 'inaccuracy') {
    return {
      coachTitle: `${move.san} is an inaccuracy`,
      coachComment: `${bestSan ? `${bestSan} was more accurate here` : 'There was a better move'}, keeping tighter control (${evalStr}).`,
    };
  }

  if (move.classification === 'mistake') {
    if (missedCap && bestSan) {
      return {
        coachTitle: `${move.san} is a mistake`,
        coachComment: `${playerName} overlooked capturing the ${PIECE_NAMES[missedCap]} with ${bestSan}.`,
      };
    }
    if (replyCap) {
      return {
        coachTitle: `${move.san} is a mistake`,
        coachComment: `This weakens ${poss} position and lets the opponent target the ${PIECE_NAMES[replyCap]}. ${bestSan ? `${bestSan} was much better.` : ''}`,
      };
    }
    return {
      coachTitle: `${move.san} is a mistake`,
      coachComment: `This gives away ground (${evalStr}). ${bestSan ? `The engine strongly prefers ${bestSan}.` : ''}`,
    };
  }

  // Blunder
  if (mateBeforeForMover && bestSan) {
    return {
      coachTitle: `${move.san} is a blunder`,
      coachComment: `${playerName} missed a forced checkmate with ${bestSan}, letting the opponent back into the game (${evalStr}).`,
    };
  }

  if (
    move.evalAfter.mate !== null &&
    ((move.color === 'w' && move.evalAfter.mate < 0) ||
      (move.color === 'b' && move.evalAfter.mate > 0))
  ) {
    return {
      coachTitle: `${move.san} is a blunder`,
      coachComment: `This allows a forced checkmate! ${bestSan ? `${bestSan} was needed to defend.` : ''}`,
    };
  }

  if (missedCap && bestSan) {
    return {
      coachTitle: `${move.san} is a blunder`,
      coachComment: `${playerName} missed winning the ${PIECE_NAMES[missedCap]} with ${bestSan}, swinging the evaluation to ${evalStr}.`,
    };
  }

  if (replyCap) {
    return {
      coachTitle: `${move.san} is a blunder`,
      coachComment: `This leaves ${poss} ${PIECE_NAMES[replyCap]} vulnerable! ${bestSan ? `${bestSan} kept everything safe.` : ''}`,
    };
  }

  return {
    coachTitle: `${move.san} is a blunder`,
    coachComment: `A costly swing (${evalStr}). ${bestSan ? `${bestSan} was far stronger.` : ''}`,
  };
}
