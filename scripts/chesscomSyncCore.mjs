import { Chess } from 'chess.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DATA_FILE_PATH = resolve(__dirname, '../data/games.json');
export const PUZZLES_FILE_PATH = resolve(__dirname, '../data/puzzles.json');

const USER_AGENT =
  'KnightLens/1.0 (+https://github.com/knightlens/knightlens; local-open-source-study)';

export function normalizeChessComGameId(urlOrLink) {
  if (!urlOrLink || typeof urlOrLink !== 'string') return '';
  const trimmed = urlOrLink.trim();
  const m = /chess\.com\/(?:analysis\/)?game\/(?:(live|daily)\/)?(\d+)/i.exec(
    trimmed,
  );
  if (m) {
    const kind = (m[1] || 'live').toLowerCase();
    return `chesscom:${kind}:${m[2]}`;
  }
  const li = /lichess\.org\/([a-zA-Z0-9]{8,12})/i.exec(trimmed);
  if (li) {
    return `lichess:${li[1]}`;
  }
  const cleaned = trimmed.split('?')[0].replace(/\/+$/, '');
  return `link:${cleaned}`;
}

export function normalizeLichessGameId(gameId) {
  return `lichess:${String(gameId || '').trim()}`;
}

function formatOpeningFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const slug = url.split('/openings/')[1];
  if (!slug) return '';
  return decodeURIComponent(slug).replace(/-/g, ' ');
}

function sortGamesNewestFirst(games) {
  return [...games].sort((a, b) => {
    const tA =
      typeof a.endTime === 'number'
        ? a.endTime * 1000
        : new Date(a.savedAt || 0).getTime();
    const tB =
      typeof b.endTime === 'number'
        ? b.endTime * 1000
        : new Date(b.savedAt || 0).getTime();
    return tB - tA;
  });
}

export function readDiskGames() {
  try {
    if (!existsSync(DATA_FILE_PATH)) return [];
    const raw = readFileSync(DATA_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortGamesNewestFirst(parsed) : [];
  } catch {
    return [];
  }
}

export function writeDiskGames(games) {
  const sorted = sortGamesNewestFirst(games);
  mkdirSync(dirname(DATA_FILE_PATH), { recursive: true });
  writeFileSync(DATA_FILE_PATH, JSON.stringify(sorted, null, 2), 'utf8');
  return sorted;
}

export function upsertDiskGames(incomingRecords) {
  const existing = readDiskGames();
  const byId = new Map(existing.map((g) => [g.id, g]));
  let addedCount = 0;
  let updatedCount = 0;

  for (const record of incomingRecords) {
    if (!record || !record.id) continue;
    const prev = byId.get(record.id);
    if (!prev) {
      byId.set(record.id, record);
      addedCount++;
    } else {
      const merged = {
        ...prev,
        ...record,
        savedAt: prev.savedAt || record.savedAt,
        reviewedDepth: record.reviewedDepth ?? prev.reviewedDepth,
        userStats: record.userStats ?? prev.userStats,
        opponentStats: record.opponentStats ?? prev.opponentStats,
        weaknessSignals: record.weaknessSignals ?? prev.weaknessSignals,
        openingEco: record.openingEco || prev.openingEco,
        openingName: record.openingName || prev.openingName,
      };
      byId.set(record.id, merged);
      updatedCount++;
    }
  }

  const games = writeDiskGames(Array.from(byId.values()));
  return { games, addedCount, updatedCount };
}

export function deleteDiskGame(id) {
  const existing = readDiskGames();
  const next = existing.filter((g) => g.id !== id);
  return writeDiskGames(next);
}

function sortPuzzlesNewestFirst(puzzles) {
  return [...puzzles].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tB - tA;
  });
}

