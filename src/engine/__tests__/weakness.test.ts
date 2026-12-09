import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_GAME_PGN } from '../../data/defaultGame';
import { parseGamePgn } from '../pgnUtils';
import {
  buildCoachInsights,
  extractGameWeaknessSignals,
} from '../weaknessAnalyzer';
import {
  clearSavedGames,
  computeGameFingerprint,
  deleteSavedGame,
  loadSavedGames,
  normalizeChessComGameId,
  resolveResultForUser,
  upsertUserGame,
} from '../../storage/gameLibrary';
import type { AnalyzedMove, StoredGameRecord } from '../../types/chess';

const SAMPLE_UNCASTLED_PGN = `[Event "Study Fixture"]
[Site "Local"]
[Date "2026.01.10"]
[White "TestUser"]
[Black "OpponentA"]
[Result "1-0"]

1. e4 e6 2. d4 Qh4 3. e5 Qe4+ 4. Be2 Qxg2 5. Bf3 Qg6 6. Qd3 Bb4+ 7. Nc3 Bf8
8. Be4 Qg4 9. Bf3 Qh4 10. Qc4 Qd8 11. h4 Na6 12. Bg5 f6 13. exf6 gxf6 14. Bf4 f5 1-0`;

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mockStorage },
    writable: true,
    configurable: true,
  });
}

describe('Game Library auto-storage & deduplication', () => {
  beforeEach(() => {
    installMockLocalStorage();
    clearSavedGames();
  });

  it('deduplicates identical games and stores new distinct games', () => {
    const parsed1 = parseGamePgn(DEFAULT_GAME_PGN);
    const id1 = computeGameFingerprint(parsed1.meta, parsed1.plies);

    const record1: StoredGameRecord = {
      id: id1,
      savedAt: '2026-01-01T00:00:00.000Z',
      pgn: DEFAULT_GAME_PGN,
      meta: parsed1.meta,
      userColor: 'w',
      userHandle: 'Morphy, Paul',
      resultForUser: resolveResultForUser(parsed1.meta.result, 'w'),
      openingEco: parsed1.meta.eco,
      openingName: parsed1.meta.opening,
      totalPlies: parsed1.plies.length,
    };

    const first = upsertUserGame(record1);
    expect(first.isNew).toBe(true);
    expect(first.games.length).toBe(1);

    const second = upsertUserGame({
      ...record1,
      reviewedDepth: 12,
    });
    expect(second.isNew).toBe(false);
    expect(second.games.length).toBe(1);
    expect(second.games[0].reviewedDepth).toBe(12);

    const pgn2 = `[Event "Test Game"]
[Site "Lichess"]
[Date "2026.01.02"]
[White "OpponentX"]
[Black "TestUser"]
[Result "0-1"]
[Link "https://lichess.org/AbCdEf12"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 0-1`;
    const parsed2 = parseGamePgn(pgn2);
    const id2 = computeGameFingerprint(parsed2.meta, parsed2.plies);

    const third = upsertUserGame({
      id: id2,
      savedAt: '2026-01-02T01:00:00.000Z',
      pgn: pgn2,
      meta: parsed2.meta,
      userColor: 'b',
      userHandle: 'TestUser',
      resultForUser: resolveResultForUser(parsed2.meta.result, 'b'),
      openingEco: 'C50',
      openingName: 'Italian Game',
      totalPlies: parsed2.plies.length,
    });

    expect(third.isNew).toBe(true);
    expect(loadSavedGames().length).toBe(2);

    const afterDelete = deleteSavedGame(id1);
    expect(afterDelete.length).toBe(1);
    expect(afterDelete[0].id).toBe(id2);
  });
});

