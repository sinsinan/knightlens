import type {
  AnalyzedMove,
  EngineLine,
  EvalScore,
  GameMeta,
  GameReviewSummary,
  ParsedPly,
  PieceColor,
} from '../types/chess';
import { lookupOpeningPrefix } from '../data/openings';
import { classifyMove, evalToWhiteWinProb, summarizeGame } from './classifier';
import { generateCoachFeedback } from './coach';
import { StockfishEngine } from './uciWorker';

export interface ReviewProgress {
  completedPlies: number;
  totalPlies: number;
}

export interface AnalyzeGameOptions {
  depth: number;
  userColor: PieceColor | null;
  signal?: AbortSignal;
  onProgress?: (progress: ReviewProgress, partialMoves: AnalyzedMove[]) => void;
}

export interface AnalyzeGameResult {
  moves: AnalyzedMove[];
  summary: GameReviewSummary;
}

function defaultStartEval(): EvalScore {
  return { cp: 20, mate: null };
}

export async function analyzeFullGame(
  engine: StockfishEngine,
  initialFen: string,
  plies: ParsedPly[],
  meta: GameMeta,
  options: AnalyzeGameOptions,
): Promise<AnalyzeGameResult> {
  const sanHistory = plies.map((p) => p.san);
  const openingInfo = lookupOpeningPrefix(sanHistory);

  // Evaluate initialFen + every fenAfter => N + 1 positions.
  // Because fenAfter[i] === fenBefore[i+1], we only query Stockfish once per unique position!
  const positions = [initialFen, ...plies.map((p) => p.fenAfter)];
  const evalResults: EngineLine[][] = [];
  const totalPositions = positions.length;

  // Initial position (ply 0)
  const startLines = await engine.evaluatePosition(positions[0], {
    depth: options.depth,
    multiPv: 2,
    signal: options.signal,
  });
  evalResults.push(startLines);

  const analyzed: AnalyzedMove[] = [];

  for (let i = 0; i < plies.length; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const ply = plies[i];
    const linesBefore = evalResults[i];
    const linesAfter = await engine.evaluatePosition(positions[i + 1], {
      depth: options.depth,
      multiPv: 2,
      signal: options.signal,
    });
    evalResults.push(linesAfter);

    const bestLineBefore = linesBefore[0];
    const secondLineBefore = linesBefore[1];
    const bestLineAfter = linesAfter[0];

    const evalBefore: EvalScore = bestLineBefore?.score ?? defaultStartEval();
    const evalAfter: EvalScore = bestLineAfter?.score ?? evalBefore;

    const isBook = i + 1 <= openingInfo.bookPlyCount;
    const prevMove = analyzed[i - 1];

    const cls = classifyMove({
      fenBefore: ply.fenBefore,
      fenAfter: ply.fenAfter,
      uci: ply.uci,
      from: ply.from,
      to: ply.to,
      color: ply.color,
      piece: ply.piece,
      captured: ply.captured,
      isCheckmate: ply.isCheckmate,
      isBook,
      evalBefore,
      evalAfter,
      bestMoveUci: bestLineBefore?.pvUci[0] ?? null,
      secondBestEval: secondLineBefore?.score ?? null,
      prevMoveClassification: prevMove?.classification,
    });

    const swing = Math.abs(
      evalToWhiteWinProb(evalAfter) - evalToWhiteWinProb(evalBefore),
    );
    const isKeyMoment =
      ply.isCheckmate ||
      cls.classification === 'brilliant' ||
      cls.classification === 'great' ||
      cls.classification === 'blunder' ||
      cls.classification === 'miss' ||
      (cls.classification === 'mistake' && swing >= 14);

    let keyMomentReason: string | undefined;
    if (ply.isCheckmate) keyMomentReason = 'Checkmate';
    else if (cls.classification === 'brilliant') keyMomentReason = 'Brilliant sacrifice';
    else if (cls.classification === 'great') keyMomentReason = 'Great move';
    else if (cls.classification === 'miss') keyMomentReason = 'Missed opportunity';
    else if (cls.classification === 'blunder') keyMomentReason = 'Game-changing blunder';
    else if (cls.classification === 'mistake') keyMomentReason = 'Key mistake';

    const bestMoveUci = bestLineBefore?.pvUci[0] ?? null;
    const bestMoveSan = bestLineBefore?.pvSan[0] ?? null;

    const partialMove: Omit<AnalyzedMove, 'coachTitle' | 'coachComment'> = {
      ...ply,
      evalBefore,
      evalAfter,
      winProbBefore: cls.winProbBefore,
      winProbAfter: cls.winProbAfter,
      winLoss: cls.winLoss,
      accuracy: cls.accuracy,
      classification: cls.classification,
      bestMoveUci,
      bestMoveSan,
      bestLineUci: bestLineBefore?.pvUci ?? [],
      bestLineSan: bestLineBefore?.pvSan ?? [],
      secondBestEval: secondLineBefore?.score ?? null,
      openingName: isBook ? openingInfo.name : undefined,
      eco: isBook ? openingInfo.eco : undefined,
      isKeyMoment,
      keyMomentReason,
    };

    const feedback = generateCoachFeedback(
      partialMove,
      options.userColor,
      meta,
      bestLineAfter?.pvUci ?? [],
    );

    const fullMove: AnalyzedMove = {
      ...partialMove,
      ...feedback,
    };

    analyzed.push(fullMove);
    options.onProgress?.(
      { completedPlies: i + 1, totalPlies: totalPositions - 1 },
      [...analyzed],
    );
  }

  const summary = summarizeGame(analyzed, meta);
  return { moves: analyzed, summary };
}
