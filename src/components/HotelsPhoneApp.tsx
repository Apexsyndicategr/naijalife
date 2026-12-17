/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  Compass,
  Filter,
  Loader2,
  MapPin,
  Navigation,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  CANADA_HOTEL_REGIONS,
  HOTEL_FACILITY_LABELS,
  HOTELS_BY_ID,
  HOTELS_CATALOG,
  NIGERIA_HOTEL_REGIONS,
  ROOM_TYPE_META,
} from '../data/hotelsCatalog';
import {
  bookHotelRoom,
  cancelHotelBooking,
  countAvailableRoomsForHotel,
  fetchGuestHotelBookings,
  fetchHotelRoomLocks,
  isRoomBookedForDates,
} from '../services/hotelService';
import {
  HotelBooking,
  HotelFacilityId,
  HotelListing,
  HotelRoomLock,
  HotelRoomType,
  HotelRoomUnit,
  UserProfile,
} from '../types/game';
import { parseMinorString, minorToMajorNumber } from '../utils/bigMoney';
import { formatCAD, formatNaira } from '../utils/formatNaira';
import {
  addDaysIso,
  calculateNights,
  computeCancellationRefund,
  describeCancellationPolicy,
  formatReadableHotelDate,
  getGameTodayIsoDate,
  getHotelStartingPrice,
  getRoomNightPrice,
} from '../utils/hotelDates';

interface HotelsPhoneAppProps {
  userProfile: UserProfile | null;
  moneyNGN: number;
  currentStateId: string;
  persistProfileUpdate: (next: UserProfile) => void;
  onShowToast: (msg: string) => void;
  onLogAction: (category: 'finance' | 'career' | 'lifestyle' | 'social', text: string) => void;
  onFlyToMapCoord?: (x: number, y: number, name: string) => void;
  triggerSound?: (type: 'coin' | 'alert' | 'stamp' | 'success') => void;
}

function formatHotelPrice(amount: number, currency: 'NGN' | 'CAD'): string {
  return currency === 'CAD' ? formatCAD(amount) : formatNaira(amount);
}

