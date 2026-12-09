import { Chess } from 'chess.js';
import {
  analyzeBoardThreats,
  describeEvalPlainEnglish,
  describeMovePlainEnglish,
  detectMovePrinciple,
} from '../engine/chessHelpers';
import type { AgentConfig } from '../types/chess';
import {
  describePositionForAgent,
  type ChessAgentContext,
} from './chessContext';

const THEME_HINTS: Record<string, string> = {
  mate_in_1:
    'Look at every legal check on the enemy King — one forcing move ends the game right now.',
  mate_in_2:
    'Look for a forcing check or sacrifice that removes the King’s last defender or escape square.',
  mate_in_3:
    'Trace forced replies step by step: check where the enemy King can run before playing.',
  fork:
    'Look for a square where one piece attacks two valuable targets (often the King plus a Queen or Rook).',
  sacrifice:
    'Ask which piece is defending the opponent’s King or back rank — can you pull it away?',
  promotion:
    'Count how close your pawn is to the 8th rank and look for checks when it promotes.',
  hanging_piece:
    'Check every opponent piece to see if one of them has zero defenders.',
  check_and_win:
    'Start by looking at every legal check — checks force the opponent into a narrow response.',
  defensive_only_move:
    'Spot what your opponent is threatening right now, then find the cleanest move that stops it.',
};

