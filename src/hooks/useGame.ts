import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APPEND_DROP_DURATION_MS,
  APPEND_DROP_TOTAL_MS,
  BOARD_CELEBRATION_MS,
  BOARD_CONFIGS,
  COMBO_WINDOW_MS,
  DEFAULT_THEME,
  HINT_HIGHLIGHT_MS,
  REMOVE_ANIMATION_MS,
  SHAKE_DURATION_MS,
  TOAST_DURATION_MS,
} from '../constants';
import {
  appendRemainingNumbers,
  clearCompletedRows,
  createGameState,
  findCellById,
  getClearedDigits,
  getCompletedRows,
  getRemainingNumbers,
  isBoardCleared,
  removePair,
} from '../utils/board';
import { canPair, findAllValidPairs, findBlockingCells, isConnected, isStuck } from '../utils/connection';
import { scorePair, scoreRowClear, scoreStageClear } from '../utils/scoring';
import { loadSaveData, saveGameData } from '../utils/storage';
import type {
  BoardCelebration,
  AppendDrop,
  Board,
  BoardConfig,
  FloatingScore,
  GameState,
  PairRemovalEffect,
  ThemeMode,
  ToastMessage,
  ValidPair,
} from '../types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getPairAnchor(pair: ValidPair, rowCount: number): { x: number; y: number } {
  const x = ((pair.a.col + pair.b.col) / 2 + 0.5) / 9;
  const y = ((pair.a.row + pair.b.row) / 2 + 0.5) / Math.max(1, rowCount);
  return { x, y };
}

function getRowAnchor(rowIndex: number, rowCount: number): { x: number; y: number } {
  return {
    x: 0.5,
    y: (rowIndex + 0.5) / Math.max(1, rowCount),
  };
}

const EMPTY_BOARD: Board = [];

