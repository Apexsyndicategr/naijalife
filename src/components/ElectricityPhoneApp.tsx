/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Electricity & NEPA Smartphone App for Naija Life.
 * - Live state & neighbourhood distribution monitor (All 36 Nigerian States + FCT + 24/7 Canada)
 * - Per-property Power Hub, breaker load management, priority & changeover controls
 * - Outdoor Generator fuel & maintenance, Inverter battery bank, Weather-reactive Solar system
 * - Automatic Sunday (WAT) weekly electricity billing & disconnection settlement
 * - Power Equipment Store
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Flame,
  Fuel,
  Home,
  MapPin,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Sun,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  APPLIANCE_CATALOG,
  FUEL_PRICE_PER_LITER,
  GENERATOR_ACCESSORIES,
  GENERATOR_CATALOG,
  INVERTER_CATALOG,
  MAINTENANCE_SERVICES,
  normalizePowerStateId,
  SOLAR_CATALOG,
  TARIFF_RATES,
} from '../data/electricityCatalog';
import {
  PowerManagementSettings,
  PowerSourceType,
  PropertyAsset,
  PropertyElectricityState,
  StatePowerCondition,
  UserElectricityState,
  UserProfile,
} from '../types/game';
import {
  buildInitialNationalPowerGrid,
  estimateBackupRuntimeLabel,
  resolveZoneForProperty,
  WeatherLightSnapshot,
} from '../utils/electricitySimulation';
import {
  buyGeneratorFuel,
  buyPowerEquipment,
  fetchNationalElectricityGrid,
  mergeElectricityResponseIntoProfile,
  payElectricityBill,
  performPowerMaintenance,
  syncElectricityState,
  updatePropertyPowerControls,
} from '../services/electricityService';
import { getWatClock } from '../server/watTime';
import { formatCAD, formatNaira } from '../utils/formatNaira';

export interface ElectricityPhoneAppProps {
  userProfile: UserProfile;
  ownedProperties: PropertyAsset[];
  activeHome: PropertyAsset | null;
  currentStateId?: string;
  detailedGrid?: Record<string, StatePowerCondition>;
  liveWeather?: WeatherLightSnapshot;
  initialTab?: 'hub' | 'equipment' | 'grid' | 'bills' | 'store';
  onUpdateProfile?: (updated: UserProfile) => void;
  onShowToast: (message: string) => void;
  onLogAction?: (category: 'finance' | 'career' | 'lifestyle' | 'social', text: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success' | 'generator') => void;
}

type ElecTab = 'hub' | 'equipment' | 'grid' | 'bills' | 'store';
type StoreCategory = 'generator' | 'inverter' | 'solar';

function formatMoney(currency: 'NGN' | 'CAD', amount: number): string {
  return currency === 'CAD' ? `${formatCAD(amount)} CAD` : formatNaira(amount);
}

function getSourceMeta(source: PowerSourceType): { label: string; colorClass: string; borderClass: string } {
  switch (source) {
    case 'PUBLIC_GRID':
      return { label: 'Public Grid', colorClass: 'text-emerald-300', borderClass: 'border-emerald-500/40 bg-emerald-950/50' };
    case 'SOLAR':
      return { label: 'Solar Power', colorClass: 'text-amber-300', borderClass: 'border-amber-500/40 bg-amber-950/50' };
    case 'INVERTER':
      return { label: 'Inverter Battery', colorClass: 'text-sky-300', borderClass: 'border-sky-500/40 bg-sky-950/50' };
    case 'GENERATOR':
      return { label: 'Outdoor Generator', colorClass: 'text-orange-300', borderClass: 'border-orange-500/40 bg-orange-950/50' };
    default:
      return { label: 'Offline (No Power)', colorClass: 'text-rose-300', borderClass: 'border-rose-500/40 bg-rose-950/50' };
  }
}

export const ElectricityPhoneApp: React.FC<ElectricityPhoneAppProps> = ({
  userProfile,
  ownedProperties,
  activeHome,
  currentStateId = 'lagos',
  detailedGrid: propDetailedGrid,
  liveWeather,
  initialTab = 'hub',
  onUpdateProfile,
  onShowToast,
  onLogAction,
  triggerSound,
}) => {
  const [tab, setTab] = useState<ElecTab>(initialTab);
  const [storeCat, setStoreCat] = useState<StoreCategory>('generator');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    activeHome?.id || ownedProperties[0]?.id || ''
  );
  const [gridState, setGridState] = useState<Record<string, StatePowerCondition>>(
    () => propDetailedGrid && Object.keys(propDetailedGrid).length > 0 ? propDetailedGrid : buildInitialNationalPowerGrid()
  );
  const [elecState, setElecState] = useState<UserElectricityState | undefined>(userProfile.electricityState);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [gridSearch, setGridSearch] = useState('');
  const [gridFilter, setGridFilter] = useState<'all' | 'online' | 'outage' | 'unstable' | 'canada'>('all');
  const [expandedStateId, setExpandedStateId] = useState<string>(normalizePowerStateId(currentStateId));

  // Sync grid prop when parent polls
  useEffect(() => {
    if (propDetailedGrid && Object.keys(propDetailedGrid).length > 0) {
      setGridState(propDetailedGrid);
    }
  }, [propDetailedGrid]);

  // Keep selected property valid
  useEffect(() => {
    if (ownedProperties.length === 0) {
      setSelectedPropertyId('');
      return;
    }
    if (!selectedPropertyId || !ownedProperties.some((p) => p.id === selectedPropertyId)) {
      setSelectedPropertyId(activeHome?.id || ownedProperties[0].id);
    }
  }, [ownedProperties, activeHome?.id, selectedPropertyId]);

  const applyResponse = (res: {
    grid?: Record<string, StatePowerCondition>;
    userState?: UserElectricityState;
    account?: any;
  }) => {
    if (res.grid && Object.keys(res.grid).length > 0) {
      setGridState(res.grid);
    }
    if (res.userState) {
      setElecState(res.userState);
    }
    if (onUpdateProfile && (res.userState || res.account)) {
      onUpdateProfile(mergeElectricityResponseIntoProfile(userProfile, res));
    }
  };

