import { Chess } from 'chess.js';
import { evalToDisplay } from '../engine/classifier';
import { getMaterialState } from '../engine/pgnUtils';
import type {
  AgentConfig,
  AnalyzedMove,
  ChessPuzzle,
  CoachInsights,
  EngineLine,
  GameMeta,
  PieceColor,
} from '../types/chess';

export interface ChessAgentContext {
  mode: 'review' | 'play' | 'puzzle' | 'insights';
  fen?: string;
  userColor?: PieceColor | null;
  userHandle?: string;
  meta?: Partial<GameMeta>;
  liveLines?: EngineLine[];
  analyzedMove?: AnalyzedMove | null;
  puzzle?: ChessPuzzle | null;
  puzzleSolved?: boolean;
  insights?: CoachInsights | null;
}

export function describePositionForAgent(fen: string): {
  turnLabel: string;
  inCheck: boolean;
  legalMoves: string[];
  materialSummary: string;
} {
  try {
    const chess = new Chess(fen);
    const turnLabel = chess.turn() === 'w' ? 'White' : 'Black';
    const inCheck = chess.inCheck();
    const legalMoves = chess.moves();
    const mat = getMaterialState(fen);
    const materialSummary =
      mat.whiteAdvantage === 0
        ? 'Equal material'
        : mat.whiteAdvantage > 0
          ? `White ahead by +${mat.whiteAdvantage} pawn points`
          : `Black ahead by +${Math.abs(mat.whiteAdvantage)} pawn points`;

    return { turnLabel, inCheck, legalMoves, materialSummary };
  } catch {
    return {
      turnLabel: 'Unknown',
      inCheck: false,
      legalMoves: [],
      materialSummary: 'Unknown',
    };
  }
}