export function useGame() {
  const initialSave = useMemo(() => loadSaveData(), []);
  const [game, setGame] = useState<GameState | null>(initialSave.game);
  const [bestScore, setBestScore] = useState(initialSave.bestScore);
  const [theme, setTheme] = useState<ThemeMode>(initialSave.theme ?? DEFAULT_THEME);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [hintCellIds, setHintCellIds] = useState<string[]>([]);
  const [shakingCellIds, setShakingCellIds] = useState<string[]>([]);
  const [removingCellIds, setRemovingCellIds] = useState<string[]>([]);
  const [pairRemovalEffect, setPairRemovalEffect] = useState<PairRemovalEffect | null>(null);
  const [boardCelebration, setBoardCelebration] = useState<BoardCelebration | null>(null);
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const [appendDrops, setAppendDrops] = useState<AppendDrop[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [startModalOpen, setStartModalOpen] = useState(initialSave.game === null);
  const [interactionLocked, setInteractionLocked] = useState(false);
  const timeoutIdsRef = useRef<number[]>([]);
  const boardCelebrationQueueRef = useRef<BoardCelebration[]>([]);
  const boardCelebrationShowingRef = useRef(false);

  const clearScheduled = () => {
    for (const timeoutId of timeoutIdsRef.current) {
      window.clearTimeout(timeoutId);
    }
    timeoutIdsRef.current = [];
  };

  const schedule = (callback: () => void, delay: number) => {
    const timeoutId = window.setTimeout(() => {
      timeoutIdsRef.current = timeoutIdsRef.current.filter((id) => id !== timeoutId);
      callback();
    }, delay);
    timeoutIdsRef.current.push(timeoutId);
  };

  useEffect(() => () => clearScheduled(), []);

  useEffect(() => {
    saveGameData(game, bestScore, theme);
  }, [bestScore, game, theme]);

  useEffect(() => {
    if (game && game.score > bestScore) {
      setBestScore(game.score);
    }
  }, [bestScore, game]);

  const board = game?.board ?? EMPTY_BOARD;
  const clearedDigits = useMemo(() => getClearedDigits(board), [board]);
  const validPairs = useMemo(() => findAllValidPairs(board), [board]);
  const hasSavedGame = game !== null;

  const resetTransientState = () => {
    setSelectedCellId(null);
    setHintCellIds([]);
    setShakingCellIds([]);
    setRemovingCellIds([]);
    setPairRemovalEffect(null);
    setBoardCelebration(null);
    setFloatingScores([]);
    setAppendDrops([]);
    setToast(null);
    setInteractionLocked(false);
    boardCelebrationQueueRef.current = [];
    boardCelebrationShowingRef.current = false;
    clearScheduled();
  };

  const showToast = (text: string, tone: ToastMessage['tone'] = 'info') => {
    const nextToast = { id: makeId('toast'), text, tone };
    setToast(nextToast);
    schedule(() => {
      setToast((current) => (current?.id === nextToast.id ? null : current));
    }, TOAST_DURATION_MS);
  };

  const spawnFloatingScore = (label: string, x: number, y: number) => {
    const nextFloating = { id: makeId('float'), label, x, y };
    setFloatingScores((current) => [...current, nextFloating]);
    schedule(() => {
      setFloatingScores((current) => current.filter((item) => item.id !== nextFloating.id));
    }, 1100);
  };

  const runBoardCelebrationQueue = () => {
    if (boardCelebrationShowingRef.current) {
      return;
    }

    const nextCelebration = boardCelebrationQueueRef.current.shift();
    if (!nextCelebration) {
      return;
    }

    boardCelebrationShowingRef.current = true;
    setBoardCelebration(nextCelebration);
    schedule(() => {
      setBoardCelebration((current) => (current?.id === nextCelebration.id ? null : current));
      boardCelebrationShowingRef.current = false;
      runBoardCelebrationQueue();
    }, BOARD_CELEBRATION_MS);
  };

  const queueBoardCelebrations = (celebrations: Array<Omit<BoardCelebration, 'id'>>) => {
    if (celebrations.length === 0) {
      return;
    }

    boardCelebrationQueueRef.current.push(
      ...celebrations.map((celebration) => ({
        ...celebration,
        id: makeId('celebration'),
      })),
    );
    runBoardCelebrationQueue();
  };

  const triggerShake = (ids: string[]) => {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) {
      return;
    }

    setShakingCellIds([]);
    schedule(() => {
      setShakingCellIds(uniqueIds);
    }, 12);
    schedule(() => {
      setShakingCellIds((current) => (current.every((id) => uniqueIds.includes(id)) ? [] : current));
    }, SHAKE_DURATION_MS);
  };

  const startNewGame = (config: BoardConfig) => {
    resetTransientState();
    setGame(createGameState(config));
    setStartModalOpen(false);
  };

  const openStartModal = () => {
    setStartModalOpen(true);
  };

  const closeStartModal = () => {
    if (game) {
      setStartModalOpen(false);
    }
  };

  const restartStage = () => {
    if (!game) {
      return;
    }
    resetTransientState();
    const restarted = createGameState(game.config, game.stage, game.stageStartScore, game.stageStartScore);
    setGame(restarted);
  };

  const continueNextStage = () => {
    if (!game || game.status !== 'stageClear') {
      return;
    }
    resetTransientState();
    const nextStage = game.stage + 1;
    const nextGame = createGameState(game.config, nextStage, game.score, game.score);
    setGame(nextGame);
  };

  const quitToTop = () => {
    resetTransientState();
    setGame(null);
    setStartModalOpen(true);
  };

  const requestHint = () => {
    if (!game || game.status !== 'playing' || interactionLocked) {
      return;
    }
    if (game.hintsRemaining <= 0) {
      showToast('ヒントは使い切りました', 'warning');
      return;
    }
    if (validPairs.length === 0) {
      showToast(game.addsRemaining > 0 ? '追加で盤面を広げてください' : '消せるペアがありません', 'warning');
      return;
    }

    const pair = [...validPairs].sort((left, right) => {
      const leftScore = scorePair(left, {
        stage: game.stage,
        combo: game.combo,
        timeSinceLastPair: Number.POSITIVE_INFINITY,
      });
      const rightScore = scorePair(right, {
        stage: game.stage,
        combo: game.combo,
        timeSinceLastPair: Number.POSITIVE_INFINITY,
      });
      return rightScore - leftScore;
    })[0];

    setHintCellIds([pair.a.id, pair.b.id]);
    setSelectedCellId(null);
    setGame({
      ...game,
      hintsRemaining: Math.max(0, game.hintsRemaining - 1),
    });
    schedule(() => setHintCellIds([]), HINT_HIGHLIGHT_MS);
  };

  const appendNumbers = () => {
    if (!game || game.status !== 'playing' || interactionLocked) {
      return;
    }
    if (game.addsRemaining <= 0) {
      showToast('追加回数がありません', 'warning');
      return;
    }
    if (getRemainingNumbers(game.board).length === 0) {
      return;
    }

    const nextGeneration = game.generation + 1;
    const appended = appendRemainingNumbers(game.board, nextGeneration, {
      nextCellId: game.nextCellId,
      nextRowId: game.nextRowId,
    });
    const nextStatus = isStuck(appended.board, game.addsRemaining - 1) ? 'gameOver' : 'playing';
    const dropSpread = Math.max(0, APPEND_DROP_TOTAL_MS - APPEND_DROP_DURATION_MS);
    const nextAppendDrops = appended.addedCellIds.flatMap((cellId, index, ids) => {
      const cell = findCellById(appended.board, cellId);
      if (!cell || cell.value === null) {
        return [];
      }

      const delayMs =
        ids.length <= 1
          ? 0
          : Math.round((index / Math.max(1, ids.length - 1)) * dropSpread);

      return [
        {
          id: cell.id,
          value: cell.value,
          row: cell.row,
          col: cell.col,
          generation: cell.generation,
          delayMs,
        },
      ];
    });

    const nextGame: GameState = {
      ...game,
      board: appended.board,
      addsRemaining: game.addsRemaining - 1,
      generation: nextGeneration,
      nextCellId: appended.nextIds.nextCellId,
      nextRowId: appended.nextIds.nextRowId,
      combo: 0,
      lastPairAt: null,
      status: 'playing',
    };

    setInteractionLocked(true);
    setSelectedCellId(null);
    setHintCellIds([]);
    setAppendDrops(nextAppendDrops);
    setGame(nextGame);
    schedule(() => {
      setAppendDrops([]);
      setInteractionLocked(false);
      if (nextStatus !== 'playing') {
        setGame((current) => (current ? { ...current, status: nextStatus } : current));
      }
    }, APPEND_DROP_TOTAL_MS);
    showToast('残り数字を追加しました', 'success');
  };

  const resolveSuccessfulPair = (pair: ValidPair) => {
    if (!game) {
      return;
    }

    const snapshot = game;
    const now = Date.now();
    const timeSinceLastPair = snapshot.lastPairAt ? now - snapshot.lastPairAt : Number.POSITIVE_INFINITY;
    const nextCombo = timeSinceLastPair <= COMBO_WINDOW_MS ? snapshot.combo + 1 : 1;
    const pairScoreValue = scorePair(pair, {
      stage: snapshot.stage,
      combo: nextCombo,
      timeSinceLastPair,
    });

    setInteractionLocked(true);
    setRemovingCellIds([pair.a.id, pair.b.id]);
    setPairRemovalEffect({
      id: makeId('pair-burst'),
      a: {
        row: pair.a.row,
        col: pair.a.col,
      },
      b: {
        row: pair.b.row,
        col: pair.b.col,
      },
    });
    setHintCellIds([]);
    setSelectedCellId(null);

    schedule(() => {
      const boardAfterRemoval = removePair(snapshot.board, pair.a, pair.b);
      const completedRows = getCompletedRows(boardAfterRemoval);
      const clearedRowsResult = clearCompletedRows(boardAfterRemoval);
      const rowScore = completedRows.length
        ? scoreRowClear(completedRows, {
            stage: snapshot.stage,
            combo: nextCombo,
          })
        : 0;

      const boardAfterClear = clearedRowsResult.board;
      const previousClearedDigits = getClearedDigits(snapshot.board);
      const nextClearedDigits = getClearedDigits(boardAfterClear);
      const newlyClearedDigits = [...nextClearedDigits].filter((digit) => !previousClearedDigits.has(digit)).sort();
      const boardCleared = isBoardCleared(boardAfterClear);
      const stageBonus = boardCleared ? scoreStageClear(snapshot.stage) : 0;
      const nextScore = snapshot.score + pairScoreValue + rowScore + stageBonus;
      const nextStatus = boardCleared
        ? 'stageClear'
        : isStuck(boardAfterClear, snapshot.addsRemaining)
          ? 'gameOver'
          : 'playing';

      const anchor = getPairAnchor(pair, snapshot.board.length);
      spawnFloatingScore(`+${pairScoreValue}`, anchor.x, anchor.y);

      if (rowScore > 0) {
        const rowAnchor = getRowAnchor(completedRows[0].cells[0]?.row ?? 0, Math.max(1, snapshot.board.length));
        spawnFloatingScore(`+${rowScore}`, rowAnchor.x, rowAnchor.y);
      }

      if (stageBonus > 0) {
        spawnFloatingScore(`+${stageBonus}`, 0.5, 0.18);
        showToast(`Stage ${snapshot.stage} clear`, 'success');
      }

      queueBoardCelebrations([
        ...newlyClearedDigits.map((digit) => ({
          kind: 'digit-clear' as const,
          badge: `${digit}`,
          label: '数字クリア！',
        })),
        ...(completedRows.length > 0
          ? [
              {
                kind: 'line-clear' as const,
                badge: `${completedRows.length}`,
                label: completedRows.length > 1 ? `${completedRows.length}ラインクリア！` : 'ラインクリア！',
              },
            ]
          : []),
      ]);

      setGame({
        ...snapshot,
        board: boardAfterClear,
        score: nextScore,
        lastPairAt: now,
        combo: nextCombo,
        status: nextStatus,
      });
      setRemovingCellIds([]);
      setPairRemovalEffect(null);
      setInteractionLocked(false);
    }, REMOVE_ANIMATION_MS);
  };

  const handleCellClick = (cellId: string) => {
    if (!game || game.status !== 'playing' || interactionLocked) {
      return;
    }

    const clicked = findCellById(game.board, cellId);
    if (!clicked || clicked.state !== 'filled' || clicked.value === null) {
      return;
    }

    setHintCellIds([]);

    if (!selectedCellId) {
      setSelectedCellId(cellId);
      return;
    }

    if (selectedCellId === cellId) {
      return;
    }

    const selected = findCellById(game.board, selectedCellId);
    if (!selected || selected.state !== 'filled' || selected.value === null) {
      setSelectedCellId(cellId);
      return;
    }

    if (!canPair(selected, clicked)) {
      setSelectedCellId(null);
      return;
    }

    if (!isConnected(game.board, selected, clicked)) {
      const blockers = findBlockingCells(game.board, selected, clicked);
      if (blockers.length > 0) {
        triggerShake(blockers.map((cell) => cell.id));
      }
      setSelectedCellId(null);
      return;
    }

    const meta = validPairs.find(
      (pair) =>
        (pair.a.id === selected.id && pair.b.id === clicked.id) ||
        (pair.a.id === clicked.id && pair.b.id === selected.id),
    );
    if (!meta) {
      setSelectedCellId(null);
      return;
    }

    resolveSuccessfulPair(meta);
  };

  return {
    board,
    game,
    bestScore,
    theme,
    configs: BOARD_CONFIGS,
    clearedDigits,
    validPairCount: validPairs.length,
    selectedCellId,
    hintCellIds,
    shakingCellIds,
    removingCellIds,
    pairRemovalEffect,
    boardCelebration,
    floatingScores,
    appendDrops,
    toast,
    startModalOpen,
    interactionLocked,
    hasSavedGame,
    canAdd: !!game && game.status === 'playing' && game.addsRemaining > 0 && !interactionLocked,
    canHint: !!game && game.status === 'playing' && game.hintsRemaining > 0 && !interactionLocked,
    setTheme,
    startNewGame,
    openStartModal,
    closeStartModal,
    restartStage,
    quitToTop,
    continueNextStage,
    requestHint,
    appendNumbers,
    handleCellClick,
  };
}
