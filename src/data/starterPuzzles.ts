import { Chess } from 'chess.js';
import type {
  ChessPuzzle,
  PieceColor,
  PuzzleDifficulty,
  PuzzleTheme,
} from '../types/chess';

interface StarterSeed {
  id: string;
  title: string;
  setupFen: string;
  setupMoveUci: string;
  solutionUci: string[];
  themes: PuzzleTheme[];
  difficulty: PuzzleDifficulty;
  rating: number;
  hintText: string;
  explanation: string;
}

function buildStarterPuzzle(seed: StarterSeed): ChessPuzzle {
  const chess = new Chess(seed.setupFen);
  const setupObj = chess.move({
    from: seed.setupMoveUci.slice(0, 2),
    to: seed.setupMoveUci.slice(2, 4),
    promotion:
      seed.setupMoveUci.length > 4 ? seed.setupMoveUci[4] : undefined,
  });
  if (!setupObj) {
    throw new Error(`Invalid starter puzzle setupMoveUci in ${seed.id}`);
  }

  const fen = chess.fen();
  const solverColor = chess.turn() as PieceColor;

  const solutionSan: string[] = [];
  for (const uci of seed.solutionUci) {
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!m) {
      throw new Error(`Invalid starter puzzle solutionUci "${uci}" in ${seed.id}`);
    }
    solutionSan.push(m.san);
  }

  return {
    id: seed.id,
    createdAt: '2026-01-01T00:00:00.000Z',
    fen,
    setupFen: seed.setupFen,
    setupMoveUci: seed.setupMoveUci,
    solverColor,
    solutionUci: seed.solutionUci,
    solutionSan,
    themes: seed.themes,
    difficulty: seed.difficulty,
    rating: seed.rating,
    title: seed.title,
    hintText: seed.hintText,
    explanation: seed.explanation,
    status: 'unsolved',
    attempts: 0,
    isBuiltin: true,
  };
}