describe('Weakness telemetry & insights aggregation', () => {
  it('extracts uncastled king, missed tactics, missed mates, and blown advantage', () => {
    const parsed = parseGamePgn(SAMPLE_UNCASTLED_PGN);
    const moves: AnalyzedMove[] = parsed.plies.map((p) => {
      if (p.ply === 11) {
        return {
          ...p,
          evalBefore: { cp: 150, mate: null },
          evalAfter: { cp: -200, mate: null },
          winProbBefore: 76,
          winProbAfter: 32,
          winLoss: 44,
          accuracy: 15,
          classification: 'blunder',
          bestMoveUci: 'g1e2',
          bestMoveSan: 'Ne2',
          bestLineUci: ['g1e2'],
          bestLineSan: ['Ne2'],
          secondBestEval: null,
          coachTitle: 'Qd3 is a blunder',
          coachComment: 'Mistake',
          isKeyMoment: true,
        };
      }
      if (p.ply === 27) {
        return {
          ...p,
          evalBefore: { cp: null, mate: 2 },
          evalAfter: { cp: 200, mate: null },
          winProbBefore: 100,
          winProbAfter: 68,
          winLoss: 32,
          accuracy: 22,
          classification: 'miss',
          bestMoveUci: 'f3h5',
          bestMoveSan: 'Bh5',
          bestLineUci: ['f3h5'],
          bestLineSan: ['Bh5'],
          secondBestEval: null,
          coachTitle: 'Bf4 is a Miss',
          coachComment: 'Missed mate',
          isKeyMoment: true,
        };
      }
      return {
        ...p,
        evalBefore: { cp: 20, mate: null },
        evalAfter: { cp: 20, mate: null },
        winProbBefore: 52,
        winProbAfter: 52,
        winLoss: 0,
        accuracy: 96,
        classification: p.ply <= 2 ? 'book' : 'best',
        bestMoveUci: p.uci,
        bestMoveSan: p.san,
        bestLineUci: [p.uci],
        bestLineSan: [p.san],
        secondBestEval: null,
        coachTitle: `${p.san} is best`,
        coachComment: 'Good.',
        isKeyMoment: p.isCheckmate,
      };
    });

    const signals = extractGameWeaknessSignals(
      'game-1',
      moves,
      'w',
      parsed.meta,
    );

    expect(signals.castledByMove12).toBe(false);
    expect(signals.blownAdvantagesCount).toBe(2);
    expect(signals.missedMatesCount).toBe(1);
    expect(signals.earlyErrorsCount).toBe(1);
    expect(signals.examples.length).toBeGreaterThanOrEqual(2);

    const record: StoredGameRecord = {
      id: 'game-1',
      savedAt: '2026-01-10T00:00:00.000Z',
      pgn: SAMPLE_UNCASTLED_PGN,
      meta: parsed.meta,
      userColor: 'w',
      userHandle: 'TestUser',
      resultForUser: 'win',
      openingEco: 'C00',
      openingName: 'French Defense',
      totalPlies: parsed.plies.length,
      reviewedDepth: 12,
      userStats: {
        accuracy: 62.4,
        estimatedElo: 600,
        counts: {
          brilliant: 0,
          great: 0,
          best: 12,
          excellent: 0,
          good: 0,
          book: 1,
          inaccuracy: 0,
          mistake: 0,
          miss: 1,
          blunder: 1,
        },
        openingAcc: 55,
        middlegameAcc: 68,
        endgameAcc: 92,
      },
      weaknessSignals: signals,
    };

    const insights = buildCoachInsights([record]);
    expect(insights.totalGames).toBe(1);
    expect(insights.wins).toBe(1);
    expect(insights.avgAccuracy).toBe(62.4);
    expect(insights.phaseAvg.weakestPhase).toBe('opening');
    expect(insights.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(insights.recommendations[0].severity).toBe('high');
  });

  it('normalizes external game URLs identically and detects full-history weaknesses', () => {
    expect(
      normalizeChessComGameId(
        'https://www.chess.com/analysis/game/live/1234567890/analysis',
      ),
    ).toBe('chesscom:live:1234567890');
    expect(
      normalizeChessComGameId('https://www.chess.com/game/live/1234567890'),
    ).toBe('chesscom:live:1234567890');
    expect(
      normalizeChessComGameId('https://lichess.org/AbCdEf12'),
    ).toBe('lichess:AbCdEf12');

    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    const history: StoredGameRecord[] = [];
    for (let i = 0; i < 10; i++) {
      const isWhite = i % 2 === 0;
      const isWin = isWhite ? i < 2 : i < 9;
      const detail = isWin
        ? 'win'
        : i % 3 === 0
          ? 'timeout'
          : 'checkmated';
      history.push({
        id: `chesscom:live:${1000 + i}`,
        savedAt: `2026-01-${String(10 + i).padStart(2, '0')}T12:00:00Z`,
        endTime: 1768000000 + i * 86400,
        pgn: DEFAULT_GAME_PGN,
        meta: parsed.meta,
        userColor: isWhite ? 'w' : 'b',
        userHandle: 'TestUser',
        resultForUser: isWin ? 'win' : 'loss',
        userResultDetail: detail,
        openingEco: isWhite ? 'D00' : 'C00',
        openingName: isWhite ? 'London System' : 'French Defense',
        totalPlies: 40,
        timeClass: 'blitz',
        userRating: 520 + i * 5,
        castledByMove12Fast: false,
      });
    }

    const insights = buildCoachInsights(history);
    expect(insights.totalGames).toBe(10);
    expect(insights.latestRating).toBe(565);
    expect(insights.castlingRate).toBe(0);
    expect(insights.ratingTrend.length).toBe(10);
    expect(insights.timeControls[0].timeClass).toBe('blitz');

    const categories = new Set(insights.recommendations.map((r) => r.category));
    expect(categories.has('king_safety')).toBe(true);
    expect(categories.has('opening_repertoire')).toBe(true);
    expect(categories.has('color_imbalance')).toBe(true);
  });

  it('excludes source: "fork" study branches from competitive insights totals', () => {
    const parsed = parseGamePgn(DEFAULT_GAME_PGN);
    const competitiveGame: StoredGameRecord = {
      id: 'chesscom:live:555001',
      savedAt: '2026-02-01T10:00:00Z',
      pgn: DEFAULT_GAME_PGN,
      meta: parsed.meta,
      userColor: 'w',
      userHandle: 'TestUser',
      resultForUser: 'win',
      openingEco: 'C41',
      openingName: 'Philidor Defense',
      totalPlies: parsed.plies.length,
      source: 'chesscom',
    };
    const practiceFork: StoredGameRecord = {
      id: 'fork:1765000000-zz99',
      savedAt: '2026-02-02T10:00:00Z',
      pgn: DEFAULT_GAME_PGN,
      meta: parsed.meta,
      userColor: 'b',
      userHandle: 'TestUser',
      resultForUser: 'loss',
      openingEco: 'C41',
      openingName: 'Philidor Defense',
      totalPlies: parsed.plies.length,
      source: 'fork',
    };

    const insights = buildCoachInsights([competitiveGame, practiceFork]);
    expect(insights.totalGames).toBe(1);
    expect(insights.wins).toBe(1);
    expect(insights.losses).toBe(0);
    expect(insights.winRate).toBe(100);
  });
});
