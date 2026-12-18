/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FMSaveState } from '../types/footballManager';

const STORAGE_PREFIX = 'afm27_career_v1_';

export function getFMStorageKey(accountUid: string): string {
  const safeUid = (accountUid || 'guest_citizen').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STORAGE_PREFIX}${safeUid}`;
}

export function loadFMCareerFromStorage(accountUid: string): FMSaveState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getFMStorageKey(accountUid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FMSaveState;
    if (!parsed || !parsed.userClubId || !parsed.clubs || !parsed.players) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveFMCareerToStorage(save: FMSaveState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const payload: FMSaveState = {
      ...save,
      savedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem(getFMStorageKey(save.accountUid), JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('AFM27 localStorage save warning:', err);
    return false;
  }
}

export function deleteFMCareerFromStorage(accountUid: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(getFMStorageKey(accountUid));
  } catch {
    // ignore
  }
}

export function getFMCareerSummary(accountUid: string): {
  exists: boolean;
  clubName?: string;
  seasonLabel?: string;
  week?: number;
  managerName?: string;
  record?: string;
  savedAtIso?: string;
} {
  const save = loadFMCareerFromStorage(accountUid);
  if (!save) return { exists: false };
  const club = save.clubs[save.userClubId];
  return {
    exists: true,
    clubName: club?.name || 'Club',
    seasonLabel: save.seasonLabel,
    week: save.currentWeek,
    managerName: save.manager.name,
    record: `${save.manager.wins}W-${save.manager.draws}D-${save.manager.losses}L`,
    savedAtIso: save.savedAtIso,
  };
}
