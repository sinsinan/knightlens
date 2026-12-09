import { Chess } from 'chess.js';
import type { GameMeta, PieceColor, StoredGameRecord } from '../types/chess';

export function normalizeChessComGameId(urlOrLink: string): string {
  const trimmed = urlOrLink.trim();
  const m = /chess\.com\/(?:analysis\/)?game\/(?:(live|daily)\/)?(\d+)/i.exec(
    trimmed,
  );
  if (m) {
    const kind = (m[1] || 'live').toLowerCase();
    return `chesscom:${kind}:${m[2]}`;
  }
  const li = /lichess\.org\/([a-zA-Z0-9]{6,16})/i.exec(trimmed);
  if (li) {
    return `lichess:${li[1]}`;
  }
  const cleaned = trimmed.split('?')[0].replace(/\/+$/, '');
  return `link:${cleaned}`;
}

export function normalizeLichessGameId(gameId: string): string {
  return `lichess:${String(gameId || '').trim()}`;
}

function formatOpeningFromUrl(url: string): string {
  if (!url || typeof url !== 'string') return '';
  const slug = url.split('/openings/')[1];
  if (!slug) return '';
  return decodeURIComponent(slug).replace(/-/g, ' ');
}

function mapChessComResult(rawResult?: string): 'win' | 'loss' | 'draw' {
  if (rawResult === 'win') return 'win';
  const draws = new Set([
    'agreed',
    'repetition',
    'stalemate',
    'insufficient',
    '50move',
    'timevsinsufficient',
  ]);
  if (rawResult && draws.has(rawResult)) return 'draw';
  return 'loss';
}

function pgnResultFromGame(whiteResult?: string, blackResult?: string): string {
  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  return '1/2-1/2';
}

function mapLichessLossDetail(status?: string): string {
  switch (status) {
    case 'mate':
      return 'checkmated';
    case 'outoftime':
      return 'timeout';
    case 'resign':
      return 'resigned';
    case 'abandon':
      return 'abandoned';
    default:
      return status || 'loss';
  }
}

export interface ChessComRawSide {
  username?: string;
  rating?: number;
  result?: string;
}

export interface ChessComRawGame {
  rules?: string;
  pgn?: string;
  url?: string;
  eco?: string;
  time_class?: string;
  time_control?: string;
  end_time?: number;
  white?: ChessComRawSide;
  black?: ChessComRawSide;
  accuracies?: {
    white?: number;
    black?: number;
  };
}

export interface LichessRawPlayer {
  user?: {
    name?: string;
    id?: string;
  };
  rating?: number;
}

export interface LichessRawGame {
  id?: string;
  variant?: string;
  pgn?: string;
  winner?: 'white' | 'black';
  status?: string;
  speed?: string;
  lastMoveAt?: number;
  createdAt?: number;
  clock?: {
    initial?: number;
    increment?: number;
  };
  opening?: {
    eco?: string;
    name?: string;
  };
  players?: {
    white?: LichessRawPlayer;
    black?: LichessRawPlayer;
  };
}

function hasCastledByMove12(pgn: string, userColor: PieceColor): {
  castledByMove12Fast: boolean;
  totalPlies: number;
  sans: string[];
  headers: Record<string, string>;
} | null {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn, { strict: false });
  } catch {
    return null;
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) return null;

  const headers = chess.getHeaders() as Record<string, string>;
  let castledByMove12Fast = false;
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const moveNumber = Math.floor(i / 2) + 1;
    if (
      h.color === userColor &&
      moveNumber <= 12 &&
      (h.flags.includes('k') || h.flags.includes('q'))
    ) {
      castledByMove12Fast = true;
      break;
    }
  }

  return {
    castledByMove12Fast,
    totalPlies: history.length,
    sans: history.map((m) => m.san),
    headers,
  };
}

