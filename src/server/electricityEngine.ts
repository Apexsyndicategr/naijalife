/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Server Electricity Engine.
 * Persists national/neighbourhood NEPA distribution grid (`server_data/electricity_grid.json`)
 * and per-player property power equipment, fuel, batteries, maintenance & Sunday billing records
 * (`server_data/electricity_users.json`) synced with EconomyEngine Bank balances.
 */

import fs from 'fs';
import path from 'path';
import {
  FUEL_PRICE_PER_LITER,
  GENERATOR_ACCESSORIES,
  GENERATOR_CATALOG,
  INVERTER_CATALOG,
  MAINTENANCE_SERVICES,
  normalizePowerStateId,
  resolveNeighbourhoodZoneId,
  SOLAR_CATALOG,
  TARIFF_RATES,
} from '../data/electricityCatalog.ts';
import {
  advanceNationalPowerGrid,
  applyOwnerGridOverride,
  buildInitialNationalPowerGrid,
  createEmptyUserElectricityState,
  createPropertyElectricityState,
  processWeeklySundayElectricityBilling,
  reconcilePropertyPowerTick,
  resolveZoneForProperty,
  WeatherLightSnapshot,
} from '../utils/electricitySimulation.ts';
import {
  ApplianceKey,
  ElectricityBillRecord,
  FuelKind,
  PowerManagementSettings,
  PropertyAsset,
  StatePowerCondition,
  UserElectricityState,
} from '../types/game.ts';
import { EconomyEngine, majorToMinor, minorToMajorNumber, parseMinorString } from './economyEngine.ts';
import { getWatClock } from './watTime.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function debitBankMajor(params: {
  economy: EconomyEngine;
  uid: string;
  currency: 'NGN' | 'CAD';
  amountMajor: number;
  title: string;
  category: string;
  requestId?: string;
}) {
  return params.economy.debitMinor({
    uid: params.uid,
    currency: params.currency,
    amountMinor: majorToMinor(params.amountMajor),
    title: params.title,
    category: params.category,
    recipientOrSender: 'Naija Power Grid & Utilities',
    requestId: params.requestId,
  });
}

export class ElectricityEngine {
  private gridFile: string;
  private usersFile: string;
  public grid: Record<string, StatePowerCondition>;
  public usersByUid: Record<string, UserElectricityState>;

  constructor(dbDir: string) {
    this.gridFile = path.resolve(dbDir, 'electricity_grid.json');
    this.usersFile = path.resolve(dbDir, 'electricity_users.json');
    this.grid = this.loadGrid();
    this.usersByUid = this.loadUsers();
  }

