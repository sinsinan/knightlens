import type { ChessPuzzle, StoredGameRecord } from '../types/chess';

const DB_NAME = 'knightlens_vault_v1';
const DB_VERSION = 1;
const STORE_GAMES = 'games';
const STORE_PUZZLES = 'puzzles';

function sortGamesNewestFirst(games: StoredGameRecord[]): StoredGameRecord[] {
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

function sortPuzzlesNewestFirst(puzzles: ChessPuzzle[]): ChessPuzzle[] {
  return [...puzzles].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tB - tA;
  });
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_GAMES)) {
        db.createObjectStore(STORE_GAMES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PUZZLES)) {
        db.createObjectStore(STORE_PUZZLES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('Failed to open IndexedDB vault.'));
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let req: IDBRequest<T> | void;
    try {
      req = fn(store);
    } catch (err) {
      db.close();
      reject(err);
      return;
    }
    tx.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error(`IndexedDB transaction failed on ${storeName}`));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error(`IndexedDB transaction aborted on ${storeName}`));
    };
  });
}

export async function readIdbGames(): Promise<StoredGameRecord[]> {
  const all = await withStore<StoredGameRecord[]>(STORE_GAMES, 'readonly', (store) =>
    store.getAll(),
  );
  return sortGamesNewestFirst(Array.isArray(all) ? all : []);
}

export async function upsertIdbGames(
  incomingRecords: StoredGameRecord[],
): Promise<{
  games: StoredGameRecord[];
  addedCount: number;
  updatedCount: number;
}> {
  const existing = await readIdbGames();
  const byId = new Map(existing.map((g) => [g.id, g]));
  let addedCount = 0;
  let updatedCount = 0;

  const toWrite: StoredGameRecord[] = [];
  for (const record of incomingRecords) {
    if (!record || !record.id) continue;
    const prev = byId.get(record.id);
    if (!prev) {
      byId.set(record.id, record);
      toWrite.push(record);
      addedCount++;
    } else {
      const merged: StoredGameRecord = {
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
      toWrite.push(merged);
      updatedCount++;
    }
  }

  if (toWrite.length > 0) {
    await withStore<IDBValidKey>(STORE_GAMES, 'readwrite', (store) => {
      for (const rec of toWrite) {
        store.put(rec);
      }
    });
  }

  return {
    games: sortGamesNewestFirst(Array.from(byId.values())),
    addedCount,
    updatedCount,
  };
}

export async function deleteIdbGame(id: string): Promise<StoredGameRecord[]> {
  await withStore<undefined>(STORE_GAMES, 'readwrite', (store) =>
    store.delete(id),
  );
  return readIdbGames();
}

export async function readIdbPuzzles(): Promise<ChessPuzzle[]> {
  const all = await withStore<ChessPuzzle[]>(STORE_PUZZLES, 'readonly', (store) =>
    store.getAll(),
  );
  return sortPuzzlesNewestFirst(Array.isArray(all) ? all : []);
}

export async function upsertIdbPuzzles(incoming: ChessPuzzle[]): Promise<{
  puzzles: ChessPuzzle[];
  addedCount: number;
  updatedCount: number;
}> {
  const existing = await readIdbPuzzles();
  const byId = new Map(existing.map((p) => [p.id, p]));
  let addedCount = 0;
  let updatedCount = 0;

  const toWrite: ChessPuzzle[] = [];
  for (const puzzle of incoming) {
    if (!puzzle || !puzzle.id) continue;
    const prev = byId.get(puzzle.id);
    if (!prev) {
      byId.set(puzzle.id, puzzle);
      toWrite.push(puzzle);
      addedCount++;
    } else {
      const merged: ChessPuzzle = {
        ...prev,
        ...puzzle,
        createdAt: prev.createdAt || puzzle.createdAt,
      };
      byId.set(puzzle.id, merged);
      toWrite.push(merged);
      updatedCount++;
    }
  }

  if (toWrite.length > 0) {
    await withStore<IDBValidKey>(STORE_PUZZLES, 'readwrite', (store) => {
      for (const p of toWrite) {
        store.put(p);
      }
    });
  }

  return {
    puzzles: sortPuzzlesNewestFirst(Array.from(byId.values())),
    addedCount,
    updatedCount,
  };
}

export async function deleteIdbPuzzle(id: string): Promise<ChessPuzzle[]> {
  await withStore<undefined>(STORE_PUZZLES, 'readwrite', (store) =>
    store.delete(id),
  );
  return readIdbPuzzles();
}
