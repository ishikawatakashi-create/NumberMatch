import type { BoardConfig, ThemeMode } from '../types';

type StageSetupModalProps = {
  open: boolean;
  hasSavedGame: boolean;
  theme: ThemeMode;
  configs: BoardConfig[];
  onThemeChange: (theme: ThemeMode) => void;
  onStart: (config: BoardConfig) => void;
  onResume: () => void;
  onClose: () => void;
};

export function StageSetupModal({
  open,
  hasSavedGame,
  theme,
  configs,
  onThemeChange,
  onStart,
  onResume,
  onClose,
}: StageSetupModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="modalOverlay">
      <div className="modalCard">
        <p className="modalEyebrow">NUMBER MATCH</p>
        <h2>開始難易度を選択</h2>
        <p className="modalCopy">
          盤面サイズと数字配列の出方が難易度ごとに変わります。途中保存は自動で行われます。
        </p>
        <div className="themePicker">
          <div className="themePickerHeader">
            <strong>テーマ</strong>
            <span>いつでも切り替えできます</span>
          </div>
          <div className="themeOptionList" role="group" aria-label="テーマ選択">
            <button
              type="button"
              className={`themeOption ${theme === 'classic' ? 'isActive' : ''}`}
              onClick={() => onThemeChange('classic')}
            >
              <span className="themeOptionPreview themeOptionPreviewClassic" aria-hidden="true" />
              <span className="themeOptionBody">
                <strong>現状カラー</strong>
                <small>やわらかいライトトーン</small>
              </span>
            </button>
            <button
              type="button"
              className={`themeOption ${theme === 'neon' ? 'isActive' : ''}`}
              onClick={() => onThemeChange('neon')}
            >
              <span className="themeOptionPreview themeOptionPreviewNeon" aria-hidden="true" />
              <span className="themeOptionBody">
                <strong>ネオン</strong>
                <small>黒ベースの蛍光カラー</small>
              </span>
            </button>
          </div>
        </div>
        <div className="configList">
          {configs.map((config) => (
            <button key={config.id} type="button" className="configButton" onClick={() => onStart(config)}>
              {config.label}
            </button>
          ))}
        </div>
        <div className="modalFooter">
          {hasSavedGame ? (
            <button type="button" className="secondaryButton" onClick={onResume}>
              現在のゲームに戻る
            </button>
          ) : null}
          <button type="button" className="ghostButton" onClick={onClose} disabled={!hasSavedGame}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
