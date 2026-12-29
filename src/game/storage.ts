import { DeliveryRating, SaveData } from './types';

const STORAGE_KEY = 'crust_control_save_v1';

const RATING_RANK: Record<DeliveryRating, number> = {
  F: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

export function createDefaultSave(): SaveData {
  return {
    highScore: 0,
    highestUnlockedStage: 1, // Tutorial (0) and Stage 1 (1) unlocked immediately.
    soundMuted: false,
    stages: {},
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      highestUnlockedStage:
        typeof parsed.highestUnlockedStage === 'number'
          ? Math.max(1, parsed.highestUnlockedStage)
          : 1,
      soundMuted: Boolean(parsed.soundMuted),
      stages: parsed.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export function recordStageResult(
  save: SaveData,
  stageIndex: number,
  score: number,
  rating: DeliveryRating,
  totalStages: number
): SaveData {
  const existing = save.stages[stageIndex];
  const bestScore = existing ? Math.max(existing.bestScore, score) : score;
  const bestRating =
    existing && RATING_RANK[existing.bestRating] >= RATING_RANK[rating]
      ? existing.bestRating
      : rating;

  const passed = rating !== 'F';
  const nextUnlock = passed
    ? Math.min(totalStages - 1, Math.max(save.highestUnlockedStage, stageIndex + 1))
    : save.highestUnlockedStage;

  const next: SaveData = {
    ...save,
    highScore: Math.max(save.highScore, score),
    highestUnlockedStage: nextUnlock,
    stages: {
      ...save.stages,
      [stageIndex]: {
        bestScore,
        bestRating,
        completed: (existing?.completed ?? false) || passed,
      },
    },
  };
  persistSaveData(next);
  return next;
}
