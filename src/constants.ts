import type { BoardConfig, ThemeMode } from './types';

export const GRID_COLS = 9;
export const MAX_ADDS = 5;
export const MAX_HINTS = 5;
export const STORAGE_VERSION = 1;
export const STORAGE_KEY = 'number-match-save-v1';
export const COMBO_WINDOW_MS = 3500;
export const DEFAULT_THEME: ThemeMode = 'classic';

export const REMOVE_ANIMATION_MS = 180;
export const BOARD_CELEBRATION_MS = 1650;
export const HINT_HIGHLIGHT_MS = 2500;
export const SHAKE_DURATION_MS = 400;
export const TOAST_DURATION_MS = 1400;
export const APPEND_DROP_TOTAL_MS = 1000;
export const APPEND_DROP_DURATION_MS = 380;

export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const PAIR_PATTERNS: Array<[number, number]> = [
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 6],
  [7, 7],
  [8, 8],
  [9, 9],
  [1, 9],
  [2, 8],
  [3, 7],
  [4, 6],
];

export const STAGE1_WIDTH = GRID_COLS;
export const STAGE1_FULL_ROWS = 4;
export const STAGE1_TAIL_COUNT = 6;
export const STAGE1_TOTAL_CELLS = STAGE1_FULL_ROWS * STAGE1_WIDTH + STAGE1_TAIL_COUNT;

export const TARGET_INITIAL_PAIRS_MIN = 3;
export const TARGET_INITIAL_PAIRS_MAX = 4;
export const ACCEPTABLE_INITIAL_PAIRS_MIN = 2;
export const ACCEPTABLE_INITIAL_PAIRS_MAX = 5;

export const TARGET_HORIZONTAL_VISIBLE_PAIRS_MAX = 1;
export const ACCEPTABLE_HORIZONTAL_VISIBLE_PAIRS_MAX = 2;

export const TARGET_VERTICAL_PAIRS_MAX = 2;
export const TARGET_DIAGONAL_PAIRS_MAX = 1;
export const TARGET_NEXT_ROW_PAIRS_MAX = 1;

export const MAX_SINGLETON_DIGIT_KINDS = 2;
export const PREFERRED_MAX_DIGIT_FREQUENCY_MIN = 4;
export const PREFERRED_MAX_DIGIT_FREQUENCY_MAX = 6;

export const PREFERRED_SAME_NUMBER_PAIR_RATIO_MIN = 0.55;
export const PREFERRED_SAME_NUMBER_PAIR_RATIO_MAX = 0.8;

export const MIN_ROW_CLEAR_POTENTIAL = 1;

export const CANDIDATE_GENERATION_COUNT = 50;
export const MIN_ACCEPTED_STAGE1_SCORE = 78;

export const STAGE1_BOARD_CONFIG: BoardConfig = {
  id: '4-6',
  fullRows: STAGE1_FULL_ROWS,
  extraCells: STAGE1_TAIL_COUNT,
  label: 'ノーマル',
  difficulty: 'normal',
};

export const BOARD_CONFIGS: BoardConfig[] = [
  { id: '3-5', fullRows: 3, extraCells: 5, label: 'イージー', difficulty: 'easy' },
  STAGE1_BOARD_CONFIG,
  { id: '5-6', fullRows: 5, extraCells: 6, label: 'ハード', difficulty: 'hard' },
];

export function resolveBoardConfig(config?: Partial<BoardConfig> | null): BoardConfig {
  if (config?.id) {
    const matchedById = BOARD_CONFIGS.find((candidate) => candidate.id === config.id);
    if (matchedById) {
      return matchedById;
    }
  }

  if (typeof config?.fullRows === 'number' && typeof config.extraCells === 'number') {
    const matchedByShape = BOARD_CONFIGS.find(
      (candidate) => candidate.fullRows === config.fullRows && candidate.extraCells === config.extraCells,
    );
    if (matchedByShape) {
      return matchedByShape;
    }
  }

  return STAGE1_BOARD_CONFIG;
}

export function getGenerationTone(generation: number): 'ink' | 'indigo' {
  return generation % 2 === 0 ? 'ink' : 'indigo';
}
