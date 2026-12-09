import { Chess, type Square } from 'chess.js';
import type { EvalScore, PieceColor, PieceType } from '../types/chess';

const PIECE_WORDS: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 99,
};

const CENTER_SQUARES = new Set(['d4', 'd5', 'e4', 'e5']);

/**
 * Translates a UCI move (e.g. "c4f7") in a given FEN into plain English
 * suitable for beginners and casual chess players.
 */
export function describeMovePlainEnglish(
  fenBefore: string,
  uci: string | null | undefined,
): string {
  if (!uci || uci.length < 4) return '';
  try {
    const chess = new Chess(fenBefore);
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? (uci[4] as PieceType) : undefined,
    });
    if (!m) return '';

    if (m.flags.includes('k')) {
      return chess.isCheckmate()
        ? 'Castles kingside — checkmate!'
        : chess.inCheck()
          ? 'Castles kingside with check'
          : 'Castles kingside (tucks your king safe)';
    }
    if (m.flags.includes('q')) {
      return chess.isCheckmate()
        ? 'Castles queenside — checkmate!'
        : chess.inCheck()
          ? 'Castles queenside with check'
          : 'Castles queenside (tucks your king safe)';
    }

    const moverName = PIECE_WORDS[m.piece as PieceType] ?? 'Piece';
    let text = '';

    if (m.promotion) {
      const promoName = PIECE_WORDS[m.promotion as PieceType] ?? 'Queen';
      if (m.captured) {
        const capName = PIECE_WORDS[m.captured as PieceType] ?? 'piece';
        text = `Pawn takes ${capName} on ${m.to} and becomes a ${promoName}`;
      } else {
        text = `Pawn promotes to a ${promoName} on ${m.to}`;
      }
    } else if (m.captured) {
      const capName = PIECE_WORDS[m.captured as PieceType] ?? 'piece';
      text = `${moverName} takes ${capName} on ${m.to}`;
    } else {
      text = `${moverName} moves to ${m.to}`;
    }

    if (chess.isCheckmate()) {
      text += ' — checkmate!';
    } else if (chess.inCheck()) {
      text += ' with check';
    }

    return text;
  } catch {
    return '';
  }
}

export function describeEvalPlainEnglish(
  score: EvalScore,
  userColor?: PieceColor | null,
): {
  headline: string;
  detail: string;
  tone: 'good' | 'even' | 'warn' | 'bad';
} {
  if (score.terminalWinner) {
    const sideName = score.terminalWinner === 'w' ? 'White' : 'Black';
    const userWon = userColor != null && userColor === score.terminalWinner;
    return {
      headline: userColor ? (userWon ? 'You win by checkmate!' : 'Checkmate') : `${sideName} wins`,
      detail: `${sideName} delivered checkmate.`,
      tone: userColor ? (userWon ? 'good' : 'bad') : 'even',
    };
  }

  if (score.isDraw) {
    return {
      headline: 'Draw',
      detail: 'The game is drawn.',
      tone: 'even',
    };
  }

  if (score.mate !== null) {
    const absMate = Math.abs(score.mate);
    const winningSide: PieceColor = score.mate > 0 ? 'w' : 'b';
    const sideLabel = winningSide === 'w' ? 'White' : 'Black';
    if (userColor) {
      const userWinning = userColor === winningSide;
      return {
        headline: userWinning ? `Checkmate in ${absMate}!` : `Watch out: mate in ${absMate}`,
        detail: userWinning
          ? 'You have a forced checkmate.'
          : 'Opponent has a forced checkmate.',
        tone: userWinning ? 'good' : 'bad',
      };
    }
    return {
      headline: `${sideLabel}: mate in ${absMate}`,
      detail: `${sideLabel} has a forced checkmate.`,
      tone: 'even',
    };
  }

  const cpWhite = score.cp ?? 0;
  const perspectiveCp = userColor === 'b' ? -cpWhite : cpWhite;
  const absCp = Math.abs(perspectiveCp);
  const leaderLabel =
    userColor != null
      ? perspectiveCp >= 0
        ? 'You'
        : 'Opponent'
      : cpWhite >= 0
        ? 'White'
        : 'Black';

  if (absCp < 55) {
    return {
      headline: 'About equal',
      detail: 'Both sides have roughly even chances.',
      tone: 'even',
    };
  }

  if (userColor != null) {
    if (perspectiveCp >= 300) {
      return {
        headline: "You're completely winning",
        detail: 'Big material or attacking edge — keep your king safe.',
        tone: 'good',
      };
    }
    if (perspectiveCp >= 130) {
      return {
        headline: 'You have a clear edge',
        detail: 'Your pieces are better placed or ahead in material.',
        tone: 'good',
      };
    }
    if (perspectiveCp >= 55) {
      return {
        headline: "You're slightly better",
        detail: 'A small advantage — stay solid.',
        tone: 'good',
      };
    }
    if (perspectiveCp <= -300) {
      return {
        headline: 'Opponent is winning',
        detail: 'Look for tricks or active counterplay.',
        tone: 'bad',
      };
    }
    if (perspectiveCp <= -130) {
      return {
        headline: 'Opponent is clearly better',
        detail: 'Defend carefully and guard weak squares.',
        tone: 'warn',
      };
    }
    return {
      headline: 'Opponent is slightly better',
      detail: 'Slightly worse, still very playable.',
      tone: 'warn',
    };
  }

  if (absCp >= 300) {
    return {
      headline: `${leaderLabel} is winning`,
      detail: `${leaderLabel} has a decisive advantage.`,
      tone: 'even',
    };
  }
  if (absCp >= 130) {
    return {
      headline: `${leaderLabel} is clearly better`,
      detail: `${leaderLabel} holds a clear edge.`,
      tone: 'even',
    };
  }
  return {
    headline: `${leaderLabel} is slightly better`,
    detail: `${leaderLabel} holds a small edge.`,
    tone: 'even',
  };
}

