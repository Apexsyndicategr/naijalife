/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-authoritative Hotel Reservation & Room Lock Engine.
 * Hotels are strictly NPC-operated. All payments & refunds route through EconomyEngine.
 */

import fs from 'fs';
import path from 'path';
import { HOTELS_BY_ID } from '../data/hotelsCatalog';
import { HotelBooking, HotelRoomLock } from '../types/game';
import {
  calculateNights,
  computeCancellationRefund,
  datesOverlap,
  getGameTodayIsoDate,
  getRoomNightPrice,
  isValidIsoDate,
} from '../utils/hotelDates';
import { EconomyEngine, majorToMinor } from './economyEngine';

interface HotelStoreData {
  bookings: HotelBooking[];
  locks: HotelRoomLock[];
  processedRequestIds: Record<string, { createdAt: number; response: any }>;
}

const HOTEL_DATA_DIR = path.resolve(process.cwd(), 'server_data');
const HOTEL_DATA_FILE = path.join(HOTEL_DATA_DIR, 'hotels_state.json');

export class HotelEngine {
  private store: HotelStoreData;

  constructor() {
    this.store = this.load();
  }

  private load(): HotelStoreData {
    try {
      if (!fs.existsSync(HOTEL_DATA_DIR)) fs.mkdirSync(HOTEL_DATA_DIR, { recursive: true });
      if (fs.existsSync(HOTEL_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(HOTEL_DATA_FILE, 'utf-8'));
        return {
          bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
          locks: Array.isArray(parsed.locks) ? parsed.locks : [],
          processedRequestIds: parsed.processedRequestIds || {},
        };
      }
    } catch (err) {
      console.error('Failed to load hotels_state.json:', err);
    }
    return { bookings: [], locks: [], processedRequestIds: {} };
  }

