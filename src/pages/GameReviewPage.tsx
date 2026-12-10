import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FlipVertical2,
  List,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { lookupOpeningPrefix } from '../data/openings';
import { useGameVault } from '../context/GameVaultContext';
import { analyzeFullGame, type ReviewProgress } from '../engine/analyzer';
import { computeMachineTargetElo, pickMachineMove } from '../engine/botPlayer';
import { analyzeBoardThreats } from '../engine/chessHelpers';
import {
  exportAnnotatedPgn,
  formatTimeControl,
  getMaterialState,
  parseGamePgn,
} from '../engine/pgnUtils';
import { createPuzzleFromAnalyzedMove } from '../engine/puzzleGenerator';
import { StockfishEngine } from '../engine/uciWorker';
import { extractGameWeaknessSignals } from '../engine/weaknessAnalyzer';
import { resolveResultForUser } from '../storage/gameLibrary';
import { upsertPuzzlesAsync } from '../storage/puzzleVault';
import type {
  AnalyzedMove,
  BoardThemeId,
  EngineLine,
  EvalScore,
  GameReviewSummary,
  MoveClassification,
  PieceColor,
  PieceType,
  SkillLevel,
  StoredGameRecord,
} from '../types/chess';
import { AgentCoachPanel } from '../components/AgentCoachPanel';
import { BOARD_THEMES, ChessBoard } from '../components/ChessBoard';
import { ClassificationBadge } from '../components/ClassificationBadge';
import { EvalBar } from '../components/EvalBar';
import { MobileBottomSheet } from '../components/MobileBottomSheet';
import { PlayerBar } from '../components/PlayerBar';
import { evalToDisplay } from '../engine/classifier';
import { GameReviewTab } from '../components/GameReviewTab';
import { AnalysisTab } from '../components/AnalysisTab';
import type { RetryState } from '../components/CoachCard';
import {
  MachinePlayBanner,
  type MachinePromptState,
  type MachineSessionState,
} from '../components/MachinePlayBanner';
import { soundManager } from '../utils/sound';
import { getFenTurn, isFenGameOver } from '../utils/forkGame';
import { buildForkPlayUrl } from '../utils/gameRoutes';

type ReviewPanelTab = 'review' | 'analysis' | 'coach';

export const GameReviewPage: React.FC = () => {
  const { gameSlug = '' } = useParams<{ gameSlug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    userHandle,
    isLoadingGames,
    boardTheme,
    setBoardTheme,
    skillLevel,
    setSkillLevel,
    showThreats,
    toggleShowThreats,
    muted,
    toggleMute,
    setLastGameId,
    upsertGame,
    resolveGameBySlug,
  } = useGameVault();

  const resolved = useMemo(
    () => resolveGameBySlug(gameSlug),
    [gameSlug, resolveGameBySlug],
  );

  if (!resolved) {
    if (isLoadingGames) {
      return (
        <main className="max-w-[1160px] w-full mx-auto p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <Loader2 className="w-7 h-7 text-[#c9964a] animate-spin" />
          <p className="text-sm text-[#a89f91]">Loading game...</p>
        </main>
      );
    }

    return (
      <main className="max-w-[600px] w-full mx-auto p-6 mt-8 bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] text-center space-y-4">
        <h1 className="font-serif text-xl font-medium text-[#ede6d6]">
          Game Not Found
        </h1>
        <p className="text-sm text-[#a89f91]">
          No saved game matched URL{' '}
          <code className="font-mono text-[#ede6d6]">/game/{gameSlug}</code>.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link
            to="/games"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Browse Games
          </Link>
          <Link
            to="/import"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1]"
          >
            Import PGN
          </Link>
        </div>
      </main>
    );
  }

  return (
    <LoadedGameReview
      key={resolved.id}
      gameId={resolved.id}
      pgnSource={resolved.pgn}
      existingSource={resolved.record?.source}
      userHandle={userHandle}
      boardTheme={boardTheme}
      setBoardTheme={setBoardTheme}
      skillLevel={skillLevel}
      setSkillLevel={setSkillLevel}
      showThreats={showThreats}
      toggleShowThreats={toggleShowThreats}
      muted={muted}
      toggleMute={toggleMute}
      setLastGameId={setLastGameId}
      upsertGame={upsertGame}
      searchParams={searchParams}
      setSearchParams={setSearchParams}
    />
  );
};

interface LoadedGameReviewProps {
  gameId: string;
  pgnSource: string;
  existingSource?: StoredGameRecord['source'];
  userHandle: string;
  boardTheme: BoardThemeId;
  setBoardTheme: (theme: BoardThemeId) => void;
  skillLevel: SkillLevel;
  setSkillLevel: (level: SkillLevel) => void;
  showThreats: boolean;
  toggleShowThreats: () => void;
  muted: boolean;
  toggleMute: () => void;
  setLastGameId: (id: string) => void;
  upsertGame: ReturnType<typeof useGameVault>['upsertGame'];
  searchParams: URLSearchParams;
  setSearchParams: ReturnType<typeof useSearchParams>[1];
}

