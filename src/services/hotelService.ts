/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-side Hotel Reservation Service orchestrating:
 * 1. Express `/api/hotels/*` + EconomyEngine
 * 2. Firebase Firestore (`hotel_bookings` + `hotel_room_locks` atomic batches)
 * 3. Static / Offline localStorage fallback (`staticApiFallback`)
 * 4. Optimistic React profile wallet & receipt updates
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { HOTELS_BY_ID } from '../data/hotelsCatalog';
import {
  HotelBooking,
  HotelBookingStatus,
  HotelListing,
  HotelRoomLock,
  UserProfile,
} from '../types/game';
import { createRequestId, getAuthBearerHeaders } from './economyService';
import {
  datesOverlap,
  getGameTodayIsoDate,
} from '../utils/hotelDates';
import {
  safeFetchApiJson,
  staticBookHotelRoom,
  staticCancelHotelBooking,
  staticCheckInHotelBooking,
  staticCheckOutHotelBooking,
  staticGetHotelsState,
} from '../utils/staticApiFallback';

const LOCAL_HOTEL_CACHE_KEY = 'nl_hotels_merged_cache_v1';

function readCachedBookings(uid: string): HotelBooking[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_HOTEL_CACHE_KEY}_bk_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedBookings(uid: string, bookings: HotelBooking[]): void {
  try {
    localStorage.setItem(`${LOCAL_HOTEL_CACHE_KEY}_bk_${uid}`, JSON.stringify(bookings));
  } catch {
    // ignore storage errors
  }
}

