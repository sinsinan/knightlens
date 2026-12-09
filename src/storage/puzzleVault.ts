import type { ChessPuzzle, StorageMode } from '../types/chess';
import {
  deleteIdbPuzzle,
  isIndexedDbAvailable,
  readIdbPuzzles,
  upsertIdbPuzzles,
} from './indexedDbVault';
import { tryDiskJsonApi } from '../utils/nativePlatform';

const PUZZLES_STORAGE_KEY = 'knightlens_puzzles_v1';
const MAX_LOCAL_PUZZLES = 250;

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

function sortNewestFirst(puzzles: ChessPuzzle[]): ChessPuzzle[] {
  return [...puzzles].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tB - tA;
  });
}

function writeLocalPuzzles(puzzles: ChessPuzzle[]): ChessPuzzle[] {
  const sorted = sortNewestFirst(puzzles);
  const storage = safeGetStorage();
  if (storage) {
    try {
      storage.setItem(
        PUZZLES_STORAGE_KEY,
        JSON.stringify(sorted.slice(0, MAX_LOCAL_PUZZLES)),
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return sorted;
}

export function loadLocalPuzzles(): ChessPuzzle[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(PUZZLES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? sortNewestFirst(parsed as ChessPuzzle[])
      : [];
  } catch {
    return [];
  }
}

function upsertLocalPuzzles(incoming: ChessPuzzle[]): ChessPuzzle[] {
  const existing = loadLocalPuzzles();
  const byId = new Map(existing.map((p) => [p.id, p]));
  for (const p of incoming) {
    if (!p?.id) continue;
    const prev = byId.get(p.id);
    byId.set(
      p.id,
      prev
        ? { ...prev, ...p, createdAt: prev.createdAt || p.createdAt }
        : p,
    );
  }
  return writeLocalPuzzles(Array.from(byId.values()));
}

export async function fetchSavedPuzzles(): Promise<{
  puzzles: ChessPuzzle[];
  storageMode: StorageMode;
}> {
  const diskData = await tryDiskJsonApi<{ puzzles?: ChessPuzzle[] }>(
    '/api/puzzles',
  );
  if (diskData && Array.isArray(diskData.puzzles)) {
    writeLocalPuzzles(diskData.puzzles);
    return { puzzles: diskData.puzzles, storageMode: 'disk' };
  }

  if (isIndexedDbAvailable()) {
    try {
      const idbPuzzles = await readIdbPuzzles();
      const localOnly = loadLocalPuzzles();
      if (localOnly.length > 0 && idbPuzzles.length === 0) {
        const seeded = await upsertIdbPuzzles(localOnly);
        return { puzzles: seeded.puzzles, storageMode: 'indexedDB' };
      }
      return { puzzles: idbPuzzles, storageMode: 'indexedDB' };
    } catch {
      // Fallback to localStorage
    }
  }

  return { puzzles: loadLocalPuzzles(), storageMode: 'localStorage' };
}

export async function upsertPuzzlesAsync(incoming: ChessPuzzle[]): Promise<{
  puzzles: ChessPuzzle[];
  addedCount: number;
  storageMode: StorageMode;
}> {
  const diskData = await tryDiskJsonApi<{
    puzzles?: ChessPuzzle[];
    addedCount?: number;
  }>('/api/puzzles/upsert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ puzzles: incoming }),
  });
  if (diskData && Array.isArray(diskData.puzzles)) {
    writeLocalPuzzles(diskData.puzzles);
    return {
      puzzles: diskData.puzzles,
      addedCount: diskData.addedCount ?? 0,
      storageMode: 'disk',
    };
  }

  if (isIndexedDbAvailable()) {
    try {
      const idbRes = await upsertIdbPuzzles(incoming);
      return {
        puzzles: idbRes.puzzles,
        addedCount: idbRes.addedCount,
        storageMode: 'indexedDB',
      };
    } catch {
      // Fallback to localStorage
    }
  }

  const prevCount = loadLocalPuzzles().length;
  const next = upsertLocalPuzzles(incoming);
  return {
    puzzles: next,
    addedCount: Math.max(0, next.length - prevCount),
    storageMode: 'localStorage',
  };
}

export async function deletePuzzleAsync(id: string): Promise<ChessPuzzle[]> {
  const diskData = await tryDiskJsonApi<{ puzzles?: ChessPuzzle[] }>(
    `/api/puzzles?id=${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
  if (diskData && Array.isArray(diskData.puzzles)) {
    writeLocalPuzzles(diskData.puzzles);
    return diskData.puzzles;
  }

  if (isIndexedDbAvailable()) {
    try {
      return await deleteIdbPuzzle(id);
    } catch {
      // Fallback to localStorage
    }
  }

  const next = loadLocalPuzzles().filter((p) => p.id !== id);
  return writeLocalPuzzles(next);
}
