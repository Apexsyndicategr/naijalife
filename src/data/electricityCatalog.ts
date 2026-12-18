/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Catalog for Electricity, State & Neighbourhood Distribution Zones,
 * Generators, Inverters, Solar Systems, Fuel, Maintenance, Appliances & Tariffs
 * across all 36 Nigerian States + FCT Abuja (NGN) and Canada (CAD).
 */

import {
  ApplianceKey,
  GeneratorTierId,
  InverterTierId,
  NeighbourhoodPowerZone,
  PowerManagementSettings,
  PowerSupplyStatus,
  PropertyAsset,
  PropertyTariffCategory,
  SolarTierId,
  StatePowerCondition,
} from '../types/game';

export interface StateFeederMeta {
  stateId: string;
  stateName: string;
  feederCompany: string;
  baseReliabilityPct: number;
  outageFrequencyLabel: StatePowerCondition['outageFrequencyLabel'];
  typicalRestorationPattern: string;
  zones: Array<{
    slug: string;
    name: string;
    bandLabel: string;
    reliabilityBonus: number;
    keywords: string[];
  }>;
}

const DEFAULT_ZONE_TEMPLATES = (stateName: string, capital: string): StateFeederMeta['zones'] => [
  {
    slug: 'gra_core',
    name: `${capital} GRA / Govt District`,
    bandLabel: 'Band A (18-22h Supply)',
    reliabilityBonus: 14,
    keywords: ['gra', 'government', 'diplomatic', 'estate', 'executive', 'central', 'victoria', 'ikoyi', 'maitama', 'wuse'],
  },
  {
    slug: 'commercial_hub',
    name: `${capital} Commercial Hub`,
    bandLabel: 'Band B (14-18h Supply)',
    reliabilityBonus: 6,
    keywords: ['market', 'plaza', 'mall', 'bank', 'office', 'layout', 'tech', 'avenue', 'boulevard', 'city', 'ikeja'],
  },
  {
    slug: 'residential_east',
    name: `${stateName} Metro Residential`,
    bandLabel: 'Band C (10-14h Supply)',
    reliabilityBonus: 0,
    keywords: ['flat', 'duplex', 'bungalow', 'villa', 'phase', 'surulere', 'yaba', 'garki', 'ikenegbu', 'new'],
  },
  {
    slug: 'suburban_feeder',
    name: `${stateName} Suburban Feeder`,
    bandLabel: 'Band D (6-10h Supply)',
    reliabilityBonus: -10,
    keywords: ['kubwa', 'ajah', 'ikorodu', 'gwagwalada', 'suburb', 'extension', 'village', 'airport'],
  },
];