const HotelIllustration: React.FC<{ hotel: HotelListing; compact?: boolean }> = ({
  hotel,
  compact = false,
}) => {
  const hasPool = hotel.facilities.includes('pool');
  const hClass = compact ? 'h-24' : 'h-36';
  const starCount = hotel.starRating;
  const style = hotel.architecturalStyle;

  return (
    <div
      className={`relative w-full ${hClass} rounded-xl overflow-hidden border border-white/10 select-none`}
      style={{
        background: `linear-gradient(155deg, ${hotel.primaryColorHex} 0%, #090d16 70%, #020617 100%)`,
      }}
    >
      <svg
        viewBox="0 0 320 120"
        className="w-full h-full object-cover"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`sky_${hotel.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={hotel.primaryColorHex} stopOpacity="0.95" />
            <stop offset="100%" stopColor="#090d16" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`glow_${hotel.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={hotel.accentColorHex} stopOpacity="0.7" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        <rect width="320" height="120" fill={`url(#sky_${hotel.id})`} />
        {/* Moon & subtle skyline glow */}
        <circle cx="272" cy="24" r="11" fill={hotel.accentColorHex} fillOpacity="0.24" />
        <circle cx="272" cy="24" r="6" fill="#fef3c7" fillOpacity="0.65" />
        <rect x="0" y="96" width="320" height="24" fill="#0f172a" />
        <line x1="0" y1="96" x2="320" y2="96" stroke={hotel.accentColorHex} strokeOpacity="0.4" strokeWidth="1" />

        {/* Architectural silhouette per style */}
        {style === 'palace_crown' && (
          <g>
            <rect x="52" y="34" width="216" height="62" rx="3" fill="#1e293b" stroke={hotel.accentColorHex} strokeOpacity="0.5" />
            <rect x="92" y="18" width="136" height="78" rx="4" fill="#0f172a" stroke={hotel.accentColorHex} strokeWidth="1.2" />
            <path d="M128 18 Q160 2 192 18 Z" fill={hotel.accentColorHex} fillOpacity="0.85" />
            <rect x="132" y="76" width="56" height="20" fill={hotel.accentColorHex} fillOpacity="0.32" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={i}
                x={102 + i * 20}
                y={28}
                width="12"
                height="40"
                rx="1"
                fill="#fde68a"
                fillOpacity={0.22 + (i % 2) * 0.25}
              />
            ))}
          </g>
        )}

        {style === 'glass_tower' && (
          <g>
            <rect x="88" y="14" width="84" height="82" rx="2" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.7" />
            <rect x="172" y="32" width="60" height="64" rx="2" fill="#1e293b" stroke="#38bdf8" strokeOpacity="0.4" />
            <rect x="94" y="10" width="72" height="4" fill={hotel.accentColorHex} />
            {[0, 1, 2, 3, 4].map((row) => (
              <line
                key={row}
                x1="92"
                y1={24 + row * 13}
                x2="168"
                y2={24 + row * 13}
                stroke="#7dd3fc"
                strokeOpacity="0.4"
                strokeWidth="2"
              />
            ))}
          </g>
        )}

        {style === 'coastal_resort' && (
          <g>
            <rect x="48" y="42" width="96" height="54" rx="4" fill="#134e4a" stroke={hotel.accentColorHex} strokeOpacity="0.5" />
            <rect x="176" y="42" width="96" height="54" rx="4" fill="#134e4a" stroke={hotel.accentColorHex} strokeOpacity="0.5" />
            <rect x="132" y="28" width="56" height="68" rx="4" fill="#064e3b" stroke={hotel.accentColorHex} />
            <polygon points="128,28 160,12 192,28" fill={hotel.accentColorHex} fillOpacity="0.9" />
          </g>
        )}

        {style === 'alpine_lodge' && (
          <g>
            <polygon points="30,96 76,34 122,96" fill="#1e293b" opacity="0.55" />
            <polygon points="200,96 248,30 296,96" fill="#1e293b" opacity="0.55" />
            <rect x="86" y="44" width="148" height="52" fill="#27272a" stroke="#f97316" strokeOpacity="0.6" />
            <polygon points="76,44 160,14 244,44" fill="#7c2d12" stroke={hotel.accentColorHex} />
            <rect x="142" y="64" width="36" height="32" fill="#fb923c" fillOpacity="0.45" />
          </g>
        )}

        {(style === 'boutique_villa' || style === 'urban_inn') && (
          <g>
            <rect x="68" y="40" width="184" height="56" rx="3" fill="#1e293b" stroke={hotel.accentColorHex} strokeOpacity="0.55" />
            <rect x="64" y="34" width="192" height="7" rx="2" fill={hotel.accentColorHex} fillOpacity="0.85" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={i}
                x={82 + i * 27}
                y={50}
                width="16"
                height="20"
                rx="2"
                fill="#fef08a"
                fillOpacity={0.3 + (i % 2) * 0.3}
              />
            ))}
          </g>
        )}

        {/* Pool shimmer for resorts/luxury */}
        {hasPool && (
          <g>
            <rect x="44" y="102" width="110" height="10" rx="5" fill="#0ea5e9" fillOpacity="0.7" />
            <rect x="52" y="104" width="94" height="2" rx="1" fill="#bae6fd" fillOpacity="0.8" />
          </g>
        )}
      </svg>

      {/* Subtle corner metadata pills inside header art */}
      <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/65 px-2 py-0.5 rounded-md border border-white/10">
        {Array.from({ length: starCount }).map((_, idx) => (
          <Star key={idx} className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
        ))}
        <span className="text-[9px] font-bold text-amber-200 ml-0.5 uppercase">
          {hotel.category.replace('_', ' ')}
        </span>
      </div>

      <div className="absolute top-2 right-2 bg-black/70 px-2 py-0.5 rounded-md border border-emerald-400/30 text-[9px] font-bold text-emerald-300">
        {hotel.country === 'canada' ? '🇨🇦 CAD' : '🇳🇬 NGN'}
      </div>
    </div>
  );
};

