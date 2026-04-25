import { DEFAULT_THEME, resolveBoardConfig, STORAGE_KEY, STORAGE_VERSION } from '../constants';
import type { GameState, SaveData, ThemeMode } from '../types';

function getDefaultSave(): SaveData {
  return {
    version: STORAGE_VERSION,
    bestScore: 0,
    game: null,
    theme: DEFAULT_THEME,
  };
}

function resolveTheme(theme?: ThemeMode): ThemeMode {
  return theme === 'neon' ? 'neon' : DEFAULT_THEME;
}

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined') {
    return getDefaultSave();
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return getDefaultSave();
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.version !== STORAGE_VERSION) {
      return getDefaultSave();
    }
    return {
      version: STORAGE_VERSION,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      game: parsed.game
        ? {
            ...parsed.game,
            config: resolveBoardConfig(parsed.game.config),
          }
        : null,
      theme: resolveTheme(parsed.theme),
    };
  } catch {
    return getDefaultSave();
  }
}

export function saveGameData(game: GameState | null, bestScore: number, theme: ThemeMode): void {
  if (typeof window === 'undefined') {
    return;
  }

  const payload: SaveData = {
    version: STORAGE_VERSION,
    bestScore,
    game,
    theme,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}