export function buildAgentSystemPrompt(
  ctx: ChessAgentContext,
  coachStyle: AgentConfig['coachStyle'] = 'concise',
): string {
  const parts: string[] = [
    'You are KnightLens AI Coach, a helpful chess study assistant.',
    coachStyle === 'socratic'
      ? 'Teaching style: Socratic — guide the student with questions and strategic ideas before giving direct variations.'
      : coachStyle === 'detailed'
        ? 'Teaching style: Detailed — explain tactical motifs, pawn structure, king safety, and key candidate moves thoroughly.'
        : 'Teaching style: Concise — keep answers clear, practical, and easy to act on at the board.',
    'STRICT GROUNDING RULE: Only suggest moves that appear in the Legal SAN Moves list (if provided). Never invent illegal squares or phantom moves.',
  ];

  if (ctx.meta?.white || ctx.meta?.black) {
    parts.push(
      `Game: ${ctx.meta.white ?? 'White'} vs ${ctx.meta.black ?? 'Black'}${ctx.meta.opening ? ` (${ctx.meta.opening})` : ''}.`,
    );
  }

  if (ctx.userColor) {
    parts.push(`Student color: ${ctx.userColor === 'w' ? 'White' : 'Black'}.`);
  }

  const isUnsolvedPuzzle =
    ctx.mode === 'puzzle' &&
    ctx.puzzle != null &&
    !(ctx.puzzleSolved ?? ctx.puzzle.status === 'solved');

  if (isUnsolvedPuzzle && ctx.puzzle) {
    parts.push(
      'CRITICAL PUZZLE RULE: The student has NOT solved this puzzle yet. Do NOT name or reveal the exact solution move or SAN sequence! Give progressive hints about motifs, weak squares, undefended pieces, or piece coordination.',
    );
    parts.push(
      `Puzzle metadata: Title="${ctx.puzzle.title}", Difficulty=${ctx.puzzle.difficulty} (${ctx.puzzle.rating}), Themes=[${ctx.puzzle.themes.join(', ')}], Built-in hint="${ctx.puzzle.hintText}".`,
    );
  } else if (ctx.mode === 'puzzle' && ctx.puzzle) {
    parts.push(
      `Solved Puzzle: "${ctx.puzzle.title}" · Solution: ${ctx.puzzle.solutionSan.join(' ')}. Explain why this combination works.`,
    );
  }

  if (ctx.fen) {
    const pos = describePositionForAgent(ctx.fen);
    parts.push(`FEN: ${ctx.fen}`);
    parts.push(
      `Side to move: ${pos.turnLabel}${pos.inCheck ? ' (IN CHECK)' : ''} · Material: ${pos.materialSummary}`,
    );
    if (!isUnsolvedPuzzle && pos.legalMoves.length > 0) {
      parts.push(`Legal SAN Moves: ${pos.legalMoves.slice(0, 60).join(', ')}`);
    }
  }

  if (!isUnsolvedPuzzle && ctx.liveLines && ctx.liveLines.length > 0) {
    const lineSummary = ctx.liveLines
      .slice(0, 3)
      .map(
        (l) =>
          `PV${l.multipv} (${evalToDisplay(l.score)}, d${l.depth}): ${l.pvSan.slice(0, 6).join(' ')}`,
      )
      .join(' | ');
    parts.push(`Stockfish MultiPV: ${lineSummary}`);
  }

  if (ctx.analyzedMove && ctx.mode === 'review') {
    const m = ctx.analyzedMove;
    parts.push(
      `Analyzed Move ${m.moveNumber}${m.color === 'w' ? '.' : '...'}${m.san} (${m.classification}): Eval ${evalToDisplay(m.evalBefore)} -> ${evalToDisplay(m.evalAfter)}, WinProb loss ${Math.round(m.winLoss)}%.`,
    );
    if (m.bestMoveSan) {
      parts.push(
        `Engine Best Move: ${m.bestMoveSan} · Line: ${m.bestLineSan.slice(0, 6).join(' ')}`,
      );
    }
    if (m.coachComment) {
      parts.push(`Engine note: ${m.coachComment}`);
    }
  }

  if (ctx.insights) {
    const ins = ctx.insights;
    parts.push(
      `Archive Insights${ctx.userHandle ? ` for ${ctx.userHandle}` : ''}: ${ins.totalGames} games (${ins.wins}W/${ins.draws}D/${ins.losses}L, ${ins.winRate}% win rate), ${ins.reviewedGames} Stockfish-reviewed, Avg Accuracy ${ins.avgAccuracy ?? 'N/A'}%, Castling by move 12: ${ins.castlingRate ?? 'N/A'}%, Weakest phase: ${ins.phaseAvg.weakestPhase ?? 'N/A'}.`,
    );
    if (ins.recommendations.length > 0) {
      parts.push(
        `Top Weaknesses: ${ins.recommendations
          .slice(0, 4)
          .map((r) => `[${r.severity}] ${r.title} (${r.metric}) — ${r.drill}`)
          .join(' ; ')}`,
      );
    }
  }

  return parts.join('\n');
}

export function extractLegalMovesFromText(
  text: string,
  fen?: string,
): string[] {
  if (!fen || !text) return [];
  let legalMoves: string[] = [];
  try {
    legalMoves = new Chess(fen).moves();
  } catch {
    return [];
  }
  if (legalMoves.length === 0) return [];

  const exactSet = new Set(legalMoves);
  const baseToExact = new Map<string, string>();
  for (const mv of legalMoves) {
    const base = mv.replace(/[+#!?]+$/g, '');
    if (!baseToExact.has(base)) {
      baseToExact.set(base, mv);
    }
  }

  const found: string[] = [];
  const seen = new Set<string>();
  const tokens = text.split(/\s+/);

  for (const raw of tokens) {
    const cleaned = raw
      .replace(/^[\s"'`([*]+/, '')
      .replace(/[\s"'`)\]*.,:;!?]+$/, '')
      .replace(/^\d+\.{1,3}/, '');
    if (!cleaned) continue;

    if (exactSet.has(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      found.push(cleaned);
      continue;
    }

    const stripped = cleaned.replace(/[+#!?]+$/g, '');
    const mapped = baseToExact.get(stripped);
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      found.push(mapped);
    }
  }

  return found;
}
