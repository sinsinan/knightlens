import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  GameMeta,
  MaterialState,
  MoveClassification,
  ParsedPly,
  PieceType,
} from '../types/chess';
import { formatOpeningFromUrl } from '../data/openings';

export interface ParsedGame {
  meta: GameMeta;
  initialFen: string;
  plies: ParsedPly[];
}

export function parseGamePgn(rawPgn: string): ParsedGame {
  const chess = new Chess();
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    throw new Error('PGN is empty. Please paste a valid chess PGN.');
  }

  chess.loadPgn(trimmed, { strict: false });

  const headers = chess.getHeaders();
  const history = chess.history({ verbose: true });

  if (history.length === 0) {
    throw new Error('No moves found in PGN.');
  }

  const initialFen = headers['FEN'] || new Chess().fen();
  const fenParts = initialFen.split(' ');
  const startTurn = fenParts[1] === 'b' ? 1 : 0;
  const startFullMove = Math.max(1, parseInt(fenParts[5] ?? '1', 10) || 1);
  const startHalfMoves = (startFullMove - 1) * 2 + startTurn;

  const replay = new Chess(initialFen);
  const plies: ParsedPly[] = [];

  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const fenBefore = replay.fen();
    const moveObj = replay.move({
      from: h.from,
      to: h.to,
      promotion: h.promotion,
    });
    if (!moveObj) {
      throw new Error(`Failed to replay move ${i + 1}: ${h.san}`);
    }
    const fenAfter = replay.fen();
    const uci = `${moveObj.from}${moveObj.to}${moveObj.promotion ?? ''}`;

    plies.push({
      ply: i + 1,
      moveNumber: Math.floor((startHalfMoves + i) / 2) + 1,
      color: moveObj.color,
      san: moveObj.san,
      uci,
      from: moveObj.from,
      to: moveObj.to,
      piece: moveObj.piece as PieceType,
      captured: moveObj.captured as PieceType | undefined,
      promotion: moveObj.promotion as PieceType | undefined,
      flags: moveObj.flags,
      fenBefore,
      fenAfter,
      isCheck: replay.inCheck(),
      isCheckmate: replay.isCheckmate(),
      isDraw: replay.isDraw(),
    });
  }

  const ecoUrl = headers['ECOUrl'] ?? '';
  const opening =
    headers['Opening'] || formatOpeningFromUrl(ecoUrl) || 'Chess Opening';

  const meta: GameMeta = {
    event: headers['Event'] ?? 'Chess Game',
    site: headers['Site'] ?? 'Local',
    date: headers['Date'] ?? '',
    white: headers['White'] ?? 'White',
    black: headers['Black'] ?? 'Black',
    whiteElo: headers['WhiteElo'] ?? '',
    blackElo: headers['BlackElo'] ?? '',
    result: headers['Result'] ?? '*',
    eco: headers['ECO'] ?? '',
    ecoUrl,
    opening,
    timeControl: headers['TimeControl'] ?? '',
    termination: headers['Termination'] ?? '',
    link: headers['Link'] ?? '',
    whiteUrl: headers['WhiteUrl'] ?? '',
    blackUrl: headers['BlackUrl'] ?? '',
  };

  return { meta, initialFen, plies };
}

export function uciLineToSan(
  fen: string,
  pvUci: string[],
  maxMoves = 8,
): string[] {
  const chess = new Chess(fen);
  const result: string[] = [];

  for (let i = 0; i < Math.min(pvUci.length, maxMoves); i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      if (!m) break;
      result.push(m.san);
    } catch {
      break;
    }
  }

  return result;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<PieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
  k: 1,
};

const CAPTURE_ORDER: PieceType[] = ['q', 'r', 'b', 'n', 'p'];

