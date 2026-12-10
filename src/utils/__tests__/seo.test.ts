import { describe, expect, it } from 'vitest';
import routeMeta from '../../constants/routeMeta.json';
import { getRouteMeta } from '../seo';

describe('getRouteMeta', () => {
  it('returns root SEO metadata for /', () => {
    expect(getRouteMeta('/')).toEqual({
      title: routeMeta.routes['/'].title,
      description: routeMeta.routes['/'].description,
      canonicalUrl: `${routeMeta.siteUrl}/`,
    });
  });

  it('normalizes trailing slashes on known routes', () => {
    expect(getRouteMeta('/puzzles')).toEqual(getRouteMeta('/puzzles/'));
    expect(getRouteMeta('/puzzles/').canonicalUrl).toBe(
      `${routeMeta.siteUrl}/puzzles/`,
    );
    expect(getRouteMeta('/play')).toEqual({
      title: routeMeta.routes['/play'].title,
      description: routeMeta.routes['/play'].description,
      canonicalUrl: `${routeMeta.siteUrl}/play/`,
    });
  });

  it('returns game review metadata for /game/:slug routes', () => {
    expect(getRouteMeta('/game/sample-game')).toEqual({
      title: routeMeta.gameReviewFallback.title,
      description: routeMeta.gameReviewFallback.description,
      canonicalUrl: `${routeMeta.siteUrl}/game/sample-game`,
    });
  });

  it('falls back to default metadata for unknown paths', () => {
    expect(getRouteMeta('/unknown-path')).toEqual({
      title: routeMeta.defaultTitle,
      description: routeMeta.defaultDescription,
      canonicalUrl: `${routeMeta.siteUrl}/`,
    });
  });
});
