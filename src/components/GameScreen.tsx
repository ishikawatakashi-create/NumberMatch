import type { AppendDrop, Board, BoardCelebration, PairRemovalEffect } from '../types';
import { Board as BoardComponent } from './Board';
import { BottomActions } from './BottomActions';
import { ClearedDigitsBar } from './ClearedDigitsBar';
import { HeaderBar } from './HeaderBar';
import { ScoreDisplay } from './ScoreDisplay';

type GameScreenProps = {
  board: Board;
  score: number;
  stage: number;
  addsRemaining: number;
  hintsRemaining: number;
  bestScore: number;
  validPairCount: number;
  clearedDigits: Set<number>;
  selectedCellId: string | null;
  hintCellIds: string[];
  shakingCellIds: string[];
  removingCellIds: string[];
  pairRemovalEffect: PairRemovalEffect | null;
  boardCelebration: BoardCelebration | null;
  floatingScores: Array<{ id: string; label: string; x: number; y: number }>;
  appendDrops: AppendDrop[];
  toast: { id: string; text: string; tone: 'info' | 'success' | 'warning' } | null;
  disabled: boolean;
  canAdd: boolean;
  canHint: boolean;
  onCellClick: (cellId: string) => void;
  onAdd: () => void;
  onHint: () => void;
  onOpenMenu: () => void;
  onRestart: () => void;
  onQuit: () => void;
};

export function GameScreen({
  board,
  score,
  stage,
  addsRemaining,
  hintsRemaining,
  bestScore,
  validPairCount,
  clearedDigits,
  selectedCellId,
  hintCellIds,
  shakingCellIds,
  removingCellIds,
  pairRemovalEffect,
  boardCelebration,
  floatingScores,
  appendDrops,
  toast,
  disabled,
  canAdd,
  canHint,
  onCellClick,
  onAdd,
  onHint,
  onOpenMenu,
  onRestart,
  onQuit,
}: GameScreenProps) {
  return (
    <main className="phoneLayout">
      <HeaderBar bestScore={bestScore} onOpenMenu={onOpenMenu} onRestart={onRestart} onQuit={onQuit} />
      <ScoreDisplay score={score} />
      <ClearedDigitsBar clearedDigits={clearedDigits} stage={stage} validPairCount={validPairCount} />
      <BoardComponent
        board={board}
        selectedCellId={selectedCellId}
        hintCellIds={hintCellIds}
        shakingCellIds={shakingCellIds}
        removingCellIds={removingCellIds}
        pairRemovalEffect={pairRemovalEffect}
        boardCelebration={boardCelebration}
        floatingScores={floatingScores}
        appendDrops={appendDrops}
        disabled={disabled}
        onCellClick={onCellClick}
      />
      <BottomActions
        addsRemaining={addsRemaining}
        hintsRemaining={hintsRemaining}
        canAdd={canAdd}
        canHint={canHint}
        disabled={disabled}
        onAdd={onAdd}
        onHint={onHint}
      />
      {toast ? <div className={`toast toast-${toast.tone}`}>{toast.text}</div> : null}
    </main>
  );
}
