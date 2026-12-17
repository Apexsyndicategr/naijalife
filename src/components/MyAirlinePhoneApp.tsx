/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Compass,
  DollarSign,
  MapPin,
  Navigation,
  Plane,
  RefreshCw,
  Route,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  Utensils,
  Wrench,
} from 'lucide-react';
import {
  AIRCRAFT_CATALOG,
  AIRLINE_ESTABLISH_FEE_CAD,
  AIRLINE_ESTABLISH_FEE_NGN,
  AIRLINE_LOGOS,
  AIRLINE_ROLE_CATALOG,
  AIRPORT_TIER_ORDER,
  AIRPORT_TIER_SPECS,
  CABIN_META,
  CATERING_SUPPLY_CATALOG,
  DESTINATIONS_REGION_LIST,
  generateApplicantPool,
  NPC_PASSENGER_ARCHETYPES,
} from '../data/airlineCatalog';
import {
  AirlineRoleId,
  AirportTierId,
  CabinClassId,
  CateringItemId,
  UserProfile,
} from '../types/game';
import {
  assignAirlineEmployeeAirport,
  bookPlayerAirlineTicket,
  buildPlayerAirport,
  buyAirlineAircraft,
  buyAirlineCatering,
  createAirlineRoute,
  dismissAirlineEmployee,
  establishPlayerAirline,
  fetchMyAirlineDashboard,
  hireAirlineEmployee,
  maintainAirlineAircraft,
  OwnerAirlineDashboardSnapshot,
  scheduleAirlineFlight,
  settleAirlineUnpaidSalaries,
  transferAirlineBusinessFunds,
  updateAirlineCompanySettings,
  updateAirlineRoutePricing,
  upgradePlayerAirport,
} from '../services/airlineService';
import { formatCAD, formatNaira } from '../utils/formatNaira';

type AirlineSection =
  | 'overview'
  | 'airports'
  | 'fleet'
  | 'employees'
  | 'routes'
  | 'schedules'
  | 'pricing'
  | 'catering'
  | 'finances'
  | 'analytics'
  | 'settings';

