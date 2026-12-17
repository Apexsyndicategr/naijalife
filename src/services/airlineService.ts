/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  AirlineCompany,
  AirlineEmployee,
  AirlineRoute,
  AirportTierId,
  CabinClassId,
  CateringItemId,
  FlightBooking,
  FlightSchedule,
  OwnedAircraft,
  PlayerAirport,
  UserProfile,
} from '../types/game';
import { isRealCitizenEntity, mergeRealWorldEntities } from './worldEntitiesService';
import {
  safeFetchApiJson,
  staticAdvanceFlightBookingStage,
  staticAssignEmployeeAirport,
  staticBookPlayerFlight,
  staticBuildAirport,
  staticBuyAircraft,
  staticBuyCatering,
  staticCreateRoute,
  staticDismissEmployee,
  staticEstablishAirline,
  staticGetAirlinePublicWorld,
  staticGetMyAirlineState,
  staticGetMyFlightBookings,
  staticHireEmployee,
  staticMaintainAircraft,
  staticScheduleFlight,
  staticSettleAirlinePayroll,
  staticSubmitAirlineReview,
  staticTransferAirlineFunds,
  staticUpdateAirlineSettings,
  staticUpdateRoutePricing,
  staticUpgradeAirport,
} from '../utils/staticApiFallback';

export interface PublicAirlineWorldSnapshot {
  airlines: AirlineCompany[];
  airports: PlayerAirport[];
  aircraft: OwnedAircraft[];
  routes: AirlineRoute[];
  flights: FlightSchedule[];
}

export interface OwnerAirlineDashboardSnapshot {
  airline: AirlineCompany | null;
  airports: PlayerAirport[];
  aircraft: OwnedAircraft[];
  employees: AirlineEmployee[];
  routes: AirlineRoute[];
  flights: FlightSchedule[];
  bookings: FlightBooking[];
  worldAirlines: AirlineCompany[];
  worldAirports: PlayerAirport[];
  nextSundayKey: string;
}

let cachedFsPublicSnapshot: { data: PublicAirlineWorldSnapshot; fetchedAt: number } | null = null;
const FS_PUBLIC_CACHE_MS = 45_000;

function isQuotaOrOfflineErr(err: any): boolean {
  const msg = String(err?.code || err?.message || '').toLowerCase();
  return msg.includes('quota') || msg.includes('offline') || msg.includes('unavailable') || msg.includes('permission');
}

export async function syncAirlineToFirestore(
  airline: AirlineCompany,
  extras?: { aircraft?: OwnedAircraft[]; employees?: AirlineEmployee[]; routes?: AirlineRoute[] }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!isRealCitizenEntity(airline) || airline.ownerUid !== user.uid) return;

  const ref = doc(db, 'world_airlines', airline.id);
  try {
    const existingSnap = await getDoc(ref);
    const payload = {
      id: airline.id,
      ownerUid: airline.ownerUid,
      ownerUsername: airline.ownerUsername,
      name: airline.name,
      iataPrefix: airline.iataPrefix,
      logoIcon: airline.logoIcon || '✈️',
      brandColor: airline.brandColor || '#0284c7',
      accentColor: airline.accentColor || '#fbbf44',
      description: String(airline.description || '').slice(0, 240),
      country: airline.country === 'canada' ? 'canada' : 'nigeria',
      headquartersStateId: airline.headquartersStateId || 'lagos',
      headquartersLabel: airline.headquartersLabel || 'Lagos',
      currency: airline.currency === 'CAD' ? 'CAD' : 'NGN',
      businessBalanceNGN: Math.max(0, Number(airline.businessBalanceNGN || 0)),
      businessBalanceCAD: Math.max(0, Number(airline.businessBalanceCAD || 0)),
      totalRevenueNGN: Math.max(0, Number(airline.totalRevenueNGN || 0)),
      totalRevenueCAD: Math.max(0, Number(airline.totalRevenueCAD || 0)),
      totalExpensesNGN: Math.max(0, Number(airline.totalExpensesNGN || 0)),
      totalExpensesCAD: Math.max(0, Number(airline.totalExpensesCAD || 0)),
      reputation: Math.max(0, Math.min(100, Number(airline.reputation ?? 72))),
      safetyScore: Math.max(0, Math.min(100, Number(airline.safetyScore ?? 95))),
      serviceScore: Math.max(0, Math.min(100, Number(airline.serviceScore ?? 80))),
      totalNpcPassengers: Math.max(0, Number(airline.totalNpcPassengers || 0)),
      totalPlayerPassengers: Math.max(0, Number(airline.totalPlayerPassengers || 0)),
      ticketSalesPaused: Boolean(airline.ticketSalesPaused),
      lastPayrollWeekKey: String(airline.lastPayrollWeekKey || ''),
      unpaidPayrollTotalNGN: Math.max(0, Number(airline.unpaidPayrollTotalNGN || 0)),
      unpaidPayrollTotalCAD: Math.max(0, Number(airline.unpaidPayrollTotalCAD || 0)),
      cateringInventory: airline.cateringInventory || {},
      aircraft: (extras?.aircraft || []).slice(0, 80),
      employees: (extras?.employees || []).slice(0, 150),
      routes: (extras?.routes || []).slice(0, 120),
      ledger: (airline.ledger || []).slice(0, 120),
      reviews: (airline.reviews || []).slice(0, 80),
      visibility: 'public' as const,
      updatedAtMs: Date.now(),
    };

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    cachedFsPublicSnapshot = null;
  } catch (err) {
    if (!isQuotaOrOfflineErr(err)) console.warn('[airlineService] Firestore airline sync warning:', err);
  }
}

