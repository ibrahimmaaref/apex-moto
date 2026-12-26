import { DEFAULT_SAVE, DEFAULT_SETTINGS } from './data';
import { SaveData } from './types';

const STORAGE_KEY = 'apex_moto_save_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const unlocked = Array.isArray(parsed.unlockedBikes) && parsed.unlockedBikes.length > 0
      ? Array.from(new Set(['r150', ...parsed.unlockedBikes]))
      : ['r150'];
    const settings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
    return {
      cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : DEFAULT_SAVE.cash,
      unlockedBikes: unlocked,
      selectedBikeId: parsed.selectedBikeId && unlocked.includes(parsed.selectedBikeId) ? parsed.selectedBikeId : 'r150',
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      missionBestTimes: parsed.missionBestTimes && typeof parsed.missionBestTimes === 'object' ? parsed.missionBestTimes : {},
      freeRoadBestScore: typeof parsed.freeRoadBestScore === 'number' ? parsed.freeRoadBestScore : 0,
      freeRoadBestDistanceKm: typeof parsed.freeRoadBestDistanceKm === 'number' ? parsed.freeRoadBestDistanceKm : 0,
      totalDistanceKm: typeof parsed.totalDistanceKm === 'number' ? parsed.totalDistanceKm : 0,
      settings,
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage quota or private mode fallback: keep running in memory.
  }
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSaveData(fresh);
  return fresh;
}
