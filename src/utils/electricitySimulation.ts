/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure deterministic Electricity, NEPA Zone Grid, Backup Priority (Solar / Inverter / Generator),
 * Appliance Capacity Validation & Automatic Sunday Weekly Billing simulation engine.
 * Shared across Server Engine, Static Fallback, React UI, and Automated Tests.
 */

import {
  APPLIANCE_CATALOG,
  computeConnectedLoadWatts,
  DEFAULT_CONNECTED_APPLIANCES,
  DEFAULT_POWER_SETTINGS,
  FUEL_PRICE_PER_LITER,
  GENERATOR_ACCESSORIES,
  GENERATOR_CATALOG,
  getCanadaPowerCondition,
  inferPropertyTariffCategory,
  INVERTER_CATALOG,
  MAINTENANCE_SERVICES,
  NIGERIA_STATE_POWER_METADATA,
  normalizePowerStateId,
  resolveNeighbourhoodZoneId,
  SOLAR_CATALOG,
  TARIFF_RATES,
} from '../data/electricityCatalog';
import { getEligibleSundayWatKeys, getLatestSundayWatKey } from '../server/watTime';
import {
  ApplianceKey,
  ElectricityBillRecord,
  FuelKind,
  GeneratorUnit,
  InverterUnit,
  NeighbourhoodPowerZone,
  PowerManagementSettings,
  PowerOutageLogEntry,
  PowerSourceType,
  PowerSupplyStatus,
  PowerTransitionAlert,
  PropertyAsset,
  PropertyElectricityState,
  SolarSystemUnit,
  StatePowerCondition,
  UserElectricityState,
} from '../types/game';

