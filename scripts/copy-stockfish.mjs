import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const sourceDir = resolve(rootDir, 'node_modules/stockfish.js');
const targetDir = resolve(rootDir, 'public/stockfish');

const files = ['stockfish.wasm.js', 'stockfish.wasm'];

if (!existsSync(sourceDir)) {
  console.warn('[copy-stockfish] node_modules/stockfish.js not found yet, skipping.');
  process.exit(0);
}

mkdirSync(targetDir, { recursive: true });

for (const file of files) {
  const src = resolve(sourceDir, file);
  const dst = resolve(targetDir, file);
  if (existsSync(src)) {
    copyFileSync(src, dst);
  }
}
console.log('[copy-stockfish] Copied stockfish.wasm.js and stockfish.wasm to public/stockfish/');
