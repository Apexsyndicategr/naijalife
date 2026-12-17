import fs from 'fs';
import path from 'path';
import {
  AIRCRAFT_CATALOG,
  AIRLINE_ESTABLISH_FEE_CAD,
  AIRLINE_ESTABLISH_FEE_NGN,
  AIRLINE_LOGOS,
  AIRLINE_ROLE_CATALOG,
  AIRPORT_TIER_ORDER,
  AIRPORT_TIER_SPECS,
  calculateAviationDistanceKm,
  CATERING_SUPPLY_CATALOG,
  computeSuggestedRoutePrices,
  DESTINATIONS_REGION_LIST,
  generateApplicantPool,
  NPC_PASSENGER_ARCHETYPES,
  NPC_PASSENGER_NAMES,
} from '../data/airlineCatalog';
import {
  AirlineCompany,
  AirlineEmployee,
  AirlineLedgerEntry,
  AirlineReview,
  AirlineRoleId,
  AirlineRoute,
  AirportTierId,
  CabinClassId,
  CateringItemId,
  FlightBooking,
  FlightSchedule,
  NpcPassengerArchetype,
  OwnedAircraft,
  PlayerAirport,
} from '../types/game';
import { EconomyEngine, majorToMinor, minorToMajorNumber } from './economyEngine';
import { getWatClock, shiftWatDate } from './watTime';

const AIRLINE_DATA_DIR = path.resolve(process.cwd(), 'server_data');
const AIRLINE_DATA_FILE = path.join(AIRLINE_DATA_DIR, 'airline_state.json');

const TURNAROUND_BUFFER_MS = 15 * 60 * 1000; // 15 min minimum turnaround gap
const NPC_TICK_INTERVAL_MS = 22 * 1000; // Throttled lightweight demand batching
const MAX_BOOKINGS_STORED = 800;

export interface AirlineWorldState {
  airlines: AirlineCompany[];
  airports: PlayerAirport[];
  aircraft: OwnedAircraft[];
  employees: AirlineEmployee[];
  routes: AirlineRoute[];
  flights: FlightSchedule[];
  bookings: FlightBooking[];
  processedRequestIds: string[];
}

export function getLatestPassedSundayWatKey(nowMs: number = Date.now()): string {
  const wat = getWatClock(nowMs);
  const [y, m, d] = wat.dateStr.split('-').map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return shiftWatDate(wat.dateStr, -dayOfWeek);
}

function defaultCateringStock(): Record<CateringItemId, number> {
  return {
    bottled_water: 0,
    soft_drinks: 0,
    light_snacks: 0,
    sandwiches: 0,
    standard_meals: 0,
    special_meals: 0,
    vip_meals: 0,
  };
}

function airportTierIndex(tier: AirportTierId): number {
  return AIRPORT_TIER_ORDER.indexOf(tier);
}

export function isRealCitizenRecord(entity: { ownerUid?: string; ownerUsername?: string; id?: string } | null | undefined): boolean {
  if (!entity || !entity.id || !entity.ownerUid) return false;
  const uid = String(entity.ownerUid);
  const uname = String(entity.ownerUsername || '').toLowerCase();
  if (uid.startsWith('npc_') || uid === 'guest' || uname.startsWith('npc_')) return false;
  return true;
}

export class AirlineEngine {
  public state: AirlineWorldState;

  constructor() {
    this.state = this.loadState();
    this.refreshOperationalLifecycle();
  }

