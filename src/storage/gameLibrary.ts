import { DEFAULT_USER_HANDLE } from '../data/defaultGame';
import type {
  GameMeta,
  ParsedPly,
  PieceColor,
  StorageMode,
  StoredGameRecord,
} from '../types/chess';
import {
  fetchChessComArchiveGames,
  fetchLichessUserGames,
  normalizeChessComGameId,
} from './clientSync';
import {
  deleteIdbGame,
  isIndexedDbAvailable,
  readIdbGames,
  upsertIdbGames,
} from './indexedDbVault';
import {
  isJsonApiResponse,
  isNativePlatform,
  tryDiskJsonApi,
} from '../utils/nativePlatform';

export { normalizeChessComGameId };

const STORAGE_KEY = 'chess_review_saved_games_v1';
const HANDLE_KEY = 'chess_review_user_handle_v1';
const MAX_LOCAL_GAMES = 250;

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSavedHandle(): string {
  const storage = safeGetStorage();
  if (!storage) return DEFAULT_USER_HANDLE;
  try {
    const val = storage.getItem(HANDLE_KEY);
    return val && val.trim() ? val.trim() : DEFAULT_USER_HANDLE;
  } catch {
    return DEFAULT_USER_HANDLE;
  }
}

export function saveUserHandle(handle: string): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    const cleaned = handle.trim();
    if (cleaned) {
      storage.setItem(HANDLE_KEY, cleaned);
    } else {
      storage.removeItem(HANDLE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function computeGameFingerprint(
  meta: GameMeta,
  plies: ParsedPly[],
): string {
  const rawLink = meta.link?.trim();
  if (rawLink) {
    return normalizeChessComGameId(rawLink);
  }
  const movesKey = plies.map((p) => p.san).join(' ');
  return `pgn:${meta.white.trim().toLowerCase()}|${meta.black.trim().toLowerCase()}|${meta.date.trim()}|${movesKey}`;
}

export function resolveResultForUser(
  result: string,
  userColor: PieceColor,
): 'win' | 'loss' | 'draw' {
  if (result === '1-0') return userColor === 'w' ? 'win' : 'loss';
  if (result === '0-1') return userColor === 'b' ? 'win' : 'loss';
  return 'draw';
}

function sortNewestFirst(games: StoredGameRecord[]): StoredGameRecord[] {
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

function writeSavedGames(games: StoredGameRecord[]): StoredGameRecord[] {
  const sorted = sortNewestFirst(games);
  const storage = safeGetStorage();
  if (storage) {
    try {
      storage.setItem(
        STORAGE_KEY,
        JSON.stringify(sorted.slice(0, MAX_LOCAL_GAMES)),
      );
    } catch {
      // ignore quota errors
    }
  }
  return sorted;
}

export function loadSavedGames(): StoredGameRecord[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortNewestFirst(parsed as StoredGameRecord[]);
  } catch {
    return [];
  }
}

export function upsertUserGame(record: StoredGameRecord): {
  games: StoredGameRecord[];
  isNew: boolean;
} {
  const existing = loadSavedGames();
  const idx = existing.findIndex((g) => g.id === record.id);

  if (idx === -1) {
    const next = writeSavedGames([record, ...existing]);
    return { games: next, isNew: true };
  }

  const prev = existing[idx];
  const merged: StoredGameRecord = {
    ...prev,
    ...record,
    savedAt: prev.savedAt,
    reviewedDepth: record.reviewedDepth ?? prev.reviewedDepth,
    userStats: record.userStats ?? prev.userStats,
    opponentStats: record.opponentStats ?? prev.opponentStats,
    weaknessSignals: record.weaknessSignals ?? prev.weaknessSignals,
    openingEco: record.openingEco || prev.openingEco,
    openingName: record.openingName || prev.openingName,
  };

  const nextList = [...existing];
  nextList[idx] = merged;
  const next = writeSavedGames(nextList);
  return { games: next, isNew: false };
}

export function deleteSavedGame(id: string): StoredGameRecord[] {
  const existing = loadSavedGames();
  return writeSavedGames(existing.filter((g) => g.id !== id));
}

export function clearSavedGames(): StoredGameRecord[] {
  return writeSavedGames([]);
}

export function exportSavedGamesJson(games: StoredGameRecord[]): string {
  return JSON.stringify(games, null, 2);
}

export function importSavedGamesJson(raw: string): StoredGameRecord[] {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Invalid library JSON: expected an array of games.');
  }
  let current = loadSavedGames();
  for (const item of parsed) {
    if (
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.pgn === 'string' &&
      item.meta
    ) {
      const idx = current.findIndex((g) => g.id === item.id);
      if (idx === -1) {
        current = [item as StoredGameRecord, ...current];
      }
    }
  }
  return writeSavedGames(current);
}

// =========================================================================
// Async Hybrid API (Vite /api/games disk -> IndexedDB vault -> localStorage)
// =========================================================================

function mapMissingLocalGames(
  localOnly: StoredGameRecord[],
  existingIds: Set<string>,
): StoredGameRecord[] {
  return localOnly
    .map((g) => {
      const normId = g.meta?.link ? normalizeChessComGameId(g.meta.link) : g.id;
      return { ...g, id: normId };
    })
    .filter((g) => !existingIds.has(g.id));
}

export async function fetchSavedGames(): Promise<{
  games: StoredGameRecord[];
  storageMode: StorageMode;
  storagePath?: string;
}> {
  const diskData = await tryDiskJsonApi<{
    games: StoredGameRecord[];
    storagePath?: string;
  }>('/api/games');

  if (diskData && Array.isArray(diskData.games)) {
    const localOnly = loadSavedGames();
    const diskIds = new Set(diskData.games.map((g) => g.id));
    const missingOnDisk = mapMissingLocalGames(localOnly, diskIds);
    if (localOnly.length > 0) {
      clearSavedGames();
    }
    if (missingOnDisk.length > 0) {
      const upData = await tryDiskJsonApi<{ games: StoredGameRecord[] }>(
        '/api/games/upsert',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ records: missingOnDisk }),
        },
      );
      if (upData && Array.isArray(upData.games)) {
        return {
          games: sortNewestFirst(upData.games),
          storageMode: 'disk',
          storagePath: diskData.storagePath,
        };
      }
    }
    return {
      games: sortNewestFirst(diskData.games),
      storageMode: 'disk',
      storagePath: diskData.storagePath,
    };
  }

  if (isIndexedDbAvailable()) {
    try {
      const idbGames = await readIdbGames();
      const localOnly = loadSavedGames();
      if (localOnly.length > 0) {
        const idbIds = new Set(idbGames.map((g) => g.id));
        const missing = mapMissingLocalGames(localOnly, idbIds);
        clearSavedGames();
        if (missing.length > 0) {
          const merged = await upsertIdbGames(missing);
          return { games: merged.games, storageMode: 'indexedDB' };
        }
      }
      return { games: idbGames, storageMode: 'indexedDB' };
    } catch {
      // Fallback to localStorage if IndexedDB is blocked
    }
  }

  return {
    games: loadSavedGames(),
    storageMode: 'localStorage',
  };
}

