import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  Flame,
  FlipVertical2,
  GitFork,
  Lightbulb,
  Loader2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AgentCoachPanel } from '../components/AgentCoachPanel';
import { BOARD_THEMES, ChessBoard } from '../components/ChessBoard';
import { MobileBottomSheet } from '../components/MobileBottomSheet';
import { PlayerBar } from '../components/PlayerBar';
import { useGameVault } from '../context/GameVaultContext';
import { STARTER_PUZZLES } from '../data/starterPuzzles';
import { getMaterialState } from '../engine/pgnUtils';
import {
  getPuzzleThemeLabel,
  minePuzzlesFromGame,
  verifyAndBuildPuzzleFromPosition,
} from '../engine/puzzleGenerator';
import { StockfishEngine } from '../engine/uciWorker';
import {
  deletePuzzleAsync,
  fetchSavedPuzzles,
  loadLocalPuzzles,
  upsertPuzzlesAsync,
} from '../storage/puzzleVault';
import type {
  BoardThemeId,
  ChessPuzzle,
  PieceColor,
  PieceType,
  StorageMode,
} from '../types/chess';
import { buildForkPlayUrl, buildGameReviewUrl } from '../utils/gameRoutes';
import { soundManager } from '../utils/sound';

type PuzzleFilter =
  | 'all'
  | 'beginner'
  | 'unsolved'
  | 'review'
  | 'mine'
  | 'classics'
  | 'mates'
  | 'tactics';

function mergePuzzles(saved: ChessPuzzle[]): ChessPuzzle[] {
  const byId = new Map<string, ChessPuzzle>();
  for (const s of saved) {
    byId.set(s.id, s);
  }
  const merged: ChessPuzzle[] = [];
  const seen = new Set<string>();

  for (const s of saved) {
    if (!s.isBuiltin) {
      merged.push(s);
      seen.add(s.id);
    }
  }
  for (const b of STARTER_PUZZLES) {
    const override = byId.get(b.id);
    merged.push(
      override
        ? {
            ...b,
            status: override.status,
            attempts: override.attempts,
            lastAttemptAt: override.lastAttemptAt,
          }
        : b,
    );
    seen.add(b.id);
  }
  for (const s of saved) {
    if (!seen.has(s.id)) {
      merged.push(s);
    }
  }
  return merged;
}