export function getMaterialState(fen: string): MaterialState {
  const chess = new Chess(fen);
  const board = chess.board();
  const whiteCounts: Record<PieceType, number> = {
    p: 0,
    n: 0,
    b: 0,
    r: 0,
    q: 0,
    k: 0,
  };
  const blackCounts: Record<PieceType, number> = {
    p: 0,
    n: 0,
    b: 0,
    r: 0,
    q: 0,
    k: 0,
  };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue;
      if (sq.color === 'w') {
        whiteCounts[sq.type]++;
        whiteMaterial += PIECE_VALUES[sq.type];
      } else {
        blackCounts[sq.type]++;
        blackMaterial += PIECE_VALUES[sq.type];
      }
    }
  }

  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const p of CAPTURE_ORDER) {
    const blackMissing = Math.max(0, START_COUNTS[p] - blackCounts[p]);
    for (let i = 0; i < blackMissing; i++) capturedByWhite.push(p);
    const whiteMissing = Math.max(0, START_COUNTS[p] - whiteCounts[p]);
    for (let i = 0; i < whiteMissing; i++) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMaterial - blackMaterial,
  };
}

export function countBoardPieces(fen: string): number {
  const placement = fen.split(' ')[0] ?? '';
  let count = 0;
  for (const ch of placement) {
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      count++;
    }
  }
  return count;
}

const NAG_MAP: Partial<Record<MoveClassification, string>> = {
  brilliant: '$3',
  great: '$1',
  inaccuracy: '$6',
  mistake: '$2',
  miss: '$4',
  blunder: '$4',
};

export function exportAnnotatedPgn(
  meta: GameMeta,
  moves: AnalyzedMove[],
): string {
  const headerLines = [
    `[Event "${meta.event}"]`,
    `[Site "${meta.site}"]`,
    `[Date "${meta.date || '????.??.??'}"]`,
    `[White "${meta.white}"]`,
    `[Black "${meta.black}"]`,
    `[Result "${meta.result}"]`,
  ];
  if (meta.whiteElo) headerLines.push(`[WhiteElo "${meta.whiteElo}"]`);
  if (meta.blackElo) headerLines.push(`[BlackElo "${meta.blackElo}"]`);
  if (meta.eco) headerLines.push(`[ECO "${meta.eco}"]`);

  const tokens: string[] = [];
  for (const m of moves) {
    if (m.color === 'w') {
      tokens.push(`${m.moveNumber}.`);
    } else if (m.ply === 1) {
      tokens.push(`${m.moveNumber}...`);
    }
    tokens.push(m.san);
    const nag = NAG_MAP[m.classification];
    if (nag) tokens.push(nag);

    const evalComment =
      m.evalAfter.terminalWinner != null
        ? `#`
        : m.evalAfter.mate != null
          ? `#${m.evalAfter.mate}`
          : ((m.evalAfter.cp ?? 0) / 100).toFixed(2);
    const note = m.coachTitle.replace(/[{}]/g, '');
    tokens.push(`{[%eval ${evalComment}] ${note}}`);
  }
  tokens.push(meta.result || '*');

  return `${headerLines.join('\n')}\n\n${tokens.join(' ')}\n`;
}

export function splitMultiGamePgn(rawText: string): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const chunks = trimmed
    .split(/\r?\n\s*\r?\n(?=\[Event\s+")/g)
    .map((c) => c.trim())
    .filter(Boolean);

  if (chunks.length > 1) return chunks;

  // Also support back-to-back games separated by blank lines with another header block
  const headerSplit = trimmed
    .split(/\r?\n\s*\r?\n(?=\[[A-Za-z]+\s+"[^"]*"\])/g)
    .map((c) => c.trim())
    .filter(Boolean);

  const validGames: string[] = [];
  let pendingHeaders = '';
  for (const part of headerSplit) {
    const lines = part.split(/\r?\n/);
    const allHeaderLines = lines.every((l) => !l.trim() || l.trim().startsWith('['));
    if (allHeaderLines) {
      pendingHeaders = pendingHeaders ? `${pendingHeaders}\n${part}` : part;
    } else {
      validGames.push(pendingHeaders ? `${pendingHeaders}\n\n${part}` : part);
      pendingHeaders = '';
    }
  }
  if (pendingHeaders && validGames.length > 0) {
    // stray trailing comments/headers ignored
  }

  return validGames.length > 0 ? validGames : [trimmed];
}

export function formatTimeControl(tc: string): string {
  if (!tc) return '';
  const parts = tc.split('+');
  const baseSec = parseInt(parts[0], 10);
  if (Number.isNaN(baseSec)) return tc;
  const mins = Math.round(baseSec / 60);
  const inc = parts[1] ? `+${parts[1]}` : '';
  return `${mins} min${inc}`;
}
