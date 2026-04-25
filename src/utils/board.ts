import {
  ACCEPTABLE_HORIZONTAL_VISIBLE_PAIRS_MAX,
  ACCEPTABLE_INITIAL_PAIRS_MAX,
  ACCEPTABLE_INITIAL_PAIRS_MIN,
  CANDIDATE_GENERATION_COUNT,
  DIGITS,
  GRID_COLS,
  MAX_ADDS,
  MAX_HINTS,
  MAX_SINGLETON_DIGIT_KINDS,
  MIN_ACCEPTED_STAGE1_SCORE,
  MIN_ROW_CLEAR_POTENTIAL,
  PAIR_PATTERNS,
  PREFERRED_MAX_DIGIT_FREQUENCY_MAX,
  PREFERRED_MAX_DIGIT_FREQUENCY_MIN,
  PREFERRED_SAME_NUMBER_PAIR_RATIO_MAX,
  PREFERRED_SAME_NUMBER_PAIR_RATIO_MIN,
  STAGE1_BOARD_CONFIG,
  STAGE1_FULL_ROWS,
  STAGE1_TAIL_COUNT,
  STAGE1_TOTAL_CELLS,
  STAGE1_WIDTH,
  TARGET_DIAGONAL_PAIRS_MAX,
  TARGET_HORIZONTAL_VISIBLE_PAIRS_MAX,
  TARGET_INITIAL_PAIRS_MAX,
  TARGET_INITIAL_PAIRS_MIN,
  TARGET_NEXT_ROW_PAIRS_MAX,
  TARGET_VERTICAL_PAIRS_MAX,
} from '../constants';
import type {
  Board,
  BoardConfig,
  BoardDifficultyAnalysis,
  Cell,
  CellState,
  ConnectionDirection,
  GameRow,
  GameState,
  GeneratedBoard,
  IdCounters,
  InitialPairBreakdown,
  ValidPair,
  ZeroAddSolveDifficulty,
} from '../types';
import { canPair, findAllValidPairs } from './connection';

type CellPosition = {
  row: number;
  col: number;
};

type LayoutEdge = {
  a: number;
  b: number;
  direction: ConnectionDirection;
};

type LayoutInfo = {
  positions: CellPosition[];
  edges: Array<[number, number]>;
  adjacency: number[][];
  typedEdges: LayoutEdge[];
  edgeMap: Map<string, LayoutEdge>;
  indexByPoint: Map<string, number>;
};

type CandidateEvaluation = {
  score: number;
  initialPairCount: number;
  chainReadyMoves: number;
  likelyClearWithoutAdd: boolean;
};

type ReservedPair = {
  a: number;
  b: number;
  preferSameNumber: boolean;
  initial: boolean;
};

type CandidateBlueprint = {
  reservedPairs: ReservedPair[];
  protectedIndices: Set<number>;
  targetPairKeys: Set<string>;
};

type Stage1Candidate = {
  analysis: BoardDifficultyAnalysis;
  score: number;
  values: number[];
};

type FastPairStats = InitialPairBreakdown & {
  pairCountByVertex: number[];
};

type PlayoutStrategy = 'balanced' | 'open' | 'tight' | 'random';

type GenerationProfile = {
  sameNumberWeight: number;
  tenPairWeight: number;
  preferredOpenCounts: Array<{ value: number; weight: number }>;
  openPairScore: number;
  hiddenPairScore: number;
  missedOpenEdgeScore: number;
  desiredPairCenter: number;
  minInitialPairs: number;
  maxInitialPairs: number;
  excessPairPenalty: number;
  targetFollowUp: number;
  minimumChainReadyMoves: number;
  likelyClearScoreDelta: number;
  acceptsLikelyClear: boolean;
};

const DISTINCT_TEN_PAIRS = PAIR_PATTERNS.filter(([left, right]) => left !== right);

function getGenerationProfile(config: BoardConfig, stage: number): GenerationProfile {
  const laterStage = stage >= 4;

  switch (config.difficulty) {
    case 'easy':
      return {
        sameNumberWeight: 4.2,
        tenPairWeight: 0.9,
        preferredOpenCounts: [
          { value: 3, weight: 48 },
          { value: 2, weight: 28 },
          { value: 4, weight: 18 },
          { value: 1, weight: 6 },
        ],
        openPairScore: -30,
        hiddenPairScore: 24,
        missedOpenEdgeScore: 2,
        desiredPairCenter: laterStage ? 4.2 : 3.8,
        minInitialPairs: 3,
        maxInitialPairs: 5,
        excessPairPenalty: 16,
        targetFollowUp: laterStage ? 3.4 : 3.0,
        minimumChainReadyMoves: 2,
        likelyClearScoreDelta: 30,
        acceptsLikelyClear: true,
      };
    case 'hard':
      return {
        sameNumberWeight: 1.1,
        tenPairWeight: 2.9,
        preferredOpenCounts: [
          { value: 1, weight: 48 },
          { value: 0, weight: 34 },
          { value: 2, weight: 18 },
        ],
        openPairScore: -8,
        hiddenPairScore: 62,
        missedOpenEdgeScore: 12,
        desiredPairCenter: laterStage ? 1.5 : 1.1,
        minInitialPairs: 1,
        maxInitialPairs: 2,
        excessPairPenalty: 42,
        targetFollowUp: laterStage ? 1.5 : 1.2,
        minimumChainReadyMoves: 1,
        likelyClearScoreDelta: -280,
        acceptsLikelyClear: false,
      };
    case 'normal':
    default:
      return {
        sameNumberWeight: 2.2,
        tenPairWeight: 1.7,
        preferredOpenCounts: [
          { value: 1, weight: 44 },
          { value: 2, weight: 40 },
          { value: 0, weight: 8 },
          { value: 3, weight: 8 },
        ],
        openPairScore: -16,
        hiddenPairScore: 48,
        missedOpenEdgeScore: 9,
        desiredPairCenter: laterStage ? 2.3 : 1.5,
        minInitialPairs: 1,
        maxInitialPairs: laterStage ? 3 : 2,
        excessPairPenalty: 38,
        targetFollowUp: laterStage ? 2.4 : 1.8,
        minimumChainReadyMoves: 1,
        likelyClearScoreDelta: -220,
        acceptsLikelyClear: false,
      };
  }
}

function cloneIds(ids?: IdCounters): IdCounters {
  return {
    nextCellId: ids?.nextCellId ?? 1,
    nextRowId: ids?.nextRowId ?? 1,
  };
}

function nextCellId(ids: IdCounters): string {
  const id = `c${ids.nextCellId}`;
  ids.nextCellId += 1;
  return id;
}

function nextRowId(ids: IdCounters): string {
  const id = `r${ids.nextRowId}`;
  ids.nextRowId += 1;
  return id;
}

export function createCell(
  row: number,
  col: number,
  value: number | null,
  state: CellState,
  generation: number,
  ids: IdCounters,
): Cell {
  return {
    id: nextCellId(ids),
    row,
    col,
    value,
    state,
    generation,
  };
}

export function createEmptyRow(rowIndex: number, ids: IdCounters): GameRow {
  return {
    rowId: nextRowId(ids),
    activeLength: 0,
    cells: Array.from({ length: GRID_COLS }, (_, col) =>
      createCell(rowIndex, col, null, 'unused', 0, ids),
    ),
  };
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => ({
    rowId: row.rowId,
    activeLength: row.activeLength,
    cells: row.cells.map((cell) => ({ ...cell })),
  }));
}

export function rebuildIndices(board: Board): Board {
  return board.map((row, rowIndex) => ({
    ...row,
    cells: row.cells.map((cell, colIndex) => ({
      ...cell,
      row: rowIndex,
      col: colIndex,
    })),
  }));
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }
  return next;
}

