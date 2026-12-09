import { syncLichessPlayer } from './chesscomSyncCore.mjs';

const username = process.argv[2]?.trim();
const maxGames = parseInt(process.argv[3] || '200', 10) || 200;

if (!username) {
  console.error('Usage: npm run sync:lichess -- <lichess-username> [maxGames]');
  process.exit(1);
}

console.log(`Syncing up to ${maxGames} Lichess games for "${username}"...`);

const res = await syncLichessPlayer(username, maxGames);

console.log(`Fetched games   : ${res.fetchedCount} (skipped ${res.skippedCount})`);
console.log(`Added new       : ${res.addedCount}`);
console.log(`Merged existing : ${res.updatedCount}`);
console.log(`Total stored    : ${res.totalStored}`);
console.log(`Saved to        : ${res.storagePath}`);
