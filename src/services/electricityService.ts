/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client service for Electricity, NEPA Zone Grid, Backup Equipment (Generators, Inverters, Solar),
 * Fuel Purchases, Maintenance, and Sunday Weekly Billing with seamless static-mode fallback.
 */

import {
  ApplianceKey,
  ElectricityBillRecord,
  PowerManagementSettings,
  PowerTransitionAlert,
  PropertyAsset,
  StatePowerCondition,
  UserElectricityState,
  UserProfile,
} from '../types/game';
import { createRequestId, getAuthBearerHeaders } from './economyService';
import {
  safeFetchApiJson,
  staticBuyGeneratorFuel,
  staticBuyPowerEquipment,
  staticGetElectricityGrid,
  staticOwnerToggleNepa,
  staticPayElectricityBill,
  staticPerformPowerMaintenance,
  staticSyncElectricityState,
  staticUpdatePowerControls,
} from '../utils/staticApiFallback';
import { WeatherLightSnapshot } from '../utils/electricitySimulation';

export interface ElectricitySyncResponse {
  success: boolean;
  apiAvailable?: boolean;
  grid?: Record<string, StatePowerCondition>;
  userState?: UserElectricityState;
  processedBills?: ElectricityBillRecord[];
  alerts?: PowerTransitionAlert[];
  account?: any;
  error?: string;
}

/**
 * Compacts UserElectricityState history before writing to Firestore so profile doc size stays small.
 */
export function compactElectricityStateForCloud(state?: UserElectricityState | null): UserElectricityState | undefined {
  if (!state) return undefined;
  return {
    propertiesById: state.propertiesById || {},
    bills: (state.bills || []).slice(0, 80),
    fuelHistory: (state.fuelHistory || []).slice(0, 50),
    maintenanceHistory: (state.maintenanceHistory || []).slice(0, 50),
    recentAlerts: (state.recentAlerts || []).slice(0, 30),
    updatedAtMs: state.updatedAtMs || Date.now(),
  };
}

/**
 * Merges server/fallback electricity response + bank wallet changes back onto UserProfile.
 */
export function mergeElectricityResponseIntoProfile(
  profile: UserProfile,
  res: { userState?: UserElectricityState; account?: any }
): UserProfile {
  const next: UserProfile = {
    ...profile,
    electricityState: res.userState ? compactElectricityStateForCloud(res.userState) : profile.electricityState,
  };
  if (res.account) {
    if (res.account.ngnKobo !== undefined) next.ngnKobo = String(res.account.ngnKobo);
    if (res.account.cadCents !== undefined) next.cadCents = String(res.account.cadCents);
    if (typeof res.account.bankNaira === 'number') next.bankNaira = res.account.bankNaira;
    if (typeof res.account.bankCAD === 'number') next.bankCAD = res.account.bankCAD;
    if (Array.isArray(res.account.receipts)) next.receipts = res.account.receipts;
  }
  return next;
}

export async function fetchNationalElectricityGrid(): Promise<{
  success: boolean;
  grid: Record<string, { name: string; lightOn: boolean; voltage: number; megawatt: number }>;
  detailedGrid: Record<string, StatePowerCondition>;
}> {
  const res = await safeFetchApiJson<any>('/api/electricity/grid');
  if (!res.apiAvailable || !res.ok || !res.data?.detailedGrid) {
    return staticGetElectricityGrid();
  }
  return res.data;
}

export async function syncElectricityState(params: {
  userProfile: UserProfile | null | undefined;
  ownedProperties: PropertyAsset[];
  weatherByState?: Record<string, WeatherLightSnapshot>;
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ownedProperties: params.ownedProperties,
        weatherByState: params.weatherByState,
        clientSeedState: params.userProfile?.electricityState || null,
      }),
    });
    if (res.apiAvailable && res.ok && res.data) {
      return { ...res.data, apiAvailable: true };
    }
    if (res.apiAvailable && !res.ok) {
      return { success: false, apiAvailable: true, error: res.data?.error || 'Electricity sync failed.' };
    }
  }
  const fallback = staticSyncElectricityState(params.userProfile, {
    ownedProperties: params.ownedProperties,
    weatherByState: params.weatherByState,
  });
  return { ...fallback, apiAvailable: false };
}

export async function buyPowerEquipment(params: {
  userProfile: UserProfile | null | undefined;
  propertyId: string;
  kind: 'generator' | 'inverter' | 'solar' | 'ats_changeover' | 'soundproof_box';
  modelId: string;
  ownedProperties: PropertyAsset[];
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/buy-equipment', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId: createRequestId('peq'),
        propertyId: params.propertyId,
        kind: params.kind,
        modelId: params.modelId,
        ownedProperties: params.ownedProperties,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data) {
        return { success: false, apiAvailable: true, error: res.data?.error || 'Equipment purchase failed.' };
      }
      return { ...res.data, apiAvailable: true };
    }
  }
  return {
    ...staticBuyPowerEquipment(params.userProfile, {
      propertyId: params.propertyId,
      kind: params.kind,
      modelId: params.modelId,
      ownedProperties: params.ownedProperties,
    }),
    apiAvailable: false,
  };
}

