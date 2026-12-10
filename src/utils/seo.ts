import routeMeta from '../constants/routeMeta.json';

export interface RouteMetaInfo {
  title: string;
  description: string;
  canonicalUrl: string;
}

type RouteKey = keyof typeof routeMeta.routes;

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }
  const stripped = pathname.replace(/\/+$/, '');
  return stripped || '/';
}

/**
 * Resolves SEO title, description, and canonical URL for an app route path.
 */
export function getRouteMeta(pathname: string): RouteMetaInfo {
  const normalized = normalizePathname(pathname);

  if (normalized in routeMeta.routes) {
    const entry = routeMeta.routes[normalized as RouteKey];
    return {
      title: entry.title,
      description: entry.description,
      canonicalUrl: `${routeMeta.siteUrl}${entry.canonicalPath}`,
    };
  }

  if (normalized.startsWith('/game/')) {
    return {
      title: routeMeta.gameReviewFallback.title,
      description: routeMeta.gameReviewFallback.description,
      canonicalUrl: `${routeMeta.siteUrl}${normalized}`,
    };
  }

  return {
    title: routeMeta.defaultTitle,
    description: routeMeta.defaultDescription,
    canonicalUrl: `${routeMeta.siteUrl}/`,
  };
}

function upsertMetaTag(
  attributeName: 'name' | 'property',
  attributeValue: string,
  content: string,
): void {
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${attributeName}="${attributeValue}"]`,
  );
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attributeName, attributeValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * Updates document title and head SEO/social meta tags for the active route.
 */
export function applyRouteMeta(pathname: string): void {
  if (typeof document === 'undefined') {
    return;
  }

  const normalized = normalizePathname(pathname);
  const meta = getRouteMeta(normalized);

  if (!normalized.startsWith('/game/')) {
    document.title = meta.title;
  }

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', meta.canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertCanonicalLink(meta.canonicalUrl);
}
