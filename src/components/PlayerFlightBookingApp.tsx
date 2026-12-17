/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Plane,
  RefreshCw,
  Search,
  Star,
  Ticket,
  Users,
} from 'lucide-react';
import {
  AirlineCompany,
  CabinClassId,
  FlightBooking,
  FlightSchedule,
  UserProfile,
} from '../types/game';
import { CABIN_META, DESTINATIONS_REGION_LIST } from '../data/airlineCatalog';
import { NIGERIA_36_STATES_ALPHABETICAL } from '../data/stateLocationsData';
import { CANADA_STATE_DATA } from '../data/canadaLocations150';
import {
  advancePlayerFlightBookingStage,
  bookPlayerAirlineTicket,
  fetchMyFlightBookings,
  fetchPublicAirlineWorld,
  PublicAirlineWorldSnapshot,
  submitPlayerAirlineReview,
} from '../services/airlineService';
import { formatCAD, formatNaira } from '../utils/formatNaira';

export interface PlayerFlightBookingAppProps {
  userProfile: UserProfile;
  currentStateId: string;
  moneyNGN: number;
  moneyCAD: number;
  hasCanadaVisa: boolean;
  hasPrivateJet?: boolean;
  privateJetName?: string;
  onUpdateUserProfile: (updated: UserProfile) => void;
  onBoardFlight: (params: {
    destState: any;
    fareAlreadyPaid: number;
    airlineName: string;
    aircraftModel: string;
    booking?: FlightBooking;
  }) => void;
  onCharterPrivateJet?: (destState: any, fuelFeeNGN: number, jetName: string) => void;
  onOpenMyAirline?: () => void;
  onShowToast: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

export const PlayerFlightBookingApp: React.FC<PlayerFlightBookingAppProps> = ({
  userProfile,
  currentStateId,
  moneyNGN,
  moneyCAD,
  hasCanadaVisa,
  hasPrivateJet = false,
  privateJetName = 'Private Executive Jet',
  onUpdateUserProfile,
  onBoardFlight,
  onCharterPrivateJet,
  onOpenMyAirline,
  onShowToast,
  triggerSound,
}) => {
  const [tab, setTab] = useState<'book' | 'tickets' | 'directory'>('book');
  const [world, setWorld] = useState<PublicAirlineWorldSnapshot>({
    airlines: [],
    airports: [],
    aircraft: [],
    routes: [],
    flights: [],
  });
  const [myBookings, setMyBookings] = useState<FlightBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [corridorFilter, setCorridorFilter] = useState<'all' | 'domestic' | 'international'>('all');
  const [destFilter, setDestFilter] = useState<string>('all');
  const [selectedCabinByFlight, setSelectedCabinByFlight] = useState<Record<string, CabinClassId>>({});
  const [reviewDraftByBooking, setReviewDraftByBooking] = useState<Record<string, { rating: number; comment: string }>>({});
  const [privateDestId, setPrivateDestId] = useState<string>(currentStateId === 'canada' ? 'lagos' : 'fct');

  const refreshData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [w, b] = await Promise.all([
        fetchPublicAirlineWorld(false),
        fetchMyFlightBookings(userProfile),
      ]);
      setWorld(w);
      setMyBookings(b);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshData(false);
    const t = setInterval(() => void refreshData(true), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid]);

  const airlineById = useMemo(() => {
    const map: Record<string, AirlineCompany> = {};
    for (const a of world.airlines) map[a.id] = a;
    return map;
  }, [world.airlines]);

  const openFlights = useMemo(() => {
    return world.flights.filter((fl) => {
      if (fl.status !== 'SCHEDULED' && fl.status !== 'BOARDING') return false;
      if (corridorFilter === 'domestic' && fl.isInternational) return false;
      if (corridorFilter === 'international' && !fl.isInternational) return false;
      if (destFilter !== 'all' && fl.destinationStateId !== destFilter) return false;
      return true;
    });
  }, [world.flights, corridorFilter, destFilter]);

  const fmtMoney = (amt: number, cur: 'NGN' | 'CAD') => (cur === 'CAD' ? formatCAD(amt) : formatNaira(amt));