function weightedChoice<T>(options: Array<{ value: T; weight: number }>): T {
  const totalWeight = options.reduce((sum, option) => sum + Math.max(0, option.weight), 0);
  if (totalWeight <= 0) {
    return options[Math.floor(Math.random() * options.length)].value;
  }

  let threshold = Math.random() * totalWeight;
  for (const option of options) {
    threshold -= Math.max(0, option.weight);
    if (threshold <= 0) {
      return option.value;
    }
  }

  return options[options.length - 1].value;
}

function randomDigit(): number {
  return DIGITS[Math.floor(Math.random() * DIGITS.length)];
}

function hasAllDigits(values: number[]): boolean {
  const present = new Set(values);
  return DIGITS.every((digit) => present.has(digit));
}

function getTotalRows(config: BoardConfig): number {
  return config.fullRows + (config.extraCells > 0 ? 1 : 0);
}

function getActiveLengthForRow(config: BoardConfig, rowIndex: number): number {
  if (rowIndex < config.fullRows) {
    return GRID_COLS;
  }
  return config.extraCells;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function getDirectionForPositions(a: CellPosition, b: CellPosition): ConnectionDirection {
  if (a.row === b.row) {
    return 'horizontal';
  }
  if (a.col === b.col) {
    return 'vertical';
  }
  const rowDelta = Math.abs(a.row - b.row);
  const colDelta = Math.abs(a.col - b.col);
  if (rowDelta === 1 && colDelta === 1) {
    return 'diagonal';
  }
  return 'nextRow';
}

function buildLayout(config: BoardConfig): LayoutInfo {
  const positions: CellPosition[] = [];
  const indexByPoint = new Map<string, number>();
  const totalRows = getTotalRows(config);

  for (let row = 0; row < totalRows; row += 1) {
    const activeLength = getActiveLengthForRow(config, row);
    for (let col = 0; col < activeLength; col += 1) {
      const index = positions.length;
      positions.push({ row, col });
      indexByPoint.set(`${row},${col}`, index);
    }
  }

  const edges: Array<[number, number]> = [];
  const typedEdges: LayoutEdge[] = [];
  const seenEdges = new Set<string>();
  const adjacency = positions.map(() => [] as number[]);
  const edgeMap = new Map<string, LayoutEdge>();

  const addEdge = (left: number | undefined, right: number | undefined, direction?: ConnectionDirection) => {
    if (left === undefined || right === undefined || left === right) {
      return;
    }

    const key = edgeKey(left, right);
    if (seenEdges.has(key)) {
      return;
    }

    const nextDirection = direction ?? getDirectionForPositions(positions[left], positions[right]);
    const edge = { a: left, b: right, direction: nextDirection };
    seenEdges.add(key);
    edges.push([left, right]);
    typedEdges.push(edge);
    edgeMap.set(key, edge);
    adjacency[left].push(right);
    adjacency[right].push(left);
  };

  for (const [index, position] of positions.entries()) {
    addEdge(index, indexByPoint.get(`${position.row},${position.col + 1}`), 'horizontal');
    addEdge(index, indexByPoint.get(`${position.row + 1},${position.col}`), 'vertical');
    addEdge(index, indexByPoint.get(`${position.row + 1},${position.col + 1}`), 'diagonal');
    addEdge(index, indexByPoint.get(`${position.row + 1},${position.col - 1}`), 'diagonal');
  }

  for (let row = 0; row < totalRows - 1; row += 1) {
    const currentLength = getActiveLengthForRow(config, row);
    const nextLength = getActiveLengthForRow(config, row + 1);
    if (currentLength === 0 || nextLength === 0) {
      continue;
    }

    addEdge(
      indexByPoint.get(`${row},${currentLength - 1}`),
      indexByPoint.get(`${row + 1},0`),
      'nextRow',
    );
  }

  return {
    positions,
    edges,
    adjacency,
    typedEdges,
    edgeMap,
    indexByPoint,
  };
}

function buildInitialValues(totalFilled: number, stage: number, profile: GenerationProfile): number[] {
  const groups: number[][] = [shuffle([...DIGITS])];
  let remaining = totalFilled - DIGITS.length;

  if (remaining % 2 === 1) {
    const repeated = randomDigit();
    groups.push([repeated, repeated, repeated]);
    remaining -= 3;
  }

  while (remaining > 0) {
    const pair = weightedChoice(
      PAIR_PATTERNS.map((candidate, index) => ({
        value: candidate,
        weight:
          (candidate[0] === candidate[1] ? profile.sameNumberWeight : profile.tenPairWeight) +
          ((stage + index) % 4) * 0.08 +
          Math.random() * 0.18,
      })),
    );
    const ordered = Math.random() > 0.5 ? [...pair] : [pair[1], pair[0]];
    groups.push(ordered);
    remaining -= 2;
  }

  const noisyGroups = groups.map((group) => (Math.random() < 0.18 ? shuffle(group) : group));
  return shuffle(noisyGroups).flat();
}

function pickOpenEdges(layout: LayoutInfo, desiredCount: number): Set<string> {
  const chosen = new Set<string>();
  const usedVertices = new Set<number>();
  const shuffledEdges = shuffle(layout.edges);

  for (const [left, right] of shuffledEdges) {
    if (usedVertices.has(left) || usedVertices.has(right)) {
      continue;
    }

    chosen.add(edgeKey(left, right));
    usedVertices.add(left);
    usedVertices.add(right);
    if (chosen.size >= desiredCount) {
      break;
    }
  }

  return chosen;
}

function countMap(values: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

function scoreValuePlacement(
  value: number,
  index: number,
  assigned: Array<number | null>,
  adjacency: number[][],
  openEdges: Set<string>,
  profile: GenerationProfile,
): number {
  let score = Math.random() * 0.8;

  for (const neighbor of adjacency[index]) {
    const neighborValue = assigned[neighbor];
    if (neighborValue === null) {
      continue;
    }

    const isOpenEdge = openEdges.has(edgeKey(index, neighbor));
    if (canPair(value, neighborValue)) {
      score += isOpenEdge ? profile.openPairScore : profile.hiddenPairScore;
    } else if (isOpenEdge) {
      score += profile.missedOpenEdgeScore;
    }
  }

  return score;
}

function countGraphPairs(values: number[], edges: Array<[number, number]>): number {
  let total = 0;
  for (const [left, right] of edges) {
    if (canPair(values[left], values[right])) {
      total += 1;
    }
  }
  return total;
}

function getGraphPairObjective(pairCount: number, profile: GenerationProfile): number {
  if (pairCount === 0) {
    return 28;
  }
  return (
    Math.abs(pairCount - profile.desiredPairCenter) +
    Math.max(0, pairCount - profile.maxInitialPairs) * profile.excessPairPenalty
  );
}

function optimizeValueArrangement(values: number[], config: BoardConfig, profile: GenerationProfile): number[] {
  const layout = buildLayout(config);
  const current = [...values];
  let currentObjective = getGraphPairObjective(countGraphPairs(current, layout.edges), profile);
  let best = [...current];
  let bestObjective = currentObjective;
  const iterations = Math.max(80, values.length * 10);

  for (let step = 0; step < iterations; step += 1) {
    const left = Math.floor(Math.random() * current.length);
    let right = Math.floor(Math.random() * current.length);
    if (left === right) {
      right = (right + 1) % current.length;
    }

    [current[left], current[right]] = [current[right], current[left]];
    const nextObjective = getGraphPairObjective(countGraphPairs(current, layout.edges), profile);
    const shouldKeep = nextObjective <= currentObjective || Math.random() < 0.025;

    if (shouldKeep) {
      currentObjective = nextObjective;
      if (nextObjective < bestObjective) {
        bestObjective = nextObjective;
        best = [...current];
        if (bestObjective <= 0.55) {
          break;
        }
      }
    } else {
      [current[left], current[right]] = [current[right], current[left]];
    }
  }

  return best;
}

function arrangeValuesForInitialDifficulty(values: number[], config: BoardConfig, stage: number): number[] {
  const profile = getGenerationProfile(config, stage);
  const layout = buildLayout(config);
  const assigned = Array<number | null>(layout.positions.length).fill(null);
  const counts = countMap(values);
  const preferredOpenCount = weightedChoice(profile.preferredOpenCounts);
  const openEdges = pickOpenEdges(layout, preferredOpenCount);
  const order = shuffle(layout.positions.map((_, index) => index)).sort((left, right) => {
    const degreeDelta = layout.adjacency[right].length - layout.adjacency[left].length;
    if (degreeDelta !== 0) {
      return degreeDelta;
    }
    return Math.random() > 0.5 ? 1 : -1;
  });

  for (const index of order) {
    const scoredOptions = Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .map(([value, count]) => ({
        value,
        remaining: count,
        score: scoreValuePlacement(value, index, assigned, layout.adjacency, openEdges, profile),
      }))
      .sort((left, right) => left.score - right.score || right.remaining - left.remaining);

    const bestScore = scoredOptions[0]?.score ?? 0;
    const candidatePool = scoredOptions.filter((candidate) => candidate.score <= bestScore + 6).slice(0, 4);
    const choice = candidatePool[Math.floor(Math.random() * candidatePool.length)] ?? scoredOptions[0];
    if (!choice) {
      assigned[index] = randomDigit();
      continue;
    }
    assigned[index] = choice.value;
    counts.set(choice.value, (counts.get(choice.value) ?? 1) - 1);
  }

  return optimizeValueArrangement(
    assigned.map((value) => value ?? randomDigit()),
    config,
    profile,
  );
}

function buildBoardFromValues(values: number[], config: BoardConfig, ids: IdCounters): Board {
  const rows: Board = [];
  let pointer = 0;
  const totalRows = getTotalRows(config);

  for (let rowIndex = 0; rowIndex < totalRows; rowIndex += 1) {
    const activeLength = getActiveLengthForRow(config, rowIndex);
    const row: GameRow = {
      rowId: nextRowId(ids),
      activeLength,
      cells: [],
    };

    for (let col = 0; col < GRID_COLS; col += 1) {
      if (col < activeLength && pointer < values.length) {
        row.cells.push(createCell(rowIndex, col, values[pointer], 'filled', 0, ids));
        pointer += 1;
      } else {
        row.cells.push(createCell(rowIndex, col, null, 'unused', 0, ids));
      }
    }

    rows.push(row);
  }

  return rows;
}

function removePairAndClearRows(board: Board, pair: ValidPair): { board: Board; clearedRows: GameRow[] } {
  const removed = removePair(board, pair.a, pair.b);
  return clearCompletedRows(removed);
}

function simulatePairRemoval(board: Board, pair: ValidPair): Board {
  return removePairAndClearRows(board, pair).board;
}

function serializeBoard(board: Board): string {
  return board
    .map((row) => {
      const state = row.cells
        .slice(0, row.activeLength)
        .map((cell) => {
          if (cell.state === 'filled') {
            return `${cell.value}`;
          }
          return cell.state === 'removed' ? 'x' : '.';
        })
        .join('');
      return `${row.activeLength}:${state}`;
    })
    .join('|');
}

function canLikelyClearWithoutAdd(board: Board, nodeBudget: number): boolean {
  let explored = 0;
  const memo = new Map<string, boolean>();

  const dfs = (current: Board): boolean => {
    if (isBoardCleared(current)) {
      return true;
    }
    if (explored >= nodeBudget) {
      return false;
    }

    const signature = serializeBoard(current);
    if (memo.has(signature)) {
      return memo.get(signature) as boolean;
    }

    explored += 1;
    const pairs = findAllValidPairs(current);
    if (pairs.length === 0) {
      memo.set(signature, false);
      return false;
    }

    const candidates = [...pairs]
      .sort((left, right) => right.distance - left.distance || right.gapCount - left.gapCount)
      .slice(0, 5);

    for (const pair of candidates) {
      if (dfs(simulatePairRemoval(current, pair))) {
        memo.set(signature, true);
        return true;
      }
    }

    memo.set(signature, false);
    return false;
  };

  return dfs(board);
}

function evaluateCandidateBoard(board: Board, config: BoardConfig, stage: number): CandidateEvaluation {
  const profile = getGenerationProfile(config, stage);
  const initialPairs = findAllValidPairs(board);
  const initialPairCount = initialPairs.length;

  if (initialPairCount === 0) {
    return {
      score: -400,
      initialPairCount,
      chainReadyMoves: 0,
      likelyClearWithoutAdd: false,
    };
  }

  let score = 0;
  score += 126 - Math.abs(initialPairCount - profile.desiredPairCenter) * 20;

  if (initialPairCount < profile.minInitialPairs) {
    score -= (profile.minInitialPairs - initialPairCount) * 52;
  } else if (initialPairCount > profile.maxInitialPairs) {
    score -= (initialPairCount - profile.maxInitialPairs) * profile.excessPairPenalty;
  }

  const sampledPairs = shuffle(initialPairs).slice(0, Math.min(initialPairs.length, 6));
  let chainReadyMoves = 0;
  let deadEnds = 0;
  let floodMoves = 0;
  let followUpTotal = 0;

  for (const pair of sampledPairs) {
    const nextBoard = simulatePairRemoval(board, pair);
    const followUpCount = findAllValidPairs(nextBoard).length;
    followUpTotal += followUpCount;

    if (followUpCount > 0) {
      chainReadyMoves += 1;
    }
    if (followUpCount === 0) {
      deadEnds += 1;
    }
    if (followUpCount > 4) {
      floodMoves += 1;
    }
  }

  if (sampledPairs.length > 0) {
    const averageFollowUp = followUpTotal / sampledPairs.length;
    score += 36 - Math.abs(averageFollowUp - profile.targetFollowUp) * 18;
    score += chainReadyMoves * 16;
    score -= deadEnds * 14;
    score -= floodMoves * 10;
  }

  if (chainReadyMoves < profile.minimumChainReadyMoves) {
    score -= (profile.minimumChainReadyMoves - chainReadyMoves + 1) * 55;
  }

  const shouldCheckClearPath =
    initialPairCount <= profile.maxInitialPairs + 1 &&
    chainReadyMoves > 0 &&
    score > 30;
  const likelyClearWithoutAdd = shouldCheckClearPath
    ? canLikelyClearWithoutAdd(board, stage >= 4 ? 170 : 130)
    : false;

  if (likelyClearWithoutAdd) {
    score += profile.likelyClearScoreDelta;
  }

  return {
    score,
    initialPairCount,
    chainReadyMoves,
    likelyClearWithoutAdd,
  };
}

function isCanonicalStage1Config(config: BoardConfig): boolean {
  return (
    config.difficulty === STAGE1_BOARD_CONFIG.difficulty &&
    config.fullRows === STAGE1_FULL_ROWS &&
    config.extraCells === STAGE1_TAIL_COUNT &&
    GRID_COLS === STAGE1_WIDTH &&
    config.fullRows * GRID_COLS + config.extraCells === STAGE1_TOTAL_CELLS
  );
}

function getLayoutIndex(layout: LayoutInfo, row: number, col: number): number {
  const index = layout.indexByPoint.get(`${row},${col}`);
  if (index === undefined) {
    throw new Error(`Missing layout index for ${row},${col}`);
  }
  return index;
}

function getStage1TailTemplates(layout: LayoutInfo): Array<{ initial: Array<[number, number]>; latent: [number, number] }> {
  const row = STAGE1_FULL_ROWS;
  return [
    {
      initial: [
        [getLayoutIndex(layout, row, 1), getLayoutIndex(layout, row, 2)],
        [getLayoutIndex(layout, row, 3), getLayoutIndex(layout, row, 4)],
      ],
      latent: [getLayoutIndex(layout, row, 0), getLayoutIndex(layout, row, 5)],
    },
    {
      initial: [
        [getLayoutIndex(layout, row, 0), getLayoutIndex(layout, row, 1)],
        [getLayoutIndex(layout, row, 3), getLayoutIndex(layout, row, 4)],
      ],
      latent: [getLayoutIndex(layout, row, 2), getLayoutIndex(layout, row, 5)],
    },
    {
      initial: [
        [getLayoutIndex(layout, row, 1), getLayoutIndex(layout, row, 2)],
        [getLayoutIndex(layout, row, 4), getLayoutIndex(layout, row, 5)],
      ],
      latent: [getLayoutIndex(layout, row, 0), getLayoutIndex(layout, row, 3)],
    },
  ];
}

function generateDigitPoolForStage1(): number[] {
  const counts = new Map<number, number>(DIGITS.map((digit) => [digit, 2]));
  let remaining = STAGE1_TOTAL_CELLS - DIGITS.length * 2;

  while (remaining > 0) {
    const options = DIGITS.filter((digit) => (counts.get(digit) ?? 0) < PREFERRED_MAX_DIGIT_FREQUENCY_MAX).map(
      (digit) => ({
        value: digit,
        weight:
          PREFERRED_MAX_DIGIT_FREQUENCY_MAX -
          Math.max(PREFERRED_MAX_DIGIT_FREQUENCY_MIN - 1, counts.get(digit) ?? 0) +
          Math.random(),
      }),
    );
    const digit = weightedChoice(options);
    counts.set(digit, (counts.get(digit) ?? 0) + 1);
    remaining -= 1;
  }

  return shuffle(
    Array.from(counts.entries()).flatMap(([digit, count]) =>
      Array.from({ length: count }, () => digit),
    ),
  );
}

function addReservedPair(blueprint: CandidateBlueprint, pair: ReservedPair): void {
  blueprint.reservedPairs.push(pair);
  blueprint.protectedIndices.add(pair.a);
  blueprint.protectedIndices.add(pair.b);
  if (pair.initial) {
    blueprint.targetPairKeys.add(edgeKey(pair.a, pair.b));
  }
}

function edgeSelectionWeight(layout: LayoutInfo, edge: LayoutEdge): number {
  const left = layout.positions[edge.a];
  const right = layout.positions[edge.b];
  const touchesTailRow = left.row === STAGE1_FULL_ROWS || right.row === STAGE1_FULL_ROWS;

  if (edge.direction === 'nextRow') {
    return touchesTailRow ? 5 : 2;
  }
  if (edge.direction === 'vertical') {
    return touchesTailRow ? 2.8 : 2.2;
  }
  if (edge.direction === 'diagonal') {
    return touchesTailRow ? 2.1 : 1.8;
  }
  return touchesTailRow ? 1.4 : 0.9;
}

function pickBlueprintEdge(
  layout: LayoutInfo,
  direction: ConnectionDirection,
  usedIndices: Set<number>,
  allowShared = false,
): LayoutEdge | null {
  const matches = layout.typedEdges.filter((edge) => {
    if (edge.direction !== direction) {
      return false;
    }
    if (allowShared) {
      return true;
    }
    return !usedIndices.has(edge.a) && !usedIndices.has(edge.b);
  });

  if (matches.length === 0) {
    return null;
  }

  return weightedChoice(matches.map((edge) => ({ value: edge, weight: edgeSelectionWeight(layout, edge) })));
}

function createStage1Blueprint(layout: LayoutInfo): CandidateBlueprint {
  const blueprint: CandidateBlueprint = {
    reservedPairs: [],
    protectedIndices: new Set<number>(),
    targetPairKeys: new Set<string>(),
  };
  const usedIndices = new Set<number>();
  const useTailTemplate = Math.random() < 0.58;
  const targetInitialPairs = weightedChoice(
    (useTailTemplate
      ? [
          { value: 4, weight: 44 },
          { value: 3, weight: 34 },
          { value: 2, weight: 12 },
          { value: 5, weight: 10 },
        ]
      : [
          { value: 3, weight: 48 },
          { value: 4, weight: 34 },
          { value: 2, weight: 12 },
          { value: 5, weight: 6 },
        ]),
  );

  if (useTailTemplate) {
    const template = shuffle(getStage1TailTemplates(layout))[0];
    for (const [left, right] of template.initial) {
      addReservedPair(blueprint, {
        a: left,
        b: right,
        preferSameNumber: Math.random() < 0.7,
        initial: true,
      });
      usedIndices.add(left);
      usedIndices.add(right);
    }
    addReservedPair(blueprint, {
      a: template.latent[0],
      b: template.latent[1],
      preferSameNumber: true,
      initial: false,
    });
    usedIndices.add(template.latent[0]);
    usedIndices.add(template.latent[1]);
  }

  const desiredNextRowPairs = Math.random() < 0.4 ? 1 : 0;
  let currentNextRowPairs = blueprint.reservedPairs.filter(
    (pair) => pair.initial && layout.edgeMap.get(edgeKey(pair.a, pair.b))?.direction === 'nextRow',
  ).length;

  while (blueprint.reservedPairs.filter((pair) => pair.initial).length < targetInitialPairs) {
    const horizontalPairs = blueprint.reservedPairs.filter(
      (pair) => pair.initial && layout.edgeMap.get(edgeKey(pair.a, pair.b))?.direction === 'horizontal',
    ).length;

    const direction = weightedChoice(
      [
        { value: 'vertical' as const, weight: 4 },
        { value: 'diagonal' as const, weight: 2.8 },
        { value: 'nextRow' as const, weight: currentNextRowPairs < desiredNextRowPairs ? 3.4 : 0.65 },
        { value: 'horizontal' as const, weight: horizontalPairs < TARGET_HORIZONTAL_VISIBLE_PAIRS_MAX ? 0.35 : 0.05 },
      ],
    );

    const edge =
      pickBlueprintEdge(layout, direction, usedIndices) ??
      pickBlueprintEdge(layout, direction, usedIndices, true) ??
      pickBlueprintEdge(layout, 'vertical', usedIndices, true) ??
      pickBlueprintEdge(layout, 'diagonal', usedIndices, true) ??
      pickBlueprintEdge(layout, 'nextRow', usedIndices, true);

    if (!edge) {
      break;
    }

    const key = edgeKey(edge.a, edge.b);
    if (blueprint.targetPairKeys.has(key)) {
      continue;
    }

    addReservedPair(blueprint, {
      a: edge.a,
      b: edge.b,
      preferSameNumber: Math.random() < 0.68,
      initial: true,
    });
    usedIndices.add(edge.a);
    usedIndices.add(edge.b);
    if (edge.direction === 'nextRow') {
      currentNextRowPairs += 1;
    }
  }

  return blueprint;
}

function decrementCount(counts: Map<number, number>, digit: number): void {
  counts.set(digit, Math.max(0, (counts.get(digit) ?? 0) - 1));
}

function pickSameDigit(counts: Map<number, number>, reservedUsage: Map<number, number>): number | null {
  const options = DIGITS.filter((digit) => (counts.get(digit) ?? 0) >= 2).map((digit) => ({
    value: digit,
    weight: (counts.get(digit) ?? 0) ** 2 / (1 + (reservedUsage.get(digit) ?? 0)),
  }));

  return options.length > 0 ? weightedChoice(options) : null;
}

function pickTenPair(
  counts: Map<number, number>,
  reservedUsage: Map<number, number>,
): [number, number] | null {
  const options = DISTINCT_TEN_PAIRS.filter(
    ([left, right]) => (counts.get(left) ?? 0) > 0 && (counts.get(right) ?? 0) > 0,
  ).map(([left, right]) => ({
    value: Math.random() < 0.5 ? ([left, right] as [number, number]) : ([right, left] as [number, number]),
    weight:
      ((counts.get(left) ?? 0) + (counts.get(right) ?? 0)) /
      (1 + (reservedUsage.get(left) ?? 0) + (reservedUsage.get(right) ?? 0)),
  }));

  return options.length > 0 ? weightedChoice(options) : null;
}

function reservePairValues(
  pair: ReservedPair,
  assignments: Array<number | null>,
  counts: Map<number, number>,
  reservedUsage: Map<number, number>,
): void {
  const sameDigit = pair.preferSameNumber ? pickSameDigit(counts, reservedUsage) : null;
  const useSameDigit = sameDigit !== null && (pair.preferSameNumber || Math.random() < 0.5);

  if (useSameDigit && sameDigit !== null) {
    assignments[pair.a] = sameDigit;
    assignments[pair.b] = sameDigit;
    decrementCount(counts, sameDigit);
    decrementCount(counts, sameDigit);
    reservedUsage.set(sameDigit, (reservedUsage.get(sameDigit) ?? 0) + 2);
    return;
  }

  const tenPair = pickTenPair(counts, reservedUsage);
  if (tenPair) {
    assignments[pair.a] = tenPair[0];
    assignments[pair.b] = tenPair[1];
    decrementCount(counts, tenPair[0]);
    decrementCount(counts, tenPair[1]);
    reservedUsage.set(tenPair[0], (reservedUsage.get(tenPair[0]) ?? 0) + 1);
    reservedUsage.set(tenPair[1], (reservedUsage.get(tenPair[1]) ?? 0) + 1);
    return;
  }

  const fallbackDigit = pickSameDigit(counts, reservedUsage) ?? randomDigit();
  assignments[pair.a] = fallbackDigit;
  assignments[pair.b] = fallbackDigit;
  decrementCount(counts, fallbackDigit);
  decrementCount(counts, fallbackDigit);
  reservedUsage.set(fallbackDigit, (reservedUsage.get(fallbackDigit) ?? 0) + 2);
}

function collectFastPairStats(values: number[], layout: LayoutInfo): FastPairStats {
  let horizontalVisiblePairs = 0;
  let verticalPairs = 0;
  let diagonalPairs = 0;
  let nextRowPairs = 0;
  let sameNumberPairs = 0;
  let tenPairs = 0;
  const pairCountByVertex = Array.from({ length: values.length }, () => 0);

  for (const edge of layout.typedEdges) {
    const left = values[edge.a];
    const right = values[edge.b];
    if (!canPair(left, right)) {
      continue;
    }

    pairCountByVertex[edge.a] += 1;
    pairCountByVertex[edge.b] += 1;

    switch (edge.direction) {
      case 'horizontal':
        horizontalVisiblePairs += 1;
        break;
      case 'vertical':
        verticalPairs += 1;
        break;
      case 'diagonal':
        diagonalPairs += 1;
        break;
      case 'nextRow':
        nextRowPairs += 1;
        break;
      default:
        break;
    }

    if (left === right) {
      sameNumberPairs += 1;
    } else {
      tenPairs += 1;
    }
  }

  const initialValidPairs =
    horizontalVisiblePairs + verticalPairs + diagonalPairs + nextRowPairs;

  return {
    initialValidPairs,
    horizontalVisiblePairs,
    verticalPairs,
    diagonalPairs,
    nextRowPairs,
    sameNumberPairs,
    tenPairs,
    sameNumberPairRatio: initialValidPairs > 0 ? sameNumberPairs / initialValidPairs : 0,
    pairCountByVertex,
  };
}

function fastPlacementScore(values: number[], layout: LayoutInfo, blueprint: CandidateBlueprint): number {
  const stats = collectFastPairStats(values, layout);
  let score = 0;

  if (stats.initialValidPairs === 0) {
    score -= 120;
  } else if (
    stats.initialValidPairs >= TARGET_INITIAL_PAIRS_MIN &&
    stats.initialValidPairs <= TARGET_INITIAL_PAIRS_MAX
  ) {
    score += 24;
  } else if (
    stats.initialValidPairs >= ACCEPTABLE_INITIAL_PAIRS_MIN &&
    stats.initialValidPairs <= ACCEPTABLE_INITIAL_PAIRS_MAX
  ) {
    score += 10;
  } else {
    score -= Math.abs(stats.initialValidPairs - 3.5) * 15;
  }

  if (stats.horizontalVisiblePairs <= TARGET_HORIZONTAL_VISIBLE_PAIRS_MAX) {
    score += 18;
  } else if (stats.horizontalVisiblePairs <= ACCEPTABLE_HORIZONTAL_VISIBLE_PAIRS_MAX) {
    score -= 4;
  } else {
    score -= 30 + (stats.horizontalVisiblePairs - ACCEPTABLE_HORIZONTAL_VISIBLE_PAIRS_MAX) * 12;
  }

  if (stats.verticalPairs <= TARGET_VERTICAL_PAIRS_MAX) {
    score += 5;
  } else {
    score -= (stats.verticalPairs - TARGET_VERTICAL_PAIRS_MAX) * 6;
  }

  if (stats.diagonalPairs <= TARGET_DIAGONAL_PAIRS_MAX) {
    score += 4;
  } else {
    score -= (stats.diagonalPairs - TARGET_DIAGONAL_PAIRS_MAX) * 5;
  }

  if (stats.nextRowPairs <= TARGET_NEXT_ROW_PAIRS_MAX) {
    score += stats.nextRowPairs === 1 ? 4 : 1;
  } else {
    score -= (stats.nextRowPairs - TARGET_NEXT_ROW_PAIRS_MAX) * 6;
  }

  if (
    stats.sameNumberPairRatio >= PREFERRED_SAME_NUMBER_PAIR_RATIO_MIN &&
    stats.sameNumberPairRatio <= PREFERRED_SAME_NUMBER_PAIR_RATIO_MAX
  ) {
    score += 8;
  } else if (stats.sameNumberPairRatio < 0.4) {
    score -= 12;
  } else if (stats.sameNumberPairRatio > 0.9) {
    score -= 4;
  }

  for (const pair of blueprint.reservedPairs) {
    const pairable = canPair(values[pair.a], values[pair.b]);
    if (pair.initial) {
      score += pairable ? 9 : -22;
      continue;
    }
    score += pairable ? 6 : -12;
  }

  const floodVertices = stats.pairCountByVertex.filter((count) => count > 1).length;
  score -= floodVertices * 2.5;

  for (const edge of layout.typedEdges) {
    if (!canPair(values[edge.a], values[edge.b]) || blueprint.targetPairKeys.has(edgeKey(edge.a, edge.b))) {
      continue;
    }

    switch (edge.direction) {
      case 'horizontal':
        score -= 9;
        break;
      case 'vertical':
        score -= 4;
        break;
      case 'diagonal':
        score -= 3;
        break;
      case 'nextRow':
        score -= 2;
        break;
      default:
        break;
    }
  }

  return score;
}

function scoreStage1ValuePlacement(
  value: number,
  index: number,
  assigned: Array<number | null>,
  counts: Map<number, number>,
  layout: LayoutInfo,
  blueprint: CandidateBlueprint,
): number {
  let score = Math.random();

  for (const neighbor of layout.adjacency[index]) {
    const neighborValue = assigned[neighbor];
    if (neighborValue === null) {
      continue;
    }

    const key = edgeKey(index, neighbor);
    const direction = layout.edgeMap.get(key)?.direction ?? 'horizontal';
    const isTargetPair = blueprint.targetPairKeys.has(key);
    const pairable = canPair(value, neighborValue);

    if (isTargetPair) {
      if (pairable) {
        switch (direction) {
          case 'horizontal':
            score -= 20;
            break;
          case 'vertical':
            score -= 18;
            break;
          case 'diagonal':
            score -= 17;
            break;
          case 'nextRow':
            score -= 19;
            break;
          default:
            break;
        }
      } else {
        score += 80;
      }
      continue;
    }

    if (!pairable) {
      continue;
    }

    switch (direction) {
      case 'horizontal':
        score += 42;
        break;
      case 'vertical':
        score += 18;
        break;
      case 'diagonal':
        score += 16;
        break;
      case 'nextRow':
        score += 12;
        break;
      default:
        break;
    }
  }

  score -= (counts.get(value) ?? 0) * 0.25;
  return score;
}

function optimizeStage1Arrangement(values: number[], layout: LayoutInfo, blueprint: CandidateBlueprint): number[] {
  const current = [...values];
  const swappableIndices = layout.positions
    .map((_, index) => index)
    .filter((index) => !blueprint.protectedIndices.has(index));

  if (swappableIndices.length < 2) {
    return current;
  }

  let currentScore = fastPlacementScore(current, layout, blueprint);
  let bestScore = currentScore;
  let best = [...current];
  const iterations = 150;

  for (let step = 0; step < iterations; step += 1) {
    const left = swappableIndices[Math.floor(Math.random() * swappableIndices.length)];
    let right = swappableIndices[Math.floor(Math.random() * swappableIndices.length)];
    if (left === right) {
      right = swappableIndices[(swappableIndices.indexOf(left) + 1) % swappableIndices.length];
    }

    [current[left], current[right]] = [current[right], current[left]];
    const nextScore = fastPlacementScore(current, layout, blueprint);
    const shouldKeep = nextScore >= currentScore || Math.random() < 0.035;

    if (shouldKeep) {
      currentScore = nextScore;
      if (nextScore > bestScore) {
        bestScore = nextScore;
        best = [...current];
      }
    } else {
      [current[left], current[right]] = [current[right], current[left]];
    }
  }

  return best;
}

function generateCandidateBoard(layout: LayoutInfo = buildLayout(STAGE1_BOARD_CONFIG)): number[] {
  const digitPool = generateDigitPoolForStage1();
  const counts = countMap(digitPool);
  const assignments = Array<number | null>(layout.positions.length).fill(null);
  const reservedUsage = new Map<number, number>();
  const blueprint = createStage1Blueprint(layout);

  for (const pair of blueprint.reservedPairs) {
    reservePairValues(pair, assignments, counts, reservedUsage);
  }

  const fillOrder = shuffle(layout.positions.map((_, index) => index).filter((index) => assignments[index] === null)).sort(
    (left, right) => layout.adjacency[right].length - layout.adjacency[left].length,
  );

  for (const index of fillOrder) {
    const options = Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .map(([value, remaining]) => ({
        value,
        remaining,
        score: scoreStage1ValuePlacement(value, index, assignments, counts, layout, blueprint),
      }))
      .sort((left, right) => left.score - right.score || right.remaining - left.remaining);

    const bestScore = options[0]?.score ?? 0;
    const choice =
      options.filter((option) => option.score <= bestScore + 5).slice(0, 4)[
        Math.floor(Math.random() * Math.max(1, Math.min(4, options.length)))
      ] ?? options[0];
    if (!choice) {
      assignments[index] = randomDigit();
      continue;
    }

    assignments[index] = choice.value;
    decrementCount(counts, choice.value);
  }

  return optimizeStage1Arrangement(
    assignments.map((value) => value ?? randomDigit()),
    layout,
    blueprint,
  );
}

function countFilledCells(board: Board): number {
  let total = 0;
  for (const row of board) {
    for (const cell of row.cells) {
      if (cell.state === 'filled' && cell.value !== null) {
        total += 1;
      }
    }
  }
  return total;
}

function countInitialPairsByType(board: Board): InitialPairBreakdown {
  const pairs = findAllValidPairs(board);
  let horizontalVisiblePairs = 0;
  let verticalPairs = 0;
  let diagonalPairs = 0;
  let nextRowPairs = 0;
  let sameNumberPairs = 0;
  let tenPairs = 0;

  for (const pair of pairs) {
    switch (pair.direction) {
      case 'horizontal':
        horizontalVisiblePairs += 1;
        break;
      case 'vertical':
        verticalPairs += 1;
        break;
      case 'diagonal':
        diagonalPairs += 1;
        break;
      case 'nextRow':
        nextRowPairs += 1;
        break;
      default:
        break;
    }

    if (pair.a.value === pair.b.value) {
      sameNumberPairs += 1;
    } else {
      tenPairs += 1;
    }
  }

  return {
    initialValidPairs: pairs.length,
    horizontalVisiblePairs,
    verticalPairs,
    diagonalPairs,
    nextRowPairs,
    sameNumberPairs,
    tenPairs,
    sameNumberPairRatio: pairs.length > 0 ? sameNumberPairs / pairs.length : 0,
  };
}

function canClearRowWithinMoves(board: Board, rowId: string, remainingMoves: number, memo: Map<string, boolean>): boolean {
  const currentRow = board.find((row) => row.rowId === rowId);
  if (!currentRow) {
    return true;
  }
  if (remainingMoves <= 0) {
    return false;
  }

  const signature = `${rowId}|${remainingMoves}|${serializeBoard(board)}`;
  if (memo.has(signature)) {
    return memo.get(signature) as boolean;
  }

  const targetIds = new Set(currentRow.cells.slice(0, currentRow.activeLength).map((cell) => cell.id));
  const relevantPairs = findAllValidPairs(board)
    .filter((pair) => targetIds.has(pair.a.id) || targetIds.has(pair.b.id))
    .sort((left, right) => {
      const leftTouches = Number(targetIds.has(left.a.id)) + Number(targetIds.has(left.b.id));
      const rightTouches = Number(targetIds.has(right.a.id)) + Number(targetIds.has(right.b.id));
      return rightTouches - leftTouches || left.distance - right.distance;
    })
    .slice(0, 8);

  for (const pair of relevantPairs) {
    const next = removePairAndClearRows(board, pair);
    if (next.clearedRows.some((row) => row.rowId === rowId)) {
      memo.set(signature, true);
      return true;
    }
    if (canClearRowWithinMoves(next.board, rowId, remainingMoves - 1, memo)) {
      memo.set(signature, true);
      return true;
    }
  }

  memo.set(signature, false);
  return false;
}

function estimateRowClearPotential(board: Board): number {
  const memo = new Map<string, boolean>();
  let potential = 0;

  for (const row of board) {
    if (row.activeLength === 0 || row.activeLength > 6) {
      continue;
    }

    if (canClearRowWithinMoves(board, row.rowId, 3, memo)) {
      potential += 1;
    }
  }

  return potential;
}

function estimateBranchingAfterFirstMove(board: Board): number {
  const initialPairs = findAllValidPairs(board);
  if (initialPairs.length === 0) {
    return 0;
  }

  const followUpTotal = initialPairs.reduce((sum, pair) => {
    const nextBoard = simulatePairRemoval(board, pair);
    return sum + findAllValidPairs(nextBoard).length;
  }, 0);

  return followUpTotal / initialPairs.length;
}

function choosePlayoutMove(
  board: Board,
  strategy: PlayoutStrategy,
): { pair: ValidPair; nextBoard: Board; followUpCount: number } | null {
  const pairs = findAllValidPairs(board);
  if (pairs.length === 0) {
    return null;
  }

  const filledBefore = countFilledCells(board);
  const evaluated = pairs.map((pair) => {
    const result = removePairAndClearRows(board, pair);
    const nextBoard = result.board;
    const followUpCount = findAllValidPairs(nextBoard).length;
    const progress = filledBefore - countFilledCells(nextBoard);
    const rowBonus = result.clearedRows.length * 3;

    let score = progress + rowBonus;
    switch (strategy) {
      case 'balanced':
        score += 8 - Math.abs(followUpCount - 2.2) * 4;
        break;
      case 'open':
        score += Math.min(followUpCount, 4) * 2 - Math.max(0, followUpCount - 4) * 4;
        break;
      case 'tight':
        score += followUpCount === 0 ? -8 : 6 - Math.abs(followUpCount - 1.1) * 4;
        break;
      case 'random':
        score += Math.random() * 8;
        break;
      default:
        break;
    }

    return {
      pair,
      nextBoard,
      followUpCount,
      score,
    };
  });

  if (strategy === 'random') {
    return evaluated[Math.floor(Math.random() * evaluated.length)] ?? null;
  }

  evaluated.sort((left, right) => right.score - left.score);
  return evaluated[0] ?? null;
}

function runZeroAddPlayout(
  board: Board,
  strategy: PlayoutStrategy,
  maxMoves = 10,
): { cleared: boolean; removedFraction: number } {
  const initialFilled = Math.max(1, countFilledCells(board));
  let current = cloneBoard(board);

  for (let move = 0; move < maxMoves; move += 1) {
    const selected = choosePlayoutMove(current, strategy);
    if (!selected) {
      break;
    }
    current = selected.nextBoard;
    if (isBoardCleared(current)) {
      return { cleared: true, removedFraction: 1 };
    }
  }

  return {
    cleared: false,
    removedFraction: 1 - countFilledCells(current) / initialFilled,
  };
}

function estimateZeroAddSolveDifficulty(board: Board): ZeroAddSolveDifficulty {
  const results = [
    runZeroAddPlayout(board, 'balanced'),
    runZeroAddPlayout(board, 'open'),
    runZeroAddPlayout(board, 'tight'),
    runZeroAddPlayout(board, 'random'),
    runZeroAddPlayout(board, 'random'),
  ];
  const bestRemovedFraction = Math.max(...results.map((result) => result.removedFraction));
  const averageRemovedFraction =
    results.reduce((sum, result) => sum + result.removedFraction, 0) / results.length;

  const looksEasy =
    results.some((result) => result.cleared) ||
    bestRemovedFraction >= 0.82 ||
    averageRemovedFraction >= 0.72;
  if (looksEasy && canLikelyClearWithoutAdd(board, 220)) {
    return 'easy';
  }
  if (bestRemovedFraction >= 0.55 || averageRemovedFraction >= 0.45) {
    return looksEasy ? 'easy' : 'medium';
  }
  if (bestRemovedFraction >= 0.3 || averageRemovedFraction >= 0.24) {
    return 'hard';
  }
  return 'brutal';
}

function analyzeBoardDifficulty(board: Board): BoardDifficultyAnalysis {
  const pairBreakdown = countInitialPairsByType(board);
  const digitCounts = countMap(getRemainingNumbers(board));
  const singletonDigitKinds = Array.from(digitCounts.values()).filter((count) => count === 1).length;
  const maxDigitFrequency = Math.max(0, ...digitCounts.values());

  return {
    ...pairBreakdown,
    singletonDigitKinds,
    maxDigitFrequency,
    rowClearPotential: estimateRowClearPotential(board),
    branchingAfterFirstMove: estimateBranchingAfterFirstMove(board),
    zeroAddSolveEstimate: estimateZeroAddSolveDifficulty(board),
  };
}

function scoreBoard(analysis: BoardDifficultyAnalysis): number {
  let score = 100;

  if (analysis.initialValidPairs === 0) {
    score -= 100;
  } else if (analysis.initialValidPairs === 1) {
    score -= 35;
  } else if (analysis.initialValidPairs === 2 || analysis.initialValidPairs === 5) {
    score -= 8;
  } else if (analysis.initialValidPairs === 6) {
    score -= 20;
  } else if (analysis.initialValidPairs >= 7) {
    score -= 35;
  }

  if (analysis.horizontalVisiblePairs === 2) {
    score -= 15;
  } else if (analysis.horizontalVisiblePairs === 3) {
    score -= 35;
  } else if (analysis.horizontalVisiblePairs >= 4) {
    score -= 60;
  }

  if (analysis.verticalPairs === 2) {
    score -= 3;
  } else if (analysis.verticalPairs >= 3) {
    score -= 10;
  }

  if (analysis.diagonalPairs >= 2) {
    score -= 8;
  }

  if (analysis.nextRowPairs === 1) {
    score += 3;
  } else if (analysis.nextRowPairs >= 2) {
    score -= 5;
  }

  if (analysis.singletonDigitKinds === 0) {
    score += 4;
  } else if (analysis.singletonDigitKinds === 1) {
    score += 2;
  } else if (analysis.singletonDigitKinds === 3) {
    score -= 8;
  } else if (analysis.singletonDigitKinds >= 4) {
    score -= 18;
  }

  if (analysis.maxDigitFrequency === 3) {
    score -= 3;
  } else if (analysis.maxDigitFrequency === 7) {
    score -= 8;
  } else if (analysis.maxDigitFrequency >= 8) {
    score -= 20;
  }

  if (
    analysis.sameNumberPairRatio >= PREFERRED_SAME_NUMBER_PAIR_RATIO_MIN &&
    analysis.sameNumberPairRatio <= PREFERRED_SAME_NUMBER_PAIR_RATIO_MAX
  ) {
    score += 5;
  } else if (analysis.sameNumberPairRatio > 0.8 && analysis.sameNumberPairRatio <= 0.9) {
    score -= 3;
  } else if (analysis.sameNumberPairRatio <= 0.39) {
    score -= 10;
  }

  if (analysis.rowClearPotential === 0) {
    score -= 10;
  } else if (analysis.rowClearPotential === 1) {
    score += 3;
  } else if (analysis.rowClearPotential === 2) {
    score += 5;
  }

  switch (analysis.zeroAddSolveEstimate) {
    case 'easy':
      score -= 25;
      break;
    case 'medium':
      break;
    case 'hard':
      score -= 4;
      break;
    case 'brutal':
      score -= 12;
      break;
    default:
      break;
  }

  if (analysis.branchingAfterFirstMove < 1.0) {
    score -= 18;
  } else if (analysis.branchingAfterFirstMove < 1.5) {
    score -= 8;
  } else if (analysis.branchingAfterFirstMove > 3.0 && analysis.branchingAfterFirstMove <= 4.0) {
    score -= 6;
  } else if (analysis.branchingAfterFirstMove > 4.0) {
    score -= 15;
  }

  if (
    analysis.initialValidPairs >= TARGET_INITIAL_PAIRS_MIN &&
    analysis.initialValidPairs <= TARGET_INITIAL_PAIRS_MAX &&
    analysis.horizontalVisiblePairs <= TARGET_HORIZONTAL_VISIBLE_PAIRS_MAX &&
    analysis.rowClearPotential >= MIN_ROW_CLEAR_POTENTIAL &&
    analysis.branchingAfterFirstMove >= 1.5 &&
    analysis.branchingAfterFirstMove <= 3.0
  ) {
    score += 4;
  }

  if (analysis.singletonDigitKinds > MAX_SINGLETON_DIGIT_KINDS) {
    score -= 4;
  }

  return Math.max(0, Math.min(100, score));
}

function selectBestBoard(candidates: Stage1Candidate[]): Stage1Candidate {
  const completeDigitCandidates = candidates.filter((candidate) => hasAllDigits(candidate.values));
  const scoredPool = completeDigitCandidates.length > 0 ? completeDigitCandidates : candidates;
  const accepted = scoredPool.filter((candidate) => candidate.score >= MIN_ACCEPTED_STAGE1_SCORE);
  const pool = accepted.length > 0 ? accepted : scoredPool;

  return [...pool].sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    if (left.analysis.horizontalVisiblePairs !== right.analysis.horizontalVisiblePairs) {
      return left.analysis.horizontalVisiblePairs - right.analysis.horizontalVisiblePairs;
    }
    const leftPairDistance = Math.abs(left.analysis.initialValidPairs - 3.5);
    const rightPairDistance = Math.abs(right.analysis.initialValidPairs - 3.5);
    if (leftPairDistance !== rightPairDistance) {
      return leftPairDistance - rightPairDistance;
    }
    const leftBranchDistance = Math.abs(left.analysis.branchingAfterFirstMove - 2.25);
    const rightBranchDistance = Math.abs(right.analysis.branchingAfterFirstMove - 2.25);
    if (leftBranchDistance !== rightBranchDistance) {
      return leftBranchDistance - rightBranchDistance;
    }
    return right.analysis.rowClearPotential - left.analysis.rowClearPotential;
  })[0];
}

