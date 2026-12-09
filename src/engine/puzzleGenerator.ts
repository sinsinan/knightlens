import { Chess, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  ChessPuzzle,
  EngineLine,
  EvalScore,
  GameMeta,
  ParsedPly,
  PieceColor,
  PieceType,
  PuzzleDifficulty,
  PuzzleTheme,
} from '../types/chess';
import { evalToMoverWinProb } from './classifier';
import { parseGamePgn } from './pgnUtils';
import type { StockfishEngine } from './uciWorker';

export type EvaluatorLike = Pick<StockfishEngine, 'evaluatePosition'>;

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const THEME_LABELS: Record<PuzzleTheme, string> = {
  mate_in_1: 'Mate in 1',
  mate_in_2: 'Mate in 2',
  mate_in_3: 'Mate in 3',
  fork: 'Fork',
  hanging_piece: 'Winning Capture',
  sacrifice: 'Sacrifice',
  check_and_win: 'Forcing Check',
  promotion: 'Promotion',
  defensive_only_move: 'Only Defense',
  tactic: 'Tactical Shot',
};

export function getPuzzleThemeLabel(theme: PuzzleTheme): string {
  return THEME_LABELS[theme] ?? 'Tactic';
}

function getPiecesAttackedBy(chess: Chess, square: Square, mover: PieceColor): number {
  const victim = mover === 'w' ? 'b' : 'w';
  const board = chess.board();
  let highValueTargets = 0;
  let kingAttacked = false;

  const files = 'abcdefgh';
  const sqFile = files.indexOf(square[0]);
  const sqRank = parseInt(square[1], 10);
  const knightDeltas = [
    [1, 2],
    [2, 1],
    [-1, 2],
    [-2, 1],
    [1, -2],
    [2, -1],
    [-1, -2],
    [-2, -1],
  ];

  const piece = chess.get(square);
  if (!piece) return 0;

  if (piece.type === 'n') {
    for (const [df, dr] of knightDeltas) {
      const f = sqFile + df;
      const r = sqRank + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const targetSq = `${files[f]}${r}` as Square;
      const target = chess.get(targetSq);
      if (!target || target.color !== victim) continue;
      if (target.type === 'k') kingAttacked = true;
      else if (PIECE_VALUES[target.type] >= 3) highValueTargets++;
    }
    return (kingAttacked ? 1 : 0) + highValueTargets;
  }

  for (let rIdx = 0; rIdx < 8; rIdx++) {
    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const sqObj = board[rIdx]?.[fIdx];
      if (!sqObj || sqObj.color !== victim) continue;
      const sqName = `${files[fIdx]}${8 - rIdx}` as Square;
      const attackers = chess.attackers(sqName, mover);
      if (attackers.length > 0 && PIECE_VALUES[sqObj.type] >= 3) {
        if (sqObj.type === 'k') kingAttacked = true;
        else highValueTargets++;
      }
    }
  }
  return kingAttacked && highValueTargets >= 1 ? 2 : highValueTargets;
}

