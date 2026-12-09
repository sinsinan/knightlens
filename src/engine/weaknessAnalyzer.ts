import { Chess, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  CoachInsights,
  CoachRecommendation,
  GameMeta,
  GameWeaknessSignals,
  OpeningStat,
  PieceColor,
  PieceType,
  StoredGameRecord,
  WeaknessExample,
} from '../types/chess';
import { countBoardPieces } from './pgnUtils';

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function tryApplyUci(
  fen: string,
  uci: string | null | undefined,
): { san: string; captured?: PieceType; piece: PieceType; to: string } | null {
  if (!uci || uci.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!m) return null;
    return {
      san: m.san,
      captured: m.captured as PieceType | undefined,
      piece: m.piece as PieceType,
      to: m.to,
    };
  } catch {
    return null;
  }
}

function isMoverPieceHung(
  move: AnalyzedMove,
  nextMove: AnalyzedMove | undefined,
  userColor: PieceColor,
): boolean {
  const enemy: PieceColor = userColor === 'w' ? 'b' : 'w';

  // 1. Check if opponent's best reply on the next ply captures a non-pawn piece
  const oppBestUci = nextMove?.bestMoveUci ?? nextMove?.uci;
  const oppBest = tryApplyUci(move.fenAfter, oppBestUci);
  if (oppBest?.captured && PIECE_VALUES[oppBest.captured] >= 3) {
    return true;
  }

  // 2. Check if the piece moved by the user landed on an attacked square without adequate defense
  if (move.piece !== 'p' && move.piece !== 'k') {
    try {
      const after = new Chess(move.fenAfter);
      const sq = move.to as Square;
      if (after.isAttacked(sq, enemy)) {
        const capVal = move.captured ? PIECE_VALUES[move.captured] : 0;
        if (PIECE_VALUES[move.piece] > capVal) {
          return true;
        }
      }
    } catch {
      return false;
    }
  }

  return false;
}