function generateStage1BoardWithRetries(maxAttempts: number, ids?: IdCounters): GeneratedBoard {
  const layout = buildLayout(STAGE1_BOARD_CONFIG);
  const nextIds = cloneIds(ids);
  const candidates: Stage1Candidate[] = [];
  const batches = Math.max(1, maxAttempts);

  for (let batch = 0; batch < batches; batch += 1) {
    for (let index = 0; index < CANDIDATE_GENERATION_COUNT; index += 1) {
      const values = generateCandidateBoard(layout);
      const board = buildBoardFromValues(values, STAGE1_BOARD_CONFIG, cloneIds());
      const analysis = analyzeBoardDifficulty(board);
      const score = scoreBoard(analysis);
      candidates.push({
        values,
        analysis,
        score,
      });
    }

    const bestSoFar = selectBestBoard(candidates);
    const hasAcceptedBoard = candidates.some((candidate) => candidate.score >= MIN_ACCEPTED_STAGE1_SCORE);
    const needsAnotherBatch =
      batch < batches - 1 &&
      (!hasAcceptedBoard || bestSoFar.score < 60);

    if (!needsAnotherBatch) {
      break;
    }
  }

  const best = selectBestBoard(candidates);
  return {
    board: buildBoardFromValues(best.values, STAGE1_BOARD_CONFIG, nextIds),
    nextIds,
  };
}

