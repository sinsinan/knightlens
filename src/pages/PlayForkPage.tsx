import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FlipVertical2,
  GitFork,
  Lightbulb,
  Loader2,
  MessageCircle,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Swords,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AgentCoachPanel } from '../components/AgentCoachPanel';
import { BOARD_THEMES, ChessBoard } from '../components/ChessBoard';
import { EvalBar } from '../components/EvalBar';
import { MobileBottomSheet } from '../components/MobileBottomSheet';
import { PlayerBar } from '../components/PlayerBar';
import { useGameVault } from '../context/GameVaultContext';
import { analyzeBoardThreats } from '../engine/chessHelpers';
import { computeMachineTargetElo, pickMachineMove } from '../engine/botPlayer';
import { evalToDisplay } from '../engine/classifier';
import { getMaterialState, parseGamePgn } from '../engine/pgnUtils';
import { StockfishEngine } from '../engine/uciWorker';
import { lookupOpeningPrefix } from '../data/openings';
import { resolveResultForUser } from '../storage/gameLibrary';
import type {
  BoardThemeId,
  EngineLine,
  EvalScore,
  GameMeta,
  ParsedPly,
  PieceColor,
  PieceType,
  SkillLevel,
} from '../types/chess';
import {
  buildForkPgn,
  getFenMoveNumber,
  getFenTurn,
  isFenGameOver,
  replayUciLine,
  type ForkMove,
} from '../utils/forkGame';
import {
  buildForkPlayUrl,
  buildGameReviewUrl,
  parseForkPlayParams,
} from '../utils/gameRoutes';
import { soundManager } from '../utils/sound';

const STANDARD_START_FEN = new Chess().fen();

const SPARRING_OPENINGS: { name: string; lineUci: string[] }[] = [
  { name: 'Standard Start', lineUci: [] },
  {
    name: 'Italian Game',
    lineUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'],
  },
  {
    name: 'Sicilian Defense',
    lineUci: [
      'e2e4',
      'c7c5',
      'g1f3',
      'd7d6',
      'd2d4',
      'c5d4',
      'f3d4',
      'g8f6',
      'b1c3',
    ],
  },
  {
    name: 'French Defense',
    lineUci: ['e2e4', 'e7e6', 'd2d4', 'd7d5'],
  },
  {
    name: "Queen's Gambit",
    lineUci: ['d2d4', 'd7d5', 'c2c4', 'e7e6'],
  },
  {
    name: 'London System',
    lineUci: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3'],
  },
  {
    name: "King's Indian",
    lineUci: [
      'd2d4',
      'g8f6',
      'c2c4',
      'g7g6',
      'b1c3',
      'f8g7',
      'e2e4',
      'd7d6',
    ],
  },
];

const ELO_PRESETS = [
  { elo: 400, label: 'Starter · 400' },
  { elo: 800, label: 'Casual · 800' },
  { elo: 1200, label: 'Club · 1200' },
  { elo: 1600, label: 'Strong · 1600' },
  { elo: 2200, label: 'Master · 2200' },
] as const;

interface ResolvedForkConfig {
  sessionKey: string;
  isBareStart: boolean;
  sourceGameId?: string;
  sourceMeta?: GameMeta;
  sourceUserColor: PieceColor | null;
  sourceMissing: boolean;
  baseInitialFen: string;
  isStandardStart: boolean;
  forkStartFen: string;
  prefixPlies: ParsedPly[];
  initialForkMoves: ForkMove[];
  defaultUserSide: PieceColor;
  defaultTargetElo: number;
  opponentName: string;
  opponentElo: number | null;
  initialMode: 'bot' | 'sandbox';
}

export const PlayForkPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    userHandle,
    isLoadingGames,
    boardTheme,
    setBoardTheme,
    skillLevel,
    showThreats,
    toggleShowThreats,
    muted,
    toggleMute,
    upsertGame,
    resolveGameBySlug,
  } = useGameVault();

  const params = useMemo(
    () => parseForkPlayParams(searchParams),
    [searchParams],
  );

  const resolvedSource = useMemo(
    () => (params.fromSlug ? resolveGameBySlug(params.fromSlug) : null),
    [params.fromSlug, resolveGameBySlug],
  );

  const config = useMemo((): ResolvedForkConfig => {
    let sourceMeta: GameMeta | undefined;
    let sourceUserColor: PieceColor | null = null;
    let sourceMissing = false;
    let baseInitialFen = STANDARD_START_FEN;
    let isStandardStart = true;
    let forkStartFen = STANDARD_START_FEN;
    let prefixPlies: ParsedPly[] = [];

    if (resolvedSource) {
      try {
        const parsed = parseGamePgn(resolvedSource.pgn);
        sourceMeta = parsed.meta;
        const target = userHandle.trim().toLowerCase();
        if (target) {
          if (parsed.meta.white.toLowerCase() === target) {
            sourceUserColor = 'w';
          } else if (parsed.meta.black.toLowerCase() === target) {
            sourceUserColor = 'b';
          }
        }

        if (!params.fen) {
          const clampedPly =
            params.ply !== null
              ? Math.max(0, Math.min(parsed.plies.length, params.ply))
              : parsed.plies.length;
          prefixPlies = parsed.plies.slice(0, clampedPly);
          forkStartFen =
            clampedPly > 0
              ? parsed.plies[clampedPly - 1].fenAfter
              : parsed.initialFen;
          baseInitialFen = parsed.initialFen;
          isStandardStart = parsed.initialFen === STANDARD_START_FEN;
        }
      } catch {
        sourceMissing = Boolean(params.fromSlug && !params.fen);
      }
    } else if (params.fromSlug && !params.fen) {
      sourceMissing = true;
    }

    if (params.fen) {
      try {
        const validated = new Chess(params.fen);
        forkStartFen = validated.fen();
        baseInitialFen = forkStartFen;
        isStandardStart = forkStartFen === STANDARD_START_FEN;
        prefixPlies = [];
      } catch {
        // Fallback to standard start if FEN param is invalid
      }
    }

    const replayed = replayUciLine(forkStartFen, params.lineUci);
    const defaultUserSide: PieceColor =
      params.side ?? sourceUserColor ?? getFenTurn(replayed.finalFen);

    const botColor: PieceColor = defaultUserSide === 'w' ? 'b' : 'w';
    const eloInfo = sourceMeta
      ? computeMachineTargetElo(sourceMeta, sourceUserColor, botColor)
      : {
          targetElo: 1000,
          opponentName: botColor === 'w' ? 'White' : 'Black',
          opponentElo: null,
        };

    const opponentName = params.opponentName || eloInfo.opponentName;
    const opponentElo = params.opponentElo ?? eloInfo.opponentElo;
    const defaultTargetElo = params.elo ?? eloInfo.targetElo;

    return {
      sessionKey: `${resolvedSource?.id ?? 'direct'}|${params.ply ?? ''}|${params.fen ?? ''}|${params.lineUci.join(',')}|${params.side ?? ''}|${params.elo ?? ''}|${params.mode}`,
      isBareStart:
        !resolvedSource && !params.fen && params.lineUci.length === 0,
      sourceGameId: resolvedSource?.id,
      sourceMeta,
      sourceUserColor,
      sourceMissing,
      baseInitialFen,
      isStandardStart,
      forkStartFen,
      prefixPlies,
      initialForkMoves: replayed.moves,
      defaultUserSide,
      defaultTargetElo,
      opponentName,
      opponentElo,
      initialMode: params.mode,
    };
  }, [
    params.elo,
    params.fen,
    params.fromSlug,
    params.lineUci,
    params.mode,
    params.opponentElo,
    params.opponentName,
    params.ply,
    params.side,
    resolvedSource,
    userHandle,
  ]);

  if (isLoadingGames && params.fromSlug && !resolvedSource && !params.fen) {
    return (
      <main className="max-w-[1160px] w-full mx-auto p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-7 h-7 text-[#c9964a] animate-spin" />
        <p className="text-sm text-[#a89f91]">Loading position...</p>
      </main>
    );
  }

  return (
    <LoadedPlayFork
      key={config.sessionKey}
      config={config}
      userHandle={userHandle}
      boardTheme={boardTheme}
      setBoardTheme={setBoardTheme}
      skillLevel={skillLevel}
      showThreats={showThreats}
      toggleShowThreats={toggleShowThreats}
      muted={muted}
      toggleMute={toggleMute}
      upsertGame={upsertGame}
    />
  );
};