export interface MyAirlinePhoneAppProps {
  userProfile: UserProfile;
  currentStateId: string;
  onUpdateUserProfile: (updated: UserProfile) => void;
  onShowToast: (msg: string) => void;
  onFlyToLocation?: (x: number, y: number, label: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

const BRAND_COLORS = ['#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0f766e', '#be123c'];

export const MyAirlinePhoneApp: React.FC<MyAirlinePhoneAppProps> = ({
  userProfile,
  currentStateId,
  onUpdateUserProfile,
  onShowToast,
  onFlyToLocation,
  triggerSound,
}) => {
  const [section, setSection] = useState<AirlineSection>('overview');
  const [dash, setDash] = useState<OwnerAirlineDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Establish Airline Wizard State
  const defaultCountry: 'nigeria' | 'canada' = currentStateId === 'canada' ? 'canada' : 'nigeria';
  const [estName, setEstName] = useState('');
  const [estIata, setEstIata] = useState('');
  const [estLogo, setEstLogo] = useState(AIRLINE_LOGOS[0].icon);
  const [estBrandColor, setEstBrandColor] = useState(BRAND_COLORS[0]);
  const [estCountry, setEstCountry] = useState<'nigeria' | 'canada'>(defaultCountry);
  const [estHqStateId, setEstHqStateId] = useState(defaultCountry === 'canada' ? 'canada' : currentStateId || 'lagos');
  const [estCurrency, setEstCurrency] = useState<'NGN' | 'CAD'>(defaultCountry === 'canada' ? 'CAD' : 'NGN');
  const [estDesc, setEstDesc] = useState('Citizen-owned commercial passenger carrier delivering punctual domestic and international aviation.');

  // Build Airport State
  const [aptName, setAptName] = useState('');
  const [aptIata, setAptIata] = useState('');
  const [aptTier, setAptTier] = useState<AirportTierId>('regional');
  const [aptStateId, setAptStateId] = useState(currentStateId || 'lagos');
  const [aptCity, setAptCity] = useState('');
  const [aptX, setAptX] = useState<number>(38);
  const [aptY, setAptY] = useState<number>(72);

  // Aircraft Purchase State
  const [selectedAcHomeAptId, setSelectedAcHomeAptId] = useState<string>('');
  const [acCategoryFilter, setAcCategoryFilter] = useState<string>('all');

  // Employees State
  const [empTab, setEmpTab] = useState<'roster' | 'recruit'>('roster');
  const [roleFilter, setRoleFilter] = useState<'all' | AirlineRoleId>('all');
  const [recruitAirportId, setRecruitAirportId] = useState<string>('');

  // Routes & Pricing State
  const [routeOriginId, setRouteOriginId] = useState<string>('');
  const [routeDestStateId, setRouteDestStateId] = useState<string>('fct');
  const [editingPricingRouteId, setEditingPricingRouteId] = useState<string>('');
  const [priceDraft, setPriceDraft] = useState<Record<CabinClassId, number>>({
    economy: 120000,
    premium_economy: 185000,
    business: 330000,
    first_class: 540000,
  });
  const [promoDraftPct, setPromoDraftPct] = useState<number>(0);
  const [promoDraftLabel, setPromoDraftLabel] = useState<string>('');

  // Flight Scheduling State
  const [schedRouteId, setSchedRouteId] = useState<string>('');
  const [schedAircraftId, setSchedAircraftId] = useState<string>('');
  const [schedPilotId, setSchedPilotId] = useState<string>('');
  const [schedCopilotId, setSchedCopilotId] = useState<string>('');
  const [schedCrewIds, setSchedCrewIds] = useState<string[]>([]);
  const [schedDelayMin, setSchedDelayMin] = useState<number>(8);
  const [schedRecurring, setSchedRecurring] = useState<'NONE' | 'DAILY' | 'WEEKLY'>('NONE');
  const [schedCatering, setSchedCatering] = useState<Partial<Record<CateringItemId, number>>>({
    bottled_water: 20,
    light_snacks: 15,
  });

  // Finances State
  const [fundDir, setFundDir] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [fundAmount, setFundAmount] = useState<string>('50000000');

  // Settings State
  const [setName, setSetName] = useState('');
  const [setDesc, setSetDesc] = useState('');
  const [setLogo, setSetLogo] = useState('✈️');
  const [setColor, setSetColor] = useState('#0284c7');

  const loadDashboard = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchMyAirlineDashboard(userProfile);
      setDash(data);
      if (data.airports.length > 0) {
        if (!selectedAcHomeAptId) setSelectedAcHomeAptId(data.airports[0].id);
        if (!routeOriginId) setRouteOriginId(data.airports[0].id);
        if (!recruitAirportId) setRecruitAirportId(data.airports[0].id);
      }
      if (data.routes.length > 0 && !schedRouteId) {
        setSchedRouteId(data.routes[0].id);
      }
      if (data.airline) {
        setSetName((prev) => prev || data.airline!.name);
        setSetDesc((prev) => prev || data.airline!.description);
        setSetLogo(data.airline.logoIcon);
        setSetColor(data.airline.brandColor);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard(false);
    const id = setInterval(() => void loadDashboard(true), 12_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid]);

  const airline = dash?.airline || null;
  const isCad = airline ? airline.currency === 'CAD' : estCurrency === 'CAD';
  const fmtMoney = (amt: number, cur?: 'NGN' | 'CAD') => {
    const c = cur || (isCad ? 'CAD' : 'NGN');
    return c === 'CAD' ? formatCAD(amt) : formatNaira(amt);
  };

  const applyAccountUpdate = (account: any) => {
    if (!account) return;
    onUpdateUserProfile({
      ...userProfile,
      bankNaira: typeof account.bankNaira === 'number' ? account.bankNaira : userProfile.bankNaira,
      bankCAD: typeof account.bankCAD === 'number' ? account.bankCAD : userProfile.bankCAD,
      ngnKobo: account.ngnKobo || userProfile.ngnKobo,
      cadCents: account.cadCents || userProfile.cadCents,
      receipts: Array.isArray(account.receipts) ? account.receipts : userProfile.receipts,
    });
  };

  const applicantPool = useMemo(() => {
    const country = airline?.country || 'nigeria';
    return generateApplicantPool(country, 'main').filter((c) => roleFilter === 'all' || c.roleId === roleFilter);
  }, [airline?.country, roleFilter]);

  const handleEstablish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('establish');
    try {
      const out = await establishPlayerAirline(userProfile, {
        name: estName,
        iataPrefix: estIata,
        logoIcon: estLogo,
        brandColor: estBrandColor,
        accentColor: '#fbbf44',
        description: estDesc,
        country: estCountry,
        headquartersStateId: estHqStateId,
        currency: estCurrency,
      });
      if (!out.success) {
        onShowToast(out.error || 'Could not establish airline.');
        triggerSound?.('alert');
        return;
      }
      applyAccountUpdate(out.account);
      onShowToast(`✈️ ${out.airline.name} incorporated! Deposit operating capital in Finances to build your first hub.`);
      triggerSound?.('success');
      await loadDashboard(true);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-xs text-zinc-400 font-mono">
        Loading Aviation Authority Registry...
      </div>
    );
  }

  // =========================================================================
  // NO AIRLINE YET: INCORPORATION WIZARD (STRICTLY REAL PLAYERS)
  // =========================================================================
  if (!airline) {
    const estFee = estCurrency === 'CAD' ? AIRLINE_ESTABLISH_FEE_CAD : AIRLINE_ESTABLISH_FEE_NGN;
    const regionsForCountry = DESTINATIONS_REGION_LIST.filter((d) => d.country === estCountry);

    return (
      <div className="space-y-4 text-left">
        <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-950/90 via-slate-950 to-zinc-950 border border-sky-500/40 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-xl">
              ✈️
            </div>
            <div>
              <h2 className="text-sm font-black text-white tracking-tight">Establish Your Airline</h2>
              <p className="text-[11px] text-sky-300">
                100% Player-Owned Commercial Aviation · NPC &amp; Real Citizen Passengers
              </p>
            </div>
          </div>
          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Incorporate an official airline company, build physical airports across states &amp; provinces, buy aircraft, hire licensed pilots &amp; crew, and operate profitable passenger flights.
          </p>
          <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs font-mono">
            <span className="text-zinc-400">AOC Charter &amp; Incorporation Fee:</span>
            <span className="font-black text-amber-300 tabular-nums">{fmtMoney(estFee, estCurrency)}</span>
          </div>
        </div>

        <form onSubmit={handleEstablish} className="space-y-3 p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800">
          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Airline Company Name</label>
            <input
              type="text"
              value={estName}
              onChange={(e) => setEstName(e.target.value)}
              placeholder="e.g. Eko Skyways, Maple Horizon Air"
              required
              minLength={2}
              maxLength={64}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Airline Code (2-3 letters)</label>
              <input
                type="text"
                value={estIata}
                onChange={(e) => setEstIata(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))}
                placeholder="EKO"
                required
                minLength={2}
                maxLength={3}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono uppercase text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Operating Currency</label>
              <select
                value={estCurrency}
                onChange={(e) => {
                  const cur = e.target.value === 'CAD' ? 'CAD' : 'NGN';
                  setEstCurrency(cur);
                  const c = cur === 'CAD' ? 'canada' : 'nigeria';
                  setEstCountry(c);
                  setEstHqStateId(c === 'canada' ? 'canada' : 'lagos');
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              >
                <option value="NGN">Nigeria (₦ NGN)</option>
                <option value="CAD">Canada ($ CAD)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Headquarters Region</label>
            <select
              value={estHqStateId}
              onChange={(e) => setEstHqStateId(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              {regionsForCountry.map((r) => (
                <option key={r.stateId} value={r.stateId}>
                  {r.city} ({r.regionName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Airline Crest &amp; Tail Livery</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {AIRLINE_LOGOS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setEstLogo(l.icon)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer transition-all ${
                    estLogo === l.icon ? 'bg-sky-500/20 border-sky-400 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  {l.icon}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {BRAND_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setEstBrandColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                    estBrandColor === hex ? 'border-white scale-110' : 'border-transparent opacity-75'
                  }`}
                  aria-label={`Color ${hex}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Mission &amp; Brand Tagline</label>
            <textarea
              value={estDesc}
              onChange={(e) => setEstDesc(e.target.value)}
              rows={2}
              maxLength={220}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <button
            type="submit"
            disabled={Boolean(busyAction)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-black text-xs cursor-pointer shadow-lg disabled:opacity-50"
          >
            {busyAction === 'establish'
              ? 'Incorporating Airline...'
              : `Incorporate Airline (${fmtMoney(estFee, estCurrency)})`}
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // ESTABLISHED AIRLINE COMMAND CENTER (11 SECTIONS)
  // =========================================================================
  const cur = airline.currency;
  const bizBalance = cur === 'CAD' ? airline.businessBalanceCAD : airline.businessBalanceNGN;
  const totalRev = cur === 'CAD' ? airline.totalRevenueCAD : airline.totalRevenueNGN;
  const totalExp = cur === 'CAD' ? airline.totalExpensesCAD : airline.totalExpensesNGN;
  const netProfit = totalRev - totalExp;
  const unpaidTotal = cur === 'CAD' ? airline.unpaidPayrollTotalCAD : airline.unpaidPayrollTotalNGN;

  const airports = dash?.airports || [];
  const fleet = dash?.aircraft || [];
  const employees = dash?.employees || [];
  const routes = dash?.routes || [];
  const flights = dash?.flights || [];

  const upcomingFlights = flights.filter((f) => f.status === 'SCHEDULED' || f.status === 'BOARDING' || f.status === 'DEPARTED');
  const operationalAirports = airports.filter((a) => a.status === 'OPERATIONAL');

  const navItems: { id: AirlineSection; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'airports', label: 'My Airports', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'fleet', label: 'Aircraft Fleet', icon: <Plane className="w-3.5 h-3.5" /> },
    { id: 'employees', label: 'Employees', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'routes', label: 'Flight Routes', icon: <Route className="w-3.5 h-3.5" /> },
    { id: 'schedules', label: 'Flight Schedules', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'pricing', label: 'Ticket Pricing', icon: <Tag className="w-3.5 h-3.5" /> },
    { id: 'catering', label: 'Catering & Supplies', icon: <Utensils className="w-3.5 h-3.5" /> },
    { id: 'finances', label: 'Finances', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'analytics', label: 'Business Analytics', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const handleTransferFunds = async () => {
    const amt = Math.round(Number(fundAmount) || 0);
    if (amt <= 0 || busyAction) return;
    setBusyAction('funds');
    try {
      const out = await transferAirlineBusinessFunds(userProfile, {
        direction: fundDir,
        amountMajor: amt,
        currency: cur,
      });
      if (!out.success) {
        onShowToast(out.error || 'Transfer failed.');
        triggerSound?.('alert');
        return;
      }
      applyAccountUpdate(out.account);
      onShowToast(`${fundDir === 'DEPOSIT' ? 'Deposited' : 'Withdrew'} ${fmtMoney(amt)} ${fundDir === 'DEPOSIT' ? 'to airline treasury' : 'to personal Bank'}.`);
      triggerSound?.('coin');
      await loadDashboard(true);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-3 text-left">
      {/* Corporate Header */}
      <div
        className="p-3.5 rounded-2xl border border-white/15 shadow-xl relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${airline.brandColor}44 0%, #090d16 70%)` }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl border border-white/25 shadow-inner shrink-0"
              style={{ backgroundColor: airline.brandColor }}
            >
              {airline.logoIcon}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-black text-white leading-tight">{airline.name}</h2>
                <span className="text-[10px] font-mono font-black text-amber-300">[{airline.iataPrefix}]</span>
              </div>
              <div className="text-[10px] text-zinc-300 font-mono">
                CEO @{airline.ownerUsername} · HQ {airline.headquartersLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard(false)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer"
            title="Refresh Airline Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono">
          <div className="p-2 rounded-xl bg-black/50 border border-white/10">
            <span className="text-[9px] text-zinc-400 uppercase block">Business Treasury</span>
            <span className="text-sm font-black text-emerald-400 tabular-nums">{fmtMoney(bizBalance)}</span>
          </div>
          <div className="p-2 rounded-xl bg-black/50 border border-white/10">
            <span className="text-[9px] text-zinc-400 uppercase block">Reputation</span>
            <span className="text-sm font-black text-amber-300 tabular-nums">{airline.reputation.toFixed(1)} / 100</span>
          </div>
        </div>
      </div>

      {/* Unpaid Salary Alert Banner */}
      {unpaidTotal > 0 && (
        <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/60 flex items-center justify-between gap-2">
          <div className="text-[11px] text-rose-200">
            <strong className="block text-rose-300">Payroll Arrears Alert ({fmtMoney(unpaidTotal)})</strong>
            Ticket sales paused until unpaid Sunday staff wages are cleared.
          </div>
          <button
            type="button"
            onClick={() => setSection('employees')}
            className="px-2.5 py-1.5 rounded-lg bg-rose-500 text-white text-[10px] font-black cursor-pointer shrink-0"
          >
            Pay Staff
          </button>
        </div>
      )}

      {/* 11-Section Horizontal Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
              section === item.id
                ? 'bg-sky-500 text-zinc-950 border-sky-400 font-black shadow'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* =================================================================
          1. OVERVIEW
          ================================================================= */}
      {section === 'overview' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <span className="text-[9px] text-zinc-500 uppercase block">Total Revenue</span>
              <span className="text-sm font-black text-emerald-400 tabular-nums">{fmtMoney(totalRev)}</span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <span className="text-[9px] text-zinc-500 uppercase block">Total Expenses</span>
              <span className="text-sm font-black text-amber-400 tabular-nums">{fmtMoney(totalExp)}</span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <span className="text-[9px] text-zinc-500 uppercase block">Net Profit / Loss</span>
              <span className={`text-sm font-black tabular-nums ${netProfit >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {netProfit >= 0 ? '+' : '-'}{fmtMoney(Math.abs(netProfit))}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <span className="text-[9px] text-zinc-500 uppercase block">Upcoming Flights</span>
              <span className="text-sm font-black text-sky-400 tabular-nums">{upcomingFlights.length} Active</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 grid grid-cols-4 gap-2 text-center font-mono">
            <div>
              <span className="text-[9px] text-zinc-500 block">AIRPORTS</span>
              <span className="text-sm font-black text-white tabular-nums">{airports.length}</span>
            </div>
            <div>
              <span className="text-[9px] text-zinc-500 block">FLEET</span>
              <span className="text-sm font-black text-white tabular-nums">{fleet.length}</span>
            </div>
            <div>
              <span className="text-[9px] text-zinc-500 block">ROUTES</span>
              <span className="text-sm font-black text-white tabular-nums">{routes.filter((r) => r.isActive).length}</span>
            </div>
            <div>
              <span className="text-[9px] text-zinc-500 block">STAFF</span>
              <span className="text-sm font-black text-white tabular-nums">{employees.length}</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span>Passenger Breakdown</span>
              <span className="text-[10px] font-mono text-zinc-400">Next Sunday Payroll: WAT</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[9px] text-zinc-400 block">NPC Passengers</span>
                <span className="text-sm font-black text-sky-300 tabular-nums">{airline.totalNpcPassengers.toLocaleString()}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[9px] text-zinc-400 block">Real Player Flyers</span>
                <span className="text-sm font-black text-emerald-300 tabular-nums">{airline.totalPlayerPassengers.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Alerts / Notifications */}
          {(airline.notifications || []).length > 0 && (
            <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
              <span className="text-[10px] font-bold uppercase text-zinc-400 block">Operations Feed</span>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {airline.notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="p-2 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px]">
                    <div className="font-bold text-white">{n.title}</div>
                    <div className="text-zinc-400 text-[10px] mt-0.5">{n.message}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          2. MY AIRPORTS (4 TIERS + CONSTRUCTION + MAP COORDINATES + UPGRADE)
          ================================================================= */}
      {section === 'airports' && (
        <div className="space-y-3">
          {/* Existing Owned Airports */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase text-zinc-400 block">Owned Physical Airports ({airports.length})</span>
            {airports.length === 0 ? (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                No airports built yet. Construct your first hub below to purchase aircraft and launch routes.
              </div>
            ) : (
              airports.map((apt) => {
                const tierSpec = AIRPORT_TIER_SPECS[apt.tier];
                const tierIdx = AIRPORT_TIER_ORDER.indexOf(apt.tier);
                const nextTier = tierIdx < AIRPORT_TIER_ORDER.length - 1 ? AIRPORT_TIER_ORDER[tierIdx + 1] : null;
                const nextSpec = nextTier ? AIRPORT_TIER_SPECS[nextTier] : null;
                const upgradeCost = nextSpec
                  ? cur === 'CAD'
                    ? Math.max(10_000, nextSpec.costCAD - tierSpec.costCAD)
                    : Math.max(10_000_000, nextSpec.costNGN - tierSpec.costNGN)
                  : 0;
                const remSec = apt.status === 'UNDER_CONSTRUCTION' ? Math.max(0, Math.ceil((apt.completesAt - Date.now()) / 1000)) : 0;

                return (
                  <div key={apt.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-1.5">
                          <span>{apt.name}</span>
                          <span className="font-mono text-sky-400">({apt.iataCode})</span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {tierSpec.name} · {apt.city}, {apt.regionName} · Coords ({apt.x}, {apt.y})
                        </div>
                      </div>
                      <span
                        className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-lg ${
                          apt.status === 'OPERATIONAL'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {apt.status === 'OPERATIONAL' ? 'OPERATIONAL' : `BUILDING ${remSec}s`}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-zinc-300 bg-zinc-900/70 p-2 rounded-xl">
                      <div>Runway: <strong className="text-white">{apt.runwayLengthM}m</strong></div>
                      <div>Gates: <strong className="text-white">{apt.gatesCount}</strong></div>
                      <div>Staff: <strong className="text-white">{apt.staffAssignedCount}</strong></div>
                    </div>

                    <div className="flex items-center gap-2">
                      {onFlyToLocation && (
                        <button
                          type="button"
                          onClick={() => onFlyToLocation(apt.x, apt.y, apt.name)}
                          className="flex-1 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-sky-300 cursor-pointer flex items-center justify-center gap-1"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>View on 3D Map</span>
                        </button>
                      )}
                      {nextSpec && (
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={async () => {
                            setBusyAction(`upg_${apt.id}`);
                            try {
                              const out = await upgradePlayerAirport(userProfile, apt.id);
                              if (!out.success) {
                                onShowToast(out.error || 'Upgrade failed.');
                                triggerSound?.('alert');
                              } else {
                                onShowToast(`Upgraded ${apt.name} to ${nextSpec.name}!`);
                                triggerSound?.('success');
                                await loadDashboard(true);
                              }
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="flex-1 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-black text-amber-200 cursor-pointer"
                        >
                          Upgrade → {nextSpec.name.split(' ')[0]} ({fmtMoney(upgradeCost)})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Construct New Physical Airport */}
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-sky-500/30 space-y-2.5">
            <h3 className="text-xs font-black text-sky-300 flex items-center gap-1.5">
              <Building2 className="w-4 h-4" />
              <span>Construct New Physical Airport</span>
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {AIRPORT_TIER_ORDER.map((tid) => {
                const sp = AIRPORT_TIER_SPECS[tid];
                const cost = cur === 'CAD' ? sp.costCAD : sp.costNGN;
                const active = aptTier === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setAptTier(tid)}
                    className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                      active ? 'bg-sky-950/80 border-sky-400 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="text-[11px] font-black text-white">{sp.name}</div>
                    <div className="text-[10px] font-mono text-emerald-400 font-bold">{fmtMoney(cost)}</div>
                    <div className="text-[9px] text-zinc-400 mt-0.5">{sp.gatesCount} gates · {sp.runwayLengthM}m</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">Airport Name</label>
                <input
                  type="text"
                  value={aptName}
                  onChange={(e) => setAptName(e.target.value)}
                  placeholder="e.g. Victoria Island Executive Airfield"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">IATA (3 Ltrs)</label>
                <input
                  type="text"
                  value={aptIata}
                  onChange={(e) => setAptIata(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3))}
                  placeholder="VIX"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs font-mono uppercase text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">State / Region</label>
                <select
                  value={aptStateId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setAptStateId(sid);
                    const reg = DESTINATIONS_REGION_LIST.find((d) => d.stateId === sid);
                    if (reg) setAptCity(reg.city);
                  }}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  {DESTINATIONS_REGION_LIST.map((d) => (
                    <option key={d.stateId} value={d.stateId}>
                      {d.regionName} ({d.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">City District</label>
                <input
                  type="text"
                  value={aptCity}
                  onChange={(e) => setAptCity(e.target.value)}
                  placeholder="City / District"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">Map Plot X (12–88)</label>
                <input
                  type="number"
                  min={12}
                  max={88}
                  value={aptX}
                  onChange={(e) => setAptX(Number(e.target.value))}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">Map Plot Y (14–86)</label>
                <input
                  type="number"
                  min={14}
                  max={86}
                  value={aptY}
                  onChange={(e) => setAptY(Number(e.target.value))}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={async () => {
                setBusyAction('build_apt');
                try {
                  const reg = DESTINATIONS_REGION_LIST.find((d) => d.stateId === aptStateId);
                  const out = await buildPlayerAirport(userProfile, {
                    name: aptName,
                    iataCode: aptIata,
                    tier: aptTier,
                    country: reg?.country || airline.country,
                    stateId: aptStateId,
                    city: aptCity || reg?.city || aptStateId,
                    x: aptX,
                    y: aptY,
                  });
                  if (!out.success) {
                    onShowToast(out.error || 'Airport construction failed.');
                    triggerSound?.('alert');
                  } else {
                    onShowToast(`🏗️ Construction started for ${out.airport.name} (${out.airport.iataCode})!`);
                    triggerSound?.('success');
                    setAptName('');
                    setAptIata('');
                    await loadDashboard(true);
                  }
                } finally {
                  setBusyAction(null);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs cursor-pointer"
            >
              Build {AIRPORT_TIER_SPECS[aptTier].name} ({fmtMoney(cur === 'CAD' ? AIRPORT_TIER_SPECS[aptTier].costCAD : AIRPORT_TIER_SPECS[aptTier].costNGN)})
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          3. AIRCRAFT FLEET (OWNED + MAINTENANCE + BUY 5 CATEGORIES)
          ================================================================= */}
      {section === 'fleet' && (
        <div className="space-y-3">
          {/* Owned Fleet */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase text-zinc-400 block">Your Aircraft Fleet ({fleet.length})</span>
            {fleet.length === 0 ? (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                No aircraft owned yet. Build an airport first, then purchase aircraft below.
              </div>
            ) : (
              fleet.map((ac) => (
                <div key={ac.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-black text-white">{ac.modelName}</div>
                      <div className="text-[10px] font-mono text-sky-400">
                        Tail {ac.tailNumber} · Base: {ac.homeAirportName}
                      </div>
                    </div>
                    <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-lg ${
                      ac.status === 'MAINTENANCE_REQUIRED' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}>
                      {ac.conditionPct}% COND
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-zinc-300">
                    <div>Seats: <strong className="text-white">{ac.totalSeats}</strong></div>
                    <div>Range: <strong className="text-white">{ac.rangeKm.toLocaleString()}km</strong></div>
                    <div>Hours: <strong className="text-white">{ac.flightHours}h</strong></div>
                  </div>
                  {ac.conditionPct < 98 && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={async () => {
                        setBusyAction(`maint_${ac.id}`);
                        try {
                          const out = await maintainAirlineAircraft(userProfile, ac.id, dash);
                          if (!out.success) onShowToast(out.error || 'Maintenance failed.');
                          else {
                            onShowToast(`🔧 ${ac.tailNumber} restored to 100% airworthiness.`);
                            triggerSound?.('success');
                            await loadDashboard(true);
                          }
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className="w-full py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-xs font-bold text-amber-300 cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Perform A-Check Overhaul</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Aircraft Marketplace */}
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">Aircraft Hangar Store (14 Models)</span>
              <select
                value={acCategoryFilter}
                onChange={(e) => setAcCategoryFilter(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-[10px] text-white"
              >
                <option value="all">All Sizes</option>
                <option value="small">Small</option>
                <option value="regional">Regional</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
                <option value="long_distance">Long-Distance</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-zinc-400 block mb-1">Station at Owned Home Airport:</label>
              <select
                value={selectedAcHomeAptId}
                onChange={(e) => setSelectedAcHomeAptId(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                <option value="">-- Select Owned Airport --</option>
                {airports.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.iataCode}) — {AIRPORT_TIER_SPECS[a.tier].name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              {AIRCRAFT_CATALOG.filter((m) => acCategoryFilter === 'all' || m.sizeCategory === acCategoryFilter).map((spec) => {
                const price = cur === 'CAD' ? spec.priceCAD : spec.priceNGN;
                return (
                  <div key={spec.id} className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{spec.modelName}</div>
                        <div className="text-[10px] text-zinc-400">
                          {spec.sizeCategory.toUpperCase()} · {spec.totalSeats} seats · {spec.rangeKm.toLocaleString()} km · Min: {AIRPORT_TIER_SPECS[spec.minAirportTier].name}
                        </div>
                      </div>
                      <span className="text-xs font-mono font-black text-emerald-400 tabular-nums shrink-0">
                        {fmtMoney(price)}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400">{spec.description}</p>
                    <button
                      type="button"
                      disabled={Boolean(busyAction) || !selectedAcHomeAptId}
                      onClick={async () => {
                        setBusyAction(`buy_ac_${spec.id}`);
                        try {
                          const out = await buyAirlineAircraft(userProfile, { catalogId: spec.id, homeAirportId: selectedAcHomeAptId }, dash);
                          if (!out.success) {
                            onShowToast(out.error || 'Purchase failed.');
                            triggerSound?.('alert');
                          } else {
                            onShowToast(`✈️ Acquired ${spec.modelName} (${out.aircraft.tailNumber})!`);
                            triggerSound?.('success');
                            await loadDashboard(true);
                          }
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      Purchase &amp; Register Aircraft
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          4. EMPLOYEES (11 ROLES + QUALIFICATION CHECK + SUNDAY WAT PAYROLL)
          ================================================================= */}
      {section === 'employees' && (
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] text-zinc-400 uppercase font-mono block">Weekly Sunday Payroll (Africa/Lagos WAT)</span>
              <span className="text-xs font-bold text-white">
                {employees.length} Staff · Weekly Cost: {fmtMoney(employees.reduce((s, e) => s + e.weeklySalaryMajor, 0))}
              </span>
            </div>
            {unpaidTotal > 0 && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={async () => {
                  setBusyAction('settle_pay');
                  try {
                    const out = await settleAirlineUnpaidSalaries(userProfile);
                    if (!out.success) onShowToast(out.error || 'Settlement failed.');
                    else {
                      onShowToast('Cleared all unpaid staff salaries and resumed ticket sales!');
                      triggerSound?.('success');
                      await loadDashboard(true);
                    }
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-zinc-950 text-[10px] font-black cursor-pointer"
              >
                Settle Arrears
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setEmpTab('roster')}
              className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${empTab === 'roster' ? 'bg-sky-500 text-zinc-950' : 'text-zinc-400'}`}
            >
              Active Staff ({employees.length})
            </button>
            <button
              type="button"
              onClick={() => setEmpTab('recruit')}
              className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${empTab === 'recruit' ? 'bg-sky-500 text-zinc-950' : 'text-zinc-400'}`}
            >
              Recruit Candidates
            </button>
          </div>

          {empTab === 'roster' && (
            <div className="space-y-2">
              {employees.length === 0 ? (
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                  No staff hired yet. Open &ldquo;Recruit Candidates&rdquo; to hire certified Pilots, Co-pilots, Cabin Crew, Engineers, and Ground Staff.
                </div>
              ) : (
                employees.map((emp) => (
                  <div key={emp.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{emp.name}</div>
                        <div className="text-[10px] text-sky-300 font-mono">
                          {emp.roleTitle} · {emp.licenseCode}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Salary: {fmtMoney(emp.weeklySalaryMajor)}/wk · Status: <strong className={emp.salaryStatus === 'UNPAID' ? 'text-rose-400' : 'text-emerald-400'}>{emp.salaryStatus}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const out = await dismissAirlineEmployee(userProfile, emp.id);
                          if (!out.success) onShowToast(out.error || 'Cannot dismiss staff.');
                          else {
                            onShowToast(`Dismissed ${emp.name}.`);
                            await loadDashboard(true);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-rose-400 cursor-pointer"
                        title="Dismiss Staff"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select
                      value={emp.assignedAirportId || ''}
                      onChange={async (e) => {
                        const out = await assignAirlineEmployeeAirport(userProfile, {
                          employeeId: emp.id,
                          airportId: e.target.value || null,
                        });
                        if (out.success) {
                          onShowToast(`Updated station for ${emp.name}.`);
                          await loadDashboard(true);
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-[11px] text-white"
                    >
                      <option value="">Floating Reserve Pool</option>
                      {airports.map((a) => (
                        <option key={a.id} value={a.id}>Stationed at {a.name} ({a.iataCode})</option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {empTab === 'recruit' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as any)}
                  className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All 11 Aviation Roles</option>
                  {AIRLINE_ROLE_CATALOG.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
                <select
                  value={recruitAirportId}
                  onChange={(e) => setRecruitAirportId(e.target.value)}
                  className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="">Reserve Pool</option>
                  {airports.map((a) => (
                    <option key={a.id} value={a.id}>Assign: {a.iataCode}</option>
                  ))}
                </select>
              </div>

              {applicantPool.map((cand) => {
                const wkPay = cur === 'CAD' ? cand.weeklySalaryCAD : cand.weeklySalaryNGN;
                return (
                  <div key={cand.candidateId} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{cand.name}</div>
                        <div className="text-[10px] font-mono text-sky-300">
                          {cand.roleTitle} · Skill {cand.skillRating}% · {cand.licenseCode}
                        </div>
                        <div className="text-[10px] text-zinc-400">{cand.qualification}</div>
                      </div>
                      <span className="text-xs font-mono font-bold text-amber-300 shrink-0">{fmtMoney(wkPay)}/wk</span>
                    </div>
                    {!cand.qualified && (
                      <div className="text-[10px] text-rose-400 font-semibold">
                        Uncertified: {cand.disqualifyReason}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={async () => {
                        setBusyAction(`hire_${cand.candidateId}`);
                        try {
                          const out = await hireAirlineEmployee(
                            userProfile,
                            { candidateId: cand.candidateId, assignedAirportId: recruitAirportId || undefined },
                            dash
                          );
                          if (!out.success) {
                            onShowToast(out.error || 'Hiring blocked.');
                            triggerSound?.('alert');
                          } else {
                            onShowToast(`Hired ${cand.name} (${cand.roleTitle})!`);
                            triggerSound?.('success');
                            await loadDashboard(true);
                          }
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className={`w-full py-1.5 rounded-lg text-[11px] font-black cursor-pointer ${
                        cand.qualified
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                          : 'bg-zinc-900 border border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {cand.qualified ? 'Hire Certified Candidate' : 'Verify Credentials & Attempt Hire'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          5. FLIGHT ROUTES
          ================================================================= */}
      {section === 'routes' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
            <span className="text-xs font-black text-sky-300 block">Open New Commercial Air Route</span>
            <div className="grid grid-cols-1 gap-2">
              <select
                value={routeOriginId}
                onChange={(e) => setRouteOriginId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                <option value="">-- Select Operational Origin Airport --</option>
                {operationalAirports.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.iataCode}) · {a.regionName}</option>
                ))}
              </select>
              <select
                value={routeDestStateId}
                onChange={(e) => setRouteDestStateId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                {DESTINATIONS_REGION_LIST.map((d) => (
                  <option key={d.stateId} value={d.stateId}>
                    {d.country === 'canada' ? '🇨🇦 ' : '🇳🇬 '}{d.regionName} ({d.airportName} · {d.iata})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={Boolean(busyAction) || !routeOriginId}
              onClick={async () => {
                setBusyAction('create_route');
                try {
                  const out = await createAirlineRoute(
                    userProfile,
                    { originAirportId: routeOriginId, destinationStateId: routeDestStateId },
                    dash
                  );
                  if (!out.success) {
                    onShowToast(out.error || 'Could not launch route.');
                    triggerSound?.('alert');
                  } else {
                    onShowToast(`🛫 Launched route ${out.route.originIata} → ${out.route.destinationIata} (${out.route.distanceKm} km)!`);
                    triggerSound?.('success');
                    await loadDashboard(true);
                  }
                } finally {
                  setBusyAction(null);
                }
              }}
              className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-zinc-800 text-zinc-950 font-black text-xs cursor-pointer"
            >
              Establish Air Route
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase text-zinc-400 block">Established Routes ({routes.length})</span>
            {routes.map((rt) => (
              <div key={rt.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-black text-white">
                    {rt.originIata} → {rt.destinationIata} ({rt.destinationRegionName})
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateAirlineRoutePricing(userProfile, { routeId: rt.id, isActive: !rt.isActive });
                      await loadDashboard(true);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-black cursor-pointer ${
                      rt.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {rt.isActive ? 'ACTIVE' : 'PAUSED'}
                  </button>
                </div>
                <div className="text-[10px] font-mono text-zinc-400">
                  {rt.distanceKm.toLocaleString()} km · {rt.flightDurationMinutes} min · Economy: {fmtMoney(cur === 'CAD' ? rt.cabinPricesCAD.economy : rt.cabinPricesNGN.economy)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================
          6. FLIGHT SCHEDULES (ASSIGN AIRCRAFT + CREW + CATERING + DISPATCH)
          ================================================================= */}
      {section === 'schedules' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
            <span className="text-xs font-black text-sky-300 block">Schedule Commercial Departure</span>

            <select
              value={schedRouteId}
              onChange={(e) => setSchedRouteId(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
            >
              <option value="">-- Select Active Route --</option>
              {routes.filter((r) => r.isActive).map((r) => (
                <option key={r.id} value={r.id}>{r.originIata} → {r.destinationIata} ({r.distanceKm} km)</option>
              ))}
            </select>

            <select
              value={schedAircraftId}
              onChange={(e) => setSchedAircraftId(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
            >
              <option value="">-- Select Available Aircraft --</option>
              {fleet.map((ac) => (
                <option key={ac.id} value={ac.id}>
                  {ac.modelName} ({ac.tailNumber}) · {ac.totalSeats} seats · {ac.conditionPct}% cond
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={schedPilotId}
                onChange={(e) => setSchedPilotId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-xl px-2 py-2 text-xs text-white"
              >
                <option value="">-- Captain (Pilot) --</option>
                {employees.filter((e) => e.roleId === 'pilot').map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={schedCopilotId}
                onChange={(e) => setSchedCopilotId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-xl px-2 py-2 text-xs text-white"
              >
                <option value="">-- Co-pilot (If &gt;20 seats) --</option>
                {employees.filter((e) => e.roleId === 'copilot' || e.roleId === 'pilot').map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-zinc-400 block mb-1">Assign Cabin Crew / Flight Attendants:</label>
              <div className="flex flex-wrap gap-1.5">
                {employees.filter((e) => e.roleId === 'cabin_crew' || e.roleId === 'flight_attendant').map((c) => {
                  const picked = schedCrewIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSchedCrewIds((prev) => (picked ? prev.filter((id) => id !== c.id) : [...prev, c.id]))
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        picked ? 'bg-sky-500/20 border-sky-400 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
                {employees.filter((e) => e.roleId === 'cabin_crew' || e.roleId === 'flight_attendant').length === 0 && (
                  <span className="text-[10px] text-amber-300">Hire at least 1 Flight Attendant / Cabin Crew in Employees.</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">Departs in (min)</label>
                <input
                  type="number"
                  min={2}
                  max={720}
                  value={schedDelayMin}
                  onChange={(e) => setSchedDelayMin(Number(e.target.value))}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-zinc-400 block mb-1">Repeat Frequency</label>
                <select
                  value={schedRecurring}
                  onChange={(e) => setSchedRecurring(e.target.value as any)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2 py-1.5 text-xs text-white"
                >
                  <option value="NONE">One-off Flight</option>
                  <option value="DAILY">Daily Recurring</option>
                  <option value="WEEKLY">Weekly Recurring</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={async () => {
                setBusyAction('sched_flt');
                try {
                  const safeCatering: Partial<Record<CateringItemId, number>> = {};
                  for (const k of Object.keys(schedCatering) as CateringItemId[]) {
                    const reqQty = schedCatering[k] || 0;
                    const avail = airline.cateringInventory[k] || 0;
                    if (reqQty > 0 && avail >= reqQty) safeCatering[k] = reqQty;
                  }
                  const out = await scheduleAirlineFlight(userProfile, {
                    routeId: schedRouteId,
                    aircraftId: schedAircraftId,
                    pilotId: schedPilotId,
                    copilotId: schedCopilotId || undefined,
                    cabinCrewIds: schedCrewIds,
                    departureDelayMinutes: schedDelayMin,
                    recurring: schedRecurring,
                    cateringPlan: safeCatering,
                  });
                  if (!out.success) {
                    onShowToast(out.error || 'Could not schedule flight.');
                    triggerSound?.('alert');
                  } else {
                    onShowToast(`🛫 Flight ${out.flight.flightNumber} open for NPC & Real Player bookings!`);
                    triggerSound?.('success');
                    await loadDashboard(true);
                  }
                } finally {
                  setBusyAction(null);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 text-zinc-950 font-black text-xs cursor-pointer"
            >
              Dispatch &amp; Open Ticket Sales
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase text-zinc-400 block">Scheduled &amp; Recent Flights ({flights.length})</span>
            {flights.slice(0, 10).map((f) => {
              const totalCap = Object.values(f.cabinTotalSeats).reduce((a, b) => a + b, 0);
              const totalBooked = Object.values(f.cabinBookedSeats).reduce((a, b) => a + b, 0);
              return (
                <div key={f.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white">
                      {f.flightNumber} · {f.originIata} → {f.destinationIata}
                    </span>
                    <span className="text-[9px] font-mono font-black px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">
                      {f.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono">
                    {f.aircraftModel} ({f.tailNumber}) · Capt. {f.pilotName} · Gate {f.gateNumber}
                  </div>
                  <div className="text-[10px] font-mono text-emerald-300">
                    Load: {totalBooked}/{totalCap} seats ({f.npcBookedCount} NPC · {f.playerBookedCount} Citizens)
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================
          7. TICKET PRICING
          ================================================================= */}
      {section === 'pricing' && (
        <div className="space-y-3">
          {routes.length === 0 ? (
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
              Create a Flight Route first to configure cabin ticket fares and promotional discounts.
            </div>
          ) : (
            <>
              <select
                value={editingPricingRouteId || routes[0].id}
                onChange={(e) => {
                  const rt = routes.find((r) => r.id === e.target.value);
                  setEditingPricingRouteId(e.target.value);
                  if (rt) {
                    setPriceDraft({ ...(cur === 'CAD' ? rt.cabinPricesCAD : rt.cabinPricesNGN) });
                    setPromoDraftPct(rt.promoDiscountPct || 0);
                    setPromoDraftLabel(rt.promoLabel || '');
                  }
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>{r.originIata} → {r.destinationIata} ({r.destinationRegionName})</option>
                ))}
              </select>

              {(() => {
                const targetRt = routes.find((r) => r.id === (editingPricingRouteId || routes[0].id)) || routes[0];
                const suggestedBase = cur === 'CAD' ? targetRt.suggestedEconomyCAD : targetRt.suggestedEconomyNGN;
                const draftMap = editingPricingRouteId === targetRt.id ? priceDraft : (cur === 'CAD' ? targetRt.cabinPricesCAD : targetRt.cabinPricesNGN);
                return (
                  <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-zinc-400">Market Suggested Economy: <strong className="text-sky-300">{fmtMoney(suggestedBase)}</strong></span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPricingRouteId(targetRt.id);
                          setPriceDraft({
                            economy: suggestedBase,
                            premium_economy: Math.round(suggestedBase * 1.55),
                            business: Math.round(suggestedBase * 2.75),
                            first_class: Math.round(suggestedBase * 4.5),
                          });
                        }}
                        className="text-amber-300 underline cursor-pointer"
                      >
                        Reset to Suggested
                      </button>
                    </div>

                    {(['economy', 'premium_economy', 'business', 'first_class'] as CabinClassId[]).map((cab) => (
                      <div key={cab} className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-zinc-200">{CABIN_META[cab].label}</span>
                        <input
                          type="number"
                          min={10}
                          value={draftMap[cab]}
                          onChange={(e) => {
                            setEditingPricingRouteId(targetRt.id);
                            setPriceDraft({ ...draftMap, [cab]: Math.max(10, Number(e.target.value) || 0) });
                          }}
                          className="w-36 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-right text-white"
                        />
                      </div>
                    ))}

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Promo Discount (0–50%)</label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={editingPricingRouteId === targetRt.id ? promoDraftPct : (targetRt.promoDiscountPct || 0)}
                          onChange={(e) => {
                            setEditingPricingRouteId(targetRt.id);
                            setPromoDraftPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)));
                          }}
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Promo Tagline</label>
                        <input
                          type="text"
                          value={editingPricingRouteId === targetRt.id ? promoDraftLabel : (targetRt.promoLabel || '')}
                          onChange={(e) => {
                            setEditingPricingRouteId(targetRt.id);
                            setPromoDraftLabel(e.target.value);
                          }}
                          placeholder="Early Bird"
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={async () => {
                        setBusyAction('save_price');
                        try {
                          const out = await updateAirlineRoutePricing(userProfile, {
                            routeId: targetRt.id,
                            ...(cur === 'CAD' ? { cabinPricesCAD: draftMap } : { cabinPricesNGN: draftMap }),
                            promoDiscountPct: editingPricingRouteId === targetRt.id ? promoDraftPct : targetRt.promoDiscountPct,
                            promoLabel: editingPricingRouteId === targetRt.id ? promoDraftLabel : targetRt.promoLabel,
                          });
                          if (out.success) {
                            onShowToast('Updated cabin fares & promotions across scheduled departures!');
                            triggerSound?.('success');
                            await loadDashboard(true);
                          }
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className="w-full py-2 rounded-xl bg-amber-400 text-zinc-950 font-black text-xs cursor-pointer"
                    >
                      Save Cabin Fares &amp; Promotions
                    </button>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      )}

      {/* =================================================================
          8. CATERING AND SUPPLIES
          ================================================================= */}
      {section === 'catering' && (
        <div className="space-y-2.5">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-300">
            Purchase wholesale catering inventory to serve passengers in flight and boost Airline Reputation &amp; Service Scores.
          </div>
          {CATERING_SUPPLY_CATALOG.map((item) => {
            const stock = (airline.cateringInventory || {})[item.id] || 0;
            const packCost = cur === 'CAD' ? item.packCostCAD : item.packCostNGN;
            return (
              <div key={item.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-white">
                    {item.icon} {item.name}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    In Stock: <strong className="text-emerald-300">{stock} units</strong> · +{item.packUnits} units/pack
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={async () => {
                    setBusyAction(`cat_${item.id}`);
                    try {
                      const out = await buyAirlineCatering(userProfile, { itemId: item.id, packsCount: 1 });
                      if (!out.success) {
                        onShowToast(out.error || 'Restock failed.');
                        triggerSound?.('alert');
                      } else {
                        onShowToast(`Restocked +${item.packUnits} ${item.name}!`);
                        triggerSound?.('coin');
                        await loadDashboard(true);
                      }
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-[10px] cursor-pointer shrink-0"
                >
                  Buy Pack ({fmtMoney(packCost)})
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================
          9. FINANCES
          ================================================================= */}
      {section === 'finances' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
            <span className="text-xs font-black text-emerald-300 block">Treasury &amp; Bank Transfer</span>
            <div className="grid grid-cols-2 p-1 bg-zinc-900 rounded-xl">
              <button
                type="button"
                onClick={() => setFundDir('DEPOSIT')}
                className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${fundDir === 'DEPOSIT' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}`}
              >
                Bank → Airline
              </button>
              <button
                type="button"
                onClick={() => setFundDir('WITHDRAW')}
                className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${fundDir === 'WITHDRAW' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400'}`}
              >
                Airline → Bank
              </button>
            </div>
            <input
              type="number"
              min={1}
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
            />
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={handleTransferFunds}
              className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
            >
              Confirm {fundDir === 'DEPOSIT' ? 'Capital Deposit' : 'Dividend Withdrawal'}
            </button>
          </div>

          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
            <span className="text-[10px] font-bold uppercase text-zinc-400 block">Corporate Financial Ledger</span>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {(airline.ledger || []).slice(0, 25).map((entry) => (
                <div key={entry.id} className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-2 text-[11px]">
                  <div className="truncate">
                    <div className="font-bold text-white truncate">{entry.title}</div>
                    <div className="text-[9px] text-zinc-500 font-mono uppercase">{entry.category}</div>
                  </div>
                  <span className={`font-mono font-black shrink-0 tabular-nums ${entry.type === 'credit' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {entry.type === 'credit' ? '+' : '-'}{fmtMoney(entry.amountMajor, entry.currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          10. BUSINESS ANALYTICS
          ================================================================= */}
      {section === 'analytics' && (
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
            <span className="text-xs font-black text-sky-300 block">NPC Passenger Archetypes &amp; Demand Segments</span>
            {NPC_PASSENGER_ARCHETYPES.map((arch) => (
              <div key={arch.archetype} className="flex items-center justify-between text-[11px] border-b border-zinc-900 pb-1">
                <div>
                  <span className="font-bold text-white">{arch.archetype} Traveler</span>
                  <span className="text-[10px] text-zinc-400 block">Prefers: {arch.preferredCabins.map((c) => c.replace('_', ' ')).join(', ')}</span>
                </div>
                <span className="font-mono text-amber-300 font-bold">{arch.shareWeight}% share</span>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
            <span className="text-xs font-black text-white block">Top Revenue Routes</span>
            {routes.length === 0 ? (
              <span className="text-xs text-zinc-500">No route performance data yet.</span>
            ) : (
              [...routes]
                .sort((a, b) => (cur === 'CAD' ? b.totalRevenueCAD - a.totalRevenueCAD : b.totalRevenueNGN - a.totalRevenueNGN))
                .slice(0, 6)
                .map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-200">{r.originIata} → {r.destinationIata}</span>
                    <span className="text-emerald-400 font-black tabular-nums">
                      {fmtMoney(cur === 'CAD' ? r.totalRevenueCAD : r.totalRevenueNGN)}
                    </span>
                  </div>
                ))
            )}
          </div>

          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
            <span className="text-xs font-black text-amber-300 block">Citizen Passenger Reviews ({(airline.reviews || []).length})</span>
            {(airline.reviews || []).length === 0 ? (
              <span className="text-[11px] text-zinc-500">No passenger reviews submitted yet.</span>
            ) : (
              airline.reviews.slice(0, 8).map((rev) => (
                <div key={rev.id} className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px]">
                  <div className="flex items-center justify-between font-bold text-white">
                    <span>@{rev.passengerUsername}</span>
                    <span className="text-amber-400">{'★'.repeat(rev.rating)}</span>
                  </div>
                  <p className="text-zinc-300 text-[10px] mt-0.5">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          11. SETTINGS
          ================================================================= */}
      {section === 'settings' && (
        <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-3">
          <span className="text-xs font-black text-white block">Corporate Identity &amp; Operations Settings</span>
          <div>
            <label className="text-[10px] text-zinc-400 block mb-1">Airline Name</label>
            <input
              type="text"
              value={setName}
              onChange={(e) => setSetName(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 block mb-1">Corporate Description</label>
            <textarea
              value={setDesc}
              onChange={(e) => setSetDesc(e.target.value)}
              rows={2}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AIRLINE_LOGOS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setSetLogo(l.icon)}
                className={`px-2 py-1 rounded-lg border text-xs cursor-pointer ${
                  setLogo === l.icon ? 'bg-sky-500/20 border-sky-400' : 'bg-zinc-900 border-zinc-800'
                }`}
              >
                {l.icon}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {BRAND_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setSetColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-full cursor-pointer border-2 ${setColor === hex ? 'border-white' : 'border-transparent'}`}
                aria-label={`Brand color ${hex}`}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={async () => {
              setBusyAction('save_settings');
              try {
                const out = await updateAirlineCompanySettings(userProfile, {
                  name: setName,
                  description: setDesc,
                  logoIcon: setLogo,
                  brandColor: setColor,
                });
                if (!out.success) onShowToast(out.error || 'Settings update failed.');
                else {
                  onShowToast('Saved airline brand & settings.');
                  triggerSound?.('success');
                  await loadDashboard(true);
                }
              } finally {
                setBusyAction(null);
              }
            }}
            className="w-full py-2 rounded-xl bg-sky-500 text-zinc-950 font-black text-xs cursor-pointer"
          >
            Save Airline Settings
          </button>
        </div>
      )}
    </div>
  );
};