export function parseChessComGame(
  game: ChessComRawGame | null | undefined,
  targetHandleLower: string,
): StoredGameRecord | null {
  if (!game || game.rules !== 'chess' || !game.pgn) return null;

  const whiteName = game.white?.username ?? '';
  const blackName = game.black?.username ?? '';
  const isWhite = whiteName.toLowerCase() === targetHandleLower;
  const isBlack = blackName.toLowerCase() === targetHandleLower;
  if (!isWhite && !isBlack) return null;

  const userColor: PieceColor = isWhite ? 'w' : 'b';
  const parsed = hasCastledByMove12(game.pgn, userColor);
  if (!parsed) return null;

  const { castledByMove12Fast, totalPlies, sans, headers } = parsed;
  const ecoUrl = headers['ECOUrl'] || game.eco || '';
  const openingName =
    headers['Opening'] || formatOpeningFromUrl(ecoUrl) || 'Chess Opening';
  const eco = headers['ECO'] || '';
  const endDate =
    headers['Date'] ||
    (game.end_time
      ? new Date(game.end_time * 1000)
          .toISOString()
          .slice(0, 10)
          .replace(/-/g, '.')
      : '');

  const userSideObj = isWhite ? game.white : game.black;
  const oppSideObj = isWhite ? game.black : game.white;

  const result =
    headers['Result'] ||
    pgnResultFromGame(game.white?.result, game.black?.result);

  const link = headers['Link'] || game.url || '';
  const id = link
    ? normalizeChessComGameId(link)
    : `pgn:${whiteName.toLowerCase()}|${blackName.toLowerCase()}|${endDate}|${sans.join(' ')}`;

  const meta: GameMeta = {
    event: headers['Event'] || 'Live Chess',
    site: headers['Site'] || 'Chess.com',
    date: endDate,
    white: headers['White'] || whiteName,
    black: headers['Black'] || blackName,
    whiteElo:
      headers['WhiteElo'] ||
      (game.white?.rating != null ? String(game.white.rating) : ''),
    blackElo:
      headers['BlackElo'] ||
      (game.black?.rating != null ? String(game.black.rating) : ''),
    result,
    eco,
    ecoUrl,
    opening: openingName,
    timeControl: headers['TimeControl'] || game.time_control || '',
    termination: headers['Termination'] || '',
    link,
    whiteUrl: headers['WhiteUrl'] || '',
    blackUrl: headers['BlackUrl'] || '',
  };

  const ccAcc = isWhite ? game.accuracies?.white : game.accuracies?.black;

  return {
    id,
    savedAt: game.end_time
      ? new Date(game.end_time * 1000).toISOString()
      : new Date().toISOString(),
    pgn: game.pgn,
    meta,
    userColor,
    userHandle: isWhite ? whiteName : blackName,
    resultForUser: mapChessComResult(userSideObj?.result),
    openingEco: eco,
    openingName,
    totalPlies,
    source: 'chesscom',
    timeClass: game.time_class || 'rapid',
    endTime: typeof game.end_time === 'number' ? game.end_time : undefined,
    userRating:
      typeof userSideObj?.rating === 'number' ? userSideObj.rating : undefined,
    opponentRating:
      typeof oppSideObj?.rating === 'number' ? oppSideObj.rating : undefined,
    userResultDetail: userSideObj?.result || undefined,
    castledByMove12Fast,
    chessComAccuracy: typeof ccAcc === 'number' ? ccAcc : undefined,
  };
}