export async function syncAirportToFirestore(airport: PlayerAirport): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!isRealCitizenEntity(airport) || airport.ownerUid !== user.uid) return;

  const ref = doc(db, 'world_airports', airport.id);
  try {
    const snap = await getDoc(ref);
    const payload = {
      id: airport.id,
      airlineId: airport.airlineId,
      airlineName: airport.airlineName,
      airlineLogo: airport.airlineLogo || '✈️',
      brandColor: airport.brandColor || '#0284c7',
      accentColor: airport.accentColor || '#fbbf44',
      ownerUid: airport.ownerUid,
      ownerUsername: airport.ownerUsername,
      name: airport.name,
      iataCode: airport.iataCode,
      country: airport.country === 'canada' ? 'canada' : 'nigeria',
      stateId: airport.stateId,
      regionName: airport.regionName || airport.stateId,
      city: airport.city || airport.stateId,
      x: Number(airport.x || 50),
      y: Number(airport.y || 50),
      tier: airport.tier,
      runwayLengthM: Number(airport.runwayLengthM || 1800),
      gatesCount: Number(airport.gatesCount || 2),
      currency: airport.currency === 'CAD' ? 'CAD' : 'NGN',
      buildCostMajor: Number(airport.buildCostMajor || 0),
      weeklyUpkeepMajor: Number(airport.weeklyUpkeepMajor || 0),
      status: airport.status,
      startedAt: Number(airport.startedAt || Date.now()),
      completesAt: Number(airport.completesAt || Date.now()),
      hasTerminal: Boolean(airport.hasTerminal),
      hasControlTower: Boolean(airport.hasControlTower),
      hasBaggageSystem: Boolean(airport.hasBaggageSystem),
      hasVipLounge: Boolean(airport.hasVipLounge),
      staffAssignedCount: Number(airport.staffAssignedCount || 0),
      passengersHandled: Number(airport.passengersHandled || 0),
      visibility: 'public' as const,
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    cachedFsPublicSnapshot = null;
  } catch (err) {
    if (!isQuotaOrOfflineErr(err)) console.warn('[airlineService] Firestore airport sync warning:', err);
  }
}