  private loadGrid(): Record<string, StatePowerCondition> {
    try {
      const dir = path.dirname(this.gridFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.gridFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.gridFile, 'utf-8'));
        if (parsed && parsed.lagos && Array.isArray(parsed.lagos.zones)) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Error loading electricity grid:', err);
    }
    return buildInitialNationalPowerGrid(Date.now());
  }

  private saveGrid(): void {
    try {
      const dir = path.dirname(this.gridFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.gridFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.grid, null, 2), 'utf-8');
      fs.renameSync(tmp, this.gridFile);
    } catch (err) {
      console.error('Error saving electricity grid:', err);
    }
  }

  private loadUsers(): Record<string, UserElectricityState> {
    try {
      const dir = path.dirname(this.usersFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.usersFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.usersFile, 'utf-8'));
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (err) {
      console.error('Error loading electricity users:', err);
    }
    return {};
  }

  public saveUsers(): void {
    try {
      const dir = path.dirname(this.usersFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.usersFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.usersByUid, null, 2), 'utf-8');
      fs.renameSync(tmp, this.usersFile);
    } catch (err) {
      console.error('Error saving electricity users:', err);
    }
  }

  public advanceGridCycle(nowMs: number = Date.now()): Record<string, StatePowerCondition> {
    this.grid = advanceNationalPowerGrid(this.grid, nowMs, 3);
    this.saveGrid();
    return this.grid;
  }

  public ownerOverride(opts: {
    stateId?: string;
    zoneId?: string;
    lightOn?: boolean;
    masterBlackout?: boolean;
    masterPowerOn?: boolean;
  }): Record<string, StatePowerCondition> {
    this.grid = applyOwnerGridOverride(this.grid, opts, Date.now());
    this.saveGrid();
    return this.grid;
  }

  /**
   * Backwards-compatible summary map for `/api/nepa/grid` consumers.
   */
  public getLegacyNepaSummary(): Record<
    string,
    { name: string; lightOn: boolean; voltage: number; megawatt: number }
  > {
    const out: Record<string, { name: string; lightOn: boolean; voltage: number; megawatt: number }> = {};
    for (const [k, st] of Object.entries(this.grid)) {
      out[k] = {
        name: st.stateName,
        lightOn: st.country === 'canada' ? true : Boolean(st.lightOn),
        voltage: st.country === 'canada' ? 120 : st.voltage,
        megawatt: st.country === 'canada' ? 42000 : st.megawatt,
      };
    }
    if (out['fct']) out['fct_abuja'] = { ...out['fct'], name: 'FCT Abuja' };
    return out;
  }

  public getOrSeedUserState(uid: string, props: PropertyAsset[] = []): UserElectricityState {
    const nowMs = Date.now();
    let userElec = this.usersByUid[uid];
    if (!userElec) {
      userElec = createEmptyUserElectricityState(nowMs);
      this.usersByUid[uid] = userElec;
    }
    for (const prop of props) {
      if (!prop?.id) continue;
      if (!userElec.propertiesById[prop.id]) {
        userElec.propertiesById[prop.id] = createPropertyElectricityState(prop, nowMs);
      } else {
        // Keep metadata fresh without resetting equipment/meters
        const cur = userElec.propertiesById[prop.id];
        const { stateId, zoneId } = resolveNeighbourhoodZoneId(prop.stateId, `${prop.neighborhood} ${prop.title}`);
        cur.propertyTitle = prop.title || cur.propertyTitle;
        cur.stateId = stateId;
        cur.zoneId = zoneId;
        cur.country = stateId === 'canada' ? 'canada' : 'nigeria';
        cur.currency = stateId === 'canada' ? 'CAD' : 'NGN';
      }
    }
    return userElec;
  }

  public syncAndTickUser(params: {
    uid: string;
    ownedProperties: PropertyAsset[];
    weatherByState?: Record<string, WeatherLightSnapshot>;
    economy: EconomyEngine;
    clientSeedState?: UserElectricityState | null;
    nowMs?: number;
  }): {
    userState: UserElectricityState;
    processedBills: ElectricityBillRecord[];
    alerts: UserElectricityState['recentAlerts'];
    account: any;
  } {
    const nowMs = params.nowMs ?? Date.now();
    // Hydrate from client cloud save if server has no record yet for this uid
    if (!this.usersByUid[params.uid] && params.clientSeedState && Object.keys(params.clientSeedState.propertiesById || {}).length > 0) {
      this.usersByUid[params.uid] = JSON.parse(JSON.stringify(params.clientSeedState));
    }

    let userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const acc = params.economy.store.accountsByUid[params.uid];
    const newAlerts: UserElectricityState['recentAlerts'] = [];

    for (const [propId, propState] of Object.entries(userElec.propertiesById)) {
      const { zone } = resolveZoneForProperty(this.grid, propState.stateId, propState.neighborhood);
      const weather = params.weatherByState?.[propState.stateId] || params.weatherByState?.[normalizePowerStateId(propState.stateId)];
      const tickRes = reconcilePropertyPowerTick({
        propState,
        zone,
        weather,
        nowMs,
      });
      userElec.propertiesById[propId] = tickRes.nextProp;
      if (tickRes.newAlerts.length > 0) {
        newAlerts.push(...tickRes.newAlerts);
      }
    }

    // Run idempotent Sunday weekly billing check
    const watToday = getWatClock(nowMs).dateStr;
    const billingRes = processWeeklySundayElectricityBilling({
      userElec,
      nowMs,
      createdDate: watToday,
      debitBank: (currency, amountMajor, bill) => {
        if (!acc) return { ok: false, error: 'Bank account not synced yet' };
        const res = debitBankMajor({
          economy: params.economy,
          uid: params.uid,
          requestId: `sun_ebill_${bill.propertyId}_${bill.weekKey}`,
          title: `Electricity Bill (${bill.propertyTitle} · ${bill.weekKey})`,
          category: 'electricity',
          currency,
          amountMajor,
        });
        if (!res.ok) return { ok: false, error: res.error };
        const ref = res.receipt?.referenceNo || res.account?.receipts?.[0]?.referenceNo || `EB-${bill.weekKey.replace(/-/g, '')}`;
        return { ok: true, receiptRef: ref };
      },
    });

    userElec = billingRes.nextState;
    if (newAlerts.length > 0) {
      userElec.recentAlerts = [...newAlerts, ...(userElec.recentAlerts || [])].slice(0, 60);
    }
    userElec.updatedAtMs = nowMs;
    this.usersByUid[params.uid] = userElec;
    this.saveUsers();

    return {
      userState: userElec,
      processedBills: billingRes.processedBills,
      alerts: [...newAlerts, ...billingRes.alerts],
      account: params.economy.store.accountsByUid[params.uid] || null,
    };
  }

  public buyEquipment(params: {
    uid: string;
    propertyId: string;
    kind: 'generator' | 'inverter' | 'solar' | 'ats_changeover' | 'soundproof_box';
    modelId: string;
    ownedProperties: PropertyAsset[];
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; userState?: UserElectricityState; account?: any } {
    const userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const prop = userElec.propertiesById[params.propertyId];
    if (!prop) return { ok: false, error: 'Property not found in your Electricity registry.' };

    const nowMs = Date.now();
    const cur = prop.currency;

    if (params.kind === 'ats_changeover') {
      if (!prop.generator) return { ok: false, error: 'Install a Generator on this property first.' };
      if (prop.generator.hasChangeoverSwitch) return { ok: false, error: 'Automatic Changeover (ATS) is already installed.' };
      const price = cur === 'CAD' ? GENERATOR_ACCESSORIES.changeoverSwitch.priceCAD : GENERATOR_ACCESSORIES.changeoverSwitch.priceNGN;
      const pay = debitBankMajor({
        economy: params.economy,
        uid: params.uid,
        requestId: params.requestId,
        title: `${GENERATOR_ACCESSORIES.changeoverSwitch.name} (${prop.propertyTitle})`,
        category: 'power_equipment',
        currency: cur,
        amountMajor: price,
      });
      if (!pay.ok) return { ok: false, error: pay.error };
      prop.generator.hasChangeoverSwitch = true;
      userElec.updatedAtMs = nowMs;
      this.saveUsers();
      return { ok: true, userState: userElec, account: pay.account };
    }

    if (params.kind === 'soundproof_box') {
      if (!prop.generator) return { ok: false, error: 'Install a Generator on this property first.' };
      if (prop.generator.hasSoundproofEnclosure) return { ok: false, error: 'Acoustic Soundproof Box is already installed.' };
      const price = cur === 'CAD' ? GENERATOR_ACCESSORIES.soundproofEnclosure.priceCAD : GENERATOR_ACCESSORIES.soundproofEnclosure.priceNGN;
      const pay = debitBankMajor({
        economy: params.economy,
        uid: params.uid,
        requestId: params.requestId,
        title: `${GENERATOR_ACCESSORIES.soundproofEnclosure.name} (${prop.propertyTitle})`,
        category: 'power_equipment',
        currency: cur,
        amountMajor: price,
      });
      if (!pay.ok) return { ok: false, error: pay.error };
      prop.generator.hasSoundproofEnclosure = true;
      userElec.updatedAtMs = nowMs;
      this.saveUsers();
      return { ok: true, userState: userElec, account: pay.account };
    }

    if (params.kind === 'generator') {
      const spec = GENERATOR_CATALOG.find((g) => g.modelId === params.modelId);
      if (!spec) return { ok: false, error: 'Invalid generator model selected.' };
      const price = cur === 'CAD' ? spec.priceCAD : spec.priceNGN;
      const pay = debitBankMajor({
        economy: params.economy,
        uid: params.uid,
        requestId: params.requestId,
        title: `Install ${spec.name} (${prop.propertyTitle})`,
        category: 'power_equipment',
        currency: cur,
        amountMajor: price,
      });
      if (!pay.ok) return { ok: false, error: pay.error };
      prop.generator = {
        id: `gen_${nowMs}`,
        modelId: spec.modelId,
        name: spec.name,
        tier: spec.tier,
        capacityWatts: spec.capacityWatts,
        kvaRating: spec.kvaRating,
        fuelType: spec.fuelType,
        tankCapacityLiters: spec.tankCapacityLiters,
        currentFuelLiters: round2(spec.tankCapacityLiters * 0.35), // Delivered 35% starter tank
        consumptionLitersPerHour: spec.consumptionLitersPerHour,
        conditionPct: 100,
        isRunning: false,
        hasChangeoverSwitch: spec.tier === 'industrial',
        hasSoundproofEnclosure: spec.tier === 'industrial' || spec.tier === 'large',
        runtimeHours: 0,
        installLocation: 'exterior_compound',
        installedAtMs: nowMs,
      };
      userElec.updatedAtMs = nowMs;
      this.saveUsers();
      return { ok: true, userState: userElec, account: pay.account };
    }

    if (params.kind === 'inverter') {
      const spec = INVERTER_CATALOG.find((i) => i.modelId === params.modelId);
      if (!spec) return { ok: false, error: 'Invalid inverter model selected.' };
      const price = cur === 'CAD' ? spec.priceCAD : spec.priceNGN;
      const pay = debitBankMajor({
        economy: params.economy,
        uid: params.uid,
        requestId: params.requestId,
        title: `Install ${spec.name} (${prop.propertyTitle})`,
        category: 'power_equipment',
        currency: cur,
        amountMajor: price,
      });
      if (!pay.ok) return { ok: false, error: pay.error };
      prop.inverter = {
        id: `inv_${nowMs}`,
        modelId: spec.modelId,
        name: spec.name,
        tier: spec.tier,
        capacityWatts: spec.capacityWatts,
        batteryCapacityWh: spec.batteryCapacityWh,
        storedWh: Math.round(spec.batteryCapacityWh * 0.85),
        chargePct: 85,
        batteryHealthPct: 100,
        conditionPct: 100,
        isEnabled: true,
        isCharging: false,
        cycleCount: 0,
        installedAtMs: nowMs,
      };
      userElec.updatedAtMs = nowMs;
      this.saveUsers();
      return { ok: true, userState: userElec, account: pay.account };
    }

    if (params.kind === 'solar') {
      const spec = SOLAR_CATALOG.find((s) => s.modelId === params.modelId);
      if (!spec) return { ok: false, error: 'Invalid solar system model selected.' };
      const price = cur === 'CAD' ? spec.priceCAD : spec.priceNGN;
      const pay = debitBankMajor({
        economy: params.economy,
        uid: params.uid,
        requestId: params.requestId,
        title: `Install ${spec.name} (${prop.propertyTitle})`,
        category: 'power_equipment',
        currency: cur,
        amountMajor: price,
      });
      if (!pay.ok) return { ok: false, error: pay.error };
      prop.solar = {
        id: `sol_${nowMs}`,
        modelId: spec.modelId,
        name: spec.name,
        tier: spec.tier,
        panelCapacityWatts: spec.panelCapacityWatts,
        batteryCapacityWh: spec.batteryCapacityWh,
        storedWh: Math.round(spec.batteryCapacityWh * 0.8),
        chargePct: 80,
        batteryHealthPct: 100,
        panelCleanlinessPct: 100,
        systemConditionPct: 100,
        isEnabled: true,
        currentGenerationWatts: Math.round(spec.panelCapacityWatts * 0.75),
        weatherEfficiencyPct: 85,
        installedAtMs: nowMs,
      };
      userElec.updatedAtMs = nowMs;
      this.saveUsers();
      return { ok: true, userState: userElec, account: pay.account };
    }

    return { ok: false, error: 'Unsupported equipment category.' };
  }

  public buyFuel(params: {
    uid: string;
    propertyId: string;
    liters: number;
    ownedProperties: PropertyAsset[];
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; userState?: UserElectricityState; account?: any } {
    const userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const prop = userElec.propertiesById[params.propertyId];
    if (!prop?.generator) return { ok: false, error: 'No generator installed at this property.' };

    const spaceLeft = Math.max(0, prop.generator.tankCapacityLiters - prop.generator.currentFuelLiters);
    if (spaceLeft <= 0.1) return { ok: false, error: 'Generator fuel tank is already full.' };

    const actualLiters = round2(Math.min(spaceLeft, Math.max(1, Number(params.liters || 5))));
    const fuelType: FuelKind = prop.generator.fuelType;
    const unitPrice = FUEL_PRICE_PER_LITER[fuelType][prop.currency];
    const totalCost = prop.currency === 'CAD' ? round2(actualLiters * unitPrice) : Math.round(actualLiters * unitPrice);

    const pay = debitBankMajor({
      economy: params.economy,
      uid: params.uid,
      requestId: params.requestId,
      title: `Buy ${actualLiters}L ${fuelType.toUpperCase()} (${prop.propertyTitle})`,
      category: 'fuel',
      currency: prop.currency,
      amountMajor: totalCost,
    });
    if (!pay.ok) return { ok: false, error: pay.error };

    const nowMs = Date.now();
    prop.generator.currentFuelLiters = round2(Math.min(prop.generator.tankCapacityLiters, prop.generator.currentFuelLiters + actualLiters));
    userElec.fuelHistory = [
      {
        id: `fuelrec_${nowMs}`,
        propertyId: prop.propertyId,
        fuelType,
        liters: actualLiters,
        unitPriceMajor: unitPrice,
        totalCostMajor: totalCost,
        currency: prop.currency,
        createdAtMs: nowMs,
      },
      ...(userElec.fuelHistory || []),
    ].slice(0, 100);
    userElec.updatedAtMs = nowMs;
    this.saveUsers();
    return { ok: true, userState: userElec, account: pay.account };
  }

  public performMaintenance(params: {
    uid: string;
    propertyId: string;
    serviceId: string;
    ownedProperties: PropertyAsset[];
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; userState?: UserElectricityState; account?: any } {
    const userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const prop = userElec.propertiesById[params.propertyId];
    if (!prop) return { ok: false, error: 'Property not found.' };

    const spec = MAINTENANCE_SERVICES.find((s) => s.id === params.serviceId);
    if (!spec) return { ok: false, error: 'Invalid maintenance service.' };

    if (spec.equipmentType === 'generator' && !prop.generator) return { ok: false, error: 'No generator installed here.' };
    if (spec.equipmentType === 'inverter' && !prop.inverter) return { ok: false, error: 'No inverter installed here.' };
    if (spec.equipmentType === 'solar' && !prop.solar) return { ok: false, error: 'No solar system installed here.' };

    const cost = prop.currency === 'CAD' ? spec.priceCAD : spec.priceNGN;
    const pay = debitBankMajor({
      economy: params.economy,
      uid: params.uid,
      requestId: params.requestId,
      title: `${spec.title} (${prop.propertyTitle})`,
      category: 'power_maintenance',
      currency: prop.currency,
      amountMajor: cost,
    });
    if (!pay.ok) return { ok: false, error: pay.error };

    const nowMs = Date.now();
    if (spec.equipmentType === 'generator' && prop.generator) {
      prop.generator.conditionPct = Math.min(100, Math.round(prop.generator.conditionPct + spec.conditionDelta));
      prop.generator.lastServicedAtMs = nowMs;
    } else if (spec.equipmentType === 'inverter' && prop.inverter) {
      prop.inverter.conditionPct = Math.min(100, Math.round(prop.inverter.conditionPct + spec.conditionDelta));
      if (spec.healthDelta) {
        prop.inverter.batteryHealthPct = Math.min(100, Math.round(prop.inverter.batteryHealthPct + spec.healthDelta));
        if (spec.healthDelta >= 100) {
          prop.inverter.storedWh = prop.inverter.batteryCapacityWh;
          prop.inverter.chargePct = 100;
        }
      }
      prop.inverter.lastServicedAtMs = nowMs;
    } else if (spec.equipmentType === 'solar' && prop.solar) {
      prop.solar.systemConditionPct = Math.min(100, Math.round(prop.solar.systemConditionPct + spec.conditionDelta));
      if (spec.cleanlinessDelta) {
        prop.solar.panelCleanlinessPct = 100;
        prop.solar.lastCleanedAtMs = nowMs;
      }
      if (spec.healthDelta) {
        prop.solar.batteryHealthPct = Math.min(100, Math.round(prop.solar.batteryHealthPct + spec.healthDelta));
        if (spec.healthDelta >= 100) {
          prop.solar.storedWh = prop.solar.batteryCapacityWh;
          prop.solar.chargePct = 100;
        }
      }
      prop.solar.lastServicedAtMs = nowMs;
    }

    userElec.maintenanceHistory = [
      {
        id: `pmaint_${nowMs}`,
        propertyId: prop.propertyId,
        equipmentType: spec.equipmentType,
        serviceId: spec.id,
        serviceTitle: spec.title,
        costMajor: cost,
        currency: prop.currency,
        conditionRestoredPct: spec.conditionDelta,
        createdAtMs: nowMs,
      },
      ...(userElec.maintenanceHistory || []),
    ].slice(0, 100);
    userElec.updatedAtMs = nowMs;
    this.saveUsers();
    return { ok: true, userState: userElec, account: pay.account };
  }

  public payUnpaidBill(params: {
    uid: string;
    billId: string;
    ownedProperties: PropertyAsset[];
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; userState?: UserElectricityState; account?: any } {
    const userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const bill = userElec.bills.find((b) => b.id === params.billId);
    if (!bill) return { ok: false, error: 'Electricity bill not found.' };
    if (bill.status === 'PAID') return { ok: false, error: 'This electricity bill has already been settled.' };

    const prop = userElec.propertiesById[bill.propertyId];
    const tariff = TARIFF_RATES[bill.tariffCategory || 'residential'];
    const reconnectFee =
      prop?.publicGridDisconnected
        ? bill.currency === 'CAD'
          ? tariff.reconnectFeeCAD
          : tariff.reconnectFeeNGN
        : 0;
    const totalPayable = bill.currency === 'CAD' ? round2(bill.amountMajor + reconnectFee) : Math.round(bill.amountMajor + reconnectFee);

    const pay = debitBankMajor({
      economy: params.economy,
      uid: params.uid,
      requestId: params.requestId,
      title: `Settle Electricity Bill (${bill.propertyTitle} · ${bill.weekKey})${reconnectFee > 0 ? ' + Reconnection' : ''}`,
      category: 'electricity',
      currency: bill.currency,
      amountMajor: totalPayable,
    });
    if (!pay.ok) return { ok: false, error: pay.error };

    const nowMs = Date.now();
    bill.status = 'PAID';
    bill.paidAtMs = nowMs;
    bill.receiptRef = pay.receipt?.referenceNo || pay.account?.receipts?.[0]?.referenceNo || `EB-SET-${nowMs}`;

    if (prop) {
      const remainingUnpaid = userElec.bills.filter((b) => b.propertyId === prop.propertyId && b.status !== 'PAID').length;
      prop.unpaidSundaysCount = remainingUnpaid;
      if (remainingUnpaid === 0 && prop.publicGridDisconnected) {
        prop.publicGridDisconnected = false;
        userElec.recentAlerts = [
          {
            id: `al_reconn_${nowMs}`,
            propertyId: prop.propertyId,
            propertyTitle: prop.propertyTitle,
            zoneId: prop.zoneId,
            country: prop.country,
            kind: 'reconnected' as const,
            title: 'Public Electricity Reconnected',
            message: `Arrears cleared and grid supply restored for ${prop.propertyTitle}.`,
            hasBackup: true,
            createdAtMs: nowMs,
          },
          ...(userElec.recentAlerts || []),
        ].slice(0, 60);
      }
    }

    userElec.updatedAtMs = nowMs;
    this.saveUsers();
    return { ok: true, userState: userElec, account: pay.account };
  }

  public updatePropertyControls(params: {
    uid: string;
    propertyId: string;
    ownedProperties: PropertyAsset[];
    settingsPatch?: Partial<PowerManagementSettings>;
    applianceToggle?: { key: ApplianceKey; enabled: boolean };
    generatorRunning?: boolean;
    inverterEnabled?: boolean;
    solarEnabled?: boolean;
  }): { ok: boolean; error?: string; userState?: UserElectricityState } {
    const userElec = this.getOrSeedUserState(params.uid, params.ownedProperties);
    const prop = userElec.propertiesById[params.propertyId];
    if (!prop) return { ok: false, error: 'Property not found.' };

    if (params.settingsPatch) {
      prop.settings = { ...prop.settings, ...params.settingsPatch };
    }
    if (params.applianceToggle) {
      prop.connectedAppliances = {
        ...prop.connectedAppliances,
        [params.applianceToggle.key]: Boolean(params.applianceToggle.enabled),
      };
    }
    if (typeof params.generatorRunning === 'boolean') {
      if (!prop.generator) return { ok: false, error: 'No generator installed at this property.' };
      if (params.generatorRunning) {
        if (prop.generator.currentFuelLiters <= 0.01) {
          return { ok: false, error: `Cannot start generator: ${prop.generator.fuelType.toUpperCase()} tank is empty!` };
        }
        if (prop.generator.conditionPct <= 5) {
          return { ok: false, error: 'Cannot start generator: severe mechanical wear. Service it first!' };
        }
      }
      prop.generator.isRunning = params.generatorRunning;
    }
    if (typeof params.inverterEnabled === 'boolean' && prop.inverter) {
      prop.inverter.isEnabled = params.inverterEnabled;
    }
    if (typeof params.solarEnabled === 'boolean' && prop.solar) {
      prop.solar.isEnabled = params.solarEnabled;
    }

    const { zone } = resolveZoneForProperty(this.grid, prop.stateId, prop.neighborhood);
    const tick = reconcilePropertyPowerTick({ propState: prop, zone, nowMs: Date.now() });
    userElec.propertiesById[params.propertyId] = tick.nextProp;
    userElec.updatedAtMs = Date.now();
    this.saveUsers();
    return { ok: true, userState: userElec };
  }
}
