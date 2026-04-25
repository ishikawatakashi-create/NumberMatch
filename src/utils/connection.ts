import type { Board, Cell, ConnectionDirection, ConnectionMeta, ValidPair } from '../types';

function getFilledInReadingOrder(board: Board): Cell[] {
  const filled: Cell[] = [];
  for (const row of board) {
    for (const cell of row.cells) {
      if (cell.state === 'filled' && cell.value !== null) {
        filled.push(cell);
      }
    }
  }
  return filled;
}

export function canPair(a: Cell | number | null, b: Cell | number | null): boolean {
  const valueA = typeof a === 'object' && a !== null ? a.value : a;
  const valueB = typeof b === 'object' && b !== null ? b.value : b;
  if (valueA === null || valueB === null) {
    return false;
  }
  return valueA === valueB || valueA + valueB === 10;
}

export function isHorizontalConnected(board: Board, a: Cell, b: Cell): boolean {
  if (a.row !== b.row) {
    return false;
  }

  const min = Math.min(a.col, b.col);
  const max = Math.max(a.col, b.col);
  for (let col = min + 1; col < max; col += 1) {
    if (board[a.row].cells[col].state === 'filled') {
      return false;
    }
  }
  return true;
}

export function isVerticalConnected(board: Board, a: Cell, b: Cell): boolean {
  if (a.col !== b.col) {
    return false;
  }

  const min = Math.min(a.row, b.row);
  const max = Math.max(a.row, b.row);
  for (let row = min + 1; row < max; row += 1) {
    if (board[row].cells[a.col].state === 'filled') {
      return false;
    }
  }
  return true;
}

export function isDiagonalConnected(board: Board, a: Cell, b: Cell): boolean {
  const rowDelta = b.row - a.row;
  const colDelta = b.col - a.col;
  if (rowDelta === 0 || Math.abs(rowDelta) !== Math.abs(colDelta)) {
    return false;
  }

  const rowStep = rowDelta > 0 ? 1 : -1;
  const colStep = colDelta > 0 ? 1 : -1;
  let row = a.row + rowStep;
  let col = a.col + colStep;

  while (row !== b.row || col !== b.col) {
    if (board[row].cells[col].state === 'filled') {
      return false;
    }
    row += rowStep;
    col += colStep;
  }

  return true;
}

function isRowTail(board: Board, cell: Cell): boolean {
  for (let col = cell.col + 1; col < board[cell.row].cells.length; col += 1) {
    if (board[cell.row].cells[col].state === 'filled') {
      return false;
    }
  }
  return true;
}

function isRowHead(board: Board, cell: Cell): boolean {
  for (let col = 0; col < cell.col; col += 1) {
    if (board[cell.row].cells[col].state === 'filled') {
      return false;
    }
  }
  return true;
}

export function isNextRowConnected(board: Board, a: Cell, b: Cell): boolean {
  if (a.row === b.row) {
    return false;
  }

  const filled = getFilledInReadingOrder(board);
  const indexA = filled.findIndex((cell) => cell.id === a.id);
  const indexB = filled.findIndex((cell) => cell.id === b.id);

  if (indexA === -1 || indexB === -1 || Math.abs(indexA - indexB) !== 1) {
    return false;
  }

  const first = indexA < indexB ? a : b;
  const second = indexA < indexB ? b : a;
  return isRowTail(board, first) && isRowHead(board, second);
}

function buildMeta(
  direction: ConnectionDirection,
  distance: number,
  gapCount: number,
  blockerIds: string[] = [],
): ConnectionMeta {
  return {
    direction,
    distance,
    gapCount,
    blockerIds,
  };
}

function getHorizontalMeta(board: Board, a: Cell, b: Cell): ConnectionMeta | null {
  if (!isHorizontalConnected(board, a, b)) {
    return null;
  }
  const distance = Math.abs(a.col - b.col);
  return buildMeta('horizontal', distance, Math.max(0, distance - 1));
}

function getVerticalMeta(board: Board, a: Cell, b: Cell): ConnectionMeta | null {
  if (!isVerticalConnected(board, a, b)) {
    return null;
  }
  const distance = Math.abs(a.row - b.row);
  return buildMeta('vertical', distance, Math.max(0, distance - 1));
}

function getDiagonalMeta(board: Board, a: Cell, b: Cell): ConnectionMeta | null {
  if (!isDiagonalConnected(board, a, b)) {
    return null;
  }
  const distance = Math.abs(a.row - b.row);
  return buildMeta('diagonal', distance, Math.max(0, distance - 1));
}