export async function syncFlightToFirestore(flight: FlightSchedule): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!isRealCitizenEntity(flight) || flight.ownerUid !== user.uid) return;

  const ref = doc(db, 'airline_flights', flight.id);
  try {
    const snap = await getDoc(ref);
    const payload = {
      id: flight.id,
      flightNumber: flight.flightNumber,
      airlineId: flight.airlineId,
      airlineName: flight.airlineName,
      airlineLogo: flight.airlineLogo || '✈️',
      airlineBrandColor: flight.airlineBrandColor || '#0284c7',
      airlineReputation: Number(flight.airlineReputation ?? 72),
      ownerUid: flight.ownerUid,
      ownerUsername: flight.ownerUsername,
      routeId: flight.routeId,
      originAirportId: flight.originAirportId,
      originAirportName: flight.originAirportName,
      originIata: flight.originIata,
      originStateId: flight.originStateId,
      originCountry: flight.originCountry,
      destinationStateId: flight.destinationStateId,
      destinationAirportName: flight.destinationAirportName,
      destinationIata: flight.destinationIata,
      destinationCountry: flight.destinationCountry,
      distanceKm: Number(flight.distanceKm || 500),
      flightDurationMinutes: Number(flight.flightDurationMinutes || 60),
      isInternational: Boolean(flight.isInternational),
      aircraftId: flight.aircraftId,
      aircraftModel: flight.aircraftModel,
      tailNumber: flight.tailNumber,
      pilotId: flight.pilotId,
      pilotName: flight.pilotName,
      cabinCrewIds: flight.cabinCrewIds || [],
      cabinCrewNames: flight.cabinCrewNames || [],
      gateNumber: flight.gateNumber || 'G1',
      departureTimestamp: Number(flight.departureTimestamp),
      arrivalTimestamp: Number(flight.arrivalTimestamp),
      departureTimeLabel: flight.departureTimeLabel || '',
      recurring: flight.recurring || 'NONE',
      currency: flight.currency === 'CAD' ? 'CAD' : 'NGN',
      cabinPricesNGN: flight.cabinPricesNGN,
      cabinPricesCAD: flight.cabinPricesCAD,
      promoDiscountPct: Number(flight.promoDiscountPct || 0),
      cabinTotalSeats: flight.cabinTotalSeats,
      cabinBookedSeats: flight.cabinBookedSeats,
      npcBookedCount: Number(flight.npcBookedCount || 0),
      playerBookedCount: Number(flight.playerBookedCount || 0),
      fuelCostMajor: Number(flight.fuelCostMajor || 0),
      cateringPlan: flight.cateringPlan || {},
      cateringScore: Number(flight.cateringScore || 50),
      status: flight.status,
      visibility: 'public' as const,
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    cachedFsPublicSnapshot = null;
  } catch (err) {
    if (!isQuotaOrOfflineErr(err)) console.warn('[airlineService] Firestore flight sync warning:', err);
  }
}

export async function syncFlightBookingToFirestore(
  booking: FlightBooking,
  airlineOwnerUid: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (booking.passengerUid !== user.uid && airlineOwnerUid !== user.uid) return;

  const ref = doc(db, 'flight_bookings', booking.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...booking,
        airlineOwnerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: booking.status,
        reviewed: Boolean(booking.reviewed),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (!isQuotaOrOfflineErr(err)) console.warn('[airlineService] Firestore booking sync warning:', err);
  }
}