export const HotelsPhoneApp: React.FC<HotelsPhoneAppProps> = ({
  userProfile,
  moneyNGN,
  currentStateId,
  persistProfileUpdate,
  onShowToast,
  onLogAction,
  onFlyToMapCoord,
  triggerSound,
}) => {
  const todayIso = useMemo(() => getGameTodayIsoDate(), []);
  const defaultCheckOutIso = useMemo(() => addDaysIso(todayIso, 2), [todayIso]);

  const [activeTab, setActiveTab] = useState<'explore' | 'bookings'>('explore');
  const [selectedHotelId, setSelectedHotelId] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<'all' | 'nigeria' | 'canada'>(
    currentStateId === 'canada' ? 'canada' : 'all'
  );
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [minStars, setMinStars] = useState<number>(0);
  const [roomTypeFilter, setRoomTypeFilter] = useState<HotelRoomType | 'all'>('all');
  const [maxPriceFilter, setMaxPriceFilter] = useState<string>('');
  const [facilityFilters, setFacilityFilters] = useState<HotelFacilityId[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  // Dates for browsing & booking
  const [checkInDate, setCheckInDate] = useState<string>(todayIso);
  const [checkOutDate, setCheckOutDate] = useState<string>(defaultCheckOutIso);

  // Locks & Bookings state
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [hotelLocks, setHotelLocks] = useState<HotelRoomLock[]>([]);
  const [loadingLocks, setLoadingLocks] = useState(false);
  const [bookings, setBookings] = useState<HotelBooking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmCancelBookingId, setConfirmCancelBookingId] = useState<string | null>(null);

  const bankNgnBalance = minorToMajorNumber(
    parseMinorString(userProfile?.ngnKobo, moneyNGN || userProfile?.bankNaira || 0)
  );
  const bankCadBalance = minorToMajorNumber(
    parseMinorString(userProfile?.cadCents, userProfile?.bankCAD || 0)
  );

  const nights = useMemo(
    () => calculateNights(checkInDate, checkOutDate),
    [checkInDate, checkOutDate]
  );

  const refreshBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const list = await fetchGuestHotelBookings(userProfile);
      setBookings(list);
    } finally {
      setLoadingBookings(false);
    }
  }, [userProfile]);

  useEffect(() => {
    refreshBookings();
  }, [refreshBookings]);

  const selectedHotel = useMemo(
    () => (selectedHotelId ? HOTELS_BY_ID[selectedHotelId] || null : null),
    [selectedHotelId]
  );

  const loadLocksForSelectedHotel = useCallback(async (hotelId: string) => {
    setLoadingLocks(true);
    try {
      const locks = await fetchHotelRoomLocks(hotelId);
      setHotelLocks(locks);
    } finally {
      setLoadingLocks(false);
    }
  }, []);

  useEffect(() => {
    if (selectedHotel) {
      loadLocksForSelectedHotel(selectedHotel.id);
      setSelectedRoomId((prev) =>
        selectedHotel.rooms.some((r) => r.roomId === prev)
          ? prev
          : selectedHotel.rooms[0]?.roomId || ''
      );
    }
  }, [selectedHotel, loadLocksForSelectedHotel]);

  const regionOptions = useMemo(() => {
    if (countryFilter === 'nigeria') return NIGERIA_HOTEL_REGIONS;
    if (countryFilter === 'canada') return CANADA_HOTEL_REGIONS;
    return [
      ...NIGERIA_HOTEL_REGIONS.map((r) => ({ id: r.id, name: `${r.name} (NG)` })),
      ...CANADA_HOTEL_REGIONS.map((r) => ({ id: r.id, name: `${r.name} (CA)` })),
    ];
  }, [countryFilter]);

  const recommendedHotels = useMemo(() => {
    const normalizedState =
      currentStateId === 'abuja' || currentStateId === 'fct_abuja' ? 'fct' : currentStateId;
    const localFeatured = HOTELS_CATALOG.filter((h) =>
      normalizedState === 'canada'
        ? h.country === 'canada' && h.featured
        : h.regionId === normalizedState
    );
    const globalFeatured = HOTELS_CATALOG.filter((h) => h.featured);
    const merged: HotelListing[] = [];
    const seen = new Set<string>();
    for (const h of [...localFeatured, ...globalFeatured]) {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        merged.push(h);
      }
      if (merged.length >= 10) break;
    }
    return merged;
  }, [currentStateId]);

  const filteredHotels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxPriceNum = Number(maxPriceFilter);
    const hasPriceCap = Number.isFinite(maxPriceNum) && maxPriceNum > 0;

    return HOTELS_CATALOG.filter((h) => {
      if (countryFilter !== 'all' && h.country !== countryFilter) return false;
      if (regionFilter !== 'all' && h.regionId !== regionFilter) return false;
      if (minStars > 0 && h.starRating < minStars) return false;
      if (
        roomTypeFilter !== 'all' &&
        !h.rooms.some((r) => r.roomType === roomTypeFilter)
      ) {
        return false;
      }
      if (hasPriceCap && getHotelStartingPrice(h) > maxPriceNum) return false;
      if (
        facilityFilters.length > 0 &&
        !facilityFilters.every((f) => h.facilities.includes(f))
      ) {
        return false;
      }
      if (q) {
        const hay = `${h.name} ${h.shortName} ${h.city} ${h.regionName} ${h.district}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    searchQuery,
    countryFilter,
    regionFilter,
    minStars,
    roomTypeFilter,
    maxPriceFilter,
    facilityFilters,
  ]);

  const handleToggleFacilityFilter = (fac: HotelFacilityId) => {
    setFacilityFilters((prev) =>
      prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]
    );
  };

  const handleDateChange = (kind: 'in' | 'out', value: string) => {
    if (kind === 'in') {
      const clampedIn = value < todayIso ? todayIso : value;
      setCheckInDate(clampedIn);
      if (checkOutDate <= clampedIn) {
        setCheckOutDate(addDaysIso(clampedIn, 1));
      }
    } else {
      if (value <= checkInDate) {
        setCheckOutDate(addDaysIso(checkInDate, 1));
      } else {
        setCheckOutDate(value);
      }
    }
  };

  const applyAccountMutationToProfile = (account: any) => {
    if (!userProfile || !account) return;
    persistProfileUpdate({
      ...userProfile,
      ngnKobo: account.ngnKobo ?? userProfile.ngnKobo,
      cadCents: account.cadCents ?? userProfile.cadCents,
      bankNaira:
        typeof account.bankNaira === 'number'
          ? account.bankNaira
          : typeof account.ngnMajor === 'number'
          ? account.ngnMajor
          : userProfile.bankNaira,
      cashNaira: 0,
      bankCAD:
        typeof account.bankCAD === 'number'
          ? account.bankCAD
          : typeof account.cadMajor === 'number'
          ? account.cadMajor
          : userProfile.bankCAD,
      receipts: Array.isArray(account.receipts) ? account.receipts : userProfile.receipts,
    });
  };

  const handleConfirmBooking = async () => {
    if (!selectedHotel || submitting) return;
    const room: HotelRoomUnit | undefined = selectedHotel.rooms.find(
      (r) => r.roomId === selectedRoomId
    );
    if (!room) {
      onShowToast('Please choose an available hotel room first.');
      triggerSound?.('alert');
      return;
    }
    if (nights < 1 || nights > 60) {
      onShowToast('Please select a valid check-in and check-out date range (1–60 nights).');
      triggerSound?.('alert');
      return;
    }
    if (isRoomBookedForDates(hotelLocks, room.roomId, checkInDate, checkOutDate)) {
      onShowToast(`Room ${room.roomNumber} is already booked for those dates!`);
      triggerSound?.('alert');
      return;
    }

    const nightlyRate = getRoomNightPrice(room, selectedHotel.currency);
    const totalCost = Math.round(nightlyRate * nights * 100) / 100;
    const availableBalance =
      selectedHotel.currency === 'CAD' ? bankCadBalance : bankNgnBalance;
    if (availableBalance < totalCost) {
      onShowToast(
        `Insufficient ${selectedHotel.currency} bank balance! Needs ${formatHotelPrice(
          totalCost,
          selectedHotel.currency
        )}.`
      );
      triggerSound?.('alert');
      return;
    }

    setSubmitting(true);
    try {
      const res = await bookHotelRoom(userProfile, {
        hotelId: selectedHotel.id,
        roomId: room.roomId,
        checkInDate,
        checkOutDate,
      });

      if (!res.ok || !res.booking) {
        onShowToast(res.error || 'Reservation could not be completed.');
        triggerSound?.('alert');
        return;
      }

      if (res.account) {
        applyAccountMutationToProfile(res.account);
      }

      await Promise.all([
        loadLocksForSelectedHotel(selectedHotel.id),
        refreshBookings(),
      ]);

      onLogAction(
        'lifestyle',
        `Booked Room ${room.roomNumber} (${room.label}) at ${selectedHotel.name} (${nights} nights) for ${formatHotelPrice(
          totalCost,
          selectedHotel.currency
        )}`
      );
      onShowToast(
        `🏨 Confirmed! Room ${room.roomNumber} at ${selectedHotel.shortName} booked for ${nights} night(s).`
      );
      triggerSound?.('coin');
      setSelectedHotelId(null);
      setActiveTab('bookings');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelBooking = async (booking: HotelBooking) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await cancelHotelBooking(userProfile, booking);
      if (!res.ok) {
        onShowToast(res.error || 'Unable to cancel booking.');
        triggerSound?.('alert');
        return;
      }
      if (res.account) {
        applyAccountMutationToProfile(res.account);
      }
      setConfirmCancelBookingId(null);
      await refreshBookings();
      onLogAction(
        'finance',
        `Cancelled stay at ${booking.hotelName} · Refunded ${formatHotelPrice(
          res.refundMajor || 0,
          booking.currency
        )} (${res.refundPct || 0}%)`
      );
      onShowToast(
        `Booking cancelled. ${formatHotelPrice(
          res.refundMajor || 0,
          booking.currency
        )} refunded to your Bank balance.`
      );
      triggerSound?.('success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocateHotel = (hotel: HotelListing) => {
    const normalizedCurrent =
      currentStateId === 'abuja' || currentStateId === 'fct_abuja' ? 'fct' : currentStateId;
    const isSameMap =
      (hotel.country === 'canada' && normalizedCurrent === 'canada') ||
      (hotel.country === 'nigeria' && hotel.regionId === normalizedCurrent);

    if (!isSameMap) {
      onShowToast(
        `${hotel.shortName} is located in ${hotel.regionName}. Fly or ride to ${hotel.regionName} first to walk inside!`
      );
      triggerSound?.('alert');
      return;
    }

    if (onFlyToMapCoord) {
      onFlyToMapCoord(hotel.mapX, hotel.mapY, hotel.name);
      triggerSound?.('success');
    }
  };

  const activeBookingsCount = bookings.filter(
    (b) => b.status === 'UPCOMING' || b.status === 'CHECKED_IN'
  ).length;

  // ============================================================================
  // HOTEL DETAIL & ROOM BOOKING SHEET
  // ============================================================================
  if (selectedHotel) {
    const selectedRoom =
      selectedHotel.rooms.find((r) => r.roomId === selectedRoomId) ||
      selectedHotel.rooms[0];
    const selectedRoomConflict = selectedRoom
      ? isRoomBookedForDates(hotelLocks, selectedRoom.roomId, checkInDate, checkOutDate)
      : null;
    const availableCount = countAvailableRoomsForHotel(
      selectedHotel,
      hotelLocks,
      checkInDate,
      checkOutDate
    );
    const totalCostMajor =
      selectedRoom && nights > 0
        ? Math.round(getRoomNightPrice(selectedRoom, selectedHotel.currency) * nights * 100) / 100
        : 0;
    const activeBalance =
      selectedHotel.currency === 'CAD' ? bankCadBalance : bankNgnBalance;
    const hasEnoughFunds = activeBalance >= totalCostMajor;

    return (
      <div className="space-y-4">
        {/* Top Back Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedHotelId(null)}
            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer flex items-center gap-1"
          >
            ← All Hotels
          </button>
          <button
            type="button"
            onClick={() => handleLocateHotel(selectedHotel)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 cursor-pointer flex items-center gap-1"
          >
            <Navigation className="w-3 h-3" /> Locate on 3D Map
          </button>
        </div>

        <HotelIllustration hotel={selectedHotel} />

        {/* Hotel Summary Card */}
        <div className="rounded-xl bg-zinc-900/90 border border-white/10 p-3.5 space-y-2.5">
          <div>
            <h3 className="text-sm font-black text-white leading-snug">
              {selectedHotel.name}
            </h3>
            <p className="text-[11px] text-zinc-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
              {selectedHotel.district}, {selectedHotel.city} · {selectedHotel.regionName}
            </p>
          </div>

          <p className="text-[11px] text-zinc-300 leading-relaxed">
            {selectedHotel.description}
          </p>

          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="bg-black/40 rounded-lg p-2 border border-white/5">
              <span className="text-zinc-400 block">Check-in / Check-out</span>
              <span className="text-white font-bold tabular-nums">
                {selectedHotel.checkInTime} / {selectedHotel.checkOutTime}
              </span>
            </div>
            <div className="bg-black/40 rounded-lg p-2 border border-white/5">
              <span className="text-zinc-400 block">Management</span>
              <span className="text-emerald-300 font-bold truncate block">
                {selectedHotel.shortName} Hospitality (NPC)
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[10px] text-amber-200">
            <span className="font-bold">Cancellation Policy: </span>
            {describeCancellationPolicy(selectedHotel.cancellationPolicy)}
          </div>

          {/* Facilities Grid */}
          <div>
            <span className="text-[10px] uppercase tracking-wider font-bold text-zinc-400 block mb-1.5">
              Included Facilities
            </span>
            <div className="flex flex-wrap gap-1.5">
              {selectedHotel.facilities.map((fac) => {
                const info = HOTEL_FACILITY_LABELS[fac];
                return (
                  <span
                    key={fac}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-800 border border-white/10 text-[10px] text-zinc-200"
                  >
                    <span>{info.emoji}</span>
                    <span>{info.short}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Date Picker */}
        <div className="rounded-xl bg-zinc-900/90 border border-white/10 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              Stay Dates
            </span>
            <span className="text-[11px] font-bold text-emerald-300 tabular-nums">
              {nights} night{nights === 1 ? '' : 's'} · {availableCount}/{selectedHotel.rooms.length} rooms open
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-zinc-400 block mb-1">Check-In</span>
              <input
                type="date"
                min={todayIso}
                value={checkInDate}
                onChange={(e) => handleDateChange('in', e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white tabular-nums focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-zinc-400 block mb-1">Check-Out</span>
              <input
                type="date"
                min={addDaysIso(checkInDate, 1)}
                value={checkOutDate}
                onChange={(e) => handleDateChange('out', e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white tabular-nums focus:outline-none focus:border-emerald-400"
              />
            </label>
          </div>
        </div>

        {/* Room Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <BedDouble className="w-3.5 h-3.5 text-amber-400" />
              Select Room Unit
            </span>
            {loadingLocks && (
              <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Checking availability
              </span>
            )}
          </div>

          <div className="space-y-2">
            {selectedHotel.rooms.map((room) => {
              const conflict = isRoomBookedForDates(
                hotelLocks,
                room.roomId,
                checkInDate,
                checkOutDate
              );
              const isSelected = selectedRoom?.roomId === room.roomId;
              return (
                <button
                  key={room.roomId}
                  type="button"
                  disabled={Boolean(conflict)}
                  onClick={() => setSelectedRoomId(room.roomId)}
                  className={`w-full text-left rounded-xl p-3 border transition-all ${
                    conflict
                      ? 'bg-zinc-950/60 border-red-500/20 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-emerald-950/45 border-emerald-400 ring-1 ring-emerald-400/50 cursor-pointer'
                      : 'bg-zinc-900/80 border-white/10 hover:border-white/25 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-bold text-amber-300">
                          Rm {room.roomNumber}
                        </span>
                        <span className="text-xs font-bold text-white">
                          {room.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {room.bedConfig} · {room.sizeSqm}m² · Up to {room.maxGuests} guest
                        {room.maxGuests > 1 ? 's' : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-black text-emerald-300 tabular-nums">
                        {formatHotelPrice(getRoomNightPrice(room, selectedHotel.currency), selectedHotel.currency)}
                      </div>
                      <div className="text-[9px] text-zinc-400">per night</div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-zinc-300 truncate">
                      {room.perks.slice(0, 2).join(' · ')}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                        conflict
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {conflict ? `Booked (${conflict.checkInDate})` : 'Available'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Payment Summary & Bank App Checkout */}
        <div className="rounded-xl bg-zinc-900 border border-emerald-500/35 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-300">
            <span>Bank App ({selectedHotel.currency}) Balance</span>
            <span
              className={`font-bold tabular-nums ${
                hasEnoughFunds ? 'text-emerald-300' : 'text-red-400'
              }`}
            >
              {formatHotelPrice(activeBalance, selectedHotel.currency)}
            </span>
          </div>

          {selectedRoom && (
            <>
              <div className="flex items-center justify-between text-[11px] text-zinc-300">
                <span>
                  Rm {selectedRoom.roomNumber} × {nights} night{nights === 1 ? '' : 's'}
                </span>
                <span className="font-bold text-white tabular-nums">
                  {formatHotelPrice(totalCostMajor, selectedHotel.currency)}
                </span>
              </div>
              <div className="border-t border-white/10 pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-white">Total Due</span>
                <span className="text-sm font-black text-amber-300 tabular-nums">
                  {formatHotelPrice(totalCostMajor, selectedHotel.currency)}
                </span>
              </div>
            </>
          )}

          <button
            type="button"
            disabled={
              submitting ||
              !selectedRoom ||
              Boolean(selectedRoomConflict) ||
              nights < 1 ||
              !hasEnoughFunds
            }
            onClick={handleConfirmBooking}
            className="w-full py-2.5 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white cursor-pointer transition-colors flex items-center justify-center gap-1.5"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Processing Bank Payment...
              </>
            ) : !hasEnoughFunds ? (
              `Insufficient ${selectedHotel.currency} Balance`
            ) : selectedRoomConflict ? (
              'Selected Room Unavailable'
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" /> Pay from Bank &amp; Book Room
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // MAIN HOTELS APP VIEW (EXPLORE & MY BOOKINGS)
  // ============================================================================
  return (
    <div className="space-y-3.5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-zinc-900 to-slate-950 border border-emerald-500/30 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-amber-400" />
              Naija Life Hotels
            </h2>
            <p className="text-[10px] text-zinc-300 mt-0.5">
              {HOTELS_CATALOG.length} NPC-operated hotels across Nigeria &amp; Canada
            </p>
          </div>
          <div className="text-right text-[10px] tabular-nums">
            <div className="text-emerald-300 font-bold">{formatNaira(bankNgnBalance)}</div>
            <div className="text-sky-300 font-bold">{formatCAD(bankCadBalance)}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-1.5 mt-3">
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              activeTab === 'explore'
                ? 'bg-emerald-600 text-white'
                : 'bg-black/40 text-zinc-300 hover:bg-black/60'
            }`}
          >
            Explore Stays
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'bookings'
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-black/40 text-zinc-300 hover:bg-black/60'
            }`}
          >
            <span>My Bookings</span>
            {activeBookingsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px] font-black tabular-nums">
                {activeBookingsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'explore' ? (
        <div className="space-y-3.5">
          {/* Search Bar + Filter Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="City, state, province or hotel name..."
                className="w-full rounded-xl bg-zinc-900 border border-white/15 pl-8 pr-7 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((p) => !p)}
              className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer flex items-center gap-1 ${
                showFilters || minStars > 0 || roomTypeFilter !== 'all' || facilityFilters.length > 0 || regionFilter !== 'all'
                  ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-200'
                  : 'bg-zinc-900 border-white/15 text-zinc-300'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Filters
            </button>
          </div>

          {/* Expandable Filters Panel */}
          {showFilters && (
            <div className="rounded-xl bg-zinc-900/95 border border-white/15 p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] text-zinc-400 block mb-1">Country</span>
                  <select
                    value={countryFilter}
                    onChange={(e) => {
                      setCountryFilter(e.target.value as 'all' | 'nigeria' | 'canada');
                      setRegionFilter('all');
                    }}
                    className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="all">All Countries</option>
                    <option value="nigeria">Nigeria (₦ NGN)</option>
                    <option value="canada">Canada (C$ CAD)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] text-zinc-400 block mb-1">State / Province</span>
                  <select
                    value={regionFilter}
                    onChange={(e) => setRegionFilter(e.target.value)}
                    className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="all">All Regions</option>
                    {regionOptions.map((reg) => (
                      <option key={reg.id} value={reg.id}>
                        {reg.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] text-zinc-400 block mb-1">Star Rating</span>
                  <select
                    value={minStars}
                    onChange={(e) => setMinStars(Number(e.target.value))}
                    className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value={0}>Any Rating</option>
                    <option value={3}>3★ &amp; Up</option>
                    <option value={4}>4★ &amp; Up</option>
                    <option value={5}>5★ Luxury Only</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] text-zinc-400 block mb-1">Room Type</span>
                  <select
                    value={roomTypeFilter}
                    onChange={(e) => setRoomTypeFilter(e.target.value as HotelRoomType | 'all')}
                    className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="all">Any Room</option>
                    {(Object.keys(ROOM_TYPE_META) as HotelRoomType[]).map((rt) => (
                      <option key={rt} value={rt}>
                        {ROOM_TYPE_META[rt].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] text-zinc-400 block mb-1">
                  Max Starting Nightly Rate ({countryFilter === 'canada' ? 'CAD' : 'Major Units'})
                </span>
                <input
                  type="number"
                  min={0}
                  value={maxPriceFilter}
                  onChange={(e) => setMaxPriceFilter(e.target.value)}
                  placeholder="No price limit"
                  className="w-full rounded-lg bg-zinc-950 border border-white/15 px-2 py-1.5 text-[11px] text-white tabular-nums"
                />
              </label>

              <div>
                <span className="text-[10px] text-zinc-400 block mb-1">Required Facilities</span>
                <div className="flex flex-wrap gap-1.5">
                  {(['pool', 'gym', 'spa', 'restaurant', 'wifi', 'business_center', 'airport_shuttle'] as HotelFacilityId[]).map(
                    (fac) => {
                      const active = facilityFilters.includes(fac);
                      return (
                        <button
                          key={fac}
                          type="button"
                          onClick={() => handleToggleFacilityFilter(fac)}
                          className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer border ${
                            active
                              ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                              : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {HOTEL_FACILITY_LABELS[fac].emoji} {HOTEL_FACILITY_LABELS[fac].short}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCountryFilter('all');
                    setRegionFilter('all');
                    setMinStars(0);
                    setRoomTypeFilter('all');
                    setMaxPriceFilter('');
                    setFacilityFilters([]);
                  }}
                  className="text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            </div>
          )}

          {/* Recommended Showcase (when not filtering) */}
          {!searchQuery &&
            regionFilter === 'all' &&
            minStars === 0 &&
            roomTypeFilter === 'all' &&
            facilityFilters.length === 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Recommended Stays
                  </span>
                  <span className="text-[10px] text-zinc-400">Nearby &amp; Flagships</span>
                </div>

                <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none [&::-webkit-scrollbar]:hidden">
                  {recommendedHotels.map((hotel) => (
                    <button
                      key={`rec_${hotel.id}`}
                      type="button"
                      onClick={() => setSelectedHotelId(hotel.id)}
                      className="min-w-[205px] max-w-[205px] rounded-xl bg-zinc-900 border border-white/10 hover:border-amber-400/50 p-2 text-left cursor-pointer shrink-0 transition-colors"
                    >
                      <HotelIllustration hotel={hotel} compact />
                      <div className="mt-2">
                        <div className="text-xs font-bold text-white truncate">
                          {hotel.shortName}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {hotel.city} · {hotel.regionName}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="text-[11px] font-black text-emerald-300 tabular-nums">
                            {formatHotelPrice(getHotelStartingPrice(hotel), hotel.currency)}
                            <span className="text-[9px] text-zinc-400 font-normal">/night</span>
                          </span>
                          <span className="text-[9px] font-bold text-amber-300">
                            {hotel.rooms.length} rooms
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Directory Results */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-emerald-400" />
                Directory ({filteredHotels.length})
              </span>
              <span className="text-[10px] text-zinc-500">Tap hotel to view rooms</span>
            </div>

            {filteredHotels.length === 0 ? (
              <div className="rounded-xl bg-zinc-900 border border-white/10 p-6 text-center space-y-2">
                <p className="text-xs font-bold text-zinc-300">
                  No hotels match your current search filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCountryFilter('all');
                    setRegionFilter('all');
                    setMinStars(0);
                    setRoomTypeFilter('all');
                    setMaxPriceFilter('');
                    setFacilityFilters([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-bold text-white cursor-pointer"
                >
                  Show All {HOTELS_CATALOG.length} Hotels
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredHotels.slice(0, 45).map((hotel) => (
                  <div
                    key={hotel.id}
                    onClick={() => setSelectedHotelId(hotel.id)}
                    className="rounded-xl bg-zinc-900/90 border border-white/10 hover:border-emerald-400/50 p-3 cursor-pointer transition-all space-y-2"
                  >
                    <HotelIllustration hotel={hotel} compact />
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-xs font-black text-white truncate">
                          {hotel.name}
                        </h4>
                        <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                          {hotel.district}, {hotel.city} · {hotel.regionName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black text-emerald-300 tabular-nums">
                          From {formatHotelPrice(getHotelStartingPrice(hotel), hotel.currency)}
                        </div>
                        <div className="text-[9px] text-zinc-400">per night</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
                      <div className="flex flex-wrap gap-1">
                        {hotel.facilities.slice(0, 4).map((f) => (
                          <span
                            key={f}
                            className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-zinc-300"
                          >
                            {HOTEL_FACILITY_LABELS[f].emoji} {HOTEL_FACILITY_LABELS[f].short}
                          </span>
                        ))}
                      </div>
                      <span className="text-[10px] font-bold text-amber-300 shrink-0">
                        {hotel.rooms.length} Rooms →
                      </span>
                    </div>
                  </div>
                ))}
                {filteredHotels.length > 45 && (
                  <p className="text-center text-[10px] text-zinc-400 py-1">
                    Showing first 45 of {filteredHotels.length} hotels. Narrow by State, Province or City!
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* MY BOOKINGS TAB */
        <div className="space-y-2.5">
          {loadingBookings ? (
            <div className="rounded-xl bg-zinc-900 border border-white/10 p-6 flex items-center justify-center gap-2 text-xs text-zinc-300">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              Loading your hotel bookings...
            </div>
          ) : bookings.length === 0 ? (
            <div className="rounded-xl bg-zinc-900 border border-white/10 p-6 text-center space-y-2">
              <BedDouble className="w-8 h-8 text-zinc-500 mx-auto" />
              <div className="text-xs font-bold text-white">No Hotel Bookings Yet</div>
              <p className="text-[11px] text-zinc-400">
                Reserve a room at any Nigeria or Canada hotel using your Bank balance, then walk through its physical doors to check in at Reception.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('explore')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-bold text-white cursor-pointer"
              >
                Browse Hotels
              </button>
            </div>
          ) : (
            bookings.map((bk) => {
              const hotel = HOTELS_BY_ID[bk.hotelId];
              const regionLabel = hotel?.regionName || bk.regionId.toUpperCase();
              const cancelEval = computeCancellationRefund(bk, todayIso);
              const isConfirmingCancel = confirmCancelBookingId === bk.bookingId;

              const statusColor =
                bk.status === 'CHECKED_IN'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : bk.status === 'UPCOMING'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : bk.status === 'COMPLETED'
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-zinc-700/40 text-zinc-400 border-white/10';

              return (
                <div
                  key={bk.bookingId}
                  className="rounded-xl bg-zinc-900/95 border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">
                        {bk.hotelName}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {bk.city}, {regionLabel} · Room {bk.roomNumber} ({bk.roomLabel})
                      </div>
                    </div>
                    <span
                      className={`text-[9px] font-black px-2 py-0.5 rounded-md border shrink-0 ${statusColor}`}
                    >
                      {bk.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px] bg-black/40 rounded-lg p-2 border border-white/5">
                    <div>
                      <span className="text-zinc-400 block">Stay Dates</span>
                      <span className="text-white font-bold tabular-nums">
                        {formatReadableHotelDate(bk.checkInDate)} → {formatReadableHotelDate(bk.checkOutDate)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-zinc-400 block">Total ({bk.nights}n)</span>
                      <span className="text-emerald-300 font-black tabular-nums">
                        {formatHotelPrice(bk.totalCost, bk.currency)}
                      </span>
                    </div>
                  </div>

                  {bk.status === 'UPCOMING' && (
                    <div className="text-[10px] text-zinc-300 flex items-center gap-1.5">
                      <Users className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>
                        Visit the hotel lobby in <strong className="text-white">{regionLabel}</strong> &amp; speak to Reception to check in.
                      </span>
                    </div>
                  )}

                  {bk.status === 'CANCELLED' && typeof bk.refundAmount === 'number' && bk.refundAmount > 0 && (
                    <div className="text-[10px] text-zinc-400">
                      Cancelled · Refunded {formatHotelPrice(bk.refundAmount, bk.currency)}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {hotel && (bk.status === 'UPCOMING' || bk.status === 'CHECKED_IN') && (
                      <button
                        type="button"
                        onClick={() => handleLocateHotel(hotel)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-[11px] font-bold text-emerald-200 cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Navigation className="w-3 h-3" /> Go to Hotel
                      </button>
                    )}

                    {bk.status === 'UPCOMING' && cancelEval.eligible && !isConfirmingCancel && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelBookingId(bk.bookingId)}
                        className="py-1.5 px-2.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/35 text-[11px] font-bold text-red-300 cursor-pointer"
                      >
                        Cancel Stay
                      </button>
                    )}
                  </div>

                  {isConfirmingCancel && (
                    <div className="rounded-lg bg-red-950/50 border border-red-500/40 p-2.5 space-y-2">
                      <div className="flex items-start gap-1.5 text-[10px] text-red-200">
                        <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                        <span>
                          {cancelEval.reason} Refund:{' '}
                          <strong className="text-white tabular-nums">
                            {formatHotelPrice(cancelEval.refundMajor, bk.currency)}
                          </strong>
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleConfirmCancelBooking(bk)}
                          className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {submitting ? 'Cancelling...' : 'Confirm Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmCancelBookingId(null)}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-zinc-200 cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
