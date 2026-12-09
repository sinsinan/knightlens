export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

/**
 * Always normalized to White's perspective:
 * - Positive `cp` / positive `mate` = advantage White
 * - Negative `cp` / negative `mate` = advantage Black
 * - `terminalWinner` set when the position is already checkmate.
 */
export interface EvalScore {
  cp: number | null;
  mate: number | null;
  terminalWinner?: PieceColor;
  isDraw?: boolean;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  score: EvalScore;
  pvUci: string[];
  pvSan: string[];
}

export interface ParsedPly {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PieceType;
  flags: string;
  fenBefore: string;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
}

export interface AnalyzedMove extends ParsedPly {
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  winProbBefore: number;
  winProbAfter: number;
  winLoss: number;
  accuracy: number;
  classification: MoveClassification;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  bestLineUci: string[];
  bestLineSan: string[];
  secondBestEval: EvalScore | null;
  coachTitle: string;
  coachComment: string;
  openingName?: string;
  eco?: string;
  isKeyMoment: boolean;
  keyMomentReason?: string;
}

export interface GameMeta {
  event: string;
  site: string;
  date: string;
  white: string;
  black: string;
  whiteElo: string;
  blackElo: string;
  result: string;
  eco: string;
  ecoUrl: string;
  opening: string;
  timeControl: string;
  termination: string;
  link: string;
  whiteUrl: string;
  blackUrl: string;
}

export interface PlayerStats {
  accuracy: number;
  estimatedElo: number;
  counts: Record<MoveClassification, number>;
  openingAcc: number | null;
  middlegameAcc: number | null;
  endgameAcc: number | null;
}

export interface GameReviewSummary {
  white: PlayerStats;
  black: PlayerStats;
  keyMoments: number[];
}

export interface MaterialState {
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  whiteAdvantage: number; // >0 White up, <0 Black up
}

export type BoardThemeId = 'slate' | 'walnut' | 'emerald' | 'midnight';

export interface BatchAnalysisStatus {
  running: boolean;
  completedGames: number;
  totalGames: number;
  currentOpponent: string;
  currentPly: number;
  totalPlies: number;
}

export interface CustomArrow {
  from: string;
  to: string;
  color?: string;
}

export type WeaknessCategory =
  | 'hanging_pieces'
  | 'missed_tactics'
  | 'missed_mates'
  | 'king_safety'
  | 'opening_errors'
  | 'converting_advantages'
  | 'endgame_technique'
  | 'defensive_pressure'
  | 'time_management'
  | 'opening_repertoire'
  | 'color_imbalance';

export interface WeaknessExample {
  gameId: string;
  opponent: string;
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  bestMoveSan: string | null;
  category: WeaknessCategory;
  note: string;
  winLoss: number;
}

export interface GameWeaknessSignals {
  hangingPiecesCount: number;
  missedTacticsCount: number;
  missedMatesCount: number;
  earlyErrorsCount: number;
  castledByMove12: boolean;
  blownAdvantagesCount: number;
  defensiveErrorsCount: number;
  endgameErrorsCount: number;
  examples: WeaknessExample[];
}

export interface StoredGameRecord {
  id: string;
  savedAt: string;
  pgn: string;
  meta: GameMeta;
  userColor: PieceColor;
  userHandle: string;
  resultForUser: 'win' | 'loss' | 'draw';
  openingEco: string;
  openingName: string;
  totalPlies: number;
  reviewedDepth?: number;
  userStats?: PlayerStats;
  opponentStats?: PlayerStats;
  weaknessSignals?: GameWeaknessSignals;
  source?: 'pgn' | 'chesscom' | 'lichess' | 'fork';
  timeClass?: string;
  endTime?: number;
  userRating?: number;
  opponentRating?: number;
  userResultDetail?: string;
  castledByMove12Fast?: boolean;
  chessComAccuracy?: number;
}

export interface CoachRecommendation {
  id: string;
  category: WeaknessCategory;
  severity: 'high' | 'medium' | 'tip';
  title: string;
  metric: string;
  explanation: string;
  drill: string;
  examples: WeaknessExample[];
}

export interface OpeningStat {
  eco: string;
  name: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  avgAccuracy: number | null;
}

export interface CoachInsights {
  totalGames: number;
  reviewedGames: number;
  wins: number;
  losses: number;
  draws: number;
  avgAccuracy: number | null;
  bestAccuracy: number | null;
  avgEstimatedElo: number | null;
  latestRating: number | null;
  winRate: number;
  castlingRate: number | null;
  whiteRecord: { games: number; wins: number; winRate: number; avgAcc: number | null };
  blackRecord: { games: number; wins: number; winRate: number; avgAcc: number | null };
  lossBreakdown: {
    checkmated: number;
    timeout: number;
    resigned: number;
    abandoned: number;
    other: number;
    totalLosses: number;
  };
  timeControls: {
    timeClass: string;
    games: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
  }[];
  ratingTrend: {
    gameId: string;
    date: string;
    rating: number;
    timeClass: string;
  }[];
  phaseAvg: {
    opening: number | null;
    middlegame: number | null;
    endgame: number | null;
    weakestPhase: 'opening' | 'middlegame' | 'endgame' | null;
  };
  accuracyTrend: {
    gameId: string;
    date: string;
    opponent: string;
    accuracy: number;
    result: 'win' | 'loss' | 'draw';
  }[];
  openings: OpeningStat[];
  recommendations: CoachRecommendation[];
}

export type PuzzleTheme =
  | 'mate_in_1'
  | 'mate_in_2'
  | 'mate_in_3'
  | 'fork'
  | 'hanging_piece'
  | 'sacrifice'
  | 'check_and_win'
  | 'promotion'
  | 'defensive_only_move'
  | 'tactic';

export type PuzzleDifficulty = 'easy' | 'medium' | 'hard' | 'master';

export interface ChessPuzzle {
  id: string;
  createdAt: string;
  sourceGameId?: string;
  sourceMovePly?: number;
  opponentName?: string;
  fen: string;
  setupFen?: string;
  setupMoveUci?: string;
  solverColor: PieceColor;
  solutionUci: string[];
  solutionSan: string[];
  themes: PuzzleTheme[];
  difficulty: PuzzleDifficulty;
  rating: number;
  title: string;
  hintText: string;
  explanation?: string;
  status: 'unsolved' | 'solved' | 'failed';
  attempts: number;
  lastAttemptAt?: string;
  isBuiltin?: boolean;
}

export type AgentProviderId =
  | 'builtin'
  | 'ollama'
  | 'gemini'
  | 'openai_compatible';

export interface AgentConfig {
  provider: AgentProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  coachStyle: 'concise' | 'socratic' | 'detailed';
}

export type SkillLevel = 'beginner' | 'club' | 'advanced';

export type StorageMode = 'disk' | 'indexedDB' | 'localStorage';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  providerLabel?: string;
  suggestedMoves?: string[];
}