async function fetchPublicAirlineWorldFromFirestore(force = false): Promise<PublicAirlineWorldSnapshot> {
  if (!auth.currentUser) {
    return { airlines: [], airports: [], aircraft: [], routes: [], flights: [] };
  }
  const now = Date.now();
  if (!force && cachedFsPublicSnapshot && now - cachedFsPublicSnapshot.fetchedAt < FS_PUBLIC_CACHE_MS) {
    return cachedFsPublicSnapshot.data;
  }

  try {
    const [airlinesSnap, airportsSnap, flightsSnap] = await Promise.all([
      getDocs(query(collection(db, 'world_airlines'), where('visibility', '==', 'public'), limit(100))),
      getDocs(query(collection(db, 'world_airports'), where('visibility', '==', 'public'), limit(100))),
      getDocs(query(collection(db, 'airline_flights'), where('visibility', '==', 'public'), limit(100))),
    ]);

    const airlines: AirlineCompany[] = [];
    const aircraft: OwnedAircraft[] = [];
    const routes: AirlineRoute[] = [];
    airlinesSnap.forEach((d) => {
      const data = d.data() as any;
      if (!isRealCitizenEntity(data)) return;
      airlines.push(data as AirlineCompany);
      if (Array.isArray(data.aircraft)) aircraft.push(...data.aircraft);
      if (Array.isArray(data.routes)) routes.push(...data.routes.filter((r: any) => r?.isActive !== false));
    });

    const airports: PlayerAirport[] = [];
    airportsSnap.forEach((d) => {
      const data = d.data() as any;
      if (!isRealCitizenEntity(data)) return;
      const computedStatus =
        data.status === 'UNDER_CONSTRUCTION' && Number(data.completesAt || 0) <= now
          ? 'OPERATIONAL'
          : data.status;
      airports.push({ ...data, status: computedStatus });
    });

    const flights: FlightSchedule[] = [];
    flightsSnap.forEach((d) => {
      const data = d.data() as any;
      if (!isRealCitizenEntity(data)) return;
      if (data.status === 'CANCELLED') return;
      flights.push(data as FlightSchedule);
    });

    const snapshot: PublicAirlineWorldSnapshot = { airlines, airports, aircraft, routes, flights };
    cachedFsPublicSnapshot = { data: snapshot, fetchedAt: now };
    return snapshot;
  } catch {
    return cachedFsPublicSnapshot?.data || { airlines: [], airports: [], aircraft: [], routes: [], flights: [] };
  }
}

export async function fetchPublicAirlineWorld(forceFs = false): Promise<PublicAirlineWorldSnapshot> {
  const [apiRes, fsRes] = await Promise.all([
    safeFetchApiJson<any>('/api/airline/public'),
    fetchPublicAirlineWorldFromFirestore(forceFs),
  ]);
  const fallbackRes = staticGetAirlinePublicWorld();

  const apiAirlines = apiRes.apiAvailable && apiRes.ok ? apiRes.data?.airlines : [];
  const apiAirports = apiRes.apiAvailable && apiRes.ok ? apiRes.data?.airports : [];
  const apiAircraft = apiRes.apiAvailable && apiRes.ok ? apiRes.data?.aircraft : [];
  const apiRoutes = apiRes.apiAvailable && apiRes.ok ? apiRes.data?.routes : [];
  const apiFlights = apiRes.apiAvailable && apiRes.ok ? apiRes.data?.flights : [];

  const airlines = mergeRealWorldEntities<AirlineCompany>([apiAirlines, fsRes.airlines, fallbackRes.airlines]);
  const airports = mergeRealWorldEntities<PlayerAirport>([apiAirports, fsRes.airports, fallbackRes.airports]);
  const aircraft = mergeRealWorldEntities<OwnedAircraft>([apiAircraft, fsRes.aircraft, fallbackRes.aircraft]);
  const routes = mergeRealWorldEntities<AirlineRoute>([apiRoutes, fsRes.routes, fallbackRes.routes]);
  const flights = mergeRealWorldEntities<FlightSchedule>([apiFlights, fsRes.flights, fallbackRes.flights]);

  return { airlines, airports, aircraft, routes, flights };
}

export async function fetchMyAirlineDashboard(profile: UserProfile | null | undefined): Promise<OwnerAirlineDashboardSnapshot> {
  const res = await safeFetchApiJson<any>('/api/airline/my-state');
  if (res.apiAvailable && res.ok && res.data) {
    return {
      airline: res.data.airline || null,
      airports: res.data.airports || [],
      aircraft: res.data.aircraft || [],
      employees: res.data.employees || [],
      routes: res.data.routes || [],
      flights: res.data.flights || [],
      bookings: res.data.bookings || [],
      worldAirlines: (res.data.worldAirlines || []).filter(isRealCitizenEntity),
      worldAirports: (res.data.worldAirports || []).filter(isRealCitizenEntity),
      nextSundayKey: res.data.nextSundayKey || '',
    };
  }
  const st = staticGetMyAirlineState(profile);
  return {
    airline: st.airline,
    airports: st.airports,
    aircraft: st.aircraft,
    employees: st.employees,
    routes: st.routes,
    flights: st.flights,
    bookings: st.bookings,
    worldAirlines: st.worldAirlines,
    worldAirports: st.worldAirports,
    nextSundayKey: st.nextSundayKey,
  };
}

