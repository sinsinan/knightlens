import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outPath = path.join(rootDir, 'public', 'og-image.png');
const iconSvgPath = path.join(rootDir, 'public', 'icons', 'icon.svg');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not find Chrome or Chromium executable.');
}

// Inline SVG knight / king / queen / rook / bishop / pawn glyphs in Staunton-inspired editorial silhouettes
const PIECE_SVGS = {
  wK: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#f7f2e8" stroke="#1d1814" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/><path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none"/></g></svg>`,
  wN: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#f7f2e8" stroke="#1d1814" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15" cy="15.5" r="1" fill="#1d1814"/></g></svg>`,
  wB: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#f7f2e8" stroke="#1d1814" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/><path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none"/></g></svg>`,
  wP: `<svg viewBox="0 0 45 45" width="42" height="42"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#f7f2e8" stroke="#1d1814" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  bK: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#221d18" stroke="#120f0c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6" stroke="#120f0c"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/><path d="M20 8h5" stroke="#120f0c"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke="#c7b9a4" stroke-width="1.3"/></g></svg>`,
  bQ: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#221d18" stroke="#120f0c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path d="M11 30h23M12 33.5h21" fill="none" stroke="#c7b9a4" stroke-width="1.2"/></g></svg>`,
  bN: `<svg viewBox="0 0 45 45" width="44" height="44"><g fill="#221d18" stroke="#120f0c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15" cy="15.5" r="1" fill="#dfd2be" stroke="none"/></g></svg>`,
  bP: `<svg viewBox="0 0 45 45" width="42" height="42"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#221d18" stroke="#120f0c" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};

// Cropped 6x6 board (files c..h, ranks 8..3) showing an active Italian/tactical setup
const boardGrid = [
  ['', '', 'bQ', '', 'bK', ''],
  ['', 'bP', 'bP', '', 'bP', 'bP'],
  ['', 'bN', '', '', '', ''],
  ['wB', '', '', 'bP', '', ''],
  ['', '', 'wN', '', 'wP', ''],
  ['', '', '', 'wP', '', 'wK'],
];

const highlightSquares = new Set(['0-2', '3-0', '4-2', '1-3']);

const boardSquaresHtml = boardGrid
  .map((row, r) =>
    row
      .map((piece, c) => {
        const isLight = (r + c) % 2 === 0;
        const baseColor = isLight ? '#dfd2be' : '#9a7048';
        const isHl = highlightSquares.has(`${r}-${c}`);
        const bg = isHl
          ? isLight
            ? '#dbc497'
            : '#b5884a'
          : baseColor;
        const pieceHtml = piece ? PIECE_SVGS[piece] : '';
        return `<div class="sq" style="background:${bg}">${pieceHtml}</div>`;
      })
      .join(''),
  )
  .join('');

const crestSvg = fs.readFileSync(iconSvgPath, 'utf8');

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #12100e;
    color: #ede6d6;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
  }
  .canvas {
    width: 1200px;
    height: 630px;
    padding: 36px;
    background:
      radial-gradient(circle at 82% 28%, rgba(201, 150, 74, 0.14), transparent 52%),
      radial-gradient(circle at 18% 82%, rgba(127, 163, 107, 0.08), transparent 46%),
      #12100e;
    display: flex;
  }
  .frame {
    flex: 1;
    background: #161311;
    border: 1px solid rgba(201, 150, 74, 0.28);
    border-radius: 12px;
    padding: 46px 52px;
    display: grid;
    grid-template-columns: 1.15fr 0.85fr;
    gap: 44px;
    align-items: center;
    position: relative;
  }
  .left {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 100%;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .crest {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid rgba(201, 150, 74, 0.4);
    flex-shrink: 0;
  }
  .crest svg {
    width: 100%;
    height: 100%;
    display: block;
  }
  .eyebrow {
    font-family: Menlo, Monaco, monospace;
    font-size: 13px;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #c9964a;
  }
  .hero-copy {
    margin-top: 22px;
  }
  h1 {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 70px;
    line-height: 1.02;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: #ede6d6;
  }
  .tagline {
    margin-top: 18px;
    font-size: 24px;
    line-height: 1.4;
    color: #b7aea0;
    max-width: 560px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 28px;
  }
  .chip {
    font-family: Menlo, Monaco, monospace;
    font-size: 13px;
    color: #ede6d6;
    background: #1c1815;
    border: 1px solid rgba(237, 230, 214, 0.13);
    padding: 8px 13px;
    border-radius: 5px;
  }
  .chip.accent {
    border-color: rgba(201, 150, 74, 0.48);
    color: #e3b975;
  }
  .footer-meta {
    margin-top: auto;
    padding-top: 24px;
    border-top: 1px solid rgba(237, 230, 214, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: Menlo, Monaco, monospace;
    font-size: 14px;
    color: #8c8274;
  }
  .right {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
  }
  .board-shell {
    display: flex;
    align-items: stretch;
    gap: 12px;
    padding: 16px;
    background: #12100e;
    border: 1px solid rgba(201, 150, 74, 0.34);
    border-radius: 10px;
    box-shadow: 0 22px 46px rgba(0, 0, 0, 0.45);
  }
  .eval-bar {
    width: 30px;
    border-radius: 4px;
    background: #25201b;
    border: 1px solid rgba(237, 230, 214, 0.12);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    position: relative;
  }
  .eval-fill {
    height: 67%;
    background: #ede6d6;
  }
  .eval-score {
    position: absolute;
    bottom: 6px;
    left: 0;
    right: 0;
    text-align: center;
    font-family: Menlo, Monaco, monospace;
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: -0.04em;
    color: #161311;
  }
  .board-wrap {
    position: relative;
    width: 360px;
    height: 360px;
    border-radius: 4px;
    overflow: hidden;
    border: 1px solid rgba(237, 230, 214, 0.15);
  }
  .board {
    width: 360px;
    height: 360px;
    display: grid;
    grid-template-columns: repeat(6, 60px);
    grid-template-rows: repeat(6, 60px);
  }
  .sq {
    width: 60px;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .arrow-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .review-pill {
    width: 434px;
    background: #1c1815;
    border: 1px solid rgba(237, 230, 214, 0.11);
    border-radius: 6px;
    padding: 11px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 14px;
  }
  .move-tag {
    font-family: Menlo, Monaco, monospace;
    font-size: 12px;
    color: #7fa36b;
    border: 1px solid rgba(127, 163, 107, 0.45);
    padding: 3px 8px;
    border-radius: 4px;
  }
  .line-txt {
    font-family: Menlo, Monaco, monospace;
    font-size: 13px;
    color: #dfd2be;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="frame">
      <div class="left">
        <div>
          <div class="brand-row">
            <div class="crest">${crestSvg}</div>
            <div class="eyebrow">OPEN-SOURCE CHESS STUDY · GPL-3.0</div>
          </div>
          <div class="hero-copy">
            <h1>KnightLens</h1>
            <p class="tagline">
              Free offline Stockfish game review, tactical puzzles, Elo sparring &amp; AI coaching.
            </p>
          </div>
          <div class="chips">
            <span class="chip accent">Stockfish WASM</span>
            <span class="chip">Chess.com &amp; Lichess Sync</span>
            <span class="chip">Elo-Tuned Sparring</span>
            <span class="chip">Web · Android · iOS</span>
          </div>
        </div>
        <div class="footer-meta">
          <span>sinsinan.github.io/knightlens</span>
          <span>github.com/sinsinan/knightlens</span>
        </div>
      </div>

      <div class="right">
        <div class="board-shell">
          <div class="eval-bar">
            <div class="eval-fill"></div>
            <span class="eval-score">+1.4</span>
          </div>
          <div class="board-wrap">
            <div class="board">${boardSquaresHtml}</div>
            <svg class="arrow-overlay" viewBox="0 0 360 360">
              <defs>
                <marker id="arrowhead" markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto">
                  <polygon points="0 0, 6 3, 0 6" fill="#c9964a" />
                </marker>
              </defs>
              <line x1="150" y1="270" x2="210" y2="108" stroke="#c9964a" stroke-width="7" stroke-opacity="0.88" stroke-linecap="round" marker-end="url(#arrowhead)" />
            </svg>
          </div>
        </div>
        <div class="review-pill">
          <span class="move-tag">Best ★ 7. Ng5</span>
          <span class="line-txt">Best line: Ng5 d5 exd5 Nxd5</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

const chrome = findChrome();
const tmpHtml = path.join(os.tmpdir(), `knightlens-og-${process.pid}.html`);

try {
  fs.writeFileSync(tmpHtml, html, 'utf8');
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1200,630',
      `--screenshot=${outPath}`,
      `file://${tmpHtml}`,
    ],
    { stdio: 'inherit' },
  );
  console.log(`Generated ${outPath}`);
} finally {
  if (fs.existsSync(tmpHtml)) {
    fs.unlinkSync(tmpHtml);
  }
}
