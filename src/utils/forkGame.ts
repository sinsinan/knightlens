import { Chess } from 'chess.js';
import type { ParsedPly, PieceColor, PieceType } from '../types/chess';

export interface ForkMove {
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PieceType;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  flags: string;
  captured?: PieceType;
}

export function getFenTurn(fen: string): PieceColor {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

export function getFenMoveNumber(fen: string): number {
  const num = parseInt(fen.split(' ')[5] ?? '1', 10);
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

export function isFenGameOver(fen: string): boolean {
  try {
    return new Chess(fen).isGameOver();
  } catch {
    return true;
  }
}

export function replayUciLine(
  startFen: string,
  uciMoves: string[],
): { moves: ForkMove[]; finalFen: string } {
  const chess = new Chess(startFen);
  const moves: ForkMove[] = [];

  for (const rawUci of uciMoves) {
    const uci = rawUci.trim();
    if (uci.length < 4) break;
    const moveNumber = getFenMoveNumber(chess.fen());
    try {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? (uci[4] as PieceType) : undefined,
      });
      if (!m) break;

      moves.push({
        moveNumber,
        color: m.color,
        san: m.san,
        uci: `${m.from}${m.to}${m.promotion ?? ''}`,
        from: m.from,
        to: m.to,
        promotion: m.promotion as PieceType | undefined,
        fenAfter: chess.fen(),
        isCheck: chess.inCheck(),
        isCheckmate: chess.isCheckmate(),
        isDraw: chess.isDraw(),
        flags: m.flags,
        captured: m.captured as PieceType | undefined,
      });
    } catch {
      break;
    }
  }

  return { moves, finalFen: chess.fen() };
}

export interface BuildForkPgnOptions {
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  initialFen: string;
  isStandardStart: boolean;
  prefixPlies: Pick<ParsedPly, 'moveNumber' | 'color' | 'san'>[];
  forkMoves: Pick<ForkMove, 'moveNumber' | 'color' | 'san'>[];
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination?: string;
  eco?: string;
  opening?: string;
  date?: string;
}

function escapeHeaderValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildForkPgn(opts: BuildForkPgnOptions): string {
  const today = new Date();
  const defaultDate = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;

  const headerLines = [
    `[Event "KnightLens Fork Study"]`,
    `[Site "KnightLens"]`,
    `[Date "${escapeHeaderValue(opts.date || defaultDate)}"]`,
    `[White "${escapeHeaderValue(opts.white || 'White')}"]`,
    `[Black "${escapeHeaderValue(opts.black || 'Black')}"]`,
    `[Result "${opts.result}"]`,
  ];

  if (opts.whiteElo) {
    headerLines.push(`[WhiteElo "${escapeHeaderValue(opts.whiteElo)}"]`);
  }
  if (opts.blackElo) {
    headerLines.push(`[BlackElo "${escapeHeaderValue(opts.blackElo)}"]`);
  }
  if (opts.eco) {
    headerLines.push(`[ECO "${escapeHeaderValue(opts.eco)}"]`);
  }
  if (opts.opening) {
    headerLines.push(`[Opening "${escapeHeaderValue(opts.opening)}"]`);
  }
  if (opts.termination) {
    headerLines.push(`[Termination "${escapeHeaderValue(opts.termination)}"]`);
  }
  if (!opts.isStandardStart) {
    headerLines.push('[SetUp "1"]');
    headerLines.push(`[FEN "${escapeHeaderValue(opts.initialFen)}"]`);
  }

  const allMoves = [...opts.prefixPlies, ...opts.forkMoves];
  const tokens: string[] = [];

  for (let i = 0; i < allMoves.length; i++) {
    const m = allMoves[i];
    if (m.color === 'w') {
      tokens.push(`${m.moveNumber}.`);
    } else if (i === 0) {
      tokens.push(`${m.moveNumber}...`);
    }
    tokens.push(m.san);
  }
  tokens.push(opts.result || '*');

  return `${headerLines.join('\n')}\n\n${tokens.join(' ')}\n`;
}
