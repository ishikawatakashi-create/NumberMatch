type GameOverModalProps = {
  open: boolean;
  score: number;
  onRetry: () => void;
  onNewGame: () => void;
};

export function GameOverModal({ open, score, onRetry, onNewGame }: GameOverModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="modalOverlay">
      <div className="modalCard">
        <p className="modalEyebrow">NO MOVES</p>
        <h2>詰みです</h2>
        <p className="modalCopy">消せるペアがなく、追加回数も残っていません。</p>
        <div className="modalHighlight">{score.toLocaleString()} pts</div>
        <div className="modalFooter">
          <button type="button" className="secondaryButton" onClick={onRetry}>
            もう一度
          </button>
          <button type="button" className="primaryButton" onClick={onNewGame}>
            新しいゲーム
          </button>
        </div>
      </div>
    </div>
  );
}