interface LoadedPlayForkProps {
  config: ResolvedForkConfig;
  userHandle: string;
  boardTheme: BoardThemeId;
  setBoardTheme: (theme: BoardThemeId) => void;
  skillLevel: SkillLevel;
  showThreats: boolean;
  toggleShowThreats: () => void;
  muted: boolean;
  toggleMute: () => void;
  upsertGame: ReturnType<typeof useGameVault>['upsertGame'];
}

const LoadedPlayFork: React.FC<LoadedPlayForkProps> = ({
  config,
  userHandle,
  boardTheme,
  setBoardTheme,
  skillLevel,
  showThreats,
  toggleShowThreats,
  muted,
  toggleMute,
  upsertGame,
}) => {
  const navigate = useNavigate();

  const [mode, setMode] = useState<'bot' | 'sandbox'>(config.initialMode);
  const [userSide, setUserSide] = useState<PieceColor>(config.defaultUserSide);
  const [flipped, setFlipped] = useState<boolean>(
    config.defaultUserSide === 'b',
  );
  const [targetElo, setTargetElo] = useState<number>(config.defaultTargetElo);
  const [forkMoves, setForkMoves] = useState<ForkMove[]>(
    config.initialForkMoves,
  );
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [hintUci, setHintUci] = useState<string | null>(null);
  const [showEval, setShowEval] = useState(true);
  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [isLiveSearching, setIsLiveSearching] = useState(false);
  const [previewUciMove, setPreviewUciMove] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [copiedFen, setCopiedFen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showCoachPanel, setShowCoachPanel] = useState(false);
  const [showSetup, setShowSetup] = useState<boolean>(
    config.isBareStart && config.initialForkMoves.length === 0,
  );
  const [showMobileSetup, setShowMobileSetup] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [setupFenInput, setSetupFenInput] = useState('');
  const [setupFenError, setSetupFenError] = useState<string | null>(null);

  const botEngineRef = useRef<StockfishEngine | null>(null);
  const liveEngineRef = useRef<StockfishEngine | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const botSide: PieceColor = userSide === 'w' ? 'b' : 'w';
  const totalTimelinePlies = config.prefixPlies.length + forkMoves.length;
  const effectiveIndex =
    viewIndex === null ? totalTimelinePlies : Math.min(viewIndex, totalTimelinePlies);
  const isLiveHead = viewIndex === null;

  const headFen = useMemo(
    () =>
      forkMoves.length > 0
        ? forkMoves[forkMoves.length - 1].fenAfter
        : config.forkStartFen,
    [config.forkStartFen, forkMoves],
  );

  const headOutcome = useMemo(() => {
    try {
      const c = new Chess(headFen);
      const isCheckmate = c.isCheckmate();
      const isDraw = c.isDraw();
      const winner: PieceColor | null = isCheckmate
        ? c.turn() === 'w'
          ? 'b'
          : 'w'
        : null;
      return {
        isCheckmate,
        isDraw,
        isGameOver: isCheckmate || isDraw,
        winner,
      };
    } catch {
      return {
        isCheckmate: false,
        isDraw: false,
        isGameOver: true,
        winner: null as PieceColor | null,
      };
    }
  }, [headFen]);

  const viewedState = useMemo(() => {
    if (effectiveIndex === 0) {
      return {
        fen: config.baseInitialFen,
        lastMove: null as { from: string; to: string } | null,
      };
    }
    if (effectiveIndex <= config.prefixPlies.length) {
      const m = config.prefixPlies[effectiveIndex - 1];
      return {
        fen: m.fenAfter,
        lastMove: { from: m.from, to: m.to },
      };
    }
    const forkIdx = effectiveIndex - config.prefixPlies.length - 1;
    const fm = forkMoves[forkIdx];
    return {
      fen: fm.fenAfter,
      lastMove: { from: fm.from, to: fm.to },
    };
  }, [config.baseInitialFen, config.prefixPlies, effectiveIndex, forkMoves]);

  const activeFen = isLiveHead ? headFen : viewedState.fen;
  const activeTurn = getFenTurn(activeFen);
  const activeMoveNumber = getFenMoveNumber(activeFen);

  useEffect(() => {
    document.title = `Practice Board (${activeMoveNumber}${activeTurn === 'w' ? '.' : '...'}) — KnightLens`;
  }, [activeMoveNumber, activeTurn]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
    activeMoveRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [effectiveIndex]);

  // Terminate Stockfish workers on unmount
  useEffect(() => {
    return () => {
      botEngineRef.current?.terminate();
      botEngineRef.current = null;
      liveEngineRef.current?.terminate();
      liveEngineRef.current = null;
    };
  }, []);

  // Auto-reply with Stockfish Bot whenever it's the bot's turn at live head
  useEffect(() => {
    if (mode !== 'bot' || viewIndex !== null || headOutcome.isGameOver) {
      setIsBotThinking(false);
      return;
    }

    const turn = getFenTurn(headFen);
    if (turn === userSide) {
      setIsBotThinking(false);
      return;
    }

    const controller = new AbortController();
    if (!botEngineRef.current) {
      botEngineRef.current = new StockfishEngine();
    }
    const engine = botEngineRef.current;

    setIsBotThinking(true);
    setHintUci(null);

    const minDelay = new Promise<void>((r) => setTimeout(r, 320));
    Promise.all([
      pickMachineMove(engine, headFen, targetElo, controller.signal),
      minDelay,
    ])
      .then(([botMove]) => {
        if (controller.signal.aborted) return;
        setIsBotThinking(false);
        if (!botMove) return;

        if (botMove.isCheckmate) soundManager.play('gameEnd');
        else if (botMove.isCheck) soundManager.play('check');
        else if (botMove.flags.includes('k') || botMove.flags.includes('q')) {
          soundManager.play('castle');
        } else if (botMove.captured) {
          soundManager.play('capture');
        } else {
          soundManager.play('move');
        }

        const nextEntry: ForkMove = {
          moveNumber: getFenMoveNumber(headFen),
          color: turn,
          san: botMove.san,
          uci: botMove.uci,
          from: botMove.from,
          to: botMove.to,
          promotion: botMove.promotion,
          fenAfter: botMove.fenAfter,
          isCheck: botMove.isCheck,
          isCheckmate: botMove.isCheckmate,
          isDraw: botMove.isDraw,
          flags: botMove.flags,
          captured: botMove.captured,
        };

        setForkMoves((prev) => [...prev, nextEntry]);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsBotThinking(false);
      });

    return () => {
      controller.abort();
    };
  }, [headFen, headOutcome.isGameOver, mode, targetElo, userSide, viewIndex]);

  // Live MultiPV Stockfish evaluation for EvalBar & Hint / Sandbox lines
  useEffect(() => {
    if (!showEval && mode !== 'sandbox') {
      setLiveLines([]);
      setIsLiveSearching(false);
      return;
    }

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
          depth: 14,
          multiPv: mode === 'sandbox' ? 3 : 1,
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
  }, [activeFen, mode, showEval]);

  const goToTimelinePly = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(totalTimelinePlies, idx));
      setHintUci(null);
      setPreviewUciMove(null);
      if (clamped >= totalTimelinePlies) {
        setViewIndex(null);
      } else {
        setViewIndex(clamped);
      }
    },
    [totalTimelinePlies],
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToTimelinePly(effectiveIndex - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToTimelinePly(effectiveIndex + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToTimelinePly(0);
      } else if (e.key === 'End' || e.key === 'Escape') {
        e.preventDefault();
        setViewIndex(null);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveIndex, goToTimelinePly]);

  const handleUserMove = useCallback(
    (from: string, to: string, promotion?: PieceType): boolean => {
      if (!isLiveHead || isBotThinking || headOutcome.isGameOver) {
        return false;
      }

      const chess = new Chess(headFen);
      const turn = chess.turn() as PieceColor;
      if (mode === 'bot' && turn !== userSide) {
        return false;
      }

      try {
        const moveNumber = getFenMoveNumber(headFen);
        const played = chess.move({ from, to, promotion });
        if (!played) return false;

        if (chess.isCheckmate()) soundManager.play('gameEnd');
        else if (chess.inCheck()) soundManager.play('check');
        else if (played.flags.includes('k') || played.flags.includes('q')) {
          soundManager.play('castle');
        } else if (played.captured) {
          soundManager.play('capture');
        } else {
          soundManager.play('move');
        }

        const nextEntry: ForkMove = {
          moveNumber,
          color: played.color,
          san: played.san,
          uci: `${played.from}${played.to}${played.promotion ?? ''}`,
          from: played.from,
          to: played.to,
          promotion: played.promotion as PieceType | undefined,
          fenAfter: chess.fen(),
          isCheck: chess.inCheck(),
          isCheckmate: chess.isCheckmate(),
          isDraw: chess.isDraw(),
          flags: played.flags,
          captured: played.captured as PieceType | undefined,
        };

        setHintUci(null);
        setPreviewUciMove(null);
        setForkMoves((prev) => [...prev, nextEntry]);
        return true;
      } catch {
        return false;
      }
    },
    [headFen, headOutcome.isGameOver, isBotThinking, isLiveHead, mode, userSide],
  );

  const handlePlayEngineLine = useCallback(
    (pvUci: string[], uptoIndex: number) => {
      if (mode !== 'sandbox' || !isLiveHead || headOutcome.isGameOver) return;
      const chess = new Chess(headFen);
      const added: ForkMove[] = [];
      for (let i = 0; i <= uptoIndex && i < pvUci.length; i++) {
        const uci = pvUci[i];
        if (!uci || uci.length < 4) break;
        const moveNumber = getFenMoveNumber(chess.fen());
        try {
          const m = chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? (uci[4] as PieceType) : undefined,
          });
          if (!m) break;
          added.push({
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
      if (added.length > 0) {
        soundManager.play('move');
        setForkMoves((prev) => [...prev, ...added]);
      }
    },
    [headFen, headOutcome.isGameOver, isLiveHead, mode],
  );

  const handleUndo = () => {
    if (forkMoves.length === 0) return;
    setViewIndex(null);
    setHintUci(null);

    if (mode === 'sandbox') {
      setForkMoves((prev) => prev.slice(0, -1));
      return;
    }

    setForkMoves((prev) => {
      const next = [...prev];
      while (next.length > 0 && next[next.length - 1].color !== userSide) {
        next.pop();
      }
      if (next.length > 0) {
        next.pop();
      }
      return next;
    });
  };

  const handleSwapSides = () => {
    const nextSide: PieceColor = userSide === 'w' ? 'b' : 'w';
    setUserSide(nextSide);
    setFlipped(nextSide === 'b');
    setHintUci(null);
    setViewIndex(null);
  };

  const handleRestartFork = () => {
    setForkMoves([]);
    setViewIndex(null);
    setHintUci(null);
    setPreviewUciMove(null);
  };

  const handleShowHint = () => {
    const best = liveLines[0]?.pvUci[0];
    if (best) setHintUci(best);
  };

  const buildCombinedPgn = useCallback(() => {
    const humanLabel =
      userHandle.trim() ||
      (config.sourceMeta
        ? userSide === 'w'
          ? config.sourceMeta.white
          : config.sourceMeta.black
        : 'You');
    const oppLabel =
      mode === 'bot'
        ? `Stockfish (${targetElo})`
        : config.opponentName || (botSide === 'w' ? 'White' : 'Black');

    const white = userSide === 'w' ? humanLabel : oppLabel;
    const black = userSide === 'b' ? humanLabel : oppLabel;

    const humanElo = config.sourceMeta
      ? userSide === 'w'
        ? config.sourceMeta.whiteElo
        : config.sourceMeta.blackElo
      : undefined;
    const whiteElo =
      userSide === 'w' ? humanElo : mode === 'bot' ? String(targetElo) : undefined;
    const blackElo =
      userSide === 'b' ? humanElo : mode === 'bot' ? String(targetElo) : undefined;

    const result: '1-0' | '0-1' | '1/2-1/2' | '*' = headOutcome.winner
      ? headOutcome.winner === 'w'
        ? '1-0'
        : '0-1'
      : headOutcome.isDraw
        ? '1/2-1/2'
        : '*';

    const termination = headOutcome.isCheckmate
      ? `${headOutcome.winner === 'w' ? white : black} won by checkmate`
      : headOutcome.isDraw
        ? 'Game drawn'
        : 'Practice game';

    const allSan = [
      ...config.prefixPlies.map((m) => m.san),
      ...forkMoves.map((m) => m.san),
    ];
    const openingHit = config.isStandardStart
      ? lookupOpeningPrefix(allSan)
      : { eco: '', name: '' };

    const eco = config.sourceMeta?.eco || openingHit.eco || undefined;
    const opening =
      config.sourceMeta?.opening || openingHit.name || undefined;

    return {
      pgn: buildForkPgn({
        white,
        black,
        whiteElo,
        blackElo,
        initialFen: config.baseInitialFen,
        isStandardStart: config.isStandardStart,
        prefixPlies: config.prefixPlies,
        forkMoves,
        result,
        termination,
        eco,
        opening,
      }),
      humanLabel,
      eco: eco || '',
      opening: opening || 'Practice Game',
      result,
    };
  }, [
    botSide,
    config.baseInitialFen,
    config.isStandardStart,
    config.opponentName,
    config.prefixPlies,
    config.sourceMeta,
    forkMoves,
    headOutcome.isCheckmate,
    headOutcome.isDraw,
    headOutcome.winner,
    mode,
    targetElo,
    userHandle,
    userSide,
  ]);

  const handleCopyPgn = async () => {
    const { pgn } = buildCombinedPgn();
    await navigator.clipboard.writeText(pgn);
    setCopiedPgn(true);
    setTimeout(() => setCopiedPgn(false), 2000);
  };

  const handleCopyFen = async () => {
    await navigator.clipboard.writeText(activeFen);
    setCopiedFen(true);
    setTimeout(() => setCopiedFen(false), 2000);
  };

  const handleLoadSetupFen = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = setupFenInput.trim();
    if (!raw) return;
    try {
      const c = new Chess(raw);
      const validFen = c.fen();
      setSetupFenError(null);
      setShowSetup(false);
      navigate(
        buildForkPlayUrl({
          fen: validFen,
          side: getFenTurn(validFen),
          elo: targetElo,
          mode,
        }),
      );
    } catch {
      setSetupFenError('Invalid FEN string. Check piece placement and turn.');
    }
  };

  const handleDownloadPgn = () => {
    const { pgn } = buildCombinedPgn();
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `knightlens-fork-${Date.now()}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAndReviewFork = async () => {
    if (config.prefixPlies.length + forkMoves.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const built = buildCombinedPgn();
      const parsed = parseGamePgn(built.pgn);
      const id = `fork:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      await upsertGame({
        id,
        savedAt: new Date().toISOString(),
        pgn: built.pgn,
        meta: parsed.meta,
        userColor: userSide,
        userHandle: built.humanLabel,
        resultForUser: resolveResultForUser(built.result, userSide),
        openingEco: built.eco,
        openingName: built.opening,
        totalPlies: parsed.plies.length,
        source: 'fork',
      });

      navigate(buildGameReviewUrl(id));
    } finally {
      setIsSaving(false);
    }
  };

  const canForkViewedPosition = !isFenGameOver(activeFen);

  const recursiveForkUrl = useMemo(() => {
    if (effectiveIndex <= config.prefixPlies.length && config.sourceGameId) {
      return buildForkPlayUrl({
        fromId: config.sourceGameId,
        ply: effectiveIndex,
        side: userSide,
        elo: targetElo,
        opponentName: config.opponentName,
        opponentElo: config.opponentElo,
        mode,
      });
    }
    const slicedForkMoves = forkMoves.slice(
      0,
      Math.max(0, effectiveIndex - config.prefixPlies.length),
    );
    if (config.sourceGameId && config.isStandardStart) {
      return buildForkPlayUrl({
        fromId: config.sourceGameId,
        ply: config.prefixPlies.length,
        lineUci: slicedForkMoves.map((m) => m.uci),
        side: userSide,
        elo: targetElo,
        opponentName: config.opponentName,
        opponentElo: config.opponentElo,
        mode,
      });
    }
    return buildForkPlayUrl({
      fen: activeFen,
      side: userSide,
      elo: targetElo,
      opponentName: config.opponentName,
      opponentElo: config.opponentElo,
      mode,
    });
  }, [
    activeFen,
    config.isStandardStart,
    config.opponentElo,
    config.opponentName,
    config.prefixPlies.length,
    config.sourceGameId,
    effectiveIndex,
    forkMoves,
    mode,
    targetElo,
    userSide,
  ]);

  const activeEvalScore: EvalScore = useMemo(() => {
    if (liveLines[0]) return liveLines[0].score;
    return { cp: 20, mate: null };
  }, [liveLines]);

  const bestMoveArrow = useMemo(() => {
    const arrowUci = hintUci || previewUciMove;
    if (arrowUci && arrowUci.length >= 4) {
      return { from: arrowUci.slice(0, 2), to: arrowUci.slice(2, 4) };
    }
    return null;
  }, [hintUci, previewUciMove]);

  const material = useMemo(() => getMaterialState(activeFen), [activeFen]);
  const threatReport = useMemo(
    () =>
      showThreats && !headOutcome.isGameOver
        ? analyzeBoardThreats(activeFen)
        : null,
    [activeFen, headOutcome.isGameOver, showThreats],
  );
  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';

  const getPlayerProps = (color: PieceColor) => {
    const isBotHere = mode === 'bot' && botSide === color;
    const isUserHere = mode === 'bot' ? userSide === color : false;
    const humanLabel =
      userHandle.trim() ||
      (config.sourceMeta
        ? color === 'w'
          ? config.sourceMeta.white
          : config.sourceMeta.black
        : 'You');
    const sourceElo = config.sourceMeta
      ? color === 'w'
        ? config.sourceMeta.whiteElo
        : config.sourceMeta.blackElo
      : undefined;

    return {
      name: isBotHere
        ? 'Computer'
        : isUserHere
          ? humanLabel
          : config.sourceMeta
            ? color === 'w'
              ? config.sourceMeta.white
              : config.sourceMeta.black
            : color === 'w'
              ? 'White'
              : 'Black',
      elo: isBotHere ? `${targetElo}` : sourceElo,
      color,
      isUser: isUserHere,
      isActiveTurn: activeTurn === color && !headOutcome.isGameOver,
      capturedPieces:
        color === 'w' ? material.capturedByWhite : material.capturedByBlack,
      materialAdvantage:
        color === 'w'
          ? Math.max(0, material.whiteAdvantage)
          : Math.max(0, -material.whiteAdvantage),
    };
  };

  // Build unified timeline rows (original prefix + newly forked moves)
  const timelineItems = useMemo(() => {
    const items: {
      index: number;
      moveNumber: number;
      color: PieceColor;
      san: string;
      isForkMove: boolean;
    }[] = [];

    config.prefixPlies.forEach((m, i) => {
      items.push({
        index: i + 1,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        isForkMove: false,
      });
    });

    forkMoves.forEach((m, i) => {
      items.push({
        index: config.prefixPlies.length + i + 1,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        isForkMove: true,
      });
    });

    return items;
  }, [config.prefixPlies, forkMoves]);

  const timelineRows = useMemo(() => {
    const rows: {
      moveNumber: number;
      white?: (typeof timelineItems)[number];
      black?: (typeof timelineItems)[number];
    }[] = [];

    for (const item of timelineItems) {
      let row = rows[rows.length - 1];
      if (!row || row.moveNumber !== item.moveNumber) {
        row = { moveNumber: item.moveNumber };
        rows.push(row);
      }
      if (item.color === 'w') row.white = item;
      else row.black = item;
    }
    return rows;
  }, [timelineItems]);

  const backToSourceUrl = config.sourceGameId
    ? buildGameReviewUrl(config.sourceGameId, {
        ply: config.prefixPlies.length,
      })
    : '/games';

  const statusBanner =
    headOutcome.isCheckmate && headOutcome.winner
      ? {
          text:
            mode === 'bot'
              ? headOutcome.winner === userSide
                ? `Checkmate! You beat the computer (${targetElo} Elo)!`
                : `Checkmate! Computer (${targetElo} Elo) won this game.`
              : `Checkmate! ${headOutcome.winner === 'w' ? 'White' : 'Black'} wins.`,
          cls:
            mode === 'bot' && headOutcome.winner !== userSide
              ? 'bg-[#c85a4a]/15 border-[#c85a4a]/35 text-[#e79d92]'
              : 'bg-[#7fa36b]/15 border-[#7fa36b]/35 text-[#c5d9b8]',
        }
      : headOutcome.isDraw
        ? {
            text: 'Game drawn!',
            cls: 'bg-[#d18a3b]/15 border-[#d18a3b]/35 text-[#e8b474]',
          }
        : null;

  return (
    <div className="max-w-[1160px] w-full mx-auto px-2 sm:px-4 lg:px-6 py-2 lg:py-5 space-y-2.5 lg:space-y-4">
      {config.sourceMissing && (
        <div className="bg-[#d18a3b]/15 border border-[#d18a3b]/35 text-[#e8b474] rounded-[4px] px-4 py-2.5 text-xs font-medium">
          Source game wasn&apos;t found locally — started from a clean board
          instead.
        </div>
      )}

      {/* Compact Mobile Practice Header */}
      <div className="lg:hidden border-b border-[#ede6d6]/[0.08] pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to={backToSourceUrl}
            aria-label={config.sourceGameId ? 'Back to Review' : 'Back to Games'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#161311] text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] transition shrink-0"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div className="min-w-0">
            <div className="text-[14px] font-serif font-medium text-[#ede6d6] truncate">
              {config.sourceMeta
                ? `${config.sourceMeta.white} vs ${config.sourceMeta.black}`
                : mode === 'bot'
                  ? `Computer · ${targetElo} Elo`
                  : 'Free Analysis Board'}
            </div>
            <div className="text-[11px] text-[#a89f91] truncate">
              {mode === 'bot'
                ? `Playing ${userSide === 'w' ? 'White' : 'Black'}`
                : 'Both sides manual'}
              {forkMoves.length > 0 ? ` · ${forkMoves.length} moves` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowMobileSetup(true)}
            className="inline-flex items-center gap-1.5 h-11 px-3 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#c9964a]" />
            <span>Setup</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMobileOptions(true)}
            aria-label="Practice options"
            className="inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Desktop Open Practice Header */}
      <div className="hidden lg:flex border-b border-[#ede6d6]/[0.08] pb-3.5 flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={backToSourceUrl}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {config.sourceGameId ? 'Back to Review' : 'My Games'}
            </span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c9964a] shrink-0">
                Practice
              </span>
              <span className="font-serif text-base sm:text-lg font-medium text-[#ede6d6] truncate">
                {config.sourceMeta
                  ? `${config.sourceMeta.white} vs ${config.sourceMeta.black}`
                  : 'Practice Board'}
              </span>
            </div>
            <p className="text-[11px] text-[#a89f91] truncate">
              {config.prefixPlies.length > 0
                ? `Continuing after move ${Math.ceil(config.prefixPlies.length / 2)}`
                : config.isStandardStart
                  ? 'Starting from move 1'
                  : 'Custom starting position'}
              {forkMoves.length > 0
                ? ` · ${forkMoves.length} ${forkMoves.length === 1 ? 'move' : 'moves'} played`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowSetup((prev) => !prev)}
            title="Openings, side, difficulty, and custom position setup"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
              showSetup
                ? 'bg-[#c9964a]/15 border-[#c9964a]/45 text-[#ede6d6]'
                : 'bg-[#161311] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Setup</span>
          </button>

          <button
            type="button"
            onClick={toggleShowThreats}
            title={
              showThreats
                ? 'Hide hanging piece warnings'
                : 'Highlight undefended pieces'
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
              showThreats
                ? 'bg-[#c85a4a]/15 border-[#c85a4a]/40 text-[#e79d92]'
                : 'bg-[#161311] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Threats</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEval((prev) => !prev)}
            title={showEval ? 'Hide advantage bar' : 'Show advantage bar'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border text-xs font-medium cursor-pointer transition ${
              showEval
                ? 'bg-[#c9964a]/15 border-[#c9964a]/45 text-[#ede6d6]'
                : 'bg-[#161311] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
            }`}
          >
            {showEval ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Eval</span>
          </button>

          <select
            aria-label="Board theme"
            value={boardTheme}
            onChange={(e) => setBoardTheme(e.target.value as BoardThemeId)}
            className="px-2.5 py-1.5 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-base lg:text-xs font-medium text-[#ede6d6] cursor-pointer focus:outline-none focus:border-[#c9964a]"
          >
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
              <option key={id} value={id}>
                {BOARD_THEMES[id].name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="p-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#756c60]" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyFen}
            title="Copy current FEN"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
          >
            {copiedFen ? (
              <Check className="w-3.5 h-3.5 text-[#7fa36b]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedFen ? 'Copied' : 'FEN'}</span>
          </button>

          <button
            type="button"
            disabled={timelineItems.length === 0}
            onClick={handleCopyPgn}
            title="Copy combined PGN"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] disabled:opacity-45 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
          >
            {copiedPgn ? (
              <Check className="w-3.5 h-3.5 text-[#7fa36b]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedPgn ? 'Copied' : 'PGN'}</span>
          </button>

          <button
            type="button"
            disabled={timelineItems.length === 0}
            onClick={handleDownloadPgn}
            title="Download .pgn"
            className="hidden sm:inline-flex items-center gap-1 p-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] disabled:opacity-45 border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Board + Sidebar Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_410px] xl:grid-cols-[minmax(0,1fr)_440px] gap-4 lg:gap-6 items-start">
        {/* Left Column: EvalBar + Board + PlayerBars + Playback Controls */}
        <div className="flex flex-col items-center w-full">
          {showEval && (
            <div className="lg:hidden w-full max-w-[600px] mb-1">
              <EvalBar
                score={activeEvalScore}
                flipped={flipped}
                orientation="horizontal"
              />
            </div>
          )}

          <div className="w-full max-w-[600px] flex items-stretch gap-2.5">
            {showEval && (
              <div className="hidden lg:block py-12">
                <EvalBar score={activeEvalScore} flipped={flipped} />
              </div>
            )}

            <div className="flex-1 min-w-0 flex flex-col">
              <PlayerBar {...getPlayerProps(topColor)} />

              <ChessBoard
                fen={activeFen}
                flipped={flipped}
                theme={boardTheme}
                lastMove={viewedState.lastMove}
                bestMoveArrow={bestMoveArrow}
                threatSquares={
                  showThreats ? threatReport?.allThreatSquares : undefined
                }
                interactive={
                  isLiveHead &&
                  !isBotThinking &&
                  !headOutcome.isGameOver &&
                  (mode === 'sandbox' || getFenTurn(headFen) === userSide)
                }
                onUserMove={handleUserMove}
              />

              <PlayerBar {...getPlayerProps(bottomColor)} />
            </div>
          </div>

          {/* Mobile Above-the-Fold Live Play Action Strip */}
          <section
            aria-label="Quick Play Controls"
            className="lg:hidden w-full max-w-[600px] mt-1.5 rounded-[5px] bg-[#161311] border border-[#ede6d6]/[0.09] px-3 py-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {isBotThinking && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a] shrink-0" />
                )}
                <span className="text-xs font-medium text-[#ede6d6] truncate">
                  {statusBanner
                    ? statusBanner.text
                    : !isLiveHead
                      ? 'Viewing earlier move'
                      : mode === 'bot'
                        ? isBotThinking
                          ? `Stockfish (${targetElo}) is thinking...`
                          : getFenTurn(headFen) === userSide
                            ? 'Your turn to move'
                            : 'Waiting for reply...'
                        : `${getFenTurn(headFen) === 'w' ? 'White' : 'Black'} to move`}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!isLiveHead ? (
                  <button
                    type="button"
                    onClick={() => setViewIndex(null)}
                    className="min-h-[36px] px-2.5 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] cursor-pointer"
                  >
                    Live
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={effectiveIndex === 0}
                      onClick={() => goToTimelinePly(effectiveIndex - 1)}
                      aria-label="Previous move"
                      className="w-9 h-9 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-35 flex items-center justify-center text-[#a89f91]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isLiveHead}
                      onClick={() => goToTimelinePly(effectiveIndex + 1)}
                      aria-label="Next move"
                      className="w-9 h-9 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-35 flex items-center justify-center text-[#a89f91]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={forkMoves.length === 0 || isBotThinking}
                onClick={handleUndo}
                className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-40 text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>

              {mode === 'bot' ? (
                <button
                  type="button"
                  disabled={
                    headOutcome.isGameOver ||
                    isBotThinking ||
                    liveLines.length === 0
                  }
                  onClick={handleShowHint}
                  className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-40 text-xs font-medium text-[#c9964a] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Hint</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={forkMoves.length === 0}
                  onClick={handleRestartFork}
                  className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] disabled:opacity-40 text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFlipped((prev) => !prev)}
                className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>

              {mode === 'bot' ? (
                <button
                  type="button"
                  onClick={handleSwapSides}
                  className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#a89f91] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#c9964a]" />
                  <span>Swap</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowMobileSetup(true)}
                  className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#c9964a] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Setup</span>
                </button>
              )}
            </div>
          </section>

          {/* Desktop Playback & Branch Controls */}
          <div
            className={`hidden lg:block w-full max-w-[600px] mt-1 ${
              showEval ? 'pl-8.5 sm:pl-9.5' : ''
            }`}
          >
            <div className="bg-[#161311] rounded-[4px] border border-[#ede6d6]/[0.09] p-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5 flex-1">
                <button
                  type="button"
                  onClick={() => goToTimelinePly(0)}
                  disabled={effectiveIndex === 0}
                  title="First move (Home)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronFirst className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => goToTimelinePly(effectiveIndex - 1)}
                  disabled={effectiveIndex === 0}
                  title="Previous move (Left Arrow)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronLeft className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => goToTimelinePly(effectiveIndex + 1)}
                  disabled={isLiveHead}
                  title="Next move (Right Arrow)"
                  className="flex-1 py-2 rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 flex items-center justify-center cursor-pointer transition text-[#a89f91] hover:text-[#ede6d6]"
                >
                  <ChevronRight className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewIndex(null)}
                  disabled={isLiveHead}
                  title="Jump to live position (End)"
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

              {canForkViewedPosition ? (
                <Link
                  to={recursiveForkUrl}
                  title="Branch again from this position"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#c9964a]/35 text-xs font-medium text-[#c9964a] transition shrink-0"
                >
                  <GitFork className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Branch</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Cannot branch a completed game position"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.08] text-xs font-medium text-[#756c60] opacity-40 shrink-0"
                >
                  <GitFork className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Branch</span>
                </button>
              )}
            </div>

            {!isLiveHead && (
              <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[#161311] border border-[#d18a3b]/35 text-xs text-[#e8b474]">
                <span>
                  Inspecting move history — return to the live position to play moves.
                </span>
                <button
                  type="button"
                  onClick={() => setViewIndex(null)}
                  className="px-2.5 py-1 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] font-semibold cursor-pointer shrink-0"
                >
                  Jump to Live
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Mode, Bot Controls, Move List, Finish & Review */}
        <aside className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden flex flex-col">
          {/* Underline Mode Selector */}
          <div className="grid grid-cols-2 bg-[#14110e] border-b border-[#ede6d6]/[0.09]">
            {[
              { id: 'bot' as const, label: 'Play vs Computer', icon: Swords },
              {
                id: 'sandbox' as const,
                label: 'Free Board',
                icon: SlidersHorizontal,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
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

          <div className="p-3.5 lg:max-h-[calc(100vh-195px)] lg:overflow-y-auto space-y-3">
            {showSetup && (
              <div className="hidden lg:block bg-[#12100e] rounded-md border border-[#c9964a]/35 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#ede6d6]">
                    Setup &amp; Opening Sparring
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSetup(false)}
                    className="text-[11px] text-[#756c60] hover:text-[#ede6d6] cursor-pointer"
                  >
                    Hide
                  </button>
                </div>

                {/* Color & Elo Presets */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'w', label: 'Play White' },
                        { id: 'b', label: 'Play Black' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setUserSide(opt.id);
                          setFlipped(opt.id === 'b');
                        }}
                        className={`py-1.5 rounded-[4px] text-xs font-medium cursor-pointer border transition ${
                          userSide === opt.id
                            ? 'bg-[#c9964a] border-[#c9964a] text-[#14110e]'
                            : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {ELO_PRESETS.map((preset) => (
                      <button
                        key={preset.elo}
                        type="button"
                        onClick={() => setTargetElo(preset.elo)}
                        className={`px-2 py-0.5 rounded-[3px] font-mono text-[11px] tabular-nums cursor-pointer border transition ${
                          targetElo === preset.elo
                            ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                            : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Opening Sparring */}
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                    Spar an Opening
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SPARRING_OPENINGS.map((op) => {
                      const active =
                        op.lineUci.join(',') ===
                        forkMoves.map((m) => m.uci).join(',');
                      return (
                        <button
                          key={op.name}
                          type="button"
                          onClick={() => {
                            setShowSetup(false);
                            navigate(
                              buildForkPlayUrl({
                                lineUci: op.lineUci,
                                side: userSide,
                                elo: targetElo,
                                mode,
                              }),
                            );
                          }}
                          className={`px-2 py-1 rounded-[3px] text-[11px] font-medium cursor-pointer border transition ${
                            active
                              ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                              : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                          }`}
                        >
                          {op.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom FEN Loader */}
                <form onSubmit={handleLoadSetupFen} className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={setupFenInput}
                      onChange={(e) => setSetupFenInput(e.target.value)}
                      placeholder="Paste custom FEN to drill..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 min-h-[44px] lg:min-h-0 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-base lg:text-[11px] font-mono text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
                    />
                    <button
                      type="submit"
                      disabled={!setupFenInput.trim()}
                      className="px-2.5 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-40 text-[11px] font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer shrink-0"
                    >
                      Load FEN
                    </button>
                  </div>
                  {setupFenError && (
                    <p className="text-[11px] text-[#e79d92]">
                      {setupFenError}
                    </p>
                  )}
                </form>
              </div>
            )}

            {/* Beginner 3-Second Safety Check */}
            {skillLevel === 'beginner' && !headOutcome.isGameOver && (
              <div className="bg-[#12100e] rounded-md border border-[#ede6d6]/[0.08] border-l-2 border-l-[#c9964a] px-3 py-2 text-[11px] text-[#a89f91] space-y-1">
                <div className="font-semibold text-[#c9964a]">
                  3-Second Safety Check before you move:
                </div>
                <p>
                  Check{' '}
                  <span className="text-[#ede6d6] font-medium">Checks</span> ·{' '}
                  <span className="text-[#ede6d6] font-medium">Captures</span> ·{' '}
                  <span className="text-[#ede6d6] font-medium">Threats</span>
                  {threatReport?.summary ? ` — ${threatReport.summary}` : ''}
                </p>
              </div>
            )}

            {/* Bot Calibration / Turn Status Card */}
            {mode === 'bot' ? (
              <div className="bg-[#12100e] rounded-md border border-[#ede6d6]/[0.09] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Swords className="w-4 h-4 text-[#c9964a] shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#ede6d6]">
                          Computer Opponent
                        </span>
                        {isBotThinking && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#c9964a]">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Thinking...
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#a89f91] truncate">
                        Playing as{' '}
                        <span className="text-[#ede6d6] font-medium">
                          {userSide === 'w' ? 'White' : 'Black'}
                        </span>
                        {config.opponentElo
                          ? ` vs ${config.opponentName} (${config.opponentElo}) + 50`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-[#161311] rounded-[4px] border border-[#ede6d6]/[0.09] p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTargetElo((e) => Math.max(250, e - 50))
                      }
                      disabled={targetElo <= 250}
                      title="Lower computer Elo by 50"
                      aria-label="Lower computer Elo by 50"
                      className="w-10 h-10 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                    </button>
                    <span className="px-1.5 font-mono text-xs font-medium text-[#c9964a] tabular-nums">
                      {targetElo} Elo
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setTargetElo((e) => Math.min(2800, e + 50))
                      }
                      disabled={targetElo >= 2800}
                      title="Raise computer Elo by 50"
                      aria-label="Raise computer Elo by 50"
                      className="w-10 h-10 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                    </button>
                  </div>
                </div>

                {statusBanner && (
                  <div
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border text-xs font-medium ${statusBanner.cls}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 shrink-0" />
                      {statusBanner.text}
                    </span>
                    <button
                      type="button"
                      onClick={handleRestartFork}
                      className="px-2 py-1 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Retry Position
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={forkMoves.length === 0 || isBotThinking}
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.09] cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                  </button>

                  {!headOutcome.isGameOver && !isBotThinking && (
                    <button
                      type="button"
                      onClick={handleShowHint}
                      disabled={liveLines.length === 0}
                      className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-xs font-medium text-[#c9964a] border border-[#ede6d6]/[0.09] cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      Hint
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSwapSides}
                    className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#c9964a]" />
                    Swap Sides
                  </button>

                  <button
                    type="button"
                    disabled={forkMoves.length === 0}
                    onClick={handleRestartFork}
                    className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] cursor-pointer ml-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                </div>
              </div>
            ) : (
              /* Free Board Engine Panel */
              <div className="bg-[#12100e] rounded-md border border-[#ede6d6]/[0.09] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#c9964a]" />
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#ede6d6]">
                      Analysis Board
                    </span>
                    {skillLevel !== 'beginner' && (
                      <span className="px-1.5 py-0.5 rounded-[3px] bg-[#1c1815] font-mono text-[10px] text-[#a89f91] tabular-nums">
                        {isLiveSearching && (liveLines[0]?.depth ?? 0) === 0
                          ? 'Thinking...'
                          : `Depth ${liveLines[0]?.depth ?? 0}`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={forkMoves.length === 0}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-[11px] font-medium text-[#ede6d6] border border-[#ede6d6]/[0.09] cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={forkMoves.length === 0}
                      onClick={handleRestartFork}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-[11px] font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.09] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                </div>

                {statusBanner && (
                  <div
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border text-xs font-medium ${statusBanner.cls}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 shrink-0" />
                      {statusBanner.text}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  {liveLines.length === 0 ? (
                    <div className="text-xs text-[#756c60] py-1">
                      Play either side on the board or click an analysis move...
                    </div>
                  ) : (
                    liveLines.map((line) => {
                      const evalStr = evalToDisplay(line.score);
                      const isWhiteBest =
                        line.score.terminalWinner === 'w' ||
                        (line.score.mate != null && line.score.mate > 0) ||
                        (line.score.cp ?? 0) >= 20;
                      return (
                        <div
                          key={line.multipv}
                          onMouseEnter={() =>
                            setPreviewUciMove(line.pvUci[0] ?? null)
                          }
                          onMouseLeave={() => setPreviewUciMove(null)}
                          className="flex items-center gap-2 px-2 py-1.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.06] transition"
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] font-mono text-[11px] font-medium tabular-nums min-w-[44px] text-center shrink-0 ${
                              isWhiteBest
                                ? 'bg-[#ede6d6] text-[#14110e]'
                                : 'bg-[#25201b] text-[#ede6d6]'
                            }`}
                          >
                            {evalStr}
                          </span>
                          <div className="flex items-center gap-1 overflow-x-auto font-mono text-xs text-[#a89f91] whitespace-nowrap">
                            {line.pvSan.length === 0 ? (
                              <span className="text-[#756c60]">Game over</span>
                            ) : (
                              line.pvSan.slice(0, 7).map((san, idx) => (
                                <button
                                  key={`${line.multipv}-${idx}`}
                                  type="button"
                                  disabled={!isLiveHead}
                                  onClick={() =>
                                    handlePlayEngineLine(line.pvUci, idx)
                                  }
                                  className="min-h-[36px] lg:min-h-0 px-2 lg:px-1 py-1 lg:py-0.5 rounded-[3px] hover:bg-[#c9964a]/20 hover:text-[#ede6d6] disabled:opacity-45 cursor-pointer transition"
                                >
                                  {san}
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Move List */}
            <div className="bg-[#12100e] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden">
              <div className="px-3 py-2 border-b border-[#ede6d6]/[0.07] flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                <span>Move List</span>
                <span className="tabular-nums">
                  {config.prefixPlies.length > 0
                    ? `${config.prefixPlies.length} orig + `
                    : ''}
                  {forkMoves.length} new
                </span>
              </div>

              {timelineRows.length === 0 ? (
                <div className="p-4 text-xs text-[#756c60] text-center">
                  Make a move on the board to begin this practice game.
                </div>
              ) : (
                <div className="lg:max-h-[250px] lg:overflow-y-auto divide-y divide-[#ede6d6]/[0.05]">
                  {timelineRows.map((row) => (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-[40px_1fr_1fr] items-center text-xs"
                    >
                      <div className="px-2.5 py-1.5 text-[#756c60] font-mono tabular-nums bg-[#161311] h-full flex items-center justify-center">
                        {row.moveNumber}.
                      </div>
                      {[row.white, row.black].map((cell, idx) => {
                        if (!cell) {
                          return (
                            <div
                              key={`empty-${row.moveNumber}-${idx}`}
                              className="px-2 py-1.5"
                            />
                          );
                        }
                        const isActive = cell.index === effectiveIndex;
                        return (
                          <button
                            key={cell.index}
                            ref={isActive ? activeMoveRef : undefined}
                            type="button"
                            onClick={() => goToTimelinePly(cell.index)}
                            className={`flex items-center justify-between gap-1 px-2.5 min-h-[40px] lg:min-h-0 py-2 lg:py-1.5 text-left transition cursor-pointer ${
                              isActive
                                ? 'bg-[#c9964a]/20 text-[#ede6d6] font-semibold'
                                : cell.isForkMove
                                  ? 'hover:bg-[#1c1815] text-[#ede6d6] font-medium'
                                  : 'hover:bg-[#1c1815] text-[#756c60] font-medium'
                            }`}
                          >
                            <span className="font-mono truncate">{cell.san}</span>
                            {cell.isForkMove &&
                              cell.index === config.prefixPlies.length + 1 && (
                                <span className="font-mono text-[9px] uppercase px-1 py-0.2 rounded-[2px] bg-[#c9964a]/20 text-[#c9964a] shrink-0">
                                  new
                                </span>
                              )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Finish & Review Game */}
            <div className="bg-[#12100e] rounded-md border border-[#ede6d6]/[0.09] p-3 space-y-2">
              <button
                type="button"
                disabled={timelineItems.length === 0 || isSaving}
                onClick={handleSaveAndReviewFork}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-45 text-xs font-semibold text-[#14110e] cursor-pointer transition"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Finish &amp; Review Game</span>
              </button>
              <p className="text-[11px] text-[#756c60] leading-snug text-center">
                Saves this practice game locally so you can review every move.
              </p>
            </div>

            {/* Collapsible Coach */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowCoachPanel((prev) => !prev)}
                className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[4px] bg-[#12100e] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] cursor-pointer transition"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#c9964a]" />
                  Ask Coach about this position
                </span>
                <span className="font-mono text-[10px] text-[#c9964a]">
                  {showCoachPanel ? 'Hide' : 'Open'}
                </span>
              </button>

              {showCoachPanel && (
                <AgentCoachPanel
                  context={{
                    mode: 'play',
                    fen: activeFen,
                    userColor: userSide,
                    userHandle,
                    meta: config.sourceMeta,
                    liveLines,
                  }}
                  contextKey={`${config.sessionKey}:${effectiveIndex}`}
                  onSelectSuggestedMove={(san) => {
                    try {
                      const chess = new Chess(activeFen);
                      const m = chess.move(san);
                      if (m) {
                        handleUserMove(
                          m.from,
                          m.to,
                          m.promotion as PieceType | undefined,
                        );
                      }
                    } catch {
                      // ignore invalid san
                    }
                  }}
                  compact
                />
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* Mobile Setup & Opening Sparring Bottom Sheet */}
      <MobileBottomSheet
        open={showMobileSetup}
        onClose={() => setShowMobileSetup(false)}
        title="Setup & Opening Sparring"
      >
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Mode
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'bot', label: 'Play vs Computer' },
                { id: 'sandbox', label: 'Free Board' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`min-h-[44px] rounded-[4px] border text-xs font-medium cursor-pointer ${
                  mode === opt.id
                    ? 'bg-[#c9964a] border-[#c9964a] text-[#14110e] font-semibold'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#ede6d6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Your Side
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'w', label: 'Play White' },
                { id: 'b', label: 'Play Black' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setUserSide(opt.id);
                  setFlipped(opt.id === 'b');
                }}
                className={`min-h-[44px] rounded-[4px] border text-xs font-medium cursor-pointer ${
                  userSide === opt.id
                    ? 'bg-[#c9964a]/20 border-[#c9964a]/55 text-[#ede6d6]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Computer Strength ({targetElo} Elo)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {ELO_PRESETS.map((preset) => (
              <button
                key={preset.elo}
                type="button"
                onClick={() => setTargetElo(preset.elo)}
                className={`min-h-[40px] px-2 rounded-[4px] border font-mono text-[11px] tabular-nums cursor-pointer ${
                  targetElo === preset.elo
                    ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Spar an Opening
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SPARRING_OPENINGS.map((op) => {
              const active =
                op.lineUci.join(',') === forkMoves.map((m) => m.uci).join(',');
              return (
                <button
                  key={op.name}
                  type="button"
                  onClick={() => {
                    setShowMobileSetup(false);
                    navigate(
                      buildForkPlayUrl({
                        lineUci: op.lineUci,
                        side: userSide,
                        elo: targetElo,
                        mode,
                      }),
                    );
                  }}
                  className={`min-h-[40px] px-3 rounded-[4px] border text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                      : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
                  }`}
                >
                  {op.name}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            handleLoadSetupFen(e);
            setShowMobileSetup(false);
          }}
          className="space-y-2 pt-2 border-t border-[#ede6d6]/[0.08]"
        >
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Custom FEN Position
          </span>
          <input
            type="text"
            value={setupFenInput}
            onChange={(e) => setSetupFenInput(e.target.value)}
            placeholder="Paste custom FEN to drill..."
            className="w-full min-h-[44px] px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base font-mono text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
          />
          {setupFenError && (
            <p className="text-xs text-[#e79d92]">{setupFenError}</p>
          )}
          <button
            type="submit"
            disabled={!setupFenInput.trim()}
            className="w-full min-h-[44px] rounded-[4px] bg-[#c9964a] disabled:opacity-40 text-xs font-semibold text-[#14110e] cursor-pointer"
          >
            Load FEN
          </button>
        </form>
      </MobileBottomSheet>

      {/* Mobile Practice Options Bottom Sheet */}
      <MobileBottomSheet
        open={showMobileOptions}
        onClose={() => setShowMobileOptions(false)}
        title="Board & Export Options"
      >
        <div className="grid grid-cols-2 gap-2">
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

          <button
            type="button"
            onClick={() => setShowEval((prev) => !prev)}
            className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${
              showEval
                ? 'bg-[#c9964a]/15 border-[#c9964a]/45 text-[#ede6d6]'
                : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91]'
            }`}
          >
            {showEval ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>Eval Bar: {showEval ? 'On' : 'Off'}</span>
          </button>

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

          {canForkViewedPosition && (
            <Link
              to={recursiveForkUrl}
              onClick={() => setShowMobileOptions(false)}
              className="min-h-[44px] px-3 rounded-[4px] bg-[#1c1815] border border-[#c9964a]/40 text-xs font-medium text-[#c9964a] inline-flex items-center justify-center gap-2"
            >
              <GitFork className="w-4 h-4" />
              <span>Branch Line</span>
            </Link>
          )}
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

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#ede6d6]/[0.08]">
          <button
            type="button"
            onClick={() => {
              handleCopyFen();
              setShowMobileOptions(false);
            }}
            className="min-h-[44px] rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedFen ? 'Copied' : 'FEN'}</span>
          </button>
          <button
            type="button"
            disabled={timelineItems.length === 0}
            onClick={() => {
              handleCopyPgn();
              setShowMobileOptions(false);
            }}
            className="min-h-[44px] rounded-[4px] bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedPgn ? 'Copied' : 'PGN'}</span>
          </button>
          <button
            type="button"
            disabled={timelineItems.length === 0}
            onClick={() => {
              handleDownloadPgn();
              setShowMobileOptions(false);
            }}
            className="min-h-[44px] rounded-[4px] bg-[#1c1815] disabled:opacity-40 border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.pgn</span>
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
};
