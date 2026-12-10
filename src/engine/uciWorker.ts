import { Chess } from 'chess.js';
import type { EngineLine, EvalScore, PieceColor } from '../types/chess';
import { uciLineToSan } from './pgnUtils';

export interface EvaluateOptions {
  depth: number;
  multiPv?: number;
  skillLevel?: number;
  signal?: AbortSignal;
  onUpdate?: (lines: EngineLine[]) => void;
}

/**
 * Normalizes a Stockfish UCI score (which is always from side-to-move's perspective)
 * into White's perspective.
 */
export function normalizeScoreToWhite(
  rawScore: { cp?: number | null; mate?: number | null },
  turn: PieceColor,
): EvalScore {
  const sign = turn === 'w' ? 1 : -1;
  if (rawScore.mate != null) {
    return {
      cp: null,
      mate: rawScore.mate * sign,
    };
  }
  return {
    cp: (rawScore.cp ?? 0) * sign,
    mate: null,
  };
}

/**
 * Parses a single UCI `info` line into an EngineLine if it contains score & pv.
 */
export function parseUciInfoLine(
  line: string,
  fen: string,
): EngineLine | null {
  if (!line.startsWith('info ') || !line.includes(' score ')) return null;
  if (line.includes('upperbound') || line.includes('lowerbound')) return null;

  const depthMatch = /\bdepth\s+(\d+)/.exec(line);
  const multiPvMatch = /\bmultipv\s+(\d+)/.exec(line);
  const cpMatch = /\bscore\s+cp\s+(-?\d+)/.exec(line);
  const mateMatch = /\bscore\s+mate\s+(-?\d+)/.exec(line);
  const pvMatch = /\bpv\s+(.+)$/.exec(line);

  if (!depthMatch || (!cpMatch && !mateMatch) || !pvMatch) return null;

  const turn = (fen.split(' ')[1] as PieceColor) || 'w';
  const depth = parseInt(depthMatch[1], 10);
  const multipv = multiPvMatch ? parseInt(multiPvMatch[1], 10) : 1;

  const score = normalizeScoreToWhite(
    {
      cp: cpMatch ? parseInt(cpMatch[1], 10) : null,
      mate: mateMatch ? parseInt(mateMatch[1], 10) : null,
    },
    turn,
  );

  const pvUci = pvMatch[1].trim().split(/\s+/).filter(Boolean);
  const pvSan = uciLineToSan(fen, pvUci, 8);

  return {
    multipv,
    depth,
    score,
    pvUci,
    pvSan,
  };
}

export function getTerminalPositionScore(fen: string): EngineLine[] | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    const turn = chess.turn() as PieceColor;
    const winner: PieceColor = turn === 'w' ? 'b' : 'w';
    return [
      {
        multipv: 1,
        depth: 0,
        score: {
          cp: null,
          mate: 0,
          terminalWinner: winner,
        },
        pvUci: [],
        pvSan: [],
      },
    ];
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return [
      {
        multipv: 1,
        depth: 0,
        score: {
          cp: 0,
          mate: null,
          isDraw: true,
        },
        pvUci: [],
        pvSan: [],
      },
    ];
  }
  return null;
}

export class StockfishEngine {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private listeners = new Set<(line: string) => void>();
  private currentMultiPv = 1;
  private currentSkillLevel = 20;
  private terminated = false;

  private ensureWorker(): Promise<void> {
    if (this.terminated) {
      return Promise.reject(new Error('StockfishEngine has been terminated'));
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(
          `${import.meta.env.BASE_URL}stockfish/stockfish.wasm.js`,
        );
        this.worker = worker;

        let gotUciOk = false;
        const timeout = setTimeout(() => {
          reject(new Error('Stockfish worker initialization timed out'));
        }, 15000);

        const initHandler = (e: MessageEvent<string>) => {
          const msg = typeof e.data === 'string' ? e.data : String(e.data);
          for (const listener of this.listeners) {
            listener(msg);
          }
          if (!gotUciOk && msg.trim() === 'uciok') {
            gotUciOk = true;
            worker.postMessage('isready');
          } else if (gotUciOk && msg.trim() === 'readyok') {
            clearTimeout(timeout);
            resolve();
          }
        };

        worker.onmessage = initHandler;
        worker.onerror = (err) => {
          clearTimeout(timeout);
          reject(new Error(err.message || 'Stockfish worker failed to load'));
        };

        worker.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });

    return this.readyPromise;
  }

  private send(cmd: string): void {
    this.worker?.postMessage(cmd);
  }

  public evaluatePosition(
    fen: string,
    options: EvaluateOptions,
  ): Promise<EngineLine[]> {
    const terminal = getTerminalPositionScore(fen);
    if (terminal) {
      options.onUpdate?.(terminal);
      return Promise.resolve(terminal);
    }

    const task = async (): Promise<EngineLine[]> => {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      await this.ensureWorker();
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const multiPv = Math.max(1, options.multiPv ?? 1);
      const depth = Math.max(1, options.depth);

      return new Promise<EngineLine[]>((resolve, reject) => {
        const linesByPv = new Map<number, EngineLine>();
        let settled = false;

        const cleanup = () => {
          this.listeners.delete(onMessage);
          options.signal?.removeEventListener('abort', onAbort);
        };

        const finish = (result: EngineLine[]) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(result);
        };

        const sortedLines = (): EngineLine[] =>
          Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);

        const onAbort = () => {
          if (settled) return;
          settled = true;
          this.send('stop');
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
        };

        const onMessage = (raw: string) => {
          const line = raw.trim();
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, fen);
            if (parsed) {
              const prev = linesByPv.get(parsed.multipv);
              if (!prev || parsed.depth >= prev.depth) {
                linesByPv.set(parsed.multipv, parsed);
                options.onUpdate?.(sortedLines());
              }
            }
          } else if (line.startsWith('bestmove')) {
            finish(sortedLines());
          }
        };

        options.signal?.addEventListener('abort', onAbort, { once: true });
        this.listeners.add(onMessage);

        const targetSkill =
          options.skillLevel !== undefined
            ? Math.max(0, Math.min(20, Math.round(options.skillLevel)))
            : 20;
        if (this.currentSkillLevel !== targetSkill) {
          this.currentSkillLevel = targetSkill;
          this.send(`setoption name Skill Level value ${targetSkill}`);
        }
        if (this.currentMultiPv !== multiPv) {
          this.currentMultiPv = multiPv;
          this.send(`setoption name MultiPV value ${multiPv}`);
        }
        this.send(`position fen ${fen}`);
        this.send(`go depth ${depth}`);
      });
    };

    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  public stop(): void {
    this.send('stop');
  }

  public terminate(): void {
    this.terminated = true;
    this.listeners.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
  }
}
