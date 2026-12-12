# KnightLens

[![Live Web App](https://img.shields.io/badge/Live%20Web%20App-GitHub%20Pages-c9964a?style=flat-square)](https://sinsinan.github.io/knightlens/)
[![Android APK](https://img.shields.io/github/v/release/sinsinan/knightlens?label=Android%20APK&style=flat-square&color=7fa36b)](https://github.com/sinsinan/knightlens/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/sinsinan/knightlens?style=flat-square&color=c9964a)](https://github.com/sinsinan/knightlens/stargazers)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-ede6d6?style=flat-square)](LICENSE)

An open-source, local-first chess study, puzzle studio, sparring arena, and post-game Stockfish WASM analysis workspace for Web, PWA, Android, and iOS.

**[Launch Live Web App](https://sinsinan.github.io/knightlens/)** · **[Download Android APK](https://github.com/sinsinan/knightlens/releases/latest)** · **[Request a Feature](https://github.com/sinsinan/knightlens/issues/new?template=feature_request.yml)** · **[Report a Bug](https://github.com/sinsinan/knightlens/issues/new?template=bug_report.yml)**

> **Disclaimer:** KnightLens is an independent open-source project. It is **not** affiliated with, endorsed by, or sponsored by Chess.com or Lichess.

![KnightLens Game Review — Stockfish WASM Analysis on Morphy's Opera Game](docs/screenshots/desktop-review.png)

## Screenshots

### Desktop — Tactical Puzzles & Opening Sparring

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/desktop-puzzles.png" alt="KnightLens Tactical Puzzle Studio" />
      <p align="center"><sub><b>Tactical Puzzle Studio</b> — curated puzzles, game-mined drills &amp; Study Notes</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/desktop-play.png" alt="KnightLens Play vs Computer and Opening Sparring" />
      <p align="center"><sub><b>Play &amp; Opening Sparring</b> — Elo-tuned Stockfish &amp; custom FEN drilling</sub></p>
    </td>
  </tr>
</table>

### Mobile & Android / iOS

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/mobile-review.png" width="260" alt="KnightLens Mobile Game Review" />
      <p align="center"><sub><b>Mobile Game Review</b> — full-bleed board &amp; one-thumb dock</sub></p>
    </td>
    <td align="center">
      <img src="docs/screenshots/mobile-puzzles.png" width="260" alt="KnightLens Mobile Tactical Puzzles" />
      <p align="center"><sub><b>Mobile Puzzles</b> — board, prompt &amp; controls above the fold</sub></p>
    </td>
  </tr>
</table>

## Features

- **In-Browser Stockfish Analysis (`/game/...`):** Full-game move classification (`Sacrifice !!`, `Critical !`, `Best ★`, `Strong ✓`, `Solid`, `Theory`, `Inaccuracy ?!`, `Mistake ?`, `Missed Win ✕`, `Blunder ??`), **Performance Est.**, live MultiPV engine lines (`Depth 10–15`), click-to-play best lines, interactive mistake Retry, and one-click **Copy FEN** / **Make Puzzle**.
- **Fork Any Position into a New Tab (`/play`):** Branch from any mainline move, engine variation, custom FEN, or curated **Opening Sparring** line (`Italian Game`, `Sicilian Defense`, `French Defense`, `Queen's Gambit`, `London System`, `King's Indian`). Spar against Stockfish calibrated to your opponent's Elo + 50 (with `±50` controls, presets `500–2800`, Swap Sides, Undo, Hint) or switch to **Free Sandbox**, then click **Save & Review Fork** without skewing competitive Insights.
- **Stockfish Tactical Puzzle Studio (`/puzzles`):** Includes 6 verified classic puzzles, batch puzzle mining from your own games (`Mine from Archive`), **Create from FEN** verifier, pulsing piece-origin hints, keyboard shortcuts (`h` hint, `n` next, `r` retry, `f` flip), and local persistence in `data/puzzles.json`.
- **BYO AI Chess Coach Agent (`/agent` + embedded `AI Coach` panels):** Works out of the box with the offline **Built-in Local Coach** (grounded in Stockfish MultiPV + `chess.js`), or connect your own **Ollama** local LLM, **Google Gemini**, or **OpenAI-compatible** endpoint (`OpenAI`, `OpenRouter`, `Groq`, `LM Studio`, `vLLM`) via the local Vite proxy. Features clickable legal move pills and strict Socratic no-spoiler puzzle hints.
- **Multi-Platform Archive Sync & Multi-Game Import (`/games`, `/import`, `/insights`):** Import single or multi-game `.pgn` collections, load custom FENs into `/play`, or sync public **Chess.com** and **Lichess** archives to `data/games.json` (git-ignored). Insights tracks accuracy by phase, castling rate, loss breakdown, openings, and practice recommendations.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

### Optional Environment Variables (BYO AI Providers)

If you use Google Gemini or an OpenAI-compatible API without pasting a key in `/agent`, set:

```bash
export GEMINI_API_KEY=...
# or
export OPENAI_API_KEY=...
```

### Optional CLI Sync

```bash
# Sync public games from Chess.com into local data/games.json
npm run sync -- <your-chesscom-username>

# Sync recent public games from Lichess into local data/games.json
npm run sync:lichess -- <your-lichess-username>
```

### Tests & Production Build

```bash
npm test
npm run build
```

### Cross-Platform Apps (PWA, Android & iOS via Capacitor)

KnightLens runs from a single codebase across Web/PWA (with offline IndexedDB vault and Service Worker precaching Stockfish WASM), **Android**, and **iOS** (using Swift Package Manager):

```bash
# Build web/PWA assets and sync into android/ + ios/
npm run cap:sync

# Open native Android project in Android Studio
npm run cap:android

# Open native iOS project in Xcode (macOS)
npm run cap:ios
```

## Feature Requests & Feedback

Have an idea for a new study drill, engine visualization, mobile UX improvement, or integration?

- **[Request a Feature](https://github.com/sinsinan/knightlens/issues/new?template=feature_request.yml)** — share your chess workflow and proposed improvement
- **[Report a Bug](https://github.com/sinsinan/knightlens/issues/new?template=bug_report.yml)** — flag a bug, broken mobile layout, or PGN/FEN edge case
- **[Browse Open Issues](https://github.com/sinsinan/knightlens/issues)** — upvote or comment on existing requests

## License

KnightLens is licensed under the **GNU General Public License v3.0 (GPL-3.0)** because it bundles Stockfish WASM (`stockfish.js`, GPL-3.0). See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full third-party attributions.