function buildPuzzleReply(
  ctx: ChessAgentContext,
  promptLower: string,
): string {
  const p = ctx.puzzle;
  if (!p) {
    return 'Pick any puzzle from the list and tap Give me a hint whenever you want a nudge.';
  }

  const isSolved = ctx.puzzleSolved ?? p.status === 'solved';
  const wantsReveal =
    promptLower.includes('explain solution') ||
    promptLower.includes('show the solution') ||
    promptLower.includes('why does this work') ||
    promptLower.includes('reveal');

  if (isSolved || wantsReveal) {
    return [
      `**Solution (${p.title}):**`,
      `• **Winning moves:** \`${p.solutionSan.join(' ')}\``,
      `• **Why it works:** ${p.explanation || p.hintText}`,
      p.themes.length > 0
        ? `• **Pattern:** ${p.themes.map((t) => t.replace(/_/g, ' ')).join(', ')}.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const themeAdvice = p.themes
    .map((t) => THEME_HINTS[t])
    .filter(Boolean)
    .slice(0, 2);

  let checkNote = '';
  try {
    const chess = new Chess(p.fen);
    const checks = chess
      .moves()
      .filter((m) => m.includes('+') || m.includes('#'));
    const captures = chess.moves().filter((m) => m.includes('x'));
    checkNote = `For ${p.solverColor === 'w' ? 'White' : 'Black'}, there ${
      checks.length === 1 ? 'is' : 'are'
    } ${checks.length} legal check${checks.length === 1 ? '' : 's'} and ${captures.length} capture${captures.length === 1 ? '' : 's'} to inspect.`;
  } catch {
    checkNote = '';
  }

  return [
    `**Hint (No Spoilers):**`,
    `• ${p.hintText}`,
    ...themeAdvice.map((t) => `• ${t}`),
    checkNote ? `• ${checkNote}` : '',
    `Ask yourself: *what forcing move leaves my opponent with no good answer?*`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildInsightsReply(
  ctx: ChessAgentContext,
  promptLower: string,
): string {
  const ins = ctx.insights;
  if (!ins || ins.totalGames === 0) {
    return 'You do not have saved games yet. Import a game or start with the 5-minute Chess Basics on Learn!';
  }

  const topRecs = ins.recommendations.slice(0, 3);
  const weakPhase = ins.phaseAvg.weakestPhase;

  if (promptLower.includes('7-day') || promptLower.includes('plan')) {
    return [
      `**7-Day KnightLens Study Plan${ctx.userHandle ? ` for ${ctx.userHandle}` : ''}**`,
      `Based on ${ins.totalGames} games (${ins.winRate}% win rate${ins.avgAccuracy != null ? `, ${ins.avgAccuracy}% avg accuracy` : ''}):`,
      `• **Days 1–2 (Cut Big Mistakes):** ${topRecs[0] ? `${topRecs[0].title} — ${topRecs[0].drill}` : 'Play 10 Beginner puzzles on Puzzles before starting games.'}`,
      `• **Days 3–4 (Weakest Phase):** ${weakPhase ? `Focus on your ${weakPhase} (${ins.phaseAvg[weakPhase]}% avg accuracy). Review 3 recent games and click Try Better Move on your mistakes.` : 'Click Review Next 5 Games on Progress to measure your Opening, Middlegame, and Endgame accuracy.'}`,
      `• **Days 5–6 (Practice Against Computer):** On any tough mistake in a game, click Play from Here to replay that exact position against a calibrated opponent.`,
      `• **Day 7 (Review):** Filter your Puzzles by Needs Review and re-solve any missed tactics.`,
    ].join('\n');
  }

  return [
    `**Your Progress Summary (${ins.totalGames} games):**`,
    `• Record: **${ins.wins}W · ${ins.draws}D · ${ins.losses}L** (${ins.winRate}% win rate).`,
    ins.castlingRate != null
      ? `• King safety: You castled by move 12 in **${ins.castlingRate}%** of reviewed games.`
      : '',
    ...topRecs.map(
      (r, idx) =>
        `• **Priority ${idx + 1} — ${r.title}** (${r.metric}): ${r.drill}`,
    ),
  ]
    .filter(Boolean)
    .join('\n');
}

function buildBoardPositionReply(
  ctx: ChessAgentContext,
  promptLower: string,
  coachStyle: AgentConfig['coachStyle'],
): string {
  const fen = ctx.fen;
  if (!fen) {
    return 'Open any game position or puzzle board to ask about it.';
  }

  const pos = describePositionForAgent(fen);
  const threats = analyzeBoardThreats(fen);
  const topLine = ctx.liveLines?.[0];
  const m = ctx.analyzedMove;

  let capturesCount = 0;
  let checksCount = 0;
  try {
    const chess = new Chess(fen);
    for (const mv of chess.moves()) {
      if (mv.includes('x')) capturesCount++;
      if (mv.includes('+') || mv.includes('#')) checksCount++;
    }
  } catch {
    // ignore
  }

  const lines: string[] = [];

  if (m && ctx.mode === 'review') {
    const plainDesc = describeMovePlainEnglish(m.fenBefore, m.uci);
    const evalHuman = describeEvalPlainEnglish(m.evalAfter, ctx.userColor);
    const signMove = `${m.moveNumber}${m.color === 'w' ? '.' : '...'}${m.san}`;
    lines.push(
      `**${signMove}** (${evalHuman.headline})${plainDesc ? ` — ${plainDesc}.` : ':'} ${m.coachComment}`,
    );

    if (
      m.bestMoveSan &&
      m.bestMoveUci &&
      m.bestMoveSan !== m.san &&
      (m.classification === 'inaccuracy' ||
        m.classification === 'mistake' ||
        m.classification === 'miss' ||
        m.classification === 'blunder')
    ) {
      const bestPlain = describeMovePlainEnglish(m.fenBefore, m.bestMoveUci);
      lines.push(
        `• **Better move:** **${m.bestMoveSan}**${bestPlain ? ` (${bestPlain})` : ''}.`,
      );
    }
  } else {
    const evalHeadline = topLine
      ? describeEvalPlainEnglish(topLine.score, ctx.userColor).headline
      : pos.materialSummary;
    lines.push(
      `**${pos.turnLabel} to move**${pos.inCheck ? ' (in check!)' : ''} · ${evalHeadline}.`,
    );
  }

  if (threats.summary) {
    lines.push(`• **Safety check:** ${threats.summary}`);
  }

  if (topLine && topLine.pvSan.length > 0 && topLine.pvUci[0]) {
    const bestSan = topLine.pvSan[0];
    const bestUci = topLine.pvUci[0];
    const bestPlain = describeMovePlainEnglish(fen, bestUci);
    const principle = detectMovePrinciple(fen, bestUci, fen);

    if (
      coachStyle === 'socratic' &&
      !promptLower.includes('best') &&
      !promptLower.includes('plan')
    ) {
      lines.push(
        `• **What to look for:** Scan your ${checksCount} check(s) and ${capturesCount} capture(s) before choosing your move.`,
      );
    } else {
      lines.push(
        `• **Strongest idea:** **${bestSan}**${bestPlain ? ` — ${bestPlain}` : ''}.${principle ? ` ${principle}` : ''}`,
      );
    }
  }

  if (
    (promptLower.includes('threat') || promptLower.includes('unsafe')) &&
    !threats.summary
  ) {
    lines.push(
      `• **Safety check:** None of your pieces look completely undefended right now, though ${checksCount > 0 ? `watch the ${checksCount} available check(s)` : 'stay alert for forks and back-rank checks'}.`,
    );
  }

  return lines.join('\n');
}

export function generateLocalCoachReply(
  ctx: ChessAgentContext,
  userPrompt: string,
  coachStyle: AgentConfig['coachStyle'] = 'concise',
): string {
  const promptLower = userPrompt.trim().toLowerCase();

  if (ctx.mode === 'puzzle') {
    return buildPuzzleReply(ctx, promptLower);
  }

  if (ctx.mode === 'insights' || (!ctx.fen && ctx.insights)) {
    return buildInsightsReply(ctx, promptLower);
  }

  return buildBoardPositionReply(ctx, promptLower, coachStyle);
}
