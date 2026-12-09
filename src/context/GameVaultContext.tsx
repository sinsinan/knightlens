import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_GAME_PGN } from '../data/defaultGame';
import { analyzeFullGame } from '../engine/analyzer';
import { parseGamePgn } from '../engine/pgnUtils';
import { StockfishEngine } from '../engine/uciWorker';
import { extractGameWeaknessSignals } from '../engine/weaknessAnalyzer';
import {
  computeGameFingerprint,
  deleteSavedGameAsync,
  fetchSavedGames,
  importSavedGamesAsync,
  loadSavedGames,
  loadSavedHandle,
  saveUserHandle,
  syncFromChessCom,
  syncFromLichess,
  upsertUserGameAsync,
} from '../storage/gameLibrary';
import type {
  BatchAnalysisStatus,
  BoardThemeId,
  GameMeta,
  SkillLevel,
  StorageMode,
  StoredGameRecord,
} from '../types/chess';
import { slugToGameId } from '../utils/gameRoutes';
import { soundManager } from '../utils/sound';

const TEMP_GAMES_KEY = 'knightlens_temp_games_v1';
const MAX_TEMP_GAMES = 10;

interface TempGameEntry {
  id: string;
  pgn: string;
  meta: GameMeta;
  savedAt?: number;
}

function loadTempGames(): Record<string, TempGameEntry> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(TEMP_GAMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, TempGameEntry>)
      : {};
  } catch {
    return {};
  }
}