export interface BoardThreatAnalysis {
  undefendedSquares: string[];
  vulnerableSquares: string[];
  allThreatSquares: string[];
  summary: string | null;
}

/**
 * Inspects a board FEN for attacked pieces that have zero defenders or are
 * attacked by a strictly less valuable enemy piece.
 */
export function analyzeBoardThreats(fen: string): BoardThreatAnalysis {
  try {
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      return {
        undefendedSquares: [],
        vulnerableSquares: [],
        allThreatSquares: [],
        summary: null,
      };
    }

    const board = chess.board();
    const files = 'abcdefgh';
    const turn = chess.turn() as PieceColor;

    const undefendedSquares: string[] = [];
    const vulnerableSquares: string[] = [];

    let bestMoverWarning: { score: number; text: string } | null = null;
    let bestOppWarning: { score: number; text: string } | null = null;

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r]?.[f];
        if (!piece || piece.type === 'k') continue;

        const sq = `${files[f]}${8 - r}` as Square;
        const friendly = piece.color;
        const enemy: PieceColor = friendly === 'w' ? 'b' : 'w';

        const attackers = chess.attackers(sq, enemy);
        if (attackers.length === 0) continue;

        const defenders = chess.attackers(sq, friendly);
        const pieceVal = PIECE_VALUES[piece.type as PieceType] ?? 1;
        const pieceWord = PIECE_WORDS[piece.type as PieceType] ?? 'piece';

        let lowestAttackerVal = 99;
        for (const attSq of attackers) {
          const attPiece = chess.get(attSq);
          if (attPiece) {
            lowestAttackerVal = Math.min(
              lowestAttackerVal,
              PIECE_VALUES[attPiece.type as PieceType] ?? 99,
            );
          }
        }

        if (defenders.length === 0) {
          undefendedSquares.push(sq);
          const priority = pieceVal * 10;
          if (friendly === turn) {
            if (!bestMoverWarning || priority > bestMoverWarning.score) {
              bestMoverWarning = {
                score: priority,
                text: `Watch out: your ${pieceWord} on ${sq} is undefended.`,
              };
            }
          } else if (!bestOppWarning || priority > bestOppWarning.score) {
            const sideName = friendly === 'w' ? 'White' : 'Black';
            bestOppWarning = {
              score: priority,
              text: `Target: ${sideName}'s ${pieceWord} on ${sq} is undefended.`,
            };
          }
        } else if (lowestAttackerVal < pieceVal) {
          vulnerableSquares.push(sq);
          const priority = (pieceVal - lowestAttackerVal) * 8;
          if (friendly === turn) {
            if (!bestMoverWarning || priority > bestMoverWarning.score) {
              bestMoverWarning = {
                score: priority,
                text: `Watch out: your ${pieceWord} on ${sq} is attacked by a smaller piece.`,
              };
            }
          } else if (!bestOppWarning || priority > bestOppWarning.score) {
            const sideName = friendly === 'w' ? 'White' : 'Black';
            bestOppWarning = {
              score: priority,
              text: `Target: ${sideName}'s ${pieceWord} on ${sq} is attacked by a smaller piece.`,
            };
          }
        }
      }
    }

    const allThreatSquares = Array.from(
      new Set([...undefendedSquares, ...vulnerableSquares]),
    );
    const summary = bestMoverWarning?.text ?? bestOppWarning?.text ?? null;

    return {
      undefendedSquares,
      vulnerableSquares,
      allThreatSquares,
      summary,
    };
  } catch {
    return {
      undefendedSquares: [],
      vulnerableSquares: [],
      allThreatSquares: [],
      summary: null,
    };
  }
}

/**
 * Returns a natural chess principle explaining why a solid/best move makes sense
 * (e.g. castling, piece development, center control, free capture, or check).
 */
export function detectMovePrinciple(
  fenBefore: string,
  uci: string,
  fenAfter: string,
): string | null {
  if (!uci || uci.length < 4) return null;
  try {
    const before = new Chess(fenBefore);
    const after = new Chess(fenAfter);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? (uci[4] as PieceType) : undefined;
    const m = before.move({ from, to, promotion });
    if (!m) return null;

    if (m.flags.includes('k') || m.flags.includes('q')) {
      return 'Castles to tuck the king away safely and connect the rooks.';
    }

    if (m.promotion) {
      return 'Promotes the pawn into a powerful new piece!';
    }

    if (after.inCheck() && m.captured) {
      return 'Wins material while putting the enemy king in check.';
    }

    if (m.captured && (m.captured === 'q' || m.captured === 'r' || m.captured === 'b' || m.captured === 'n')) {
      const capWord = PIECE_WORDS[m.captured as PieceType];
      return `Captures material cleanly (winning a ${capWord}).`;
    }

    const fromRank = m.color === 'w' ? '1' : '8';
    if ((m.piece === 'n' || m.piece === 'b') && from[1] === fromRank) {
      return `Develops the ${PIECE_WORDS[m.piece as PieceType].toLowerCase()} into an active square toward the center.`;
    }

    if (CENTER_SQUARES.has(to)) {
      return `Controls the important center square ${to}.`;
    }

    if (after.inCheck()) {
      return 'Delivers check, forcing the opponent to respond immediately.';
    }

    return null;
  } catch {
    return null;
  }
}