export async function fetchMyFlightBookings(profile: UserProfile | null | undefined): Promise<FlightBooking[]> {
  const res = await safeFetchApiJson<any>('/api/flights/my-bookings');
  if (res.apiAvailable && res.ok && Array.isArray(res.data?.bookings)) {
    return res.data.bookings;
  }
  const fsBookings: FlightBooking[] = [];
  if (auth.currentUser && profile?.uid) {
    try {
      const q = query(collection(db, 'flight_bookings'), where('passengerUid', '==', profile.uid), limit(50));
      const snap = await getDocs(q);
      snap.forEach((d) => fsBookings.push(d.data() as FlightBooking));
    } catch {
      // static fallback below
    }
  }
  const st = staticGetMyFlightBookings(profile);
  const byId = new Map<string, FlightBooking>();
  for (const b of [...st.bookings, ...fsBookings]) {
    if (b?.id) byId.set(b.id, b);
  }
  return Array.from(byId.values()).sort((a, b) => (b.departureTimestamp || 0) - (a.departureTimestamp || 0));
}

export async function establishPlayerAirline(
  profile: UserProfile | null | undefined,
  params: {
    name: string;
    iataPrefix: string;
    logoIcon: string;
    brandColor: string;
    accentColor: string;
    description: string;
    country: 'nigeria' | 'canada';
    headquartersStateId: string;
    currency: 'NGN' | 'CAD';
  }
) {
  const requestId = `est_air_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const res = await safeFetchApiJson<any>('/api/airline/establish', {
    method: 'POST',
    body: JSON.stringify({ ...params, username: profile?.username, requestId }),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticEstablishAirline(profile, params);
  if (out.success && out.airline) {
    void syncAirlineToFirestore(out.airline);
  }
  return out;
}

export async function transferAirlineBusinessFunds(
  profile: UserProfile | null | undefined,
  params: { direction: 'DEPOSIT' | 'WITHDRAW'; amountMajor: number; currency: 'NGN' | 'CAD' }
) {
  const res = await safeFetchApiJson<any>('/api/airline/funds', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticTransferAirlineFunds(profile, params);
  if (out.success && out.airline) {
    void syncAirlineToFirestore(out.airline);
  }
  return out;
}

export async function buildPlayerAirport(
  profile: UserProfile | null | undefined,
  params: {
    name: string;
    iataCode: string;
    tier: AirportTierId;
    country: 'nigeria' | 'canada';
    stateId: string;
    city: string;
    x: number;
    y: number;
  }
) {
  const requestId = `bld_apt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const res = await safeFetchApiJson<any>('/api/airline/airport/build', {
    method: 'POST',
    body: JSON.stringify({ ...params, requestId }),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticBuildAirport(profile, params);
  if (out.success && out.airport) {
    void syncAirportToFirestore(out.airport);
    if (out.airline) void syncAirlineToFirestore(out.airline);
  }
  return out;
}

export async function upgradePlayerAirport(profile: UserProfile | null | undefined, airportId: string) {
  const res = await safeFetchApiJson<any>('/api/airline/airport/upgrade', {
    method: 'POST',
    body: JSON.stringify({ airportId }),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticUpgradeAirport(profile, airportId);
  if (out.success && out.airport) {
    void syncAirportToFirestore(out.airport);
    if (out.airline) void syncAirlineToFirestore(out.airline);
  }
  return out;
}

export async function buyAirlineAircraft(
  profile: UserProfile | null | undefined,
  params: { catalogId: string; homeAirportId: string },
  currentDash?: OwnerAirlineDashboardSnapshot | null
) {
  const res = await safeFetchApiJson<any>('/api/airline/aircraft/buy', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticBuyAircraft(profile, params);
  if (out.success && out.airline && out.aircraft) {
    void syncAirlineToFirestore(out.airline, {
      aircraft: [out.aircraft, ...(currentDash?.aircraft || [])],
      employees: currentDash?.employees,
      routes: currentDash?.routes,
    });
  }
  return out;
}

export async function maintainAirlineAircraft(
  profile: UserProfile | null | undefined,
  aircraftId: string,
  currentDash?: OwnerAirlineDashboardSnapshot | null
) {
  const res = await safeFetchApiJson<any>('/api/airline/aircraft/maintain', {
    method: 'POST',
    body: JSON.stringify({ aircraftId }),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticMaintainAircraft(profile, aircraftId);
  if (out.success && out.airline && out.aircraft) {
    const updatedList = (currentDash?.aircraft || []).map((a) => (a.id === out.aircraft.id ? out.aircraft : a));
    void syncAirlineToFirestore(out.airline, {
      aircraft: updatedList,
      employees: currentDash?.employees,
      routes: currentDash?.routes,
    });
  }
  return out;
}

export async function hireAirlineEmployee(
  profile: UserProfile | null | undefined,
  params: { candidateId: string; assignedAirportId?: string },
  currentDash?: OwnerAirlineDashboardSnapshot | null
) {
  const res = await safeFetchApiJson<any>('/api/airline/employee/hire', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticHireEmployee(profile, params);
  if (out.success && out.airline && out.employee) {
    void syncAirlineToFirestore(out.airline, {
      aircraft: currentDash?.aircraft,
      employees: [out.employee, ...(currentDash?.employees || [])],
      routes: currentDash?.routes,
    });
  }
  return out;
}

export async function assignAirlineEmployeeAirport(
  profile: UserProfile | null | undefined,
  params: { employeeId: string; airportId: string | null }
) {
  const res = await safeFetchApiJson<any>('/api/airline/employee/assign-airport', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticAssignEmployeeAirport(profile, params);
}

export async function dismissAirlineEmployee(profile: UserProfile | null | undefined, employeeId: string) {
  const res = await safeFetchApiJson<any>('/api/airline/employee/dismiss', {
    method: 'POST',
    body: JSON.stringify({ employeeId }),
  });
  return res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticDismissEmployee(profile, employeeId);
}

export async function settleAirlineUnpaidSalaries(profile: UserProfile | null | undefined) {
  const res = await safeFetchApiJson<any>('/api/airline/payroll/settle', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticSettleAirlinePayroll(profile);
}

export async function buyAirlineCatering(
  profile: UserProfile | null | undefined,
  params: { itemId: CateringItemId; packsCount: number }
) {
  const res = await safeFetchApiJson<any>('/api/airline/catering/buy', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticBuyCatering(profile, params);
  if (out.success && out.airline) void syncAirlineToFirestore(out.airline);
  return out;
}

export async function createAirlineRoute(
  profile: UserProfile | null | undefined,
  params: { originAirportId: string; destinationStateId: string; customEconomyPrice?: number },
  currentDash?: OwnerAirlineDashboardSnapshot | null
) {
  const res = await safeFetchApiJson<any>('/api/airline/route/create', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticCreateRoute(profile, params);
  if (out.success && out.airline && out.route) {
    void syncAirlineToFirestore(out.airline, {
      aircraft: currentDash?.aircraft,
      employees: currentDash?.employees,
      routes: [out.route, ...(currentDash?.routes || [])],
    });
  }
  return out;
}

export async function updateAirlineRoutePricing(
  profile: UserProfile | null | undefined,
  params: {
    routeId: string;
    cabinPricesNGN?: Record<CabinClassId, number>;
    cabinPricesCAD?: Record<CabinClassId, number>;
    promoDiscountPct?: number;
    promoLabel?: string;
    isActive?: boolean;
  }
) {
  const res = await safeFetchApiJson<any>('/api/airline/route/pricing', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticUpdateRoutePricing(profile, params);
}

export async function scheduleAirlineFlight(
  profile: UserProfile | null | undefined,
  params: {
    routeId: string;
    aircraftId: string;
    pilotId: string;
    copilotId?: string;
    cabinCrewIds: string[];
    departureDelayMinutes: number;
    recurring: 'NONE' | 'DAILY' | 'WEEKLY';
    cateringPlan?: Partial<Record<CateringItemId, number>>;
  }
) {
  const res = await safeFetchApiJson<any>('/api/airline/flight/schedule', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticScheduleFlight(profile, params);
  if (out.success && out.flight) {
    void syncFlightToFirestore(out.flight);
    if (out.airline) void syncAirlineToFirestore(out.airline);
  }
  return out;
}

export async function updateAirlineCompanySettings(
  profile: UserProfile | null | undefined,
  params: {
    name?: string;
    description?: string;
    logoIcon?: string;
    brandColor?: string;
    accentColor?: string;
    ticketSalesPaused?: boolean;
  }
) {
  const res = await safeFetchApiJson<any>('/api/airline/settings', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticUpdateAirlineSettings(profile, params);
  if (out.success && out.airline) void syncAirlineToFirestore(out.airline);
  return out;
}

export async function bookPlayerAirlineTicket(
  profile: UserProfile | null | undefined,
  params: { flightId: string; cabinClass: CabinClassId; hasInternationalVisa?: boolean }
) {
  const requestId = `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const res = await safeFetchApiJson<any>('/api/flights/book', {
    method: 'POST',
    body: JSON.stringify({ ...params, username: profile?.username, requestId }),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticBookPlayerFlight(profile, params);
  if (out.success && out.booking && out.flight) {
    void syncFlightBookingToFirestore(out.booking, out.flight.ownerUid);
    // Sync passenger booking delta cleanly to Firestore airline & flight docs
    if (auth.currentUser && auth.currentUser.emailVerified && out.airline) {
      try {
        await Promise.all([
          updateDoc(doc(db, 'airline_flights', out.flight.id), {
            cabinBookedSeats: out.flight.cabinBookedSeats,
            playerBookedCount: out.flight.playerBookedCount,
            npcBookedCount: out.flight.npcBookedCount,
            status: out.flight.status,
            updatedAt: serverTimestamp(),
          }),
          updateDoc(doc(db, 'world_airlines', out.airline.id), {
            businessBalanceNGN: out.airline.businessBalanceNGN,
            businessBalanceCAD: out.airline.businessBalanceCAD,
            totalRevenueNGN: out.airline.totalRevenueNGN,
            totalRevenueCAD: out.airline.totalRevenueCAD,
            totalPlayerPassengers: out.airline.totalPlayerPassengers,
            ledger: (out.airline.ledger || []).slice(0, 120),
            updatedAt: serverTimestamp(),
          }),
        ]);
      } catch {
        // non-blocking Firestore sync
      }
    }
  }
  return out;
}

export async function advancePlayerFlightBookingStage(
  profile: UserProfile | null | undefined,
  params: { bookingId: string; nextStatus: FlightBooking['status']; airlineOwnerUid?: string }
) {
  const res = await safeFetchApiJson<any>('/api/flights/booking/stage', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticAdvanceFlightBookingStage(profile, params);
  if (out.success && out.booking && params.airlineOwnerUid) {
    void syncFlightBookingToFirestore(out.booking, params.airlineOwnerUid);
  }
  return out;
}

export async function submitPlayerAirlineReview(
  profile: UserProfile | null | undefined,
  params: { bookingId: string; rating: number; comment: string }
) {
  const res = await safeFetchApiJson<any>('/api/flights/review', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const out = res.apiAvailable ? (res.ok ? res.data : { success: false, error: res.data?.error || 'Request failed' }) : staticSubmitAirlineReview(profile, params);
  if (out.success && out.airline && auth.currentUser && auth.currentUser.emailVerified) {
    try {
      await updateDoc(doc(db, 'world_airlines', out.airline.id), {
        reputation: out.airline.reputation,
        reviews: (out.airline.reviews || []).slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore offline
    }
  }
  return out;
}