export interface WeatherLightSnapshot {
  isDay?: boolean;
  cloudCoverPct?: number;
  rainMm?: number;
  weatherCode?: number;
  weatherType?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function deterministicScore(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}

/**
 * Builds complete 36 Nigerian States + FCT + Canada grid with distinct neighbourhood zones.
 */
export function buildInitialNationalPowerGrid(nowMs: number = Date.now()): Record<string, StatePowerCondition> {
  const grid: Record<string, StatePowerCondition> = {};
  grid['canada'] = getCanadaPowerCondition(nowMs);

  for (const [stateId, meta] of Object.entries(NIGERIA_STATE_POWER_METADATA)) {
    const zones: NeighbourhoodPowerZone[] = meta.zones.map((zMeta, idx) => {
      const rel = clamp(meta.baseReliabilityPct + zMeta.reliabilityBonus, 28, 97);
      const roll = deterministicScore(`${stateId}:${zMeta.slug}:init:${idx}`);
      const lightOn = roll * 100 <= rel;
      const unstableRoll = deterministicScore(`${stateId}:${zMeta.slug}:volt`);
      const isUnstable = lightOn && unstableRoll > 0.84;
      const status: PowerSupplyStatus = !lightOn
        ? 'Power Outage'
        : isUnstable
          ? 'Unstable Supply'
          : 'Electricity Available';
      const voltage = !lightOn ? 0 : isUnstable ? 172 + Math.round(unstableRoll * 16) : 216 + Math.round(roll * 16);

      return {
        zoneId: `${stateId}:${zMeta.slug}`,
        stateId,
        name: zMeta.name,
        bandLabel: zMeta.bandLabel,
        status,
        lightOn,
        voltage,
        reliabilityPct: rel,
        outageFrequencyLabel:
          rel >= 82 ? 'Very Low' : rel >= 68 ? 'Low' : rel >= 55 ? 'Moderate' : rel >= 45 ? 'High' : 'Frequent',
        typicalRestorationPattern: meta.typicalRestorationPattern,
        currentCondition: !lightOn
          ? `Feeder tripped — awaiting ${meta.feederCompany} restoration`
          : isUnstable
            ? `Low voltage fluctuation (${voltage}V) reported on local transformer`
            : `Steady ${voltage}V feeder supply online`,
        estimatedRestorationAtMs: lightOn ? null : nowMs + (12 + idx * 7) * 60_000,
        lastTransitionAtMs: nowMs - (idx + 1) * 180_000,
      };
    });

    const onCount = zones.filter((z) => z.lightOn).length;
    const majorityOn = onCount >= Math.ceil(zones.length / 2);
    const anyUnstable = zones.some((z) => z.status === 'Unstable Supply');
    const summaryStatus: PowerSupplyStatus =
      onCount === 0 ? 'Power Outage' : !majorityOn ? 'Power Outage' : anyUnstable ? 'Unstable Supply' : 'Electricity Available';
    const avgVoltage = onCount > 0 ? Math.round(zones.filter((z) => z.lightOn).reduce((s, z) => s + z.voltage, 0) / onCount) : 0;

    grid[stateId] = {
      stateId,
      stateName: meta.stateName,
      country: 'nigeria',
      feederCompany: meta.feederCompany,
      status: summaryStatus,
      lightOn: majorityOn,
      reliabilityPct: meta.baseReliabilityPct,
      outageFrequencyLabel: meta.outageFrequencyLabel,
      typicalRestorationPattern: meta.typicalRestorationPattern,
      currentCondition:
        onCount === zones.length
          ? `All ${zones.length} feeders online (${meta.feederCompany})`
          : onCount === 0
            ? `State-wide ${meta.feederCompany} outage in progress`
            : `${onCount}/${zones.length} neighbourhood feeders energized`,
      voltage: avgVoltage,
      megawatt: onCount > 0 ? 1200 + onCount * 420 : 0,
      zones,
      recentHistory: zones
        .filter((z) => !z.lightOn)
        .slice(0, 2)
        .map((z, idx) => ({
          id: `log_${stateId}_${idx}_${nowMs}`,
          zoneId: z.zoneId,
          zoneName: z.name,
          stateId,
          status: z.status,
          reason: `${meta.feederCompany} rotational load-shedding`,
          startedAtMs: z.lastTransitionAtMs,
          voltage: z.voltage,
        })),
      updatedAtMs: nowMs,
    };
  }

  if (grid['fct']) {
    grid['fct_abuja'] = { ...grid['fct'] };
  }
  return grid;
}

/**
 * Evolves 3-5 neighbourhood zones across Nigeria per cycle so states experience authentic
 * independent outages, unstable brownouts, and restorations without locking Canada.
 */
export function advanceNationalPowerGrid(
  grid: Record<string, StatePowerCondition>,
  nowMs: number = Date.now(),
  minZoneChanges = 3
): Record<string, StatePowerCondition> {
  const next: Record<string, StatePowerCondition> = { ...grid };
  next['canada'] = getCanadaPowerCondition(nowMs);

  const nigerianIds = Object.keys(NIGERIA_STATE_POWER_METADATA);
  const pickCount = Math.max(minZoneChanges, 3 + (Math.floor(nowMs / 1000) % 3));

  for (let i = 0; i < pickCount; i++) {
    const stateId = nigerianIds[Math.floor(Math.random() * nigerianIds.length)];
    const st = next[stateId];
    if (!st || !st.zones?.length) continue;

    const zIdx = Math.floor(Math.random() * st.zones.length);
    const prevZone = st.zones[zIdx];
    if (prevZone.ownerOverrideLocked) continue;

    // Bias transition toward the zone's real reliability rating
    const restoreChance = prevZone.reliabilityPct / 100;
    let nextLightOn = prevZone.lightOn;
    let nextStatus: PowerSupplyStatus = prevZone.status;
    let nextVoltage = prevZone.voltage;

    if (!prevZone.lightOn) {
      // Outage -> either restore or stay off
      if (Math.random() < Math.max(0.38, restoreChance)) {
        nextLightOn = true;
        const unstable = Math.random() < 0.16;
        nextStatus = unstable ? 'Unstable Supply' : 'Supply Restored';
        nextVoltage = unstable ? 174 + Math.floor(Math.random() * 16) : 216 + Math.floor(Math.random() * 18);
      }
    } else {
      // Light ON -> chance of outage or unstable voltage inversely tied to reliability
      const tripProb = clamp((100 - prevZone.reliabilityPct) / 145, 0.08, 0.55);
      const roll = Math.random();
      if (roll < tripProb) {
        nextLightOn = false;
        nextStatus = 'Power Outage';
        nextVoltage = 0;
      } else if (roll < tripProb + 0.15) {
        nextLightOn = true;
        nextStatus = 'Unstable Supply';
        nextVoltage = 168 + Math.floor(Math.random() * 18);
      } else {
        nextLightOn = true;
        nextStatus = 'Electricity Available';
        nextVoltage = 218 + Math.floor(Math.random() * 16);
      }
    }

    const updatedZones = st.zones.map((z, idx) => {
      if (idx !== zIdx) return z;
      const changed = z.lightOn !== nextLightOn || z.status !== nextStatus;
      return {
        ...z,
        lightOn: nextLightOn,
        status: nextStatus,
        voltage: nextVoltage,
        estimatedRestorationAtMs: nextLightOn ? null : nowMs + (10 + Math.floor(Math.random() * 25)) * 60_000,
        lastTransitionAtMs: changed ? nowMs : z.lastTransitionAtMs,
        currentCondition: !nextLightOn
          ? `NEPA outage on ${z.name} feeder`
          : nextStatus === 'Unstable Supply'
            ? `Low-voltage fluctuation (${nextVoltage}V) on ${z.name}`
            : nextStatus === 'Supply Restored'
              ? `Up NEPA! Supply restored (${nextVoltage}V)`
              : `Steady supply (${nextVoltage}V)`,
      };
    });

    const newZone = updatedZones[zIdx];
    const nextHistory = [...(st.recentHistory || [])];
    if (newZone.lightOn !== prevZone.lightOn || newZone.status !== prevZone.status) {
      const logEntry: PowerOutageLogEntry = {
        id: `log_${stateId}_${zIdx}_${nowMs}`,
        zoneId: newZone.zoneId,
        zoneName: newZone.name,
        stateId,
        status: newZone.status,
        reason: !newZone.lightOn
          ? `${st.feederCompany} feeder fault / load-shedding`
          : newZone.status === 'Unstable Supply'
            ? 'Transformer phase voltage sag'
            : `${st.feederCompany} feeder re-energized`,
        startedAtMs: nowMs,
        restoredAtMs: newZone.lightOn ? nowMs : undefined,
        voltage: newZone.voltage,
      };
      nextHistory.unshift(logEntry);
    }

    const onCount = updatedZones.filter((z) => z.lightOn).length;
    const majorityOn = onCount >= Math.ceil(updatedZones.length / 2);
    const avgV = onCount > 0 ? Math.round(updatedZones.filter((z) => z.lightOn).reduce((s, z) => s + z.voltage, 0) / onCount) : 0;

    next[stateId] = {
      ...st,
      zones: updatedZones,
      lightOn: majorityOn,
      status:
        onCount === 0
          ? 'Power Outage'
          : !majorityOn
            ? 'Power Outage'
            : updatedZones.some((z) => z.status === 'Unstable Supply')
              ? 'Unstable Supply'
              : 'Electricity Available',
      voltage: avgV,
      megawatt: onCount > 0 ? 1150 + onCount * 430 : 0,
      currentCondition:
        onCount === updatedZones.length
          ? `All ${updatedZones.length} zones energized (${st.feederCompany})`
          : onCount === 0
            ? `State-wide ${st.feederCompany} outage`
            : `${onCount}/${updatedZones.length} neighbourhoods have light`,
      recentHistory: nextHistory.slice(0, 14),
      updatedAtMs: nowMs,
    };
  }

  if (next['fct']) {
    next['fct_abuja'] = { ...next['fct'] };
  }
  return next;
}

export function applyOwnerGridOverride(
  grid: Record<string, StatePowerCondition>,
  opts: { stateId?: string; zoneId?: string; lightOn?: boolean; masterBlackout?: boolean; masterPowerOn?: boolean },
  nowMs: number = Date.now()
): Record<string, StatePowerCondition> {
  const next: Record<string, StatePowerCondition> = { ...grid };

  const setStateAllZones = (stId: string, on: boolean, lockOverride = false) => {
    const st = next[stId];
    if (!st || stId === 'canada') return;
    const updatedZones = st.zones.map((z) => ({
      ...z,
      lightOn: on,
      status: (on ? 'Supply Restored' : 'Power Outage') as PowerSupplyStatus,
      voltage: on ? 226 : 0,
      estimatedRestorationAtMs: on ? null : nowMs + 15 * 60_000,
      lastTransitionAtMs: nowMs,
      ownerOverrideLocked: lockOverride,
      currentCondition: on ? 'Up NEPA! Grid restored (226V)' : 'NEPA outage triggered',
    }));
    next[stId] = {
      ...st,
      lightOn: on,
      status: on ? 'Supply Restored' : 'Power Outage',
      voltage: on ? 226 : 0,
      megawatt: on ? 3200 : 0,
      zones: updatedZones,
      currentCondition: on ? `All ${updatedZones.length} zones energized` : 'National grid blackout',
      updatedAtMs: nowMs,
    };
  };

  if (opts.masterBlackout) {
    for (const stId of Object.keys(NIGERIA_STATE_POWER_METADATA)) {
      setStateAllZones(stId, false, false);
    }
  } else if (opts.masterPowerOn) {
    for (const stId of Object.keys(NIGERIA_STATE_POWER_METADATA)) {
      setStateAllZones(stId, true, false);
    }
  } else if (opts.zoneId && opts.stateId) {
    const stId = normalizePowerStateId(opts.stateId);
    if (stId !== 'canada' && next[stId]) {
      const on = Boolean(opts.lightOn);
      const st = next[stId];
      const updatedZones = st.zones.map((z) =>
        z.zoneId === opts.zoneId
          ? {
              ...z,
              lightOn: on,
              status: (on ? 'Supply Restored' : 'Power Outage') as PowerSupplyStatus,
              voltage: on ? 225 : 0,
              lastTransitionAtMs: nowMs,
              currentCondition: on ? 'Restored by grid control (225V)' : 'Feeder isolated (0V)',
            }
          : z
      );
      const onCount = updatedZones.filter((z) => z.lightOn).length;
      next[stId] = {
        ...st,
        zones: updatedZones,
        lightOn: onCount >= Math.ceil(updatedZones.length / 2),
        status: onCount === 0 ? 'Power Outage' : onCount === updatedZones.length ? 'Electricity Available' : 'Unstable Supply',
        voltage: onCount > 0 ? 225 : 0,
        megawatt: onCount * 520,
        updatedAtMs: nowMs,
      };
    }
  } else if (opts.stateId) {
    const stId = normalizePowerStateId(opts.stateId);
    if (stId !== 'canada') {
      setStateAllZones(stId, Boolean(opts.lightOn), false);
    }
  }

  next['canada'] = getCanadaPowerCondition(nowMs);
  if (next['fct']) next['fct_abuja'] = { ...next['fct'] };
  return next;
}

export function resolveZoneForProperty(
  grid: Record<string, StatePowerCondition>,
  stateIdRaw: string,
  neighborhoodOrTitle = ''
): { stateCondition: StatePowerCondition; zone: NeighbourhoodPowerZone } {
  const { stateId, zoneId } = resolveNeighbourhoodZoneId(stateIdRaw, neighborhoodOrTitle);
  if (stateId === 'canada') {
    const can = grid['canada'] || getCanadaPowerCondition();
    return { stateCondition: can, zone: can.zones[0] };
  }
  const st = grid[stateId] || grid['lagos'] || getCanadaPowerCondition();
  const zone = st.zones.find((z) => z.zoneId === zoneId) || st.zones[0];
  return { stateCondition: st, zone };
}

export function createEmptyUserElectricityState(nowMs: number = Date.now()): UserElectricityState {
  return {
    propertiesById: {},
    bills: [],
    fuelHistory: [],
    maintenanceHistory: [],
    recentAlerts: [],
    updatedAtMs: nowMs,
  };
}

export function createPropertyElectricityState(
  prop: Pick<PropertyAsset, 'id' | 'title' | 'type' | 'stateId' | 'neighborhood'>,
  nowMs: number = Date.now()
): PropertyElectricityState {
  const { stateId, zoneId } = resolveNeighbourhoodZoneId(prop.stateId, `${prop.neighborhood} ${prop.title}`);
  const isCanada = stateId === 'canada';
  return {
    propertyId: prop.id,
    propertyTitle: prop.title,
    stateId,
    neighborhood: prop.neighborhood || zoneId,
    zoneId,
    country: isCanada ? 'canada' : 'nigeria',
    currency: isCanada ? 'CAD' : 'NGN',
    tariffCategory: inferPropertyTariffCategory(prop),
    publicGridDisconnected: false,
    unpaidSundaysCount: 0,
    lastBilledSundayKey: getLatestSundayWatKey(nowMs),
    activeSource: 'PUBLIC_GRID',
    currentLoadWatts: 620,
    availableCapacityWatts: isCanada ? 25000 : 18000,
    overloadBlockedReason: null,
    unbilledKwh: 0,
    totalLifetimeKwh: 0,
    connectedAppliances: { ...DEFAULT_CONNECTED_APPLIANCES },
    settings: { ...DEFAULT_POWER_SETTINGS },
    generator: null,
    inverter: null,
    solar: null,
    pendingInstallationUntilMs: null,
    lastTickAtMs: nowMs,
    lastNoticeCode: isCanada ? 'can:on' : 'init',
  };
}

export function computeSolarGenerationOutput(
  solar: SolarSystemUnit,
  weather?: WeatherLightSnapshot
): { watts: number; weatherEfficiencyPct: number } {
  const isDay = weather?.isDay ?? true;
  if (!isDay) {
    return { watts: 0, weatherEfficiencyPct: 0 };
  }
  const cloud = clamp(Number(weather?.cloudCoverPct ?? 20), 0, 100);
  const rain = Math.max(0, Number(weather?.rainMm ?? 0));
  const wType = String(weather?.weatherType || '').toLowerCase();

  let weatherFactor = 1.0 - (cloud / 100) * 0.42;
  if (rain > 2 || wType.includes('thunder') || wType.includes('heavy')) {
    weatherFactor = Math.min(weatherFactor, 0.24);
  } else if (rain > 0.1 || wType.includes('rain') || wType.includes('drizzle')) {
    weatherFactor = Math.min(weatherFactor, 0.42);
  } else if (wType.includes('cloud') || wType.includes('overcast')) {
    weatherFactor = Math.min(weatherFactor, 0.62);
  }
  weatherFactor = clamp(weatherFactor, 0.15, 1.0);

  const dirtFactor = clamp(solar.panelCleanlinessPct / 100, 0.3, 1.0);
  const healthFactor = clamp(solar.systemConditionPct / 100, 0.2, 1.0);
  const watts = Math.round(solar.panelCapacityWatts * weatherFactor * dirtFactor * healthFactor);
  return {
    watts,
    weatherEfficiencyPct: Math.round(weatherFactor * 100),
  };
}

export function reconcilePropertyPowerTick(params: {
  propState: PropertyElectricityState;
  zone: NeighbourhoodPowerZone;
  weather?: WeatherLightSnapshot;
  nowMs: number;
}): {
  nextProp: PropertyElectricityState;
  newAlerts: PowerTransitionAlert[];
} {
  const { propState, zone, weather, nowMs } = params;
  const dtMs = clamp(nowMs - (propState.lastTickAtMs || nowMs), 0, 6 * 3600 * 1000);
  const dtHours = dtMs / 3_600_000;
  // Gameplay energy scaling factor so real-time 1 hour produces ~1.4x realistic residential cycles while idle keeps consumption bounded
  const simEnergyHours = Math.max(dtHours, 0);

  const next: PropertyElectricityState = {
    ...propState,
    zoneId: zone.zoneId,
    connectedAppliances: { ...DEFAULT_CONNECTED_APPLIANCES, ...(propState.connectedAppliances || {}) },
    settings: { ...DEFAULT_POWER_SETTINGS, ...(propState.settings || {}) },
    generator: propState.generator ? { ...propState.generator } : null,
    inverter: propState.inverter ? { ...propState.inverter } : null,
    solar: propState.solar ? { ...propState.solar } : null,
    lastTickAtMs: nowMs,
  };

  const alerts: PowerTransitionAlert[] = [];
  const isNigeria = next.country !== 'canada';
  const gridDelivering = !next.publicGridDisconnected && (isNigeria ? zone.lightOn : true);

  // 1. Update solar daytime production + subtle dust accumulation over time
  if (next.solar && next.solar.isEnabled) {
    if (simEnergyHours > 0) {
      next.solar.panelCleanlinessPct = round2(clamp(next.solar.panelCleanlinessPct - simEnergyHours * 0.35, 25, 100));
    }
    const gen = computeSolarGenerationOutput(next.solar, weather);
    next.solar.currentGenerationWatts = gen.watts;
    next.solar.weatherEfficiencyPct = gen.weatherEfficiencyPct;
  } else if (next.solar) {
    next.solar.currentGenerationWatts = 0;
    next.solar.weatherEfficiencyPct = 0;
  }

  // 2. Helper availability checks for each backup
  const canSolarSupply = (loadW: number): { ok: boolean; capW: number; effectiveMaxWh: number } => {
    if (!next.solar || !next.solar.isEnabled || next.solar.systemConditionPct <= 5) {
      return { ok: false, capW: 0, effectiveMaxWh: 0 };
    }
    const effectiveMaxWh = (next.solar.batteryCapacityWh * clamp(next.solar.batteryHealthPct, 15, 100)) / 100;
    const capW = Math.max(next.solar.panelCapacityWatts, Math.round(next.solar.batteryCapacityWh * 0.65));
    const hasEnergy = next.solar.storedWh > 12 || next.solar.currentGenerationWatts >= Math.min(loadW, 180);
    return { ok: hasEnergy, capW, effectiveMaxWh };
  };

  const canInverterSupply = (): { ok: boolean; capW: number; effectiveMaxWh: number } => {
    if (!next.inverter || !next.inverter.isEnabled || next.inverter.conditionPct <= 5) {
      return { ok: false, capW: 0, effectiveMaxWh: 0 };
    }
    const effectiveMaxWh = (next.inverter.batteryCapacityWh * clamp(next.inverter.batteryHealthPct, 15, 100)) / 100;
    const capW = Math.round(next.inverter.capacityWatts * clamp(next.inverter.conditionPct / 100, 0.5, 1));
    return { ok: next.inverter.storedWh > 12, capW, effectiveMaxWh };
  };

  const canGeneratorSupply = (allowAutoStart: boolean): { ok: boolean; capW: number } => {
    if (!next.generator) return { ok: false, capW: 0 };
    if (next.generator.currentFuelLiters <= 0.01 || next.generator.conditionPct <= 5) {
      next.generator.isRunning = false;
      return { ok: false, capW: 0 };
    }
    if (next.generator.isRunning) {
      return { ok: true, capW: next.generator.capacityWatts };
    }
    if (
      allowAutoStart &&
      next.settings.generatorSwitchMode === 'AUTO' &&
      next.settings.changeoverEnabled &&
      next.generator.hasChangeoverSwitch
    ) {
      next.generator.isRunning = true;
      return { ok: true, capW: next.generator.capacityWatts };
    }
    return { ok: false, capW: 0 };
  };

  // Compute load preview assuming potential backup vs grid
  const tentativeLoad = computeConnectedLoadWatts(
    next.connectedAppliances,
    next.settings.energySavingMode,
    !gridDelivering && Boolean(next.solar || next.inverter)
  );

  let chosenSource: PowerSourceType = 'NONE';
  let chosenCapacityWatts = 0;

  if (gridDelivering) {
    // Public grid active! Auto-stop generator if changeover enabled
    if (next.generator?.isRunning && next.settings.changeoverEnabled) {
      next.generator.isRunning = false;
    }
    chosenSource = 'PUBLIC_GRID';
    chosenCapacityWatts = isNigeria ? (zone.status === 'Unstable Supply' ? 6500 : 18000) : 28000;
  } else {
    // Public grid is OFF or disconnected -> select backup by priority & settings
    const order: Array<'SOLAR' | 'INVERTER' | 'GENERATOR'> =
      next.settings.preferredBackupSource === 'GENERATOR_FIRST'
        ? ['GENERATOR', 'SOLAR', 'INVERTER']
        : next.settings.preferredBackupSource === 'INVERTER_FIRST'
          ? ['INVERTER', 'SOLAR', 'GENERATOR']
          : ['SOLAR', 'INVERTER', 'GENERATOR'];

    if (next.settings.solarPriority && order[0] !== 'SOLAR') {
      const idx = order.indexOf('SOLAR');
      if (idx > 0) {
        order.splice(idx, 1);
        order.unshift('SOLAR');
      }
    }

    for (const candidate of order) {
      if (candidate === 'SOLAR') {
        const sCheck = canSolarSupply(tentativeLoad.activeWatts);
        if (sCheck.ok) {
          chosenSource = 'SOLAR';
          chosenCapacityWatts = sCheck.capW;
          break;
        }
      } else if (candidate === 'INVERTER') {
        if (!next.settings.autoInverterSwitching) continue;
        const iCheck = canInverterSupply();
        if (iCheck.ok) {
          chosenSource = 'INVERTER';
          chosenCapacityWatts = iCheck.capW;
          break;
        }
      } else if (candidate === 'GENERATOR') {
        const gCheck = canGeneratorSupply(true);
        if (gCheck.ok) {
          chosenSource = 'GENERATOR';
          chosenCapacityWatts = gCheck.capW;
          break;
        }
      }
    }
  }

  // Recompute load after knowing active source
  const usingBatteryBackup = chosenSource === 'SOLAR' || chosenSource === 'INVERTER';
  const loadInfo = computeConnectedLoadWatts(next.connectedAppliances, next.settings.energySavingMode, usingBatteryBackup);
  let activeLoadWatts = loadInfo.activeWatts;
  let overloadMsg: string | null = null;

  // Capacity overload enforcement: block/shed heavy loads if connected load exceeds active source capacity
  if (chosenSource !== 'NONE' && activeLoadWatts > chosenCapacityWatts) {
    const heavyOrder: ApplianceKey[] = ['ac', 'kitchen_stove', 'washer', 'gaming_pc', 'fridge', 'tv'];
    const blockedNames: string[] = [];
    for (const hk of heavyOrder) {
      if (activeLoadWatts <= chosenCapacityWatts) break;
      if (next.connectedAppliances[hk]) {
        const spec = APPLIANCE_CATALOG.find((a) => a.key === hk);
        if (spec) {
          activeLoadWatts = Math.max(0, activeLoadWatts - spec.watts);
          next.connectedAppliances[hk] = false;
          blockedNames.push(spec.label);
        }
      }
    }
    if (blockedNames.length > 0) {
      overloadMsg = `Overload protection: turned off ${blockedNames.join(', ')} (max ${chosenCapacityWatts}W on ${chosenSource.replace('_', ' ')}).`;
    }
  }

  if (chosenSource === 'NONE') {
    activeLoadWatts = 0;
  }

  next.activeSource = chosenSource;
  next.currentLoadWatts = activeLoadWatts;
  next.availableCapacityWatts = chosenCapacityWatts;
  next.overloadBlockedReason = overloadMsg;

  // 3. Apply Energy Consumption, Charging, Fuel Burn, & Health Degradation over dtHours
  if (simEnergyHours > 0) {
    // Public Grid Billing Meter (ONLY counts energy drawn from PUBLIC_GRID, never solar/inverter/generator!)
    if (chosenSource === 'PUBLIC_GRID') {
      const kwhGrid = (activeLoadWatts / 1000) * Math.max(simEnergyHours, 0) * 18; // Gameplay weekly kWh scale (~80-160 kWh/week)
      next.unbilledKwh = round2(next.unbilledKwh + kwhGrid);
      next.totalLifetimeKwh = round2(next.totalLifetimeKwh + kwhGrid);
    }

    // Solar charging & discharging
    if (next.solar && next.solar.isEnabled) {
      const effectiveMax = (next.solar.batteryCapacityWh * clamp(next.solar.batteryHealthPct, 15, 100)) / 100;
      const solarProdWh = next.solar.currentGenerationWatts * simEnergyHours * 12;
      const gridTopupWh = gridDelivering ? Math.min(900, next.solar.panelCapacityWatts * 0.4) * simEnergyHours * 10 : 0;
      const drainWh = chosenSource === 'SOLAR' ? activeLoadWatts * simEnergyHours * 12 : 0;

      const netWh = solarProdWh + gridTopupWh - drainWh;
      const prevWh = next.solar.storedWh;
      next.solar.storedWh = round2(clamp(prevWh + netWh, 0, effectiveMax));
      next.solar.chargePct = effectiveMax > 0 ? Math.round((next.solar.storedWh / effectiveMax) * 100) : 0;
      if (drainWh > solarProdWh && next.solar.chargePct < 20) {
        next.solar.batteryHealthPct = round2(clamp(next.solar.batteryHealthPct - simEnergyHours * 0.55, 25, 100));
      }
      next.solar.systemConditionPct = round2(clamp(next.solar.systemConditionPct - simEnergyHours * 0.08, 25, 100));

      if (prevWh > 0 && next.solar.storedWh <= 0.1 && next.solar.currentGenerationWatts < 100 && !gridDelivering) {
        alerts.push({
          id: `al_${nowMs}_sol_dep`,
          propertyId: next.propertyId,
          propertyTitle: next.propertyTitle,
          zoneId: next.zoneId,
          country: next.country,
          kind: 'battery_depleted',
          title: 'Solar Battery Depleted',
          message: `Solar storage depleted at ${next.propertyTitle}.`,
          hasBackup: Boolean(next.inverter?.storedWh || next.generator?.currentFuelLiters),
          createdAtMs: nowMs,
        });
      }
    }

    // Inverter charging & discharging
    if (next.inverter && next.inverter.isEnabled) {
      const effectiveMax = (next.inverter.batteryCapacityWh * clamp(next.inverter.batteryHealthPct, 15, 100)) / 100;
      const gridChargeWh = gridDelivering ? Math.round(next.inverter.capacityWatts * 0.35) * simEnergyHours * 14 : 0;
      const drainWh = chosenSource === 'INVERTER' ? activeLoadWatts * simEnergyHours * 12 : 0;
      next.inverter.isCharging = gridDelivering && next.inverter.storedWh < effectiveMax - 10;
      const prevWh = next.inverter.storedWh;
      next.inverter.storedWh = round2(clamp(prevWh + gridChargeWh - drainWh, 0, effectiveMax));
      next.inverter.chargePct = effectiveMax > 0 ? Math.round((next.inverter.storedWh / effectiveMax) * 100) : 0;

      if (drainWh > 0) {
        next.inverter.cycleCount = round2(next.inverter.cycleCount + drainWh / Math.max(1, effectiveMax));
        next.inverter.batteryHealthPct = round2(clamp(next.inverter.batteryHealthPct - simEnergyHours * (next.inverter.chargePct < 20 ? 0.8 : 0.22), 20, 100));
        next.inverter.conditionPct = round2(clamp(next.inverter.conditionPct - simEnergyHours * 0.12, 20, 100));
      }

      if (prevWh > effectiveMax * 0.15 && next.inverter.storedWh <= effectiveMax * 0.15 && chosenSource === 'INVERTER') {
        alerts.push({
          id: `al_${nowMs}_inv_low`,
          propertyId: next.propertyId,
          propertyTitle: next.propertyTitle,
          zoneId: next.zoneId,
          country: next.country,
          kind: 'battery_low',
          title: 'Inverter Battery Low',
          message: `Inverter battery below 15% at ${next.propertyTitle}.`,
          hasBackup: true,
          activeBackupLabel: 'Inverter Low',
          createdAtMs: nowMs,
        });
      }
      if (prevWh > 0 && next.inverter.storedWh <= 0.1 && !gridDelivering) {
        alerts.push({
          id: `al_${nowMs}_inv_dep`,
          propertyId: next.propertyId,
          propertyTitle: next.propertyTitle,
          zoneId: next.zoneId,
          country: next.country,
          kind: 'battery_depleted',
          title: 'Inverter Battery Empty',
          message: `Inverter battery completely drained at ${next.propertyTitle}.`,
          hasBackup: Boolean(next.generator?.currentFuelLiters),
          createdAtMs: nowMs,
        });
      }
    }

    // Generator fuel burn & wear
    if (next.generator?.isRunning) {
      const loadRatio = clamp(activeLoadWatts / Math.max(1, next.generator.capacityWatts), 0.25, 1.0);
      const burnRate = next.generator.consumptionLitersPerHour * (0.45 + 0.55 * loadRatio);
      const burnedLiters = burnRate * simEnergyHours * 8; // responsive visible fuel gauge during gameplay
      const prevFuel = next.generator.currentFuelLiters;
      next.generator.currentFuelLiters = round2(Math.max(0, prevFuel - burnedLiters));
      next.generator.runtimeHours = round2(next.generator.runtimeHours + simEnergyHours * 8);
      const wearMultiplier = next.generator.hasSoundproofEnclosure ? 0.65 : 1.0;
      next.generator.conditionPct = round2(clamp(next.generator.conditionPct - simEnergyHours * 1.4 * wearMultiplier, 0, 100));

      if (next.generator.currentFuelLiters <= 0.01) {
        next.generator.currentFuelLiters = 0;
        next.generator.isRunning = false;
        if (chosenSource === 'GENERATOR') {
          next.activeSource = 'NONE';
          next.currentLoadWatts = 0;
        }
        alerts.push({
          id: `al_${nowMs}_gen_empty`,
          propertyId: next.propertyId,
          propertyTitle: next.propertyTitle,
          zoneId: next.zoneId,
          country: next.country,
          kind: 'fuel_empty',
          title: 'Generator Out of Fuel',
          message: `${next.generator.name} ran out of ${next.generator.fuelType} at ${next.propertyTitle} and stopped.`,
          hasBackup: false,
          createdAtMs: nowMs,
        });
      } else if (prevFuel > next.generator.tankCapacityLiters * 0.15 && next.generator.currentFuelLiters <= next.generator.tankCapacityLiters * 0.15) {
        alerts.push({
          id: `al_${nowMs}_gen_low`,
          propertyId: next.propertyId,
          propertyTitle: next.propertyTitle,
          zoneId: next.zoneId,
          country: next.country,
          kind: 'fuel_low',
          title: 'Generator Fuel Low',
          message: `${next.generator.fuelType.toUpperCase()} tank below 15% at ${next.propertyTitle}. Refuel soon!`,
          hasBackup: true,
          activeBackupLabel: 'Generator',
          createdAtMs: nowMs,
        });
      }
    }
  }

  // 4. Transition Notifications — STRICTLY fired only on real state transitions (NEVER spam or show Nigeria NEPA popups in Canada)
  const backupDesc =
    next.activeSource === 'SOLAR'
      ? `Solar (${next.solar?.chargePct ?? 0}% Battery)`
      : next.activeSource === 'INVERTER'
        ? `Inverter (${next.inverter?.chargePct ?? 0}% Battery)`
        : next.activeSource === 'GENERATOR'
          ? `Outdoor Generator (${next.generator?.currentFuelLiters.toFixed(1) ?? 0}L)`
          : '';

  const noticeCode = isNigeria
    ? `${zone.zoneId}:${zone.lightOn ? zone.status : 'OFF'}:${next.publicGridDisconnected ? 'DISC' : 'CONN'}:${next.activeSource}`
    : `can:${next.publicGridDisconnected ? 'DISC' : 'CONN'}:${next.activeSource}`;

  if (next.lastNoticeCode && next.lastNoticeCode !== noticeCode && isNigeria) {
    const prevParts = next.lastNoticeCode.split(':');
    const prevGridState = prevParts[2] || '';
    const curGridState = zone.lightOn ? zone.status : 'OFF';

    if (prevGridState !== 'OFF' && curGridState === 'OFF') {
      const msgIdx = Math.abs(Math.floor(nowMs / 1000)) % 3;
      const outageMsgs = [
        'NEPA electricity has gone off.',
        'Public power supply has been interrupted in your neighbourhood.',
        'Power outage detected in your area.',
      ];
      alerts.push({
        id: `al_${nowMs}_nepa_off`,
        propertyId: next.propertyId,
        propertyTitle: next.propertyTitle,
        zoneId: next.zoneId,
        country: next.country,
        kind: next.activeSource === 'SOLAR' ? 'solar_takeover' : next.activeSource === 'INVERTER' ? 'inverter_takeover' : next.activeSource === 'GENERATOR' ? 'generator_auto_start' : 'nepa_off',
        title: outageMsgs[msgIdx],
        message:
          next.activeSource !== 'NONE'
            ? `Backup power active: ${backupDesc}`
            : `No active backup on ${next.propertyTitle}. House & appliances offline!`,
        hasBackup: next.activeSource !== 'NONE',
        activeBackupLabel: backupDesc || undefined,
        createdAtMs: nowMs,
      });
    } else if (prevGridState === 'OFF' && zone.lightOn && !next.publicGridDisconnected) {
      const msgIdx = Math.abs(Math.floor(nowMs / 1000)) % 3;
      const restoreMsgs = [
        'Up NEPA! Electricity has been restored.',
        'Public electricity is back.',
        'Power supply has returned to your neighbourhood.',
      ];
      alerts.push({
        id: `al_${nowMs}_nepa_on`,
        propertyId: next.propertyId,
        propertyTitle: next.propertyTitle,
        zoneId: next.zoneId,
        country: next.country,
        kind: 'nepa_on',
        title: restoreMsgs[msgIdx],
        message:
          next.solar || next.inverter
            ? `Public grid online (${zone.voltage}V) — backup batteries recharging!`
            : `Public grid online at ${zone.voltage}V in ${zone.name}.`,
        hasBackup: true,
        activeBackupLabel: 'Public Grid + Charging',
        createdAtMs: nowMs,
      });
    }
  }
  next.lastNoticeCode = noticeCode;

  return { nextProp: next, newAlerts: alerts };
}

/**
 * Authoritative Weekly Sunday Electricity Billing (runs in Africa/Lagos WAT, never monthly).
 * Strictly idempotent: one bill per property per Sunday weekKey.
 * Fuel & maintenance are NEVER bundled into public electricity bills.
 */
export function processWeeklySundayElectricityBilling(params: {
  userElec: UserElectricityState;
  nowMs?: number;
  createdDate?: string;
  debitBank: (currency: 'NGN' | 'CAD', amountMajor: number, bill: ElectricityBillRecord) => {
    ok: boolean;
    receiptRef?: string;
    error?: string;
  };
}): {
  nextState: UserElectricityState;
  processedBills: ElectricityBillRecord[];
  alerts: PowerTransitionAlert[];
} {
  const nowMs = params.nowMs ?? Date.now();
  const nextProps: Record<string, PropertyElectricityState> = { ...params.userElec.propertiesById };
  const nextBills: ElectricityBillRecord[] = [...(params.userElec.bills || [])];
  const processedBills: ElectricityBillRecord[] = [];
  const alerts: PowerTransitionAlert[] = [];

  for (const [propId, rawProp] of Object.entries(nextProps)) {
    const prop = { ...rawProp };
    const dueSundays = getEligibleSundayWatKeys({
      lastBilledSundayKey: prop.lastBilledSundayKey,
      createdDate: params.createdDate,
      nowMs,
      maxBackfillWeeks: 8,
    });
    if (dueSundays.length === 0) continue;

    const tariff = TARIFF_RATES[prop.tariffCategory || 'residential'];
    const cur = prop.currency;
    const ratePerKwh = cur === 'CAD' ? tariff.cadPerKwh : tariff.ngnPerKwh;
    const standing = cur === 'CAD' ? tariff.weeklyStandingCAD : tariff.weeklyStandingNGN;

    for (let i = 0; i < dueSundays.length; i++) {
      const weekKey = dueSundays[i];
      // Duplicate guard: skip if already billed for this property + Sunday weekKey
      if (nextBills.some((b) => b.propertyId === propId && b.weekKey === weekKey)) {
        prop.lastBilledSundayKey = weekKey;
        continue;
      }

      // First Sunday splits any unbilled grid kWh; subsequent catch-up weeks use conservative standing meter estimate
      const kwhForPeriod = i === 0 ? Math.max(8, round2(prop.unbilledKwh || 18)) : 14;
      const energyCharge = round2(kwhForPeriod * ratePerKwh);
      const unpaidSoFar = nextBills.filter((b) => b.propertyId === propId && b.status !== 'PAID').length;
      const latePenalty = unpaidSoFar > 0 ? round2((cur === 'CAD' ? 6 : 1500) * unpaidSoFar) : 0;
      const totalAmount = cur === 'CAD' ? round2(standing + energyCharge + latePenalty) : Math.round(standing + energyCharge + latePenalty);

      const bill: ElectricityBillRecord = {
        id: `ebill_${propId}_${weekKey}`,
        propertyId: propId,
        propertyTitle: prop.propertyTitle,
        country: prop.country,
        currency: cur,
        tariffCategory: prop.tariffCategory,
        weekKey,
        periodLabel: `Sunday Weekly Cycle (${weekKey})`,
        kwhConsumed: kwhForPeriod,
        tariffPerKwhMajor: ratePerKwh,
        standingChargeMajor: standing,
        latePenaltyMajor: latePenalty,
        amountMajor: totalAmount,
        status: 'UNPAID',
        createdAtMs: nowMs,
      };

      const debitRes = params.debitBank(cur, totalAmount, bill);
      if (debitRes.ok) {
        bill.status = 'PAID';
        bill.paidAtMs = nowMs;
        bill.receiptRef = debitRes.receiptRef;
        prop.unbilledKwh = 0;
        prop.lastBilledSundayKey = weekKey;
        alerts.push({
          id: `al_bill_${propId}_${weekKey}`,
          propertyId: propId,
          propertyTitle: prop.propertyTitle,
          zoneId: prop.zoneId,
          country: prop.country,
          kind: 'bill_paid',
          title: 'Sunday Electricity Bill Paid',
          message: `Auto-paid ${cur === 'CAD' ? `$${totalAmount.toFixed(2)} CAD` : `₦${totalAmount.toLocaleString()}`} (${kwhForPeriod} kWh) for ${prop.propertyTitle}.`,
          hasBackup: true,
          createdAtMs: nowMs,
        });
      } else {
        prop.unpaidSundaysCount = (prop.unpaidSundaysCount || 0) + 1;
        // Grace period for 1st unpaid Sunday; 2nd consecutive unpaid Sunday triggers disconnection
        const disconnectedNow = prop.unpaidSundaysCount >= 2;
        bill.status = disconnectedNow ? 'OVERDUE_DISCONNECTED' : 'UNPAID';
        bill.failureReason = debitRes.error || 'Insufficient bank balance on Sunday billing cycle';
        prop.unbilledKwh = 0;
        prop.lastBilledSundayKey = weekKey;
        if (disconnectedNow) {
          prop.publicGridDisconnected = true;
        }
        alerts.push({
          id: `al_bill_fail_${propId}_${weekKey}`,
          propertyId: propId,
          propertyTitle: prop.propertyTitle,
          zoneId: prop.zoneId,
          country: prop.country,
          kind: disconnectedNow ? 'disconnected' : 'bill_unpaid',
          title: disconnectedNow ? 'Public Electricity Disconnected' : 'Unpaid Sunday Electricity Bill',
          message: disconnectedNow
            ? `Public power disconnected at ${prop.propertyTitle} due to ${prop.unpaidSundaysCount} unpaid Sunday bills. Clear arrears in Electricity app to reconnect.`
            : `Insufficient funds for Sunday bill on ${prop.propertyTitle}. Grace period active — settle before next Sunday to avoid disconnection.`,
          hasBackup: Boolean(prop.solar || prop.inverter || prop.generator),
          createdAtMs: nowMs,
        });
      }

      nextBills.unshift(bill);
      processedBills.push(bill);
    }

    nextProps[propId] = prop;
  }

  return {
    nextState: {
      ...params.userElec,
      propertiesById: nextProps,
      bills: nextBills.slice(0, 200),
      recentAlerts: [...alerts, ...(params.userElec.recentAlerts || [])].slice(0, 60),
      updatedAtMs: nowMs,
    },
    processedBills,
    alerts,
  };
}

export function estimateBackupRuntimeLabel(prop: PropertyElectricityState): string {
  const load = Math.max(120, prop.currentLoadWatts || 250);
  if (prop.activeSource === 'GENERATOR' && prop.generator) {
    const loadRatio = clamp(load / Math.max(1, prop.generator.capacityWatts), 0.25, 1.0);
    const lph = prop.generator.consumptionLitersPerHour * (0.45 + 0.55 * loadRatio);
    const hrs = prop.generator.currentFuelLiters / Math.max(0.1, lph);
    return `${hrs.toFixed(1)}h fuel remaining`;
  }
  if (prop.activeSource === 'SOLAR' && prop.solar) {
    const netDrain = Math.max(20, load - prop.solar.currentGenerationWatts);
    if (prop.solar.currentGenerationWatts >= load) return 'Self-sustaining (Charging)';
    const hrs = prop.solar.storedWh / netDrain;
    return `${hrs.toFixed(1)}h solar bank`;
  }
  if (prop.activeSource === 'INVERTER' && prop.inverter) {
    const hrs = prop.inverter.storedWh / load;
    return `${hrs.toFixed(1)}h battery left`;
  }
  if (prop.activeSource === 'PUBLIC_GRID') return 'Public Grid Online';
  return 'Offline (No Active Power)';
}

export function isApplianceCurrentlyPowered(
  propState: PropertyElectricityState | null | undefined,
  zoneLightOn: boolean,
  applianceKey: ApplianceKey
): { powered: boolean; reason?: string } {
  if (!propState) {
    return zoneLightOn ? { powered: true } : { powered: false, reason: 'NEPA power outage in your neighbourhood — install a Solar/Inverter/Generator in Electricity app!' };
  }
  if (propState.activeSource === 'NONE') {
    return {
      powered: false,
      reason: propState.publicGridDisconnected
        ? 'Public electricity disconnected due to unpaid Sunday bills. Settle bill or start backup power!'
        : 'Power outage in your neighbourhood and no active Solar, Inverter, or Generator backup!',
    };
  }
  const spec = APPLIANCE_CATALOG.find((a) => a.key === applianceKey);
  if (spec && propState.availableCapacityWatts > 0 && spec.watts > propState.availableCapacityWatts) {
    return {
      powered: false,
      reason: `${spec.label} (${spec.watts}W) exceeds ${propState.activeSource.replace('_', ' ')} capacity (${propState.availableCapacityWatts}W)! Upgrade backup or wait for NEPA.`,
    };
  }
  if (!propState.connectedAppliances[applianceKey]) {
    return {
      powered: false,
      reason: `${spec?.label || 'Appliance'} breaker is switched OFF in Electricity -> Appliances.`,
    };
  }
  return { powered: true };
}

export {
  FUEL_PRICE_PER_LITER,
  GENERATOR_ACCESSORIES,
  GENERATOR_CATALOG,
  INVERTER_CATALOG,
  MAINTENANCE_SERVICES,
  SOLAR_CATALOG,
  TARIFF_RATES,
};
