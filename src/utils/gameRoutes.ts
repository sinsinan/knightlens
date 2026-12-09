import type { PieceColor } from '../types/chess';

/**
 * Converts a stored game ID (e.g. "chesscom:live:188399744772", "lichess:abcd1234", or "fork:...")
 * into a clean URL slug (e.g. "live-188399744772", "lichess-abcd1234", or "fork-...").
 */
export function gameIdToSlug(id: string): string {
  const cc = /^chesscom:(live|daily):(\d+)$/i.exec(id);
  if (cc) {
    return `${cc[1].toLowerCase()}-${cc[2]}`;
  }
  const li = /^lichess:([a-zA-Z0-9]{6,16})$/i.exec(id);
  if (li) {
    return `lichess-${li[1]}`;
  }
  const fk = /^fork:([a-zA-Z0-9_-]+)$/i.exec(id);
  if (fk) {
    return `fork-${fk[1]}`;
  }
  return encodeURIComponent(id);
}

/**
 * Restores a URL slug back into a stored game ID.
 */
export function slugToGameId(slug: string): string {
  const cc = /^(live|daily)-(\d+)$/i.exec(slug);
  if (cc) {
    return `chesscom:${cc[1].toLowerCase()}:${cc[2]}`;
  }
  const li = /^lichess-([a-zA-Z0-9]{6,16})$/i.exec(slug);
  if (li) {
    return `lichess:${li[1]}`;
  }
  const fk = /^fork-([a-zA-Z0-9_-]+)$/i.exec(slug);
  if (fk) {
    return `fork:${fk[1]}`;
  }
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function buildGameReviewUrl(
  id: string,
  opts?: { ply?: number; tab?: 'review' | 'analysis' },
): string {
  const base = `/game/${gameIdToSlug(id)}`;
  const params = new URLSearchParams();
  if (opts?.ply != null && Number.isFinite(opts.ply)) {
    params.set('ply', String(Math.max(0, Math.floor(opts.ply))));
  }
  if (opts?.tab && opts.tab !== 'review') {
    params.set('tab', opts.tab);
  }
  const q = params.toString();
  return q ? `${base}?${q}` : base;
}

export interface ForkPlayUrlOptions {
  fromId?: string;
  ply?: number;
  lineUci?: string[];
  fen?: string;
  side?: PieceColor;
  elo?: number;
  opponentName?: string;
  opponentElo?: number | null;
  mode?: 'bot' | 'sandbox';
}

export interface ParsedForkPlayParams {
  fromSlug: string | null;
  ply: number | null;
  lineUci: string[];
  fen: string | null;
  side: PieceColor | null;
  elo: number | null;
  opponentName: string | null;
  opponentElo: number | null;
  mode: 'bot' | 'sandbox';
}

export function buildForkPlayUrl(opts: ForkPlayUrlOptions): string {
  const params = new URLSearchParams();
  if (opts.fromId) {
    params.set('from', gameIdToSlug(opts.fromId));
  }
  if (opts.ply != null && Number.isFinite(opts.ply)) {
    params.set('ply', String(Math.max(0, Math.floor(opts.ply))));
  }
  const cleanLine = (opts.lineUci ?? []).map((u) => u.trim()).filter(Boolean);
  if (cleanLine.length > 0) {
    params.set('line', cleanLine.join(','));
  }
  if (opts.fen) {
    params.set('fen', opts.fen);
  }
  if (opts.side) {
    params.set('side', opts.side);
  }
  if (opts.elo != null && Number.isFinite(opts.elo)) {
    const clamped = Math.max(250, Math.min(2800, Math.round(opts.elo)));
    params.set('elo', String(clamped));
  }
  if (opts.opponentName && opts.opponentName.trim()) {
    params.set('opp', opts.opponentName.trim());
  }
  if (
    opts.opponentElo != null &&
    Number.isFinite(opts.opponentElo) &&
    opts.opponentElo > 0
  ) {
    params.set('oppElo', String(Math.round(opts.opponentElo)));
  }
  if (opts.mode === 'sandbox') {
    params.set('mode', 'sandbox');
  }
  const q = params.toString();
  return q ? `/play?${q}` : '/play';
}

export function parseForkPlayParams(
  searchParams: URLSearchParams,
): ParsedForkPlayParams {
  const fromSlug = searchParams.get('from')?.trim() || null;

  const rawPly = searchParams.get('ply');
  const parsedPly = rawPly !== null ? parseInt(rawPly, 10) : NaN;
  const ply =
    Number.isFinite(parsedPly) && parsedPly >= 0
      ? Math.floor(parsedPly)
      : null;

  const rawLine = searchParams.get('line') ?? '';
  const lineUci = rawLine
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const fen = searchParams.get('fen')?.trim() || null;

  const rawSide = searchParams.get('side');
  const side: PieceColor | null =
    rawSide === 'w' || rawSide === 'b' ? rawSide : null;

  const rawElo = searchParams.get('elo');
  const parsedElo = rawElo !== null ? parseInt(rawElo, 10) : NaN;
  const elo = Number.isFinite(parsedElo)
    ? Math.max(250, Math.min(2800, Math.round(parsedElo)))
    : null;

  const opponentName = searchParams.get('opp')?.trim() || null;

  const rawOppElo = searchParams.get('oppElo');
  const parsedOppElo = rawOppElo !== null ? parseInt(rawOppElo, 10) : NaN;
  const opponentElo =
    Number.isFinite(parsedOppElo) && parsedOppElo > 0
      ? Math.round(parsedOppElo)
      : null;

  const rawMode = searchParams.get('mode');
  const mode: 'bot' | 'sandbox' = rawMode === 'sandbox' ? 'sandbox' : 'bot';

  return {
    fromSlug,
    ply,
    lineUci,
    fen,
    side,
    elo,
    opponentName,
    opponentElo,
    mode,
  };
}