export function generateInitialBoard(
  config: BoardConfig,
  stage = 1,
  ids?: IdCounters,
): GeneratedBoard {
  if (stage === 1 && isCanonicalStage1Config(config)) {
    return generateStage1BoardWithRetries(2, ids);
  }

  const nextIds = cloneIds(ids);
  const totalFilled = config.fullRows * GRID_COLS + config.extraCells;
  const profile = getGenerationProfile(config, stage);
  const attemptCount =
    config.difficulty === 'hard'
      ? totalFilled >= 45
        ? 240
        : 180
      : config.difficulty === 'easy'
        ? totalFilled >= 45
          ? 150
          : 120
        : totalFilled >= 45
          ? 170
          : 130;
  let bestValues: number[] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (let attempt = 0; attempt < attemptCount; attempt += 1) {
    const rawValues = buildInitialValues(totalFilled, stage + attempt, profile);
    if (!hasAllDigits(rawValues)) {
      continue;
    }
    const arrangedValues = arrangeValuesForInitialDifficulty(rawValues, config, stage);
    if (!hasAllDigits(arrangedValues)) {
      continue;
    }
    const tempBoard = buildBoardFromValues(arrangedValues, config, cloneIds());
    const evaluation = evaluateCandidateBoard(tempBoard, config, stage);

    if (evaluation.score > bestScore) {
      bestScore = evaluation.score;
      bestValues = arrangedValues;
    }

    if (
      evaluation.initialPairCount >= profile.minInitialPairs &&
      evaluation.initialPairCount <= profile.maxInitialPairs &&
      evaluation.chainReadyMoves >= profile.minimumChainReadyMoves &&
      (profile.acceptsLikelyClear || !evaluation.likelyClearWithoutAdd)
    ) {
      return {
        board: buildBoardFromValues(arrangedValues, config, nextIds),
        nextIds,
      };
    }
  }

  const fallbackValues =
    bestValues ?? arrangeValuesForInitialDifficulty(buildInitialValues(totalFilled, stage, profile), config, stage);
  return {
    board: buildBoardFromValues(fallbackValues, config, nextIds),
    nextIds,
  };
}

