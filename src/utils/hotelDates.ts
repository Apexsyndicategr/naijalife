/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared calendar date, overlap detection, and cancellation policy math for Naija Life Hotels.
 * Safe for both browser React components and Node.js Express server.
 */

import { HotelBooking, HotelCancellationPolicy, HotelListing, HotelRoomUnit } from '../types/game';

export function getRoomNightPrice(room: HotelRoomUnit, currency: 'NGN' | 'CAD'): number {
  return currency === 'CAD' ? room.pricePerNightCAD : room.pricePerNightNGN;
}

export function getHotelStartingPrice(hotel: HotelListing): number {
  if (!hotel.rooms || hotel.rooms.length === 0) return 0;
  return Math.min(...hotel.rooms.map((r) => getRoomNightPrice(r, hotel.currency)));
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getGameTodayIsoDate(): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (ISO_DATE_RE.test(formatted)) return formatted;
  } catch {
    // Fallback if timezone data is unavailable
  }
  return new Date().toISOString().slice(0, 10);
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysIso(isoDate: string, days: number): string {
  const safeBase = isValidIsoDate(isoDate) ? isoDate : getGameTodayIsoDate();
  const [y, m, d] = safeBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function calculateNights(checkInDate: string, checkOutDate: string): number {
  if (!isValidIsoDate(checkInDate) || !isValidIsoDate(checkOutDate)) return 0;
  const [y1, m1, d1] = checkInDate.split('-').map(Number);
  const [y2, m2, d2] = checkOutDate.split('-').map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  const diff = Math.round((ms2 - ms1) / (24 * 60 * 60 * 1000));
  return diff > 0 ? diff : 0;
}

/**
 * Standard hotel interval overlap check:
 * Checkout morning matches next guest's afternoon check-in cleanly (no overlap if aEnd === bStart).
 */
export function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && endA > startB;
}

export function formatReadableHotelDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function describeCancellationPolicy(policy: HotelCancellationPolicy): string {
  switch (policy) {
    case 'FLEXIBLE_FREE':
      return 'Free 100% refund up to 1 day before check-in (50% same-day before check-in).';
    case 'MODERATE_70':
      return '100% refund 2+ days ahead; 70% refund inside 48 hours before check-in.';
    case 'STRICT_50':
    default:
      return '50% refund if cancelled before check-in.';
  }
}

export function computeCancellationRefund(
  booking: Pick<HotelBooking, 'status' | 'checkInDate' | 'totalCost' | 'cancellationPolicy'>,
  todayIsoDate = getGameTodayIsoDate()
): {
  eligible: boolean;
  refundPct: number;
  refundMajor: number;
  reason: string;
} {
  if (booking.status !== 'UPCOMING') {
    return {
      eligible: false,
      refundPct: 0,
      refundMajor: 0,
      reason:
        booking.status === 'CHECKED_IN'
          ? 'Already checked in — visit Reception to check out.'
          : 'Only upcoming reservations can be cancelled.',
    };
  }

  const daysUntilCheckIn = calculateNights(todayIsoDate, booking.checkInDate);
  const isSameDay = todayIsoDate === booking.checkInDate;
  const isPast = todayIsoDate > booking.checkInDate;

  if (isPast) {
    return {
      eligible: false,
      refundPct: 0,
      refundMajor: 0,
      reason: 'Check-in date has already passed.',
    };
  }

  let refundPct = 0;
  if (booking.cancellationPolicy === 'FLEXIBLE_FREE') {
    refundPct = isSameDay ? 50 : 100;
  } else if (booking.cancellationPolicy === 'MODERATE_70') {
    refundPct = daysUntilCheckIn >= 2 ? 100 : 70;
  } else {
    refundPct = 50;
  }

  const refundMajor = Math.round(((booking.totalCost * refundPct) / 100) * 100) / 100;
  return {
    eligible: true,
    refundPct,
    refundMajor,
    reason:
      refundPct === 100
        ? 'Eligible for full 100% refund under Flexible policy.'
        : `Eligible for ${refundPct}% refund under ${booking.cancellationPolicy.replace('_', ' ')} policy.`,
  };
}
