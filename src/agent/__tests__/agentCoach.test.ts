import { describe, expect, it } from 'vitest';
import { parseInlineSegments } from '../../components/RichCoachText';
import { STARTER_PUZZLES } from '../../data/starterPuzzles';
import { buildAgentSystemPrompt, extractLegalMovesFromText } from '../chessContext';
import { generateLocalCoachReply } from '../localCoachEngine';

describe('AI Chess Coach grounding & Socratic guardrails', () => {
  it('filters hallucinated moves and extracts only legal SAN tokens', () => {
    const startFen =
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const response =
      'Consider 1. e4 or Nf3. Do not try fake moves like Qd9# or e5 or Bxh7+ which are illegal here.';
    const legal = extractLegalMovesFromText(response, startFen);
    expect(legal).toEqual(['e4', 'Nf3']);
  });

  it('omits exact puzzle answer from system prompt & offline coach when unsolved', () => {
    const opera =
      STARTER_PUZZLES.find((p) => p.solutionSan.includes('Qb8+')) ??
      STARTER_PUZZLES[0];
    const prompt = buildAgentSystemPrompt(
      {
        mode: 'puzzle',
        fen: opera.fen,
        puzzle: opera,
        puzzleSolved: false,
        userColor: 'w',
      },
      'socratic',
    );
    expect(prompt).toContain('CRITICAL PUZZLE RULE');
    expect(prompt).not.toContain('Qb8+');

    const localHint = generateLocalCoachReply(
      {
        mode: 'puzzle',
        fen: opera.fen,
        puzzle: opera,
        puzzleSolved: false,
        userColor: 'w',
      },
      'Socratic Hint (No Spoilers)',
      'socratic',
    );
    expect(localHint).not.toContain('Qb8+');
    expect(localHint.toLowerCase()).toContain('hint');

    const revealed = generateLocalCoachReply(
      {
        mode: 'puzzle',
        fen: opera.fen,
        puzzle: opera,
        puzzleSolved: true,
        userColor: 'w',
      },
      'Explain solution',
      'concise',
    );
    expect(revealed).toContain('Qb8+');
    expect(revealed).toContain('Rd8#');
  });

  it('generates grounded 7-day study plans from insights', () => {
    const reply = generateLocalCoachReply(
      {
        mode: 'insights',
        userHandle: 'StudyPlayer',
        insights: {
          totalGames: 40,
          reviewedGames: 10,
          wins: 22,
          losses: 15,
          draws: 3,
          avgAccuracy: 74.5,
          bestAccuracy: 91.2,
          avgEstimatedElo: 950,
          latestRating: 920,
          winRate: 55,
          castlingRate: 62,
          whiteRecord: { games: 20, wins: 12, winRate: 60, avgAcc: 76 },
          blackRecord: { games: 20, wins: 10, winRate: 50, avgAcc: 73 },
          lossBreakdown: {
            checkmated: 7,
            timeout: 3,
            resigned: 5,
            abandoned: 0,
            other: 0,
            totalLosses: 15,
          },
          timeControls: [],
          ratingTrend: [],
          phaseAvg: {
            opening: 78,
            middlegame: 71,
            endgame: 66,
            weakestPhase: 'endgame',
          },
          accuracyTrend: [],
          openings: [],
          recommendations: [
            {
              id: 'rec-1',
              category: 'hanging_pieces',
              severity: 'high',
              title: 'Eliminate Unprotected Pieces',
              metric: '1.2 per game',
              explanation: 'Check loose pieces.',
              drill: 'Scan all checks, captures, and threats.',
              examples: [],
            },
          ],
        },
      },
      'Build a 7-day study plan',
      'concise',
    );

    expect(reply).toContain('7-Day KnightLens Study Plan');
    expect(reply).toContain('StudyPlayer');
    expect(reply).toContain('Eliminate Unprotected Pieces');
    expect(reply).toContain('endgame');
  });

  it('parses bold, italic, and inline code spans safely in RichCoachText', () => {
    const segs = parseInlineSegments(
      'Play `16. Qb8+` — **deflection** is *forcing*.',
    );
    expect(segs).toEqual([
      { type: 'text', value: 'Play ' },
      { type: 'code', value: '16. Qb8+' },
      { type: 'text', value: ' — ' },
      { type: 'bold', value: 'deflection' },
      { type: 'text', value: ' is ' },
      { type: 'italic', value: 'forcing' },
      { type: 'text', value: '.' },
    ]);
  });
});