export function createGameState(
  config: BoardConfig,
  stage = 1,
  score = 0,
  stageStartScore = score,
): GameState {
  const generated = generateInitialBoard(config, stage);
  return {
    board: generated.board,
    score,
    stageStartScore,
    stage,
    addsRemaining: MAX_ADDS,
    hintsRemaining: MAX_HINTS,
    generation: 0,
    config,
    nextCellId: generated.nextIds.nextCellId,
    nextRowId: generated.nextIds.nextRowId,
    lastPairAt: null,
    combo: 0,
    status: 'playing',
  };
}

export function findCellById(board: Board, cellId: string): Cell | null {
  for (const row of board) {
    for (const cell of row.cells) {
      if (cell.id === cellId) {
        return cell;
      }
    }
  }
  return null;
}

export function getAllFilledCells(board: Board): Cell[] {
  const cells: Cell[] = [];
  for (const row of board) {
    for (const cell of row.cells) {
      if (cell.state === 'filled' && cell.value !== null) {
        cells.push(cell);
      }
    }
  }
  return cells;
}

export function getFilledInReadingOrder(board: Board): Cell[] {
  return getAllFilledCells(board);
}

export function getRemainingNumbers(board: Board): number[] {
  return getFilledInReadingOrder(board).map((cell) => cell.value as number);
}