function saveTempGames(map: Record<string, TempGameEntry>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(TEMP_GAMES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

const SKILL_LEVEL_KEY = 'knightlens_skill_level_v1';
const SHOW_THREATS_KEY = 'knightlens_show_threats_v1';
const BOARD_THEME_KEY = 'knightlens_board_theme_v1';

function loadSkillLevel(): SkillLevel {
  try {
    const val = window?.localStorage?.getItem(SKILL_LEVEL_KEY);
    if (val === 'beginner' || val === 'club' || val === 'advanced') return val;
  } catch {
    // ignore storage errors
  }
  return 'beginner';
}

function loadShowThreats(): boolean {
  try {
    const val = window?.localStorage?.getItem(SHOW_THREATS_KEY);
    if (val === 'false') return false;
    if (val === 'true') return true;
  } catch {
    // ignore storage errors
  }
  return true;
}

function loadBoardTheme(): BoardThemeId {
  try {
    const val = window?.localStorage?.getItem(BOARD_THEME_KEY);
    if (
      val === 'slate' ||
      val === 'walnut' ||
      val === 'emerald' ||
      val === 'midnight'
    ) {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'walnut';
}

export interface ResolvedGameSource {
  id: string;
  pgn: string;
  record?: StoredGameRecord;
}

interface GameVaultContextValue {
  userHandle: string;
  setUserHandle: (handle: string) => void;
  savedGames: StoredGameRecord[];
  isLoadingGames: boolean;
  storageMode: StorageMode;
  defaultGameId: string;
  lastGameId: string;
  setLastGameId: (id: string) => void;
  boardTheme: BoardThemeId;
  setBoardTheme: (theme: BoardThemeId) => void;
  skillLevel: SkillLevel;
  setSkillLevel: (level: SkillLevel) => void;
  showThreats: boolean;
  setShowThreats: (show: boolean) => void;
  toggleShowThreats: () => void;
  muted: boolean;
  toggleMute: () => void;
  saveNotice: string | null;
  setSaveNotice: (msg: string | null) => void;
  isSyncing: boolean;
  syncStatusMessage: string | null;
  batchStatus: BatchAnalysisStatus | null;
  upsertGame: (
    record: StoredGameRecord,
    opts?: { silent?: boolean },
  ) => Promise<{ games: StoredGameRecord[]; isNew: boolean }>;
  deleteGame: (id: string) => Promise<void>;
  importLibraryJson: (rawJson: string) => Promise<string | null>;
  syncChessCom: (handleOverride?: string) => Promise<void>;
  syncLichess: (handleOverride?: string) => Promise<void>;
  batchAnalyzeRecent: (count?: number) => Promise<void>;
  cancelBatchAnalyze: () => void;
  registerTempGame: (id: string, pgn: string, meta: GameMeta) => void;
  resolveGameBySlug: (slug: string) => ResolvedGameSource | null;
}

const GameVaultContext = createContext<GameVaultContextValue | null>(null);

export const GameVaultProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const defaultParsed = useMemo(() => parseGamePgn(DEFAULT_GAME_PGN), []);
  const defaultGameId = useMemo(
    () => computeGameFingerprint(defaultParsed.meta, defaultParsed.plies),
    [defaultParsed.meta, defaultParsed.plies],
  );

  const [userHandle, setUserHandleState] = useState(() => loadSavedHandle());
  const [savedGames, setSavedGames] = useState<StoredGameRecord[]>(() =>
    loadSavedGames(),
  );
  const [isLoadingGames, setIsLoadingGames] = useState(true);
  const [storageMode, setStorageMode] = useState<StorageMode>('disk');
  const [lastGameId, setLastGameId] = useState<string>(defaultGameId);
  const [tempGames, setTempGames] = useState<Record<string, TempGameEntry>>(
    () => loadTempGames(),
  );

  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() =>
    loadBoardTheme(),
  );
  const [skillLevel, setSkillLevelState] = useState<SkillLevel>(() =>
    loadSkillLevel(),
  );
  const [showThreats, setShowThreatsState] = useState<boolean>(() =>
    loadShowThreats(),
  );
  const [muted, setMuted] = useState(false);

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(
    null,
  );
  const [batchStatus, setBatchStatus] = useState<BatchAnalysisStatus | null>(
    null,
  );
  const batchAbortRef = useRef<AbortController | null>(null);

  // Load saved games from disk vault on mount
  useEffect(() => {
    let active = true;
    fetchSavedGames()
      .then((res) => {
        if (!active) return;
        setSavedGames(res.games);
        setStorageMode(res.storageMode);
        if (res.games.length > 0) {
          setLastGameId((prev) =>
            prev === defaultGameId ? res.games[0].id : prev,
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingGames(false);
      });
    return () => {
      active = false;
    };
  }, [defaultGameId]);

  useEffect(() => {
    return () => {
      batchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!saveNotice) return;
    const t = setTimeout(() => setSaveNotice(null), 4000);
    return () => clearTimeout(t);
  }, [saveNotice]);

  const setUserHandle = useCallback((handle: string) => {
    const cleaned = handle.trim();
    setUserHandleState(cleaned);
    saveUserHandle(cleaned);
  }, []);

  const setBoardTheme = useCallback((theme: BoardThemeId) => {
    setBoardThemeState(theme);
    try {
      window?.localStorage?.setItem(BOARD_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, []);

  const setSkillLevel = useCallback((level: SkillLevel) => {
    setSkillLevelState(level);
    try {
      window?.localStorage?.setItem(SKILL_LEVEL_KEY, level);
    } catch {
      // ignore
    }
  }, []);

  const setShowThreats = useCallback((show: boolean) => {
    setShowThreatsState(show);
    try {
      window?.localStorage?.setItem(SHOW_THREATS_KEY, String(show));
    } catch {
      // ignore
    }
  }, []);

  const toggleShowThreats = useCallback(() => {
    setShowThreatsState((prev) => {
      const next = !prev;
      try {
        window?.localStorage?.setItem(SHOW_THREATS_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundManager.setMuted(next);
      return next;
    });
  }, []);

  const upsertGame = useCallback(
    async (record: StoredGameRecord, opts?: { silent?: boolean }) => {
      const res = await upsertUserGameAsync(record);
      setSavedGames(res.games);
      setStorageMode(res.storageMode);
      if (res.isNew && !opts?.silent) {
        setSaveNotice('Saved new game to Insights');
      }
      return { games: res.games, isNew: res.isNew };
    },
    [],
  );

  const deleteGame = useCallback(async (id: string) => {
    const next = await deleteSavedGameAsync(id);
    setSavedGames(next);
  }, []);

  const importLibraryJson = useCallback(
    async (rawJson: string): Promise<string | null> => {
      try {
        const merged = await importSavedGamesAsync(rawJson);
        setSavedGames(merged);
        setSaveNotice(`Imported library (${merged.length} saved games)`);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Invalid JSON file';
      }
    },
    [],
  );

  const syncChessCom = useCallback(
    async (handleOverride?: string) => {
      const targetUser = (handleOverride || userHandle).trim();
      if (!targetUser) return;
      setIsSyncing(true);
      setSyncStatusMessage(null);
      try {
        const res = await syncFromChessCom(targetUser);
        setUserHandle(targetUser);
        setSavedGames(res.games);
        setStorageMode('disk');
        if (res.games.length > 0) {
          setLastGameId(res.games[0].id);
        }
        const msg = `Synced ${res.archivesCount} months · ${res.totalStored} games (${res.addedCount} new)`;
        setSyncStatusMessage(msg);
        setSaveNotice(msg);
      } catch (err) {
        setSyncStatusMessage(
          err instanceof Error ? err.message : 'Platform sync failed',
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [setUserHandle, userHandle],
  );

  const syncLichess = useCallback(
    async (handleOverride?: string) => {
      const targetUser = (handleOverride || userHandle).trim();
      if (!targetUser) return;
      setIsSyncing(true);
      setSyncStatusMessage(null);
      try {
        const res = await syncFromLichess(targetUser);
        setUserHandle(targetUser);
        setSavedGames(res.games);
        setStorageMode('disk');
        if (res.games.length > 0) {
          setLastGameId(res.games[0].id);
        }
        const msg = `Synced Lichess · ${res.totalStored} games (${res.addedCount} new)`;
        setSyncStatusMessage(msg);
        setSaveNotice(msg);
      } catch (err) {
        setSyncStatusMessage(
          err instanceof Error ? err.message : 'Lichess sync failed',
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [setUserHandle, userHandle],
  );

  const cancelBatchAnalyze = useCallback(() => {
    batchAbortRef.current?.abort();
    batchAbortRef.current = null;
    setBatchStatus(null);
  }, []);

  const batchAnalyzeRecent = useCallback(
    async (count = 5) => {
      const candidates = savedGames
        .filter(
          (g) => g.source !== 'fork' && g.userStats == null && g.totalPlies > 0,
        )
        .slice(0, count);
      if (candidates.length === 0) return;

      batchAbortRef.current?.abort();
      const controller = new AbortController();
      batchAbortRef.current = controller;
      const engine = new StockfishEngine();

      try {
        for (let idx = 0; idx < candidates.length; idx++) {
          if (controller.signal.aborted) break;
          const g = candidates[idx];
          const parsed = parseGamePgn(g.pgn);
          const opp = g.userColor === 'w' ? g.meta.black : g.meta.white;

          setBatchStatus({
            running: true,
            completedGames: idx,
            totalGames: candidates.length,
            currentOpponent: opp,
            currentPly: 0,
            totalPlies: parsed.plies.length,
          });

          const res = await analyzeFullGame(
            engine,
            parsed.initialFen,
            parsed.plies,
            parsed.meta,
            {
              depth: 10,
              userColor: g.userColor,
              signal: controller.signal,
              onProgress: (prog) => {
                setBatchStatus({
                  running: true,
                  completedGames: idx,
                  totalGames: candidates.length,
                  currentOpponent: opp,
                  currentPly: prog.completedPlies,
                  totalPlies: prog.totalPlies,
                });
              },
            },
          );

          if (controller.signal.aborted) break;

          const signals = extractGameWeaknessSignals(
            g.id,
            res.moves,
            g.userColor,
            parsed.meta,
          );
          const { games } = await upsertUserGameAsync({
            ...g,
            reviewedDepth: 10,
            userStats:
              g.userColor === 'w' ? res.summary.white : res.summary.black,
            opponentStats:
              g.userColor === 'w' ? res.summary.black : res.summary.white,
            weaknessSignals: signals,
          });
          setSavedGames(games);
        }
        if (!controller.signal.aborted) {
          setSaveNotice(
            `Batch analyzed ${candidates.length} game${candidates.length > 1 ? 's' : ''}`,
          );
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setSyncStatusMessage(
            err instanceof Error ? err.message : 'Batch analysis stopped',
          );
        }
      } finally {
        engine.terminate();
        batchAbortRef.current = null;
        setBatchStatus(null);
      }
    },
    [savedGames],
  );

  const registerTempGame = useCallback(
    (id: string, pgn: string, meta: GameMeta) => {
      setTempGames((prev) => {
        const merged: Record<string, TempGameEntry> = {
          ...prev,
          [id]: { id, pgn, meta, savedAt: Date.now() },
        };
        const trimmedEntries = Object.entries(merged)
          .sort((a, b) => (b[1].savedAt ?? 0) - (a[1].savedAt ?? 0))
          .slice(0, MAX_TEMP_GAMES);
        const next = Object.fromEntries(trimmedEntries);
        saveTempGames(next);
        return next;
      });
    },
    [],
  );

  const resolveGameBySlug = useCallback(
    (slug: string): ResolvedGameSource | null => {
      const id = slugToGameId(slug);
      const found = savedGames.find((g) => g.id === id);
      if (found) {
        return { id: found.id, pgn: found.pgn, record: found };
      }
      const temp = tempGames[id];
      if (temp) {
        return { id: temp.id, pgn: temp.pgn };
      }
      if (id === defaultGameId) {
        return { id: defaultGameId, pgn: DEFAULT_GAME_PGN };
      }
      return null;
    },
    [defaultGameId, savedGames, tempGames],
  );

  const value: GameVaultContextValue = {
    userHandle,
    setUserHandle,
    savedGames,
    isLoadingGames,
    storageMode,
    defaultGameId,
    lastGameId,
    setLastGameId,
    boardTheme,
    setBoardTheme,
    skillLevel,
    setSkillLevel,
    showThreats,
    setShowThreats,
    toggleShowThreats,
    muted,
    toggleMute,
    saveNotice,
    setSaveNotice,
    isSyncing,
    syncStatusMessage,
    batchStatus,
    upsertGame,
    deleteGame,
    importLibraryJson,
    syncChessCom,
    syncLichess,
    batchAnalyzeRecent,
    cancelBatchAnalyze,
    registerTempGame,
    resolveGameBySlug,
  };

  return (
    <GameVaultContext.Provider value={value}>
      {children}
    </GameVaultContext.Provider>
  );
};

export function useGameVault(): GameVaultContextValue {
  const ctx = useContext(GameVaultContext);
  if (!ctx) {
    throw new Error('useGameVault must be used within a GameVaultProvider');
  }
  return ctx;
}
