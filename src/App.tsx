import { useEffect } from 'react';
import { BOARD_CONFIGS } from './constants';
import { GameOverModal } from './components/GameOverModal';
import { GameScreen } from './components/GameScreen';
import { StageModal } from './components/StageModal';
import { StageSetupModal } from './components/StageSetupModal';
import { useGame } from './hooks/useGame';

export default function App() {
  const game = useGame();
  const current = game.game;

  useEffect(() => {
    document.documentElement.dataset.theme = game.theme;
  }, [game.theme]);

  return (
    <div className="appShell">
      <div className="phoneFrame">
        <GameScreen
          board={game.board}
          score={current?.score ?? 0}
          stage={current?.stage ?? 1}
          addsRemaining={current?.addsRemaining ?? 0}
          hintsRemaining={current?.hintsRemaining ?? 0}
          bestScore={game.bestScore}
          validPairCount={game.validPairCount}
          clearedDigits={game.clearedDigits}
          selectedCellId={game.selectedCellId}
          hintCellIds={game.hintCellIds}
          shakingCellIds={game.shakingCellIds}
          removingCellIds={game.removingCellIds}
          pairRemovalEffect={game.pairRemovalEffect}
          boardCelebration={game.boardCelebration}
          floatingScores={game.floatingScores}
          appendDrops={game.appendDrops}
          toast={game.toast}
          disabled={!current || current.status !== 'playing' || game.interactionLocked}
          canAdd={game.canAdd}
          canHint={game.canHint}
          onCellClick={game.handleCellClick}
          onAdd={game.appendNumbers}
          onHint={game.requestHint}
          onOpenMenu={game.openStartModal}
          onRestart={game.restartStage}
          onQuit={game.quitToTop}
        />
      </div>
      <StageSetupModal
        open={game.startModalOpen}
        hasSavedGame={game.hasSavedGame}
        theme={game.theme}
        configs={BOARD_CONFIGS}
        onThemeChange={game.setTheme}
        onStart={game.startNewGame}
        onResume={game.closeStartModal}
        onClose={game.closeStartModal}
      />
      <StageModal
        open={!game.startModalOpen && current?.status === 'stageClear' && !game.boardCelebration}
        stage={current?.stage ?? 1}
        score={current?.score ?? 0}
        onContinue={game.continueNextStage}
      />
      <GameOverModal
        open={!game.startModalOpen && current?.status === 'gameOver' && !game.boardCelebration}
        score={current?.score ?? 0}
        onRetry={game.restartStage}
        onNewGame={game.openStartModal}
      />
    </div>
  );
}