export function getFirstUnusedCell(board: Board): Cell | null {
  for (const row of board) {
    for (const cell of row.cells) {
      if (cell.state === 'unused') {
        return cell;
      }
    }
  }
  return null;
}

export function appendRemainingNumbers(
  board: Board,
  generation: number,
  ids: IdCounters,
): { board: Board; nextIds: IdCounters; appendedCount: number; addedCellIds: string[] } {
  const nextBoard = cloneBoard(board);
  const nextIds = cloneIds(ids);
  const numbers = getRemainingNumbers(nextBoard);
  const addedCellIds: string[] = [];

  for (const value of numbers) {
    let target = getFirstUnusedCell(nextBoard);
    if (!target) {
      nextBoard.push(createEmptyRow(nextBoard.length, nextIds));
      target = getFirstUnusedCell(nextBoard);
    }

    if (!target) {
      break;
    }

    const row = nextBoard[target.row];
    const cell = row.cells[target.col];
    cell.state = 'filled';
    cell.value = value;
    cell.generation = generation;
    row.activeLength = Math.max(row.activeLength, target.col + 1);
    addedCellIds.push(cell.id);
  }

  return {
    board: rebuildIndices(nextBoard),
    nextIds,
    appendedCount: addedCellIds.length,
    addedCellIds,
  };
}

