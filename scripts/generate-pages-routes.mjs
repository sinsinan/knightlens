import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const indexPath = path.join(distDir, 'index.html');
const routeMetaPath = path.join(rootDir, 'src', 'constants', 'routeMeta.json');

function escapeAttr(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectRouteMeta(baseHtml, meta, canonicalUrl) {
  const safeTitle = escapeHtml(meta.title);
  const safeTitleAttr = escapeAttr(meta.title);
  const safeDescAttr = escapeAttr(meta.description);
  const safeUrlAttr = escapeAttr(canonicalUrl);

  return baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\b[^>]*name=["']description["'][^>]*>/i,
      `<meta name="description" content="${safeDescAttr}" />`,
    )
    .replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${safeUrlAttr}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:title["'][^>]*>/i,
      `<meta property="og:title" content="${safeTitleAttr}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:description["'][^>]*>/i,
      `<meta property="og:description" content="${safeDescAttr}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${safeUrlAttr}" />`,
    )
    .replace(
      /<meta\b[^>]*name=["']twitter:title["'][^>]*>/i,
      `<meta name="twitter:title" content="${safeTitleAttr}" />`,
    )
    .replace(
      /<meta\b[^>]*name=["']twitter:description["'][^>]*>/i,
      `<meta name="twitter:description" content="${safeDescAttr}" />`,
    );
}

const baseHtml = fs.readFileSync(indexPath, 'utf8');
const routeMeta = JSON.parse(fs.readFileSync(routeMetaPath, 'utf8'));

for (const [routePath, meta] of Object.entries(routeMeta.routes)) {
  if (routePath === '/') {
    continue;
  }

  const slug = routePath.replace(/^\/+|\/+$/g, '');
  if (!slug) {
    continue;
  }

  const outDir = path.join(distDir, slug);
  fs.mkdirSync(outDir, { recursive: true });
  const canonicalUrl = `${routeMeta.siteUrl}${meta.canonicalPath}`;
  const html = injectRouteMeta(baseHtml, meta, canonicalUrl);
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
}

fs.copyFileSync(indexPath, path.join(distDir, '404.html'));
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

console.log(
  `Generated static GitHub Pages routes, 404.html, and .nojekyll in ${distDir}`,
);
