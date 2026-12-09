import { describe, expect, it } from 'vitest';
import {
  buildForkPlayUrl,
  buildGameReviewUrl,
  gameIdToSlug,
  parseForkPlayParams,
  slugToGameId,
} from '../gameRoutes';

describe('gameRoutes URL slug helpers', () => {
  it('converts Chess.com, Lichess, and fork IDs to clean slugs and back', () => {
    const liveSlug = gameIdToSlug('chesscom:live:1234567890');
    expect(liveSlug).toBe('live-1234567890');
    expect(slugToGameId(liveSlug)).toBe('chesscom:live:1234567890');

    const dailySlug = gameIdToSlug('chesscom:daily:987654');
    expect(dailySlug).toBe('daily-987654');
    expect(slugToGameId(dailySlug)).toBe('chesscom:daily:987654');

    const lichessSlug = gameIdToSlug('lichess:AbCdEf12');
    expect(lichessSlug).toBe('lichess-AbCdEf12');
    expect(slugToGameId(lichessSlug)).toBe('lichess:AbCdEf12');

    const forkSlug = gameIdToSlug('fork:1765000000-ab12');
    expect(forkSlug).toBe('fork-1765000000-ab12');
    expect(slugToGameId(forkSlug)).toBe('fork:1765000000-ab12');
  });

  it('round-trips custom PGN IDs cleanly', () => {
    const customId = 'pgn:alice|bob|2026.01.01|e4 e5';
    const slug = gameIdToSlug(customId);
    expect(slugToGameId(slug)).toBe(customId);
  });

  it('builds game review URLs with optional ply and tab query params', () => {
    expect(buildGameReviewUrl('chesscom:live:1234567890')).toBe(
      '/game/live-1234567890',
    );
    expect(
      buildGameReviewUrl('lichess:AbCdEf12', { ply: 11 }),
    ).toBe('/game/lichess-AbCdEf12?ply=11');
    expect(
      buildGameReviewUrl('chesscom:live:1234567890', {
        ply: 6,
        tab: 'analysis',
      }),
    ).toBe('/game/live-1234567890?ply=6&tab=analysis');
  });

  it('builds and parses /play fork URLs with clamping and validation', () => {
    const url = buildForkPlayUrl({
      fromId: 'chesscom:live:1234567890',
      ply: 10,
      lineUci: ['g1f3', 'b8c6'],
      side: 'w',
      elo: 1450,
      opponentName: 'Tester',
      opponentElo: 1400,
    });
    expect(url.startsWith('/play?')).toBe(true);

    const parsed = parseForkPlayParams(new URLSearchParams(url.split('?')[1]));
    expect(parsed.fromSlug).toBe('live-1234567890');
    expect(parsed.ply).toBe(10);
    expect(parsed.lineUci).toEqual(['g1f3', 'b8c6']);
    expect(parsed.side).toBe('w');
    expect(parsed.elo).toBe(1450);
    expect(parsed.opponentName).toBe('Tester');
    expect(parsed.opponentElo).toBe(1400);
    expect(parsed.mode).toBe('bot');

    const clamped = parseForkPlayParams(
      new URLSearchParams('ply=-4&elo=9999&side=invalid&mode=sandbox'),
    );
    expect(clamped.ply).toBeNull();
    expect(clamped.elo).toBe(2800);
    expect(clamped.side).toBeNull();
    expect(clamped.mode).toBe('sandbox');
  });
});