const LoadedGameReview: React.FC<LoadedGameReviewProps> = ({
  gameId,
  pgnSource,
  existingSource,
  userHandle,
  boardTheme,
  setBoardTheme,
  skillLevel,
  setSkillLevel,
  showThreats,
  toggleShowThreats,
  muted,
  toggleMute,
  setLastGameId,
  upsertGame,
  searchParams,
  setSearchParams,
}) => {
  const parsedGame = useMemo(() => parseGamePgn(pgnSource), [pgnSource]);

  const userColor: PieceColor | null = useMemo(() => {
    const target = userHandle.trim().toLowerCase();
    if (!target) return null;
    if (parsedGame.meta.white.toLowerCase() === target) return 'w';
    if (parsedGame.meta.black.toLowerCase() === target) return 'b';
    return null;
  }, [parsedGame.meta.black, parsedGame.meta.white, userHandle]);

  const initialPlyFromUrl = useMemo(() => {
    const raw = searchParams.get('ply');
    if (raw === null) return parsedGame.plies.length;
    const num = parseInt(raw, 10);
    if (!Number.isFinite(num)) return parsedGame.plies.length;
    return Math.max(0, Math.min(parsedGame.plies.length, num));
    // Only read initial URL ply on mount of this game key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  const initialTabFromUrl: ReviewPanelTab =
    searchParams.get('tab') === 'analysis'
      ? 'analysis'
      : searchParams.get('tab') === 'coach'
        ? 'coach'
        : 'review';

  const [engineDepth, setEngineDepth] = useState<number>(12);
  const [reviewRunId, setReviewRunId] = useState(0);
  const [flipped, setFlipped] = useState<boolean>(userColor === 'b');
  const [activeTab, setActiveTab] = useState<ReviewPanelTab>(initialTabFromUrl);
  const [currentPly, setCurrentPly] = useState<number>(initialPlyFromUrl);
  const [exploreFen, setExploreFen] = useState<string | null>(null);
  const [exploreLastMove, setExploreLastMove] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [summary, setSummary] = useState<GameReviewSummary | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(true);
  const [progress, setProgress] = useState<ReviewProgress | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [isLiveSearching, setIsLiveSearching] = useState(false);

  const [showBestMove, setShowBestMove] = useState(false);
  const [bestLineStep, setBestLineStep] = useState<number | null>(null);
  const [previewUciMove, setPreviewUciMove] = useState<string | null>(null);
  const [retryState, setRetryState] = useState<RetryState | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [copiedFen, setCopiedFen] = useState(false);
  const [isMakingPuzzle, setIsMakingPuzzle] = useState(false);
  const [puzzleNotice, setPuzzleNotice] = useState<string | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const reviewAsideRef = useRef<HTMLElement | null>(null);

  const [machinePrompt, setMachinePrompt] = useState<MachinePromptState | null>(
    null,
  );
  const [machineSession, setMachineSession] =
    useState<MachineSessionState | null>(null);

  const reviewEngineRef = useRef<StockfishEngine | null>(null);
  const liveEngineRef = useRef<StockfishEngine | null>(null);
  const botEngineRef = useRef<StockfishEngine | null>(null);
  const botAbortRef = useRef<AbortController | null>(null);

  // Sync document title & lastGameId
  useEffect(() => {
    setLastGameId(gameId);
    document.title = `${parsedGame.meta.white} vs ${parsedGame.meta.black} — KnightLens`;
  }, [gameId, parsedGame.meta.black, parsedGame.meta.white, setLastGameId]);

  // Sync currentPly & activeTab to URL query params cleanly (replace so Back exits the game)
  useEffect(() => {
    const next = new URLSearchParams();
    if (currentPly !== parsedGame.plies.length) {
      next.set('ply', String(currentPly));
    }
    if (activeTab !== 'review') {
      next.set('tab', activeTab);
    }
    const curStr = searchParams.toString();
    const nextStr = next.toString();
    if (curStr !== nextStr) {
      setSearchParams(next, { replace: true });
    }
  }, [
    activeTab,
    currentPly,
    parsedGame.plies.length,
    searchParams,
    setSearchParams,
  ]);

  // Respond when URL ply changes via external link on the same game
  const urlPlyParam = searchParams.get('ply');
  useEffect(() => {
    if (urlPlyParam === null) return;
    const num = parseInt(urlPlyParam, 10);
    if (
      Number.isFinite(num) &&
      num >= 0 &&
      num <= parsedGame.plies.length &&
      num !== currentPly &&
      !exploreFen &&
      !machineSession?.active
    ) {
      setCurrentPly(num);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlPlyParam]);

  useEffect(() => {
    setFlipped(userColor === 'b');
  }, [userColor]);

  // Auto-save game on open if player matches userHandle
  useEffect(() => {
    if (!userColor) return;
    const openingHit = lookupOpeningPrefix(
      parsedGame.plies.map((p) => p.san),
    );
    upsertGame({
      id: gameId,
      savedAt: new Date().toISOString(),
      pgn: pgnSource,
      meta: parsedGame.meta,
      userColor,
      userHandle: userHandle.trim(),
      resultForUser: resolveResultForUser(parsedGame.meta.result, userColor),
      openingEco: parsedGame.meta.eco || openingHit.eco || '',
      openingName:
        parsedGame.meta.opening || openingHit.name || 'Chess Opening',
      totalPlies: parsedGame.plies.length,
      source: existingSource,
    });
  }, [existingSource, gameId, parsedGame, pgnSource, upsertGame, userColor, userHandle]);

  // Run Stockfish Game Review for this game
  useEffect(() => {
    const controller = new AbortController();
    const engine = new StockfishEngine();
    reviewEngineRef.current = engine;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalyzedMoves([]);
    setSummary(null);
    setProgress({ completedPlies: 0, totalPlies: parsedGame.plies.length });

    analyzeFullGame(
      engine,
      parsedGame.initialFen,
      parsedGame.plies,
      parsedGame.meta,
      {
        depth: engineDepth,
        userColor,
        signal: controller.signal,
        onProgress: (prog, partial) => {
          setProgress(prog);
          setAnalyzedMoves(partial);
        },
      },
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setAnalyzedMoves(res.moves);
          setSummary(res.summary);
          setIsAnalyzing(false);

          if (userColor) {
            const openingHit = lookupOpeningPrefix(
              parsedGame.plies.map((p) => p.san),
            );
            const weaknessSignals = extractGameWeaknessSignals(
              gameId,
              res.moves,
              userColor,
              parsedGame.meta,
            );
            upsertGame(
              {
                id: gameId,
                savedAt: new Date().toISOString(),
                pgn: pgnSource,
                meta: parsedGame.meta,
                userColor,
                userHandle: userHandle.trim(),
                resultForUser: resolveResultForUser(
                  parsedGame.meta.result,
                  userColor,
                ),
                openingEco: parsedGame.meta.eco || openingHit.eco || '',
                openingName:
                  parsedGame.meta.opening || openingHit.name || 'Chess Opening',
                totalPlies: parsedGame.plies.length,
                reviewedDepth: engineDepth,
                userStats:
                  userColor === 'w' ? res.summary.white : res.summary.black,
                opponentStats:
                  userColor === 'w' ? res.summary.black : res.summary.white,
                weaknessSignals,
                source: existingSource,
              },
              { silent: true },
            );
          }
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setAnalysisError(
          err instanceof Error ? err.message : 'Stockfish analysis failed.',
        );
        setIsAnalyzing(false);
      });

    return () => {
      controller.abort();
      engine.terminate();
      reviewEngineRef.current = null;
    };
  }, [
    engineDepth,
    existingSource,
    gameId,
    parsedGame,
    pgnSource,
    reviewRunId,
    upsertGame,
    userColor,
    userHandle,
  ]);

  const gameFenAtPly = useMemo(() => {
    if (currentPly <= 0) return parsedGame.initialFen;
    return (
      parsedGame.plies[currentPly - 1]?.fenAfter ?? parsedGame.initialFen
    );
  }, [currentPly, parsedGame]);

  const activeFen = machineSession?.active
    ? machineSession.history[machineSession.history.length - 1]?.fenAfter ??
      machineSession.startFen
    : retryState?.active
      ? parsedGame.plies[retryState.ply - 1]?.fenBefore ?? gameFenAtPly
      : exploreFen ?? gameFenAtPly;

  // Live MultiPV search
  useEffect(() => {
    if (!liveEngineRef.current) {
      liveEngineRef.current = new StockfishEngine();
    }
    const engine = liveEngineRef.current;
    const controller = new AbortController();

    setIsLiveSearching(true);
    setLiveLines([]);

    const timer = setTimeout(() => {
      engine
        .evaluatePosition(activeFen, {
          depth: Math.max(engineDepth, 14),
          multiPv: 3,
          signal: controller.signal,
          onUpdate: (lines) => {
            if (!controller.signal.aborted) {
              setLiveLines(lines);
            }
          },
        })
        .then((lines) => {
          if (!controller.signal.aborted) {
            setLiveLines(lines);
            setIsLiveSearching(false);
          }
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setIsLiveSearching(false);
        });
    }, 80);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeFen, engineDepth]);

  useEffect(() => {
    return () => {
      liveEngineRef.current?.terminate();
      liveEngineRef.current = null;
      botAbortRef.current?.abort();
      botEngineRef.current?.terminate();
      botEngineRef.current = null;
    };
  }, []);

  const currentAnalyzedMove =
    currentPly > 0 ? analyzedMoves[currentPly - 1] ?? null : null;
  const currentParsedPly =
    currentPly > 0 ? parsedGame.plies[currentPly - 1] ?? null : null;

  const playSoundForPly = useCallback(
    (plyIndex: number) => {
      if (plyIndex <= 0) return;
      const ply = parsedGame.plies[plyIndex - 1];
      if (!ply) return;
      if (ply.isCheckmate) soundManager.play('gameEnd');
      else if (ply.isCheck) soundManager.play('check');
      else if (ply.flags.includes('k') || ply.flags.includes('q'))
        soundManager.play('castle');
      else if (ply.captured) soundManager.play('capture');
      else soundManager.play('move');
    },
    [parsedGame.plies],
  );

  const goToPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(parsedGame.plies.length, ply));
      botAbortRef.current?.abort();
      setMachinePrompt(null);
      setMachineSession(null);
      setExploreFen(null);
      setExploreLastMove(null);
      setBestLineStep(null);
      setRetryState(null);
      setPreviewUciMove(null);
      setCurrentPly(clamped);
      playSoundForPly(clamped);
    },
    [parsedGame.plies.length, playSoundForPly],
  );

  const handlePlayBestLineStep = useCallback(
    (stepIndex: number | null) => {
      if (
        stepIndex === null ||
        !currentAnalyzedMove ||
        currentAnalyzedMove.bestLineUci.length === 0
      ) {
        setBestLineStep(null);
        setExploreFen(null);
        setExploreLastMove(null);
        return;
      }

      const clampedStep = Math.max(
        0,
        Math.min(currentAnalyzedMove.bestLineUci.length - 1, stepIndex),
      );
      const chess = new Chess(currentAnalyzedMove.fenBefore);
      let lastMoveObj: ReturnType<Chess['move']> | null = null;

      for (let i = 0; i <= clampedStep; i++) {
        const uci = currentAnalyzedMove.bestLineUci[i];
        if (!uci || uci.length < 4) break;
        try {
          const moved = chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? uci[4] : undefined,
          });
          if (!moved) break;
          lastMoveObj = moved;
        } catch {
          break;
        }
      }

      if (!lastMoveObj) return;

      if (chess.isCheckmate()) soundManager.play('gameEnd');
      else if (chess.inCheck()) soundManager.play('check');
      else if (
        lastMoveObj.flags.includes('k') ||
        lastMoveObj.flags.includes('q')
      )
        soundManager.play('castle');
      else if (lastMoveObj.captured) soundManager.play('capture');
      else soundManager.play('move');

      setRetryState(null);
      setIsAutoPlaying(false);
      setShowBestMove(true);
      setBestLineStep(clampedStep);
      setExploreFen(chess.fen());
      setExploreLastMove({ from: lastMoveObj.from, to: lastMoveObj.to });
    },
    [currentAnalyzedMove],
  );

  useEffect(() => {
    if (!isAutoPlaying) return;
    if (currentPly >= parsedGame.plies.length) {
      setIsAutoPlaying(false);
      return;
    }
    const id = setTimeout(() => {
      goToPly(currentPly + 1);
    }, 900);
    return () => clearTimeout(id);
  }, [isAutoPlaying, currentPly, parsedGame.plies.length, goToPly]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsAutoPlaying(false);
        if (bestLineStep !== null) {
          handlePlayBestLineStep(bestLineStep > 0 ? bestLineStep - 1 : null);
        } else {
          goToPly(currentPly - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsAutoPlaying(false);
        if (bestLineStep !== null && currentAnalyzedMove) {
          if (bestLineStep < currentAnalyzedMove.bestLineUci.length - 1) {
            handlePlayBestLineStep(bestLineStep + 1);
          }
        } else {
          goToPly(currentPly + 1);
        }
      } else if (e.key === 'Home' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIsAutoPlaying(false);
        goToPly(0);
      } else if (e.key === 'End' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsAutoPlaying(false);
        goToPly(parsedGame.plies.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsAutoPlaying((prev) => !prev);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((prev) => !prev);
      } else if (e.key === 'Escape') {
        botAbortRef.current?.abort();
        setMachinePrompt(null);
        setMachineSession(null);
        setBestLineStep(null);
        setExploreFen(null);
        setExploreLastMove(null);
        setRetryState(null);
        setIsAutoPlaying(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bestLineStep,
    currentAnalyzedMove,
    currentPly,
    goToPly,
    handlePlayBestLineStep,
    parsedGame.plies.length,
  ]);

  const runMachineReply = useCallback((snapshot: MachineSessionState) => {
    const latestFen =
      snapshot.history[snapshot.history.length - 1]?.fenAfter ??
      snapshot.startFen;
    const preCheck = new Chess(latestFen);
    if (preCheck.isGameOver()) return;

    botAbortRef.current?.abort();
    const controller = new AbortController();
    botAbortRef.current = controller;

    if (!botEngineRef.current) {
      botEngineRef.current = new StockfishEngine();
    }
    const engine = botEngineRef.current;

    setMachineSession((prev) =>
      prev && prev.active ? { ...prev, isThinking: true, hintUci: null } : prev,
    );

    const minDelay = new Promise<void>((r) => setTimeout(r, 320));
    Promise.all([
      pickMachineMove(engine, latestFen, snapshot.targetElo, controller.signal),
      minDelay,
    ])
      .then(([botMove]) => {
        if (controller.signal.aborted) return;
        if (!botMove) {
          setMachineSession((prev) =>
            prev ? { ...prev, isThinking: false } : prev,
          );
          return;
        }

        if (botMove.isCheckmate) soundManager.play('gameEnd');
        else if (botMove.isCheck) soundManager.play('check');
        else if (botMove.flags.includes('k') || botMove.flags.includes('q'))
          soundManager.play('castle');
        else if (botMove.captured) soundManager.play('capture');
        else soundManager.play('move');

        setMachineSession((prev) => {
          if (!prev || !prev.active) return prev;
          const prevTurnMoveNum =
            parseInt(latestFen.split(' ')[5] ?? '1', 10) || 1;
          const nextEntry = {
            plyOffset: prev.history.length + 1,
            moveNumber: prevTurnMoveNum,
            color: prev.botSide,
            san: botMove.san,
            from: botMove.from,
            to: botMove.to,
            uci: botMove.uci,
            fenAfter: botMove.fenAfter,
          };
          const nextStatus: MachineSessionState['status'] = botMove.isCheckmate
            ? 'machine_won'
            : botMove.isDraw
              ? 'draw'
              : 'playing';

          return {
            ...prev,
            history: [...prev.history, nextEntry],
            isThinking: false,
            status: nextStatus,
          };
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setMachineSession((prev) =>
          prev ? { ...prev, isThinking: false } : prev,
        );
      });
  }, []);

  const handleAcceptMachinePlay = useCallback(() => {
    if (!machinePrompt) return;
    const initialSession: MachineSessionState = {
      active: true,
      startFen: machinePrompt.startFen,
      userSide: machinePrompt.userMove.color,
      botSide: machinePrompt.botSide,
      targetElo: machinePrompt.targetElo,
      opponentName: machinePrompt.opponentName,
      opponentElo: machinePrompt.opponentElo,
      history: [
        {
          plyOffset: 1,
          moveNumber: machinePrompt.userMove.moveNumber,
          color: machinePrompt.userMove.color,
          san: machinePrompt.userMove.san,
          from: machinePrompt.userMove.from,
          to: machinePrompt.userMove.to,
          fenAfter: machinePrompt.userMove.fenAfter,
        },
      ],
      isThinking: true,
      status: 'playing',
      hintUci: null,
    };

    setMachinePrompt(null);
    setBestLineStep(null);
    setMachineSession(initialSession);
    runMachineReply(initialSession);
  }, [machinePrompt, runMachineReply]);

  const handleUndoMachineMove = useCallback(() => {
    if (!machineSession || machineSession.isThinking) return;
    botAbortRef.current?.abort();

    const nextHist = [...machineSession.history];
    while (
      nextHist.length > 0 &&
      nextHist[nextHist.length - 1].color !== machineSession.userSide
    ) {
      nextHist.pop();
    }
    if (nextHist.length > 0) {
      nextHist.pop();
    }

    setMachineSession({
      ...machineSession,
      history: nextHist,
      status: 'playing',
      isThinking: false,
      hintUci: null,
    });
  }, [machineSession]);

  const handleMachineHint = useCallback(() => {
    if (!machineSession || machineSession.isThinking) return;
    const best = liveLines[0]?.pvUci[0];
    if (best) {
      setMachineSession((prev) => (prev ? { ...prev, hintUci: best } : prev));
    }
  }, [liveLines, machineSession]);

  const handleAdjustMachineElo = useCallback((delta: number) => {
    setMachineSession((prev) =>
      prev
        ? {
            ...prev,
            targetElo: Math.max(250, Math.min(2800, prev.targetElo + delta)),
          }
        : prev,
    );
  }, []);

  const handleRematchMachine = useCallback(() => {
    if (!machineSession) return;
    botAbortRef.current?.abort();
    setMachineSession({
      ...machineSession,
      history: [],
      status: 'playing',
      isThinking: false,
      hintUci: null,
    });
  }, [machineSession]);

  const handleExitMachineMode = useCallback(() => {
    botAbortRef.current?.abort();
    setMachinePrompt(null);
    setMachineSession(null);
    setBestLineStep(null);
    setExploreFen(null);
    setExploreLastMove(null);
    setRetryState(null);
  }, []);

  const handleUserBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceType): boolean => {
      if (machineSession?.active) {
        if (machineSession.status !== 'playing' || machineSession.isThinking) {
          return false;
        }
        const latestFen =
          machineSession.history[machineSession.history.length - 1]
            ?.fenAfter ?? machineSession.startFen;
        const chess = new Chess(latestFen);
        if (chess.turn() !== machineSession.userSide) {
          return false;
        }

        try {
          const played = chess.move({ from, to, promotion });
          if (!played) return false;

          if (chess.isCheckmate()) soundManager.play('gameEnd');
          else if (chess.inCheck()) soundManager.play('check');
          else if (played.flags.includes('k') || played.flags.includes('q'))
            soundManager.play('castle');
          else if (played.captured) soundManager.play('capture');
          else soundManager.play('move');

          const moveNum = parseInt(latestFen.split(' ')[5] ?? '1', 10) || 1;
          const nextStatus: MachineSessionState['status'] = chess.isCheckmate()
            ? 'user_won'
            : chess.isDraw()
              ? 'draw'
              : 'playing';

          const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
          const updatedSession: MachineSessionState = {
            ...machineSession,
            history: [
              ...machineSession.history,
              {
                plyOffset: machineSession.history.length + 1,
                moveNumber: moveNum,
                color: played.color,
                san: played.san,
                from: played.from,
                to: played.to,
                uci: playedUci,
                fenAfter: chess.fen(),
              },
            ],
            status: nextStatus,
            hintUci: null,
          };

          setMachineSession(updatedSession);
          if (nextStatus === 'playing') {
            runMachineReply(updatedSession);
          }
          return true;
        } catch {
          return false;
        }
      }

      if (retryState?.active) {
        const targetMove = analyzedMoves[retryState.ply - 1];
        if (!targetMove) return false;

        const chess = new Chess(targetMove.fenBefore);
        try {
          const played = chess.move({ from, to, promotion });
          if (!played) return false;
          const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
          const isBest =
            uci === targetMove.bestMoveUci ||
            (targetMove.bestLineUci[0] != null &&
              uci === targetMove.bestLineUci[0]);

          if (isBest) {
            soundManager.play('success');
            setExploreFen(chess.fen());
            setExploreLastMove({ from: played.from, to: played.to });
            setRetryState({ ...retryState, status: 'solved' });
          } else {
            soundManager.play('error');
            setRetryState({
              ...retryState,
              status: 'wrong',
              triedSan: played.san,
            });
          }
          return true;
        } catch {
          return false;
        }
      }

      const chess = new Chess(activeFen);
      try {
        const played = chess.move({ from, to, promotion });
        if (!played) return false;

        if (
          !exploreFen &&
          currentPly < parsedGame.plies.length &&
          parsedGame.plies[currentPly].uci ===
            `${played.from}${played.to}${played.promotion ?? ''}`
        ) {
          goToPly(currentPly + 1);
          return true;
        }

        if (chess.isCheckmate()) soundManager.play('gameEnd');
        else if (chess.inCheck()) soundManager.play('check');
        else if (played.captured) soundManager.play('capture');
        else soundManager.play('move');

        const fenAfter = chess.fen();
        setBestLineStep(null);
        setExploreFen(fenAfter);
        setExploreLastMove({ from: played.from, to: played.to });

        if (!chess.isGameOver()) {
          const botSide = chess.turn() as PieceColor;
          const eloInfo = computeMachineTargetElo(
            parsedGame.meta,
            userColor,
            botSide,
          );
          const moveNumber =
            parseInt(activeFen.split(' ')[5] ?? '1', 10) || 1;
          setMachinePrompt({
            startFen: activeFen,
            userMove: {
              from: played.from,
              to: played.to,
              uci: `${played.from}${played.to}${played.promotion ?? ''}`,
              san: played.san,
              fenAfter,
              color: played.color,
              moveNumber,
            },
            botSide,
            targetElo: eloInfo.targetElo,
            opponentName: eloInfo.opponentName,
            opponentElo: eloInfo.opponentElo,
          });
        } else {
          setMachinePrompt(null);
        }

        return true;
      } catch {
        return false;
      }
    },
    [
      activeFen,
      analyzedMoves,
      currentPly,
      exploreFen,
      goToPly,
      machineSession,
      parsedGame.meta,
      parsedGame.plies,
      retryState,
      runMachineReply,
      userColor,
    ],
  );

  const handlePlayEngineLine = useCallback(
    (pvUci: string[], uptoIndex: number) => {
      const chess = new Chess(activeFen);
      let last: { from: string; to: string } | null = null;
      for (let i = 0; i <= uptoIndex && i < pvUci.length; i++) {
        const uci = pvUci[i];
        if (!uci || uci.length < 4) break;
        const m = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!m) break;
        last = { from: m.from, to: m.to };
      }
      if (last) {
        soundManager.play('move');
        setBestLineStep(null);
        setExploreFen(chess.fen());
        setExploreLastMove(last);
      }
    },
    [activeFen],
  );

  const handleNextKeyMoment = useCallback(() => {
    const keyPlies = analyzedMoves
      .filter((m) => m.isKeyMoment)
      .map((m) => m.ply);
    if (keyPlies.length === 0) return;
    const next = keyPlies.find((p) => p > currentPly) ?? keyPlies[0];
    goToPly(next);
  }, [analyzedMoves, currentPly, goToPly]);

  const handleJumpToClassification = useCallback(
    (cls: MoveClassification) => {
      const matches = analyzedMoves
        .filter((m) => m.classification === cls)
        .map((m) => m.ply);
      if (matches.length === 0) return;
      const next = matches.find((p) => p > currentPly) ?? matches[0];
      goToPly(next);
    },
    [analyzedMoves, currentPly, goToPly],
  );

  const handleCopyAnnotatedPgn = async () => {
    const out = exportAnnotatedPgn(parsedGame.meta, analyzedMoves);
    await navigator.clipboard.writeText(out);
    setCopiedPgn(true);
    setTimeout(() => setCopiedPgn(false), 2000);
  };

  const handleCopyFen = async () => {
    await navigator.clipboard.writeText(activeFen);
    setCopiedFen(true);
    setTimeout(() => setCopiedFen(false), 2000);
  };

  const handleDownloadAnnotatedPgn = () => {
    const out = exportAnnotatedPgn(parsedGame.meta, analyzedMoves);
    const blob = new Blob([out], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${parsedGame.meta.white}-vs-${parsedGame.meta.black}-reviewed.pgn`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_',
    );
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMakePuzzleFromCurrent = async () => {
    if (!currentAnalyzedMove || currentAnalyzedMove.isCheckmate || isMakingPuzzle) {
      return;
    }
    setIsMakingPuzzle(true);
    setPuzzleNotice(null);
    const engine = new StockfishEngine();
    try {
      const prevPly =
        currentPly >= 2 ? parsedGame.plies[currentPly - 2] ?? null : null;
      const created = await createPuzzleFromAnalyzedMove(
        engine,
        currentAnalyzedMove,
        prevPly,
        parsedGame.meta,
        gameId,
        undefined,
        userColor,
      );
      if (created) {
        await upsertPuzzlesAsync([created]);
        setPuzzleNotice(`Saved "${created.title}" to Puzzles`);
      } else {
        setPuzzleNotice('No forcing tactical puzzle found at this ply.');
      }
    } catch {
      setPuzzleNotice('Could not generate puzzle at this ply.');
    } finally {
      engine.terminate();
      setIsMakingPuzzle(false);
    }
  };

  const handleAgentSuggestedMove = useCallback(
    (san: string) => {
      try {
        const chess = new Chess(activeFen);
        const m = chess.move(san);
        if (m) {
          handleUserBoardMove(
            m.from,
            m.to,
            m.promotion as PieceType | undefined,
          );
        }
      } catch {
        // ignore invalid move
      }
    },
    [activeFen, handleUserBoardMove],
  );

  const activeEvalScore: EvalScore = useMemo(() => {
    if ((exploreFen || machineSession?.active) && liveLines[0]) {
      return liveLines[0].score;
    }
    if (currentPly === 0) {
      return { cp: 20, mate: null };
    }
    if (currentAnalyzedMove) {
      return currentAnalyzedMove.evalAfter;
    }
    if (liveLines[0]) {
      return liveLines[0].score;
    }
    return { cp: 20, mate: null };
  }, [
    currentAnalyzedMove,
    currentPly,
    exploreFen,
    liveLines,
    machineSession?.active,
  ]);

  const bestMoveArrow = useMemo(() => {
    if (machineSession?.active) {
      if (machineSession.hintUci && machineSession.hintUci.length >= 4) {
        return {
          from: machineSession.hintUci.slice(0, 2),
          to: machineSession.hintUci.slice(2, 4),
        };
      }
      return null;
    }

    if (retryState?.active) {
      if (retryState.hintShown || retryState.status === 'solved') {
        const target = analyzedMoves[retryState.ply - 1];
        if (target?.bestMoveUci && target.bestMoveUci.length >= 4) {
          return {
            from: target.bestMoveUci.slice(0, 2),
            to: target.bestMoveUci.slice(2, 4),
          };
        }
      }
      return null;
    }

    if (bestLineStep !== null && currentAnalyzedMove) {
      const nextUci = currentAnalyzedMove.bestLineUci[bestLineStep + 1];
      if (nextUci && nextUci.length >= 4) {
        return {
          from: nextUci.slice(0, 2),
          to: nextUci.slice(2, 4),
        };
      }
      return null;
    }

    if (exploreFen) {
      if (showBestMove && liveLines[0]?.pvUci[0]?.length >= 4) {
        return {
          from: liveLines[0].pvUci[0].slice(0, 2),
          to: liveLines[0].pvUci[0].slice(2, 4),
        };
      }
      return null;
    }

    const isBadMove =
      currentAnalyzedMove &&
      (currentAnalyzedMove.classification === 'inaccuracy' ||
        currentAnalyzedMove.classification === 'mistake' ||
        currentAnalyzedMove.classification === 'miss' ||
        currentAnalyzedMove.classification === 'blunder');

    if (
      currentAnalyzedMove?.bestMoveUci &&
      currentAnalyzedMove.bestMoveUci.length >= 4 &&
      (showBestMove || isBadMove)
    ) {
      return {
        from: currentAnalyzedMove.bestMoveUci.slice(0, 2),
        to: currentAnalyzedMove.bestMoveUci.slice(2, 4),
      };
    }

    if (showBestMove && liveLines[0]?.pvUci[0]?.length >= 4) {
      return {
        from: liveLines[0].pvUci[0].slice(0, 2),
        to: liveLines[0].pvUci[0].slice(2, 4),
      };
    }
    return null;
  }, [
    analyzedMoves,
    bestLineStep,
    currentAnalyzedMove,
    exploreFen,
    liveLines,
    machineSession,
    retryState,
    showBestMove,
  ]);

  const previewArrow = useMemo(() => {
    if (!previewUciMove || previewUciMove.length < 4) return null;
    return {
      from: previewUciMove.slice(0, 2),
      to: previewUciMove.slice(2, 4),
    };
  }, [previewUciMove]);

  const displayedLastMove = machineSession?.active
    ? (() => {
        const last =
          machineSession.history[machineSession.history.length - 1];
        return last ? { from: last.from, to: last.to } : null;
      })()
    : retryState?.active
      ? retryState.status === 'solved'
        ? exploreLastMove
        : null
      : exploreFen
        ? exploreLastMove
        : currentParsedPly
          ? { from: currentParsedPly.from, to: currentParsedPly.to }
          : null;

  const displayedClassification = machineSession?.active
    ? null
    : bestLineStep === 0
      ? 'best'
      : !exploreFen && !retryState?.active && currentAnalyzedMove
        ? currentAnalyzedMove.classification
        : null;

  const material = useMemo(() => getMaterialState(activeFen), [activeFen]);
  const activeTurn = new Chess(activeFen).turn() as PieceColor;

  const canForkCurrentPosition = useMemo(
    () => !isFenGameOver(activeFen),
    [activeFen],
  );

  const forkPlayUrl = useMemo(() => {
    if (machineSession?.active) {
      if (machineSession.startFen === gameFenAtPly) {
        return buildForkPlayUrl({
          fromId: gameId,
          ply: currentPly,
          lineUci: machineSession.history.map(
            (m) => m.uci || `${m.from}${m.to}`,
          ),
          side: machineSession.userSide,
          elo: machineSession.targetElo,
          opponentName: machineSession.opponentName,
          opponentElo: machineSession.opponentElo,
        });
      }
      return buildForkPlayUrl({
        fromId: gameId,
        ply: currentPly,
        fen: activeFen,
        side: machineSession.userSide,
        elo: machineSession.targetElo,
        opponentName: machineSession.opponentName,
        opponentElo: machineSession.opponentElo,
      });
    }

    const humanSide =
      machinePrompt?.userMove.color ?? userColor ?? getFenTurn(activeFen);
    const botSide: PieceColor = humanSide === 'w' ? 'b' : 'w';
    const eloInfo = computeMachineTargetElo(parsedGame.meta, userColor, botSide);

    if (
      bestLineStep !== null &&
      currentAnalyzedMove &&
      currentAnalyzedMove.bestLineUci.length > 0
    ) {
      return buildForkPlayUrl({
        fromId: gameId,
        ply: Math.max(0, currentPly - 1),
        lineUci: currentAnalyzedMove.bestLineUci.slice(0, bestLineStep + 1),
        side: humanSide,
        elo: eloInfo.targetElo,
        opponentName: eloInfo.opponentName,
        opponentElo: eloInfo.opponentElo,
      });
    }

    if (machinePrompt && machinePrompt.startFen === gameFenAtPly) {
      return buildForkPlayUrl({
        fromId: gameId,
        ply: currentPly,
        lineUci: [
          machinePrompt.userMove.uci ||
            `${machinePrompt.userMove.from}${machinePrompt.userMove.to}`,
        ],
        side: machinePrompt.userMove.color,
        elo: machinePrompt.targetElo,
        opponentName: machinePrompt.opponentName,
        opponentElo: machinePrompt.opponentElo,
      });
    }

    if (exploreFen) {
      return buildForkPlayUrl({
        fromId: gameId,
        ply: currentPly,
        fen: activeFen,
        side: humanSide,
        elo: eloInfo.targetElo,
        opponentName: eloInfo.opponentName,
        opponentElo: eloInfo.opponentElo,
      });
    }

    return buildForkPlayUrl({
      fromId: gameId,
      ply: currentPly,
      side: humanSide,
      elo: eloInfo.targetElo,
      opponentName: eloInfo.opponentName,
      opponentElo: eloInfo.opponentElo,
    });
  }, [
    activeFen,
    bestLineStep,
    currentAnalyzedMove,
    currentPly,
    exploreFen,
    gameFenAtPly,
    gameId,
    machinePrompt,
    machineSession,
    parsedGame.meta,
    userColor,
  ]);

  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';

  useEffect(() => {
    if (!showMoreMenu) return;
    const onDown = (e: PointerEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setShowMoreMenu(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [showMoreMenu]);

  const boardThreats = useMemo(
    () =>
      showThreats
        ? analyzeBoardThreats(activeFen)
        : {
            undefendedSquares: [],
            vulnerableSquares: [],
            allThreatSquares: [],
            summary: null,
          },
    [activeFen, showThreats],
  );

  const threatArrow = useMemo(() => {
    if (
      !showThreats ||
      exploreFen ||
      machineSession?.active ||
      !currentAnalyzedMove ||
      !liveLines[0]?.pvUci[0]
    ) {
      return null;
    }
    const isErr =
      currentAnalyzedMove.classification === 'inaccuracy' ||
      currentAnalyzedMove.classification === 'mistake' ||
      currentAnalyzedMove.classification === 'miss' ||
      currentAnalyzedMove.classification === 'blunder';
    if (!isErr) return null;

    const replyUci = liveLines[0].pvUci[0];
    if (replyUci.length < 4) return null;
    try {
      const c = new Chess(activeFen);
      const m = c.move({
        from: replyUci.slice(0, 2),
        to: replyUci.slice(2, 4),
        promotion: replyUci.length > 4 ? replyUci[4] : undefined,
      });
      if (m && (m.captured || c.isCheckmate())) {
        return { from: m.from, to: m.to };
      }
    } catch {
      return null;
    }
    return null;
  }, [
    activeFen,
    currentAnalyzedMove,
    exploreFen,
    liveLines,
    machineSession?.active,
    showThreats,
  ]);

  const getPlayerProps = (color: PieceColor) => {
    const isMachineBot =
      machineSession?.active && machineSession.botSide === color;
    return {
      name: isMachineBot
        ? 'Computer'
        : color === 'w'
          ? parsedGame.meta.white
          : parsedGame.meta.black,
      elo: isMachineBot
        ? `${machineSession.targetElo}`
        : color === 'w'
          ? parsedGame.meta.whiteElo
          : parsedGame.meta.blackElo,
      color,
      isUser: machineSession?.active
        ? machineSession.userSide === color
        : userColor === color,
      isActiveTurn: activeTurn === color,
      capturedPieces:
        color === 'w' ? material.capturedByWhite : material.capturedByBlack,
      materialAdvantage:
        color === 'w'
          ? Math.max(0, material.whiteAdvantage)
          : Math.max(0, -material.whiteAdvantage),
      accuracy:
        !machineSession?.active && summary != null
          ? color === 'w'
            ? summary.white.accuracy
            : summary.black.accuracy
          : undefined,
    };
  };

  const isRetryableMistake = Boolean(
    currentAnalyzedMove &&
      (currentAnalyzedMove.classification === 'inaccuracy' ||
        currentAnalyzedMove.classification === 'mistake' ||
        currentAnalyzedMove.classification === 'miss' ||
        currentAnalyzedMove.classification === 'blunder'),
  );
  const hasKeyMoments = (summary?.keyMoments?.length ?? 0) > 0;

  return (
    <div className="max-w-[1160px] w-full mx-auto px-2 sm:px-4 lg:px-6 lg:py-5 space-y-2 lg:space-y-4">
      {/* Compact Native Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 -mx-2 px-2 py-1 pt-safe bg-[#161311]/95 backdrop-blur-sm border-b border-[#ede6d6]/[0.08] flex items-center justify-between gap-2 select-none">
        <Link
          to="/games"
          aria-label="Back to Games"
          className="inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] transition shrink-0"
        >
          <ArrowLeft className="w-4.5 h-4.5" />
        </Link>

        <div className="min-w-0 flex-1 flex items-center justify-center gap-1.5 px-1">
          <span className="font-serif text-[15px] font-medium text-[#ede6d6] truncate">
            {parsedGame.meta.white} vs {parsedGame.meta.black}
          </span>
          <span className="px-1.5 py-0.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.09] font-mono text-[10px] text-[#a89f91] tabular-nums shrink-0">
            {parsedGame.meta.result}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(exploreFen || retryState?.active || machineSession?.active) && (
            <button
              type="button"
              onClick={handleExitMachineMode}
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowMobileOptions(true)}
            aria-label="Review options"
            className="inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] transition cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Desktop Matchup Toolbar */}
      <div className="hidden lg:flex border-b border-[#ede6d6]/[0.08] pb-3.5 flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/games"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Games</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-serif text-base sm:text-lg font-medium text-[#ede6d6] truncate">
                {parsedGame.meta.white} vs {parsedGame.meta.black}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#161311] border border-[#ede6d6]/[0.09] font-mono text-[10px] text-[#a89f91] tabular-nums shrink-0">
                {parsedGame.meta.result}
              </span>
              {parsedGame.meta.timeControl && (
                <span className="hidden md:inline font-mono text-xs text-[#756c60]">
                  · {formatTimeControl(parsedGame.meta.timeControl)}
                </span>
              )}
            </div>
            {parsedGame.meta.termination && (
              <p className="text-[11px] text-[#a89f91] truncate">
                {parsedGame.meta.termination}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(exploreFen || retryState?.active || machineSession?.active) && (
            <button
              type="button"
              onClick={handleExitMachineMode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Back to Game
            </button>
          )}

          {puzzleNotice && (
            <Link
              to="/puzzles"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#7fa36b]/15 border border-[#7fa36b]/35 text-xs font-medium text-[#c5d9b8] hover:bg-[#7fa36b]/25 transition"
            >
              <span>{puzzleNotice}</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}

          {/* Skill Level Switcher */}
          <div
            className="inline-flex items-center bg-[#161311] border border-[#ede6d6]/[0.09] rounded-[4px] p-0.5"
            role="group"
            aria-label="Experience level"
          >
            {(
              [
                { id: 'beginner', label: 'Beginner' },
                { id: 'club', label: 'Club' },
                { id: 'advanced', label: 'Advanced' },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSkillLevel(lvl.id)}
                className={`px-2 py-1 rounded-[3px] text-[11px] font-medium cursor-pointer transition ${
                  skillLevel === lvl.id
                    ? 'bg-[#25201b] text-[#ede6d6]'
                    : 'text-[#756c60] hover:text-[#ede6d6]'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={
              !currentAnalyzedMove ||
              currentAnalyzedMove.isCheckmate ||
              isMakingPuzzle
            }
            onClick={handleMakePuzzleFromCurrent}
            title="Turn this position into a practice puzzle"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer transition"
          >
            {isMakingPuzzle ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a]" />
            ) : (
              <Puzzle className="w-3.5 h-3.5 text-[#c9964a]" />
            )}
            <span className="hidden sm:inline">Save Puzzle</span>
          </button>

          {/* Compact More Menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              title="Board style, sound, export & options"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer transition"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 mt-1.5 w-56 bg-[#1c1815] rounded-md border border-[#ede6d6]/15 shadow-2xl p-2 z-50 space-y-1.5">
                <div className="px-2 py-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
                    Board Style
                  </label>
                  <select
                    aria-label="Board theme"
                    value={boardTheme}
                    onChange={(e) =>
                      setBoardTheme(e.target.value as BoardThemeId)
                    }
                    className="w-full px-2 py-1.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base lg:text-xs font-medium text-[#ede6d6] cursor-pointer"
                  >
                    {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
                      <option key={id} value={id}>
                        {BOARD_THEMES[id].name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={toggleMute}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-[#25201b] text-xs text-[#ede6d6] cursor-pointer"
                >
                  <span>Sound Effects</span>
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#756c60]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#c9964a]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={analyzedMoves.length === 0}
                  onClick={() => {
                    void handleCopyAnnotatedPgn();
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-[#25201b] disabled:opacity-40 text-xs text-[#ede6d6] cursor-pointer"
                >
                  <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
                  {copiedPgn ? (
                    <Check className="w-3.5 h-3.5 text-[#7fa36b]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#a89f91]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleCopyFen();
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-[#25201b] text-xs text-[#ede6d6] cursor-pointer"
                >
                  <span>{copiedFen ? 'Copied FEN' : 'Copy Position (FEN)'}</span>
                  {copiedFen ? (
                    <Check className="w-3.5 h-3.5 text-[#7fa36b]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#a89f91]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={analyzedMoves.length === 0}
                  onClick={() => {
                    handleDownloadAnnotatedPgn();
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-[#25201b] disabled:opacity-40 text-xs text-[#ede6d6] cursor-pointer"
                >
                  <span>Download .pgn</span>
                  <Download className="w-3.5 h-3.5 text-[#a89f91]" />
                </button>

                {parsedGame.meta.link && (
                  <a
                    href={parsedGame.meta.link}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-[#25201b] text-xs text-[#ede6d6]"
                  >
                    <span>View Original Game</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#a89f91]" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Board + Sidebar Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_410px] xl:grid-cols-[minmax(0,1fr)_440px] gap-4 lg:gap-6 items-start">
        {/* Left Column: EvalBar + Board + PlayerBars + Controls */}
        <div className="flex flex-col items-center w-full">
          {/* Mobile Horizontal Eval Strip (maximizes board width) */}
          <div className="lg:hidden w-full max-w-[600px] mb-1">
            <EvalBar
              score={activeEvalScore}
              flipped={flipped}
              orientation="horizontal"
            />
          </div>

          <div className="w-full max-w-[600px] flex items-stretch gap-2.5">
            <div className="hidden lg:block py-12">
              <EvalBar score={activeEvalScore} flipped={flipped} />
            </div>

            <div className="flex-1 min-w-0 flex flex-col">
              <PlayerBar {...getPlayerProps(topColor)} />

              <ChessBoard
                fen={activeFen}
                flipped={flipped}
                theme={boardTheme}
                lastMove={displayedLastMove}
                classification={displayedClassification}
                bestMoveArrow={bestMoveArrow}
                previewArrow={previewArrow}
                threatArrow={threatArrow}
                threatSquares={
                  showThreats ? boardThreats.allThreatSquares : undefined
                }
                interactive={
                  machineSession?.active
                    ? machineSession.status === 'playing' &&
                      !machineSession.isThinking
                    : !retryState || retryState.status !== 'solved'
                }
                onUserMove={handleUserBoardMove}
              />

              <PlayerBar {...getPlayerProps(bottomColor)} />
            </div>
          </div>

          {/* Mobile Live Coach & Action Strip (always above fold beneath board) */}
          <section
            aria-label="Move takeaway"
            className="lg:hidden w-full max-w-[600px] mt-1.5 rounded-[5px] bg-[#161311] border border-[#ede6d6]/[0.09] px-3 py-2.5 space-y-2"
          >
            {machinePrompt && (
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ede6d6]/[0.08]">
                <span className="text-xs text-[#ede6d6] truncate">
                  Play from here vs Engine (~{machinePrompt.targetElo})?
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleAcceptMachinePlay}
                    className="min-h-[38px] px-3 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] cursor-pointer"
                  >
                    Play
                  </button>
                  <button
                    type="button"
                    onClick={() => setMachinePrompt(null)}
                    className="min-h-[38px] px-2.5 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs text-[#a89f91] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {machineSession?.active ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Swords className="w-4 h-4 text-[#c9964a] shrink-0" />
                    <span className="text-xs font-semibold text-[#ede6d6] truncate">
                      vs Engine (~{machineSession.targetElo}) ·{' '}
                      {machineSession.isThinking
                        ? 'Thinking...'
                        : machineSession.status === 'playing'
                          ? 'Your turn'
                          : machineSession.status === 'user_won'
                            ? 'You won!'
                            : machineSession.status === 'machine_won'
                              ? 'Computer won'
                              : 'Draw'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndoMachineMove}
                    className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={handleMachineHint}
                    className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#c9964a] cursor-pointer"
                  >
                    Hint
                  </button>
                  <button
                    type="button"
                    onClick={handleExitMachineMode}
                    className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : retryState?.active ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#ede6d6]">
                    {retryState.status === 'solved'
                      ? 'Great find — best move played!'
                      : retryState.status === 'wrong'
                        ? 'Not the best move — try again'
                        : 'Try finding a better move on the board'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRetryState((prev) =>
                        prev ? { ...prev, hintShown: true } : null,
                      )
                    }
                    className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#c9964a] cursor-pointer"
                  >
                    Hint
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreFen(null);
                      setExploreLastMove(null);
                      setRetryState(null);
                    }}
                    className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer"
                  >
                    Back to Review
                  </button>
                </div>
              </div>
            ) : currentAnalyzedMove ? (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClassificationBadge
                      classification={currentAnalyzedMove.classification}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#ede6d6] truncate">
                        {currentAnalyzedMove.coachTitle}
                      </div>
                      <p className="text-xs text-[#a89f91] line-clamp-2 leading-snug">
                        {currentAnalyzedMove.coachComment}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.09] font-mono text-[11px] font-semibold text-[#ede6d6] tabular-nums">
                    {evalToDisplay(currentAnalyzedMove.evalAfter)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {currentAnalyzedMove.bestMoveUci && (
                    <button
                      type="button"
                      onClick={() => {
                        if (bestLineStep !== null) {
                          handlePlayBestLineStep(null);
                          setShowBestMove(false);
                        } else if (currentAnalyzedMove.bestLineUci.length > 0) {
                          handlePlayBestLineStep(0);
                        } else {
                          setShowBestMove((prev) => !prev);
                        }
                      }}
                      className={`min-h-[40px] px-3 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
                        showBestMove || bestLineStep !== null
                          ? 'bg-[#7fa36b]/20 border-[#7fa36b]/45 text-[#c5d9b8]'
                          : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#ede6d6]'
                      }`}
                    >
                      {showBestMove || bestLineStep !== null
                        ? 'Hide Best'
                        : 'Show Best'}
                    </button>
                  )}
                  {isRetryableMistake && (
                    <button
                      type="button"
                      onClick={() => {
                        setBestLineStep(null);
                        setExploreFen(null);
                        setExploreLastMove(null);
                        setRetryState({
                          active: true,
                          ply: currentAnalyzedMove.ply,
                          status: 'prompt',
                          hintShown: false,
                        });
                      }}
                      className="min-h-[40px] px-3 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] cursor-pointer"
                    >
                      Retry Move
                    </button>
                  )}
                  {hasKeyMoments && (
                    <button
                      type="button"
                      onClick={handleNextKeyMoment}
                      className="min-h-[40px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#c9964a] cursor-pointer"
                    >
                      Next Key
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('coach');
                      reviewAsideRef.current?.scrollIntoView({
                        behavior: 'smooth',
                      });
                    }}
                    className="ml-auto min-h-[40px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] cursor-pointer"
                  >
                    Ask Coach
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#ede6d6] truncate">
                    {parsedGame.meta.opening || 'Starting Position'}
                  </div>
                  <div className="text-xs text-[#a89f91] tabular-nums">
                    {summary
                      ? `White ${summary.white.accuracy.toFixed(1)}% · Black ${summary.black.accuracy.toFixed(1)}%`
                      : isAnalyzing
                        ? `Analyzing ${progress?.completedPlies ?? 0}/${progress?.totalPlies ?? parsedGame.plies.length}...`
                        : `${parsedGame.plies.length} moves ready`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => goToPly(1)}
                  className="min-h-[44px] px-3.5 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] shrink-0 cursor-pointer"
                >
                  Start Review
                </button>
              </div>
            )}
          </section>

          {/* Desktop Playback Controls */}
          <div className="hidden lg:block w-full max-w-[600px] mt-1 pl-8.5 sm:pl-9.5">
            <div className="bg-[#161311] rounded-[4px] border border-[#ede6d6]/[0.09] p-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    goToPly(0);
                  }}
                  disabled={currentPly === 0 && !exploreFen}
                  title="First move (Home)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronFirst className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    goToPly(currentPly - 1);
                  }}
                  disabled={currentPly === 0 && !exploreFen}
                  title="Previous move (Left Arrow)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronLeft className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentPly >= parsedGame.plies.length) {
                      goToPly(0);
                    }
                    setIsAutoPlaying((prev) => !prev);
                  }}
                  title="Play / Pause (Space)"
                  className="flex-1 py-2 rounded-[3px] bg-[#201c18] hover:bg-[#25201b] flex items-center justify-center cursor-pointer transition text-[#c9964a]"
                >
                  {isAutoPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    goToPly(currentPly + 1);
                  }}
                  disabled={currentPly >= parsedGame.plies.length && !exploreFen}
                  title="Next move (Right Arrow)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronRight className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    goToPly(parsedGame.plies.length);
                  }}
                  disabled={currentPly >= parsedGame.plies.length && !exploreFen}
                  title="Last move (End)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronLast className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="w-[1px] h-5 bg-[#ede6d6]/[0.09] mx-1" />

              <button
                type="button"
                onClick={() => setFlipped((prev) => !prev)}
                title="Flip board (F)"
                className="px-2.5 py-2 rounded-[3px] hover:bg-[#25201b] flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleShowThreats}
                title="Highlight undefended or vulnerable pieces"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] border text-xs font-medium cursor-pointer transition shrink-0 ${
                  showThreats
                    ? 'bg-[#c85a4a]/15 border-[#c85a4a]/40 text-[#e79d92]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Threats</span>
              </button>

              {canForkCurrentPosition ? (
                <Link
                  to={forkPlayUrl}
                  title="Practice from this position against computer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#c9964a]/35 text-xs font-medium text-[#c9964a] transition shrink-0"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Play from Here</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Game already finished"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.08] text-xs font-medium text-[#756c60] opacity-40 shrink-0"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Play from Here</span>
                </button>
              )}
            </div>
            <p className="font-mono text-[10.5px] text-[#756c60] text-center mt-2 hidden sm:block">
              ← → step · Space play · F flip · Right-click drag to draw arrows
            </p>
          </div>
        </div>

        {/* Right Column: Review / Moves / Coach */}
        <aside
          ref={reviewAsideRef}
          className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden flex flex-col scroll-mt-14"
        >
          <div className="grid grid-cols-3 border-b border-[#ede6d6]/[0.09] bg-[#14110e]">
            {[
              { id: 'review' as const, label: 'Review', icon: BookOpen },
              {
                id: 'analysis' as const,
                label: 'Moves',
                icon: List,
              },
              { id: 'coach' as const, label: 'Coach', icon: MessageCircle },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 px-3 text-xs font-medium transition cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#ede6d6] border-[#c9964a] bg-[#161311]'
                      : 'text-[#756c60] hover:text-[#ede6d6] border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${active ? 'text-[#c9964a]' : ''}`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-3.5 lg:max-h-[calc(100vh-195px)] lg:overflow-y-auto">
            <MachinePlayBanner
              prompt={machinePrompt}
              session={machineSession}
              onAcceptPlay={handleAcceptMachinePlay}
              onDismissPrompt={() => setMachinePrompt(null)}
              onUndo={handleUndoMachineMove}
              onHint={handleMachineHint}
              onAdjustElo={handleAdjustMachineElo}
              onRematch={handleRematchMachine}
              onExit={handleExitMachineMode}
              forkNewTabUrl={canForkCurrentPosition ? forkPlayUrl : null}
            />

            {activeTab === 'review' && (
              <GameReviewTab
                meta={parsedGame.meta}
                moves={analyzedMoves}
                summary={summary}
                currentPly={currentPly}
                userColor={userColor}
                skillLevel={skillLevel}
                threatSummary={showThreats ? boardThreats.summary : null}
                isAnalyzing={isAnalyzing}
                progress={progress}
                analysisError={analysisError}
                showBestMove={showBestMove}
                bestLineStep={bestLineStep}
                onPlayBestLineStep={handlePlayBestLineStep}
                onToggleBestMove={() => {
                  if (bestLineStep !== null) {
                    handlePlayBestLineStep(null);
                    setShowBestMove(false);
                  } else if (
                    currentAnalyzedMove &&
                    currentAnalyzedMove.bestLineUci.length > 0
                  ) {
                    handlePlayBestLineStep(0);
                  } else {
                    setShowBestMove((prev) => !prev);
                  }
                }}
                retryState={retryState}
                onStartRetry={() => {
                  if (!currentAnalyzedMove) return;
                  setBestLineStep(null);
                  setExploreFen(null);
                  setExploreLastMove(null);
                  setRetryState({
                    active: true,
                    ply: currentAnalyzedMove.ply,
                    status: 'prompt',
                    hintShown: false,
                  });
                }}
                onShowRetryHint={() =>
                  setRetryState((prev) =>
                    prev ? { ...prev, hintShown: true } : null,
                  )
                }
                onExitRetry={() => {
                  setExploreFen(null);
                  setExploreLastMove(null);
                  setRetryState(null);
                }}
                onSelectPly={(ply) => {
                  setIsAutoPlaying(false);
                  goToPly(ply);
                }}
                onNextKeyMoment={handleNextKeyMoment}
                onJumpToClassification={handleJumpToClassification}
              />
            )}

            {activeTab === 'analysis' && (
              <AnalysisTab
                meta={parsedGame.meta}
                plies={parsedGame.plies}
                analyzedMoves={analyzedMoves}
                currentPly={currentPly}
                skillLevel={skillLevel}
                liveLines={liveLines}
                isLiveSearching={isLiveSearching}
                engineDepth={engineDepth}
                onChangeDepth={(d) => setEngineDepth(d)}
                onReanalyze={() => setReviewRunId((n) => n + 1)}
                isAnalyzing={isAnalyzing}
                showBestMove={showBestMove}
                onToggleBestMove={() => setShowBestMove((prev) => !prev)}
                onSelectPly={(ply) => {
                  setIsAutoPlaying(false);
                  goToPly(ply);
                }}
                onPreviewUciMove={setPreviewUciMove}
                onPlayEngineLine={handlePlayEngineLine}
              />
            )}

            {activeTab === 'coach' && (
              <AgentCoachPanel
                context={{
                  mode: 'review',
                  fen: activeFen,
                  userColor,
                  userHandle,
                  meta: parsedGame.meta,
                  liveLines,
                  analyzedMove: currentAnalyzedMove,
                }}
                contextKey={`${gameId}:${currentPly}`}
                onSelectSuggestedMove={handleAgentSuggestedMove}
              />
            )}
          </div>
        </aside>
      </main>

      {/* Fixed Thumb-Friendly Mobile Playback Dock */}
      <nav
        aria-label="Move Playback Dock"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#161311]/95 backdrop-blur-md border-t border-[#ede6d6]/[0.09] pb-safe select-none"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          <button
            type="button"
            disabled={currentPly === 0 && !exploreFen}
            onClick={() => {
              setIsAutoPlaying(false);
              goToPly(currentPly - 1);
            }}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium text-[#ede6d6] disabled:text-[#756c60] disabled:opacity-45 cursor-pointer active:scale-95 transition"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            disabled={currentPly >= parsedGame.plies.length && !exploreFen}
            onClick={() => {
              setIsAutoPlaying(false);
              goToPly(currentPly + 1);
            }}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium text-[#c9964a] disabled:text-[#756c60] disabled:opacity-45 cursor-pointer active:scale-95 transition"
          >
            <ChevronRight className="w-5 h-5" />
            <span>Next</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentPly >= parsedGame.plies.length) {
                goToPly(0);
              }
              setIsAutoPlaying((prev) => !prev);
            }}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium text-[#ede6d6] cursor-pointer active:scale-95 transition"
          >
            {isAutoPlaying ? (
              <Pause className="w-5 h-5 text-[#c9964a]" />
            ) : (
              <Play className="w-5 h-5 text-[#c9964a]" />
            )}
            <span>{isAutoPlaying ? 'Pause' : 'Auto'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipped((prev) => !prev)}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium text-[#a89f91] cursor-pointer active:scale-95 transition"
          >
            <FlipVertical2 className="w-5 h-5" />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('analysis');
              reviewAsideRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium text-[#a89f91] cursor-pointer active:scale-95 transition"
          >
            <List className="w-5 h-5" />
            <span>Moves</span>
          </button>
        </div>
      </nav>

      {/* Mobile Review Options Bottom Sheet */}
      <MobileBottomSheet
        open={showMobileOptions}
        onClose={() => setShowMobileOptions(false)}
        title="Review Options"
      >
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Coaching Level
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'beginner', label: 'Beginner' },
                { id: 'club', label: 'Club' },
                { id: 'advanced', label: 'Advanced' },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSkillLevel(lvl.id)}
                className={`min-h-[44px] rounded-[4px] border text-xs font-medium cursor-pointer transition ${
                  skillLevel === lvl.id
                    ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={
              !currentAnalyzedMove ||
              currentAnalyzedMove.isCheckmate ||
              isMakingPuzzle
            }
            onClick={() => {
              handleMakePuzzleFromCurrent();
              setShowMobileOptions(false);
            }}
            className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Puzzle className="w-4 h-4 text-[#c9964a]" />
            <span>Save Puzzle</span>
          </button>

          <button
            type="button"
            onClick={toggleShowThreats}
            className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${
              showThreats
                ? 'bg-[#c85a4a]/15 border-[#c85a4a]/45 text-[#e79d92]'
                : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#ede6d6]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Threats: {showThreats ? 'On' : 'Off'}</span>
          </button>

          {canForkCurrentPosition && (
            <Link
              to={forkPlayUrl}
              onClick={() => setShowMobileOptions(false)}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] inline-flex items-center justify-center gap-2"
            >
              <Swords className="w-4 h-4" />
              <span>Play from Here</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleMute}
            className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#756c60]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#c9964a]" />
            )}
            <span>Sound: {muted ? 'Off' : 'On'}</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Board Style
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setBoardTheme(id)}
                className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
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

        <div className="space-y-1.5 pt-1 border-t border-[#ede6d6]/[0.08]">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Jump & Export
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                goToPly(0);
                setShowMobileOptions(false);
              }}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronFirst className="w-4 h-4" />
              <span>Start of Game</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                goToPly(parsedGame.plies.length);
                setShowMobileOptions(false);
              }}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronLast className="w-4 h-4" />
              <span>End of Game</span>
            </button>
            <button
              type="button"
              disabled={analyzedMoves.length === 0}
              onClick={() => {
                void handleCopyAnnotatedPgn();
                setShowMobileOptions(false);
              }}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-4 h-4 text-[#a89f91]" />
              <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void handleCopyFen();
                setShowMobileOptions(false);
              }}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-4 h-4 text-[#a89f91]" />
              <span>{copiedFen ? 'Copied FEN' : 'Copy FEN'}</span>
            </button>
            <button
              type="button"
              disabled={analyzedMoves.length === 0}
              onClick={() => {
                handleDownloadAnnotatedPgn();
                setShowMobileOptions(false);
              }}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#a89f91]" />
              <span>Download .pgn</span>
            </button>
            {parsedGame.meta.link && (
              <a
                href={parsedGame.meta.link}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4 text-[#a89f91]" />
                <span>Original Game</span>
              </a>
            )}
          </div>
        </div>
      </MobileBottomSheet>
    </div>
  );
};
