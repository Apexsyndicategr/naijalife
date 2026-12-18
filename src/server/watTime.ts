/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Nigeria (Africa/Lagos, WAT UTC+1) clock utilities for daily scheduled events:
 * - 8:00 PM WAT (20:00): Naija Bet free sports predictions daily settlement
 * - 8:30 PM WAT (20:30): Empire Biz daily profits daily settlement
 */

export interface WatClockSnapshot {
  dateStr: string; // YYYY-MM-DD in Africa/Lagos
  hour: number;    // 0-23 in Africa/Lagos
  minute: number;  // 0-59 in Africa/Lagos
  totalMinutes: number;
}

export function getWatClock(nowMs: number = Date.now()): WatClockSnapshot {
  const d = new Date(nowMs);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
  let hour = parseInt(get('hour'), 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(get('minute'), 10);
  return {
    dateStr,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function shiftWatDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Returns ordered list of eligible WAT settlement dates since `lastSettledDate` up to the
 * most recent passed cutoff (`cutoffHour * 60 + cutoffMinute` WAT).
 */
export function getEligibleWatSettlementDates(params: {
  lastSettledDate?: string;
  createdDate?: string;
  cutoffHour: number;
  cutoffMinute: number;
  nowMs?: number;
  maxBackfillDays?: number;
}): string[] {
  const clock = getWatClock(params.nowMs);
  const cutoffTotalMin = params.cutoffHour * 60 + params.cutoffMinute;
  const latestEligibleDate =
    clock.totalMinutes >= cutoffTotalMin ? clock.dateStr : shiftWatDate(clock.dateStr, -1);

  const baseline = params.lastSettledDate || params.createdDate || shiftWatDate(latestEligibleDate, -1);
  if (baseline >= latestEligibleDate) {
    return [];
  }

  const dates: string[] = [];
  const cap = params.maxBackfillDays ?? 14;
  let cursor = shiftWatDate(baseline, 1);
  let guard = 0;
  while (cursor <= latestEligibleDate && guard < cap) {
    dates.push(cursor);
    cursor = shiftWatDate(cursor, 1);
    guard++;
  }
  return dates;
}

/**
 * Computes the timestamp (ms) for the upcoming Sunday at 7:00 PM WAT (19:00 Africa/Lagos, UTC+1).
 * Used for Naija Chat Plus weekly Sunday 7:00 PM WAT billing cycles.
 */
export function getNextSunday7PmWatMs(nowMs: number = Date.now()): number {
  const watClock = getWatClock(nowMs);
  const [y, m, d] = watClock.dateStr.split('-').map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  let daysUntilSunday = (7 - dayOfWeek) % 7;
  if (daysUntilSunday === 0 && watClock.totalMinutes >= 19 * 60) {
    daysUntilSunday = 7;
  }
  // 19:00 WAT (UTC+1) == 18:00 UTC
  return Date.UTC(y, m - 1, d + daysUntilSunday, 18, 0, 0, 0);
}

/**
 * Returns 0 (Sunday) .. 6 (Saturday) for a YYYY-MM-DD WAT date string.
 */
export function getWatDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Returns the most recent Sunday YYYY-MM-DD (including today if today is Sunday in WAT).
 */
export function getLatestSundayWatKey(nowMs: number = Date.now()): string {
  const watClock = getWatClock(nowMs);
  const dow = getWatDayOfWeek(watClock.dateStr); // 0 = Sunday
  return dow === 0 ? watClock.dateStr : shiftWatDate(watClock.dateStr, -dow);
}

/**
 * Returns ordered list of Sunday YYYY-MM-DD keys due for weekly electricity billing
 * after `lastBilledSundayKey` up to the latest passed/active Sunday in WAT.
 * Strictly prevents duplicate charges for any Sunday already present.
 */
export function getEligibleSundayWatKeys(params: {
  lastBilledSundayKey?: string;
  createdDate?: string;
  nowMs?: number;
  maxBackfillWeeks?: number;
}): string[] {
  const latestSunday = getLatestSundayWatKey(params.nowMs);
  const baseline = params.lastBilledSundayKey
    ? params.lastBilledSundayKey
    : params.createdDate
      ? getLatestSundayWatKey(Date.parse(`${params.createdDate}T12:00:00Z`) || params.nowMs || Date.now())
      : latestSunday;

  if (baseline >= latestSunday) {
    return [];
  }

  const sundays: string[] = [];
  const cap = params.maxBackfillWeeks ?? 8;
  let cursor = shiftWatDate(baseline, 7);
  let guard = 0;
  while (cursor <= latestSunday && guard < cap) {
    sundays.push(cursor);
    cursor = shiftWatDate(cursor, 7);
    guard++;
  }
  return sundays;
}