export function classifyPuzzleThemes(
  fen: string,
  solutionUci: string[],
  evalBefore: EvalScore,
): {
  themes: PuzzleTheme[];
  difficulty: PuzzleDifficulty;
  rating: number;
  hintText: string;
} {
  const chess = new Chess(fen);
  const solverColor = chess.turn() as PieceColor;
  const themes: PuzzleTheme[] = [];
  let isCheckmateLine = false;
  let hasSacrifice = false;
  let hasPromotion = false;
  let hasFork = false;
  let hasFreeCapture = false;
  let firstIsCheck = false;
  let firstSan = '';
  let firstPieceName = 'piece';

  const PIECE_NAMES: Record<PieceType, string> = {
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king',
  };

  for (let i = 0; i < solutionUci.length; i++) {
    const uci = solutionUci[i];
    if (!uci || uci.length < 4) break;
    const isSolverStep = i % 2 === 0;
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!m) break;

    if (i === 0) {
      firstSan = m.san;
      firstIsCheck = chess.inCheck();
      firstPieceName = PIECE_NAMES[m.piece as PieceType] ?? 'piece';
    }

    if (isSolverStep) {
      if (m.promotion) hasPromotion = true;
      if (i === 0 && m.captured && !chess.isAttacked(m.to, solverColor === 'w' ? 'b' : 'w')) {
        hasFreeCapture = true;
      }
      if (
        m.piece !== 'p' &&
        m.piece !== 'k' &&
        chess.isAttacked(m.to, solverColor === 'w' ? 'b' : 'w')
      ) {
        const capVal = m.captured ? PIECE_VALUES[m.captured as PieceType] : 0;
        if (PIECE_VALUES[m.piece as PieceType] > capVal + 1) {
          hasSacrifice = true;
        }
      }
      if (
        m.piece === 'n' &&
        getPiecesAttackedBy(chess, m.to, solverColor) >= 2
      ) {
        hasFork = true;
      }
    }

    if (chess.isCheckmate()) {
      isCheckmateLine = true;
      break;
    }
  }

  const solverSteps = Math.ceil(solutionUci.length / 2);

  if (isCheckmateLine) {
    if (solverSteps <= 1) themes.push('mate_in_1');
    else if (solverSteps === 2) themes.push('mate_in_2');
    else themes.push('mate_in_3');
  }
  if (hasSacrifice) themes.push('sacrifice');
  if (hasPromotion) themes.push('promotion');
  if (hasFork) themes.push('fork');
  if (hasFreeCapture) themes.push('hanging_piece');
  if (firstIsCheck && !isCheckmateLine) themes.push('check_and_win');

  const moverBefore = evalBefore;
  const winBefore = evalToMoverWinProb(moverBefore, solverColor);
  if (themes.length === 0 && winBefore < 65) {
    themes.push('defensive_only_move');
  }
  if (themes.length === 0) {
    themes.push('tactic');
  }

  let difficulty: PuzzleDifficulty = 'medium';
  let rating = 1150;
  if (isCheckmateLine && solverSteps === 1) {
    difficulty = 'easy';
    rating = 750;
  } else if (solverSteps >= 3 || (hasSacrifice && solverSteps >= 2)) {
    difficulty = 'hard';
    rating = 1550;
  } else if (hasSacrifice || solverSteps === 2) {
    difficulty = 'medium';
    rating = 1200;
  } else {
    difficulty = 'easy';
    rating = 900;
  }

  let hintText = `Look closely at forcing checks and captures using your ${firstPieceName}.`;
  if (themes.includes('mate_in_1')) {
    hintText = `There is an immediate checkmate on this turn — check how your ${firstPieceName} can trap the king.`;
  } else if (themes.includes('fork')) {
    hintText = `Look for a ${firstPieceName} move that attacks two valuable targets at the same time.`;
  } else if (themes.includes('sacrifice')) {
    hintText = `Consider a bold forcing sacrifice with your ${firstPieceName} to break the defender.`;
  } else if (themes.includes('promotion')) {
    hintText = 'Calculate pushing your advanced pawn and what happens upon promotion.';
  } else if (firstSan.includes('+') || themes.includes('check_and_win')) {
    hintText = `Start with a forcing check using your ${firstPieceName} to seize the initiative.`;
  }

  return { themes, difficulty, rating, hintText };
}

function isForcedMateForMover(score: EvalScore, turn: PieceColor): boolean {
  if (score.mate === null) return false;
  return turn === 'w' ? score.mate > 0 : score.mate < 0;
}

function isMoveUniquelyWinning(
  lines: EngineLine[],
  turn: PieceColor,
  minWinGap: number,
  isContinuation = false,
): boolean {
  if (lines.length === 0 || !lines[0]?.pvUci[0]) return false;
  const top = lines[0];
  const bestWin = evalToMoverWinProb(top.score, turn);

  if (!isContinuation && bestWin < 58 && !isForcedMateForMover(top.score, turn)) {
    return false;
  }
  if (isContinuation && bestWin < 55 && !isForcedMateForMover(top.score, turn)) {
    return false;
  }

  // Only 1 legal move in position
  if (lines.length === 1) {
    return true;
  }

  const second = lines[1];
  const secondWin = evalToMoverWinProb(second.score, turn);

  // Forced mate vs non-mate is always uniquely winning
  if (isForcedMateForMover(top.score, turn) && !isForcedMateForMover(second.score, turn)) {
    return true;
  }

  return bestWin - secondWin >= minWinGap;
}

export interface VerifyPuzzleOptions {
  fen: string;
  setupFen?: string;
  setupMoveUci?: string;
  sourceGameId?: string;
  sourceMovePly?: number;
  opponentName?: string;
  depth?: number;
  minWinGap?: number;
  signal?: AbortSignal;
}