  private save(): void {
    try {
      if (!fs.existsSync(HOTEL_DATA_DIR)) fs.mkdirSync(HOTEL_DATA_DIR, { recursive: true });
      const keys = Object.keys(this.store.processedRequestIds);
      if (keys.length > 1500) {
        keys.sort(
          (a, b) =>
            (this.store.processedRequestIds[a]?.createdAt || 0) -
            (this.store.processedRequestIds[b]?.createdAt || 0)
        );
        for (const k of keys.slice(0, keys.length - 800)) {
          delete this.store.processedRequestIds[k];
        }
      }
      const tmp = `${HOTEL_DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf-8');
      fs.renameSync(tmp, HOTEL_DATA_FILE);
    } catch (err) {
      console.error('Failed to save hotels_state.json:', err);
    }
  }

  public getState(params: { hotelId?: string; uid?: string }) {
    const activeLocks = this.store.locks.filter(
      (l) =>
        (l.status === 'UPCOMING' || l.status === 'CHECKED_IN') &&
        (!params.hotelId || l.hotelId === params.hotelId)
    );
    const bookings = params.uid
      ? this.store.bookings.filter((b) => b.guestUid === params.uid)
      : [];
    return {
      todayDate: getGameTodayIsoDate(),
      locks: activeLocks,
      bookings,
    };
  }

  public bookRoom(params: {
    uid: string;
    username: string;
    hotelId: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    requestId?: string;
    economy: EconomyEngine;
  }): {
    ok: boolean;
    error?: string;
    booking?: HotelBooking;
    lock?: HotelRoomLock;
    account?: any;
    receipt?: any;
    duplicate?: boolean;
  } {
    const reqKey = params.requestId ? String(params.requestId).trim() : '';
    if (reqKey && this.store.processedRequestIds[reqKey]) {
      return { ...this.store.processedRequestIds[reqKey].response, duplicate: true };
    }

    const hotel = HOTELS_BY_ID[params.hotelId];
    if (!hotel) return { ok: false, error: 'Selected hotel does not exist.' };

    const room = hotel.rooms.find((r) => r.roomId === params.roomId);
    if (!room) return { ok: false, error: 'Selected room unit does not exist in this hotel.' };

    if (!isValidIsoDate(params.checkInDate) || !isValidIsoDate(params.checkOutDate)) {
      return { ok: false, error: 'Invalid check-in or check-out calendar dates.' };
    }

    const today = getGameTodayIsoDate();
    if (params.checkInDate < today) {
      return { ok: false, error: 'Check-in date cannot be in the past.' };
    }

    const nights = calculateNights(params.checkInDate, params.checkOutDate);
    if (nights < 1 || nights > 60) {
      return { ok: false, error: 'Stay duration must be between 1 and 60 nights.' };
    }

    // Enforce anti-double-booking room lock check BEFORE touching wallet balance
    const conflict = this.store.locks.find(
      (l) =>
        l.hotelId === hotel.id &&
        l.roomId === room.roomId &&
        (l.status === 'UPCOMING' || l.status === 'CHECKED_IN') &&
        datesOverlap(params.checkInDate, params.checkOutDate, l.checkInDate, l.checkOutDate)
    );
    if (conflict) {
      return {
        ok: false,
        error: `Room ${room.roomNumber} (${room.label}) is already booked from ${conflict.checkInDate} to ${conflict.checkOutDate}. Please pick another room or date range.`,
      };
    }

    const pricePerNight = getRoomNightPrice(room, hotel.currency);
    const totalCost = Math.round(pricePerNight * nights * 100) / 100;
    const totalMinor = majorToMinor(totalCost);

    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency: hotel.currency,
      amountMinor: totalMinor,
      title: `Hotel Stay: ${hotel.shortName} · Rm ${room.roomNumber} (${nights}n)`,
      category: 'hotel',
      recipientOrSender: `${hotel.name} Front Desk`,
      requestId: reqKey ? `${reqKey}_debit` : undefined,
    });

    if (!debit.ok) {
      return { ok: false, error: debit.error || 'Payment declined. Booking was not created.' };
    }

    const nowMs = Date.now();
    const bookingId = `htlbk_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date(nowMs).toISOString();

    const booking: HotelBooking = {
      bookingId,
      guestUid: params.uid,
      guestUsername: params.username || 'Citizen',
      hotelId: hotel.id,
      hotelName: hotel.name,
      regionId: hotel.regionId,
      city: hotel.city,
      country: hotel.country,
      currency: hotel.currency,
      roomId: room.roomId,
      roomNumber: room.roomNumber,
      roomType: room.roomType,
      roomLabel: room.label,
      checkInDate: params.checkInDate,
      checkOutDate: params.checkOutDate,
      nights,
      pricePerNight,
      totalCost,
      cancellationPolicy: hotel.cancellationPolicy,
      refundAmount: 0,
      status: 'UPCOMING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const lock: HotelRoomLock = {
      lockId: bookingId,
      bookingId,
      guestUid: params.uid,
      hotelId: hotel.id,
      roomId: room.roomId,
      roomType: room.roomType,
      checkInDate: params.checkInDate,
      checkOutDate: params.checkOutDate,
      status: 'UPCOMING',
      visibility: 'public',
      updatedAt: nowIso,
    };

    this.store.bookings.unshift(booking);
    this.store.locks.unshift(lock);

    const resp = {
      ok: true,
      booking,
      lock,
      account: debit.account,
      receipt: debit.receipt,
    };

    if (reqKey) {
      this.store.processedRequestIds[reqKey] = { createdAt: nowMs, response: resp };
    }
    this.save();
    return resp;
  }

  public checkIn(params: { uid: string; bookingId: string; todayDate?: string }) {
    const booking = this.store.bookings.find(
      (b) => b.bookingId === params.bookingId && b.guestUid === params.uid
    );
    if (!booking) return { ok: false, error: 'Reservation not found.' };
    if (booking.status === 'CHECKED_IN') {
      const lock = this.store.locks.find((l) => l.bookingId === booking.bookingId);
      return { ok: true, booking, lock };
    }
    if (booking.status !== 'UPCOMING') {
      return { ok: false, error: `Cannot check in because booking is ${booking.status}.` };
    }

    const today = params.todayDate && isValidIsoDate(params.todayDate)
      ? params.todayDate
      : getGameTodayIsoDate();
    if (today < booking.checkInDate) {
      return {
        ok: false,
        error: `Early check-in unavailable. Your check-in opens on ${booking.checkInDate}.`,
      };
    }
    if (today >= booking.checkOutDate) {
      return { ok: false, error: 'This reservation stay window has expired.' };
    }

    const nowIso = new Date().toISOString();
    booking.status = 'CHECKED_IN';
    booking.checkedInAt = nowIso;
    booking.updatedAt = nowIso;

    const lock = this.store.locks.find((l) => l.bookingId === booking.bookingId);
    if (lock) {
      lock.status = 'CHECKED_IN';
      lock.updatedAt = nowIso;
    }
    this.save();
    return { ok: true, booking, lock };
  }

  public checkOut(params: { uid: string; bookingId: string }) {
    const booking = this.store.bookings.find(
      (b) => b.bookingId === params.bookingId && b.guestUid === params.uid
    );
    if (!booking) return { ok: false, error: 'Reservation not found.' };
    if (booking.status !== 'CHECKED_IN') {
      return { ok: false, error: 'Only an active checked-in stay can be checked out.' };
    }

    const nowIso = new Date().toISOString();
    booking.status = 'COMPLETED';
    booking.checkedOutAt = nowIso;
    booking.updatedAt = nowIso;

    const lock = this.store.locks.find((l) => l.bookingId === booking.bookingId);
    if (lock) {
      lock.status = 'COMPLETED';
      lock.updatedAt = nowIso;
    }
    this.save();
    return { ok: true, booking, lock };
  }

  public cancelBooking(params: {
    uid: string;
    bookingId: string;
    economy: EconomyEngine;
    requestId?: string;
  }) {
    const reqKey = params.requestId ? String(params.requestId).trim() : '';
    if (reqKey && this.store.processedRequestIds[reqKey]) {
      return { ...this.store.processedRequestIds[reqKey].response, duplicate: true };
    }

    const booking = this.store.bookings.find(
      (b) => b.bookingId === params.bookingId && b.guestUid === params.uid
    );
    if (!booking) return { ok: false, error: 'Reservation not found.' };

    const policyEval = computeCancellationRefund(booking, getGameTodayIsoDate());
    if (!policyEval.eligible) {
      return { ok: false, error: policyEval.reason };
    }

    let creditRes: any = null;
    if (policyEval.refundMajor > 0) {
      creditRes = params.economy.creditMinor({
        uid: params.uid,
        currency: booking.currency,
        amountMinor: majorToMinor(policyEval.refundMajor),
        title: `Hotel Refund (${policyEval.refundPct}%): ${booking.hotelName}`,
        category: 'hotel',
        recipientOrSender: `${booking.hotelName} Reservations`,
        requestId: reqKey ? `${reqKey}_refund` : undefined,
      });
      if (!creditRes.ok) {
        return { ok: false, error: creditRes.error || 'Refund processing failed.' };
      }
    }

    const nowIso = new Date().toISOString();
    booking.status = 'CANCELLED';
    booking.cancelledAt = nowIso;
    booking.updatedAt = nowIso;
    booking.refundAmount = policyEval.refundMajor;

    const lock = this.store.locks.find((l) => l.bookingId === booking.bookingId);
    if (lock) {
      lock.status = 'CANCELLED';
      lock.updatedAt = nowIso;
    }

    const resp = {
      ok: true,
      booking,
      lock,
      refundMajor: policyEval.refundMajor,
      refundPct: policyEval.refundPct,
      account: creditRes?.account,
      receipt: creditRes?.receipt,
    };

    if (reqKey) {
      this.store.processedRequestIds[reqKey] = { createdAt: Date.now(), response: resp };
    }
    this.save();
    return resp;
  }
}

export const hotelEngine = new HotelEngine();