function readCachedLocks(hotelId: string): HotelRoomLock[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_HOTEL_CACHE_KEY}_lk_${hotelId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedLocks(hotelId: string, locks: HotelRoomLock[]): void {
  try {
    localStorage.setItem(`${LOCAL_HOTEL_CACHE_KEY}_lk_${hotelId}`, JSON.stringify(locks));
  } catch {
    // ignore
  }
}

function mergeBookingsById(...lists: HotelBooking[][]): HotelBooking[] {
  const byId = new Map<string, HotelBooking>();
  for (const list of lists) {
    for (const b of list) {
      if (!b || !b.bookingId) continue;
      const prev = byId.get(b.bookingId);
      if (!prev || String(b.updatedAt || '') >= String(prev.updatedAt || '')) {
        byId.set(b.bookingId, b);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

function mergeLocksById(...lists: HotelRoomLock[][]): HotelRoomLock[] {
  const byId = new Map<string, HotelRoomLock>();
  for (const list of lists) {
    for (const l of list) {
      if (!l || !l.bookingId) continue;
      byId.set(l.bookingId, l);
    }
  }
  return Array.from(byId.values()).filter(
    (l) => l.status === 'UPCOMING' || l.status === 'CHECKED_IN'
  );
}

async function syncBookingAndLockToFirestore(booking: HotelBooking, lock: HotelRoomLock): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== booking.guestUid) return;
  try {
    const batch = writeBatch(db);
    const bkRef = doc(db, 'hotel_bookings', booking.bookingId);
    const lkRef = doc(db, 'hotel_room_locks', booking.bookingId);

    batch.set(bkRef, {
      bookingId: booking.bookingId,
      guestUid: booking.guestUid,
      guestUsername: booking.guestUsername,
      hotelId: booking.hotelId,
      hotelName: booking.hotelName,
      regionId: booking.regionId,
      city: booking.city,
      country: booking.country,
      currency: booking.currency,
      roomId: booking.roomId,
      roomNumber: booking.roomNumber,
      roomType: booking.roomType,
      roomLabel: booking.roomLabel,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      nights: booking.nights,
      pricePerNight: booking.pricePerNight,
      totalCost: booking.totalCost,
      cancellationPolicy: booking.cancellationPolicy,
      refundAmount: booking.refundAmount || 0,
      status: booking.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(lkRef, {
      lockId: lock.lockId || booking.bookingId,
      bookingId: booking.bookingId,
      guestUid: booking.guestUid,
      hotelId: lock.hotelId,
      roomId: lock.roomId,
      roomType: lock.roomType,
      checkInDate: lock.checkInDate,
      checkOutDate: lock.checkOutDate,
      status: lock.status,
      visibility: 'public',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    console.warn('Firestore hotel batch sync skipped:', err);
  }
}

async function syncBookingStatusTransitionToFirestore(
  booking: HotelBooking,
  nextStatus: HotelBookingStatus
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== booking.guestUid) return;
  try {
    const batch = writeBatch(db);
    const bkRef = doc(db, 'hotel_bookings', booking.bookingId);
    const lkRef = doc(db, 'hotel_room_locks', booking.bookingId);

    const bkPatch: Record<string, any> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (nextStatus === 'CHECKED_IN') {
      bkPatch.checkedInAt = serverTimestamp();
    } else if (nextStatus === 'COMPLETED') {
      bkPatch.checkedOutAt = serverTimestamp();
    } else if (nextStatus === 'CANCELLED') {
      bkPatch.cancelledAt = serverTimestamp();
      bkPatch.refundAmount = booking.refundAmount || 0;
    }

    batch.update(bkRef, bkPatch);
    batch.update(lkRef, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    console.warn('Firestore hotel status transition skipped:', err);
  }
}

export async function fetchHotelRoomLocks(hotelId: string): Promise<HotelRoomLock[]> {
  const localLocks = [
    ...readCachedLocks(hotelId),
    ...(staticGetHotelsState(null, hotelId).locks || []),
  ];
  const firestoreLocks: HotelRoomLock[] = [];
  let serverLocks: HotelRoomLock[] = [];

  try {
    const res = await safeFetchApiJson<{ success: boolean; locks?: HotelRoomLock[] }>(
      `/api/hotels/state?hotelId=${encodeURIComponent(hotelId)}`
    );
    if (res.apiAvailable && res.ok && Array.isArray(res.data?.locks)) {
      serverLocks = res.data.locks;
    }
  } catch {
    // ignore API unreachable
  }

  if (auth.currentUser?.uid) {
    try {
      const q = query(
        collection(db, 'hotel_room_locks'),
        where('hotelId', '==', hotelId),
        where('status', 'in', ['UPCOMING', 'CHECKED_IN']),
        limit(100)
      );
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        const d = docSnap.data() as any;
        firestoreLocks.push({
          lockId: String(d.lockId || docSnap.id),
          bookingId: String(d.bookingId || docSnap.id),
          guestUid: String(d.guestUid || ''),
          hotelId: String(d.hotelId || hotelId),
          roomId: String(d.roomId || ''),
          roomType: d.roomType || 'standard',
          checkInDate: String(d.checkInDate || ''),
          checkOutDate: String(d.checkOutDate || ''),
          status: (d.status as HotelBookingStatus) || 'UPCOMING',
          visibility: 'public',
          updatedAt: String(d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || ''),
        });
      });
    } catch {
      // Fall back cleanly if rules/quota/network fail
    }
  }

  const merged = mergeLocksById(localLocks, serverLocks, firestoreLocks);
  writeCachedLocks(hotelId, merged);
  return merged;
}

export function isRoomBookedForDates(
  locks: HotelRoomLock[],
  roomId: string,
  checkInDate: string,
  checkOutDate: string
): HotelRoomLock | null {
  return (
    locks.find(
      (l) =>
        l.roomId === roomId &&
        (l.status === 'UPCOMING' || l.status === 'CHECKED_IN') &&
        datesOverlap(checkInDate, checkOutDate, l.checkInDate, l.checkOutDate)
    ) || null
  );
}

export function countAvailableRoomsForHotel(
  hotel: HotelListing,
  locks: HotelRoomLock[],
  checkInDate: string,
  checkOutDate: string
): number {
  return hotel.rooms.filter(
    (r) => !isRoomBookedForDates(locks, r.roomId, checkInDate, checkOutDate)
  ).length;
}

export async function fetchGuestHotelBookings(
  profile: UserProfile | null | undefined
): Promise<HotelBooking[]> {
  const uid = profile?.uid || auth.currentUser?.uid || 'guest';
  const staticBk = staticGetHotelsState(profile).bookings || [];
  const cachedBk = readCachedBookings(uid);
  let serverBk: HotelBooking[] = [];
  const firestoreBk: HotelBooking[] = [];

  try {
    const headers = await getAuthBearerHeaders();
    if (headers.Authorization) {
      const res = await safeFetchApiJson<{ success: boolean; bookings?: HotelBooking[] }>(
        '/api/hotels/state',
        { headers }
      );
      if (res.apiAvailable && res.ok && Array.isArray(res.data?.bookings)) {
        serverBk = res.data.bookings;
      }
    }
  } catch {
    // offline
  }

  if (auth.currentUser?.uid && auth.currentUser.uid === uid) {
    try {
      const q = query(
        collection(db, 'hotel_bookings'),
        where('guestUid', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
        snap.forEach((docSnap) => {
          const d = docSnap.data() as any;
          firestoreBk.push({
            bookingId: String(d.bookingId || docSnap.id),
            guestUid: String(d.guestUid || uid),
            guestUsername: String(d.guestUsername || profile?.username || 'Citizen'),
            hotelId: String(d.hotelId || ''),
            hotelName: String(d.hotelName || ''),
            regionId: String(d.regionId || ''),
            city: String(d.city || ''),
            country: d.country === 'canada' ? 'canada' : 'nigeria',
            currency: d.currency === 'CAD' ? 'CAD' : 'NGN',
            roomId: String(d.roomId || ''),
            roomNumber: String(d.roomNumber || ''),
            roomType: d.roomType,
            roomLabel: String(d.roomLabel || ''),
            checkInDate: String(d.checkInDate || ''),
            checkOutDate: String(d.checkOutDate || ''),
            nights: Number(d.nights || 1),
            pricePerNight: Number(d.pricePerNight || 0),
            totalCost: Number(d.totalCost || 0),
            cancellationPolicy: d.cancellationPolicy || 'MODERATE_70',
            refundAmount: Number(d.refundAmount || 0),
            status: (d.status as HotelBookingStatus) || 'UPCOMING',
            createdAt: String(d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || new Date().toISOString()),
            updatedAt: String(d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || new Date().toISOString()),
          });
        });
      } catch {
        // ignore if offline
      }
    }

  const merged = mergeBookingsById(cachedBk, staticBk, firestoreBk, serverBk);
  writeCachedBookings(uid, merged);
  return merged;
}

export async function bookHotelRoom(
  profile: UserProfile | null | undefined,
  params: {
    hotelId: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
  }
): Promise<{
  ok: boolean;
  error?: string;
  booking?: HotelBooking;
  lock?: HotelRoomLock;
  account?: any;
  receipt?: any;
}> {
  const hotel = HOTELS_BY_ID[params.hotelId];
  if (!hotel) return { ok: false, error: 'Selected hotel does not exist.' };

  // Pre-check client/Firestore locks so double-bookings across sessions are blocked even offline
  const latestLocks = await fetchHotelRoomLocks(params.hotelId);
  const conflict = isRoomBookedForDates(
    latestLocks,
    params.roomId,
    params.checkInDate,
    params.checkOutDate
  );
  if (conflict) {
    return {
      ok: false,
      error: `Room already reserved from ${conflict.checkInDate} to ${conflict.checkOutDate}. Choose another room or date.`,
    };
  }

  const reqId = createRequestId('htlbk');
  const headers = await getAuthBearerHeaders();
  let booking: HotelBooking | undefined;
  let lock: HotelRoomLock | undefined;
  let account: any;
  let receipt: any;

  if (headers.Authorization) {
    const res = await safeFetchApiJson<any>('/api/hotels/book', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        hotelId: params.hotelId,
        roomId: params.roomId,
        checkInDate: params.checkInDate,
        checkOutDate: params.checkOutDate,
        requestId: reqId,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data?.success) {
        return { ok: false, error: res.data?.error || 'Booking declined.' };
      }
      booking = res.data.booking;
      lock = res.data.lock;
      account = res.data.account;
      receipt = res.data.receipt;
    }
  }

  if (!booking) {
    const fb = staticBookHotelRoom(profile, params);
    if (!fb.success || !fb.booking || !fb.lock) {
      return { ok: false, error: fb.error || 'Could not complete reservation.' };
    }
    booking = fb.booking;
    lock = fb.lock;
    account = fb.account;
    receipt = fb.receipt;
  }

  const uid = profile?.uid || booking.guestUid;
  const cachedBk = mergeBookingsById(readCachedBookings(uid), [booking]);
  writeCachedBookings(uid, cachedBk);
  const cachedLk = mergeLocksById(readCachedLocks(hotel.id), [lock!]);
  writeCachedLocks(hotel.id, cachedLk);

  await syncBookingAndLockToFirestore(booking, lock!);
  return { ok: true, booking, lock, account, receipt };
}

export async function checkInHotelBooking(
  profile: UserProfile | null | undefined,
  booking: HotelBooking
): Promise<{ ok: boolean; error?: string; booking?: HotelBooking }> {
  const headers = await getAuthBearerHeaders();
  let updated: HotelBooking | undefined;

  if (headers.Authorization) {
    const res = await safeFetchApiJson<any>('/api/hotels/checkin', {
      method: 'POST',
      headers,
      body: JSON.stringify({ bookingId: booking.bookingId }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data?.success) {
        return { ok: false, error: res.data?.error || 'Check-in rejected at front desk.' };
      }
      updated = res.data.booking;
    }
  }

  if (!updated) {
    const fb = staticCheckInHotelBooking(profile, booking.bookingId);
    if (!fb.success || !fb.booking) {
      // If reservation originated in Firestore on another device, validate directly
      const today = getGameTodayIsoDate();
      if (booking.status !== 'UPCOMING') {
        return { ok: false, error: `Cannot check in (${booking.status}).` };
      }
      if (today < booking.checkInDate) {
        return { ok: false, error: `Check-in opens on ${booking.checkInDate}.` };
      }
      if (today >= booking.checkOutDate) {
        return { ok: false, error: 'Reservation stay window has expired.' };
      }
      const nowIso = new Date().toISOString();
      updated = {
        ...booking,
        status: 'CHECKED_IN',
        checkedInAt: nowIso,
        updatedAt: nowIso,
      };
    } else {
      updated = fb.booking;
    }
  }

  if (!updated) {
    return { ok: false, error: 'Check-in state could not be confirmed.' };
  }

  const uid = profile?.uid || updated.guestUid;
  writeCachedBookings(uid, mergeBookingsById(readCachedBookings(uid), [updated]));
  await syncBookingStatusTransitionToFirestore(updated, 'CHECKED_IN');
  return { ok: true, booking: updated };
}

export async function checkOutHotelBooking(
  profile: UserProfile | null | undefined,
  booking: HotelBooking
): Promise<{ ok: boolean; error?: string; booking?: HotelBooking }> {
  const headers = await getAuthBearerHeaders();
  let updated: HotelBooking | undefined;

  if (headers.Authorization) {
    const res = await safeFetchApiJson<any>('/api/hotels/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify({ bookingId: booking.bookingId }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data?.success) {
        return { ok: false, error: res.data?.error || 'Check-out failed.' };
      }
      updated = res.data.booking;
    }
  }

  if (!updated) {
    const fb = staticCheckOutHotelBooking(profile, booking.bookingId);
    if (!fb.success || !fb.booking) {
      if (booking.status !== 'CHECKED_IN') {
        return { ok: false, error: 'Booking is not checked in.' };
      }
      const nowIso = new Date().toISOString();
      updated = {
        ...booking,
        status: 'COMPLETED',
        checkedOutAt: nowIso,
        updatedAt: nowIso,
      };
    } else {
      updated = fb.booking;
    }
  }

  if (!updated) {
    return { ok: false, error: 'Check-out state could not be confirmed.' };
  }

  const uid = profile?.uid || updated.guestUid;
  writeCachedBookings(uid, mergeBookingsById(readCachedBookings(uid), [updated]));
  const remainingLocks = readCachedLocks(updated.hotelId).filter(
    (l) => l.bookingId !== updated!.bookingId
  );
  writeCachedLocks(updated.hotelId, remainingLocks);
  await syncBookingStatusTransitionToFirestore(updated, 'COMPLETED');
  return { ok: true, booking: updated };
}

export async function cancelHotelBooking(
  profile: UserProfile | null | undefined,
  booking: HotelBooking
): Promise<{
  ok: boolean;
  error?: string;
  booking?: HotelBooking;
  refundMajor?: number;
  refundPct?: number;
  account?: any;
  receipt?: any;
}> {
  const reqId = createRequestId('htlcn');
  const headers = await getAuthBearerHeaders();
  let updated: HotelBooking | undefined;
  let refundMajor = 0;
  let refundPct = 0;
  let account: any;
  let receipt: any;

  if (headers.Authorization) {
    const res = await safeFetchApiJson<any>('/api/hotels/cancel', {
      method: 'POST',
      headers,
      body: JSON.stringify({ bookingId: booking.bookingId, requestId: reqId }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data?.success) {
        return { ok: false, error: res.data?.error || 'Cancellation failed.' };
      }
      updated = res.data.booking;
      refundMajor = Number(res.data.refundMajor || 0);
      refundPct = Number(res.data.refundPct || 0);
      account = res.data.account;
      receipt = res.data.receipt;
    }
  }

  if (!updated) {
    const fb = staticCancelHotelBooking(profile, booking.bookingId);
    if (!fb.success || !fb.booking) {
      return { ok: false, error: fb.error || 'Could not cancel reservation.' };
    }
    updated = fb.booking;
    refundMajor = Number(fb.refundMajor || 0);
    refundPct = Number(fb.refundPct || 0);
    account = fb.account;
    receipt = fb.receipt;
  }

  if (!updated) {
    return { ok: false, error: 'Cancellation state could not be confirmed.' };
  }

  const uid = profile?.uid || updated.guestUid;
  writeCachedBookings(uid, mergeBookingsById(readCachedBookings(uid), [updated]));
  const remainingLocks = readCachedLocks(updated.hotelId).filter(
    (l) => l.bookingId !== updated!.bookingId
  );
  writeCachedLocks(updated.hotelId, remainingLocks);
  await syncBookingStatusTransitionToFirestore(updated, 'CANCELLED');

  return { ok: true, booking: updated, refundMajor, refundPct, account, receipt };
}
