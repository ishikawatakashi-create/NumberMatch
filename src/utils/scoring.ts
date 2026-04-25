import type { ConnectionDirection, GameRow, ScoringContext, ValidPair } from '../types';

const DIRECTION_BONUS: Record<ConnectionDirection, number> = {
  horizontal: 0,
  vertical: 1,
  diagonal: 1,
  nextRow: 2,
};

export function scorePair(pair: ValidPair, context: ScoringContext): number {
  const base = 1;
  const stageBonus = Math.max(0, context.stage - 1);
  const directionBonus = DIRECTION_BONUS[pair.direction];
  const distanceBonus = Math.min(2, Math.floor(Math.max(0, pair.distance - 1) / 2));
  const gapBonus = Math.min(2, Math.floor(pair.gapCount / 2));
  const comboBonus = Math.min(2, Math.floor(Math.max(0, context.combo - 1) / 4));
  const speedBonus = 0;
  return base + stageBonus + directionBonus + distanceBonus + gapBonus + comboBonus + speedBonus;
}

export function scoreRowClear(rowsCleared: GameRow[], context: Pick<ScoringContext, 'stage' | 'combo'>): number {
  const count = rowsCleared.length;
  const perRow = 8 + context.stage * 3 + context.stage * context.stage * 2;
  const comboBonus = Math.min(4, Math.floor(Math.max(0, context.combo - 1) / 2));
  const base = perRow * count;
  return base + comboBonus;
}

export function scoreStageClear(stage: number): number {
  return 20 + stage * 30;
}