export async function upsertUserGameAsync(record: StoredGameRecord): Promise<{
  games: StoredGameRecord[];
  isNew: boolean;
  storageMode: StorageMode;
}> {
  const diskUp = await tryDiskJsonApi<{
    games: StoredGameRecord[];
    addedCount: number;
  }>('/api/games/upsert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ records: [record] }),
  });

  if (diskUp && Array.isArray(diskUp.games)) {
    return {
      games: sortNewestFirst(diskUp.games),
      isNew: diskUp.addedCount > 0,
      storageMode: 'disk',
    };
  }

  if (isIndexedDbAvailable()) {
    try {
      const idbRes = await upsertIdbGames([record]);
      return {
        games: idbRes.games,
        isNew: idbRes.addedCount > 0,
        storageMode: 'indexedDB',
      };
    } catch {
      // Fallback to localStorage
    }
  }

  const local = upsertUserGame(record);
  return { ...local, storageMode: 'localStorage' };
}

export async function deleteSavedGameAsync(
  id: string,
): Promise<StoredGameRecord[]> {
  const diskDel = await tryDiskJsonApi<{ games: StoredGameRecord[] }>(
    `/api/games?id=${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
  if (diskDel && Array.isArray(diskDel.games)) {
    return sortNewestFirst(diskDel.games);
  }

  if (isIndexedDbAvailable()) {
    try {
      return await deleteIdbGame(id);
    } catch {
      // Fallback
    }
  }

  return deleteSavedGame(id);
}

export async function importSavedGamesAsync(
  rawJson: string,
): Promise<StoredGameRecord[]> {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('Invalid library JSON: expected an array of games.');
  }
  const valid = parsed.filter(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.pgn === 'string' &&
      item.meta,
  ) as StoredGameRecord[];

  const diskUp = await tryDiskJsonApi<{ games: StoredGameRecord[] }>(
    '/api/games/upsert',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: valid }),
    },
  );
  if (diskUp && Array.isArray(diskUp.games)) {
    return sortNewestFirst(diskUp.games);
  }

  if (isIndexedDbAvailable()) {
    try {
      const idbRes = await upsertIdbGames(valid);
      return idbRes.games;
    } catch {
      // Fallback
    }
  }

  return importSavedGamesJson(rawJson);
}

export interface SyncChessComResult {
  username: string;
  archivesCount: number;
  fetchedCount: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  totalStored: number;
  storagePath?: string;
  games: StoredGameRecord[];
}

async function storeClientSyncedRecords(
  records: StoredGameRecord[],
): Promise<{
  games: StoredGameRecord[];
  addedCount: number;
  updatedCount: number;
}> {
  if (isIndexedDbAvailable()) {
    try {
      return await upsertIdbGames(records);
    } catch {
      // Fallback to localStorage
    }
  }
  let addedCount = 0;
  let updatedCount = 0;
  let latestGames = loadSavedGames();
  for (const rec of records) {
    const res = upsertUserGame(rec);
    latestGames = res.games;
    if (res.isNew) addedCount++;
    else updatedCount++;
  }
  return { games: latestGames, addedCount, updatedCount };
}

export async function syncFromChessCom(
  username: string,
): Promise<SyncChessComResult> {
  if (!isNativePlatform()) {
    try {
      const res = await fetch('/api/sync-chesscom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      if (isJsonApiResponse(res)) {
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errBody.error || `Sync failed with HTTP ${res.status}`,
          );
        }
        const data = (await res.json()) as SyncChessComResult;
        return {
          ...data,
          games: sortNewestFirst(data.games),
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Sync failed')) {
        throw err;
      }
      // Static PWA / offline server fallback to direct client fetch
    }
  }

  const fetched = await fetchChessComArchiveGames(username);
  const stored = await storeClientSyncedRecords(fetched.records);
  return {
    username: fetched.username,
    archivesCount: fetched.archivesCount,
    fetchedCount: fetched.fetchedCount,
    addedCount: stored.addedCount,
    updatedCount: stored.updatedCount,
    skippedCount: fetched.skippedCount,
    totalStored: stored.games.length,
    games: stored.games,
  };
}

export async function syncFromLichess(
  username: string,
  maxGames = 200,
): Promise<SyncChessComResult> {
  if (!isNativePlatform()) {
    try {
      const res = await fetch('/api/sync-lichess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, maxGames }),
      });
      if (isJsonApiResponse(res)) {
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errBody.error || `Lichess sync failed with HTTP ${res.status}`,
          );
        }
        const data = (await res.json()) as SyncChessComResult;
        return {
          ...data,
          games: sortNewestFirst(data.games),
        };
      }
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.startsWith('Lichess sync failed')
      ) {
        throw err;
      }
      // Static PWA / Capacitor fallback to direct client fetch
    }
  }

  const fetched = await fetchLichessUserGames(username, maxGames);
  const stored = await storeClientSyncedRecords(fetched.records);
  return {
    username: fetched.username,
    archivesCount: 1,
    fetchedCount: fetched.fetchedCount,
    addedCount: stored.addedCount,
    updatedCount: stored.updatedCount,
    skippedCount: fetched.skippedCount,
    totalStored: stored.games.length,
    games: stored.games,
  };
}