export function readDiskPuzzles() {
  try {
    if (!existsSync(PUZZLES_FILE_PATH)) return [];
    const raw = readFileSync(PUZZLES_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortPuzzlesNewestFirst(parsed) : [];
  } catch {
    return [];
  }
}

export function writeDiskPuzzles(puzzles) {
  const sorted = sortPuzzlesNewestFirst(puzzles);
  mkdirSync(dirname(PUZZLES_FILE_PATH), { recursive: true });
  writeFileSync(PUZZLES_FILE_PATH, JSON.stringify(sorted, null, 2), 'utf8');
  return sorted;
}

export function upsertDiskPuzzles(incoming) {
  const existing = readDiskPuzzles();
  const byId = new Map(existing.map((p) => [p.id, p]));
  let addedCount = 0;
  let updatedCount = 0;

  for (const puzzle of incoming) {
    if (!puzzle || !puzzle.id) continue;
    const prev = byId.get(puzzle.id);
    if (!prev) {
      byId.set(puzzle.id, puzzle);
      addedCount++;
    } else {
      byId.set(puzzle.id, {
        ...prev,
        ...puzzle,
        createdAt: prev.createdAt || puzzle.createdAt,
      });
      updatedCount++;
    }
  }

  const puzzles = writeDiskPuzzles(Array.from(byId.values()));
  return { puzzles, addedCount, updatedCount };
}

export function deleteDiskPuzzle(id) {
  const existing = readDiskPuzzles();
  const next = existing.filter((p) => p.id !== id);
  return writeDiskPuzzles(next);
}

async function fetchJsonWithRetry(url, retries = 3) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (res.status === 429 && attempt < retries) {
      const retryAfterSec = parseInt(res.headers.get('retry-after') || '', 10);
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

function mapChessComResult(rawResult) {
  if (rawResult === 'win') return 'win';
  const draws = new Set([
    'agreed',
    'repetition',
    'stalemate',
    'insufficient',
    '50move',
    'timevsinsufficient',
  ]);
  if (draws.has(rawResult)) return 'draw';
  return 'loss';
}

function pgnResultFromGame(whiteResult, blackResult) {
  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  return '1/2-1/2';
}

function parseChessComGame(game, targetHandleLower) {
  if (!game || game.rules !== 'chess' || !game.pgn) return null;

  const whiteName = game.white?.username ?? '';
  const blackName = game.black?.username ?? '';
  const isWhite = whiteName.toLowerCase() === targetHandleLower;
  const isBlack = blackName.toLowerCase() === targetHandleLower;
  if (!isWhite && !isBlack) return null;

  const userColor = isWhite ? 'w' : 'b';

  const chess = new Chess();
  try {
    chess.loadPgn(game.pgn, { strict: false });
  } catch {
    return null;
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) return null;

  const headers = chess.getHeaders();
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
    : `pgn:${whiteName.toLowerCase()}|${blackName.toLowerCase()}|${endDate}|${history.map((m) => m.san).join(' ')}`;

  const meta = {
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

  const ccAcc = isWhite
    ? game.accuracies?.white
    : game.accuracies?.black;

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
    totalPlies: history.length,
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

export async function syncChessComPlayer(username = '') {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Chess.com username is required.');
  }

  const archivesData = await fetchJsonWithRetry(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`,
  );
  const archives = Array.isArray(archivesData.archives)
    ? archivesData.archives
    : [];

  const parsedRecords = [];
  let fetchedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < archives.length; i++) {
    const archiveUrl = archives[i];
    const data = await fetchJsonWithRetry(archiveUrl);
    const list = Array.isArray(data.games) ? data.games : [];
    fetchedCount += list.length;

    for (const g of list) {
      const rec = parseChessComGame(g, cleanUser);
      if (rec) {
        parsedRecords.push(rec);
      } else {
        skippedCount++;
      }
    }

    if (i < archives.length - 1) {
      await new Promise((r) => setTimeout(r, 90));
    }
  }

  const { games, addedCount, updatedCount } = upsertDiskGames(parsedRecords);

  return {
    username: cleanUser,
    archivesCount: archives.length,
    fetchedCount,
    addedCount,
    updatedCount,
    skippedCount,
    totalStored: games.length,
    storagePath: DATA_FILE_PATH,
    games,
  };
}

function mapLichessLossDetail(status) {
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

function parseLichessGame(game, targetHandleLower) {
  if (!game || game.variant !== 'standard' || !game.pgn) return null;

  const whiteName = game.players?.white?.user?.name || game.players?.white?.user?.id || 'White';
  const blackName = game.players?.black?.user?.name || game.players?.black?.user?.id || 'Black';
  const isWhite = whiteName.toLowerCase() === targetHandleLower;
  const isBlack = blackName.toLowerCase() === targetHandleLower;
  if (!isWhite && !isBlack) return null;

  const userColor = isWhite ? 'w' : 'b';
  const chess = new Chess();
  try {
    chess.loadPgn(game.pgn, { strict: false });
  } catch {
    return null;
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) return null;

  const headers = chess.getHeaders();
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

  const winner = game.winner; // 'white' | 'black' | undefined
  const resultForUser = !winner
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

  const meta = {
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
    totalPlies: history.length,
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

export async function syncLichessPlayer(username = '', maxGames = 200) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Lichess username is required.');
  }

  const safeMax = Math.max(1, Math.min(500, Number(maxGames) || 200));
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(cleanUser)}?max=${safeMax}&pgnInJson=true&opening=true&evals=false&clocks=false`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/x-ndjson',
    },
  });
  if (!res.ok) {
    throw new Error(`Lichess API returned HTTP ${res.status} for user "${cleanUser}"`);
  }

  const text = await res.text();
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  const parsedRecords = [];
  let skippedCount = 0;

  for (const line of lines) {
    try {
      const game = JSON.parse(line);
      const rec = parseLichessGame(game, cleanUser);
      if (rec) parsedRecords.push(rec);
      else skippedCount++;
    } catch {
      skippedCount++;
    }
  }

  const { games, addedCount, updatedCount } = upsertDiskGames(parsedRecords);

  return {
    username: cleanUser,
    archivesCount: 1,
    fetchedCount: lines.length,
    addedCount,
    updatedCount,
    skippedCount,
    totalStored: games.length,
    storagePath: DATA_FILE_PATH,
    games,
  };
}
