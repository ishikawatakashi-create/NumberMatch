import type { MouseEvent } from 'react';
import { GRID_COLS, getGenerationTone } from '../constants';
import type { AppendDrop, BoardCelebration, FloatingScore, GameRow, PairRemovalEffect } from '../types';
import { Cell } from './Cell';

type BoardProps = {
  board: GameRow[];
  selectedCellId: string | null;
  hintCellIds: string[];
  shakingCellIds: string[];
  removingCellIds: string[];
  pairRemovalEffect: PairRemovalEffect | null;
  boardCelebration: BoardCelebration | null;
  floatingScores: FloatingScore[];
  appendDrops: AppendDrop[];
  disabled: boolean;
  onCellClick: (cellId: string) => void;
};

function toBoardPoint(row: number, col: number) {
  return {
    x: col + 0.5,
    y: row + 0.5,
  };
}

export function Board({
  board,
  selectedCellId,
  hintCellIds,
  shakingCellIds,
  removingCellIds,
  pairRemovalEffect,
  boardCelebration,
  floatingScores,
  appendDrops,
  disabled,
  onCellClick,
}: BoardProps) {
  const hinted = new Set(hintCellIds);
  const shaking = new Set(shakingCellIds);
  const removing = new Set(removingCellIds);
  const dropping = new Set(appendDrops.map((item) => item.id));
  const displayRowCount = Math.max(11, board.length || 0);
  const fillerRowCount = Math.max(0, displayRowCount - board.length);
  const floatingScale = board.length > 0 ? board.length / displayRowCount : 1;
  const effectStart = pairRemovalEffect ? toBoardPoint(pairRemovalEffect.a.row, pairRemovalEffect.a.col) : null;
  const effectEnd = pairRemovalEffect ? toBoardPoint(pairRemovalEffect.b.row, pairRemovalEffect.b.col) : null;
  const effectMidpoint =
    effectStart && effectEnd
      ? {
          x: (effectStart.x + effectEnd.x) / 2,
          y: (effectStart.y + effectEnd.y) / 2,
        }
      : null;
  const sparkPoints =
    effectStart && effectEnd && effectMidpoint
      ? [
          { id: 'start', point: effectStart, center: false },
          { id: 'center', point: effectMidpoint, center: true },
          { id: 'end', point: effectEnd, center: false },
        ]
      : [];
  const handleBoardClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>('.boardCell[data-cell-id]');
    const cellId = button?.dataset.cellId;

    if (!button || !cellId || button.disabled) {
      return;
    }

    onCellClick(cellId);
  };

  return (
    <section className="boardCard">
      <div className="boardSurface" onClick={handleBoardClick}>
        {board.map((row) => (
          <div key={row.rowId} className="boardRow">
            {row.cells.map((cell) => (
              <Cell
                key={cell.id}
                cell={cell}
                disabled={disabled}
                selected={selectedCellId === cell.id}
                hinted={hinted.has(cell.id)}
                shaking={shaking.has(cell.id)}
                removing={removing.has(cell.id)}
                dropping={dropping.has(cell.id)}
              />
            ))}
          </div>
        ))}
        {Array.from({ length: fillerRowCount }, (_, rowIndex) => (
          <div key={`filler-${rowIndex}`} className="boardRow boardRowGhost" aria-hidden="true">
            {Array.from({ length: GRID_COLS }, (_, colIndex) => (
              <div key={colIndex} className="boardGhostCell" />
            ))}
          </div>
        ))}
        {pairRemovalEffect && effectStart && effectEnd ? (
          <div className="pairBurstOverlay" aria-hidden="true">
            <svg
              className="pairBurstLineLayer"
              viewBox={`0 0 ${GRID_COLS} ${displayRowCount}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient
                  id={`pair-burst-gradient-${pairRemovalEffect.id}`}
                  gradientUnits="userSpaceOnUse"
                  x1={effectStart.x}
                  y1={effectStart.y}
                  x2={effectEnd.x}
                  y2={effectEnd.y}
                >
                  <stop offset="0%" stopColor="var(--pair-burst-line-start)" />
                  <stop offset="50%" stopColor="var(--pair-burst-line-core)" />
                  <stop offset="100%" stopColor="var(--pair-burst-line-end)" />
                </linearGradient>
              </defs>
              <line
                className="pairBurstLineGlow"
                x1={effectStart.x}
                y1={effectStart.y}
                x2={effectEnd.x}
                y2={effectEnd.y}
                pathLength={1}
                stroke={`url(#pair-burst-gradient-${pairRemovalEffect.id})`}
              />
              <line
                className="pairBurstLine"
                x1={effectStart.x}
                y1={effectStart.y}
                x2={effectEnd.x}
                y2={effectEnd.y}
                pathLength={1}
                stroke={`url(#pair-burst-gradient-${pairRemovalEffect.id})`}
              />
            </svg>
            {sparkPoints.map(({ id, point, center }) => (
              <div
                key={`${pairRemovalEffect.id}-${id}`}
                className={`pairBurstSpark ${center ? 'isCenter' : ''}`}
                style={{
                  left: `${(point.x / GRID_COLS) * 100}%`,
                  top: `${(point.y / displayRowCount) * 100}%`,
                }}
              />
            ))}
          </div>
        ) : null}
        {boardCelebration ? (
          <div className={`boardCelebration boardCelebration-${boardCelebration.kind}`} aria-hidden="true">
            <div className="boardCelebrationBadge">{boardCelebration.badge}</div>
            <div className="boardCelebrationCard">{boardCelebration.label}</div>
          </div>
        ) : null}
        {floatingScores.map((score) => (
          <div
            key={score.id}
            className="floatingScore"
            style={{
              left: `${score.x * 100}%`,
              top: `${score.y * floatingScale * 100}%`,
            }}
          >
            {score.label}
          </div>
        ))}
        {appendDrops.map((drop) => (
          <div
            key={drop.id}
            className={`appendDrop ${getGenerationTone(drop.generation) === 'indigo' ? 'isIndigo' : 'isInk'}`}
            style={{
              left: `${((drop.col + 0.5) / 9) * 100}%`,
              top: `${((drop.row + 0.5) / displayRowCount) * 100}%`,
              animationDelay: `${drop.delayMs}ms`,
            }}
            aria-hidden="true"
          >
            {drop.value}
          </div>
        ))}
      </div>
    </section>
  );
}
