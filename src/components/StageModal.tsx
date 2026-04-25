type StageModalProps = {
  open: boolean;
  stage: number;
  score: number;
  onContinue: () => void;
};

export function StageModal({ open, stage, score, onContinue }: StageModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="modalOverlay">
      <div className="modalCard">
        <p className="modalEyebrow">STAGE CLEAR</p>
        <h2>ステージ {stage} クリア</h2>
        <p className="modalCopy">盤面をすべて消しました。次のステージに進みます。</p>
        <div className="modalHighlight">{score.toLocaleString()} pts</div>
        <button type="button" className="primaryButton" onClick={onContinue}>
          次へ
        </button>
      </div>
    </div>
  );
}