export async function verifyAndBuildPuzzleFromPosition(
  engine: EvaluatorLike,
  opts: VerifyPuzzleOptions,
): Promise<ChessPuzzle | null> {
  const chess = new Chess(opts.fen);
  if (chess.isGameOver()) return null;

  const solverColor = chess.turn() as PieceColor;
  const depth = opts.depth ?? 12;
  const minWinGap = opts.minWinGap ?? 14;

  const initialLines = await engine.evaluatePosition(opts.fen, {
    depth,
    multiPv: 2,
    signal: opts.signal,
  });

  if (
    !isMoveUniquelyWinning(initialLines, solverColor, minWinGap, false)
  ) {
    return null;
  }

  const firstUci = initialLines[0].pvUci[0];
  const evalBefore = initialLines[0].score;
  const solutionUci: string[] = [];
  const solutionSan: string[] = [];

  const applyUci = (uci: string) => {
    if (!uci || uci.length < 4) return null;
    try {
      return chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
    } catch {
      return null;
    }
  };

  const firstMove = applyUci(firstUci);
  if (!firstMove) return null;
  solutionUci.push(firstUci);
  solutionSan.push(firstMove.san);

  // Follow up to 2 more player moves (total max 5 plies), always ending on player move
  for (let round = 0; round < 2; round++) {
    if (chess.isGameOver() || opts.signal?.aborted) break;

    const oppLines = await engine.evaluatePosition(chess.fen(), {
      depth: Math.max(10, depth - 1),
      multiPv: 1,
      signal: opts.signal,
    });
    const oppUci = oppLines[0]?.pvUci[0];
    if (!oppUci) break;

    const snapBeforeOpp = chess.fen();
    const oppMove = applyUci(oppUci);
    if (!oppMove || chess.isGameOver()) {
      // Restore back to ending on player's last move
      chess.load(snapBeforeOpp);
      break;
    }

    const nextSolverLines = await engine.evaluatePosition(chess.fen(), {
      depth: Math.max(10, depth - 1),
      multiPv: 2,
      signal: opts.signal,
    });

    if (
      !isMoveUniquelyWinning(
        nextSolverLines,
        solverColor,
        Math.max(10, minWinGap - 2),
        true,
      )
    ) {
      // Stop cleanly on the previous player move
      chess.load(snapBeforeOpp);
      break;
    }

    const followUci = nextSolverLines[0].pvUci[0];
    const followMove = applyUci(followUci);
    if (!followMove) {
      chess.load(snapBeforeOpp);
      break;
    }

    solutionUci.push(oppUci, followUci);
    solutionSan.push(oppMove.san, followMove.san);
  }

  const classified = classifyPuzzleThemes(opts.fen, solutionUci, evalBefore);
  const titleLabel = getPuzzleThemeLabel(classified.themes[0]);
  const oppSuffix = opts.opponentName ? ` vs ${opts.opponentName}` : '';

  const stableKey = `${opts.sourceGameId ?? 'custom'}-${opts.sourceMovePly ?? Date.now()}-${firstUci}`;
  const cleanId = `puzzle-${stableKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;

  return {
    id: cleanId,
    createdAt: new Date().toISOString(),
    sourceGameId: opts.sourceGameId,
    sourceMovePly: opts.sourceMovePly,
    opponentName: opts.opponentName,
    fen: opts.fen,
    setupFen: opts.setupFen,
    setupMoveUci: opts.setupMoveUci,
    solverColor,
    solutionUci,
    solutionSan,
    themes: classified.themes,
    difficulty: classified.difficulty,
    rating: classified.rating,
    title: `${titleLabel}${oppSuffix}`,
    hintText: classified.hintText,
    explanation: `Winning continuation: ${solutionSan.join(' ')}`,
    status: 'unsolved',
    attempts: 0,
  };
}

export interface MineGamePuzzlesOptions {
  gameId: string;
  userColor?: PieceColor | null;
  maxPuzzles?: number;
  priorityPlies?: number[];
  depth?: number;
  signal?: AbortSignal;
  onScanStep?: (scanned: number, total: number) => void;
}

export async function minePuzzlesFromGame(
  engine: EvaluatorLike,
  rawPgn: string,
  opts: MineGamePuzzlesOptions,
): Promise<ChessPuzzle[]> {
  const parsed = parseGamePgn(rawPgn);
  const maxPuzzles = opts.maxPuzzles ?? 3;
  const depth = opts.depth ?? 10;

  const opponentName =
    opts.userColor === 'w'
      ? parsed.meta.black
      : opts.userColor === 'b'
        ? parsed.meta.white
        : parsed.meta.black;

  const candidatePlies: number[] = [];
  const seenPlies = new Set<number>();

  if (opts.priorityPlies) {
    for (const p of opts.priorityPlies) {
      if (p >= 6 && p <= parsed.plies.length && !seenPlies.has(p)) {
        seenPlies.add(p);
        candidatePlies.push(p);
      }
    }
  }

  for (const plyObj of parsed.plies) {
    if (plyObj.ply < 7 || plyObj.isCheckmate) continue;
    if (opts.userColor && plyObj.color !== opts.userColor) continue;
    if (!seenPlies.has(plyObj.ply)) {
      seenPlies.add(plyObj.ply);
      candidatePlies.push(plyObj.ply);
    }
  }

  // Spread sampling if there are many plies so mining stays brisk
  const sampled =
    candidatePlies.length <= 16
      ? candidatePlies
      : candidatePlies.filter((_, idx) => idx < 6 || idx % 2 === 0).slice(0, 18);

  const found: ChessPuzzle[] = [];
  const usedFens = new Set<string>();

  for (let i = 0; i < sampled.length; i++) {
    if (opts.signal?.aborted || found.length >= maxPuzzles) break;
    opts.onScanStep?.(i + 1, sampled.length);

    const plyNum = sampled[i];
    const targetPly = parsed.plies[plyNum - 1];
    if (!targetPly) continue;
    if (usedFens.has(targetPly.fenBefore)) continue;

    const prevPly = plyNum >= 2 ? parsed.plies[plyNum - 2] : undefined;
    const puzzle = await verifyAndBuildPuzzleFromPosition(engine, {
      fen: targetPly.fenBefore,
      setupFen: prevPly?.fenBefore,
      setupMoveUci: prevPly?.uci,
      sourceGameId: opts.gameId,
      sourceMovePly: plyNum,
      opponentName,
      depth,
      minWinGap: 15,
      signal: opts.signal,
    });

    if (puzzle) {
      usedFens.add(targetPly.fenBefore);
      found.push(puzzle);
    }
  }

  return found;
}

export async function createPuzzleFromAnalyzedMove(
  engine: EvaluatorLike,
  move: AnalyzedMove,
  prevPly: ParsedPly | null,
  meta: GameMeta,
  gameId: string,
  signal?: AbortSignal,
  userColor?: PieceColor | null,
): Promise<ChessPuzzle | null> {
  const beforeCandidate = {
    fen: move.fenBefore,
    setupFen: prevPly?.fenBefore,
    setupMoveUci: prevPly?.uci,
    sourceMovePly: move.ply,
    opponentName: move.color === 'w' ? meta.black : meta.white,
  };

  const afterCandidate = {
    fen: move.fenAfter,
    setupFen: move.fenBefore,
    setupMoveUci: move.uci,
    sourceMovePly: move.ply + 1,
    opponentName: move.color === 'w' ? meta.white : meta.black,
  };

  const preferAfter =
    (userColor != null && move.color !== userColor) ||
    (userColor == null && move.winProbBefore < 45 && !move.isCheckmate);

  const candidates = preferAfter
    ? [afterCandidate, beforeCandidate]
    : [beforeCandidate, afterCandidate];

  for (const cand of candidates) {
    const verified = await verifyAndBuildPuzzleFromPosition(engine, {
      fen: cand.fen,
      setupFen: cand.setupFen,
      setupMoveUci: cand.setupMoveUci,
      sourceGameId: gameId,
      sourceMovePly: cand.sourceMovePly,
      opponentName: cand.opponentName,
      depth: 12,
      minWinGap: 10,
      signal,
    });
    if (verified) return verified;
  }

  const opponentName = beforeCandidate.opponentName;

  // If bestLineUci exists from full-game review, build a direct drill puzzle from that move
  if (!move.bestLineUci[0]) return null;
  const chess = new Chess(move.fenBefore);
  const solutionUci: string[] = [];
  const solutionSan: string[] = [];
  for (let i = 0; i < Math.min(3, move.bestLineUci.length); i++) {
    const uci = move.bestLineUci[i];
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!m) break;
      solutionUci.push(uci);
      solutionSan.push(m.san);
      if (chess.isCheckmate()) break;
    } catch {
      break;
    }
  }

  // Ensure line ends on solver's move
  if (solutionUci.length % 2 === 0 && solutionUci.length > 1) {
    solutionUci.pop();
    solutionSan.pop();
  }
  if (solutionUci.length === 0) return null;

  const classified = classifyPuzzleThemes(
    move.fenBefore,
    solutionUci,
    move.evalBefore,
  );
  const titleLabel = getPuzzleThemeLabel(classified.themes[0]);
  const cleanId = `puzzle-${`${gameId}-${move.ply}-${solutionUci[0]}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;

  return {
    id: cleanId,
    createdAt: new Date().toISOString(),
    sourceGameId: gameId,
    sourceMovePly: move.ply,
    opponentName,
    fen: move.fenBefore,
    setupFen: prevPly?.fenBefore,
    setupMoveUci: prevPly?.uci,
    solverColor: move.color,
    solutionUci,
    solutionSan,
    themes: classified.themes,
    difficulty: classified.difficulty,
    rating: classified.rating,
    title: `${titleLabel} vs ${opponentName}`,
    hintText: classified.hintText,
    explanation: `Best continuation instead of ${move.san}: ${solutionSan.join(' ')}`,
    status: 'unsolved',
    attempts: 0,
  };
}