  private loadState(): AirlineWorldState {
    try {
      if (fs.existsSync(AIRLINE_DATA_FILE)) {
        const raw = fs.readFileSync(AIRLINE_DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            airlines: Array.isArray(parsed.airlines) ? parsed.airlines.filter(isRealCitizenRecord) : [],
            airports: Array.isArray(parsed.airports) ? parsed.airports.filter(isRealCitizenRecord) : [],
            aircraft: Array.isArray(parsed.aircraft) ? parsed.aircraft : [],
            employees: Array.isArray(parsed.employees) ? parsed.employees : [],
            routes: Array.isArray(parsed.routes) ? parsed.routes : [],
            flights: Array.isArray(parsed.flights) ? parsed.flights : [],
            bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
            processedRequestIds: Array.isArray(parsed.processedRequestIds) ? parsed.processedRequestIds : [],
          };
        }
      }
    } catch (e) {
      console.error('[AirlineEngine] Failed to load airline state, initializing clean:', e);
    }
    return {
      airlines: [],
      airports: [],
      aircraft: [],
      employees: [],
      routes: [],
      flights: [],
      bookings: [],
      processedRequestIds: [],
    };
  }

  private saveState() {
    try {
      if (!fs.existsSync(AIRLINE_DATA_DIR)) {
        fs.mkdirSync(AIRLINE_DATA_DIR, { recursive: true });
      }
      const tmp = `${AIRLINE_DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, AIRLINE_DATA_FILE);
    } catch (e) {
      console.error('[AirlineEngine] Save error:', e);
    }
  }

  private rememberReq(reqId?: string): boolean {
    if (!reqId) return false;
    if (this.state.processedRequestIds.includes(reqId)) return true;
    this.state.processedRequestIds.unshift(reqId);
    if (this.state.processedRequestIds.length > 500) {
      this.state.processedRequestIds = this.state.processedRequestIds.slice(0, 500);
    }
    return false;
  }

  private pushLedger(airline: AirlineCompany, entry: Omit<AirlineLedgerEntry, 'id' | 'createdAt'>) {
    const item: AirlineLedgerEntry = {
      id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      ...entry,
    };
    airline.ledger = [item, ...(airline.ledger || [])].slice(0, 240);
    if (entry.type === 'credit' && (entry.category === 'ticket_npc' || entry.category === 'ticket_player')) {
      if (entry.currency === 'CAD') airline.totalRevenueCAD += entry.amountMajor;
      else airline.totalRevenueNGN += entry.amountMajor;
    } else if (entry.type === 'debit' && entry.category !== 'withdrawal') {
      if (entry.currency === 'CAD') airline.totalExpensesCAD += entry.amountMajor;
      else airline.totalExpensesNGN += entry.amountMajor;
    }
  }

  private pushNotification(
    airline: AirlineCompany,
    severity: 'info' | 'warning' | 'critical' | 'success',
    title: string,
    message: string
  ) {
    airline.notifications = [
      {
        id: `anot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        severity,
        title,
        message,
        createdAt: new Date().toISOString(),
        read: false,
      },
      ...(airline.notifications || []),
    ].slice(0, 40);
  }

  private creditAirlineBalance(airline: AirlineCompany, currency: 'NGN' | 'CAD', amountMajor: number) {
    if (currency === 'CAD') airline.businessBalanceCAD = Math.round((airline.businessBalanceCAD + amountMajor) * 100) / 100;
    else airline.businessBalanceNGN = Math.round(airline.businessBalanceNGN + amountMajor);
  }

  private debitAirlineBalance(airline: AirlineCompany, currency: 'NGN' | 'CAD', amountMajor: number): boolean {
    if (currency === 'CAD') {
      if (airline.businessBalanceCAD < amountMajor) return false;
      airline.businessBalanceCAD = Math.round((airline.businessBalanceCAD - amountMajor) * 100) / 100;
      return true;
    }
    if (airline.businessBalanceNGN < amountMajor) return false;
    airline.businessBalanceNGN = Math.round(airline.businessBalanceNGN - amountMajor);
    return true;
  }

  /**
   * Synchronizes construction completion, Sunday payroll runs, flight statuses,
   * crew availability, and throttled NPC passenger ticket demand.
   */
  public refreshOperationalLifecycle(): { mutated: boolean } {
    const now = Date.now();
    let mutated = false;
    const currentSundayKey = getLatestPassedSundayWatKey(now);

    // 1. Airport construction transitions
    for (const apt of this.state.airports) {
      if (apt.status === 'UNDER_CONSTRUCTION' && apt.completesAt <= now) {
        apt.status = 'OPERATIONAL';
        apt.updatedAt = new Date().toISOString();
        const ownerAirline = this.state.airlines.find((a) => a.id === apt.airlineId);
        if (ownerAirline) {
          this.pushNotification(
            ownerAirline,
            'success',
            `${apt.name} (${apt.iataCode}) Now Operational`,
            `Construction is complete! Gates, runways, and terminals in ${apt.city} are open for flights.`
          );
        }
        mutated = true;
      }
    }

    // 2. Sunday Weekly Payroll (Idempotent — runs at most once per Africa/Lagos Sunday week)
    for (const airline of this.state.airlines) {
      if (!airline.lastPayrollWeekKey) {
        airline.lastPayrollWeekKey = currentSundayKey;
        mutated = true;
        continue;
      }
      if (currentSundayKey > airline.lastPayrollWeekKey) {
        this.executeSundayPayrollForAirline(airline, currentSundayKey);
        mutated = true;
      }
    }

    // 3. Flight transitions (SCHEDULED -> BOARDING -> DEPARTED -> COMPLETED)
    for (const fl of this.state.flights) {
      if (fl.status === 'CANCELLED' || fl.status === 'COMPLETED') continue;
      if (now >= fl.arrivalTimestamp) {
        fl.status = 'COMPLETED';
        fl.updatedAt = new Date().toISOString();
        this.finalizeCompletedFlight(fl);
        mutated = true;
      } else if (now >= fl.departureTimestamp && fl.status !== 'DEPARTED') {
        fl.status = 'DEPARTED';
        fl.updatedAt = new Date().toISOString();
        this.syncCrewAndAircraftStatuses(fl, 'IN_FLIGHT', 'ON_FLIGHT');
        mutated = true;
      } else if (now >= fl.departureTimestamp - 2 * 60 * 1000 && fl.status === 'SCHEDULED') {
        fl.status = 'BOARDING';
        fl.updatedAt = new Date().toISOString();
        mutated = true;
      }
    }

    // 4. Lightweight NPC Passenger Demand Simulation on Active Scheduled/Boarding Player Flights
    for (const fl of this.state.flights) {
      if (fl.status !== 'SCHEDULED' && fl.status !== 'BOARDING') continue;
      if (fl.departureTimestamp <= now) continue;
      if (fl.lastNpcDemandTickAt && now - fl.lastNpcDemandTickAt < NPC_TICK_INTERVAL_MS) continue;
      const airline = this.state.airlines.find((a) => a.id === fl.airlineId);
      if (!airline || airline.ticketSalesPaused || airline.isSuspendedOperations) continue;
      if (this.simulateNpcDemandBatch(airline, fl, now)) {
        mutated = true;
      }
    }

    if (mutated) {
      this.saveState();
    }
    return { mutated };
  }

  private syncCrewAndAircraftStatuses(
    flight: FlightSchedule,
    aircraftStatus: OwnedAircraft['status'],
    empStatus: AirlineEmployee['status']
  ) {
    const ac = this.state.aircraft.find((a) => a.id === flight.aircraftId);
    if (ac) {
      ac.status = ac.conditionPct < 45 && aircraftStatus === 'AVAILABLE' ? 'MAINTENANCE_REQUIRED' : aircraftStatus;
    }
    const crewIds = [flight.pilotId, flight.copilotId, ...(flight.cabinCrewIds || [])].filter(Boolean) as string[];
    for (const eid of crewIds) {
      const emp = this.state.employees.find((e) => e.id === eid);
      if (!emp) continue;
      if (empStatus === 'AVAILABLE') {
        emp.assignedFlightId = null;
        emp.status = emp.assignedAirportId ? 'ASSIGNED' : 'AVAILABLE';
      } else {
        emp.assignedFlightId = flight.id;
        emp.status = empStatus;
      }
    }
  }

  private finalizeCompletedFlight(flight: FlightSchedule) {
    const ac = this.state.aircraft.find((a) => a.id === flight.aircraftId);
    if (ac) {
      const wear = Math.max(2, Math.round((flight.distanceKm / 1400) * 3.5));
      ac.conditionPct = Math.max(15, ac.conditionPct - wear);
      ac.flightHours = Math.round((ac.flightHours + flight.flightDurationMinutes / 60) * 10) / 10;
      ac.status = ac.conditionPct < 45 ? 'MAINTENANCE_REQUIRED' : 'AVAILABLE';
    }
    this.syncCrewAndAircraftStatuses(flight, ac?.status || 'AVAILABLE', 'AVAILABLE');

    const route = this.state.routes.find((r) => r.id === flight.routeId);
    if (route) {
      route.totalFlightsFlown += 1;
    }
    const originApt = this.state.airports.find((a) => a.id === flight.originAirportId);
    if (originApt) {
      originApt.passengersHandled += flight.npcBookedCount + flight.playerBookedCount;
    }
    for (const b of this.state.bookings) {
      if (b.flightId === flight.id && b.status !== 'CANCELLED' && b.status !== 'COMPLETED') {
        b.status = 'COMPLETED';
        b.updatedAt = new Date().toISOString();
      }
    }
  }

  private executeSundayPayrollForAirline(airline: AirlineCompany, weekKey: string) {
    const staff = this.state.employees.filter((e) => e.airlineId === airline.id);
    airline.lastPayrollWeekKey = weekKey;
    if (staff.length === 0) return;

    const currency = airline.currency;
    let totalDue = 0;
    for (const emp of staff) {
      totalDue += emp.weeklySalaryMajor + (emp.owedAmountMajor || 0);
    }

    let paidCount = 0;
    let unpaidCount = 0;
    let totalPaid = 0;
    let totalUnpaid = 0;
    const nowIso = new Date().toISOString();

    for (const emp of staff) {
      const due = emp.weeklySalaryMajor + (emp.owedAmountMajor || 0);
      if (this.debitAirlineBalance(airline, currency, due)) {
        emp.salaryStatus = 'PAID';
        emp.unpaidWeeksCount = 0;
        emp.owedAmountMajor = 0;
        emp.totalPaidMajor += due;
        emp.lastPaidAt = nowIso;
        emp.lastPaidWeekKey = weekKey;
        emp.paymentHistory = [
          {
            id: `pay_${Date.now()}_${emp.id.slice(-4)}`,
            weekKey,
            amountMajor: due,
            currency,
            status: 'PAID' as const,
            paidAt: nowIso,
          },
          ...(emp.paymentHistory || []),
        ].slice(0, 24);
        paidCount++;
        totalPaid += due;
      } else {
        emp.salaryStatus = 'UNPAID';
        emp.unpaidWeeksCount = (emp.unpaidWeeksCount || 0) + 1;
        emp.owedAmountMajor = due;
        emp.paymentHistory = [
          {
            id: `pay_unp_${Date.now()}_${emp.id.slice(-4)}`,
            weekKey,
            amountMajor: due,
            currency,
            status: 'UNPAID' as const,
            paidAt: nowIso,
          },
          ...(emp.paymentHistory || []),
        ].slice(0, 24);
        unpaidCount++;
        totalUnpaid += due;
      }
    }

    if (currency === 'CAD') airline.unpaidPayrollTotalCAD = totalUnpaid;
    else airline.unpaidPayrollTotalNGN = totalUnpaid;

    if (totalPaid > 0) {
      this.pushLedger(airline, {
        type: 'debit',
        category: 'payroll',
        title: `Sunday Weekly Payroll (${weekKey}) — ${paidCount} staff paid`,
        currency,
        amountMajor: totalPaid,
        actorUsername: airline.ownerUsername,
      });
    }

    const status: 'PAID_FULL' | 'PARTIAL_ARREARS' | 'UNPAID_INSUFFICIENT_FUNDS' =
      unpaidCount === 0 ? 'PAID_FULL' : paidCount > 0 ? 'PARTIAL_ARREARS' : 'UNPAID_INSUFFICIENT_FUNDS';
    airline.payrollHistory = [
      {
        id: `pr_${weekKey}_${Date.now()}`,
        weekKey,
        executedAt: nowIso,
        currency,
        totalDueMajor: totalDue,
        totalPaidMajor: totalPaid,
        totalUnpaidMajor: totalUnpaid,
        employeesPaidCount: paidCount,
        employeesUnpaidCount: unpaidCount,
        status,
      },
      ...(airline.payrollHistory || []),
    ].slice(0, 30);

    if (unpaidCount > 0) {
      const maxArrearsWeeks = Math.max(...staff.map((s) => s.unpaidWeeksCount || 0));
      airline.reputation = Math.max(20, airline.reputation - 5);
      if (maxArrearsWeeks >= 2) {
        airline.ticketSalesPaused = true;
      }
      this.pushNotification(
        airline,
        'critical',
        `Sunday Payroll Shortfall (${weekKey})`,
        `${unpaidCount} employee salaries are UNPAID (${currency} ${totalUnpaid.toLocaleString()} owed). Deposit funds and settle unpaid salaries in Employees to protect reputation and operations.`
      );
    } else {
      this.pushNotification(
        airline,
        'success',
        `Sunday Payroll Cleared (${weekKey})`,
        `Paid ${paidCount} aviation staff on time (${currency} ${totalPaid.toLocaleString()}).`
      );
    }
    airline.updatedAt = nowIso;
    airline.updatedAtMs = Date.now();
  }

  private simulateNpcDemandBatch(airline: AirlineCompany, flight: FlightSchedule, now: number): boolean {
    flight.lastNpcDemandTickAt = now;
    const totalCap = Object.values(flight.cabinTotalSeats).reduce((a, b) => a + b, 0);
    const totalBooked = Object.values(flight.cabinBookedSeats).reduce((a, b) => a + b, 0);
    const remaining = Math.max(0, totalCap - totalBooked);
    if (remaining <= 0) return false;

    const route = this.state.routes.find((r) => r.id === flight.routeId);
    const ac = this.state.aircraft.find((a) => a.id === flight.aircraftId);
    const suggestedRef = flight.currency === 'CAD'
      ? (route?.suggestedEconomyCAD || 250)
      : (route?.suggestedEconomyNGN || 140_000);
    const actualEcon = flight.currency === 'CAD'
      ? flight.cabinPricesCAD.economy
      : flight.cabinPricesNGN.economy;

    const effectiveEcon = actualEcon * (1 - (flight.promoDiscountPct || 0) / 100);
    const priceRatio = suggestedRef > 0 ? effectiveEcon / suggestedRef : 1.0;

    // Pick 1..3 NPC archetypes interested this tick
    const maxBatch = Math.min(remaining, Math.max(1, Math.min(4, Math.ceil(remaining * 0.06))));
    let bookedThisTick = 0;

    for (let i = 0; i < maxBatch; i++) {
      const arch = NPC_PASSENGER_ARCHETYPES[Math.floor(Math.random() * NPC_PASSENGER_ARCHETYPES.length)];
      if (priceRatio > arch.priceToleranceMult) {
        // Too expensive for this passenger archetype -> skips booking
        continue;
      }
      const repScore = (airline.reputation / 100) * arch.reputationImportance;
      const catScore = ((flight.cateringScore || 50) / 100) * arch.cateringImportance;
      const condScore = ((ac?.conditionPct || 90) / 100) * 0.25;
      const dealBonus = priceRatio < 0.9 ? 0.22 : priceRatio <= 1.05 ? 0.12 : 0;
      const prob = Math.min(0.92, Math.max(0.08, 0.24 + repScore + catScore + condScore + dealBonus));
      if (Math.random() > prob) continue;

      // Pick preferred cabin with remaining seats
      const chosenCabin: CabinClassId | undefined =
        arch.preferredCabins.find((c) => (flight.cabinTotalSeats[c] || 0) - (flight.cabinBookedSeats[c] || 0) > 0) ||
        (['economy', 'premium_economy', 'business', 'first_class'] as CabinClassId[]).find(
          (c) => (flight.cabinTotalSeats[c] || 0) - (flight.cabinBookedSeats[c] || 0) > 0
        );
      if (!chosenCabin) break;

      const baseFare = flight.currency === 'CAD'
        ? flight.cabinPricesCAD[chosenCabin]
        : flight.cabinPricesNGN[chosenCabin];
      const finalFare = Math.max(1, Math.round(baseFare * (1 - (flight.promoDiscountPct || 0) / 100)));

      flight.cabinBookedSeats[chosenCabin] = (flight.cabinBookedSeats[chosenCabin] || 0) + 1;
      flight.npcBookedCount += 1;
      airline.totalNpcPassengers += 1;
      this.creditAirlineBalance(airline, flight.currency, finalFare);
      this.pushLedger(airline, {
        type: 'credit',
        category: 'ticket_npc',
        title: `NPC Passenger (${arch.archetype}) · ${flight.flightNumber} [${chosenCabin.replace('_', ' ').toUpperCase()}]`,
        currency: flight.currency,
        amountMajor: finalFare,
      });

      if (route) {
        if (flight.currency === 'CAD') route.totalRevenueCAD += finalFare;
        else route.totalRevenueNGN += finalFare;
      }

      const npcName = NPC_PASSENGER_NAMES[Math.floor(Math.random() * NPC_PASSENGER_NAMES.length)];
      const seatIdx = Object.values(flight.cabinBookedSeats).reduce((a, b) => a + b, 0);
      const seatLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
      const booking: FlightBooking = {
        id: `bkg_npc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ticketCode: `NPC-${Math.floor(100000 + Math.random() * 899999)}`,
        flightId: flight.id,
        flightNumber: flight.flightNumber,
        airlineId: airline.id,
        airlineName: airline.name,
        airlineOwnerUsername: airline.ownerUsername,
        passengerType: 'npc',
        passengerUid: `npc_pax_${Date.now()}_${i}`,
        passengerName: npcName,
        npcArchetype: arch.archetype,
        cabinClass: chosenCabin,
        seatNumber: `${Math.max(1, Math.ceil(seatIdx / 6))}${seatLetters[seatIdx % 6]}`,
        currency: flight.currency,
        farePaidMajor: finalFare,
        originAirportName: flight.originAirportName,
        originIata: flight.originIata,
        originStateId: flight.originStateId,
        destinationAirportName: flight.destinationAirportName,
        destinationIata: flight.destinationIata,
        destinationStateId: flight.destinationStateId,
        isInternational: flight.isInternational,
        departureTimestamp: flight.departureTimestamp,
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.state.bookings.unshift(booking);
      if (this.state.bookings.length > MAX_BOOKINGS_STORED) {
        this.state.bookings = this.state.bookings.slice(0, MAX_BOOKINGS_STORED);
      }
      bookedThisTick++;
    }

    if (bookedThisTick > 0) {
      // Gentle positive reputation signal when flying decent catering & maintenance
      if ((flight.cateringScore || 0) >= 60 && (ac?.conditionPct || 100) >= 75) {
        airline.reputation = Math.min(100, Math.round((airline.reputation + 0.15) * 10) / 10);
      }
      airline.updatedAt = new Date().toISOString();
      airline.updatedAtMs = now;
      flight.updatedAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  public getPublicWorldState() {
    this.refreshOperationalLifecycle();
    return {
      airlines: this.state.airlines.filter(isRealCitizenRecord),
      airports: this.state.airports.filter(isRealCitizenRecord),
      aircraft: this.state.aircraft,
      routes: this.state.routes.filter((r) => r.isActive),
      flights: this.state.flights.filter((f) => f.status !== 'CANCELLED'),
    };
  }

  public getOwnerDashboardState(uid: string) {
    this.refreshOperationalLifecycle();
    const airline = this.state.airlines.find((a) => a.ownerUid === uid) || null;
    if (!airline) {
      return {
        airline: null,
        airports: [],
        aircraft: [],
        employees: [],
        routes: [],
        flights: [],
        bookings: [],
        worldAirlines: this.state.airlines.filter(isRealCitizenRecord),
        worldAirports: this.state.airports.filter(isRealCitizenRecord),
        nextSundayKey: getLatestPassedSundayWatKey(),
      };
    }

    return {
      airline,
      airports: this.state.airports.filter((a) => a.airlineId === airline.id),
      aircraft: this.state.aircraft.filter((a) => a.airlineId === airline.id),
      employees: this.state.employees.filter((e) => e.airlineId === airline.id),
      routes: this.state.routes.filter((r) => r.airlineId === airline.id),
      flights: this.state.flights.filter((f) => f.airlineId === airline.id),
      bookings: this.state.bookings.filter((b) => b.airlineId === airline.id).slice(0, 120),
      worldAirlines: this.state.airlines.filter(isRealCitizenRecord),
      worldAirports: this.state.airports.filter(isRealCitizenRecord),
      nextSundayKey: getLatestPassedSundayWatKey(),
    };
  }

  public establishAirline(params: {
    uid: string;
    username: string;
    name: string;
    iataPrefix: string;
    logoIcon: string;
    brandColor: string;
    accentColor: string;
    description: string;
    country: 'nigeria' | 'canada';
    headquartersStateId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }) {
    if (!params.uid || params.uid.startsWith('npc_') || params.uid === 'guest') {
      return { ok: false as const, error: 'Only real registered citizen accounts can establish an airline.' };
    }
    if (this.rememberReq(params.requestId)) {
      const ex = this.state.airlines.find((a) => a.ownerUid === params.uid);
      return ex ? { ok: true as const, airline: ex } : { ok: false as const, error: 'Duplicate request.' };
    }
    if (this.state.airlines.some((a) => a.ownerUid === params.uid)) {
      return { ok: false as const, error: 'You already own an airline corporation.' };
    }
    const cleanName = params.name.trim().slice(0, 72);
    const cleanIata = params.iataPrefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'NJA';
    if (cleanName.length < 2) {
      return { ok: false as const, error: 'Airline name must be at least 2 characters.' };
    }
    if (this.state.airlines.some((a) => a.name.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false as const, error: `An airline named "${cleanName}" already exists.` };
    }
    if (this.state.airlines.some((a) => a.iataPrefix.toUpperCase() === cleanIata)) {
      return { ok: false as const, error: `Airline code "${cleanIata}" is already taken.` };
    }

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const fee = currency === 'CAD' ? AIRLINE_ESTABLISH_FEE_CAD : AIRLINE_ESTABLISH_FEE_NGN;
    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(fee),
      category: 'airline',
      title: `Established Airline: ${cleanName} (${cleanIata})`,
    });
    if (!debit.ok) return { ok: false as const, error: debit.error };

    const hqRegion = DESTINATIONS_REGION_LIST.find((d) => d.stateId === params.headquartersStateId) || DESTINATIONS_REGION_LIST[0];
    const nowIso = new Date().toISOString();
    const airline: AirlineCompany = {
      id: `air_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerUid: params.uid,
      ownerUsername: params.username || 'founder',
      name: cleanName,
      iataPrefix: cleanIata,
      logoIcon: AIRLINE_LOGOS.some((l) => l.icon === params.logoIcon) ? params.logoIcon : '✈️',
      brandColor: params.brandColor || '#0284c7',
      accentColor: params.accentColor || '#fbbf24',
      description: (params.description || 'Citizen-owned commercial passenger carrier.').trim().slice(0, 220),
      country: params.country === 'canada' ? 'canada' : 'nigeria',
      headquartersStateId: hqRegion.stateId,
      headquartersLabel: `${hqRegion.city}, ${hqRegion.regionName}`,
      currency,
      businessBalanceNGN: 0,
      businessBalanceCAD: 0,
      totalRevenueNGN: 0,
      totalRevenueCAD: 0,
      totalExpensesNGN: fee,
      totalExpensesCAD: 0,
      reputation: 72,
      safetyScore: 95,
      serviceScore: 80,
      totalNpcPassengers: 0,
      totalPlayerPassengers: 0,
      isSuspendedOperations: false,
      ticketSalesPaused: false,
      lastPayrollWeekKey: getLatestPassedSundayWatKey(),
      unpaidPayrollTotalNGN: 0,
      unpaidPayrollTotalCAD: 0,
      cateringInventory: defaultCateringStock(),
      payrollHistory: [],
      ledger: [
        {
          id: `al_est_${Date.now()}`,
          type: 'debit',
          category: 'establishment',
          title: `Air Operator Certificate & Corporate Charter (${cleanIata})`,
          currency,
          amountMajor: fee,
          createdAt: nowIso,
          actorUsername: params.username,
        },
      ],
      notifications: [
        {
          id: `anot_est_${Date.now()}`,
          severity: 'success',
          title: `${cleanName} Officially Incorporated`,
          message: 'Deposit operating capital, build your first Airport Hub, purchase aircraft, and hire certified crew to begin flights.',
          createdAt: nowIso,
          read: false,
        },
      ],
      reviews: [],
      visibility: 'public',
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
    };

    if (currency === 'CAD') {
      airline.totalExpensesNGN = 0;
      airline.totalExpensesCAD = fee;
    }

    this.state.airlines.unshift(airline);
    this.saveState();
    return { ok: true as const, airline, account: debit.account };
  }

  public transferBusinessFunds(params: {
    uid: string;
    direction: 'DEPOSIT' | 'WITHDRAW';
    amountMajor: number;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
  }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'You do not own an airline.' };
    const amt = Math.round(Number(params.amountMajor) || 0);
    if (amt <= 0) return { ok: false as const, error: 'Amount must be greater than zero.' };

    if (params.direction === 'DEPOSIT') {
      const debit = params.economy.debitMinor({
        uid: params.uid,
        currency: params.currency,
        amountMinor: majorToMinor(amt),
        category: 'airline',
        title: `Capital Deposit -> ${airline.name}`,
      });
      if (!debit.ok) return { ok: false as const, error: debit.error };
      this.creditAirlineBalance(airline, params.currency, amt);
      this.pushLedger(airline, {
        type: 'credit',
        category: 'deposit',
        title: `Owner Capital Deposit from Bank (@${airline.ownerUsername})`,
        currency: params.currency,
        amountMajor: amt,
        actorUsername: airline.ownerUsername,
      });
      airline.updatedAt = new Date().toISOString();
      airline.updatedAtMs = Date.now();
      this.saveState();
      return { ok: true as const, airline, account: debit.account };
    }

    // WITHDRAW
    if (!this.debitAirlineBalance(airline, params.currency, amt)) {
      return { ok: false as const, error: `Insufficient airline ${params.currency} business balance.` };
    }
    const credit = params.economy.creditMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(amt),
      category: 'airline',
      title: `Owner Dividend Withdrawal <- ${airline.name}`,
    });
    if (!credit.ok) {
      this.creditAirlineBalance(airline, params.currency, amt);
      return { ok: false as const, error: credit.error };
    }
    this.pushLedger(airline, {
      type: 'debit',
      category: 'withdrawal',
      title: `Profit Withdrawal to Personal Bank (@${airline.ownerUsername})`,
      currency: params.currency,
      amountMajor: amt,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airline, account: credit.account };
  }

  public buildAirport(params: {
    uid: string;
    name: string;
    iataCode: string;
    tier: AirportTierId;
    country: 'nigeria' | 'canada';
    stateId: string;
    city: string;
    x: number;
    y: number;
    requestId?: string;
  }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Establish an airline before constructing airports.' };
    if (this.rememberReq(params.requestId)) {
      return { ok: true as const, airline, airport: this.state.airports.find((a) => a.ownerUid === params.uid) };
    }
    const spec = AIRPORT_TIER_SPECS[params.tier];
    if (!spec) return { ok: false as const, error: 'Invalid airport category.' };

    const cleanName = params.name.trim().slice(0, 90);
    const cleanIata = params.iataCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3);
    if (cleanName.length < 3 || cleanIata.length < 3) {
      return { ok: false as const, error: 'Provide a valid airport name and 3-letter IATA code.' };
    }
    if (this.state.airports.some((a) => a.iataCode.toUpperCase() === cleanIata)) {
      return { ok: false as const, error: `IATA airport code "${cleanIata}" is already in use globally.` };
    }

    const x = Math.max(12, Math.min(88, Math.round(Number(params.x) || 50)));
    const y = Math.max(14, Math.min(86, Math.round(Number(params.y) || 50)));
    const normState = (params.stateId || 'lagos').toLowerCase().trim();
    const nearbyConflict = this.state.airports.some(
      (a) => a.stateId === normState && Math.hypot(a.x - x, a.y - y) < 7
    );
    if (nearbyConflict) {
      return { ok: false as const, error: 'Selected map coordinates overlap another player airport. Pick an open plot.' };
    }

    const cur = airline.currency;
    const cost = cur === 'CAD' ? spec.costCAD : spec.costNGN;
    if (!this.debitAirlineBalance(airline, cur, cost)) {
      return {
        ok: false as const,
        error: `Insufficient airline business balance! Building a ${spec.name} requires ${cur} ${cost.toLocaleString()}. Deposit funds in Finances.`,
      };
    }

    const regionInfo = DESTINATIONS_REGION_LIST.find((d) => d.stateId === normState);
    const now = Date.now();
    const nowIso = new Date().toISOString();
    const airport: PlayerAirport = {
      id: `apt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      airlineId: airline.id,
      airlineName: airline.name,
      airlineLogo: airline.logoIcon,
      brandColor: airline.brandColor,
      accentColor: airline.accentColor,
      ownerUid: params.uid,
      ownerUsername: airline.ownerUsername,
      name: cleanName,
      iataCode: cleanIata,
      country: params.country === 'canada' ? 'canada' : 'nigeria',
      stateId: normState,
      regionName: regionInfo?.regionName || normState,
      city: params.city.trim() || regionInfo?.city || normState,
      x,
      y,
      tier: spec.id,
      runwayLengthM: spec.runwayLengthM,
      gatesCount: spec.gatesCount,
      currency: cur,
      buildCostMajor: cost,
      weeklyUpkeepMajor: cur === 'CAD' ? spec.weeklyUpkeepCAD : spec.weeklyUpkeepNGN,
      status: 'UNDER_CONSTRUCTION',
      startedAt: now,
      completesAt: now + spec.constructionDurationMs,
      hasTerminal: true,
      hasControlTower: true,
      hasBaggageSystem: true,
      hasVipLounge: spec.id === 'international' || spec.id === 'major_international',
      staffAssignedCount: 0,
      passengersHandled: 0,
      visibility: 'public',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.airports.unshift(airport);
    this.pushLedger(airline, {
      type: 'debit',
      category: 'airport_construction',
      title: `Airport Construction: ${cleanName} (${cleanIata}) — ${spec.name}`,
      currency: cur,
      amountMajor: cost,
      actorUsername: airline.ownerUsername,
    });
    this.pushNotification(
      airline,
      'info',
      `Airport Construction Started: ${cleanName}`,
      `Runway & terminal crews deployed in ${airport.city}. Estimated completion in ${Math.round(spec.constructionDurationMs / 60000)} minutes.`
    );
    airline.updatedAt = nowIso;
    airline.updatedAtMs = now;
    this.saveState();
    return { ok: true as const, airport, airline };
  }

  public upgradeAirport(params: { uid: string; airportId: string }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Unauthorized: airline not found.' };
    const apt = this.state.airports.find((a) => a.id === params.airportId && a.ownerUid === params.uid);
    if (!apt) return { ok: false as const, error: 'Unauthorized or airport not found.' };

    const curIdx = airportTierIndex(apt.tier);
    if (curIdx >= AIRPORT_TIER_ORDER.length - 1) {
      return { ok: false as const, error: 'Airport is already at Major International flagship tier.' };
    }
    const nextTier = AIRPORT_TIER_ORDER[curIdx + 1];
    const nextSpec = AIRPORT_TIER_SPECS[nextTier];
    const prevSpec = AIRPORT_TIER_SPECS[apt.tier];
    const cur = airline.currency;
    const diffCost = cur === 'CAD'
      ? Math.max(10_000, nextSpec.costCAD - prevSpec.costCAD)
      : Math.max(10_000_000, nextSpec.costNGN - prevSpec.costNGN);

    if (!this.debitAirlineBalance(airline, cur, diffCost)) {
      return { ok: false as const, error: `Insufficient business funds. Upgrade to ${nextSpec.name} costs ${cur} ${diffCost.toLocaleString()}.` };
    }

    apt.tier = nextTier;
    apt.runwayLengthM = nextSpec.runwayLengthM;
    apt.gatesCount = nextSpec.gatesCount;
    apt.hasVipLounge = nextTier === 'international' || nextTier === 'major_international';
    apt.weeklyUpkeepMajor = cur === 'CAD' ? nextSpec.weeklyUpkeepCAD : nextSpec.weeklyUpkeepNGN;
    apt.updatedAt = new Date().toISOString();

    this.pushLedger(airline, {
      type: 'debit',
      category: 'airport_construction',
      title: `Airport Tier Upgrade: ${apt.name} -> ${nextSpec.name}`,
      currency: cur,
      amountMajor: diffCost,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airport: apt, airline };
  }

  public buyAircraft(params: { uid: string; catalogId: string; homeAirportId: string }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    const spec = AIRCRAFT_CATALOG.find((c) => c.id === params.catalogId);
    if (!spec) return { ok: false as const, error: 'Aircraft model not found.' };
    const homeApt = this.state.airports.find((a) => a.id === params.homeAirportId && a.airlineId === airline.id);
    if (!homeApt) return { ok: false as const, error: 'Select one of your owned airports as the aircraft base.' };
    if (airportTierIndex(homeApt.tier) < airportTierIndex(spec.minAirportTier)) {
      return {
        ok: false as const,
        error: `${spec.modelName} requires at least a ${AIRPORT_TIER_SPECS[spec.minAirportTier].name} runway! Upgrade ${homeApt.name} or choose a larger hub.`,
      };
    }

    const cur = airline.currency;
    const price = cur === 'CAD' ? spec.priceCAD : spec.priceNGN;
    if (!this.debitAirlineBalance(airline, cur, price)) {
      return {
        ok: false as const,
        error: `Insufficient airline business balance (${cur} ${price.toLocaleString()} required). Deposit funds in Finances.`,
      };
    }

    const fleetSeq = this.state.aircraft.filter((a) => a.airlineId === airline.id).length + 1;
    const tailPrefix = airline.country === 'canada' ? 'C' : '5N';
    const tailNumber = `${tailPrefix}-${airline.iataPrefix}${String(fleetSeq).padStart(2, '0')}`;
    const aircraft: OwnedAircraft = {
      id: `ac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      airlineId: airline.id,
      ownerUid: params.uid,
      catalogId: spec.id,
      modelName: spec.modelName,
      manufacturer: spec.manufacturer,
      tailNumber,
      sizeCategory: spec.sizeCategory,
      minAirportTier: spec.minAirportTier,
      rangeKm: spec.rangeKm,
      cruiseSpeedKmh: spec.cruiseSpeedKmh,
      totalSeats: spec.totalSeats,
      cabinSeats: { ...spec.cabinSeats },
      fuelCostPerFlightNGN: spec.fuelCostPerFlightNGN,
      fuelCostPerFlightCAD: spec.fuelCostPerFlightCAD,
      weeklyMaintenanceNGN: spec.weeklyMaintenanceNGN,
      weeklyMaintenanceCAD: spec.weeklyMaintenanceCAD,
      conditionPct: 100,
      homeAirportId: homeApt.id,
      homeAirportName: homeApt.name,
      assignedRouteId: null,
      status: 'AVAILABLE',
      flightHours: 0,
      purchasedAt: new Date().toISOString(),
    };

    this.state.aircraft.unshift(aircraft);
    this.pushLedger(airline, {
      type: 'debit',
      category: 'aircraft_purchase',
      title: `Fleet Acquisition: ${spec.modelName} (${tailNumber}) stationed at ${homeApt.iataCode}`,
      currency: cur,
      amountMajor: price,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, aircraft, airline };
  }

  public maintainAircraft(params: { uid: string; aircraftId: string }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    const ac = this.state.aircraft.find((a) => a.id === params.aircraftId && a.ownerUid === params.uid);
    if (!airline || !ac) return { ok: false as const, error: 'Aircraft or airline not found.' };
    if (ac.status === 'IN_FLIGHT') return { ok: false as const, error: 'Cannot perform maintenance while aircraft is airborne.' };

    const missingPct = Math.max(5, 100 - ac.conditionPct);
    const cur = airline.currency;
    const baseCost = cur === 'CAD' ? ac.weeklyMaintenanceCAD : ac.weeklyMaintenanceNGN;
    const hasEngineer = this.state.employees.some((e) => e.airlineId === airline.id && e.roleId === 'maintenance_engineer');
    const rawCost = Math.round((baseCost * (missingPct / 35)) * (hasEngineer ? 0.75 : 1.0));
    const repairCost = Math.max(cur === 'CAD' ? 150 : 120_000, rawCost);

    if (!this.debitAirlineBalance(airline, cur, repairCost)) {
      return { ok: false as const, error: `Insufficient funds for overhaul (${cur} ${repairCost.toLocaleString()} required).` };
    }

    ac.conditionPct = 100;
    ac.status = 'AVAILABLE';
    this.pushLedger(airline, {
      type: 'debit',
      category: 'maintenance',
      title: `A-Check Maintenance & Engine Overhaul: ${ac.modelName} (${ac.tailNumber})`,
      currency: cur,
      amountMajor: repairCost,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, aircraft: ac, airline };
  }

  public hireEmployee(params: { uid: string; candidateId: string; assignedAirportId?: string }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Establish an airline first.' };

    const pool = [
      ...generateApplicantPool(airline.country, 'main'),
      ...generateApplicantPool(airline.country === 'nigeria' ? 'canada' : 'nigeria', 'intl'),
    ];
    const cand = pool.find((c) => c.candidateId === params.candidateId);
    if (!cand) return { ok: false as const, error: 'Candidate profile expired or not found.' };
    if (!cand.qualified) {
      return {
        ok: false as const,
        error: `Certification Check Failed: ${cand.name} cannot be hired as ${cand.roleTitle}. ${cand.disqualifyReason || 'Missing required license.'}`,
      };
    }

    let apt: PlayerAirport | undefined;
    if (params.assignedAirportId) {
      apt = this.state.airports.find((a) => a.id === params.assignedAirportId && a.airlineId === airline.id);
    }

    const cur = airline.currency;
    const weeklySalary = cur === 'CAD' ? cand.weeklySalaryCAD : cand.weeklySalaryNGN;
    const emp: AirlineEmployee = {
      id: `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      airlineId: airline.id,
      ownerUid: params.uid,
      name: cand.name,
      roleId: cand.roleId,
      roleTitle: cand.roleTitle,
      department: cand.department,
      qualification: cand.qualification,
      licenseCode: cand.licenseCode,
      skillRating: cand.skillRating,
      weeklySalaryMajor: weeklySalary,
      currency: cur,
      assignedAirportId: apt?.id || null,
      assignedAirportName: apt?.name || null,
      assignedFlightId: null,
      status: apt ? 'ASSIGNED' : 'AVAILABLE',
      salaryStatus: 'PENDING_FIRST_SUNDAY',
      unpaidWeeksCount: 0,
      owedAmountMajor: 0,
      totalPaidMajor: 0,
      paymentHistory: [],
      hiredAt: new Date().toISOString(),
    };

    if (apt) apt.staffAssignedCount += 1;
    this.state.employees.unshift(emp);
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, employee: emp, airline };
  }

  public assignEmployeeAirport(params: { uid: string; employeeId: string; airportId: string | null }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    const emp = this.state.employees.find((e) => e.id === params.employeeId && e.ownerUid === params.uid);
    if (!airline || !emp) return { ok: false as const, error: 'Employee not found.' };
    if (emp.status === 'ON_FLIGHT') return { ok: false as const, error: 'Cannot reassign staff currently assigned to an airborne flight.' };

    if (emp.assignedAirportId) {
      const oldApt = this.state.airports.find((a) => a.id === emp.assignedAirportId);
      if (oldApt && oldApt.staffAssignedCount > 0) oldApt.staffAssignedCount -= 1;
    }

    if (params.airportId) {
      const newApt = this.state.airports.find((a) => a.id === params.airportId && a.airlineId === airline.id);
      if (!newApt) return { ok: false as const, error: 'Target airport not found.' };
      emp.assignedAirportId = newApt.id;
      emp.assignedAirportName = newApt.name;
      emp.status = emp.assignedFlightId ? 'ASSIGNED' : 'ASSIGNED';
      newApt.staffAssignedCount += 1;
    } else {
      emp.assignedAirportId = null;
      emp.assignedAirportName = null;
      emp.status = emp.assignedFlightId ? 'ASSIGNED' : 'AVAILABLE';
    }

    this.saveState();
    return { ok: true as const, employee: emp, airline };
  }

  public settleUnpaidSalaries(params: { uid: string }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    const staff = this.state.employees.filter((e) => e.airlineId === airline.id && e.owedAmountMajor > 0);
    if (staff.length === 0) return { ok: false as const, error: 'No unpaid salary arrears pending.' };

    const cur = airline.currency;
    const totalOwed = staff.reduce((acc, s) => acc + s.owedAmountMajor, 0);
    if (!this.debitAirlineBalance(airline, cur, totalOwed)) {
      return {
        ok: false as const,
        error: `Insufficient funds to clear all arrears (${cur} ${totalOwed.toLocaleString()} required). Deposit more capital in Finances.`,
      };
    }

    const nowIso = new Date().toISOString();
    for (const emp of staff) {
      const amt = emp.owedAmountMajor;
      emp.salaryStatus = 'PAID';
      emp.unpaidWeeksCount = 0;
      emp.owedAmountMajor = 0;
      emp.totalPaidMajor += amt;
      emp.lastPaidAt = nowIso;
      emp.paymentHistory = [
        {
          id: `pay_arr_${Date.now()}_${emp.id.slice(-4)}`,
          weekKey: airline.lastPayrollWeekKey || getLatestPassedSundayWatKey(),
          amountMajor: amt,
          currency: cur,
          status: 'PAID' as const,
          paidAt: nowIso,
        },
        ...(emp.paymentHistory || []),
      ].slice(0, 24);
    }

    airline.unpaidPayrollTotalNGN = 0;
    airline.unpaidPayrollTotalCAD = 0;
    airline.ticketSalesPaused = false;
    airline.reputation = Math.min(100, airline.reputation + 4);
    this.pushLedger(airline, {
      type: 'debit',
      category: 'payroll',
      title: `Settled Unpaid Salary Arrears (${staff.length} staff)`,
      currency: cur,
      amountMajor: totalOwed,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = nowIso;
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airline, employees: this.state.employees.filter((e) => e.airlineId === airline.id) };
  }

  public dismissEmployee(params: { uid: string; employeeId: string }) {
    const emp = this.state.employees.find((e) => e.id === params.employeeId && e.ownerUid === params.uid);
    if (!emp) return { ok: false as const, error: 'Employee not found.' };
    if (emp.status === 'ON_FLIGHT' || emp.assignedFlightId) {
      return { ok: false as const, error: 'Cannot dismiss crew currently assigned to an active flight.' };
    }
    if (emp.assignedAirportId) {
      const apt = this.state.airports.find((a) => a.id === emp.assignedAirportId);
      if (apt && apt.staffAssignedCount > 0) apt.staffAssignedCount -= 1;
    }
    this.state.employees = this.state.employees.filter((e) => e.id !== params.employeeId);
    this.saveState();
    return { ok: true as const };
  }

  public purchaseCatering(params: { uid: string; itemId: CateringItemId; packsCount: number }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    const spec = CATERING_SUPPLY_CATALOG.find((c) => c.id === params.itemId);
    if (!spec) return { ok: false as const, error: 'Catering supply item not found.' };
    const packs = Math.max(1, Math.min(50, Math.round(Number(params.packsCount) || 1)));
    const cur = airline.currency;
    const totalCost = (cur === 'CAD' ? spec.packCostCAD : spec.packCostNGN) * packs;

    if (!this.debitAirlineBalance(airline, cur, totalCost)) {
      return { ok: false as const, error: `Insufficient airline funds (${cur} ${totalCost.toLocaleString()} required).` };
    }

    const totalUnits = spec.packUnits * packs;
    airline.cateringInventory = {
      ...defaultCateringStock(),
      ...(airline.cateringInventory || {}),
      [spec.id]: ((airline.cateringInventory || {})[spec.id] || 0) + totalUnits,
    };
    this.pushLedger(airline, {
      type: 'debit',
      category: 'catering',
      title: `Catering Restock: +${totalUnits} ${spec.name} (${packs} packs)`,
      currency: cur,
      amountMajor: totalCost,
      actorUsername: airline.ownerUsername,
    });
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airline };
  }

  public createRoute(params: {
    uid: string;
    originAirportId: string;
    destinationStateId: string;
    customEconomyPrice?: number;
  }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    const originApt = this.state.airports.find((a) => a.id === params.originAirportId && a.airlineId === airline.id);
    if (!originApt) return { ok: false as const, error: 'Origin airport not found in your airline.' };
    if (originApt.status !== 'OPERATIONAL') {
      return { ok: false as const, error: `${originApt.name} is still under construction and cannot launch routes yet.` };
    }

    const destMeta = DESTINATIONS_REGION_LIST.find((d) => d.stateId === params.destinationStateId);
    if (!destMeta) return { ok: false as const, error: 'Destination airport/state not recognized.' };
    if (originApt.stateId === destMeta.stateId && originApt.country === destMeta.country) {
      return { ok: false as const, error: 'Origin and destination must be different states or countries.' };
    }

    const { distanceKm, flightDurationMinutes, isInternational } = calculateAviationDistanceKm(
      originApt.stateId,
      destMeta.stateId
    );
    if (isInternational && !AIRPORT_TIER_SPECS[originApt.tier].allowsInternational) {
      return {
        ok: false as const,
        error: `${originApt.name} (${AIRPORT_TIER_SPECS[originApt.tier].name}) lacks international customs clearance. Upgrade to International Airport to fly to ${destMeta.regionName}.`,
      };
    }

    const hasCapableAircraft = this.state.aircraft.some(
      (ac) => ac.airlineId === airline.id && ac.rangeKm >= distanceKm
    );
    if (!hasCapableAircraft) {
      return {
        ok: false as const,
        error: `None of your owned aircraft can fly ${distanceKm.toLocaleString()} km! Buy a longer-range aircraft first.`,
      };
    }

    const suggested = computeSuggestedRoutePrices(distanceKm, isInternational);
    if (params.customEconomyPrice && params.customEconomyPrice > 0) {
      const econ = Math.round(params.customEconomyPrice);
      const map = airline.currency === 'CAD' ? suggested.cabinPricesCAD : suggested.cabinPricesNGN;
      map.economy = econ;
      map.premium_economy = Math.round(econ * 1.55);
      map.business = Math.round(econ * 2.75);
      map.first_class = Math.round(econ * 4.5);
    }

    const route: AirlineRoute = {
      id: `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      airlineId: airline.id,
      ownerUid: params.uid,
      originAirportId: originApt.id,
      originAirportName: originApt.name,
      originIata: originApt.iataCode,
      originStateId: originApt.stateId,
      originRegionName: originApt.regionName,
      originCountry: originApt.country,
      destinationStateId: destMeta.stateId,
      destinationRegionName: destMeta.regionName,
      destinationAirportName: destMeta.airportName,
      destinationIata: destMeta.iata,
      destinationCountry: destMeta.country,
      distanceKm,
      flightDurationMinutes,
      isInternational,
      isActive: true,
      suggestedEconomyNGN: suggested.cabinPricesNGN.economy,
      suggestedEconomyCAD: suggested.cabinPricesCAD.economy,
      cabinPricesNGN: suggested.cabinPricesNGN,
      cabinPricesCAD: suggested.cabinPricesCAD,
      promoDiscountPct: 0,
      totalFlightsFlown: 0,
      totalRevenueNGN: 0,
      totalRevenueCAD: 0,
      createdAt: new Date().toISOString(),
    };

    this.state.routes.unshift(route);
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, route, airline };
  }

  public updateRoutePricing(params: {
    uid: string;
    routeId: string;
    cabinPricesNGN?: Record<CabinClassId, number>;
    cabinPricesCAD?: Record<CabinClassId, number>;
    promoDiscountPct?: number;
    promoLabel?: string;
    isActive?: boolean;
  }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    const route = this.state.routes.find((r) => r.id === params.routeId && r.ownerUid === params.uid);
    if (!airline || !route) return { ok: false as const, error: 'Route not found.' };

    if (params.cabinPricesNGN) route.cabinPricesNGN = { ...route.cabinPricesNGN, ...params.cabinPricesNGN };
    if (params.cabinPricesCAD) route.cabinPricesCAD = { ...route.cabinPricesCAD, ...params.cabinPricesCAD };
    if (typeof params.promoDiscountPct === 'number') {
      route.promoDiscountPct = Math.max(0, Math.min(50, Math.round(params.promoDiscountPct)));
    }
    if (params.promoLabel !== undefined) route.promoLabel = params.promoLabel.slice(0, 40);
    if (typeof params.isActive === 'boolean') route.isActive = params.isActive;

    // Also update upcoming unflown flights on this route
    for (const fl of this.state.flights) {
      if (fl.routeId === route.id && fl.status === 'SCHEDULED') {
        fl.cabinPricesNGN = { ...route.cabinPricesNGN };
        fl.cabinPricesCAD = { ...route.cabinPricesCAD };
        fl.promoDiscountPct = route.promoDiscountPct;
        fl.updatedAt = new Date().toISOString();
      }
    }

    this.saveState();
    return { ok: true as const, route };
  }

  public scheduleFlight(params: {
    uid: string;
    routeId: string;
    aircraftId: string;
    pilotId: string;
    copilotId?: string;
    cabinCrewIds?: string[];
    departureDelayMinutes: number;
    recurring: 'NONE' | 'DAILY' | 'WEEKLY';
    cateringPlan?: Partial<Record<CateringItemId, number>>;
  }) {
    this.refreshOperationalLifecycle();
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    if (airline.ticketSalesPaused) {
      return { ok: false as const, error: 'Flight dispatch & ticket sales are paused due to unpaid staff arrears. Settle salaries in Employees first.' };
    }

    const route = this.state.routes.find((r) => r.id === params.routeId && r.airlineId === airline.id);
    if (!route || !route.isActive) return { ok: false as const, error: 'Selected route is inactive or not found.' };

    const originApt = this.state.airports.find((a) => a.id === route.originAirportId);
    if (!originApt || originApt.status !== 'OPERATIONAL') {
      return { ok: false as const, error: 'Departure airport is still under construction.' };
    }

    const ac = this.state.aircraft.find((a) => a.id === params.aircraftId && a.airlineId === airline.id);
    if (!ac) return { ok: false as const, error: 'Aircraft not found.' };
    if (ac.status === 'MAINTENANCE_REQUIRED' || ac.conditionPct < 40) {
      return { ok: false as const, error: `${ac.modelName} (${ac.tailNumber}) requires maintenance (${ac.conditionPct}% condition) before flying.` };
    }
    if (ac.rangeKm < route.distanceKm) {
      return { ok: false as const, error: `${ac.modelName} range (${ac.rangeKm} km) is shorter than route distance (${route.distanceKm} km).` };
    }
    if (airportTierIndex(originApt.tier) < airportTierIndex(ac.minAirportTier)) {
      return { ok: false as const, error: `${originApt.name} runway cannot handle ${ac.modelName}.` };
    }

    const delayMin = Math.max(2, Math.min(72 * 60, Math.round(Number(params.departureDelayMinutes) || 10)));
    const depTs = Date.now() + delayMin * 60 * 1000;
    const arrTs = depTs + route.flightDurationMinutes * 60 * 1000;

    // Aircraft turnaround overlap check
    const acOverlap = this.state.flights.find(
      (f) =>
        f.aircraftId === ac.id &&
        (f.status === 'SCHEDULED' || f.status === 'BOARDING' || f.status === 'DEPARTED') &&
        depTs < f.arrivalTimestamp + TURNAROUND_BUFFER_MS &&
        arrTs + TURNAROUND_BUFFER_MS > f.departureTimestamp
    );
    if (acOverlap) {
      return {
        ok: false as const,
        error: `Aircraft overlap conflict: ${ac.tailNumber} is already scheduled on ${acOverlap.flightNumber} during this window.`,
      };
    }

    // Crew validation & overlap check
    const pilot = this.state.employees.find((e) => e.id === params.pilotId && e.airlineId === airline.id);
    if (!pilot || pilot.roleId !== 'pilot') {
      return { ok: false as const, error: 'Assign a certified Captain / Pilot to schedule this flight.' };
    }

    const copilot = params.copilotId
      ? this.state.employees.find((e) => e.id === params.copilotId && e.airlineId === airline.id && (e.roleId === 'copilot' || e.roleId === 'pilot'))
      : undefined;
    if (ac.totalSeats > 20 && !copilot) {
      return { ok: false as const, error: `${ac.modelName} carries ${ac.totalSeats} seats and requires a Co-pilot / First Officer.` };
    }

    const cabinCrewList = (params.cabinCrewIds || [])
      .map((id) => this.state.employees.find((e) => e.id === id && e.airlineId === airline.id && (e.roleId === 'cabin_crew' || e.roleId === 'flight_attendant')))
      .filter(Boolean) as AirlineEmployee[];
    if (cabinCrewList.length === 0) {
      return { ok: false as const, error: 'Assign at least 1 Flight Attendant / Cabin Crew member to schedule this flight.' };
    }

    const assignedIds = [pilot.id, copilot?.id, ...cabinCrewList.map((c) => c.id)].filter(Boolean) as string[];
    for (const cid of assignedIds) {
      const empOverlap = this.state.flights.find(
        (f) =>
          (f.status === 'SCHEDULED' || f.status === 'BOARDING' || f.status === 'DEPARTED') &&
          [f.pilotId, f.copilotId, ...(f.cabinCrewIds || [])].includes(cid) &&
          depTs < f.arrivalTimestamp + TURNAROUND_BUFFER_MS &&
          arrTs + TURNAROUND_BUFFER_MS > f.departureTimestamp
      );
      if (empOverlap) {
        const empObj = this.state.employees.find((e) => e.id === cid);
        return {
          ok: false as const,
          error: `Crew conflict: ${empObj?.name || 'Crew member'} is already on flight ${empOverlap.flightNumber}.`,
        };
      }
    }

    // Validate & deduct catering inventory allocation
    const cleanCatering: Record<CateringItemId, number> = defaultCateringStock();
    let cateringScore = 25;
    for (const catItem of CATERING_SUPPLY_CATALOG) {
      const qty = Math.max(0, Math.round(Number(params.cateringPlan?.[catItem.id] || 0)));
      if (qty > 0) {
        const available = (airline.cateringInventory || {})[catItem.id] || 0;
        if (qty > available) {
          return {
            ok: false as const,
            error: `Insufficient ${catItem.name} in catering inventory (requested ${qty}, in stock ${available}). Restock in Catering & Supplies.`,
          };
        }
        cleanCatering[catItem.id] = qty;
        cateringScore += Math.min(20, Math.round((qty / Math.max(10, ac.totalSeats * 0.5)) * catItem.unitQualityPoints));
      }
    }
    for (const catId of Object.keys(cleanCatering) as CateringItemId[]) {
      if (cleanCatering[catId] > 0) {
        airline.cateringInventory[catId] = Math.max(0, (airline.cateringInventory[catId] || 0) - cleanCatering[catId]);
      }
    }

    // Debit operational fuel dispatch
    const cur = airline.currency;
    const fuelCost = cur === 'CAD' ? ac.fuelCostPerFlightCAD : ac.fuelCostPerFlightNGN;
    if (!this.debitAirlineBalance(airline, cur, fuelCost)) {
      return {
        ok: false as const,
        error: `Insufficient funds for Aviation Jet A-1 Fuel dispatch (${cur} ${fuelCost.toLocaleString()} required).`,
      };
    }

    const seqNum = 100 + this.state.flights.filter((f) => f.airlineId === airline.id).length + 1;
    const flightNumber = `${airline.iataPrefix}-${seqNum}`;
    const gateNum = `G${1 + (seqNum % Math.max(1, originApt.gatesCount))}`;
    const depTimeLabel = new Date(depTs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }) + ' WAT';

    const flight: FlightSchedule = {
      id: `flt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      flightNumber,
      airlineId: airline.id,
      airlineName: airline.name,
      airlineLogo: airline.logoIcon,
      airlineBrandColor: airline.brandColor,
      airlineReputation: airline.reputation,
      ownerUid: params.uid,
      ownerUsername: airline.ownerUsername,
      routeId: route.id,
      originAirportId: originApt.id,
      originAirportName: originApt.name,
      originIata: originApt.iataCode,
      originStateId: route.originStateId,
      originCountry: route.originCountry,
      destinationStateId: route.destinationStateId,
      destinationAirportName: route.destinationAirportName,
      destinationIata: route.destinationIata,
      destinationCountry: route.destinationCountry,
      distanceKm: route.distanceKm,
      flightDurationMinutes: route.flightDurationMinutes,
      isInternational: route.isInternational,
      aircraftId: ac.id,
      aircraftModel: ac.modelName,
      tailNumber: ac.tailNumber,
      pilotId: pilot.id,
      pilotName: pilot.name,
      copilotId: copilot?.id,
      copilotName: copilot?.name,
      cabinCrewIds: cabinCrewList.map((c) => c.id),
      cabinCrewNames: cabinCrewList.map((c) => c.name),
      gateNumber: gateNum,
      departureTimestamp: depTs,
      arrivalTimestamp: arrTs,
      departureTimeLabel: depTimeLabel,
      recurring: params.recurring || 'NONE',
      currency: cur,
      cabinPricesNGN: { ...route.cabinPricesNGN },
      cabinPricesCAD: { ...route.cabinPricesCAD },
      promoDiscountPct: route.promoDiscountPct || 0,
      cabinTotalSeats: { ...ac.cabinSeats },
      cabinBookedSeats: { economy: 0, premium_economy: 0, business: 0, first_class: 0 },
      npcBookedCount: 0,
      playerBookedCount: 0,
      fuelCostMajor: fuelCost,
      cateringPlan: cleanCatering,
      cateringScore: Math.min(100, cateringScore),
      status: 'SCHEDULED',
      visibility: 'public',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    ac.status = 'SCHEDULED';
    for (const cid of assignedIds) {
      const emp = this.state.employees.find((e) => e.id === cid);
      if (emp) {
        emp.assignedFlightId = flight.id;
        emp.status = 'ASSIGNED';
      }
    }

    this.pushLedger(airline, {
      type: 'debit',
      category: 'fuel_ops',
      title: `Jet A-1 Fuel & Dispatch: ${flightNumber} (${route.originIata} → ${route.destinationIata})`,
      currency: cur,
      amountMajor: fuelCost,
      actorUsername: airline.ownerUsername,
    });
    this.state.flights.unshift(flight);
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, flight, airline };
  }

  public bookPlayerTicket(params: {
    passengerUid: string;
    passengerUsername: string;
    flightId: string;
    cabinClass: CabinClassId;
    hasInternationalVisa?: boolean;
    economy: EconomyEngine;
    requestId?: string;
  }) {
    this.refreshOperationalLifecycle();
    if (!params.passengerUid || params.passengerUid === 'guest') {
      return { ok: false as const, error: 'Sign in with your citizen account to book player airline flights.' };
    }
    const flight = this.state.flights.find((f) => f.id === params.flightId);
    if (!flight || (flight.status !== 'SCHEDULED' && flight.status !== 'BOARDING')) {
      return { ok: false as const, error: 'Flight is no longer open for bookings.' };
    }
    const airline = this.state.airlines.find((a) => a.id === flight.airlineId);
    if (!airline || !isRealCitizenRecord(airline)) {
      return { ok: false as const, error: 'Operating player airline not found.' };
    }
    if (airline.ticketSalesPaused) {
      return { ok: false as const, error: 'Ticket sales are temporarily paused for this airline.' };
    }
    if (flight.isInternational && !params.hasInternationalVisa) {
      return { ok: false as const, error: 'Valid international Visa / Permit clearance is required for this route. Check the Immigration App.' };
    }

    const existingDup = this.state.bookings.find(
      (b) => b.flightId === flight.id && b.passengerUid === params.passengerUid && b.status !== 'CANCELLED'
    );
    if (existingDup) {
      return { ok: false as const, error: `You already hold ticket ${existingDup.ticketCode} on flight ${flight.flightNumber}.` };
    }

    const totalInCabin = flight.cabinTotalSeats[params.cabinClass] || 0;
    const bookedInCabin = flight.cabinBookedSeats[params.cabinClass] || 0;
    if (totalInCabin <= 0 || bookedInCabin >= totalInCabin) {
      return { ok: false as const, error: `No seats left in ${params.cabinClass.replace('_', ' ')} class.` };
    }

    const baseFare = flight.currency === 'CAD'
      ? flight.cabinPricesCAD[params.cabinClass]
      : flight.cabinPricesNGN[params.cabinClass];
    const farePaid = Math.max(1, Math.round(baseFare * (1 - (flight.promoDiscountPct || 0) / 100)));

    const debit = params.economy.debitMinor({
      uid: params.passengerUid,
      currency: flight.currency,
      amountMinor: majorToMinor(farePaid),
      category: 'flight',
      title: `${airline.name} (${flight.flightNumber}) ${flight.originIata} → ${flight.destinationIata}`,
    });
    if (!debit.ok) return { ok: false as const, error: debit.error };

    flight.cabinBookedSeats[params.cabinClass] = bookedInCabin + 1;
    flight.playerBookedCount += 1;
    flight.updatedAt = new Date().toISOString();

    airline.totalPlayerPassengers += 1;
    this.creditAirlineBalance(airline, flight.currency, farePaid);
    this.pushLedger(airline, {
      type: 'credit',
      category: 'ticket_player',
      title: `Citizen Passenger @${params.passengerUsername} · ${flight.flightNumber} [${params.cabinClass.replace('_', ' ')}]`,
      currency: flight.currency,
      amountMajor: farePaid,
      actorUsername: params.passengerUsername,
    });

    const route = this.state.routes.find((r) => r.id === flight.routeId);
    if (route) {
      if (flight.currency === 'CAD') route.totalRevenueCAD += farePaid;
      else route.totalRevenueNGN += farePaid;
    }

    const seatIdx = Object.values(flight.cabinBookedSeats).reduce((a, b) => a + b, 0);
    const seatLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const nowIso = new Date().toISOString();
    const booking: FlightBooking = {
      id: `bkg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ticketCode: `NJA-${Math.floor(100000 + Math.random() * 899999)}`,
      flightId: flight.id,
      flightNumber: flight.flightNumber,
      airlineId: airline.id,
      airlineName: airline.name,
      airlineOwnerUsername: airline.ownerUsername,
      passengerType: 'player',
      passengerUid: params.passengerUid,
      passengerName: params.passengerUsername,
      cabinClass: params.cabinClass,
      seatNumber: `${Math.max(1, Math.ceil(seatIdx / 6))}${seatLetters[seatIdx % 6]}`,
      currency: flight.currency,
      farePaidMajor: farePaid,
      originAirportName: flight.originAirportName,
      originIata: flight.originIata,
      originStateId: flight.originStateId,
      destinationAirportName: flight.destinationAirportName,
      destinationIata: flight.destinationIata,
      destinationStateId: flight.destinationStateId,
      isInternational: flight.isInternational,
      departureTimestamp: flight.departureTimestamp,
      status: 'BOOKED',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.bookings.unshift(booking);
    if (this.state.bookings.length > MAX_BOOKINGS_STORED) {
      this.state.bookings = this.state.bookings.slice(0, MAX_BOOKINGS_STORED);
    }
    airline.updatedAt = nowIso;
    airline.updatedAtMs = Date.now();
    this.saveState();

    return { ok: true as const, booking, flight, airline, account: debit.account };
  }

  public advanceBookingStage(params: {
    uid: string;
    bookingId: string;
    nextStatus: FlightBooking['status'];
  }) {
    const b = this.state.bookings.find((item) => item.id === params.bookingId && item.passengerUid === params.uid);
    if (!b) return { ok: false as const, error: 'Ticket booking not found.' };
    b.status = params.nextStatus;
    b.updatedAt = new Date().toISOString();
    if (params.nextStatus === 'COMPLETED') {
      const flight = this.state.flights.find((f) => f.id === b.flightId);
      if (flight && flight.status !== 'COMPLETED') {
        flight.status = 'COMPLETED';
        flight.updatedAt = new Date().toISOString();
        this.finalizeCompletedFlight(flight);
      }
    }
    this.saveState();
    return { ok: true as const, booking: b };
  }

  public submitAirlineReview(params: {
    uid: string;
    username: string;
    bookingId: string;
    rating: number;
    comment: string;
  }) {
    const b = this.state.bookings.find((item) => item.id === params.bookingId && item.passengerUid === params.uid);
    if (!b) return { ok: false as const, error: 'Ticket booking not found.' };
    if (b.reviewed) return { ok: false as const, error: 'You already rated this flight.' };
    const airline = this.state.airlines.find((a) => a.id === b.airlineId);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };

    const stars = Math.max(1, Math.min(5, Math.round(Number(params.rating) || 5)));
    const review: AirlineReview = {
      id: `rev_${Date.now()}`,
      passengerUid: params.uid,
      passengerUsername: params.username,
      flightId: b.flightId,
      rating: stars,
      comment: (params.comment || 'Smooth boarding and crew hospitality.').trim().slice(0, 200),
      createdAt: new Date().toISOString(),
    };
    b.reviewed = true;
    airline.reviews = [review, ...(airline.reviews || [])].slice(0, 80);
    const repDelta = (stars - 3) * 1.4;
    airline.reputation = Math.max(15, Math.min(100, Math.round((airline.reputation + repDelta) * 10) / 10));
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airline, review };
  }

  public updateAirlineSettings(params: {
    uid: string;
    name?: string;
    description?: string;
    logoIcon?: string;
    brandColor?: string;
    accentColor?: string;
    ticketSalesPaused?: boolean;
  }) {
    const airline = this.state.airlines.find((a) => a.ownerUid === params.uid);
    if (!airline) return { ok: false as const, error: 'Airline not found.' };
    if (params.name && params.name.trim().length >= 2) {
      const cleanName = params.name.trim().slice(0, 72);
      if (this.state.airlines.some((a) => a.id !== airline.id && a.name.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false as const, error: 'Another player airline already uses that name.' };
      }
      airline.name = cleanName;
      this.state.airports.forEach((apt) => {
        if (apt.airlineId === airline.id) apt.airlineName = cleanName;
      });
      this.state.flights.forEach((fl) => {
        if (fl.airlineId === airline.id) fl.airlineName = cleanName;
      });
    }
    if (params.description !== undefined) airline.description = params.description.trim().slice(0, 220);
    if (params.logoIcon) airline.logoIcon = params.logoIcon;
    if (params.brandColor) airline.brandColor = params.brandColor;
    if (params.accentColor) airline.accentColor = params.accentColor;
    if (typeof params.ticketSalesPaused === 'boolean' && (airline.unpaidPayrollTotalNGN === 0 && airline.unpaidPayrollTotalCAD === 0)) {
      airline.ticketSalesPaused = params.ticketSalesPaused;
    }
    airline.updatedAt = new Date().toISOString();
    airline.updatedAtMs = Date.now();
    this.saveState();
    return { ok: true as const, airline };
  }
}

export const airlineEngine = new AirlineEngine();
