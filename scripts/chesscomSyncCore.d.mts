export const DATA_FILE_PATH: string;
export const PUZZLES_FILE_PATH: string;
export function normalizeChessComGameId(urlOrLink: string): string;
export function normalizeLichessGameId(gameId: string): string;
export function readDiskGames(): unknown[];
export function writeDiskGames(games: unknown[]): unknown[];
export function upsertDiskGames(incomingRecords: unknown[]): {
  games: unknown[];
  addedCount: number;
  updatedCount: number;
};
export function deleteDiskGame(id: string): unknown[];
export function readDiskPuzzles(): unknown[];
export function writeDiskPuzzles(puzzles: unknown[]): unknown[];
export function upsertDiskPuzzles(incoming: unknown[]): {
  puzzles: unknown[];
  addedCount: number;
  updatedCount: number;
};
export function deleteDiskPuzzle(id: string): unknown[];
export function syncChessComPlayer(username: string): Promise<{
  username: string;
  archivesCount: number;
  fetchedCount: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  totalStored: number;
  storagePath: string;
  games: unknown[];
}>;
export function syncLichessPlayer(
  username: string,
  maxGames?: number,
): Promise<{
  username: string;
  archivesCount: number;
  fetchedCount: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  totalStored: number;
  storagePath: string;
  games: unknown[];
}>;