export function parseLichessGame(
  game: LichessRawGame | null | undefined,
  targetHandleLower: string,
): StoredGameRecord | null {
  if (!game || game.variant !== 'standard' || !game.pgn || !game.id) {
    return null;
  }

  const whiteName =
    game.players?.white?.user?.name ||
    game.players?.white?.user?.id ||
    'White';
  const blackName =
    game.players?.black?.user?.name ||
    game.players?.black?.user?.id ||
    'Black';
  const isWhite = whiteName.toLowerCase() === targetHandleLower;
  const isBlack = blackName.toLowerCase() === targetHandleLower;
  if (!isWhite && !isBlack) return null;

  const userColor: PieceColor = isWhite ? 'w' : 'b';
  const parsed = hasCastledByMove12(game.pgn, userColor);
  if (!parsed) return null;

  const { castledByMove12Fast, totalPlies, headers } = parsed;
  const winner = game.winner;
  const resultForUser: 'win' | 'loss' | 'draw' = !winner
    ? 'draw'
    : (winner === 'white' && userColor === 'w') ||
        (winner === 'black' && userColor === 'b')
      ? 'win'
      : 'loss';

  const result =
    winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2';

  const endMs = game.lastMoveAt || game.createdAt || Date.now();
  const endDate =
    headers['Date'] ||
    new Date(endMs).toISOString().slice(0, 10).replace(/-/g, '.');

  const userPlayer = isWhite ? game.players?.white : game.players?.black;
  const oppPlayer = isWhite ? game.players?.black : game.players?.white;
  const link = `https://lichess.org/${game.id}`;

  const timeControl =
    game.clock?.initial != null
      ? `${game.clock.initial}+${game.clock.increment ?? 0}`
      : headers['TimeControl'] || '';

  const openingEco = game.opening?.eco || headers['ECO'] || '';
  const openingName =
    game.opening?.name || headers['Opening'] || 'Chess Opening';

  const meta: GameMeta = {
    event: headers['Event'] || `Rated ${game.speed || 'chess'} game`,
    site: 'Lichess',
    date: endDate,
    white: whiteName,
    black: blackName,
    whiteElo:
      game.players?.white?.rating != null
        ? String(game.players.white.rating)
        : headers['WhiteElo'] || '',
    blackElo:
      game.players?.black?.rating != null
        ? String(game.players.black.rating)
        : headers['BlackElo'] || '',
    result,
    eco: openingEco,
    ecoUrl: '',
    opening: openingName,
    timeControl,
    termination: game.status || '',
    link,
    whiteUrl: '',
    blackUrl: '',
  };

  return {
    id: normalizeLichessGameId(game.id),
    savedAt: new Date(endMs).toISOString(),
    pgn: game.pgn,
    meta,
    userColor,
    userHandle: isWhite ? whiteName : blackName,
    resultForUser,
    openingEco,
    openingName,
    totalPlies,
    source: 'lichess',
    timeClass: game.speed || 'rapid',
    endTime: Math.floor(endMs / 1000),
    userRating:
      typeof userPlayer?.rating === 'number' ? userPlayer.rating : undefined,
    opponentRating:
      typeof oppPlayer?.rating === 'number' ? oppPlayer.rating : undefined,
    userResultDetail:
      resultForUser === 'win'
        ? 'win'
        : resultForUser === 'draw'
          ? 'draw'
          : mapLichessLossDetail(game.status),
    castledByMove12Fast,
  };
}

async function fetchJsonWithRetry(url: string, retries = 3): Promise<unknown> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (res.status === 429 && attempt < retries) {
      const retryAfterSec = parseInt(
        res.headers.get('retry-after') || '',
        10,
      );
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : 1500 * (attempt + 1);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (!res.ok) {
      throw new Error(`Public API returned HTTP ${res.status} for ${url}`);
    }
    return res.json();
  }
  throw new Error(`Failed to fetch ${url} after retries`);
}

export async function fetchChessComArchiveGames(username: string): Promise<{
  username: string;
  archivesCount: number;
  fetchedCount: number;
  skippedCount: number;
  records: StoredGameRecord[];
}> {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Chess.com username is required.');
  }

  const archivesData = (await fetchJsonWithRetry(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`,
  )) as { archives?: unknown };
  const archives = Array.isArray(archivesData?.archives)
    ? archivesData.archives.filter((u): u is string => typeof u === 'string')
    : [];

  const records: StoredGameRecord[] = [];
  let fetchedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < archives.length; i++) {
    const data = (await fetchJsonWithRetry(archives[i])) as {
      games?: ChessComRawGame[];
    };
    const list = Array.isArray(data?.games) ? data.games : [];
    fetchedCount += list.length;

    for (const g of list) {
      const rec = parseChessComGame(g, cleanUser);
      if (rec) {
        records.push(rec);
      } else {
        skippedCount++;
      }
    }

    if (i < archives.length - 1) {
      await new Promise((r) => setTimeout(r, 90));
    }
  }

  return {
    username: cleanUser,
    archivesCount: archives.length,
    fetchedCount,
    skippedCount,
    records,
  };
}

export async function fetchLichessUserGames(
  username: string,
  maxGames = 200,
): Promise<{
  username: string;
  fetchedCount: number;
  skippedCount: number;
  records: StoredGameRecord[];
}> {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Lichess username is required.');
  }

  const safeMax = Math.max(1, Math.min(500, Number(maxGames) || 200));
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(cleanUser)}?max=${safeMax}&pgnInJson=true&opening=true&evals=false&clocks=false`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/x-ndjson',
    },
  });
  if (!res.ok) {
    throw new Error(
      `Lichess API returned HTTP ${res.status} for user "${cleanUser}"`,
    );
  }

  const text = await res.text();
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  const records: StoredGameRecord[] = [];
  let skippedCount = 0;

  for (const line of lines) {
    try {
      const game = JSON.parse(line) as LichessRawGame;
      const rec = parseLichessGame(game, cleanUser);
      if (rec) records.push(rec);
      else skippedCount++;
    } catch {
      skippedCount++;
    }
  }

  return {
    username: cleanUser,
    fetchedCount: lines.length,
    skippedCount,
    records,
  };
}