const STARTER_SEEDS: StarterSeed[] = [
  {
    id: 'builtin-free-queen',
    title: 'Spot the Free Queen',
    setupFen:
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3',
    setupMoveUci: 'd8h4',
    solutionUci: ['f3h4'],
    themes: ['hanging_piece'],
    difficulty: 'easy',
    rating: 450,
    hintText:
      'Black brought the Queen out too early onto a square your Knight already attacks.',
    explanation:
      '4. Nxh4! captures the undefended Queen cleanly for free.',
  },
  {
    id: 'builtin-queen-kiss-mate',
    title: 'Queen & Bishop Team Checkmate',
    setupFen:
      'r4rk1/ppp2ppp/2n5/3p4/8/2Q5/PB3PPP/R4RK1 b - - 0 1',
    setupMoveUci: 'a7a6',
    solutionUci: ['c3g7'],
    themes: ['mate_in_1'],
    difficulty: 'easy',
    rating: 500,
    hintText:
      'Your Bishop on b2 is guarding g7 all the way across the board. Move your Queen right next to their King!',
    explanation:
      'Qxg7# is checkmate because the b2 Bishop protects the Queen so the King cannot take it.',
  },
  {
    id: 'builtin-free-rook',
    title: 'Capture the Undefended Rook',
    setupFen: '6k1/r4ppp/8/8/3B4/8/5PPP/6K1 b - - 0 1',
    setupMoveUci: 'g7g6',
    solutionUci: ['d4a7'],
    themes: ['hanging_piece'],
    difficulty: 'easy',
    rating: 550,
    hintText:
      'Look along the long diagonal from your Bishop on d4 — is Black’s Rook protected?',
    explanation:
      'Bxa7 wins a whole Rook cleanly because nothing defends a7.',
  },
  {
    id: 'builtin-easy-knight-fork',
    title: 'Two-Target Knight Fork',
    setupFen: '4r1k1/5ppp/8/3N4/8/8/5PPP/6K1 b - - 0 1',
    setupMoveUci: 'g7g6',
    solutionUci: ['d5f6', 'g8f8', 'f6e8'],
    themes: ['fork', 'check_and_win'],
    difficulty: 'easy',
    rating: 650,
    hintText:
      'Jump your Knight to a square where it gives check to the King AND attacks the Rook at the same time.',
    explanation:
      'Nf6+! forks the King and the Rook on e8 — after the King moves, Nxe8 wins the Rook.',
  },
  {
    id: 'builtin-opera-finale',
    title: 'Opera Game (1858): Deflection Sacrifice',
    setupFen:
      '4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15',
    setupMoveUci: 'f6d7',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    themes: ['sacrifice', 'mate_in_2'],
    difficulty: 'medium',
    rating: 1150,
    hintText:
      'Notice the pin on the e8 king and the open d-file. Can you force the d7 defender away from d8?',
    explanation:
      '16. Qb8+!! deflects the knight away from d8, after which 16... Nxb8 allows 17. Rd8# checkmate.',
  },
  {
    id: 'builtin-legals-mate',
    title: "Legal's Classic: Minor-Piece Checkmate Net",
    setupFen:
      'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5',
    setupMoveUci: 'g4d1',
    solutionUci: ['c4f7', 'e8e7', 'c3d5'],
    themes: ['mate_in_2', 'sacrifice'],
    difficulty: 'medium',
    rating: 1050,
    hintText:
      'Look at f7 and notice the black king has almost no safe escape squares.',
    explanation:
      '6. Bxf7+! forces 6... Ke7, when 7. Nd5# delivers a textbook three-piece checkmate.',
  },
  {
    id: 'builtin-royal-fork',
    title: 'Knight Royal Fork on c7',
    setupFen:
      'q3k2r/pp2pppp/2p5/3N4/8/8/PPP2PPP/4R1K1 b k - 0 1',
    setupMoveUci: 'e7e6',
    solutionUci: ['d5c7', 'e8d8', 'c7a8'],
    themes: ['fork', 'check_and_win'],
    difficulty: 'easy',
    rating: 850,
    hintText:
      'One jumping square checks the king and attacks the corner queen at the same time.',
    explanation:
      'Nc7+! forks the king on e8 and the queen on a8, winning the queen cleanly.',
  },
  {
    id: 'builtin-backrank-deflection',
    title: 'Back-Rank Deflection Checkmate',
    setupFen:
      '5rk1/p4ppp/1p6/3q4/8/3Q4/5PPP/3R2K1 b - - 0 1',
    setupMoveUci: 'd5a2',
    solutionUci: ['d3d8', 'f8d8', 'd1d8'],
    themes: ['sacrifice', 'mate_in_2'],
    difficulty: 'medium',
    rating: 1200,
    hintText:
      'Black’s queen just wandered away from defending the back rank. Look for a forcing sacrifice on d8.',
    explanation:
      'Qd8! deflects Black’s rook away from the back rank, letting Rxd8# deliver checkmate.',
  },
  {
    id: 'builtin-battery-mate-1',
    title: 'Clear the Back-Rank Corridor',
    setupFen:
      '6k1/p4ppp/8/8/8/8/1q3PPP/3R2K1 b - - 0 1',
    setupMoveUci: 'a7a5',
    solutionUci: ['d1d8'],
    themes: ['mate_in_1'],
    difficulty: 'easy',
    rating: 700,
    hintText:
      'Black pushed a flank pawn and left the 8th rank completely unguarded.',
    explanation:
      'Rd8# delivers an instant back-rank checkmate against the boxed-in king.',
  },
  {
    id: 'builtin-promotion-strike',
    title: 'Rook Deflection Into Promotion Mate',
    setupFen:
      '3r1rk1/p1P2ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1',
    setupMoveUci: 'a7a6',
    solutionUci: ['d1d8', 'f8d8', 'c7d8q'],
    themes: ['promotion', 'sacrifice', 'mate_in_2'],
    difficulty: 'hard',
    rating: 1300,
    hintText:
      'Notice the passed pawn on c7 and the back rank weakness. Trade heavy pieces in the right order.',
    explanation:
      '1. Rxd8+! forces 1... Rxd8, allowing 2. cxd8=Q# promotion checkmate!',
  },
];

export const STARTER_PUZZLES: ChessPuzzle[] = STARTER_SEEDS.map(buildStarterPuzzle);