const ALL_NIGERIA_STATE_META_RAW: Array<{
  stateId: string;
  stateName: string;
  capital: string;
  feederCompany: string;
  baseReliabilityPct: number;
  outageFrequencyLabel: StatePowerCondition['outageFrequencyLabel'];
  typicalRestorationPattern: string;
  customZones?: StateFeederMeta['zones'];
}> = [
  {
    stateId: 'lagos',
    stateName: 'Lagos',
    capital: 'Ikeja',
    feederCompany: 'EKEDC / IKEDC',
    baseReliabilityPct: 68,
    outageFrequencyLabel: 'Moderate',
    typicalRestorationPattern: '2-5h rotational load-shedding; Band A feeders restore fastest.',
    customZones: [
      { slug: 'ikoyi_vi', name: 'Ikoyi / Victoria Island / Banana Island', bandLabel: 'Band A+ (20-23h Supply)', reliabilityBonus: 20, keywords: ['ikoyi', 'banana', 'victoria', 'bouridillon'] },
      { slug: 'lekki_phase1', name: 'Lekki Phase 1 / Chevron', bandLabel: 'Band A (18-21h Supply)', reliabilityBonus: 12, keywords: ['lekki', 'admiralty', 'chevron', 'vi'] },
      { slug: 'ikeja_gra', name: 'Ikeja GRA / Maryland', bandLabel: 'Band A (17-20h Supply)', reliabilityBonus: 10, keywords: ['ikeja', 'isaac john', 'maryland', 'airport'] },
      { slug: 'yaba_surulere', name: 'Yaba / Surulere Mainland', bandLabel: 'Band B (12-16h Supply)', reliabilityBonus: 0, keywords: ['yaba', 'surulere', 'bode thomas', 'unilag', 'mainland'] },
      { slug: 'ikorodu_ajah', name: 'Ikorodu / Badagry / Far Ajah', bandLabel: 'Band D (6-10h Supply)', reliabilityBonus: -16, keywords: ['ikorodu', 'ajah', 'badagry', 'epe', 'festac'] },
    ],
  },
  {
    stateId: 'fct',
    stateName: 'FCT Abuja',
    capital: 'Abuja',
    feederCompany: 'AEDC (Abuja Electricity)',
    baseReliabilityPct: 86,
    outageFrequencyLabel: 'Very Low',
    typicalRestorationPattern: 'Brief 30-90m maintenance dips in core; suburban areas cycle 3-6h.',
    customZones: [
      { slug: 'maitama_asokoro', name: 'Maitama / Asokoro Diplomatic Zone', bandLabel: 'Band A+ (22-24h Supply)', reliabilityBonus: 11, keywords: ['maitama', 'asokoro', 'three arms', 'villa'] },
      { slug: 'wuse_garki', name: 'Wuse 2 / Garki / Central Business', bandLabel: 'Band A (19-22h Supply)', reliabilityBonus: 6, keywords: ['wuse', 'garki', 'area 11', 'ademola'] },
      { slug: 'gwarinpa_lifecamp', name: 'Gwarinpa / Jabi / Life Camp', bandLabel: 'Band B (15-18h Supply)', reliabilityBonus: -4, keywords: ['gwarinpa', 'jabi', 'life camp', 'utako'] },
      { slug: 'kubwa_lugbe', name: 'Kubwa / Lugbe / Karu Feeder', bandLabel: 'Band C (10-14h Supply)', reliabilityBonus: -16, keywords: ['kubwa', 'lugbe', 'karu', 'nyanya', 'gwagwalada'] },
    ],
  },
  {
    stateId: 'rivers',
    stateName: 'Rivers',
    capital: 'Port Harcourt',
    feederCompany: 'PHED',
    baseReliabilityPct: 71,
    outageFrequencyLabel: 'Moderate',
    typicalRestorationPattern: '2-4h gas-turbine changeover windows across Old/New GRA.',
    customZones: [
      { slug: 'old_gra', name: 'Old GRA / D-Line Core', bandLabel: 'Band A (18-21h Supply)', reliabilityBonus: 14, keywords: ['old gra', 'd-line', 'govt'] },
      { slug: 'new_gra_rumuola', name: 'New GRA / Rumuola', bandLabel: 'Band B (14-18h Supply)', reliabilityBonus: 5, keywords: ['new gra', 'rumuola', 'ada george'] },
      { slug: 'trans_amadi', name: 'Trans-Amadi Industrial', bandLabel: 'Band B (14-17h Supply)', reliabilityBonus: 2, keywords: ['trans', 'amadi', 'factory', 'warehouse'] },
      { slug: 'choba_eleme', name: 'Choba / Eleme / Oyigbo', bandLabel: 'Band C (8-12h Supply)', reliabilityBonus: -14, keywords: ['choba', 'eleme', 'oyigbo', 'airport'] },
    ],
  },
  { stateId: 'abia', stateName: 'Abia', capital: 'Umuahia', feederCompany: 'EEDC / Aba Power', baseReliabilityPct: 62, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: 'Aba geometric feeder stabilizes commercial clusters; outer grids cycle 4-6h.' },
  { stateId: 'adamawa', stateName: 'Adamawa', capital: 'Yola', feederCompany: 'YEDC', baseReliabilityPct: 50, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-8h grid rotation around Jimeta & Yola North.' },
  { stateId: 'akwa_ibom', stateName: 'Akwa Ibom', capital: 'Uyo', feederCompany: 'PHED / Ibom Power', baseReliabilityPct: 69, outageFrequencyLabel: 'Low', typicalRestorationPattern: '1-4h load balancing backed by Ibom Power station.' },
  { stateId: 'anambra', stateName: 'Anambra', capital: 'Awka', feederCompany: 'EEDC', baseReliabilityPct: 59, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h restoration cycle between Awka & Onitsha hubs.' },
  { stateId: 'bauchi', stateName: 'Bauchi', capital: 'Bauchi', feederCompany: 'JED', baseReliabilityPct: 49, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-8h evening rationing on state feeders.' },
  { stateId: 'bayelsa', stateName: 'Bayelsa', capital: 'Yenagoa', feederCompany: 'PHED / Bayelsa Gas', baseReliabilityPct: 60, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h transmission stabilization in Yenagoa.' },
  { stateId: 'benue', stateName: 'Benue', capital: 'Makurdi', feederCompany: 'JED', baseReliabilityPct: 48, outageFrequencyLabel: 'High', typicalRestorationPattern: '5-8h feeder rotation across Makurdi.' },
  { stateId: 'borno', stateName: 'Borno', capital: 'Maiduguri', feederCompany: 'YEDC', baseReliabilityPct: 53, outageFrequencyLabel: 'High', typicalRestorationPattern: 'Dedicated gas plant boosts Maiduguri core; outskirts cycle 5-8h.' },
  { stateId: 'cross_river', stateName: 'Cross River', capital: 'Calabar', feederCompany: 'PHED', baseReliabilityPct: 58, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h alternating supply across Calabar metropolis.' },
  { stateId: 'delta', stateName: 'Delta', capital: 'Asaba', feederCompany: 'BEDC', baseReliabilityPct: 62, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h rotation across Asaba & Warri.' },
  { stateId: 'ebonyi', stateName: 'Ebonyi', capital: 'Abakaliki', feederCompany: 'EEDC', baseReliabilityPct: 52, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-7h load shedding around Abakaliki.' },
  { stateId: 'edo', stateName: 'Edo', capital: 'Benin City', feederCompany: 'BEDC / Ossiomo', baseReliabilityPct: 67, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-4h breaks; Ossiomo corridor keeps high uptime.' },
  { stateId: 'ekiti', stateName: 'Ekiti', capital: 'Ado-Ekiti', feederCompany: 'BEDC', baseReliabilityPct: 51, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-7h alternating feeder schedule.' },
  { stateId: 'enugu', stateName: 'Enugu', capital: 'Enugu', feederCompany: 'EEDC', baseReliabilityPct: 63, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h switching across Independence Layout & New Haven.' },
  { stateId: 'gombe', stateName: 'Gombe', capital: 'Gombe', feederCompany: 'JED', baseReliabilityPct: 50, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-8h regional feeder cycling.' },
  { stateId: 'imo', stateName: 'Imo', capital: 'Owerri', feederCompany: 'EEDC', baseReliabilityPct: 59, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h intervals between New Owerri, Ikenegbu, and Orlu lines.' },
  { stateId: 'jigawa', stateName: 'Jigawa', capital: 'Dutse', feederCompany: 'KEDCO', baseReliabilityPct: 48, outageFrequencyLabel: 'High', typicalRestorationPattern: '5-8h feeder cycles across Dutse & Hadejia.' },
  { stateId: 'kaduna', stateName: 'Kaduna', capital: 'Kaduna', feederCompany: 'KAEDCO', baseReliabilityPct: 60, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-5h load-shedding rotation across Barnawa & Malali.' },
  { stateId: 'kano', stateName: 'Kano', capital: 'Kano', feederCompany: 'KEDCO', baseReliabilityPct: 61, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-5h supply cycles across Nassarawa GRA & Sabon Gari.' },
  { stateId: 'katsina', stateName: 'Katsina', capital: 'Katsina', feederCompany: 'KEDCO', baseReliabilityPct: 49, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-8h feeder rotation.' },
  { stateId: 'kebbi', stateName: 'Kebbi', capital: 'Birnin Kebbi', feederCompany: 'KAEDCO', baseReliabilityPct: 51, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-7h evening shedding.' },
  { stateId: 'kogi', stateName: 'Kogi', capital: 'Lokoja', feederCompany: 'AEDC', baseReliabilityPct: 54, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h hydro-adjacent switching in Lokoja.' },
  { stateId: 'kwara', stateName: 'Kwara', capital: 'Ilorin', feederCompany: 'IBEDC', baseReliabilityPct: 61, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h supply alternating across GRA & Tanke.' },
  { stateId: 'nasarawa', stateName: 'Nasarawa', capital: 'Lafia', feederCompany: 'AEDC', baseReliabilityPct: 55, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h feeder schedule across Lafia & Mararaba.' },
  { stateId: 'niger', stateName: 'Niger', capital: 'Minna', feederCompany: 'AEDC', baseReliabilityPct: 63, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: 'Proximity to Kainji/Shiroro hydro eases grid downtime to 2-4h.' },
  { stateId: 'ogun', stateName: 'Ogun', capital: 'Abeokuta', feederCompany: 'IBEDC / EKEDC', baseReliabilityPct: 62, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-5h industrial & residential cycling.' },
  { stateId: 'ondo', stateName: 'Ondo', capital: 'Akure', feederCompany: 'BEDC', baseReliabilityPct: 54, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h rotation across Alagbaka & Oba-Ile.' },
  { stateId: 'osun', stateName: 'Osun', capital: 'Osogbo', feederCompany: 'IBEDC', baseReliabilityPct: 56, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '3-6h alternating grid availability.' },
  { stateId: 'oyo', stateName: 'Oyo', capital: 'Ibadan', feederCompany: 'IBEDC', baseReliabilityPct: 62, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h rotation across Bodija, Akobo & Ring Road.' },
  { stateId: 'plateau', stateName: 'Plateau', capital: 'Jos', feederCompany: 'JED / NESCO', baseReliabilityPct: 58, outageFrequencyLabel: 'Moderate', typicalRestorationPattern: '2-5h mountain-grid stability around Rayfield & Jos North.' },
  { stateId: 'sokoto', stateName: 'Sokoto', capital: 'Sokoto', feederCompany: 'KAEDCO', baseReliabilityPct: 50, outageFrequencyLabel: 'High', typicalRestorationPattern: '4-7h afternoon peak load sharing.' },
  { stateId: 'taraba', stateName: 'Taraba', capital: 'Jalingo', feederCompany: 'YEDC', baseReliabilityPct: 46, outageFrequencyLabel: 'Frequent', typicalRestorationPattern: '5-9h outage intervals on regional transmission line.' },
  { stateId: 'yobe', stateName: 'Yobe', capital: 'Damaturu', feederCompany: 'YEDC', baseReliabilityPct: 47, outageFrequencyLabel: 'Frequent', typicalRestorationPattern: '5-8h regional feeder cycling.' },
  { stateId: 'zamfara', stateName: 'Zamfara', capital: 'Gusau', feederCompany: 'KAEDCO', baseReliabilityPct: 46, outageFrequencyLabel: 'Frequent', typicalRestorationPattern: '5-9h feeder load rotation.' },
];

export const NIGERIA_STATE_POWER_METADATA: Record<string, StateFeederMeta> = {};
for (const raw of ALL_NIGERIA_STATE_META_RAW) {
  NIGERIA_STATE_POWER_METADATA[raw.stateId] = {
    stateId: raw.stateId,
    stateName: raw.stateName,
    feederCompany: raw.feederCompany,
    baseReliabilityPct: raw.baseReliabilityPct,
    outageFrequencyLabel: raw.outageFrequencyLabel,
    typicalRestorationPattern: raw.typicalRestorationPattern,
    zones: raw.customZones || DEFAULT_ZONE_TEMPLATES(raw.stateName, raw.capital),
  };
}

export function normalizePowerStateId(rawStateId?: string): string {
  const clean = String(rawStateId || 'lagos')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_');
  if (clean === 'fct_abuja' || clean === 'abuja' || clean === 'abuja_fct') return 'fct';
  if (clean === 'canada' || clean.startsWith('can_')) return 'canada';
  if (NIGERIA_STATE_POWER_METADATA[clean]) return clean;
  return 'lagos';
}

export function getCanadaPowerCondition(nowMs = Date.now()): StatePowerCondition {
  const canadaZone: NeighbourhoodPowerZone = {
    zoneId: 'canada:hydro_247',
    stateId: 'canada',
    name: 'Toronto / Ottawa / Vancouver Hydro Grid',
    bandLabel: '24/7 Uninterrupted Hydro & Nuclear',
    status: 'Electricity Available',
    lightOn: true,
    voltage: 120,
    reliabilityPct: 99.9,
    outageFrequencyLabel: 'Very Low',
    typicalRestorationPattern: '24/7 continuous utility supply across residential & commercial districts.',
    currentCondition: 'Steady 120V/60Hz grid power online (Zero load-shedding).',
    estimatedRestorationAtMs: null,
    lastTransitionAtMs: nowMs - 86_400_000,
    ownerOverrideLocked: false,
  };
  return {
    stateId: 'canada',
    stateName: 'Canada',
    country: 'canada',
    feederCompany: 'Toronto Hydro / Hydro-Québec',
    status: 'Electricity Available',
    lightOn: true,
    reliabilityPct: 99.9,
    outageFrequencyLabel: 'Zero (24/7 Grid)',
    typicalRestorationPattern: '24/7 uninterrupted municipal public electricity.',
    currentCondition: 'All Canadian utility grids operating cleanly at 100% capacity.',
    voltage: 120,
    megawatt: 42000,
    zones: [canadaZone],
    recentHistory: [],
    updatedAtMs: nowMs,
  };
}

export function resolveNeighbourhoodZoneId(stateIdRaw: string, neighborhoodOrTitle = ''): {
  stateId: string;
  zoneId: string;
  zoneName: string;
} {
  const stateId = normalizePowerStateId(stateIdRaw);
  if (stateId === 'canada') {
    return {
      stateId: 'canada',
      zoneId: 'canada:hydro_247',
      zoneName: 'Toronto / Ottawa / Vancouver Hydro Grid',
    };
  }
  const meta = NIGERIA_STATE_POWER_METADATA[stateId] || NIGERIA_STATE_POWER_METADATA.lagos;
  const hay = neighborhoodOrTitle.toLowerCase();
  for (const z of meta.zones) {
    if (z.keywords.some((kw) => hay.includes(kw))) {
      return { stateId, zoneId: `${stateId}:${z.slug}`, zoneName: z.name };
    }
  }
  // Deterministic hash assignment to one of the state's shared zones so same neighbourhood always hits same zone
  let hash = 0;
  for (let i = 0; i < hay.length; i++) {
    hash = (hash * 31 + hay.charCodeAt(i)) >>> 0;
  }
  const picked = meta.zones[hay ? hash % meta.zones.length : 0];
  return {
    stateId,
    zoneId: `${stateId}:${picked.slug}`,
    zoneName: picked.name,
  };
}

// ============================================================================
// GENERATORS, CHANGEOVER, INVERTERS, SOLAR, FUEL & MAINTENANCE CATALOGS
// ============================================================================

export interface GeneratorCatalogSpec {
  modelId: string;
  tier: GeneratorTierId;
  name: string;
  brand: string;
  capacityWatts: number;
  kvaRating: number;
  fuelType: 'petrol' | 'diesel';
  tankCapacityLiters: number;
  consumptionLitersPerHour: number;
  priceNGN: number;
  priceCAD: number;
  desc: string;
}

export const GENERATOR_CATALOG: GeneratorCatalogSpec[] = [
  {
    modelId: 'gen_small_18',
    tier: 'small',
    name: 'Elepaq Eco 1.8kVA Portable Petrol Gen',
    brand: 'Elepaq',
    capacityWatts: 1500,
    kvaRating: 1.8,
    fuelType: 'petrol',
    tankCapacityLiters: 12,
    consumptionLitersPerHour: 0.75,
    priceNGN: 240_000,
    priceCAD: 450,
    desc: 'Compact outdoor compound generator for bulbs, fans, TV, laptop, and fridge. Cannot carry AC units.',
  },
  {
    modelId: 'gen_medium_35',
    tier: 'medium',
    name: 'Thermocool Hustler 3.8kVA Key-Start Gen',
    brand: 'Haier Thermocool',
    capacityWatts: 3200,
    kvaRating: 3.8,
    fuelType: 'petrol',
    tankCapacityLiters: 18,
    consumptionLitersPerHour: 1.35,
    priceNGN: 580_000,
    priceCAD: 920,
    desc: 'Reliable household petrol generator supporting 1 split AC, fridge, TV, lighting, and washer.',
  },
  {
    modelId: 'gen_large_75',
    tier: 'large',
    name: 'Sumec Firman 8.5kVA Silent Pro Gen',
    brand: 'Sumec Firman',
    capacityWatts: 7000,
    kvaRating: 8.5,
    fuelType: 'petrol',
    tankCapacityLiters: 28,
    consumptionLitersPerHour: 2.25,
    priceNGN: 1_450_000,
    priceCAD: 1_850,
    desc: 'High-capacity residential/duplex backup capable of powering AC units, gaming PC, stove, and full home.',
  },
  {
    modelId: 'gen_industrial_20',
    tier: 'industrial',
    name: 'Mikano 20kVA Perkins Soundproof Diesel Gen',
    brand: 'Mikano',
    capacityWatts: 16500,
    kvaRating: 20,
    fuelType: 'diesel',
    tankCapacityLiters: 65,
    consumptionLitersPerHour: 3.6,
    priceNGN: 6_200_000,
    priceCAD: 6_800,
    desc: 'Commercial & mansion diesel powerhouse with deep-tank endurance and automatic changeover readiness.',
  },
];

export const GENERATOR_ACCESSORIES = {
  changeoverSwitch: {
    id: 'acc_ats_changeover',
    name: 'Automatic Transfer Switch (ATS) & Changeover Panel',
    priceNGN: 185_000,
    priceCAD: 320,
    desc: 'Allows automatic generator start & seamless changeover within seconds when NEPA goes off.',
  },
  soundproofEnclosure: {
    id: 'acc_soundproof_box',
    name: 'Outdoor Acoustic Weather & Soundproof Hood',
    priceNGN: 260_000,
    priceCAD: 410,
    desc: 'Reduces generator noise and slows engine condition wear in heavy rain.',
  },
};

export interface InverterCatalogSpec {
  modelId: string;
  tier: InverterTierId;
  name: string;
  capacityWatts: number;
  batteryCapacityWh: number;
  priceNGN: number;
  priceCAD: number;
  desc: 'Pure sine-wave inverter unit.';
}

export const INVERTER_CATALOG: Array<Omit<InverterCatalogSpec, 'desc'> & { desc: string }> = [
  {
    modelId: 'inv_basic_15',
    tier: 'basic',
    name: 'Luminous Eco 1.5kVA Pure Sine Inverter',
    capacityWatts: 1200,
    batteryCapacityWh: 2400,
    priceNGN: 340_000,
    priceCAD: 550,
    desc: 'Silent instant backup for lights, fans, WiFi, TV, and laptops.',
  },
  {
    modelId: 'inv_standard_35',
    tier: 'standard',
    name: 'Mercury 3.5kVA Dual-Battery Inverter System',
    capacityWatts: 2800,
    batteryCapacityWh: 5200,
    priceNGN: 790_000,
    priceCAD: 1_150,
    desc: 'Powers refrigerator, entertainment center, workstations, and home lighting.',
  },
  {
    modelId: 'inv_premium_50',
    tier: 'premium',
    name: 'Felicity 5kVA LiFePO4 Smart Hybrid Inverter',
    capacityWatts: 4500,
    batteryCapacityWh: 10000,
    priceNGN: 1_850_000,
    priceCAD: 2_400,
    desc: 'High-efficiency lithium bank supporting inverter AC, kitchen appliances, and fast grid recharge.',
  },
  {
    modelId: 'inv_large_home_10',
    tier: 'large_home',
    name: 'Victron 10kVA Whole-Home Dual Bank Inverter',
    capacityWatts: 8800,
    batteryCapacityWh: 20000,
    priceNGN: 3_900_000,
    priceCAD: 4_800,
    desc: 'Mansion-grade zero-delay changeover supporting heavy appliances simultaneously.',
  },
  {
    modelId: 'inv_commercial_15',
    tier: 'commercial',
    name: 'Schneider 15kVA 3-Phase Commercial Inverter',
    capacityWatts: 13500,
    batteryCapacityWh: 35000,
    priceNGN: 6_800_000,
    priceCAD: 7_900,
    desc: 'Built for high-demand commercial premises, schools, showrooms, and estates.',
  },
];

export interface SolarCatalogSpec {
  modelId: string;
  tier: SolarTierId;
  name: string;
  panelCapacityWatts: number;
  batteryCapacityWh: number;
  priceNGN: number;
  priceCAD: number;
  desc: string;
}

export const SOLAR_CATALOG: SolarCatalogSpec[] = [
  {
    modelId: 'sol_basic_15',
    tier: 'basic',
    name: '1.5kW Rooftop Solar Starter + 3kWh Battery',
    panelCapacityWatts: 1500,
    batteryCapacityWh: 3000,
    priceNGN: 820_000,
    priceCAD: 1_250,
    desc: 'Keeps lights, fans, TV, fridge, and laptops running silently off clean sunlight.',
  },
  {
    modelId: 'sol_standard_35',
    tier: 'standard',
    name: '3.5kW Monocrystalline Solar + 7.5kWh Bank',
    panelCapacityWatts: 3500,
    batteryCapacityWh: 7500,
    priceNGN: 1_950_000,
    priceCAD: 2_600,
    desc: 'All-day solar harvesting for full household essentials and 1 AC unit.',
  },
  {
    modelId: 'sol_premium_55',
    tier: 'premium',
    name: '5.5kW German Tier-1 Solar + 15kWh Lithium',
    panelCapacityWatts: 5500,
    batteryCapacityWh: 15000,
    priceNGN: 3_500_000,
    priceCAD: 4_200,
    desc: 'Drastically cuts NEPA dependence with rapid solar charge even on partly cloudy days.',
  },
  {
    modelId: 'sol_large_home_10',
    tier: 'large_home',
    name: '10kW Estate Solar Microgrid + 30kWh Bank',
    panelCapacityWatts: 10000,
    batteryCapacityWh: 30000,
    priceNGN: 6_900_000,
    priceCAD: 7_800,
    desc: 'Off-grid independence for duplexes and villas with full AC & gaming setup support.',
  },
  {
    modelId: 'sol_commercial_20',
    tier: 'commercial',
    name: '20kW Commercial Solar Array + 60kWh Vault',
    panelCapacityWatts: 20000,
    batteryCapacityWh: 60000,
    priceNGN: 13_500_000,
    priceCAD: 14_500,
    desc: 'Industrial solar power plant built for large compounds and commercial operations.',
  },
];

export const FUEL_PRICE_PER_LITER = {
  petrol: { NGN: 1050, CAD: 1.65 },
  diesel: { NGN: 1420, CAD: 1.85 },
};

export interface MaintenanceServiceSpec {
  id: string;
  equipmentType: 'generator' | 'inverter' | 'solar' | 'grid_reconnect';
  title: string;
  desc: string;
  priceNGN: number;
  priceCAD: number;
  conditionDelta: number;
  healthDelta?: number;
  cleanlinessDelta?: number;
}

export const MAINTENANCE_SERVICES: MaintenanceServiceSpec[] = [
  {
    id: 'maint_gen_service',
    equipmentType: 'generator',
    title: 'Generator Oil, Filter & Spark Servicing',
    desc: 'Fresh engine oil, air/fuel filter swap, and carburetor tune-up (+35% condition).',
    priceNGN: 28_000,
    priceCAD: 85,
    conditionDelta: 35,
  },
  {
    id: 'maint_gen_overhaul',
    equipmentType: 'generator',
    title: 'Full Generator Engine & Alternator Rebuild',
    desc: 'Restores worn generator mechanical condition back to 100%.',
    priceNGN: 95_000,
    priceCAD: 240,
    conditionDelta: 100,
  },
  {
    id: 'maint_inv_inspect',
    equipmentType: 'inverter',
    title: 'Inverter Firmware & Terminal Servicing',
    desc: 'Restores inverter electronics condition (+45%) and tops up charge stability.',
    priceNGN: 22_000,
    priceCAD: 65,
    conditionDelta: 45,
    healthDelta: 8,
  },
  {
    id: 'maint_inv_battery_replace',
    equipmentType: 'inverter',
    title: 'Replace Inverter Deep-Cycle Battery Bank',
    desc: 'Installs brand-new inverter batteries (restores Battery Health to 100%).',
    priceNGN: 280_000,
    priceCAD: 480,
    conditionDelta: 100,
    healthDelta: 100,
  },
  {
    id: 'maint_sol_clean',
    equipmentType: 'solar',
    title: 'Solar Panel Washing & Bird-Dust Removal',
    desc: 'Removes harmattan dust & debris so rooftop panels capture 100% sunlight.',
    priceNGN: 15_000,
    priceCAD: 55,
    conditionDelta: 15,
    cleanlinessDelta: 100,
  },
  {
    id: 'maint_sol_battery_replace',
    equipmentType: 'solar',
    title: 'Replace Solar Lithium Storage Bank',
    desc: 'Restores Solar Battery Health to 100% for maximum overnight autonomy.',
    priceNGN: 450_000,
    priceCAD: 750,
    conditionDelta: 100,
    healthDelta: 100,
  },
];

export const TARIFF_RATES: Record<
  PropertyTariffCategory,
  {
    label: string;
    ngnPerKwh: number;
    cadPerKwh: number;
    weeklyStandingNGN: number;
    weeklyStandingCAD: number;
    reconnectFeeNGN: number;
    reconnectFeeCAD: number;
  }
> = {
  residential: {
    label: 'Residential (R2)',
    ngnPerKwh: 209.5,
    cadPerKwh: 0.14,
    weeklyStandingNGN: 1800,
    weeklyStandingCAD: 4.5,
    reconnectFeeNGN: 5000,
    reconnectFeeCAD: 25,
  },
  commercial: {
    label: 'Commercial (C1)',
    ngnPerKwh: 245.0,
    cadPerKwh: 0.18,
    weeklyStandingNGN: 5500,
    weeklyStandingCAD: 12,
    reconnectFeeNGN: 15000,
    reconnectFeeCAD: 45,
  },
  industrial: {
    label: 'Industrial (D1)',
    ngnPerKwh: 275.0,
    cadPerKwh: 0.21,
    weeklyStandingNGN: 14000,
    weeklyStandingCAD: 28,
    reconnectFeeNGN: 35000,
    reconnectFeeCAD: 90,
  },
};

export interface ApplianceSpec {
  key: ApplianceKey;
  label: string;
  watts: number;
  icon: string;
  essential: boolean;
  desc: string;
}

export const APPLIANCE_CATALOG: ApplianceSpec[] = [
  { key: 'lights', label: 'Indoor & Security Lights', watts: 120, icon: '💡', essential: true, desc: 'LED ceiling & hallway lighting' },
  { key: 'fans', label: 'Ceiling & Standing Fans', watts: 180, icon: '🌀', essential: true, desc: 'Living & bedroom air circulation' },
  { key: 'laptop', label: 'Laptop & WiFi Router', watts: 140, icon: '💻', essential: true, desc: 'Workstation, internet & LaptopOS' },
  { key: 'tv', label: 'Smart TV & Entertainment', watts: 240, icon: '📺', essential: true, desc: 'OLED Cinema TV & soundbar' },
  { key: 'fridge', label: 'Refrigerator & Freezer', watts: 260, icon: '🧊', essential: true, desc: 'Food preservation & cold drinks' },
  { key: 'gaming_pc', label: 'Gaming PC Workstation', watts: 680, icon: '🖥️', essential: false, desc: 'High-draw RTX rig & monitors' },
  { key: 'washer', label: 'Washing Machine', watts: 1100, icon: '🧺', essential: false, desc: 'High-draw laundry drum' },
  { key: 'kitchen_stove', label: 'Electric Stove / Microwave', watts: 1600, icon: '🍳', essential: false, desc: 'High-draw electric cooking' },
  { key: 'ac', label: 'Split Air Conditioner', watts: 1850, icon: '❄️', essential: false, desc: 'Heavy cooling compressor load' },
];

export const DEFAULT_CONNECTED_APPLIANCES: Record<ApplianceKey, boolean> = {
  lights: true,
  fans: true,
  laptop: true,
  tv: true,
  fridge: true,
  gaming_pc: false,
  washer: false,
  kitchen_stove: false,
  ac: false,
};

export const DEFAULT_POWER_SETTINGS: PowerManagementSettings = {
  preferredBackupSource: 'SOLAR_FIRST',
  solarPriority: true,
  autoInverterSwitching: true,
  generatorSwitchMode: 'MANUAL',
  changeoverEnabled: true,
  energySavingMode: false,
};

export function inferPropertyTariffCategory(prop: Pick<PropertyAsset, 'type' | 'title'>): PropertyTariffCategory {
  const title = (prop.title || '').toLowerCase();
  if (title.includes('factory') || title.includes('industrial') || title.includes('warehouse')) return 'industrial';
  if (
    title.includes('school') ||
    title.includes('dealership') ||
    title.includes('airline') ||
    title.includes('office') ||
    title.includes('shop') ||
    title.includes('plaza')
  ) {
    return 'commercial';
  }
  return 'residential';
}

export function computeConnectedLoadWatts(
  connected: Record<ApplianceKey, boolean>,
  energySavingMode: boolean,
  hasInverterOrSolarSource: boolean
): { activeWatts: number; shedAppliances: ApplianceKey[] } {
  let sum = 0;
  const shedAppliances: ApplianceKey[] = [];
  for (const app of APPLIANCE_CATALOG) {
    if (!connected[app.key]) continue;
    if (energySavingMode && !app.essential && hasInverterOrSolarSource) {
      shedAppliances.push(app.key);
      continue;
    }
    sum += app.watts;
  }
  return { activeWatts: sum, shedAppliances };
}
