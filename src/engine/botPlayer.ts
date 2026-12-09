import { Chess } from 'chess.js';
import type { EngineLine, GameMeta, PieceColor, PieceType } from '../types/chess';
import { evalToMoverWinProb } from './classifier';
import type { StockfishEngine } from './uciWorker';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export interface TargetEloInfo {
  targetElo: number;
  opponentName: string;
  opponentElo: number | null;
}

export function computeMachineTargetElo(
  meta: GameMeta,
  userColor: PieceColor | null,
  botColor: PieceColor,
): TargetEloInfo {
  const oppSide: PieceColor =
    userColor !== null ? (userColor === 'w' ? 'b' : 'w') : botColor;
  const opponentName =
    (oppSide === 'w' ? meta.white : meta.black) || 'Opponent';
  const rawEloStr = oppSide === 'w' ? meta.whiteElo : meta.blackElo;
  const parsedElo = parseInt(rawEloStr, 10);
  const opponentElo =
    Number.isFinite(parsedElo) && parsedElo > 0 ? parsedElo : null;

  const targetElo = clamp((opponentElo ?? 600) + 50, 250, 2800);
  return {
    targetElo,
    opponentName,
    opponentElo,
  };
}

export interface BotSearchConfig {
  depth: number;
  multiPv: number;
  skillLevel: number;
}

export function getBotSearchConfig(targetElo: number): BotSearchConfig {
  if (targetElo < 700) {
    return { depth: 2, multiPv: 8, skillLevel: 0 };
  }
  if (targetElo < 1000) {
    return { depth: 3, multiPv: 6, skillLevel: 0 };
  }
  if (targetElo < 1350) {
    return { depth: 5, multiPv: 5, skillLevel: 2 };
  }
  if (targetElo <= 1800) {
    return {
      depth: 8,
      multiPv: 3,
      skillLevel: Math.round(((targetElo - 1350) / 450) * 10),
    };
  }
  return {
    depth: 12,
    multiPv: 2,
    skillLevel: Math.min(
      20,
      Math.round(10 + ((targetElo - 1800) / 1000) * 10),
    ),
  };
}

export function selectMoveForTargetElo(
  lines: EngineLine[],
  fen: string,
  targetElo: number,
  rng: () => number = Math.random,
): string | null {
  const validLines = lines.filter((l) => Boolean(l.pvUci[0]));
  if (validLines.length === 0) {
    const chess = new Chess(fen);
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return null;
    const pick = legal[Math.floor(rng() * legal.length)] ?? legal[0];
    return `${pick.from}${pick.to}${pick.promotion ?? ''}`;
  }

  if (targetElo >= 2200 || validLines.length === 1) {
    return validLines[0].pvUci[0];
  }

  const turn = (fen.split(' ')[1] as PieceColor) || 'w';
  const top = validLines[0];

  // Even 500-650 Elo bots usually spot Mate-in-1
  const isMateIn1ForMover =
    top.score.mate !== null &&
    ((turn === 'w' && top.score.mate === 1) ||
      (turn === 'b' && top.score.mate === -1));

  if (isMateIn1ForMover) {
    const spotProb = clamp(0.75 + (targetElo - 400) / 2500, 0.72, 0.99);
    if (rng() < spotProb) {
      return top.pvUci[0];
    }
  }

  const winProbs = validLines.map((l) => evalToMoverWinProb(l.score, turn));
  const bestWin = winProbs[0];

  // Temperature shrinks from ~18 at 300 Elo down to ~2.2 at 1400 Elo and ~0.5 at 2100 Elo
  const norm = clamp((targetElo - 300) / 1800, 0, 1);
  const temperature = Math.max(0.5, 18 * Math.pow(1 - norm, 2.1) + 0.5);

  // Cap extreme self-destruct drops unless all candidates drop further
  const maxDrop = clamp(54 - (targetElo - 300) * 0.03, 8, 52);

  const filteredIndices: number[] = [];
  for (let i = 0; i < validLines.length; i++) {
    if (bestWin - winProbs[i] <= maxDrop) {
      filteredIndices.push(i);
    }
  }
  const candidateIndices =
    filteredIndices.length > 0 ? filteredIndices : [0];

  const weights = candidateIndices.map((idx) => {
    const loss = Math.max(0, bestWin - winProbs[idx]);
    return Math.exp(-loss / temperature);
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight <= 0) {
    return validLines[candidateIndices[0]].pvUci[0];
  }

  let threshold = rng() * totalWeight;
  for (let j = 0; j < candidateIndices.length; j++) {
    threshold -= weights[j];
    if (threshold <= 0) {
      return validLines[candidateIndices[j]].pvUci[0];
    }
  }
  return validLines[candidateIndices[candidateIndices.length - 1]].pvUci[0];
}

export interface PickedMachineMove {
  from: string;
  to: string;
  promotion?: PieceType;
  san: string;
  uci: string;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  flags: string;
  captured?: PieceType;
}

export async function pickMachineMove(
  engine: StockfishEngine,
  fen: string,
  targetElo: number,
  signal?: AbortSignal,
): Promise<PickedMachineMove | null> {
  const preCheck = new Chess(fen);
  if (preCheck.isGameOver()) return null;

  const config = getBotSearchConfig(targetElo);
  const lines = await engine.evaluatePosition(fen, {
    depth: config.depth,
    multiPv: config.multiPv,
    skillLevel: config.skillLevel,
    signal,
  });

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const chosenUci = selectMoveForTargetElo(lines, fen, targetElo);
  const chess = new Chess(fen);

  let moved: ReturnType<Chess['move']> | null = null;
  if (chosenUci && chosenUci.length >= 4) {
    try {
      moved = chess.move({
        from: chosenUci.slice(0, 2),
        to: chosenUci.slice(2, 4),
        promotion: chosenUci.length > 4 ? chosenUci[4] : undefined,
      });
    } catch {
      moved = null;
    }
  }

  if (!moved) {
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return null;
    moved = chess.move(legal[0]);
  }

  if (!moved) return null;

  return {
    from: moved.from,
    to: moved.to,
    promotion: moved.promotion as PieceType | undefined,
    san: moved.san,
    uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
    fenAfter: chess.fen(),
    isCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
    isDraw: chess.isDraw(),
    flags: moved.flags,
    captured: moved.captured as PieceType | undefined,
  };
}