export const PuzzlesPage: React.FC = () => {
  const {
    userHandle,
    savedGames,
    boardTheme,
    setBoardTheme,
  } = useGameVault();

  const [savedPuzzles, setSavedPuzzles] = useState<ChessPuzzle[]>(() =>
    loadLocalPuzzles(),
  );
  const [storageMode, setStorageMode] = useState<StorageMode>('disk');
  const [selectedId, setSelectedId] = useState<string>(STARTER_PUZZLES[0].id);
  const [filter, setFilter] = useState<PuzzleFilter>('all');

  // Interactive puzzle playback state
  const [boardFen, setBoardFen] = useState<string>(STARTER_PUZZLES[0].fen);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [solveState, setSolveState] = useState<
    'ready' | 'wrong' | 'opponent_turn' | 'solved' | 'revealed'
  >('ready');
  const [wrongSan, setWrongSan] = useState<string | null>(null);
  const [showPieceHint, setShowPieceHint] = useState(false);
  const [flipped, setFlipped] = useState<boolean>(
    STARTER_PUZZLES[0].solverColor === 'b',
  );
  const [streak, setStreak] = useState<number>(0);

  // Batch mining state
  const [mineGameCount, setMineGameCount] = useState<number>(5);
  const [isMining, setIsMining] = useState(false);
  const [mineStatus, setMineStatus] = useState<string | null>(null);
  const [mineProgress, setMineProgress] = useState<{
    gameIdx: number;
    totalGames: number;
    scanStep: number;
    scanTotal: number;
    foundCount: number;
  } | null>(null);

  const mineAbortRef = useRef<AbortController | null>(null);
  const oppReplyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Custom FEN puzzle creator state
  const [showFenCreator, setShowFenCreator] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [customFenInput, setCustomFenInput] = useState('');
  const [isVerifyingFen, setIsVerifyingFen] = useState(false);
  const [fenCreatorError, setFenCreatorError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Tactical Puzzles — KnightLens';
    let active = true;
    fetchSavedPuzzles().then((res) => {
      if (!active) return;
      setSavedPuzzles(res.puzzles);
      setStorageMode(res.storageMode);
      if (res.puzzles.length > 0 && !res.puzzles[0].isBuiltin) {
        setSelectedId(res.puzzles[0].id);
      }
    });
    return () => {
      active = false;
      mineAbortRef.current?.abort();
      if (oppReplyTimerRef.current) clearTimeout(oppReplyTimerRef.current);
    };
  }, []);

  const allPuzzles = useMemo(
    () => mergePuzzles(savedPuzzles),
    [savedPuzzles],
  );

  const activePuzzle = useMemo(
    () =>
      allPuzzles.find((p) => p.id === selectedId) ??
      allPuzzles[0] ??
      STARTER_PUZZLES[0],
    [allPuzzles, selectedId],
  );

  const loadPuzzleBoard = useCallback((p: ChessPuzzle) => {
    if (oppReplyTimerRef.current) {
      clearTimeout(oppReplyTimerRef.current);
      oppReplyTimerRef.current = null;
    }
    setBoardFen(p.fen);
    setStepIndex(0);
    setLastMove(
      p.setupMoveUci && p.setupMoveUci.length >= 4
        ? {
            from: p.setupMoveUci.slice(0, 2),
            to: p.setupMoveUci.slice(2, 4),
          }
        : null,
    );
    setSolveState('ready');
    setWrongSan(null);
    setShowPieceHint(false);
    setFlipped(p.solverColor === 'b');
  }, []);

  // Sync board whenever active puzzle changes ID
  const loadedPuzzleIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activePuzzle && loadedPuzzleIdRef.current !== activePuzzle.id) {
      loadedPuzzleIdRef.current = activePuzzle.id;
      loadPuzzleBoard(activePuzzle);
    }
  }, [activePuzzle, loadPuzzleBoard]);

  const persistPuzzleResult = useCallback(
    async (
      puzzle: ChessPuzzle,
      nextStatus: ChessPuzzle['status'],
    ) => {
      const updated: ChessPuzzle = {
        ...puzzle,
        status:
          puzzle.status === 'solved' && nextStatus !== 'solved'
            ? 'solved'
            : nextStatus,
        attempts: (puzzle.attempts || 0) + 1,
        lastAttemptAt: new Date().toISOString(),
      };
      const res = await upsertPuzzlesAsync([updated]);
      setSavedPuzzles(res.puzzles);
      setStorageMode(res.storageMode);
    },
    [],
  );

  const handleUserMove = useCallback(
    (from: string, to: string, promotion?: PieceType): boolean => {
      if (
        solveState === 'opponent_turn' ||
        solveState === 'solved' ||
        solveState === 'revealed'
      ) {
        return false;
      }

      const expectedUci = activePuzzle.solutionUci[stepIndex];
      if (!expectedUci) return false;

      const chess = new Chess(boardFen);
      if (chess.turn() !== activePuzzle.solverColor) return false;

      let played: ReturnType<Chess['move']>;
      try {
        played = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!played) return false;

      const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
      const isLastSolverStep = stepIndex >= activePuzzle.solutionUci.length - 1;
      const isMateDeliveringFinish = isLastSolverStep && chess.isCheckmate();
      const matchesSolution =
        playedUci === expectedUci || isMateDeliveringFinish;

      if (!matchesSolution) {
        soundManager.play('error');
        setWrongSan(played.san);
        setSolveState('wrong');
        setStreak(0);
        void persistPuzzleResult(activePuzzle, 'failed');
        return false;
      }

      setWrongSan(null);
      setShowPieceHint(false);
      setBoardFen(chess.fen());
      setLastMove({ from: played.from, to: played.to });

      const afterPlayerStep = stepIndex + 1;

      if (afterPlayerStep >= activePuzzle.solutionUci.length || chess.isCheckmate()) {
        soundManager.play(chess.isCheckmate() ? 'gameEnd' : 'success');
        setStepIndex(activePuzzle.solutionUci.length);
        setSolveState('solved');
        setStreak((s) => s + 1);
        void persistPuzzleResult(activePuzzle, 'solved');
        return true;
      }

      if (chess.inCheck()) soundManager.play('check');
      else if (played.captured) soundManager.play('capture');
      else soundManager.play('move');

      // Queue opponent's forced reply
      const oppUci = activePuzzle.solutionUci[afterPlayerStep];
      setStepIndex(afterPlayerStep);
      setSolveState('opponent_turn');

      oppReplyTimerRef.current = setTimeout(() => {
        if (!oppUci || oppUci.length < 4) return;
        const replyChess = new Chess(chess.fen());
        try {
          const replyMove = replyChess.move({
            from: oppUci.slice(0, 2),
            to: oppUci.slice(2, 4),
            promotion: oppUci.length > 4 ? oppUci[4] : undefined,
          });
          if (!replyMove) return;

          if (replyChess.inCheck()) soundManager.play('check');
          else if (replyMove.captured) soundManager.play('capture');
          else soundManager.play('move');

          setBoardFen(replyChess.fen());
          setLastMove({ from: replyMove.from, to: replyMove.to });
          setStepIndex(afterPlayerStep + 1);
          setSolveState('ready');
        } catch {
          setSolveState('ready');
        }
      }, 360);

      return true;
    },
    [activePuzzle, boardFen, persistPuzzleResult, solveState, stepIndex],
  );

  const handleShowSolution = () => {
    if (oppReplyTimerRef.current) {
      clearTimeout(oppReplyTimerRef.current);
      oppReplyTimerRef.current = null;
    }
    const chess = new Chess(activePuzzle.fen);
    let last: { from: string; to: string } | null = null;
    for (const uci of activePuzzle.solutionUci) {
      if (uci.length < 4) break;
      try {
        const m = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!m) break;
        last = { from: m.from, to: m.to };
      } catch {
        break;
      }
    }
    setBoardFen(chess.fen());
    if (last) setLastMove(last);
    setStepIndex(activePuzzle.solutionUci.length);
    setSolveState('revealed');
    setWrongSan(null);
    setShowPieceHint(false);
    if (activePuzzle.status !== 'solved') {
      setStreak(0);
      void persistPuzzleResult(activePuzzle, 'failed');
    }
  };

  const filteredPuzzles = useMemo(() => {
    return allPuzzles.filter((p) => {
      if (filter === 'beginner') return p.rating <= 850;
      if (filter === 'unsolved') return p.status !== 'solved';
      if (filter === 'review') {
        return p.status === 'failed' || p.status === 'unsolved';
      }
      if (filter === 'mine') return !p.isBuiltin;
      if (filter === 'classics') return Boolean(p.isBuiltin);
      if (filter === 'mates') {
        return (
          p.themes.includes('mate_in_1') ||
          p.themes.includes('mate_in_2') ||
          p.themes.includes('mate_in_3')
        );
      }
      if (filter === 'tactics') {
        return (
          !p.themes.includes('mate_in_1') &&
          !p.themes.includes('mate_in_2') &&
          !p.themes.includes('mate_in_3')
        );
      }
      return true;
    });
  }, [allPuzzles, filter]);

  const handleNextPuzzle = useCallback(() => {
    const list = filteredPuzzles.length > 0 ? filteredPuzzles : allPuzzles;
    const curIdx = list.findIndex((p) => p.id === activePuzzle.id);
    const next = list[(curIdx + 1) % list.length];
    if (next) {
      setSelectedId(next.id);
      loadedPuzzleIdRef.current = next.id;
      loadPuzzleBoard(next);
    }
  }, [activePuzzle.id, allPuzzles, filteredPuzzles, loadPuzzleBoard]);

  // Keyboard shortcuts on puzzle solver (h: Piece Hint, n: Next, r: Retry, f: Flip)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      if (key === 'h') {
        if (solveState !== 'solved' && solveState !== 'revealed') {
          setShowPieceHint(true);
        }
      } else if (key === 'n') {
        e.preventDefault();
        handleNextPuzzle();
      } else if (key === 'r') {
        e.preventDefault();
        loadPuzzleBoard(activePuzzle);
      } else if (key === 'f') {
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePuzzle, handleNextPuzzle, loadPuzzleBoard, solveState]);

  const handleCreatePuzzleFromFen = async (e: React.FormEvent) => {
    e.preventDefault();
    const fen = customFenInput.trim();
    if (!fen || isVerifyingFen) return;

    try {
      const c = new Chess(fen);
      if (c.isGameOver()) {
        setFenCreatorError('That FEN position is already game over.');
        return;
      }
    } catch {
      setFenCreatorError('Invalid FEN string. Please paste a full valid FEN.');
      return;
    }

    setFenCreatorError(null);
    setIsVerifyingFen(true);
    const engine = new StockfishEngine();
    try {
      const created = await verifyAndBuildPuzzleFromPosition(engine, {
        fen,
        sourceGameId: 'custom-fen',
        depth: 12,
        minWinGap: 12,
      });
      if (!created) {
        setFenCreatorError(
          'No unique winning tactic found here (top two moves have similar evaluation, or position is equal/losing).',
        );
        return;
      }
      const res = await upsertPuzzlesAsync([created]);
      setSavedPuzzles(res.puzzles);
      setStorageMode(res.storageMode);
      setSelectedId(created.id);
      loadedPuzzleIdRef.current = created.id;
      loadPuzzleBoard(created);
      setShowFenCreator(false);
      setCustomFenInput('');
      setMineStatus(`Created verified puzzle "${created.title}" from position.`);
    } catch (err) {
      setFenCreatorError(
        err instanceof Error ? err.message : 'Position verification failed.',
      );
    } finally {
      engine.terminate();
      setIsVerifyingFen(false);
    }
  };

  const handleMineArchive = async () => {
    const candidates = savedGames
      .filter((g) => g.source !== 'fork' && g.totalPlies >= 12)
      .slice(0, mineGameCount);
    if (candidates.length === 0) {
      setMineStatus(
        'No saved archive games found yet. Sync Chess.com or Lichess in Import first!',
      );
      return;
    }

    mineAbortRef.current?.abort();
    const controller = new AbortController();
    mineAbortRef.current = controller;
    const engine = new StockfishEngine();

    setIsMining(true);
    setMineStatus(null);
    let totalFound = 0;
    const newlyFound: ChessPuzzle[] = [];

    try {
      for (let i = 0; i < candidates.length; i++) {
        if (controller.signal.aborted) break;
        const game = candidates[i];
        const priorityPlies =
          game.weaknessSignals?.examples.map((e) => e.ply) ?? [];

        setMineProgress({
          gameIdx: i + 1,
          totalGames: candidates.length,
          scanStep: 0,
          scanTotal: 1,
          foundCount: totalFound,
        });

        const mined = await minePuzzlesFromGame(engine, game.pgn, {
          gameId: game.id,
          userColor: game.userColor,
          maxPuzzles: 2,
          priorityPlies,
          depth: 10,
          signal: controller.signal,
          onScanStep: (scanStep, scanTotal) => {
            setMineProgress({
              gameIdx: i + 1,
              totalGames: candidates.length,
              scanStep,
              scanTotal,
              foundCount: totalFound,
            });
          },
        });

        if (mined.length > 0) {
          totalFound += mined.length;
          newlyFound.push(...mined);
        }
      }

      if (!controller.signal.aborted) {
        if (newlyFound.length > 0) {
          const res = await upsertPuzzlesAsync(newlyFound);
          setSavedPuzzles(res.puzzles);
          setStorageMode(res.storageMode);
          setSelectedId(newlyFound[0].id);
          loadedPuzzleIdRef.current = newlyFound[0].id;
          loadPuzzleBoard(newlyFound[0]);
          setMineStatus(
            `Created ${newlyFound.length} verified puzzle${newlyFound.length === 1 ? '' : 's'} from ${candidates.length} games.`,
          );
        } else {
          setMineStatus(
            `Scanned ${candidates.length} games — no forced single-best-move puzzles stood out. Try increasing the game count or using "Make Puzzle" directly inside Game Review.`,
          );
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setMineStatus(
          err instanceof Error ? err.message : 'Puzzle mining stopped.',
        );
      }
    } finally {
      engine.terminate();
      mineAbortRef.current = null;
      setIsMining(false);
      setMineProgress(null);
    }
  };

  const handleDeleteCustomPuzzle = async (id: string) => {
    const next = await deletePuzzleAsync(id);
    setSavedPuzzles(next);
    if (selectedId === id) {
      setSelectedId(STARTER_PUZZLES[0].id);
    }
  };

  const solvedCount = useMemo(
    () => allPuzzles.filter((p) => p.status === 'solved').length,
    [allPuzzles],
  );
  const customCount = useMemo(
    () => allPuzzles.filter((p) => !p.isBuiltin).length,
    [allPuzzles],
  );

  const hintOriginSquare = useMemo(() => {
    if (!showPieceHint || solveState === 'solved' || solveState === 'revealed') {
      return null;
    }
    const nextUci = activePuzzle.solutionUci[stepIndex];
    if (!nextUci || nextUci.length < 4) return null;
    return nextUci.slice(0, 2);
  }, [activePuzzle.solutionUci, showPieceHint, solveState, stepIndex]);

  const material = useMemo(() => getMaterialState(boardFen), [boardFen]);
  const boardTurn = useMemo(
    () => (boardFen.split(' ')[1] === 'b' ? 'b' : 'w') as PieceColor,
    [boardFen],
  );

  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';

  const getPuzzlePlayerProps = (color: PieceColor) => {
    const isSolver = color === activePuzzle.solverColor;
    return {
      name: isSolver
        ? userHandle || (color === 'w' ? 'White (You)' : 'Black (You)')
        : activePuzzle.opponentName || (color === 'w' ? 'White' : 'Black'),
      elo: isSolver ? `${activePuzzle.rating}` : undefined,
      color,
      isUser: isSolver,
      isActiveTurn:
        boardTurn === color &&
        solveState !== 'solved' &&
        solveState !== 'revealed',
      capturedPieces:
        color === 'w' ? material.capturedByWhite : material.capturedByBlack,
      materialAdvantage:
        color === 'w'
          ? Math.max(0, material.whiteAdvantage)
          : Math.max(0, -material.whiteAdvantage),
    };
  };

  const forkPuzzleUrl = useMemo(
    () =>
      buildForkPlayUrl({
        fen: activePuzzle.fen,
        side: activePuzzle.solverColor,
        opponentName: activePuzzle.opponentName || undefined,
      }),
    [activePuzzle.fen, activePuzzle.opponentName, activePuzzle.solverColor],
  );

  return (
    <main className="max-w-[1160px] w-full mx-auto px-2 sm:px-6 lg:px-8 py-2 lg:py-8 space-y-2.5 lg:space-y-5">
      {/* Compact Mobile Puzzle Bar */}
      <div className="lg:hidden border-b border-[#ede6d6]/[0.09] pb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#c9964a]">
            <span>
              {solvedCount}/{allPuzzles.length} Solved
            </span>
            {streak > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[#d18a3b]">
                <Flame className="w-3 h-3" />
                {streak}
              </span>
            )}
          </div>
          <div className="text-[14px] font-serif font-medium text-[#ede6d6] truncate">
            {activePuzzle.title}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Flip board"
            className="inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-[#a89f91] cursor-pointer"
          >
            <FlipVertical2 className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMobileTools(true)}
            className="inline-flex items-center gap-1.5 h-11 px-3 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#c9964a]" />
            <span>Tools</span>
          </button>
        </div>
      </div>

      {/* Desktop Open Editorial Header */}
      <header className="hidden lg:flex border-b border-[#ede6d6]/[0.09] pb-5 flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
            <span>{solvedCount}/{allPuzzles.length} SOLVED</span>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1 text-[#d18a3b]">
                <Flame className="w-3 h-3" />
                STREAK {streak}
              </span>
            )}
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6]">
            Tactical Puzzles
          </h1>
          <p className="text-xs text-[#a89f91]">
            {customCount} from your games + {STARTER_PUZZLES.length} curated puzzles ·{' '}
            {storageMode === 'disk'
              ? 'Saved on your device'
              : storageMode === 'indexedDB'
                ? 'Saved offline in app vault'
                : 'Saved in your browser'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Games to scan"
            disabled={isMining}
            value={mineGameCount}
            onChange={(e) => setMineGameCount(Number(e.target.value))}
            className="px-2.5 py-2 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] cursor-pointer"
          >
            <option value={3}>Last 3 games</option>
            <option value={5}>Last 5 games</option>
            <option value={10}>Last 10 games</option>
          </select>

          {isMining ? (
            <button
              type="button"
              onClick={() => mineAbortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#c85a4a]/20 hover:bg-[#c85a4a]/30 border border-[#c85a4a]/35 text-xs font-medium text-[#e79d92] cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={handleMineArchive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer transition"
            >
              <Cpu className="w-3.5 h-3.5" />
              From My Games
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowFenCreator((prev) => !prev);
              setFenCreatorError(null);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
              showFenCreator
                ? 'bg-[#c9964a]/15 border-[#c9964a]/45 text-[#ede6d6]'
                : 'bg-[#161311] border-[#ede6d6]/[0.1] text-[#a89f91] hover:text-[#ede6d6]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Custom Position
          </button>

          <select
            aria-label="Board theme"
            value={boardTheme}
            onChange={(e) => setBoardTheme(e.target.value as BoardThemeId)}
            className="px-2.5 py-2 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] cursor-pointer"
          >
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
              <option key={id} value={id}>
                {BOARD_THEMES[id].name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {showFenCreator && (
        <form
          onSubmit={handleCreatePuzzleFromFen}
          className="bg-[#161311] rounded-md border border-[#c9964a]/35 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#ede6d6]">
              Create Puzzle from Custom Position (FEN)
            </span>
            <button
              type="button"
              onClick={() => setShowFenCreator(false)}
              className="text-xs text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customFenInput}
              onChange={(e) => setCustomFenInput(e.target.value)}
              placeholder="Paste FEN position..."
              className="flex-1 min-h-[44px] lg:min-h-0 px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base lg:text-xs font-mono text-[#ede6d6] focus:outline-none focus:border-[#c9964a]"
            />
            <button
              type="submit"
              disabled={!customFenInput.trim() || isVerifyingFen}
              className="min-h-[44px] lg:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-45 text-xs font-semibold text-[#14110e] cursor-pointer transition shrink-0"
            >
              {isVerifyingFen ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <Cpu className="w-3.5 h-3.5" />
                  Verify &amp; Create
                </>
              )}
            </button>
          </div>
          {fenCreatorError && (
            <p className="text-xs text-[#e79d92]">{fenCreatorError}</p>
          )}
        </form>
      )}

      {mineProgress && (
        <div className="bg-[#161311] rounded-md border border-[#c9964a]/35 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#ede6d6]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a]" />
              Scanning game {mineProgress.gameIdx}/{mineProgress.totalGames} · found{' '}
              {mineProgress.foundCount} so far
            </span>
            <span className="font-mono tabular-nums text-[#a89f91]">
              {mineProgress.scanStep}/{mineProgress.scanTotal}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#25201b] overflow-hidden">
            <div
              className="h-full bg-[#c9964a] transition-all duration-200"
              style={{
                width: `${Math.round(
                  ((mineProgress.gameIdx -
                    1 +
                    mineProgress.scanStep / Math.max(mineProgress.scanTotal, 1)) /
                    Math.max(mineProgress.totalGames, 1)) *
                    100,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {mineStatus && (
        <div className="bg-[#161311] border border-[#c9964a]/35 text-[#ede6d6] rounded-[4px] px-4 py-2.5 text-xs">
          {mineStatus}
        </div>
      )}

      {/* Main 2-Column Solver Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_410px] xl:grid-cols-[minmax(0,1fr)_440px] gap-6 items-start">
        {/* Left Column: Board */}
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[580px] flex flex-col">
            <PlayerBar {...getPuzzlePlayerProps(topColor)} />

            <ChessBoard
              fen={boardFen}
              flipped={flipped}
              theme={boardTheme}
              lastMove={lastMove}
              hintSquare={hintOriginSquare}
              interactive={
                solveState === 'ready' || solveState === 'wrong'
              }
              onUserMove={handleUserMove}
            />

            <PlayerBar {...getPuzzlePlayerProps(bottomColor)} />
          </div>

          {/* Mobile Above-the-Fold Puzzle Feedback & Quick Actions */}
          <section
            aria-label="Puzzle status and controls"
            className="lg:hidden w-full max-w-[580px] mt-1.5 rounded-[5px] bg-[#161311] border border-[#ede6d6]/[0.09] px-3 py-2.5 space-y-2"
          >
            {solveState === 'solved' ? (
              <div className="flex items-start gap-2 rounded-[4px] bg-[#7fa36b]/15 border border-[#7fa36b]/35 px-2.5 py-2 text-xs text-[#c5d9b8]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#7fa36b]" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#ede6d6]">Puzzle Solved!</div>
                  <div className="text-[#a89f91] line-clamp-2">
                    {activePuzzle.explanation ||
                      `Solution: ${activePuzzle.solutionSan.join(' ')}`}
                  </div>
                </div>
              </div>
            ) : solveState === 'wrong' ? (
              <div className="flex items-center gap-2 rounded-[4px] bg-[#c85a4a]/15 border border-[#c85a4a]/35 px-2.5 py-2 text-xs text-[#e79d92]">
                <XCircle className="w-4 h-4 shrink-0 text-[#c85a4a]" />
                <span>
                  <strong className="font-mono">{wrongSan}</strong> isn&apos;t best — try again
                </span>
              </div>
            ) : solveState === 'opponent_turn' ? (
              <div className="flex items-center gap-2 rounded-[4px] bg-[#c9964a]/15 border border-[#c9964a]/35 px-2.5 py-2 text-xs text-[#ede6d6]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a] shrink-0" />
                <span>Good move! Playing opponent reply...</span>
              </div>
            ) : solveState === 'revealed' ? (
              <div className="rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.09] px-2.5 py-2 text-xs text-[#ede6d6]">
                <span className="font-semibold">Solution: </span>
                <code className="font-mono text-[#c9964a]">
                  {activePuzzle.solutionSan.join(' ')}
                </code>
              </div>
            ) : showPieceHint ? (
              <div className="rounded-[4px] bg-[#d18a3b]/15 border border-[#d18a3b]/35 px-2.5 py-2 text-xs text-[#e8b474]">
                {activePuzzle.hintText} (Highlighted on board)
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#ede6d6]">
                  {activePuzzle.solverColor === 'w' ? 'White' : 'Black'} to move
                  <span className="text-[#a89f91] font-normal ml-1.5">
                    · {Math.ceil(activePuzzle.solutionUci.length / 2)} move
                    {Math.ceil(activePuzzle.solutionUci.length / 2) > 1 ? 's' : ''} to solve
                  </span>
                </span>
                <span className="font-mono text-[10.5px] text-[#c9964a] shrink-0">
                  Rating {activePuzzle.rating}
                </span>
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={solveState === 'solved' || solveState === 'revealed'}
                onClick={() => setShowPieceHint(true)}
                className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-40 text-xs font-medium text-[#c9964a] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Hint</span>
              </button>
              <button
                type="button"
                disabled={solveState === 'solved' || solveState === 'revealed'}
                onClick={handleShowSolution}
                className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-40 text-xs font-medium text-[#a89f91] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Solve</span>
              </button>
              <button
                type="button"
                onClick={() => loadPuzzleBoard(activePuzzle)}
                className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={handleNextPuzzle}
                className="min-h-[44px] rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          <div className="hidden lg:flex w-full max-w-[580px] mt-1 items-center justify-between gap-2 bg-[#161311] rounded-[4px] border border-[#ede6d6]/[0.09] px-3 py-2">
            <div className="text-xs font-semibold text-[#ede6d6]">
              {activePuzzle.solverColor === 'w' ? 'White' : 'Black'} to move
              <span className="text-[#a89f91] font-normal ml-2">
                {Math.ceil(activePuzzle.solutionUci.length / 2)} move
                {Math.ceil(activePuzzle.solutionUci.length / 2) > 1 ? 's' : ''}{' '}
                to solve
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                title="Flip board (F)"
                className="p-1.5 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
              <Link
                to={forkPuzzleUrl}
                title="Practice this position against the computer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#c9964a]/35 text-xs font-medium text-[#c9964a]"
              >
                <GitFork className="w-3.5 h-3.5" />
                Practice
              </Link>
            </div>
          </div>
          <p className="hidden lg:block font-mono text-[10.5px] text-[#756c60] text-center mt-2">
            Shortcuts: H hint · R retry · N next · F flip
          </p>
        </div>

        {/* Right Column: Controls, Coach, Library */}
        <aside className="space-y-4">
          {/* Active Puzzle Control Card */}
          <div className="hidden lg:block bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-[#12100e] border border-[#ede6d6]/[0.09] font-mono text-[10px] uppercase text-[#c9964a] tabular-nums">
                    Rating {activePuzzle.rating}
                  </span>
                  {activePuzzle.themes.slice(0, 3).map((t) => (
                    <span
                      key={t}
                      className="px-1.5 py-0.5 rounded-[3px] bg-[#1c1815] text-[10px] font-medium text-[#a89f91]"
                    >
                      {getPuzzleThemeLabel(t)}
                    </span>
                  ))}
                </div>
                <h2 className="font-serif text-lg font-medium text-[#ede6d6] mt-1.5">
                  {activePuzzle.title}
                </h2>
              </div>

              {activePuzzle.sourceGameId && (
                <Link
                  to={buildGameReviewUrl(activePuzzle.sourceGameId, {
                    ply: activePuzzle.sourceMovePly,
                  })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] text-[11px] font-medium text-[#a89f91] hover:text-[#ede6d6] shrink-0"
                >
                  Game
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>

            {solveState === 'solved' && (
              <div className="flex items-start gap-2 p-2.5 rounded-[4px] bg-[#7fa36b]/15 border border-[#7fa36b]/35 text-xs text-[#c5d9b8]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#7fa36b]" />
                <div>
                  <div className="font-semibold text-[#ede6d6]">Puzzle Solved</div>
                  <div className="text-[#a89f91] mt-0.5">
                    {activePuzzle.explanation ||
                      `Solution: ${activePuzzle.solutionSan.join(' ')}`}
                  </div>
                </div>
              </div>
            )}

            {solveState === 'wrong' && (
              <div className="flex items-center gap-2 p-2.5 rounded-[4px] bg-[#c85a4a]/15 border border-[#c85a4a]/35 text-xs text-[#e79d92]">
                <XCircle className="w-4 h-4 shrink-0 text-[#c85a4a]" />
                <span>
                  <strong className="font-mono">{wrongSan}</strong> isn&apos;t the best move. Try again or ask Coach for a no-spoiler hint.
                </span>
              </div>
            )}

            {solveState === 'opponent_turn' && (
              <div className="flex items-center gap-2 p-2.5 rounded-[4px] bg-[#c9964a]/15 border border-[#c9964a]/35 text-xs text-[#ede6d6]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a]" />
                Good move! Playing opponent reply...
              </div>
            )}

            {solveState === 'revealed' && (
              <div className="p-2.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.09] text-xs text-[#ede6d6]">
                <span className="font-semibold">Solution: </span>
                <code className="font-mono text-[#c9964a]">
                  {activePuzzle.solutionSan.join(' ')}
                </code>
                {activePuzzle.explanation && (
                  <p className="text-[#a89f91] mt-1">{activePuzzle.explanation}</p>
                )}
              </div>
            )}

            {showPieceHint && solveState !== 'solved' && solveState !== 'revealed' && (
              <div className="p-2.5 rounded-[4px] bg-[#d18a3b]/15 border border-[#d18a3b]/35 text-xs text-[#e8b474]">
                {activePuzzle.hintText} (Piece highlighted on board!)
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {solveState !== 'solved' && solveState !== 'revealed' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowPieceHint(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#c9964a] cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Piece Hint
                  </button>
                  <button
                    type="button"
                    onClick={handleShowSolution}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Show Solution
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => loadPuzzleBoard(activePuzzle)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>

              <button
                type="button"
                onClick={handleNextPuzzle}
                className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer"
              >
                Next Puzzle
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Embedded Puzzle Coach */}
          <AgentCoachPanel
            context={{
              mode: 'puzzle',
              fen: boardFen,
              puzzle: activePuzzle,
              puzzleSolved:
                solveState === 'solved' ||
                solveState === 'revealed' ||
                activePuzzle.status === 'solved',
              userColor: activePuzzle.solverColor,
            }}
            contextKey={`${activePuzzle.id}:${solveState}`}
            compact
          />

          {/* Puzzle Library */}
          <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#14110e] border-b border-[#ede6d6]/[0.08] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#ede6d6]">
                <span>Puzzle Library</span>
                <span className="font-mono text-[11px] text-[#756c60]">
                  {filteredPuzzles.length}
                </span>
              </div>

              <div className="flex flex-nowrap lg:flex-wrap overflow-x-auto no-scrollbar gap-1.5 lg:gap-1 border-t border-[#ede6d6]/[0.05] pt-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'beginner', label: 'Beginner' },
                    { id: 'unsolved', label: 'Unsolved' },
                    { id: 'review', label: 'Needs Review' },
                    { id: 'mine', label: 'My Games' },
                    { id: 'classics', label: 'Classics' },
                    { id: 'mates', label: 'Mates' },
                    { id: 'tactics', label: 'Tactics' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`shrink-0 whitespace-nowrap min-h-[40px] lg:min-h-0 px-2.5 lg:px-2 py-2 lg:py-1 text-xs lg:text-[10.5px] font-medium cursor-pointer transition border-b-2 ${
                      filter === f.id
                        ? 'border-[#c9964a] text-[#ede6d6]'
                        : 'border-transparent text-[#756c60] hover:text-[#a89f91]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:max-h-[250px] lg:overflow-y-auto divide-y divide-[#ede6d6]/[0.05]">
              {filteredPuzzles.length === 0 ? (
                <div className="p-5 text-center text-xs text-[#756c60]">
                  No puzzles match this filter yet.
                </div>
              ) : (
                filteredPuzzles.map((p) => {
                  const isActive = p.id === activePuzzle.id;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition ${
                        isActive ? 'bg-[#25201b]' : 'hover:bg-[#1c1815]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(p.id);
                          loadedPuzzleIdRef.current = p.id;
                          loadPuzzleBoard(p);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              p.status === 'solved'
                                ? 'bg-[#7fa36b]'
                                : p.status === 'failed'
                                  ? 'bg-[#c85a4a]'
                                  : 'bg-[#756c60]'
                            }`}
                          />
                          <span className="text-xs font-medium text-[#ede6d6] truncate">
                            {p.title}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-[#756c60] mt-0.5 pl-3.5 truncate">
                          {p.solverColor === 'w' ? 'White' : 'Black'} ·{' '}
                          {p.rating} ·{' '}
                          {p.isBuiltin ? 'Classic' : 'From Archive'}
                        </div>
                      </button>

                      {!p.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomPuzzle(p.id)}
                          title="Delete custom puzzle"
                          aria-label={`Delete ${p.title}`}
                          className="w-11 h-11 lg:w-auto lg:h-auto lg:p-1.5 flex items-center justify-center rounded-[3px] text-[#756c60] hover:text-[#c85a4a] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Puzzle Tools & Options Bottom Sheet */}
      <MobileBottomSheet
        open={showMobileTools}
        onClose={() => setShowMobileTools(false)}
        title="Puzzle Tools & Setup"
      >
        <div className="space-y-2">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Mine Tactical Puzzles from Games
          </span>
          <div className="flex items-center gap-2">
            <select
              aria-label="Games to scan"
              disabled={isMining}
              value={mineGameCount}
              onChange={(e) => setMineGameCount(Number(e.target.value))}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base font-medium text-[#ede6d6]"
            >
              <option value={3}>Last 3 games</option>
              <option value={5}>Last 5 games</option>
              <option value={10}>Last 10 games</option>
            </select>
            {isMining ? (
              <button
                type="button"
                onClick={() => {
                  mineAbortRef.current?.abort();
                  setShowMobileTools(false);
                }}
                className="min-h-[44px] px-4 rounded-[4px] bg-[#c85a4a]/20 border border-[#c85a4a]/40 text-xs font-medium text-[#e79d92] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handleMineArchive();
                  setShowMobileTools(false);
                }}
                className="min-h-[44px] px-4 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Cpu className="w-4 h-4" />
                Mine
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            void handleCreatePuzzleFromFen(e);
            setShowMobileTools(false);
          }}
          className="space-y-2 pt-2 border-t border-[#ede6d6]/[0.08]"
        >
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Create from Custom FEN
          </span>
          <input
            type="text"
            value={customFenInput}
            onChange={(e) => setCustomFenInput(e.target.value)}
            placeholder="Paste FEN position..."
            className="w-full min-h-[44px] px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base font-mono text-[#ede6d6] focus:outline-none focus:border-[#c9964a]"
          />
          {fenCreatorError && (
            <p className="text-xs text-[#e79d92]">{fenCreatorError}</p>
          )}
          <button
            type="submit"
            disabled={!customFenInput.trim() || isVerifyingFen}
            className="w-full min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#c9964a]/40 disabled:opacity-45 text-xs font-semibold text-[#c9964a] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Verify &amp; Create Puzzle</span>
          </button>
        </form>

        <div className="space-y-1.5 pt-2 border-t border-[#ede6d6]/[0.08]">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Board Style
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setBoardTheme(id)}
                className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-medium cursor-pointer ${
                  boardTheme === id
                    ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
                }`}
              >
                {BOARD_THEMES[id].name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#ede6d6]/[0.08]">
          <Link
            to={forkPuzzleUrl}
            onClick={() => setShowMobileTools(false)}
            className="min-h-[44px] rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] inline-flex items-center justify-center gap-1.5"
          >
            <GitFork className="w-4 h-4" />
            <span>Practice vs Bot</span>
          </Link>
          {activePuzzle.sourceGameId && (
            <Link
              to={buildGameReviewUrl(activePuzzle.sourceGameId, {
                ply: activePuzzle.sourceMovePly,
              })}
              onClick={() => setShowMobileTools(false)}
              className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Source Game</span>
            </Link>
          )}
        </div>
      </MobileBottomSheet>
    </main>
  );
};