  const resolveStateData = (stateId: string) => {
    if (stateId === 'canada') return CANADA_STATE_DATA as any;
    const found = NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === stateId);
    if (found) return found;
    return NIGERIA_36_STATES_ALPHABETICAL[0];
  };

  const handleBookTicket = async (flight: FlightSchedule) => {
    if (busyId) return;
    const cabin = selectedCabinByFlight[flight.id] || 'economy';
    setBusyId(`book_${flight.id}`);
    try {
      const out = await bookPlayerAirlineTicket(userProfile, {
        flightId: flight.id,
        cabinClass: cabin,
        hasInternationalVisa: hasCanadaVisa || currentStateId === 'canada',
      });
      if (!out.success) {
        onShowToast(out.error || 'Booking failed.');
        triggerSound?.('alert');
        return;
      }
      if (out.account) {
        onUpdateUserProfile({
          ...userProfile,
          bankNaira: typeof out.account.bankNaira === 'number' ? out.account.bankNaira : userProfile.bankNaira,
          bankCAD: typeof out.account.bankCAD === 'number' ? out.account.bankCAD : userProfile.bankCAD,
          ngnKobo: out.account.ngnKobo || userProfile.ngnKobo,
          cadCents: out.account.cadCents || userProfile.cadCents,
          receipts: Array.isArray(out.account.receipts) ? out.account.receipts : userProfile.receipts,
        });
      }
      onShowToast(`🎫 Booked ${flight.airlineName} [${flight.flightNumber}]! Ticket ${out.booking.ticketCode} ready for Check-In.`);
      triggerSound?.('success');
      setTab('tickets');
      await refreshData(true);
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckInAndBoard = async (booking: FlightBooking) => {
    const fl = world.flights.find((f) => f.id === booking.flightId);
    if (booking.isInternational && currentStateId !== 'canada' && !hasCanadaVisa) {
      onShowToast('CBSA Clearance Denied: Valid Canadian Visa / Permit required in Immigration App.');
      triggerSound?.('alert');
      return;
    }
    setBusyId(`board_${booking.id}`);
    try {
      const res = await advancePlayerFlightBookingStage(userProfile, {
        bookingId: booking.id,
        nextStatus: 'COMPLETED',
        airlineOwnerUid: fl?.ownerUid,
      });
      if (!res.success) {
        onShowToast(res.error || 'Boarding failed.');
        triggerSound?.('alert');
        return;
      }
      const targetState = resolveStateData(booking.destinationStateId);
      onShowToast(`✈️ Boarding ${booking.airlineName} (${booking.flightNumber}) to ${booking.destinationIata}!`);
      triggerSound?.('success');
      onBoardFlight({
        destState: targetState,
        fareAlreadyPaid: 0,
        airlineName: booking.airlineName,
        aircraftModel: fl?.aircraftModel || 'Commercial Jet',
        booking: res.booking,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 text-left">
      {/* Header */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-sky-950/90 via-slate-950 to-indigo-950/80 border border-sky-500/40 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
            <Plane className="w-4 h-4 text-sky-400" />
            <span>Citizen Aviation Exchange</span>
          </h3>
          <p className="text-[10px] text-sky-300">
            Strictly Real-Player-Owned Airlines · Zero NPC Airlines
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshData(false)}
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer"
          title="Refresh Departures"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 p-1 bg-zinc-900 border border-zinc-800 rounded-xl gap-1">
        <button
          type="button"
          onClick={() => setTab('book')}
          className={`py-1.5 rounded-lg text-[10px] font-black cursor-pointer flex items-center justify-center gap-1 ${
            tab === 'book' ? 'bg-sky-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Search className="w-3 h-3" />
          <span>Flights ({openFlights.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('tickets')}
          className={`py-1.5 rounded-lg text-[10px] font-black cursor-pointer flex items-center justify-center gap-1 ${
            tab === 'tickets' ? 'bg-sky-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Ticket className="w-3 h-3" />
          <span>My Tickets ({myBookings.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`py-1.5 rounded-lg text-[10px] font-black cursor-pointer flex items-center justify-center gap-1 ${
            tab === 'directory' ? 'bg-sky-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Users className="w-3 h-3" />
          <span>Airlines ({world.airlines.length})</span>
        </button>
      </div>

      {/* TAB 1: SEARCH & BOOK PLAYER-OWNED FLIGHTS */}
      {tab === 'book' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={corridorFilter}
              onChange={(e) => setCorridorFilter(e.target.value as any)}
              className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Corridors</option>
              <option value="domestic">Domestic Flights</option>
              <option value="international">International Wing</option>
            </select>
            <select
              value={destFilter}
              onChange={(e) => setDestFilter(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Destinations</option>
              {DESTINATIONS_REGION_LIST.map((d) => (
                <option key={d.stateId} value={d.stateId}>{d.regionName} ({d.iata})</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="p-4 text-center text-xs text-zinc-400 font-mono">Scanning player airport departures...</div>
          ) : openFlights.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5 text-center">
              <div className="text-2xl">🛫</div>
              <div className="text-xs font-black text-white">No Player-Owned Flights Scheduled Yet</div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                All commercial flights in Naija Life are operated by real citizen-owned airlines. Establish an airline in <strong>My Airline</strong>, build an airport, acquire an aircraft, and schedule this route to collect fares!
              </p>
              {onOpenMyAirline && (
                <button
                  type="button"
                  onClick={onOpenMyAirline}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs cursor-pointer"
                >
                  Open My Airline
                </button>
              )}
            </div>
          ) : (
            openFlights.map((fl) => {
              const airline = airlineById[fl.airlineId];
              const chosenCabin = selectedCabinByFlight[fl.id] || 'economy';
              const priceMap = fl.currency === 'CAD' ? fl.cabinPricesCAD : fl.cabinPricesNGN;
              const rawFare = priceMap[chosenCabin] || priceMap.economy;
              const effFare = Math.max(1, Math.round(rawFare * (1 - (fl.promoDiscountPct || 0) / 100)));
              const seatsTotal = fl.cabinTotalSeats[chosenCabin] || 0;
              const seatsBooked = fl.cabinBookedSeats[chosenCabin] || 0;
              const seatsLeft = Math.max(0, seatsTotal - seatsBooked);
              const walletBal = fl.currency === 'CAD' ? moneyCAD : moneyNGN;

              return (
                <div key={fl.id} className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm border border-white/20 shrink-0"
                        style={{ backgroundColor: fl.airlineBrandColor || '#0284c7' }}
                      >
                        {fl.airlineLogo || '✈️'}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">
                          {fl.airlineName} <span className="font-mono text-sky-400">[{fl.flightNumber}]</span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Owner @{fl.ownerUsername} · Rep {(airline?.reputation ?? fl.airlineReputation ?? 75).toFixed(0)}/100
                        </div>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono font-black px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                      {fl.status}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="font-black text-white">{fl.originIata} → {fl.destinationIata}</span>
                      <span className="text-[10px] text-zinc-400 block">{fl.originAirportName} to {fl.destinationAirportName}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sky-300 font-bold">{fl.flightDurationMinutes}m</span>
                      <span className="text-[10px] text-zinc-400 block">Gate {fl.gateNumber} · {fl.aircraftModel}</span>
                    </div>
                  </div>

                  {/* Cabin Picker */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['economy', 'premium_economy', 'business', 'first_class'] as CabinClassId[]).map((cab) => {
                      const cap = fl.cabinTotalSeats[cab] || 0;
                      if (cap <= 0) return null;
                      const left = Math.max(0, cap - (fl.cabinBookedSeats[cab] || 0));
                      const pRaw = priceMap[cab];
                      const pEff = Math.max(1, Math.round(pRaw * (1 - (fl.promoDiscountPct || 0) / 100)));
                      const active = chosenCabin === cab;
                      return (
                        <button
                          key={cab}
                          type="button"
                          onClick={() => setSelectedCabinByFlight((prev) => ({ ...prev, [fl.id]: cab }))}
                          className={`p-2 rounded-xl border text-left cursor-pointer ${
                            active ? 'bg-sky-950/70 border-sky-400 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          <div className="text-[10px] font-bold text-white">{CABIN_META[cab].label}</div>
                          <div className="text-[10px] font-mono text-emerald-400 font-black tabular-nums">
                            {fmtMoney(pEff, fl.currency)}
                          </div>
                          <div className="text-[9px] text-zinc-400">{left} seats left</div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(busyId) || seatsLeft <= 0 || walletBal < effFare}
                    onClick={() => void handleBookTicket(fl)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black text-xs cursor-pointer"
                  >
                    {seatsLeft <= 0
                      ? 'Cabin Sold Out'
                      : walletBal < effFare
                      ? `Insufficient ${fl.currency} (${fmtMoney(effFare, fl.currency)} required)`
                      : `Purchase Ticket · ${fmtMoney(effFare, fl.currency)}`}
                  </button>
                </div>
              );
            })
          )}

          {/* Optional Private Jet Charter if player personally owns a luxury aircraft */}
          {hasPrivateJet && onCharterPrivateJet && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-950/50 to-zinc-950 border border-amber-500/40 space-y-2">
              <div className="text-xs font-black text-amber-300">Private Fleet Dispatch ({privateJetName})</div>
              <select
                value={privateDestId}
                onChange={(e) => setPrivateDestId(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                {DESTINATIONS_REGION_LIST.filter((d) => d.stateId !== currentStateId).map((d) => (
                  <option key={d.stateId} value={d.stateId}>{d.regionName} ({d.iata})</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (privateDestId === 'canada' && currentStateId !== 'canada' && !hasCanadaVisa) {
                    onShowToast('CBSA Clearance Blocked: Valid Canadian Visa / Permit required.');
                    triggerSound?.('alert');
                    return;
                  }
                  const fuelFee = privateDestId === 'canada' ? 3_850_000 : 1_650_000;
                  onCharterPrivateJet(resolveStateData(privateDestId), fuelFee, privateJetName);
                }}
                className="w-full py-2 rounded-xl bg-amber-400 text-zinc-950 font-black text-xs cursor-pointer"
              >
                Fly Private Jet ({privateDestId === 'canada' ? formatNaira(3_850_000) : formatNaira(1_650_000)} Jet A-1 Fuel)
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY BOOKED TICKETS, BOARDING & POST-FLIGHT RATING */}
      {tab === 'tickets' && (
        <div className="space-y-2.5">
          {myBookings.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 text-center">
              No airline tickets booked yet. Search flights to purchase a ticket on a player-owned airline.
            </div>
          ) : (
            myBookings.map((bk) => {
              const draft = reviewDraftByBooking[bk.id] || { rating: 5, comment: '' };
              return (
                <div key={bk.id} className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-black text-white">
                        {bk.airlineName} · {bk.flightNumber}
                      </div>
                      <div className="text-[10px] font-mono text-sky-400">
                        Ticket {bk.ticketCode} · Seat {bk.seatNumber} ({bk.cabinClass.replace('_', ' ')})
                      </div>
                    </div>
                    <span className="text-[9px] font-mono font-black px-2 py-0.5 rounded bg-zinc-800 text-emerald-300">
                      {bk.status}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-zinc-300">
                    {bk.originIata} → {bk.destinationIata} · Paid {fmtMoney(bk.farePaidMajor, bk.currency)}
                  </div>

                  {bk.status !== 'COMPLETED' && bk.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => void handleCheckInAndBoard(bk)}
                      className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
                    >
                      Check In &amp; Board Flight Now
                    </button>
                  )}

                  {bk.status === 'COMPLETED' && !bk.reviewed && (
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-zinc-300">
                        <span>Rate this Airline:</span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() =>
                                setReviewDraftByBooking((prev) => ({ ...prev, [bk.id]: { ...draft, rating: s } }))
                              }
                              className={`cursor-pointer ${draft.rating >= s ? 'text-amber-400' : 'text-zinc-600'}`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={draft.comment}
                        onChange={(e) =>
                          setReviewDraftByBooking((prev) => ({ ...prev, [bk.id]: { ...draft, comment: e.target.value } }))
                        }
                        placeholder="Short flight feedback..."
                        className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const out = await submitPlayerAirlineReview(userProfile, {
                            bookingId: bk.id,
                            rating: draft.rating,
                            comment: draft.comment || 'Reliable player airline flight!',
                          });
                          if (out.success) {
                            onShowToast(`Thanks for rating ${bk.airlineName}!`);
                            await refreshData(true);
                          }
                        }}
                        className="w-full py-1.5 rounded-lg bg-amber-400 text-zinc-950 font-black text-[10px] cursor-pointer"
                      >
                        Submit Passenger Review
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: PUBLIC PLAYER AIRLINES DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-2.5">
          {world.airlines.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 text-center">
              No citizen-owned airlines established yet. Be the pioneer in My Airline!
            </div>
          ) : (
            world.airlines.map((air) => {
              const hubsCount = world.airports.filter((a) => a.airlineId === air.id).length;
              return (
                <div key={air.id} className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
                        style={{ backgroundColor: air.brandColor }}
                      >
                        {air.logoIcon}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">
                          {air.name} <span className="font-mono text-sky-400">[{air.iataPrefix}]</span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          CEO @{air.ownerUsername} · HQ {air.headquartersLabel}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-black text-amber-300">{air.reputation.toFixed(0)}/100 Rep</span>
                  </div>
                  <p className="text-[10px] text-zinc-300">{air.description}</p>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-zinc-400 pt-1">
                    <div>Airports: <strong className="text-white">{hubsCount}</strong></div>
                    <div>NPC Pax: <strong className="text-sky-300">{air.totalNpcPassengers}</strong></div>
                    <div>Players: <strong className="text-emerald-300">{air.totalPlayerPassengers}</strong></div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
