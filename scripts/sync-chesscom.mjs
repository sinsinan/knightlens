import { syncChessComPlayer } from './chesscomSyncCore.mjs';

const username = process.argv[2]?.trim();
if (!username) {
  console.error('Usage: npm run sync -- <chesscom-username>');
  process.exit(1);
}

console.log(`Syncing Chess.com archives for "${username}"...`);

const res = await syncChessComPlayer(username);

const wins = res.games.filter((g) => g.resultForUser === 'win').length;
const losses = res.games.filter((g) => g.resultForUser === 'loss').length;
const draws = res.games.filter((g) => g.resultForUser === 'draw').length;

console.log(`Archives fetched : ${res.archivesCount}`);
console.log(`Raw games seen   : ${res.fetchedCount} (skipped ${res.skippedCount} variants/empty)`);
console.log(`Added new        : ${res.addedCount}`);
console.log(`Merged existing  : ${res.updatedCount}`);
console.log(`Total stored     : ${res.totalStored} (${wins}W - ${draws}D - ${losses}L)`);
console.log(`Saved to         : ${res.storagePath}`);