function getNextRowMeta(board: Board, a: Cell, b: Cell): ConnectionMeta | null {
  if (!isNextRowConnected(board, a, b)) {
    return null;
  }
  const first = a.row < b.row || (a.row === b.row && a.col < b.col) ? a : b;
  const second = first.id === a.id ? b : a;
  const tailGap = board[first.row].cells.length - first.col - 1;
  const headGap = second.col;
  const rowGap = Math.max(0, second.row - first.row - 1) * board[first.row].cells.length;
  const distance = tailGap + headGap + rowGap + 1;
  const gapCount = Math.max(0, distance - 1);
  return buildMeta('nextRow', distance, gapCount);
}

export function getConnectionMeta(board: Board, a: Cell, b: Cell): ConnectionMeta | null {
  if (a.id === b.id || a.state !== 'filled' || b.state !== 'filled') {
    return null;
  }

  return (
    getHorizontalMeta(board, a, b) ??
    getVerticalMeta(board, a, b) ??
    getDiagonalMeta(board, a, b) ??
    getNextRowMeta(board, a, b)
  );
}

export function isConnected(board: Board, a: Cell, b: Cell): boolean {
  return getConnectionMeta(board, a, b) !== null;
}

function getHorizontalBlockers(board: Board, a: Cell, b: Cell): Cell[] {
  if (a.row !== b.row) {
    return [];
  }
  const blockers: Cell[] = [];
  const min = Math.min(a.col, b.col);
  const max = Math.max(a.col, b.col);
  for (let col = min + 1; col < max; col += 1) {
    if (board[a.row].cells[col].state === 'filled') {
      blockers.push(board[a.row].cells[col]);
    }
  }
  return blockers;
}

function getVerticalBlockers(board: Board, a: Cell, b: Cell): Cell[] {
  if (a.col !== b.col) {
    return [];
  }
  const blockers: Cell[] = [];
  const min = Math.min(a.row, b.row);
  const max = Math.max(a.row, b.row);
  for (let row = min + 1; row < max; row += 1) {
    if (board[row].cells[a.col].state === 'filled') {
      blockers.push(board[row].cells[a.col]);
    }
  }
  return blockers;
}

function getDiagonalBlockers(board: Board, a: Cell, b: Cell): Cell[] {
  const rowDelta = b.row - a.row;
  const colDelta = b.col - a.col;
  if (rowDelta === 0 || Math.abs(rowDelta) !== Math.abs(colDelta)) {
    return [];
  }

  const blockers: Cell[] = [];
  const rowStep = rowDelta > 0 ? 1 : -1;
  const colStep = colDelta > 0 ? 1 : -1;
  let row = a.row + rowStep;
  let col = a.col + colStep;

  while (row !== b.row || col !== b.col) {
    if (board[row].cells[col].state === 'filled') {
      blockers.push(board[row].cells[col]);
    }
    row += rowStep;
    col += colStep;
  }

  return blockers;
}

function getNextRowBlockers(board: Board, a: Cell, b: Cell): Cell[] {
  if (a.row === b.row) {
    return [];
  }
  const filled = getFilledInReadingOrder(board);
  const indexA = filled.findIndex((cell) => cell.id === a.id);
  const indexB = filled.findIndex((cell) => cell.id === b.id);
  if (indexA === -1 || indexB === -1) {
    return [];
  }

  const blockers: Cell[] = [];
  const min = Math.min(indexA, indexB);
  const max = Math.max(indexA, indexB);
  for (let index = min + 1; index < max; index += 1) {
    blockers.push(filled[index]);
  }
  return blockers;
}

export function findBlockingCells(board: Board, a: Cell, b: Cell): Cell[] {
  const candidates = [
    getHorizontalBlockers(board, a, b),
    getVerticalBlockers(board, a, b),
    getDiagonalBlockers(board, a, b),
    getNextRowBlockers(board, a, b),
  ].filter((items) => items.length > 0);

  if (candidates.length === 0) {
    return [];
  }

  return candidates.reduce((best, current) => (current.length < best.length ? current : best));
}

export function findAllValidPairs(board: Board): ValidPair[] {
  const filled = getFilledInReadingOrder(board);
  const pairs: ValidPair[] = [];

  for (let outer = 0; outer < filled.length; outer += 1) {
    for (let inner = outer + 1; inner < filled.length; inner += 1) {
      const a = filled[outer];
      const b = filled[inner];
      if (!canPair(a, b)) {
        continue;
      }

      const meta = getConnectionMeta(board, a, b);
      if (!meta) {
        continue;
      }

      pairs.push({
        a,
        b,
        ...meta,
      });
    }
  }

  return pairs;
}

export function isStuck(board: Board, addRemaining: number): boolean {
  if (addRemaining > 0) {
    return false;
  }
  return findAllValidPairs(board).length === 0;
}