export function extractGameWeaknessSignals(
  gameId: string,
  moves: AnalyzedMove[],
  userColor: PieceColor,
  meta: GameMeta,
): GameWeaknessSignals {
  const opponent = userColor === 'w' ? meta.black : meta.white;

  let hangingPiecesCount = 0;
  let missedTacticsCount = 0;
  let missedMatesCount = 0;
  let earlyErrorsCount = 0;
  let castledByMove12 = false;
  let blownAdvantagesCount = 0;
  let defensiveErrorsCount = 0;
  let endgameErrorsCount = 0;

  const examples: WeaknessExample[] = [];

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (m.color !== userColor) continue;

    if (m.moveNumber <= 12 && (m.flags.includes('k') || m.flags.includes('q'))) {
      castledByMove12 = true;
    }

    const isError =
      m.classification === 'inaccuracy' ||
      m.classification === 'mistake' ||
      m.classification === 'miss' ||
      m.classification === 'blunder';

    const isMajorError =
      m.classification === 'mistake' ||
      m.classification === 'miss' ||
      m.classification === 'blunder';

    if (m.moveNumber <= 8 && isError) {
      earlyErrorsCount++;
      if (isMajorError) {
        examples.push({
          gameId,
          opponent,
          ply: m.ply,
          moveNumber: m.moveNumber,
          color: m.color,
          san: m.san,
          bestMoveSan: m.bestMoveSan,
          category: 'opening_errors',
          note: `Early opening slip on move ${m.moveNumber}`,
          winLoss: m.winLoss,
        });
      }
    }

    // Missed forced mate
    const mateBeforeForUser =
      m.evalBefore.mate !== null &&
      ((userColor === 'w' && m.evalBefore.mate > 0) ||
        (userColor === 'b' && m.evalBefore.mate < 0));

    const mateAfterStillQuick =
      m.isCheckmate ||
      (m.evalAfter.mate !== null &&
        ((userColor === 'w' && m.evalAfter.mate > 0) ||
          (userColor === 'b' && m.evalAfter.mate < 0)));

    if (mateBeforeForUser && !mateAfterStillQuick) {
      missedMatesCount++;
      examples.push({
        gameId,
        opponent,
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        bestMoveSan: m.bestMoveSan,
        category: 'missed_mates',
        note: `Missed forced mate with ${m.bestMoveSan ?? 'best move'}`,
        winLoss: Math.max(m.winLoss, 25),
      });
    }

    // Missed free capture / tactical shot
    const bestCapture = tryApplyUci(m.fenBefore, m.bestMoveUci);
    if (
      isMajorError &&
      bestCapture?.captured &&
      PIECE_VALUES[bestCapture.captured] >= 1 &&
      m.bestMoveUci !== m.uci
    ) {
      missedTacticsCount++;
      examples.push({
        gameId,
        opponent,
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        bestMoveSan: m.bestMoveSan,
        category: 'missed_tactics',
        note: `Missed capture ${m.bestMoveSan ?? bestCapture.san}`,
        winLoss: m.winLoss,
      });
    }

    // Hanging pieces
    if (
      (m.classification === 'mistake' || m.classification === 'blunder') &&
      isMoverPieceHung(m, moves[i + 1], userColor)
    ) {
      hangingPiecesCount++;
      examples.push({
        gameId,
        opponent,
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        bestMoveSan: m.bestMoveSan,
        category: 'hanging_pieces',
        note: `Left material vulnerable after ${m.san}`,
        winLoss: m.winLoss,
      });
    }

    // Blown winning advantage
    if (m.winProbBefore >= 75 && m.winLoss >= 20) {
      blownAdvantagesCount++;
      examples.push({
        gameId,
        opponent,
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        bestMoveSan: m.bestMoveSan,
        category: 'converting_advantages',
        note: `Lost a big advantage (${Math.round(m.winLoss)}% win swing)`,
        winLoss: m.winLoss,
      });
    }

    // Defensive pressure under check
    try {
      const before = new Chess(m.fenBefore);
      if (
        before.inCheck() &&
        (m.classification === 'mistake' || m.classification === 'blunder')
      ) {
        defensiveErrorsCount++;
        examples.push({
          gameId,
          opponent,
          ply: m.ply,
          moveNumber: m.moveNumber,
          color: m.color,
          san: m.san,
          bestMoveSan: m.bestMoveSan,
          category: 'defensive_pressure',
          note: `Error while answering check`,
          winLoss: m.winLoss,
        });
      }
    } catch {
      // ignore invalid fen
    }

    // Endgame technique
    const isEndgame =
      m.ply > 46 || (m.ply > 16 && countBoardPieces(m.fenBefore) <= 12);
    if (isEndgame && isMajorError) {
      endgameErrorsCount++;
      examples.push({
        gameId,
        opponent,
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        bestMoveSan: m.bestMoveSan,
        category: 'endgame_technique',
        note: `Endgame inaccuracy on move ${m.moveNumber}`,
        winLoss: m.winLoss,
      });
    }
  }

  // Keep top 10 highest-impact examples, deduplicated by ply+category
  const deduped: WeaknessExample[] = [];
  const seen = new Set<string>();
  const sorted = [...examples].sort((a, b) => b.winLoss - a.winLoss);
  for (const ex of sorted) {
    const key = `${ex.ply}:${ex.category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(ex);
    if (deduped.length >= 10) break;
  }

  return {
    hangingPiecesCount,
    missedTacticsCount,
    missedMatesCount,
    earlyErrorsCount,
    castledByMove12,
    blownAdvantagesCount,
    defensiveErrorsCount,
    endgameErrorsCount,
    examples: deduped,
  };
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

export function buildCoachInsights(games: StoredGameRecord[]): CoachInsights {
  const competitiveGames = games.filter((g) => g.source !== 'fork');
  const sortedNewestFirst = [...competitiveGames].sort((a, b) => {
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

  const totalGames = sortedNewestFirst.length;
  const reviewed = sortedNewestFirst.filter((g) => g.userStats != null);
  const reviewedGames = reviewed.length;

  let wins = 0;
  let losses = 0;
  let draws = 0;

  const whiteGames: StoredGameRecord[] = [];
  const blackGames: StoredGameRecord[] = [];

  const lossBreakdown = {
    checkmated: 0,
    timeout: 0,
    resigned: 0,
    abandoned: 0,
    other: 0,
    totalLosses: 0,
  };

  const tcMap = new Map<
    string,
    { games: number; wins: number; losses: number; draws: number }
  >();

  let castlingKnown = 0;
  let castledTotal = 0;

  for (const g of sortedNewestFirst) {
    if (g.resultForUser === 'win') wins++;
    else if (g.resultForUser === 'loss') {
      losses++;
      lossBreakdown.totalLosses++;
      const detail = (g.userResultDetail || '').toLowerCase();
      if (detail === 'checkmated') lossBreakdown.checkmated++;
      else if (detail === 'timeout') lossBreakdown.timeout++;
      else if (detail === 'resigned') lossBreakdown.resigned++;
      else if (detail === 'abandoned') lossBreakdown.abandoned++;
      else lossBreakdown.other++;
    } else {
      draws++;
    }

    if (g.userColor === 'w') whiteGames.push(g);
    else blackGames.push(g);

    const tc = g.timeClass || 'rapid';
    const tcCur = tcMap.get(tc) ?? {
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    };
    tcCur.games++;
    if (g.resultForUser === 'win') tcCur.wins++;
    else if (g.resultForUser === 'loss') tcCur.losses++;
    else tcCur.draws++;
    tcMap.set(tc, tcCur);

    if (g.weaknessSignals != null) {
      castlingKnown++;
      if (g.weaknessSignals.castledByMove12) castledTotal++;
    } else if (typeof g.castledByMove12Fast === 'boolean') {
      castlingKnown++;
      if (g.castledByMove12Fast) castledTotal++;
    }
  }

  const winRate =
    totalGames > 0 ? Math.round((wins / totalGames) * 1000) / 10 : 0;
  const castlingRate =
    castlingKnown > 0 ? Math.round((castledTotal / castlingKnown) * 100) : null;

  const latestRatedGame = sortedNewestFirst.find(
    (g) => typeof g.userRating === 'number',
  );
  const latestRating =
    latestRatedGame?.userRating ??
    (sortedNewestFirst[0]
      ? parseInt(
          sortedNewestFirst[0].userColor === 'w'
            ? sortedNewestFirst[0].meta.whiteElo
            : sortedNewestFirst[0].meta.blackElo,
          10,
        ) || null
      : null);

  const accList = reviewed.map((g) => g.userStats!.accuracy);
  const eloList = reviewed.map((g) => g.userStats!.estimatedElo);

  const avgAccuracy = avg(accList);
  const bestAccuracy =
    accList.length > 0 ? Math.max(...accList) : null;
  const avgEstimatedElo =
    eloList.length > 0
      ? Math.round(eloList.reduce((a, b) => a + b, 0) / eloList.length)
      : null;

  const whiteReviewed = whiteGames.filter((g) => g.userStats != null);
  const blackReviewed = blackGames.filter((g) => g.userStats != null);
  const whiteWins = whiteGames.filter((g) => g.resultForUser === 'win').length;
  const blackWins = blackGames.filter((g) => g.resultForUser === 'win').length;
  const whiteWinRate =
    whiteGames.length > 0 ? Math.round((whiteWins / whiteGames.length) * 100) : 0;
  const blackWinRate =
    blackGames.length > 0 ? Math.round((blackWins / blackGames.length) * 100) : 0;

  const timeControls = Array.from(tcMap.entries())
    .map(([timeClass, s]) => ({
      timeClass,
      games: s.games,
      wins: s.wins,
      losses: s.losses,
      draws: s.draws,
      winRate: s.games > 0 ? Math.round((s.wins / s.games) * 100) : 0,
    }))
    .sort((a, b) => b.games - a.games);

  // Chronological rating trend (last 60 rated games sampled cleanly)
  const ratedChronological = [...sortedNewestFirst]
    .reverse()
    .filter((g) => {
      const r =
        g.userRating ??
        parseInt(g.userColor === 'w' ? g.meta.whiteElo : g.meta.blackElo, 10);
      return Number.isFinite(r) && r > 0;
    });

  const maxTrendPts = 60;
  const step =
    ratedChronological.length > maxTrendPts
      ? ratedChronological.length / maxTrendPts
      : 1;
  const ratingTrend: CoachInsights['ratingTrend'] = [];
  if (ratedChronological.length > 0) {
    for (let idx = 0; idx < ratedChronological.length; idx += step) {
      const g = ratedChronological[Math.floor(idx)];
      const r =
        g.userRating ??
        parseInt(g.userColor === 'w' ? g.meta.whiteElo : g.meta.blackElo, 10);
      ratingTrend.push({
        gameId: g.id,
        date: g.meta.date || g.savedAt.slice(0, 10),
        rating: r,
        timeClass: g.timeClass || 'rapid',
      });
    }
    const lastG = ratedChronological[ratedChronological.length - 1];
    if (ratingTrend[ratingTrend.length - 1]?.gameId !== lastG.id) {
      const r =
        lastG.userRating ??
        parseInt(
          lastG.userColor === 'w' ? lastG.meta.whiteElo : lastG.meta.blackElo,
          10,
        );
      ratingTrend.push({
        gameId: lastG.id,
        date: lastG.meta.date || lastG.savedAt.slice(0, 10),
        rating: r,
        timeClass: lastG.timeClass || 'rapid',
      });
    }
  }

  const openingNums = reviewed
    .map((g) => g.userStats!.openingAcc)
    .filter((v): v is number => v != null);
  const middlegameNums = reviewed
    .map((g) => g.userStats!.middlegameAcc)
    .filter((v): v is number => v != null);
  const endgameNums = reviewed
    .map((g) => g.userStats!.endgameAcc)
    .filter((v): v is number => v != null);

  const openingAvg = avg(openingNums);
  const middlegameAvg = avg(middlegameNums);
  const endgameAvg = avg(endgameNums);

  const phaseCandidates: {
    key: 'opening' | 'middlegame' | 'endgame';
    val: number;
  }[] = [];
  if (openingAvg != null) phaseCandidates.push({ key: 'opening', val: openingAvg });
  if (middlegameAvg != null)
    phaseCandidates.push({ key: 'middlegame', val: middlegameAvg });
  if (endgameAvg != null) phaseCandidates.push({ key: 'endgame', val: endgameAvg });
  phaseCandidates.sort((a, b) => a.val - b.val);
  const weakestPhase =
    phaseCandidates.length > 0 ? phaseCandidates[0].key : null;

  // Chronological trend (oldest -> newest)
  const accuracyTrend = [...reviewed]
    .reverse()
    .map((g) => ({
      gameId: g.id,
      date: g.meta.date || g.savedAt.slice(0, 10),
      opponent: g.userColor === 'w' ? g.meta.black : g.meta.white,
      accuracy: g.userStats!.accuracy,
      result: g.resultForUser,
    }));

  // Openings aggregation
  const openingMap = new Map<
    string,
    {
      eco: string;
      name: string;
      games: number;
      wins: number;
      losses: number;
      draws: number;
      accs: number[];
    }
  >();

  for (const g of sortedNewestFirst) {
    const key = g.openingName || 'Chess Opening';
    const cur = openingMap.get(key) ?? {
      eco: g.openingEco || '',
      name: key,
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      accs: [],
    };
    cur.games++;
    if (g.resultForUser === 'win') cur.wins++;
    else if (g.resultForUser === 'loss') cur.losses++;
    else cur.draws++;
    if (g.userStats) cur.accs.push(g.userStats.accuracy);
    openingMap.set(key, cur);
  }

  const openings: OpeningStat[] = Array.from(openingMap.values())
    .map((o) => ({
      eco: o.eco,
      name: o.name,
      games: o.games,
      wins: o.wins,
      losses: o.losses,
      draws: o.draws,
      avgAccuracy: avg(o.accs),
    }))
    .sort((a, b) => b.games - a.games);

  // Aggregate weakness signals
  const signalsGames = reviewed.filter((g) => g.weaknessSignals != null);
  const sum = {
    hanging: 0,
    tactics: 0,
    mates: 0,
    earlyErrors: 0,
    castledGames: 0,
    blown: 0,
    defensive: 0,
    endgame: 0,
    totalBlunders: 0,
    totalMistakes: 0,
  };

  const allExamples: WeaknessExample[] = [];
  for (const g of signalsGames) {
    const s = g.weaknessSignals!;
    sum.hanging += s.hangingPiecesCount;
    sum.tactics += s.missedTacticsCount;
    sum.mates += s.missedMatesCount;
    sum.earlyErrors += s.earlyErrorsCount;
    if (s.castledByMove12) sum.castledGames++;
    sum.blown += s.blownAdvantagesCount;
    sum.defensive += s.defensiveErrorsCount;
    sum.endgame += s.endgameErrorsCount;
    allExamples.push(...s.examples);
  }

  for (const g of reviewed) {
    sum.totalBlunders += g.userStats!.counts.blunder;
    sum.totalMistakes += g.userStats!.counts.mistake;
  }

  const pickExamples = (cat: WeaknessExample['category']) =>
    allExamples
      .filter((e) => e.category === cat)
      .sort((a, b) => b.winLoss - a.winLoss)
      .slice(0, 4);

  const recommendations: CoachRecommendation[] = [];
  const denom = Math.max(signalsGames.length, 1);

  if (sum.hanging > 0) {
    const perGame = (sum.hanging / denom).toFixed(1);
    const high = sum.hanging >= 3 || sum.hanging / denom >= 1.5;
    recommendations.push({
      id: 'rec-hanging',
      category: 'hanging_pieces',
      severity: high ? 'high' : 'medium',
      title: 'Leaving Pieces Undefended',
      metric: `${sum.hanging} hanging-piece error${sum.hanging > 1 ? 's' : ''} (${perGame}/game)`,
      explanation:
        'Several mistakes happened when a piece moved to an attacked square or stayed undefended for one move.',
      drill:
        'Before clicking a move, run a 3-second Blunder Check: "Can my opponent capture anything for free after this move?"',
      examples: pickExamples('hanging_pieces'),
    });
  }

  if (sum.tactics > 0) {
    const perGame = (sum.tactics / denom).toFixed(1);
    const high = sum.tactics >= 3 || sum.tactics / denom >= 1.5;
    recommendations.push({
      id: 'rec-tactics',
      category: 'missed_tactics',
      severity: high ? 'high' : 'medium',
      title: 'Missed Free Captures & Tactics',
      metric: `${sum.tactics} missed capture${sum.tactics > 1 ? 's' : ''} (${perGame}/game)`,
      explanation:
        'Strong tactical wins and undefended enemy pieces appeared on the board, but quieter moves were played instead.',
      drill:
        'Every turn, scan in strict order: 1) Checks, 2) Captures, 3) Threats — before considering quiet positional moves.',
      examples: pickExamples('missed_tactics'),
    });
  }

  if (sum.mates > 0) {
    recommendations.push({
      id: 'rec-mates',
      category: 'missed_mates',
      severity: 'high',
      title: 'Spotting Forced Checkmates',
      metric: `${sum.mates} missed mate sequence${sum.mates > 1 ? 's' : ''}`,
      explanation:
        'You created dangerous king attacks with forced checkmate available, so sharp finishing calculation will win games faster.',
      drill:
        'Practice 10 Mate-in-1 & Mate-in-2 puzzles daily focusing on Queen + Bishop/Knight batteries near f7/h7.',
      examples: pickExamples('missed_mates'),
    });
  }

  if (castlingRate !== null && castlingRate < 60) {
    recommendations.push({
      id: 'rec-king-safety',
      category: 'king_safety',
      severity: castlingRate <= 35 ? 'high' : 'medium',
      title: 'Castle Earlier for King Safety',
      metric: `Castled by move 12 in ${castlingRate}% of ${castlingKnown} game${castlingKnown > 1 ? 's' : ''}`,
      explanation:
        'Keeping your king in the center past move 12 exposes it to checks and slows down rook coordination.',
      drill:
        'Make it a rule in your next 5 games: develop a knight and bishop, then castle by move 8–10 before starting flank attacks.',
      examples: [],
    });
  }

  // Full-history Time Management / Flagging
  if (lossBreakdown.totalLosses >= 3) {
    const timeoutShare = Math.round(
      (lossBreakdown.timeout / lossBreakdown.totalLosses) * 100,
    );
    if (timeoutShare >= 22) {
      recommendations.push({
        id: 'rec-timeout',
        category: 'time_management',
        severity: timeoutShare >= 35 ? 'high' : 'medium',
        title: 'Clock Management & Flagging',
        metric: `${lossBreakdown.timeout} of ${lossBreakdown.totalLosses} losses on time (${timeoutShare}%)`,
        explanation:
          'A large share of your losses come from running out of time rather than being outplayed on the board.',
        drill:
          'Play with increment (e.g. 10+5 or 5+3) and keep a rule never to spend more than 30 seconds on routine opening moves.',
        examples: [],
      });
    }

    const mateShare = Math.round(
      (lossBreakdown.checkmated / lossBreakdown.totalLosses) * 100,
    );
    if (mateShare >= 45) {
      recommendations.push({
        id: 'rec-checkmated',
        category: 'king_safety',
        severity: mateShare >= 60 ? 'high' : 'medium',
        title: 'Guard Against Back-Rank & King Mates',
        metric: `Checkmated in ${mateShare}% of losses (${lossBreakdown.checkmated}/${lossBreakdown.totalLosses})`,
        explanation:
          'Many games end directly in checkmate. Creating luft (h3/h6) and watching Queen + Bishop batteries will save half-points and full points.',
        drill:
          'Whenever your opponent advances their Queen or Bishop toward f2/f7 or h2/h7, pause to check all mating threats first.',
        examples: [],
      });
    }
  }

  // Worst-performing opening with >= 3 games and < 42% win rate
  const weakOpenings = openings
    .filter((o) => o.games >= 3 && o.wins / o.games < 0.42)
    .sort((a, b) => a.wins / a.games - b.wins / b.games);
  if (weakOpenings.length > 0) {
    const worst = weakOpenings[0];
    const opWinPct = Math.round((worst.wins / worst.games) * 100);
    recommendations.push({
      id: 'rec-opening-leak',
      category: 'opening_repertoire',
      severity: worst.games >= 5 && opWinPct < 30 ? 'high' : 'medium',
      title: `Leak in ${worst.eco ? `${worst.eco} ` : ''}${worst.name}`,
      metric: `${opWinPct}% win rate across ${worst.games} games (${worst.wins}W-${worst.draws}D-${worst.losses}L)`,
      explanation:
        'This opening consistently gives you tougher positions early on compared to the rest of your repertoire.',
      drill:
        'Open 2–3 losses in this line from Saved Games and use the Analysis tab (Depth 14) on moves 3–8 to lock in a safer setup.',
      examples: [],
    });
  }

  // White vs Black win-rate imbalance
  if (
    whiteGames.length >= 5 &&
    blackGames.length >= 5 &&
    Math.abs(whiteWinRate - blackWinRate) >= 15
  ) {
    const weakerSide = whiteWinRate < blackWinRate ? 'White' : 'Black';
    const strongerSide = weakerSide === 'White' ? 'Black' : 'White';
    const weakPct = Math.min(whiteWinRate, blackWinRate);
    const strongPct = Math.max(whiteWinRate, blackWinRate);
    recommendations.push({
      id: 'rec-color-imbalance',
      category: 'color_imbalance',
      severity: 'medium',
      title: `Stronger ${strongerSide}, Lower Score with ${weakerSide}`,
      metric: `${weakerSide}: ${weakPct}% wins vs ${strongerSide}: ${strongPct}% wins`,
      explanation: `Your win rate drops significantly when playing ${weakerSide}, pointing to an unfamiliar opening response or early tactical pattern.`,
      drill: `Filter Saved Games for ${weakerSide} losses and review moves 1–10 with Stockfish to pick one reliable setup.`,
      examples: [],
    });
  }

  if (sum.blown > 0) {
    recommendations.push({
      id: 'rec-converting',
      category: 'converting_advantages',
      severity: sum.blown >= 2 ? 'high' : 'medium',
      title: 'Converting Winning Positions',
      metric: `${sum.blown} big advantage swing${sum.blown > 1 ? 's' : ''}`,
      explanation:
        'After building a winning position, sharp complications gave your opponent counterplay back into the game.',
      drill:
        'When ahead in material or evaluation (+3 or more), trade queens/active pieces and keep your king safe instead of rushing.',
      examples: pickExamples('converting_advantages'),
    });
  }

  if (
    signalsGames.length > 0 &&
    (sum.earlyErrors / denom >= 1.5 || weakestPhase === 'opening')
  ) {
    recommendations.push({
      id: 'rec-opening',
      category: 'opening_errors',
      severity: 'medium',
      title: 'Opening Development Discipline',
      metric: `${sum.earlyErrors} early error${sum.earlyErrors > 1 ? 's' : ''} (moves 1–8)`,
      explanation:
        'Early inaccuracies in the first 8 moves force you to spend extra tempos defending instead of developing cleanly.',
      drill:
        'Stick to 3 opening principles: occupy the center (e4/d4), develop knights & bishops once each, and avoid moving the same piece twice.',
      examples: pickExamples('opening_errors'),
    });
  }

  if (sum.endgame > 0 || weakestPhase === 'endgame') {
    recommendations.push({
      id: 'rec-endgame',
      category: 'endgame_technique',
      severity: sum.endgame >= 2 ? 'medium' : 'tip',
      title: 'Endgame King & Pawn Precision',
      metric:
        endgameAvg != null
          ? `Endgame accuracy: ${endgameAvg}%`
          : `${sum.endgame} endgame error${sum.endgame > 1 ? 's' : ''}`,
      explanation:
        'Once queens come off or few pieces remain, active king placement and passed-pawn calculation decide the point.',
      drill:
        'In endgames, immediately activate your king toward the center and count pawn-promotion races move by move.',
      examples: pickExamples('endgame_technique'),
    });
  }

  if (sum.defensive > 0) {
    recommendations.push({
      id: 'rec-defense',
      category: 'defensive_pressure',
      severity: 'medium',
      title: 'Staying Calm Under Check',
      metric: `${sum.defensive} error${sum.defensive > 1 ? 's' : ''} when in check`,
      explanation:
        'Errors occurred while reacting to checks, missing safer blocks or counter-developing replies.',
      drill:
        'When checked, compare all 3 legal options (Capture, Block, Move King) rather than making the first king retreat you see.',
      examples: pickExamples('defensive_pressure'),
    });
  }

  // Always provide a positive/actionable Coach Tip
  if (totalGames > 0) {
    const bestPhase =
      phaseCandidates.length > 0
        ? phaseCandidates[phaseCandidates.length - 1]
        : null;
    const unreviewedCount = totalGames - reviewedGames;
    recommendations.push({
      id: 'rec-strength-tip',
      category: 'missed_tactics',
      severity: 'tip',
      title:
        bestPhase != null
          ? `Your Strongest Phase: ${bestPhase.key[0].toUpperCase()}${bestPhase.key.slice(1)} (${bestPhase.val}%)`
          : 'Run Batch Stockfish Analysis for Deeper Insights',
      metric: `${wins}W · ${draws}D · ${losses}L (${winRate}% win rate across ${totalGames} games)`,
      explanation:
        reviewedGames > 0 && avgAccuracy != null
          ? `Across ${reviewedGames} Stockfish-reviewed game${reviewedGames > 1 ? 's' : ''}, your average accuracy is ${avgAccuracy}% (avg ${((sum.totalBlunders + sum.totalMistakes) / Math.max(reviewedGames, 1)).toFixed(1)} mistakes/blunders per game).${unreviewedCount > 0 ? ` ${unreviewedCount} synced games still await deep Stockfish review.` : ''}`
          : `${totalGames} games synced from Chess.com. Run "Analyze Next 5" above to compute move-by-move Stockfish accuracy, hanging pieces, and missed tactics.`,
      drill:
        unreviewedCount > 0
          ? 'Click "Analyze Next 5" at the top of Study Insights to build tactical diagnostics across your most recent games.'
          : 'Use the Retry button on your blunders in the Review tab to build muscle memory for the better moves.',
      examples: [],
    });
  }

  const severityRank: Record<CoachRecommendation['severity'], number> = {
    high: 0,
    medium: 1,
    tip: 2,
  };
  recommendations.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return {
    totalGames,
    reviewedGames,
    wins,
    losses,
    draws,
    avgAccuracy,
    bestAccuracy,
    avgEstimatedElo,
    latestRating,
    winRate,
    castlingRate,
    whiteRecord: {
      games: whiteGames.length,
      wins: whiteWins,
      winRate: whiteWinRate,
      avgAcc: avg(whiteReviewed.map((g) => g.userStats!.accuracy)),
    },
    blackRecord: {
      games: blackGames.length,
      wins: blackWins,
      winRate: blackWinRate,
      avgAcc: avg(blackReviewed.map((g) => g.userStats!.accuracy)),
    },
    lossBreakdown,
    timeControls,
    ratingTrend,
    phaseAvg: {
      opening: openingAvg,
      middlegame: middlegameAvg,
      endgame: endgameAvg,
      weakestPhase,
    },
    accuracyTrend,
    openings,
    recommendations,
  };
}
