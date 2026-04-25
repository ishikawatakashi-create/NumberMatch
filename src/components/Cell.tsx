import { memo } from 'react';
import { getGenerationTone } from '../constants';
import type { Cell as CellType } from '../types';

type CellProps = {
  cell: CellType;
  selected: boolean;
  hinted: boolean;
  shaking: boolean;
  removing: boolean;
  dropping: boolean;
  disabled: boolean;
};

export const Cell = memo(function Cell({ cell, selected, hinted, shaking, removing, dropping, disabled }: CellProps) {
  const tone = getGenerationTone(cell.generation);
  const isFilled = cell.state === 'filled' && cell.value !== null;
  const isRemoved = cell.state === 'removed' && cell.value !== null;
  const displayValue = isFilled || isRemoved ? cell.value : '';
  const className = [
    'boardCell',
    isFilled ? 'isFilled' : '',
    isRemoved ? 'isRemoved' : '',
    cell.state === 'unused' ? 'isUnused' : '',
    selected ? 'isSelected' : '',
    hinted ? 'isHinted' : '',
    shaking ? 'isShaking' : '',
    removing ? 'isRemoving' : '',
    dropping ? 'isDropping' : '',
    tone === 'indigo' ? 'isIndigo' : 'isInk',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      data-cell-id={cell.id}
      disabled={disabled || !isFilled}
      aria-label={isFilled ? `数字 ${cell.value}` : isRemoved ? `消去済み 数字 ${cell.value}` : '空白'}
    >
      <span className="boardCellInner">{displayValue}</span>
    </button>
  );
});