export async function buyGeneratorFuel(params: {
  userProfile: UserProfile | null | undefined;
  propertyId: string;
  liters: number;
  ownedProperties: PropertyAsset[];
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/buy-fuel', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId: createRequestId('pfuel'),
        propertyId: params.propertyId,
        liters: params.liters,
        ownedProperties: params.ownedProperties,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data) {
        return { success: false, apiAvailable: true, error: res.data?.error || 'Fuel purchase failed.' };
      }
      return { ...res.data, apiAvailable: true };
    }
  }
  return {
    ...staticBuyGeneratorFuel(params.userProfile, {
      propertyId: params.propertyId,
      liters: params.liters,
      ownedProperties: params.ownedProperties,
    }),
    apiAvailable: false,
  };
}

export async function performPowerMaintenance(params: {
  userProfile: UserProfile | null | undefined;
  propertyId: string;
  serviceId: string;
  ownedProperties: PropertyAsset[];
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/maintenance', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId: createRequestId('pmaint'),
        propertyId: params.propertyId,
        serviceId: params.serviceId,
        ownedProperties: params.ownedProperties,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data) {
        return { success: false, apiAvailable: true, error: res.data?.error || 'Maintenance failed.' };
      }
      return { ...res.data, apiAvailable: true };
    }
  }
  return {
    ...staticPerformPowerMaintenance(params.userProfile, {
      propertyId: params.propertyId,
      serviceId: params.serviceId,
      ownedProperties: params.ownedProperties,
    }),
    apiAvailable: false,
  };
}

export async function payElectricityBill(params: {
  userProfile: UserProfile | null | undefined;
  billId: string;
  ownedProperties: PropertyAsset[];
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/pay-bill', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId: createRequestId('pebill'),
        billId: params.billId,
        ownedProperties: params.ownedProperties,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data) {
        return { success: false, apiAvailable: true, error: res.data?.error || 'Bill payment failed.' };
      }
      return { ...res.data, apiAvailable: true };
    }
  }
  return {
    ...staticPayElectricityBill(params.userProfile, {
      billId: params.billId,
      ownedProperties: params.ownedProperties,
    }),
    apiAvailable: false,
  };
}

export async function updatePropertyPowerControls(params: {
  userProfile: UserProfile | null | undefined;
  propertyId: string;
  ownedProperties: PropertyAsset[];
  settingsPatch?: Partial<PowerManagementSettings>;
  applianceToggle?: { key: ApplianceKey; enabled: boolean };
  generatorRunning?: boolean;
  inverterEnabled?: boolean;
  solarEnabled?: boolean;
}): Promise<ElectricitySyncResponse> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<ElectricitySyncResponse>('/api/electricity/controls', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: params.propertyId,
        ownedProperties: params.ownedProperties,
        settingsPatch: params.settingsPatch,
        applianceToggle: params.applianceToggle,
        generatorRunning: params.generatorRunning,
        inverterEnabled: params.inverterEnabled,
        solarEnabled: params.solarEnabled,
      }),
    });
    if (res.apiAvailable) {
      if (!res.ok || !res.data) {
        return { success: false, apiAvailable: true, error: res.data?.error || 'Control update failed.' };
      }
      return { ...res.data, apiAvailable: true };
    }
  }
  return {
    ...staticUpdatePowerControls(params.userProfile, {
      propertyId: params.propertyId,
      ownedProperties: params.ownedProperties,
      settingsPatch: params.settingsPatch,
      applianceToggle: params.applianceToggle,
      generatorRunning: params.generatorRunning,
      inverterEnabled: params.inverterEnabled,
      solarEnabled: params.solarEnabled,
    }),
    apiAvailable: false,
  };
}

export async function ownerToggleNepaGrid(params: {
  stateId?: string;
  zoneId?: string;
  lightOn?: boolean;
  masterBlackout?: boolean;
  masterPowerOn?: boolean;
}): Promise<{
  success: boolean;
  grid?: Record<string, { name: string; lightOn: boolean; voltage: number; megawatt: number }>;
  detailedGrid?: Record<string, StatePowerCondition>;
  error?: string;
}> {
  const headers = await getAuthBearerHeaders();
  if (headers.Authorization) {
    const res = await safeFetchApiJson<any>('/api/nepa/toggle', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    if (res.apiAvailable) {
      if (!res.ok) return { success: false, error: res.data?.error || 'Owner control error.' };
      return res.data;
    }
  }
  return staticOwnerToggleNepa(params);
}
