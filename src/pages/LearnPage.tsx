import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  Swords,
  XCircle,
} from 'lucide-react';
import { ChessBoard } from '../components/ChessBoard';
import { useGameVault } from '../context/GameVaultContext';
import { ChessPiece } from '../components/ChessPieces';
import type { PieceType } from '../types/chess';
import { buildForkPlayUrl } from '../utils/gameRoutes';
import { soundManager } from '../utils/sound';

interface InteractiveLesson {
  id: string;
  title: string;
  subtitle: string;
  bullets: string[];
  fen: string;
  goalPrompt: string;
  acceptedUci: string[];
  successMessage: string;
  hintSquare?: string;
  threatSquares?: string[];
  threatArrow?: { from: string; to: string } | null;
  bestMoveArrow?: { from: string; to: string } | null;
}

const LESSONS: InteractiveLesson[] = [
  {
    id: 'free-pieces',
    title: '1. Piece Values & Free Pieces',
    subtitle:
      'Every piece has a rough point value. Never give up a stronger piece for a weaker one — and always check for free pieces!',
    bullets: [
      'Before moving, scan for opponent pieces sitting on undefended squares.',
      'Even a single extra Knight or Bishop (+3) is usually enough to win the game.',
    ],
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 3 4',
    goalPrompt: 'Black just moved the Queen to h4. Spot and take the free Queen!',
    acceptedUci: ['f3h4'],
    successMessage: 'Great eye! Your Knight captured the undefended Queen (+9 points).',
    threatSquares: ['h4'],
    hintSquare: 'f3',
  },
  {
    id: 'opening-rules',
    title: '2. The 3 Golden Opening Rules',
    subtitle:
      'You do not need to memorize openings. Just follow these 3 timeless habits in your first 10 moves:',
    bullets: [
      '1. Put a pawn in the center (e4 or d4) to claim space.',
      '2. Develop Knights and Bishops out toward the middle — do not move the same piece twice.',
      '3. Castle early so your King is tucked safely behind pawns.',
    ],
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    goalPrompt:
      'Your Knights and Bishop are out and the center is covered. Finish the 3rd Golden Rule: Castle kingside!',
    acceptedUci: ['e1g1'],
    successMessage:
      'Perfect! Castling tucks your King behind three pawns and activates your h1 Rook.',
    bestMoveArrow: { from: 'e1', to: 'g1' },
    hintSquare: 'e1',
  },
  {
    id: 'blunder-check',
    title: '3. The 3-Second Safety Check',
    subtitle:
      'Most beginner games are decided by one-move blunders. Before clicking your move, check three things:',
    bullets: [
      '1. Checks: Can my opponent check my King?',
      '2. Captures: Are any of my pieces undefended?',
      '3. Threats: What checkmate or capture did my opponent’s last move create?',
    ],
    fen: 'r1b1k1nr/pppp1ppp/2n2q2/2b1p3/2B1P3/2NP4/PPP2PPP/R1BQK1NR w KQkq - 2 5',
    goalPrompt:
      'Black is threatening Qxf2# checkmate next move! Block the attack safely on the board.',
    acceptedUci: ['g1f3', 'c1e3', 'd1e2', 'd1f3'],
    successMessage:
      'Saved! Always spot what your opponent is threatening before playing your own plan.',
    threatArrow: { from: 'f6', to: 'f2' },
    threatSquares: ['f2'],
  },
  {
    id: 'tactics-pin-fork',
    title: '4. Essential Tactics: Pin & Fork',
    subtitle:
      'Tactics win material by attacking two targets at once or freezing a valuable piece against the King.',
    bullets: [
      'Fork: One piece (often a Knight) attacks two enemy targets at the same time.',
      'Pin: A Bishop, Rook, or Queen traps an enemy piece that cannot legally move away because the King sits behind it.',
    ],
    fen: '4k3/3q1ppp/8/8/2B5/8/8/6K1 w - - 0 1',
    goalPrompt:
      'Pin the Black Queen to the King so it cannot escape!',
    acceptedUci: ['c4b5'],
    successMessage:
      'Text-book pin! Bb5 attacks the Queen on d7, and Black cannot move the Queen away because of the King behind it on e8.',
    hintSquare: 'c4',
    threatSquares: ['d7'],
  },
  {
    id: 'first-checkmates',
    title: '5. Your First Checkmates',
    subtitle:
      'To deliver checkmate, team up two pieces (like Queen + Bishop) or trap a King stuck behind its own pawns.',
    bullets: [
      'Helper Checkmate: Put your Queen right in front of the King while another piece guards the Queen.',
      'Back-Rank Checkmate: Attack the 8th rank when the enemy King has no escape pawn gap.',
    ],
    fen: 'r4rk1/ppp2ppp/2n5/p2p4/8/2Q5/PB3PPP/R4RK1 w - - 0 2',
    goalPrompt:
      'Your Bishop on b2 supports the g7 square. Deliver checkmate in 1 move!',
    acceptedUci: ['c3g7'],
    successMessage:
      'Checkmate! Qxg7# wins instantly because the Bishop on b2 defends your Queen.',
    hintSquare: 'c3',
  },
];

