export type CellState = 'filled' | 'removed' | 'unused';
export type GameStatus = 'playing' | 'stageClear' | 'gameOver';
export type BoardConfigDifficulty = 'easy' | 'normal' | 'hard';
export type ThemeMode = 'classic' | 'neon';
export type ConnectionDirection =
  | 'horizontal'
  | 'vertical'
  | 'diagonal'
  | 'nextRow';

export interface Cell {
  id: string;
  row: number;
  col: number;
  value: number | null;
  state: CellState;
  generation: number;
}

export interface GameRow {
  rowId: string;
  activeLength: number;
  cells: Cell[];
}

export type Board = GameRow[];

export interface BoardConfig {
  id: string;
  fullRows: number;
  extraCells: number;
  label: string;
  difficulty: BoardConfigDifficulty;
}

export interface IdCounters {
  nextCellId: number;
  nextRowId: number;
}

export interface GeneratedBoard {
  board: Board;
  nextIds: IdCounters;
}

export type ZeroAddSolveDifficulty = 'easy' | 'medium' | 'hard' | 'brutal';

export interface CellPair {
  a: Cell;
  b: Cell;
}

export interface ConnectionMeta {
  direction: ConnectionDirection;
  distance: number;
  gapCount: number;
  blockerIds: string[];
}

export interface ValidPair extends CellPair, ConnectionMeta {}

export interface InitialPairBreakdown {
  initialValidPairs: number;
  horizontalVisiblePairs: number;
  verticalPairs: number;
  diagonalPairs: number;
  nextRowPairs: number;
  sameNumberPairs: number;
  tenPairs: number;
  sameNumberPairRatio: number;
}

export interface BoardDifficultyAnalysis extends InitialPairBreakdown {
  singletonDigitKinds: number;
  maxDigitFrequency: number;
  rowClearPotential: number;
  branchingAfterFirstMove: number;
  zeroAddSolveEstimate: ZeroAddSolveDifficulty;
}

export interface GameState {
  board: Board;
  score: number;
  stageStartScore: number;
  stage: number;
  addsRemaining: number;
  hintsRemaining: number;
  generation: number;
  config: BoardConfig;
  nextCellId: number;
  nextRowId: number;
  lastPairAt: number | null;
  combo: number;
  status: GameStatus;
}

export interface ScoringContext {
  stage: number;
  combo: number;
  timeSinceLastPair: number;
}

export interface FloatingScore {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface PairRemovalEffect {
  id: string;
  a: {
    row: number;
    col: number;
  };
  b: {
    row: number;
    col: number;
  };
}

export interface BoardCelebration {
  id: string;
  kind: 'digit-clear' | 'line-clear';
  badge: string;
  label: string;
}

export interface AppendDrop {
  id: string;
  value: number;
  row: number;
  col: number;
  generation: number;
  delayMs: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning';
}

export interface SaveData {
  version: number;
  bestScore: number;
  game: GameState | null;
  theme: ThemeMode;
}