  const handleRefreshSync = async () => {
    if (busyKey) return;
    setBusyKey('sync');
    try {
      const weatherMap = liveWeather ? { [normalizePowerStateId(currentStateId)]: liveWeather } : undefined;
      if (ownedProperties.length > 0) {
        const res = await syncElectricityState({
          userProfile,
          ownedProperties,
          weatherByState: weatherMap,
        });
        if (res.success) {
          applyResponse(res);
        }
      } else {
        const gRes = await fetchNationalElectricityGrid();
        if (gRes.detailedGrid) setGridState(gRes.detailedGrid);
      }
    } finally {
      setBusyKey(null);
    }
  };

  // Initial sync on open so balances/equipment/Sunday bills are immediately accurate
  useEffect(() => {
    handleRefreshSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePropAsset = useMemo(
    () => ownedProperties.find((p) => p.id === selectedPropertyId) || activeHome || ownedProperties[0] || null,
    [ownedProperties, selectedPropertyId, activeHome]
  );

  const activePropState: PropertyElectricityState | undefined = useMemo(() => {
    if (!activePropAsset) return undefined;
    return elecState?.propertiesById?.[activePropAsset.id] || userProfile.electricityState?.propertiesById?.[activePropAsset.id];
  }, [activePropAsset, elecState, userProfile.electricityState]);

  const activeZoneResolution = useMemo(() => {
    if (activePropState) {
      return resolveZoneForProperty(gridState, activePropState.stateId, activePropState.neighborhood);
    }
    return resolveZoneForProperty(gridState, currentStateId, '');
  }, [gridState, activePropState, currentStateId]);

  const activeZone = activeZoneResolution.zone;
  const activeStateCond = activeZoneResolution.stateCondition;
  const activeCurrency: 'NGN' | 'CAD' = activePropState?.currency || (normalizePowerStateId(currentStateId) === 'canada' ? 'CAD' : 'NGN');

  const watClock = getWatClock();
  const nextSundayDays = (7 - new Date(Date.now() + 3600_000).getUTCDay()) % 7 || 7;

  // Grid directory list (36 States + FCT + Canada)
  const filteredStates = useMemo(() => {
    const unique: StatePowerCondition[] = [];
    const seen = new Set<string>();
    for (const [k, st] of Object.entries(gridState)) {
      if (k === 'fct_abuja') continue;
      if (seen.has(st.stateId)) continue;
      seen.add(st.stateId);
      unique.push(st);
    }
    unique.sort((a, b) => {
      if (a.stateId === 'canada') return -1;
      if (b.stateId === 'canada') return 1;
      if (a.stateId === normalizePowerStateId(currentStateId)) return -1;
      if (b.stateId === normalizePowerStateId(currentStateId)) return 1;
      return a.stateName.localeCompare(b.stateName);
    });

    return unique.filter((st) => {
      const q = gridSearch.trim().toLowerCase();
      if (q) {
        const hitState = st.stateName.toLowerCase().includes(q) || st.feederCompany.toLowerCase().includes(q);
        const hitZone = st.zones.some((z) => z.name.toLowerCase().includes(q));
        if (!hitState && !hitZone) return false;
      }
      if (gridFilter === 'canada') return st.country === 'canada';
      if (gridFilter === 'online') return st.country === 'nigeria' && st.lightOn;
      if (gridFilter === 'outage') return st.country === 'nigeria' && !st.lightOn;
      if (gridFilter === 'unstable') return st.country === 'nigeria' && st.status === 'Unstable Supply';
      return true;
    });
  }, [gridState, gridSearch, gridFilter, currentStateId]);

  const nigeriaStats = useMemo(() => {
    const nigeria = Object.entries(gridState)
      .filter(([k, s]) => k !== 'fct_abuja' && s.country === 'nigeria')
      .map(([, s]) => s);
    const online = nigeria.filter((s) => s.lightOn).length;
    return { total: nigeria.length, online };
  }, [gridState]);

  // Billing summaries across all properties
  const bills = useMemo(() => elecState?.bills || userProfile.electricityState?.bills || [], [elecState, userProfile.electricityState]);
  const unpaidBills = useMemo(() => bills.filter((b) => b.status !== 'PAID'), [bills]);
  const fuelHistory = useMemo(() => elecState?.fuelHistory || userProfile.electricityState?.fuelHistory || [], [elecState, userProfile.electricityState]);
  const maintHistory = useMemo(() => elecState?.maintenanceHistory || userProfile.electricityState?.maintenanceHistory || [], [elecState, userProfile.electricityState]);

  const estimatedActiveWeeklyBill = useMemo(() => {
    if (!activePropState) return 0;
    const tariff = TARIFF_RATES[activePropState.tariffCategory || 'residential'];
    const standing = activePropState.currency === 'CAD' ? tariff.weeklyStandingCAD : tariff.weeklyStandingNGN;
    const rate = activePropState.currency === 'CAD' ? tariff.cadPerKwh : tariff.ngnPerKwh;
    const kwh = Math.max(8, activePropState.unbilledKwh || 18);
    return activePropState.currency === 'CAD'
      ? Math.round((standing + kwh * rate) * 100) / 100
      : Math.round(standing + kwh * rate);
  }, [activePropState]);

  const handleToggleGenerator = async () => {
    if (!activePropAsset || !activePropState?.generator || busyKey) return;
    const targetState = !activePropState.generator.isRunning;
    setBusyKey('gen_toggle');
    try {
      const res = await updatePropertyPowerControls({
        userProfile,
        propertyId: activePropAsset.id,
        ownedProperties,
        generatorRunning: targetState,
      });
      if (!res.success) {
        onShowToast(res.error || 'Could not change generator state.');
        triggerSound?.('alert');
        return;
      }
      applyResponse(res);
      if (targetState) {
        triggerSound?.('generator');
        onShowToast(`Outdoor generator started at ${activePropAsset.title}.`);
      } else {
        triggerSound?.('success');
        onShowToast(`Outdoor generator stopped at ${activePropAsset.title}.`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSettingsPatch = async (patch: Partial<PropertyElectricityState['settings']>) => {
    if (!activePropAsset || busyKey) return;
    setBusyKey('settings');
    try {
      const res = await updatePropertyPowerControls({
        userProfile,
        propertyId: activePropAsset.id,
        ownedProperties,
        settingsPatch: patch,
      });
      if (res.success) applyResponse(res);
      else onShowToast(res.error || 'Failed to update power settings.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAppliance = async (key: (typeof APPLIANCE_CATALOG)[number]['key'], enabled: boolean) => {
    if (!activePropAsset || busyKey) return;
    setBusyKey(`app_${key}`);
    try {
      const res = await updatePropertyPowerControls({
        userProfile,
        propertyId: activePropAsset.id,
        ownedProperties,
        applianceToggle: { key, enabled },
      });
      if (res.success) applyResponse(res);
      else onShowToast(res.error || 'Failed to switch breaker.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyEquipment = async (
    kind: 'generator' | 'inverter' | 'solar' | 'ats_changeover' | 'soundproof_box',
    modelId: string,
    label: string
  ) => {
    if (!activePropAsset || busyKey) {
      if (!activePropAsset) onShowToast('Rent or buy a property in Houses first!');
      return;
    }
    setBusyKey(`buy_${modelId}`);
    try {
      const res = await buyPowerEquipment({
        userProfile,
        propertyId: activePropAsset.id,
        kind,
        modelId,
        ownedProperties,
      });
      if (!res.success) {
        onShowToast(res.error || 'Purchase failed.');
        triggerSound?.('alert');
        return;
      }
      applyResponse(res);
      triggerSound?.('coin');
      onShowToast(`Installed ${label} at ${activePropAsset.title}!`);
      onLogAction?.('finance', `Installed ${label} for ${activePropAsset.title}`);
      setTab('equipment');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyFuel = async (liters: number) => {
    if (!activePropAsset || !activePropState?.generator || busyKey) return;
    setBusyKey(`fuel_${liters}`);
    try {
      const res = await buyGeneratorFuel({
        userProfile,
        propertyId: activePropAsset.id,
        liters,
        ownedProperties,
      });
      if (!res.success) {
        onShowToast(res.error || 'Fuel purchase failed.');
        triggerSound?.('alert');
        return;
      }
      applyResponse(res);
      triggerSound?.('coin');
      onShowToast(`Refueled generator tank at ${activePropAsset.title}!`);
      onLogAction?.('finance', `Bought generator fuel for ${activePropAsset.title}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleMaintenance = async (serviceId: string, label: string) => {
    if (!activePropAsset || busyKey) return;
    setBusyKey(`maint_${serviceId}`);
    try {
      const res = await performPowerMaintenance({
        userProfile,
        propertyId: activePropAsset.id,
        serviceId,
        ownedProperties,
      });
      if (!res.success) {
        onShowToast(res.error || 'Servicing failed.');
        triggerSound?.('alert');
        return;
      }
      applyResponse(res);
      triggerSound?.('coin');
      onShowToast(`${label} completed on ${activePropAsset.title}!`);
    } finally {
      setBusyKey(null);
    }
  };

  const handlePayBill = async (billId: string) => {
    if (busyKey) return;
    setBusyKey(`bill_${billId}`);
    try {
      const res = await payElectricityBill({
        userProfile,
        billId,
        ownedProperties,
      });
      if (!res.success) {
        onShowToast(res.error || 'Bill payment failed.');
        triggerSound?.('alert');
        return;
      }
      applyResponse(res);
      triggerSound?.('coin');
      onShowToast('Electricity bill paid and supply cleared!');
      onLogAction?.('finance', 'Settled Sunday Electricity Bill');
    } finally {
      setBusyKey(null);
    }
  };

  const sourceMeta = getSourceMeta(activePropState?.activeSource || (activeZone.lightOn ? 'PUBLIC_GRID' : 'NONE'));
  const genPct = activePropState?.generator
    ? Math.round((activePropState.generator.currentFuelLiters / Math.max(1, activePropState.generator.tankCapacityLiters)) * 100)
    : 0;

  return (
    <div className="space-y-3 text-white font-sans">
      {/* TOP UTILITY STRIP */}
      <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-black tracking-tight text-white truncate">
              {activeStateCond.stateName}
            </span>
          </div>
          <p className="text-[10px] text-zinc-400 truncate mt-0.5">
            {activeZone.name} &middot; {activeZone.bandLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right font-mono tabular-nums">
            <div className={`text-[11px] font-black ${activeZone.lightOn ? 'text-emerald-400' : 'text-rose-400'}`}>
              {activeZone.lightOn ? `${activeZone.voltage}V` : '0V OFF'}
            </div>
            <div className="text-[9px] text-zinc-400">{activeZone.status}</div>
          </div>
          <button
            type="button"
            onClick={handleRefreshSync}
            disabled={busyKey === 'sync'}
            className="w-10 h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            title="Refresh Grid Telemetry"
          >
            <RefreshCw className={`w-4 h-4 text-amber-300 ${busyKey === 'sync' ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* UNPAID DISCONNECTION BANNER */}
      {unpaidBills.length > 0 && (
        <button
          type="button"
          onClick={() => setTab('bills')}
          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-rose-950/80 border border-rose-500/40 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-rose-950 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="text-[11px] font-bold text-rose-200 truncate">
              {unpaidBills.length} Unpaid Sunday Bill{unpaidBills.length > 1 ? 's' : ''}
              {activePropState?.publicGridDisconnected ? ' — Grid Disconnected' : ''}
            </span>
          </div>
          <span className="text-[10px] font-black text-rose-300 shrink-0">Settle &rarr;</span>
        </button>
      )}

      {/* 5-TAB NAVIGATION (>= 44px touch target) */}
      <div className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-zinc-900 border border-zinc-800">
        {(
          [
            { id: 'hub', label: 'Hub', Icon: Home },
            { id: 'equipment', label: 'Gear', Icon: Wrench },
            { id: 'grid', label: 'Grid', Icon: MapPin },
            { id: 'bills', label: 'Bills', Icon: CalendarClock },
            { id: 'store', label: 'Store', Icon: ShoppingBag },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-black cursor-pointer transition-all ${
                active
                  ? 'bg-amber-500 text-zinc-950 shadow-md'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================
          TAB 1: PROPERTY POWER HUB
          ================================================================= */}
      {tab === 'hub' && (
        <div className="space-y-3">
          {ownedProperties.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-center space-y-2">
              <Home className="w-7 h-7 text-amber-400 mx-auto" />
              <div className="text-xs font-black text-white">No Property Connected Yet</div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Rent or buy a house in the Houses app to install Solar, Inverter, or Outdoor Compound Generators. You can still monitor live NEPA status across all 36 states + FCT + Canada in the Grid tab.
              </p>
              <button
                type="button"
                onClick={() => setTab('grid')}
                className="min-h-[44px] px-4 rounded-xl bg-amber-500 text-zinc-950 font-black text-xs cursor-pointer"
              >
                Open National Grid Map
              </button>
            </div>
          ) : (
            <>
              {/* Property Switcher */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 px-1">
                  Active Property Meter ({ownedProperties.length})
                </label>
                <select
                  value={activePropAsset?.id || ''}
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                >
                  {ownedProperties.map((p) => {
                    const pState = elecState?.propertiesById?.[p.id];
                    const badge = pState?.activeSource === 'NONE' ? 'OFFLINE' : pState?.activeSource?.replace('_', ' ') || 'GRID';
                    return (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.stateId.toUpperCase()} · {badge})
                      </option>
                    );
                  })}
                </select>
              </div>

              {activePropState && (
                <>
                  {/* Active Source & Load Card */}
                  <div className={`rounded-2xl border p-3.5 space-y-3 ${sourceMeta.borderClass}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          Supplying Property Now
                        </div>
                        <div className={`text-sm font-black mt-0.5 ${sourceMeta.colorClass}`}>
                          {sourceMeta.label}
                        </div>
                        <div className="text-[10px] text-zinc-300 font-mono mt-0.5 tabular-nums">
                          {estimateBackupRuntimeLabel(activePropState)}
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-black text-white">
                          {activePropState.currentLoadWatts.toLocaleString()}W
                          <span className="text-zinc-400 font-normal">
                            {' '}/ {activePropState.availableCapacityWatts > 0 ? `${activePropState.availableCapacityWatts.toLocaleString()}W` : '0W'}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Grid Meter: {activePropState.unbilledKwh.toFixed(1)} kWh
                        </div>
                      </div>
                    </div>

                    {/* Load Percentage Bar */}
                    {activePropState.availableCapacityWatts > 0 && (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              activePropState.currentLoadWatts / activePropState.availableCapacityWatts > 0.85
                                ? 'bg-rose-400'
                                : 'bg-emerald-400'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((activePropState.currentLoadWatts / Math.max(1, activePropState.availableCapacityWatts)) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                        {activePropState.overloadBlockedReason && (
                          <div className="flex items-center gap-1.5 text-[10px] text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {activePropState.overloadBlockedReason}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Quick Generator Switch if installed */}
                    {activePropState.generator && (
                      <button
                        type="button"
                        onClick={handleToggleGenerator}
                        disabled={Boolean(busyKey)}
                        className={`w-full min-h-[44px] rounded-xl font-black text-xs flex items-center justify-between px-3.5 cursor-pointer transition-all active:scale-98 ${
                          activePropState.generator.isRunning
                            ? 'bg-orange-500 text-zinc-950 shadow-lg'
                            : 'bg-zinc-950/90 hover:bg-zinc-800 text-orange-300 border border-orange-500/40'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Power className="w-4 h-4" />
                          {activePropState.generator.isRunning
                            ? 'Stop Outdoor Generator'
                            : 'Start Outdoor Generator'}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {activePropState.generator.currentFuelLiters.toFixed(1)}L ({genPct}%)
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Quick Summary Badges of Installed Backup Systems */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setTab(activePropState.solar ? 'equipment' : 'store')}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-[10px] font-mono font-bold text-zinc-300 tabular-nums">
                          {activePropState.solar ? `${activePropState.solar.chargePct}%` : 'None'}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold text-zinc-400 mt-1">Solar</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab(activePropState.inverter ? 'equipment' : 'store')}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-sky-500/40 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <BatteryCharging className="w-3.5 h-3.5 text-sky-400" />
                        <span className="text-[10px] font-mono font-bold text-zinc-300 tabular-nums">
                          {activePropState.inverter ? `${activePropState.inverter.chargePct}%` : 'None'}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold text-zinc-400 mt-1">Inverter</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab(activePropState.generator ? 'equipment' : 'store')}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/40 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <Fuel className="w-3.5 h-3.5 text-orange-400" />
                        <span className="text-[10px] font-mono font-bold text-zinc-300 tabular-nums">
                          {activePropState.generator ? `${activePropState.generator.currentFuelLiters.toFixed(0)}L` : 'None'}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold text-zinc-400 mt-1">Gen Fuel</div>
                    </button>
                  </div>

                  {/* Automation & Priority Controls */}
                  <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Power Priority &amp; Changeover
                    </div>
                    <select
                      value={activePropState.settings.preferredBackupSource}
                      onChange={(e) =>
                        handleSettingsPatch({
                          preferredBackupSource: e.target.value as PowerManagementSettings['preferredBackupSource'],
                        })
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100"
                    >
                      <option value="SOLAR_FIRST">Solar &rarr; Inverter &rarr; Generator</option>
                      <option value="INVERTER_FIRST">Inverter &rarr; Solar &rarr; Generator</option>
                      <option value="GENERATOR_FIRST">Generator First (Auto / Priority)</option>
                    </select>

                    <div className="grid grid-cols-1 gap-2">
                      {(
                        [
                          {
                            id: 'autoInverterSwitching',
                            label: 'Auto-Switch Inverter & Solar',
                            val: activePropState.settings.autoInverterSwitching,
                            onToggle: () =>
                              handleSettingsPatch({
                                autoInverterSwitching: !activePropState.settings.autoInverterSwitching,
                              }),
                          },
                          {
                            id: 'generatorSwitchMode',
                            label: 'Auto-Start Outdoor Generator on Outage',
                            val: activePropState.settings.generatorSwitchMode === 'AUTO',
                            onToggle: () =>
                              handleSettingsPatch({
                                generatorSwitchMode:
                                  activePropState.settings.generatorSwitchMode === 'AUTO' ? 'MANUAL' : 'AUTO',
                              }),
                          },
                          {
                            id: 'energySavingMode',
                            label: 'Energy-Saving Load Shedding (AC/Stove Off on Backup)',
                            val: activePropState.settings.energySavingMode,
                            onToggle: () =>
                              handleSettingsPatch({
                                energySavingMode: !activePropState.settings.energySavingMode,
                              }),
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={opt.onToggle}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-left cursor-pointer hover:border-zinc-700"
                        >
                          <span className="text-[11px] font-semibold text-zinc-200">{opt.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                              opt.val ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {opt.val ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Household Appliance Breakers */}
                  <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        Circuit Breakers &amp; Appliances
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                        {APPLIANCE_CATALOG.filter((a) => activePropState.connectedAppliances[a.key]).length} Active
                      </span>
                    </div>

                    <div className="divide-y divide-zinc-800/80">
                      {APPLIANCE_CATALOG.map((app) => {
                        const enabled = Boolean(activePropState.connectedAppliances[app.key]);
                        const overloaded =
                          enabled &&
                          activePropState.availableCapacityWatts > 0 &&
                          app.watts > activePropState.availableCapacityWatts;
                        return (
                          <div key={app.key} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                <span>{app.label}</span>
                                <span className="text-[10px] font-mono text-zinc-400 tabular-nums">{app.watts}W</span>
                              </div>
                              {overloaded && (
                                <div className="text-[10px] text-rose-400">
                                  Exceeds current source capacity ({activePropState.availableCapacityWatts}W)
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleAppliance(app.key, !enabled)}
                              className={`min-w-[60px] min-h-[36px] px-2.5 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                                enabled
                                  ? overloaded
                                    ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                                    : 'bg-emerald-500 text-zinc-950'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {enabled ? (overloaded ? 'TRIPPED' : 'ON') : 'OFF'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================
          TAB 2: EQUIPMENT, FUEL & MAINTENANCE
          ================================================================= */}
      {tab === 'equipment' && (
        <div className="space-y-3">
          {!activePropState ? (
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center text-xs text-zinc-400">
              Own or rent a property first to manage compound Generators, Inverters, and Solar arrays.
            </div>
          ) : (
            <>
              {/* GENERATOR CARD */}
              <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-orange-400">
                      Outdoor Compound Generator
                    </div>
                    <div className="text-xs font-black text-white mt-0.5">
                      {activePropState.generator ? activePropState.generator.name : 'Not Installed'}
                    </div>
                    {activePropState.generator && (
                      <div className="text-[10px] text-zinc-400 font-mono mt-0.5">
                        Placed outdoors &middot; {activePropState.generator.fuelType.toUpperCase()} &middot;{' '}
                        {activePropState.generator.kvaRating}kVA ({activePropState.generator.capacityWatts}W)
                      </div>
                    )}
                  </div>
                  {!activePropState.generator && (
                    <button
                      type="button"
                      onClick={() => {
                        setStoreCat('generator');
                        setTab('store');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      Buy Gen
                    </button>
                  )}
                </div>

                {activePropState.generator && (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">FUEL</div>
                        <div className="text-xs font-black text-orange-300 mt-0.5">
                          {activePropState.generator.currentFuelLiters.toFixed(1)}/{activePropState.generator.tankCapacityLiters}L
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">HEALTH</div>
                        <div className="text-xs font-black text-emerald-300 mt-0.5">
                          {Math.round(activePropState.generator.conditionPct)}%
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">RUNTIME</div>
                        <div className="text-xs font-black text-zinc-200 mt-0.5">
                          {activePropState.generator.runtimeHours.toFixed(1)}h
                        </div>
                      </div>
                    </div>

                    {/* Refuel Controls */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Buy {activePropState.generator.fuelType.toUpperCase()} Fuel</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(activeCurrency, FUEL_PRICE_PER_LITER[activePropState.generator.fuelType][activeCurrency])}/L
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[5, 10, 20, 999].map((amt) => {
                          const space = Math.max(0, activePropState.generator!.tankCapacityLiters - activePropState.generator!.currentFuelLiters);
                          const liters = Math.min(space, amt);
                          return (
                            <button
                              key={amt}
                              type="button"
                              disabled={space < 0.2 || Boolean(busyKey)}
                              onClick={() => handleBuyFuel(liters)}
                              className="min-h-[42px] rounded-xl bg-zinc-950 hover:bg-orange-500/15 disabled:opacity-40 border border-orange-500/30 text-[10px] font-black text-orange-300 cursor-pointer"
                            >
                              {amt === 999 ? 'Fill' : `+${amt}L`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Accessories & Servicing */}
                    <div className="grid grid-cols-2 gap-2">
                      {!activePropState.generator.hasChangeoverSwitch && (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyEquipment('ats_changeover', 'ats_changeover', 'ATS Auto Changeover')}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-black text-amber-300">+ ATS Switch</div>
                          <div className="text-[9px] text-zinc-400 font-mono tabular-nums">
                            {formatMoney(
                              activeCurrency,
                              activeCurrency === 'CAD'
                                ? GENERATOR_ACCESSORIES.changeoverSwitch.priceCAD
                                : GENERATOR_ACCESSORIES.changeoverSwitch.priceNGN
                            )}
                          </div>
                        </button>
                      )}
                      {!activePropState.generator.hasSoundproofEnclosure && (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyEquipment('soundproof_box', 'soundproof_box', 'Soundproof Enclosure')}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-black text-sky-300">+ Soundproof Box</div>
                          <div className="text-[9px] text-zinc-400 font-mono tabular-nums">
                            {formatMoney(
                              activeCurrency,
                              activeCurrency === 'CAD'
                                ? GENERATOR_ACCESSORIES.soundproofEnclosure.priceCAD
                                : GENERATOR_ACCESSORIES.soundproofEnclosure.priceNGN
                            )}
                          </div>
                        </button>
                      )}
                      {MAINTENANCE_SERVICES.filter((m) => m.equipmentType === 'generator').map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleMaintenance(srv.id, srv.title)}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-black text-emerald-300">{srv.title}</div>
                          <div className="text-[9px] text-zinc-400 font-mono tabular-nums">
                            {formatMoney(activeCurrency, activeCurrency === 'CAD' ? srv.priceCAD : srv.priceNGN)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* INVERTER CARD */}
              <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">Inverter &amp; Battery Bank</div>
                    <div className="text-xs font-black text-white mt-0.5">
                      {activePropState.inverter ? activePropState.inverter.name : 'Not Installed'}
                    </div>
                    {activePropState.inverter && (
                      <div className="text-[10px] text-zinc-400 font-mono mt-0.5 tabular-nums">
                        {activePropState.inverter.capacityWatts}W &middot;{' '}
                        {(activePropState.inverter.batteryCapacityWh / 1000).toFixed(1)}kWh Bank
                      </div>
                    )}
                  </div>
                  {activePropState.inverter ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyKey('inv_en');
                        const res = await updatePropertyPowerControls({
                          userProfile,
                          propertyId: activePropAsset!.id,
                          ownedProperties,
                          inverterEnabled: !activePropState.inverter!.isEnabled,
                        });
                        if (res.success) applyResponse(res);
                        setBusyKey(null);
                      }}
                      className={`min-h-[38px] px-3 rounded-xl text-[10px] font-black cursor-pointer ${
                        activePropState.inverter.isEnabled ? 'bg-sky-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {activePropState.inverter.isEnabled ? 'ACTIVE' : 'PAUSED'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setStoreCat('inverter');
                        setTab('store');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      Buy Inverter
                    </button>
                  )}
                </div>

                {activePropState.inverter && (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">CHARGE</div>
                        <div className="text-xs font-black text-sky-300 mt-0.5">
                          {activePropState.inverter.chargePct}%
                          {activePropState.inverter.isCharging ? ' ⚡' : ''}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">BATT HEALTH</div>
                        <div className="text-xs font-black text-emerald-300 mt-0.5">
                          {Math.round(activePropState.inverter.batteryHealthPct)}%
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">CYCLES</div>
                        <div className="text-xs font-black text-zinc-200 mt-0.5">
                          {activePropState.inverter.cycleCount.toFixed(1)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {MAINTENANCE_SERVICES.filter((m) => m.equipmentType === 'inverter').map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleMaintenance(srv.id, srv.title)}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-black text-sky-300">{srv.title}</div>
                          <div className="text-[9px] text-zinc-400 font-mono tabular-nums">
                            {formatMoney(activeCurrency, activeCurrency === 'CAD' ? srv.priceCAD : srv.priceNGN)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* SOLAR CARD */}
              <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">Rooftop Solar System</div>
                    <div className="text-xs font-black text-white mt-0.5">
                      {activePropState.solar ? activePropState.solar.name : 'Not Installed'}
                    </div>
                    {activePropState.solar && (
                      <div className="text-[10px] text-zinc-400 font-mono mt-0.5 tabular-nums">
                        {(activePropState.solar.panelCapacityWatts / 1000).toFixed(1)}kW Array &middot;{' '}
                        {activePropState.solar.currentGenerationWatts}W Output ({activePropState.solar.weatherEfficiencyPct}% Sun)
                      </div>
                    )}
                  </div>
                  {activePropState.solar ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyKey('sol_en');
                        const res = await updatePropertyPowerControls({
                          userProfile,
                          propertyId: activePropAsset!.id,
                          ownedProperties,
                          solarEnabled: !activePropState.solar!.isEnabled,
                        });
                        if (res.success) applyResponse(res);
                        setBusyKey(null);
                      }}
                      className={`min-h-[38px] px-3 rounded-xl text-[10px] font-black cursor-pointer ${
                        activePropState.solar.isEnabled ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {activePropState.solar.isEnabled ? 'ACTIVE' : 'PAUSED'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setStoreCat('solar');
                        setTab('store');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      Buy Solar
                    </button>
                  )}
                </div>

                {activePropState.solar && (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">BATTERY</div>
                        <div className="text-xs font-black text-amber-300 mt-0.5">
                          {activePropState.solar.chargePct}%
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">PANELS</div>
                        <div className="text-xs font-black text-emerald-300 mt-0.5">
                          {Math.round(activePropState.solar.panelCleanlinessPct)}% Clean
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                        <div className="text-[9px] text-zinc-400">BATT HEALTH</div>
                        <div className="text-xs font-black text-zinc-200 mt-0.5">
                          {Math.round(activePropState.solar.batteryHealthPct)}%
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {MAINTENANCE_SERVICES.filter((m) => m.equipmentType === 'solar').map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleMaintenance(srv.id, srv.title)}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-black text-amber-300">{srv.title}</div>
                          <div className="text-[9px] text-zinc-400 font-mono tabular-nums">
                            {formatMoney(activeCurrency, activeCurrency === 'CAD' ? srv.priceCAD : srv.priceNGN)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================
          TAB 3: NATIONAL ELECTRICITY GRID MAP (36 STATES + FCT + CANADA)
          ================================================================= */}
      {tab === 'grid' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  National Power Monitor
                </div>
                <div className="text-xs font-black text-white mt-0.5">
                  Nigeria: {nigeriaStats.online}/{nigeriaStats.total} Online &middot; Canada: 24/7 Hydro
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                placeholder="Search state, neighbourhood, DisCo..."
                className="w-full min-h-[40px] pl-8 pr-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'online', label: 'Online' },
                  { id: 'outage', label: 'Outage' },
                  { id: 'unstable', label: 'Unstable' },
                  { id: 'canada', label: 'Canada' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGridFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                    gridFilter === f.id
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-950 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredStates.map((st) => {
              const isExpanded = expandedStateId === st.stateId;
              const isHere = normalizePowerStateId(currentStateId) === st.stateId;
              const statusColor =
                st.country === 'canada' || st.status === 'Electricity Available' || st.status === 'Supply Restored'
                  ? 'text-emerald-400'
                  : st.status === 'Unstable Supply'
                    ? 'text-amber-300'
                    : 'text-rose-400';

              return (
                <div
                  key={st.stateId}
                  className={`rounded-2xl border transition-colors ${
                    isHere ? 'bg-zinc-900 border-amber-500/40' : 'bg-zinc-900/90 border-zinc-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedStateId(isExpanded ? '' : st.stateId)}
                    className="w-full p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-white">{st.stateName}</span>
                        {isHere && (
                          <span className="text-[9px] font-mono font-bold text-amber-300">YOU</span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                        {st.feederCompany} &middot; {st.reliabilityPct}% Reliability &middot; {st.outageFrequencyLabel} Outages
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <div className={`text-[10px] font-black ${statusColor}`}>{st.status}</div>
                        <div className="text-[10px] text-zinc-400">
                          {st.lightOn ? `${st.voltage}V` : '0V'}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-1 border-t border-zinc-800 space-y-2.5">
                      <div className="text-[11px] text-zinc-300 leading-relaxed">
                        <div>{st.currentCondition}</div>
                        <div className="text-[10px] text-zinc-400 mt-1">
                          Restoration Pattern: {st.typicalRestorationPattern}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-400">
                          Neighbourhood Distribution Zones
                        </div>
                        {st.zones.map((z) => {
                          const playerInZone = Object.values(elecState?.propertiesById || {}).some(
                            (p) => p.zoneId === z.zoneId
                          );
                          return (
                            <div
                              key={z.zoneId}
                              className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                                playerInZone
                                  ? 'bg-amber-950/20 border-amber-500/40'
                                  : 'bg-zinc-950 border-zinc-800/80'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                                  <span className="truncate">{z.name}</span>
                                  {playerInZone && (
                                    <span className="text-[9px] font-mono text-amber-300">HOME</span>
                                  )}
                                </div>
                                <div className="text-[9px] text-zinc-400">
                                  {z.bandLabel} &middot; {z.reliabilityPct}% uptime
                                </div>
                              </div>
                              <div className="text-right font-mono tabular-nums shrink-0">
                                <div
                                  className={`text-[10px] font-black ${
                                    z.lightOn
                                      ? z.status === 'Unstable Supply'
                                        ? 'text-amber-300'
                                        : 'text-emerald-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {z.status}
                                </div>
                                <div className="text-[9px] text-zinc-400">
                                  {z.lightOn ? `${z.voltage}V` : 'Outage'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {st.recentHistory.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-400">
                            Recent Feeder Events
                          </div>
                          {st.recentHistory.slice(0, 3).map((ev) => (
                            <div key={ev.id} className="text-[10px] text-zinc-400 flex items-center justify-between gap-2">
                              <span className="truncate">
                                {ev.zoneName}: {ev.reason}
                              </span>
                              <span className="font-mono text-[9px] text-zinc-500 shrink-0">
                                {new Date(ev.startedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 4: SUNDAY WEEKLY BILLING & LEDGER
          ================================================================= */}
      {tab === 'bills' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                  Automatic Sunday Utility Billing
                </div>
                <div className="text-xs font-black text-white mt-0.5">
                  Every Sunday (Africa/Lagos WAT)
                </div>
              </div>
              <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                Next in {nextSundayDays}d
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 leading-relaxed">
              Public utility bills cover grid electricity only and deduct automatically every Sunday from your Bank account. Fuel &amp; equipment servicing remain separate.
            </p>
            {activePropState && (
              <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-zinc-300">Est. Sunday Bill ({activePropState.propertyTitle})</span>
                <strong className="text-amber-300">{formatMoney(activePropState.currency, estimatedActiveWeeklyBill)}</strong>
              </div>
            )}
          </div>

          {/* Unpaid / Overdue Bills */}
          {unpaidBills.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-rose-400 px-1">
                Unpaid &amp; Overdue Utility Bills
              </div>
              {unpaidBills.map((b) => {
                const prop = elecState?.propertiesById?.[b.propertyId];
                const tariff = TARIFF_RATES[b.tariffCategory || 'residential'];
                const reconFee = prop?.publicGridDisconnected
                  ? b.currency === 'CAD'
                    ? tariff.reconnectFeeCAD
                    : tariff.reconnectFeeNGN
                  : 0;
                const dueTotal = b.amountMajor + reconFee;
                return (
                  <div key={b.id} className="rounded-2xl bg-rose-950/40 border border-rose-500/40 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{b.propertyTitle}</div>
                        <div className="text-[10px] text-rose-300 font-mono">
                          {b.periodLabel} &middot; {b.kwhConsumed} kWh ({b.tariffCategory})
                        </div>
                        {b.failureReason && (
                          <div className="text-[10px] text-zinc-300 mt-1">{b.failureReason}</div>
                        )}
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-black text-rose-300">{formatMoney(b.currency, dueTotal)}</div>
                        {reconFee > 0 && (
                          <div className="text-[9px] text-rose-400">+{formatMoney(b.currency, reconFee)} reconnect</div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handlePayBill(b.id)}
                      className="w-full min-h-[44px] rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs cursor-pointer"
                    >
                      Pay Bill{reconFee > 0 ? ' & Reconnect Power' : ''}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Billing History */}
          <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Sunday Electricity Bill History ({bills.length})
            </div>
            {bills.length === 0 ? (
              <div className="text-[11px] text-zinc-500 py-3 text-center">
                No Sunday bills generated yet. Next settlement runs on Sunday ({watClock.dateStr}).
              </div>
            ) : (
              <div className="divide-y divide-zinc-800">
                {bills.slice(0, 15).map((b) => (
                  <div key={b.id} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{b.propertyTitle}</div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        {b.weekKey} &middot; {b.kwhConsumed} kWh &middot; {b.status}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={b.status === 'PAID' ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>
                        {formatMoney(b.currency, b.amountMajor)}
                      </div>
                      {b.receiptRef && <div className="text-[9px] text-zinc-500">{b.receiptRef}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Separate Fuel & Maintenance Logs */}
          {(fuelHistory.length > 0 || maintHistory.length > 0) && (
            <div className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Separate Fuel &amp; Equipment Servicing Ledger
              </div>
              <div className="divide-y divide-zinc-800">
                {fuelHistory.slice(0, 5).map((f) => (
                  <div key={f.id} className="py-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300 flex items-center gap-1.5">
                      <Fuel className="w-3 h-3 text-orange-400" />
                      {f.liters}L {f.fuelType.toUpperCase()}
                    </span>
                    <span className="font-mono text-orange-300 tabular-nums">
                      {formatMoney(f.currency, f.totalCostMajor)}
                    </span>
                  </div>
                ))}
                {maintHistory.slice(0, 5).map((m) => (
                  <div key={m.id} className="py-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300 flex items-center gap-1.5">
                      <Wrench className="w-3 h-3 text-sky-400" />
                      {m.serviceTitle}
                    </span>
                    <span className="font-mono text-sky-300 tabular-nums">
                      {formatMoney(m.currency, m.costMajor)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          TAB 5: EQUIPMENT STORE
          ================================================================= */}
      {tab === 'store' && (
        <div className="space-y-3">
          {!activePropAsset && (
            <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 text-[11px] text-amber-200">
              Rent or buy a house in Houses first so you can install equipment onto your property.
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'generator', label: 'Generators', Icon: Flame },
                { id: 'inverter', label: 'Inverters', Icon: BatteryCharging },
                { id: 'solar', label: 'Solar', Icon: Sun },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setStoreCat(id)}
                className={`min-h-[42px] rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-black cursor-pointer ${
                  storeCat === id
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {storeCat === 'generator' && (
            <div className="space-y-2.5">
              <div className="text-[10px] text-zinc-400 px-1">
                All generators install strictly outdoors in your property compound (never inside rooms).
              </div>
              {GENERATOR_CATALOG.map((g) => {
                const price = activeCurrency === 'CAD' ? g.priceCAD : g.priceNGN;
                const installed = activePropState?.generator?.modelId === g.modelId;
                return (
                  <div key={g.modelId} className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{g.name}</div>
                        <div className="text-[10px] text-orange-300 font-mono mt-0.5 tabular-nums">
                          {g.kvaRating}kVA ({g.capacityWatts}W) &middot; {g.fuelType.toUpperCase()} &middot; {g.tankCapacityLiters}L Tank
                        </div>
                      </div>
                      <span className="text-xs font-mono font-black text-emerald-300 tabular-nums shrink-0">
                        {formatMoney(activeCurrency, price)}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-relaxed">{g.desc}</p>
                    <button
                      type="button"
                      disabled={!activePropAsset || installed || Boolean(busyKey)}
                      onClick={() => handleBuyEquipment('generator', g.modelId, g.name)}
                      className={`w-full min-h-[44px] rounded-xl font-black text-xs cursor-pointer transition-all ${
                        installed
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-40'
                      }`}
                    >
                      {installed ? 'Installed Outdoors ✓' : 'Buy & Install Outdoors'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {storeCat === 'inverter' && (
            <div className="space-y-2.5">
              {INVERTER_CATALOG.map((inv) => {
                const price = activeCurrency === 'CAD' ? inv.priceCAD : inv.priceNGN;
                const installed = activePropState?.inverter?.modelId === inv.modelId;
                return (
                  <div key={inv.modelId} className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{inv.name}</div>
                        <div className="text-[10px] text-sky-300 font-mono mt-0.5 tabular-nums">
                          {inv.capacityWatts}W Output &middot; {(inv.batteryCapacityWh / 1000).toFixed(1)}kWh Battery
                        </div>
                      </div>
                      <span className="text-xs font-mono font-black text-emerald-300 tabular-nums shrink-0">
                        {formatMoney(activeCurrency, price)}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-relaxed">{inv.desc}</p>
                    <button
                      type="button"
                      disabled={!activePropAsset || installed || Boolean(busyKey)}
                      onClick={() => handleBuyEquipment('inverter', inv.modelId, inv.name)}
                      className={`w-full min-h-[44px] rounded-xl font-black text-xs cursor-pointer transition-all ${
                        installed
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-40'
                      }`}
                    >
                      {installed ? 'Installed ✓' : 'Buy & Install Inverter'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {storeCat === 'solar' && (
            <div className="space-y-2.5">
              {SOLAR_CATALOG.map((sol) => {
                const price = activeCurrency === 'CAD' ? sol.priceCAD : sol.priceNGN;
                const installed = activePropState?.solar?.modelId === sol.modelId;
                return (
                  <div key={sol.modelId} className="rounded-2xl bg-zinc-900/95 border border-zinc-800 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white">{sol.name}</div>
                        <div className="text-[10px] text-amber-300 font-mono mt-0.5 tabular-nums">
                          {(sol.panelCapacityWatts / 1000).toFixed(1)}kW Panels &middot; {(sol.batteryCapacityWh / 1000).toFixed(1)}kWh Bank
                        </div>
                      </div>
                      <span className="text-xs font-mono font-black text-emerald-300 tabular-nums shrink-0">
                        {formatMoney(activeCurrency, price)}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-relaxed">{sol.desc}</p>
                    <button
                      type="button"
                      disabled={!activePropAsset || installed || Boolean(busyKey)}
                      onClick={() => handleBuyEquipment('solar', sol.modelId, sol.name)}
                      className={`w-full min-h-[44px] rounded-xl font-black text-xs cursor-pointer transition-all ${
                        installed
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-40'
                      }`}
                    >
                      {installed ? 'Installed on Roof ✓' : 'Buy & Install Solar'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