const PIECE_VALUES_LIST: { type: PieceType; name: string; pts: string }[] = [
  { type: 'p', name: 'Pawn', pts: '1 pt' },
  { type: 'n', name: 'Knight', pts: '3 pts' },
  { type: 'b', name: 'Bishop', pts: '3 pts' },
  { type: 'r', name: 'Rook', pts: '5 pts' },
  { type: 'q', name: 'Queen', pts: '9 pts' },
  { type: 'k', name: 'King', pts: 'Game' },
];

export const LearnPage: React.FC = () => {
  const { boardTheme } = useGameVault();
  const [lessonIdx, setLessonIdx] = useState(0);
  const lesson = LESSONS[lessonIdx];

  const [fen, setFen] = useState(lesson.fen);
  const [status, setStatus] = useState<'prompt' | 'wrong' | 'solved'>('prompt');
  const [wrongSan, setWrongSan] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    document.title = 'Chess Basics — KnightLens';
  }, []);

  const selectLesson = (idx: number) => {
    const next = LESSONS[idx];
    setLessonIdx(idx);
    setFen(next.fen);
    setStatus('prompt');
    setWrongSan(null);
    setShowHint(false);
  };

  const handleMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (status === 'solved') return false;
    const chess = new Chess(fen);
    try {
      const m = chess.move({ from, to, promotion });
      if (!m) return false;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      if (lesson.acceptedUci.includes(uci)) {
        soundManager.play(chess.isCheckmate() ? 'gameEnd' : 'success');
        setFen(chess.fen());
        setStatus('solved');
        setWrongSan(null);
        return true;
      }
      soundManager.play('error');
      setWrongSan(m.san);
      setStatus('wrong');
      return false;
    } catch {
      return false;
    }
  };

  const practiceUrl = buildForkPlayUrl({
    fen: lesson.fen,
    side: 'w',
    elo: 600,
    mode: 'sandbox',
  });

  return (
    <main className="max-w-[1160px] w-full mx-auto px-3 sm:px-8 py-3 sm:py-8 space-y-3 sm:space-y-6">
      {/* Open Editorial Header */}
      <header className="border-b border-[#ede6d6]/[0.09] pb-3 sm:pb-5 flex flex-col md:flex-row md:items-end md:justify-between gap-3 sm:gap-4">
        <div className="space-y-1 sm:space-y-1.5">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
            5 SHORT CHAPTERS · PLAY TO SOLVE
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6]">
            Chess Fundamentals
          </h1>
          <p className="hidden sm:block text-sm text-[#a89f91] max-w-2xl">
            Short, hands-on drills to cut out blunders, spot simple tactics, and play confident opening moves.
          </p>
        </div>

        <Link
          to="/puzzles"
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] transition shrink-0 w-full sm:w-auto"
        >
          <span>Try Beginner Puzzles</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      {/* Mobile Collapsible Piece Values Reference (keeps board above fold) */}
      <details className="lg:hidden border-b border-[#ede6d6]/[0.08] pb-2.5">
        <summary className="min-h-[40px] flex items-center justify-between text-xs font-medium text-[#a89f91] cursor-pointer list-none">
          <span>Piece Values Reference (P=1, N/B=3, R=5, Q=9)</span>
          <span className="font-mono text-[10px] text-[#c9964a]">Show</span>
        </summary>
        <div className="grid grid-cols-3 gap-2 pt-2">
          {PIECE_VALUES_LIST.map((p) => (
            <div
              key={p.type}
              className="rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.08] py-2 px-2 flex items-center gap-1.5"
            >
              <div className="w-6 h-6 shrink-0">
                <ChessPiece color="w" type={p.type} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#ede6d6] truncate">
                  {p.name}
                </div>
                <div className="font-mono text-[10px] text-[#c9964a]">
                  {p.pts}
                </div>
              </div>
            </div>
          ))}
        </div>
      </details>

      {/* Desktop Piece Values Hairline Strip */}
      <section className="hidden lg:grid grid-cols-6 border-b border-[#ede6d6]/[0.09] divide-x divide-[#ede6d6]/[0.07]">
        {PIECE_VALUES_LIST.map((p) => (
          <div key={p.type} className="py-3 px-2.5 flex items-center gap-2.5">
            <div className="w-7 h-7 shrink-0">
              <ChessPiece color="w" type={p.type} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#ede6d6] truncate">
                {p.name}
              </div>
              <div className="font-mono text-[11px] text-[#c9964a]">{p.pts}</div>
            </div>
          </div>
        ))}
      </section>

      {/* Mobile Horizontal Chapter Selector + Live Goal & Feedback Above Board */}
      <div className="lg:hidden space-y-2.5">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1 -mx-3 px-3 border-b border-[#ede6d6]/[0.08]">
          {LESSONS.map((l, idx) => {
            const active = idx === lessonIdx;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => selectLesson(idx)}
                className={`shrink-0 whitespace-nowrap min-h-[44px] px-3 py-2 text-xs font-medium cursor-pointer border-b-2 transition flex items-center ${
                  active
                    ? 'text-[#ede6d6] border-[#c9964a]'
                    : 'text-[#756c60] hover:text-[#a89f91] border-transparent'
                }`}
              >
                <span className="font-mono text-[10px] mr-1.5 text-[#c9964a]">
                  0{idx + 1}
                </span>
                {l.title.replace(/^\d+\.\s*/, '')}
              </button>
            );
          })}
        </div>

        <div className="rounded-[5px] bg-[#161311] border border-[#ede6d6]/[0.09] px-3 py-2.5 space-y-1.5">
          {status === 'solved' ? (
            <div className="flex items-start gap-2 text-xs text-[#c5d9b8]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#7fa36b]" />
              <span>{lesson.successMessage}</span>
            </div>
          ) : status === 'wrong' ? (
            <div className="flex items-center gap-2 text-xs text-[#e79d92]">
              <XCircle className="w-4 h-4 shrink-0 text-[#c85a4a]" />
              <span>
                <strong className="font-mono">{wrongSan}</strong> doesn&apos;t solve the goal — try another move.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2 text-xs text-[#ede6d6]">
              <ShieldAlert className="w-4 h-4 text-[#c9964a] shrink-0 mt-0.5" />
              <span className="font-medium leading-snug">{lesson.goalPrompt}</span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Board + Numbered Chapter Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] gap-5 lg:gap-8 items-start">
        <div className="w-full max-w-[540px] mx-auto space-y-2.5">
          <ChessBoard
            fen={fen}
            flipped={false}
            theme={boardTheme}
            hintSquare={showHint ? lesson.hintSquare : null}
            threatSquares={status === 'solved' ? [] : lesson.threatSquares}
            threatArrow={status === 'solved' ? null : lesson.threatArrow}
            bestMoveArrow={status === 'solved' ? null : lesson.bestMoveArrow}
            interactive={status !== 'solved'}
            onUserMove={handleMove}
          />

          {/* Mobile Action Bar directly under board */}
          <div className="lg:hidden flex flex-wrap items-center gap-2">
            {lesson.hintSquare && status !== 'solved' && (
              <button
                type="button"
                onClick={() => setShowHint(true)}
                className="flex-1 min-h-[44px] px-3 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#c9964a] cursor-pointer"
              >
                Highlight Piece
              </button>
            )}
            <button
              type="button"
              onClick={() => selectLesson(lessonIdx)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 px-3 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <Link
              to={practiceUrl}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 px-3 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#a89f91]"
            >
              <Swords className="w-3.5 h-3.5 text-[#c9964a]" />
              Practice
            </Link>
            {lessonIdx < LESSONS.length - 1 && (
              <button
                type="button"
                onClick={() => selectLesson(lessonIdx + 1)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1 px-3.5 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] cursor-pointer"
              >
                Next Chapter
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <section className="space-y-4 lg:space-y-5">
          {/* Desktop Chapter Selector */}
          <div className="hidden lg:flex border-b border-[#ede6d6]/[0.08] flex-wrap gap-1">
            {LESSONS.map((l, idx) => {
              const active = idx === lessonIdx;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => selectLesson(idx)}
                  className={`px-3 py-2 text-xs font-medium cursor-pointer border-b-2 transition ${
                    active
                      ? 'text-[#ede6d6] border-[#c9964a]'
                      : 'text-[#756c60] hover:text-[#a89f91] border-transparent'
                  }`}
                >
                  <span className="font-mono text-[10px] mr-1.5 text-[#c9964a]">
                    0{idx + 1}
                  </span>
                  {l.title.replace(/^\d+\.\s*/, '')}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 sm:space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#ede6d6]">
              {lesson.title}
            </h2>
            <p className="text-sm text-[#a89f91] leading-relaxed">
              {lesson.subtitle}
            </p>
          </div>

          <ul className="space-y-2 border-l-2 border-[#c9964a]/60 pl-4 py-1">
            {lesson.bullets.map((b) => (
              <li
                key={b}
                className="text-xs text-[#ede6d6]/90 leading-relaxed"
              >
                {b}
              </li>
            ))}
          </ul>

          <div className="hidden lg:block bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#c9964a] shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-[#ede6d6] leading-relaxed">
                {lesson.goalPrompt}
              </p>
            </div>

            {status === 'wrong' && (
              <div className="flex items-center gap-2 p-2.5 rounded-[4px] bg-[#c85a4a]/15 border border-[#c85a4a]/35 text-xs text-[#e79d92]">
                <XCircle className="w-4 h-4 shrink-0 text-[#c85a4a]" />
                <span>
                  <strong className="font-mono">{wrongSan}</strong> doesn&apos;t solve the goal. Try another move on the board.
                </span>
              </div>
            )}

            {status === 'solved' && (
              <div className="flex items-start gap-2 p-2.5 rounded-[4px] bg-[#7fa36b]/15 border border-[#7fa36b]/35 text-xs text-[#c5d9b8]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#7fa36b]" />
                <span>{lesson.successMessage}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {lesson.hintSquare && status !== 'solved' && (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="px-3 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#c9964a] cursor-pointer"
                >
                  Highlight Piece
                </button>
              )}

              <button
                type="button"
                onClick={() => selectLesson(lessonIdx)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Board
              </button>

              <Link
                to={practiceUrl}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6]"
              >
                <Swords className="w-3.5 h-3.5 text-[#c9964a]" />
                Practice Position
              </Link>

              {lessonIdx < LESSONS.length - 1 && (
                <button
                  type="button"
                  onClick={() => selectLesson(lessonIdx + 1)}
                  className="ml-auto inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer"
                >
                  Next Chapter
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
