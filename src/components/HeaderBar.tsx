type HeaderBarProps = {
  bestScore: number;
  onOpenMenu: () => void;
  onRestart: () => void;
  onQuit: () => void;
};

function formatCompactNumber(value: number): string {
  if (value < 10000) {
    return value.toLocaleString('ja-JP');
  }

  return new Intl.NumberFormat('ja-JP', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 7.5h12M6 12h12M6 16.5h12"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20 7.5V4.8h-2.7M18.9 5.9A8 8 0 1 0 20 12"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function CoinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#ffd55b" stroke="#f0b638" strokeWidth="1.3" />
      <circle cx="12" cy="12" r="6.9" fill="#ffe896" stroke="#f4c857" strokeWidth="1.1" />
      <path d="m12 6.9 1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5Z" fill="#f7b732" />
    </svg>
  );
}

export function HeaderBar({ bestScore, onOpenMenu, onRestart, onQuit }: HeaderBarProps) {
  return (
    <header className="headerBar">
      <div className="topControls">
        <button type="button" className="headerIconButton" onClick={onOpenMenu} aria-label="ゲームメニューを開く">
          <MenuIcon />
        </button>
        <div className="coinBadge" aria-label={`ベストスコア ${bestScore.toLocaleString('ja-JP')}`}>
          <span className="coinBadgeIcon">
            <CoinIcon />
          </span>
          <strong>{formatCompactNumber(bestScore)}</strong>
        </div>
        <div className="headerActions">
          <button type="button" className="headerResetButton" onClick={onRestart} aria-label="このステージをリセットする">
            <ResetIcon />
            <span>リセット</span>
          </button>
          <button type="button" className="headerExitButton" onClick={onQuit} aria-label="ゲームを終了してトップに戻る">
            終了
          </button>
        </div>
      </div>
    </header>
  );
}