export function removePair(board: Board, a: Cell, b: Cell): Board {
  const targetIds = new Set([a.id, b.id]);
  return board.map((row) => ({
    ...row,
    cells: row.cells.map((cell) =>
      targetIds.has(cell.id)
        ? {
            ...cell,
            state: 'removed',
          }
        : { ...cell },
    ),
  }));
}

function isCompletedRow(row: GameRow): boolean {
  if (row.activeLength === 0) {
    return false;
  }
  return row.cells.slice(0, row.activeLength).every((cell) => cell.state === 'removed');
}

export function getCompletedRows(board: Board): GameRow[] {
  return board.filter(isCompletedRow);
}

export function clearCompletedRows(board: Board): { board: Board; clearedRows: GameRow[] } {
  const clearedRows = getCompletedRows(board);
  if (clearedRows.length === 0) {
    return {
      board: cloneBoard(board),
      clearedRows: [],
    };
  }

  const clearedIds = new Set(clearedRows.map((row) => row.rowId));
  const nextBoard = rebuildIndices(
    board
      .filter((row) => !clearedIds.has(row.rowId))
      .map((row) => ({
        ...row,
        cells: row.cells.map((cell) => ({ ...cell })),
      })),
  );

  return {
    board: nextBoard,
    clearedRows,
  };
}

export function getClearedDigits(board: Board): Set<number> {
  const remaining = new Set(getRemainingNumbers(board));
  return new Set(DIGITS.filter((digit) => !remaining.has(digit)));
}

export function isBoardCleared(board: Board): boolean {
  return getAllFilledCells(board).length === 0;
}
