type BottomActionsProps = {
  addsRemaining: number;
  hintsRemaining: number;
  canAdd: boolean;
  canHint: boolean;
  disabled: boolean;
  onAdd: () => void;
  onHint: () => void;
};

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4.5v15M4.5 12h15" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.9" />
    </svg>
  );
}

function BulbIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4a6 6 0 0 1 3.8 10.7c-.9.7-1.3 1.5-1.5 2.3h-4.6c-.2-.8-.6-1.6-1.5-2.3A6 6 0 0 1 12 4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M9.5 19h5M10.5 21h3" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function CoinIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.3" fill="#ffd55b" stroke="#f0b638" strokeWidth="1" />
      <path d="m8 4.4 1.1 2.2 2.4.4-1.8 1.7.5 2.4L8 9.9 5.8 11l.5-2.4L4.5 7l2.4-.4Z" fill="#f7b732" />
    </svg>
  );
}

export function BottomActions({
  addsRemaining,
  hintsRemaining,
  canAdd,
  canHint,
  disabled,
  onAdd,
  onHint,
}: BottomActionsProps) {
  return (
    <section className="bottomActions">
      <button
        type="button"
        className="floatingActionButton floatingActionButtonAdd"
        onClick={onAdd}
        disabled={!canAdd || disabled}
        aria-label={`数字を追加 残り ${addsRemaining}`}
      >
        <span className="floatingActionIcon">
          <PlusIcon />
        </span>
        <span className="floatingActionBody">
          <strong className="floatingActionTitle">数字追加</strong>
          <small className="floatingActionCaption">残っている数字を末尾へ並べます</small>
        </span>
        <span className="floatingActionBadge">{addsRemaining}回</span>
      </button>
      <button
        type="button"
        className="floatingActionButton floatingActionButtonHint"
        onClick={onHint}
        disabled={!canHint || disabled}
        aria-label={`ヒント 残り ${hintsRemaining}`}
      >
        <span className="floatingActionIcon">
          <BulbIcon />
        </span>
        <span className="floatingActionBody">
          <strong className="floatingActionTitle">ヒント</strong>
          <small className="floatingActionCaption">消せる強いペアを1組だけ表示します</small>
        </span>
        <span className="floatingActionBadge floatingActionBadgeHint">
          <CoinIcon />
          {hintsRemaining}回
        </span>
      </button>
    </section>
  );
}
