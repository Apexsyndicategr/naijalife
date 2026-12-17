/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Airline, Airport, Aircraft, Recruitment, Catering & NPC Passenger Catalogs
 * Safe for both browser React components and Node.js Express server.
 */

import {
  AircraftSizeCategory,
  AirlineRoleId,
  AirportTierId,
  CabinClassId,
  CateringItemId,
  NpcPassengerArchetype,
} from '../types/game';
import { NIGERIA_STATE_COORDS } from '../utils/travelPricing';

export const AIRLINE_ESTABLISH_FEE_NGN = 25_000_000;
export const AIRLINE_ESTABLISH_FEE_CAD = 26_000;

export const AIRLINE_LOGOS: Array<{ id: string; icon: string; label: string }> = [
  { id: 'eagle', icon: '🦅', label: 'Royal Eagle' },
  { id: 'wing', icon: '✈️', label: 'Jetliner Wing' },
  { id: 'crown', icon: '👑', label: 'Crown Aero' },
  { id: 'star', icon: '🌟', label: 'Polar Star' },
  { id: 'globe', icon: '🌐', label: 'Global Meridian' },
  { id: 'leaf', icon: '🍁', label: 'Maple Horizon' },
  { id: 'bolt', icon: '⚡', label: 'Swift Sky' },
  { id: 'phoenix', icon: '🔥', label: 'Phoenix Air' },
];

export const AIRLINE_BRAND_PRESETS: Array<{ primary: string; accent: string; label: string }> = [
  { primary: '#0284c7', accent: '#fbbf24', label: 'Sky & Gold' },
  { primary: '#059669', accent: '#f8fafc', label: 'Emerald Green' },
  { primary: '#dc2626', accent: '#facc15', label: 'Maple Crimson' },
  { primary: '#4f46e5', accent: '#38bdf8', label: 'Royal Indigo' },
  { primary: '#0f172a', accent: '#f59e0b', label: 'Obsidian Luxe' },
  { primary: '#7c2d12', accent: '#fde047', label: 'Amber Executive' },
];

export interface AirportTierSpec {
  id: AirportTierId;
  name: string;
  shortName: string;
  costNGN: number;
  costCAD: number;
  weeklyUpkeepNGN: number;
  weeklyUpkeepCAD: number;
  runwayLengthM: number;
  gatesCount: number;
  constructionDurationMs: number;
  maxAircraftCategories: AircraftSizeCategory[];
  allowsInternational: boolean;
  floorsCount: number;
  description: string;
}

export const AIRPORT_TIER_SPECS: Record<AirportTierId, AirportTierSpec> = {
  regional: {
    id: 'regional',
    name: 'Regional Airport',
    shortName: 'Regional',
    costNGN: 120_000_000,
    costCAD: 125_000,
    weeklyUpkeepNGN: 1_200_000,
    weeklyUpkeepCAD: 1_250,
    runwayLengthM: 1850,
    gatesCount: 3,
    constructionDurationMs: 2 * 60 * 1000, // 2 mins
    maxAircraftCategories: ['small', 'regional'],
    allowsInternational: false,
    floorsCount: 2,
    description: 'Compact regional strip with passenger terminal, 3 boarding gates, and turboprop/regional jet apron.',
  },
  domestic: {
    id: 'domestic',
    name: 'Domestic Airport',
    shortName: 'Domestic',
    costNGN: 340_000_000,
    costCAD: 355_000,
    weeklyUpkeepNGN: 2_800_000,
    weeklyUpkeepCAD: 2_900,
    runwayLengthM: 2650,
    gatesCount: 6,
    constructionDurationMs: 3 * 60 * 1000, // 3 mins
    maxAircraftCategories: ['small', 'regional', 'medium'],
    allowsInternational: false,
    floorsCount: 3,
    description: 'Modern state commercial hub with 6 gates, baggage sorting belts, and narrow-body jet support.',
  },
  international: {
    id: 'international',
    name: 'International Airport',
    shortName: 'International',
    costNGN: 1_150_000_000,
    costCAD: 1_200_000,
    weeklyUpkeepNGN: 6_500_000,
    weeklyUpkeepCAD: 6_800,
    runwayLengthM: 3500,
    gatesCount: 12,
    constructionDurationMs: 4 * 60 * 1000, // 4 mins
    maxAircraftCategories: ['small', 'regional', 'medium', 'large'],
    allowsInternational: true,
    floorsCount: 4,
    description: 'Customs & immigration-equipped international gateway handling wide-body airliners and cross-border routes.',
  },
  major_international: {
    id: 'major_international',
    name: 'Major International Airport',
    shortName: 'Major Hub',
    costNGN: 3_600_000_000,
    costCAD: 3_750_000,
    weeklyUpkeepNGN: 14_500_000,
    weeklyUpkeepCAD: 15_100,
    runwayLengthM: 4200,
    gatesCount: 22,
    constructionDurationMs: 5 * 60 * 1000, // 5 mins
    maxAircraftCategories: ['small', 'regional', 'medium', 'large', 'long_distance'],
    allowsInternational: true,
    floorsCount: 6,
    description: 'Flagship multi-runway mega-hub with dual jet-bridge piers, VIP lounges, customs halls, and A380/777 capacity.',
  },
};

export const AIRPORT_TIER_ORDER: AirportTierId[] = [
  'regional',
  'domestic',
  'international',
  'major_international',
];

export interface AircraftModelSpec {
  id: string;
  modelName: string;
  manufacturer: string;
  sizeCategory: AircraftSizeCategory;
  categoryLabel: string;
  minAirportTier: AirportTierId;
  priceNGN: number;
  priceCAD: number;
  totalSeats: number;
  cabinSeats: Record<CabinClassId, number>;
  rangeKm: number;
  cruiseSpeedKmh: number;
  fuelCostPerFlightNGN: number;
  fuelCostPerFlightCAD: number;
  weeklyMaintenanceNGN: number;
  weeklyMaintenanceCAD: number;
  operatingCostPerHourNGN: number;
  operatingCostPerHourCAD: number;
  requiredFlightAttendants: number;
  description: string;
}

export const AIRCRAFT_CATALOG: AircraftModelSpec[] = [
  // 1. SMALL PASSENGER AIRCRAFT
  {
    id: 'ac_beech_1900d',
    modelName: 'Beechcraft 1900D',
    manufacturer: 'Beechcraft',
    sizeCategory: 'small',
    categoryLabel: 'Small Passenger Aircraft',
    minAirportTier: 'regional',
    priceNGN: 240_000_000,
    priceCAD: 250_000,
    totalSeats: 19,
    cabinSeats: { economy: 19, premium_economy: 0, business: 0, first_class: 0 },
    rangeKm: 1300,
    cruiseSpeedKmh: 518,
    fuelCostPerFlightNGN: 680_000,
    fuelCostPerFlightCAD: 710,
    weeklyMaintenanceNGN: 220_000,
    weeklyMaintenanceCAD: 230,
    operatingCostPerHourNGN: 340_000,
    operatingCostPerHourCAD: 355,
    requiredFlightAttendants: 1,
    description: 'Agile twin-turboprop commuter ideal for short state hops and pioneer regional airfields.',
  },
  {
    id: 'ac_citation_cj4',
    modelName: 'Cessna Citation CJ4',
    manufacturer: 'Cessna',
    sizeCategory: 'small',
    categoryLabel: 'Small Passenger Aircraft',
    minAirportTier: 'regional',
    priceNGN: 420_000_000,
    priceCAD: 438_000,
    totalSeats: 10,
    cabinSeats: { economy: 0, premium_economy: 4, business: 6, first_class: 0 },
    rangeKm: 3900,
    cruiseSpeedKmh: 835,
    fuelCostPerFlightNGN: 950_000,
    fuelCostPerFlightCAD: 990,
    weeklyMaintenanceNGN: 360_000,
    weeklyMaintenanceCAD: 375,
    operatingCostPerHourNGN: 510_000,
    operatingCostPerHourCAD: 530,
    requiredFlightAttendants: 1,
    description: 'High-speed light executive jet configured for high-margin business charters.',
  },
  // 2. REGIONAL AIRCRAFT
  {
    id: 'ac_atr_72_600',
    modelName: 'ATR 72-600',
    manufacturer: 'ATR',
    sizeCategory: 'regional',
    categoryLabel: 'Regional Aircraft',
    minAirportTier: 'regional',
    priceNGN: 690_000_000,
    priceCAD: 720_000,
    totalSeats: 72,
    cabinSeats: { economy: 64, premium_economy: 8, business: 0, first_class: 0 },
    rangeKm: 1520,
    cruiseSpeedKmh: 510,
    fuelCostPerFlightNGN: 1_250_000,
    fuelCostPerFlightCAD: 1_300,
    weeklyMaintenanceNGN: 540_000,
    weeklyMaintenanceCAD: 560,
    operatingCostPerHourNGN: 620_000,
    operatingCostPerHourCAD: 645,
    requiredFlightAttendants: 2,
    description: 'Ultra-efficient 72-seat regional turboprop built for domestic trunk feeders.',
  },
  {
    id: 'ac_crj_900',
    modelName: 'Bombardier CRJ-900',
    manufacturer: 'Bombardier',
    sizeCategory: 'regional',
    categoryLabel: 'Regional Aircraft',
    minAirportTier: 'regional',
    priceNGN: 1_050_000_000,
    priceCAD: 1_095_000,
    totalSeats: 88,
    cabinSeats: { economy: 68, premium_economy: 12, business: 8, first_class: 0 },
    rangeKm: 2870,
    cruiseSpeedKmh: 829,
    fuelCostPerFlightNGN: 1_720_000,
    fuelCostPerFlightCAD: 1_790,
    weeklyMaintenanceNGN: 790_000,
    weeklyMaintenanceCAD: 820,
    operatingCostPerHourNGN: 880_000,
    operatingCostPerHourCAD: 915,
    requiredFlightAttendants: 2,
    description: 'Canadian-engineered regional jet delivering fast jet travel across states and provinces.',
  },
  {
    id: 'ac_e195_e2',
    modelName: 'Embraer E195-E2',
    manufacturer: 'Embraer',
    sizeCategory: 'regional',
    categoryLabel: 'Regional Aircraft',
    minAirportTier: 'domestic',
    priceNGN: 1_480_000_000,
    priceCAD: 1_540_000,
    totalSeats: 124,
    cabinSeats: { economy: 96, premium_economy: 16, business: 12, first_class: 0 },
    rangeKm: 4815,
    cruiseSpeedKmh: 870,
    fuelCostPerFlightNGN: 2_180_000,
    fuelCostPerFlightCAD: 2_270,
    weeklyMaintenanceNGN: 1_050_000,
    weeklyMaintenanceCAD: 1_090,
    operatingCostPerHourNGN: 1_120_000,
    operatingCostPerHourCAD: 1_165,
    requiredFlightAttendants: 3,
    description: 'Quiet next-generation jet bridging high-demand regional and cross-country domestic markets.',
  },
  // 3. MEDIUM COMMERCIAL AIRCRAFT
  {
    id: 'ac_a220_300',
    modelName: 'Airbus A220-300',
    manufacturer: 'Airbus',
    sizeCategory: 'medium',
    categoryLabel: 'Medium Commercial Aircraft',
    minAirportTier: 'domestic',
    priceNGN: 1_950_000_000,
    priceCAD: 2_030_000,
    totalSeats: 145,
    cabinSeats: { economy: 112, premium_economy: 21, business: 12, first_class: 0 },
    rangeKm: 6300,
    cruiseSpeedKmh: 871,
    fuelCostPerFlightNGN: 2_550_000,
    fuelCostPerFlightCAD: 2_655,
    weeklyMaintenanceNGN: 1_350_000,
    weeklyMaintenanceCAD: 1_405,
    operatingCostPerHourNGN: 1_380_000,
    operatingCostPerHourCAD: 1_435,
    requiredFlightAttendants: 3,
    description: 'Clean-sheet narrow-body famous for 25% lower fuel burn and spacious 2-3 seating.',
  },
  {
    id: 'ac_b737_max8',
    modelName: 'Boeing 737 MAX 8',
    manufacturer: 'Boeing',
    sizeCategory: 'medium',
    categoryLabel: 'Medium Commercial Aircraft',
    minAirportTier: 'domestic',
    priceNGN: 2_380_000_000,
    priceCAD: 2_480_000,
    totalSeats: 174,
    cabinSeats: { economy: 134, premium_economy: 24, business: 16, first_class: 0 },
    rangeKm: 6570,
    cruiseSpeedKmh: 839,
    fuelCostPerFlightNGN: 3_050_000,
    fuelCostPerFlightCAD: 3_175,
    weeklyMaintenanceNGN: 1_650_000,
    weeklyMaintenanceCAD: 1_715,
    operatingCostPerHourNGN: 1_620_000,
    operatingCostPerHourCAD: 1_685,
    requiredFlightAttendants: 4,
    description: 'Workhorse domestic & medium-haul narrow-body balancing seat density with strong range.',
  },
  {
    id: 'ac_a321neo',
    modelName: 'Airbus A321neo LR',
    manufacturer: 'Airbus',
    sizeCategory: 'medium',
    categoryLabel: 'Medium Commercial Aircraft',
    minAirportTier: 'domestic',
    priceNGN: 2_720_000_000,
    priceCAD: 2_830_000,
    totalSeats: 196,
    cabinSeats: { economy: 148, premium_economy: 28, business: 16, first_class: 4 },
    rangeKm: 7400,
    cruiseSpeedKmh: 876,
    fuelCostPerFlightNGN: 3_420_000,
    fuelCostPerFlightCAD: 3_560,
    weeklyMaintenanceNGN: 1_900_000,
    weeklyMaintenanceCAD: 1_975,
    operatingCostPerHourNGN: 1_850_000,
    operatingCostPerHourCAD: 1_925,
    requiredFlightAttendants: 4,
    description: 'Long-range single-aisle flagship featuring lie-flat front suites and 196-passenger economics.',
  },
  // 4. LARGE COMMERCIAL AIRCRAFT
  {
    id: 'ac_a330_300',
    modelName: 'Airbus A330-300',
    manufacturer: 'Airbus',
    sizeCategory: 'large',
    categoryLabel: 'Large Commercial Aircraft',
    minAirportTier: 'international',
    priceNGN: 4_250_000_000,
    priceCAD: 4_425_000,
    totalSeats: 277,
    cabinSeats: { economy: 204, premium_economy: 36, business: 29, first_class: 8 },
    rangeKm: 11750,
    cruiseSpeedKmh: 871,
    fuelCostPerFlightNGN: 6_200_000,
    fuelCostPerFlightCAD: 6_455,
    weeklyMaintenanceNGN: 3_150_000,
    weeklyMaintenanceCAD: 3_280,
    operatingCostPerHourNGN: 2_950_000,
    operatingCostPerHourCAD: 3_070,
    requiredFlightAttendants: 6,
    description: 'Dependable twin-aisle widebody capable of Nigeria-to-Canada transatlantic operations.',
  },
  {
    id: 'ac_b787_8',
    modelName: 'Boeing 787-8 Dreamliner',
    manufacturer: 'Boeing',
    sizeCategory: 'large',
    categoryLabel: 'Large Commercial Aircraft',
    minAirportTier: 'international',
    priceNGN: 4_950_000_000,
    priceCAD: 5_150_000,
    totalSeats: 248,
    cabinSeats: { economy: 176, premium_economy: 32, business: 32, first_class: 8 },
    rangeKm: 13530,
    cruiseSpeedKmh: 903,
    fuelCostPerFlightNGN: 5_650_000,
    fuelCostPerFlightCAD: 5_880,
    weeklyMaintenanceNGN: 3_400_000,
    weeklyMaintenanceCAD: 3_540,
    operatingCostPerHourNGN: 2_780_000,
    operatingCostPerHourCAD: 2_895,
    requiredFlightAttendants: 6,
    description: 'Composite widebody unlocking ultra-smooth transatlantic service with 20% lower fuel burn.',
  },
  // 5. LONG-DISTANCE AIRCRAFT
  {
    id: 'ac_b787_9',
    modelName: 'Boeing 787-9 Dreamliner',
    manufacturer: 'Boeing',
    sizeCategory: 'long_distance',
    categoryLabel: 'Long-Distance Aircraft',
    minAirportTier: 'international',
    priceNGN: 5_850_000_000,
    priceCAD: 6_090_000,
    totalSeats: 296,
    cabinSeats: { economy: 206, premium_economy: 40, business: 40, first_class: 10 },
    rangeKm: 14140,
    cruiseSpeedKmh: 903,
    fuelCostPerFlightNGN: 6_450_000,
    fuelCostPerFlightCAD: 6_715,
    weeklyMaintenanceNGN: 3_950_000,
    weeklyMaintenanceCAD: 4_110,
    operatingCostPerHourNGN: 3_180_000,
    operatingCostPerHourCAD: 3_310,
    requiredFlightAttendants: 7,
    description: 'Premier long-haul Dreamliner stretched for high-yield Lagos/Abuja <-> Toronto corridors.',
  },
  {
    id: 'ac_a350_900',
    modelName: 'Airbus A350-900',
    manufacturer: 'Airbus',
    sizeCategory: 'long_distance',
    categoryLabel: 'Long-Distance Aircraft',
    minAirportTier: 'international',
    priceNGN: 6_750_000_000,
    priceCAD: 7_025_000,
    totalSeats: 325,
    cabinSeats: { economy: 225, premium_economy: 44, business: 44, first_class: 12 },
    rangeKm: 15000,
    cruiseSpeedKmh: 903,
    fuelCostPerFlightNGN: 6_950_000,
    fuelCostPerFlightCAD: 7_235,
    weeklyMaintenanceNGN: 4_350_000,
    weeklyMaintenanceCAD: 4_530,
    operatingCostPerHourNGN: 3_420_000,
    operatingCostPerHourCAD: 3_560,
    requiredFlightAttendants: 8,
    description: 'Carbon-fiber intercontinental flagship famed for quiet cabins and ultra-long-range efficiency.',
  },
  {
    id: 'ac_b777_300er',
    modelName: 'Boeing 777-300ER',
    manufacturer: 'Boeing',
    sizeCategory: 'long_distance',
    categoryLabel: 'Long-Distance Aircraft',
    minAirportTier: 'major_international',
    priceNGN: 7_600_000_000,
    priceCAD: 7_910_000,
    totalSeats: 368,
    cabinSeats: { economy: 264, premium_economy: 48, business: 42, first_class: 14 },
    rangeKm: 13650,
    cruiseSpeedKmh: 905,
    fuelCostPerFlightNGN: 8_400_000,
    fuelCostPerFlightCAD: 8_745,
    weeklyMaintenanceNGN: 4_950_000,
    weeklyMaintenanceCAD: 5_150,
    operatingCostPerHourNGN: 4_100_000,
    operatingCostPerHourCAD: 4_265,
    requiredFlightAttendants: 9,
    description: 'Twin-engine widebody giant carrying massive passenger volume across peak international corridors.',
  },
  {
    id: 'ac_a380_800',
    modelName: 'Airbus A380-800 Superjumbo',
    manufacturer: 'Airbus',
    sizeCategory: 'long_distance',
    categoryLabel: 'Long-Distance Aircraft',
    minAirportTier: 'major_international',
    priceNGN: 10_800_000_000,
    priceCAD: 11_240_000,
    totalSeats: 484,
    cabinSeats: { economy: 348, premium_economy: 56, business: 62, first_class: 18 },
    rangeKm: 14800,
    cruiseSpeedKmh: 903,
    fuelCostPerFlightNGN: 11_800_000,
    fuelCostPerFlightCAD: 12_280,
    weeklyMaintenanceNGN: 7_200_000,
    weeklyMaintenanceCAD: 7_495,
    operatingCostPerHourNGN: 5_650_000,
    operatingCostPerHourCAD: 5_880,
    requiredFlightAttendants: 12,
    description: 'Double-deck superjumbo crown jewel with private First Class sky suites for major international hubs.',
  },
];

export interface AirlineRoleSpec {
  id: AirlineRoleId;
  title: string;
  department: 'Flight Deck' | 'Cabin' | 'Ground & Airport' | 'Engineering' | 'Operations';
  weeklySalaryNGN: number;
  weeklySalaryCAD: number;
  requiredCredentialLabel: string;
  requiresCockpitLicense: boolean;
  requiresEngineeringLicense: boolean;
  description: string;
}

export const AIRLINE_ROLE_CATALOG: AirlineRoleSpec[] = [
  {
    id: 'pilot',
    title: 'Captain / Pilot',
    department: 'Flight Deck',
    weeklySalaryNGN: 680_000,
    weeklySalaryCAD: 1_950,
    requiredCredentialLabel: 'ATPL Commercial Pilot License',
    requiresCockpitLicense: true,
    requiresEngineeringLicense: false,
    description: 'Commanding captain required for every flight departure.',
  },
  {
    id: 'copilot',
    title: 'First Officer / Co-pilot',
    department: 'Flight Deck',
    weeklySalaryNGN: 450_000,
    weeklySalaryCAD: 1_350,
    requiredCredentialLabel: 'CPL / Multi-Engine Instrument Rating',
    requiresCockpitLicense: true,
    requiresEngineeringLicense: false,
    description: 'Second-in-command cockpit pilot required on commercial jet and long-haul departures.',
  },
  {
    id: 'flight_attendant',
    title: 'Senior Flight Attendant',
    department: 'Cabin',
    weeklySalaryNGN: 195_000,
    weeklySalaryCAD: 760,
    requiredCredentialLabel: 'Cabin Safety & First Aid Cert',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Leads passenger safety briefings and premium meal service.',
  },
  {
    id: 'cabin_crew',
    title: 'Cabin Crew Member',
    department: 'Cabin',
    weeklySalaryNGN: 145_000,
    weeklySalaryCAD: 620,
    requiredCredentialLabel: 'Hospitality & Aviation Safety Cert',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Supports in-flight boarding, catering, and cabin hospitality.',
  },
  {
    id: 'ground_staff',
    title: 'Ground Staff Officer',
    department: 'Ground & Airport',
    weeklySalaryNGN: 110_000,
    weeklySalaryCAD: 540,
    requiredCredentialLabel: 'Ramp & Marshaling Clearance',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Coordinates aircraft pushback, gate turnarounds, and ramp safety.',
  },
  {
    id: 'checkin_agent',
    title: 'Check-In Agent',
    department: 'Ground & Airport',
    weeklySalaryNGN: 105_000,
    weeklySalaryCAD: 520,
    requiredCredentialLabel: 'Passenger Ticketing & DCS Cert',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Processes passenger boarding passes and seat check-in at terminal counters.',
  },
  {
    id: 'baggage_handler',
    title: 'Baggage Handler',
    department: 'Ground & Airport',
    weeklySalaryNGN: 88_000,
    weeklySalaryCAD: 460,
    requiredCredentialLabel: 'Baggage Belt & Cargo Loading Cert',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Loads passenger luggage and catering trolleys onto aircraft holds.',
  },
  {
    id: 'airport_security',
    title: 'Airport Security Officer',
    department: 'Ground & Airport',
    weeklySalaryNGN: 125_000,
    weeklySalaryCAD: 580,
    requiredCredentialLabel: 'ICAO Aviation Security Screening License',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Operates terminal security screening lanes and airside access gates.',
  },
  {
    id: 'maintenance_engineer',
    title: 'Aircraft Maintenance Engineer',
    department: 'Engineering',
    weeklySalaryNGN: 420_000,
    weeklySalaryCAD: 1_450,
    requiredCredentialLabel: 'NCAA / Transport Canada AME License',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: true,
    description: 'Certified airframe & powerplant engineer reducing maintenance repair downtime.',
  },
  {
    id: 'airport_manager',
    title: 'Airport Management Staff',
    department: 'Operations',
    weeklySalaryNGN: 260_000,
    weeklySalaryCAD: 1_020,
    requiredCredentialLabel: 'Aviation Terminal Management Diploma',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Oversees terminal slots, gate throughput, and passenger satisfaction.',
  },
  {
    id: 'ops_coordinator',
    title: 'Operations Coordinator',
    department: 'Operations',
    weeklySalaryNGN: 230_000,
    weeklySalaryCAD: 920,
    requiredCredentialLabel: 'Flight Dispatch & Network Ops Cert',
    requiresCockpitLicense: false,
    requiresEngineeringLicense: false,
    description: 'Balances crew rosters, turnaround timings, and route dispatch.',
  },
];

export interface JobApplicantCandidate {
  candidateId: string;
  name: string;
  roleId: AirlineRoleId;
  roleTitle: string;
  department: AirlineRoleSpec['department'];
  qualification: string;
  licenseCode: string;
  qualified: boolean;
  disqualifyReason?: string;
  skillRating: number;
  weeklySalaryNGN: number;
  weeklySalaryCAD: number;
  experienceYears: number;
}

const NIGERIA_APPLICANT_NAMES = [
  'Capt. Babatunde Adewale', 'Amaka Okafor', 'Chukwudi Eze', 'Zainab Bello',
  'Ibrahim Musa', 'Tosin Ogunleye', 'Ngozi Nwosu', 'Sadiq Abdullahi',
  'Folake Adesina', 'Emeka Okonkwo', 'Aisha Danjuma', 'Kelechi Iheanacho',
  'Yemi Alabi', 'Halima Yusuf', 'Damilola Balogun', 'Uchechukwu Obi',
  'Segun Akinola', 'Bilkisu Suleiman', 'Oluwaseun Bankole', 'Chinedu Kalu',
  'Rukayat Lawal', 'Femi Otedola-Cole', 'Miriam Danladi', 'Victor Nnamdi',
];

const CANADA_APPLICANT_NAMES = [
  'Capt. Liam Tremblay', 'Chloe Bouchard', 'Noah Patel', 'Sophie Chen',
  'Ethan MacLeod', 'Claire Gagnon', 'Lucas Kowalski', 'Maya Desjardins',
  'Owen Leblanc', 'Hannah Singh', 'Benjamin Roy', 'Natalie Cote',
  'Marcus Campbell', 'Olivia Fraser', 'Daniel Moreau', 'Grace Osei-Bonsu',
  'Nathaniel Mercer', 'Zoe Pelletier', 'Jordan Takahashi', 'Emily Ross',
];

export function generateApplicantPool(country: 'nigeria' | 'canada', seedTag = 'pool'): JobApplicantCandidate[] {
  const names = country === 'canada' ? CANADA_APPLICANT_NAMES : NIGERIA_APPLICANT_NAMES;
  const pool: JobApplicantCandidate[] = [];
  let cursor = 0;

  AIRLINE_ROLE_CATALOG.forEach((role, rIdx) => {
    // 2 qualified + occasional 1 uncertified candidate on restricted roles so qualification enforcement is meaningful
    const variants = role.requiresCockpitLicense || role.requiresEngineeringLicense ? 3 : 2;
    for (let v = 0; v < variants; v++) {
      const name = names[(cursor + rIdx * 2 + v) % names.length];
      cursor++;
      const isUncertifiedTest = v === 2;
      const skill = isUncertifiedTest ? 58 : 74 + ((rIdx * 7 + v * 11) % 24);
      const exp = isUncertifiedTest ? 1 : 2 + ((rIdx + v * 3) % 12);
      const salaryMult = isUncertifiedTest ? 0.72 : 0.92 + ((skill - 70) / 100);
      pool.push({
        candidateId: `cand_${country}_${role.id}_${v}_${seedTag}`,
        name:
          (role.id === 'pilot' || role.id === 'copilot') && !name.startsWith('Capt.')
            ? `F/O ${name}`
            : name,
        roleId: role.id,
        roleTitle: role.title,
        department: role.department,
        qualification: isUncertifiedTest
          ? 'Expired / Unverified Ground Simulator Permit Only'
          : `${role.requiredCredentialLabel} (${exp} yrs exp)`,
        licenseCode: isUncertifiedTest
          ? 'UNVERIFIED'
          : `${country === 'canada' ? 'TC' : 'NCAA'}-${role.id.slice(0, 3).toUpperCase()}-${1040 + rIdx * 73 + v * 19}`,
        qualified: !isUncertifiedTest,
        disqualifyReason: isUncertifiedTest
          ? `Lacks valid ${role.requiredCredentialLabel}. Cannot operate in this restricted role.`
          : undefined,
        skillRating: skill,
        weeklySalaryNGN: Math.round((role.weeklySalaryNGN * salaryMult) / 1000) * 1000,
        weeklySalaryCAD: Math.round(role.weeklySalaryCAD * salaryMult),
        experienceYears: exp,
      });
    }
  });

  return pool;
}

export interface CateringSupplySpec {
  id: CateringItemId;
  name: string;
  tierLabel: string;
  packUnits: number;
  packCostNGN: number;
  packCostCAD: number;
  unitQualityPoints: number;
  eligibleCabins: CabinClassId[];
  icon: string;
  description: string;
}

export const CATERING_SUPPLY_CATALOG: CateringSupplySpec[] = [
  {
    id: 'bottled_water',
    name: 'Chilled Bottled Water',
    tierLabel: 'Essential Hydration',
    packUnits: 120,
    packCostNGN: 24_000,
    packCostCAD: 45,
    unitQualityPoints: 6,
    eligibleCabins: ['economy', 'premium_economy', 'business', 'first_class'],
    icon: '💧',
    description: 'Essential hydration bottles for all passengers across short and long flights.',
  },
  {
    id: 'soft_drinks',
    name: 'Soft Drinks & Juices',
    tierLabel: 'Cabin Refreshment',
    packUnits: 100,
    packCostNGN: 55_000,
    packCostCAD: 95,
    unitQualityPoints: 10,
    eligibleCabins: ['economy', 'premium_economy', 'business', 'first_class'],
    icon: '🥤',
    description: 'Chilled sodas, Chapman citrus blends, and tropical fruit juices.',
  },
  {
    id: 'light_snacks',
    name: 'In-Flight Snacks & Nuts',
    tierLabel: 'Light Service',
    packUnits: 100,
    packCostNGN: 68_000,
    packCostCAD: 110,
    unitQualityPoints: 12,
    eligibleCabins: ['economy', 'premium_economy', 'business', 'first_class'],
    icon: '🥨',
    description: 'Plantain chips, roasted cashews, shortbread biscuits, and savory pretzels.',
  },
  {
    id: 'sandwiches',
    name: 'Artisan Sandwiches & Wraps',
    tierLabel: 'Bistro Box',
    packUnits: 60,
    packCostNGN: 135_000,
    packCostCAD: 210,
    unitQualityPoints: 16,
    eligibleCabins: ['economy', 'premium_economy', 'business', 'first_class'],
    icon: '🥪',
    description: 'Fresh club sandwiches, suya chicken wraps, and chilled bistro boxes.',
  },
  {
    id: 'standard_meals',
    name: 'Hot Standard Economy Meals',
    tierLabel: 'Hot Tray Meal',
    packUnits: 60,
    packCostNGN: 260_000,
    packCostCAD: 390,
    unitQualityPoints: 22,
    eligibleCabins: ['economy', 'premium_economy', 'business', 'first_class'],
    icon: '🍛',
    description: 'Hot smokey Jollof rice, grilled chicken, pasta, or roast maple chicken trays.',
  },
  {
    id: 'special_meals',
    name: 'Special Dietary & Halal/Vegan Meals',
    tierLabel: 'Tailored Dining',
    packUnits: 40,
    packCostNGN: 240_000,
    packCostCAD: 360,
    unitQualityPoints: 18,
    eligibleCabins: ['premium_economy', 'business', 'first_class'],
    icon: '🥗',
    description: 'Pre-prepared gluten-free, vegan, halal, and low-sodium gourmet trays.',
  },
  {
    id: 'vip_meals',
    name: 'Executive VIP & First Class Dining',
    tierLabel: '5-Star Sky Bistro',
    packUnits: 30,
    packCostNGN: 420_000,
    packCostCAD: 680,
    unitQualityPoints: 30,
    eligibleCabins: ['business', 'first_class'],
    icon: '🥂',
    description: 'Multi-course plated seafood, fillet steak, fine desserts, and sparkling non-alcoholic vintage.',
  },
];

export const CABIN_META: Record<
  CabinClassId,
  { label: string; multiplier: number; badgeColor: string; perks: string[] }
> = {
  economy: {
    label: 'Economy Class',
    multiplier: 1.0,
    badgeColor: '#38bdf8',
    perks: ['1 Checked Bag (23kg)', 'Standard Cabin Seat', 'Standard Refreshments'],
  },
  premium_economy: {
    label: 'Premium Economy',
    multiplier: 1.55,
    badgeColor: '#10b981',
    perks: ['2 Checked Bags', 'Extra Legroom + Priority Gate', 'Bistro Meal Service'],
  },
  business: {
    label: 'Business Class',
    multiplier: 2.75,
    badgeColor: '#f59e0b',
    perks: ['Lie-Flat Business Pod', 'Airport VIP Lounge', 'Chauffeur & Multi-Course Dining'],
  },
  first_class: {
    label: 'First Class Suite',
    multiplier: 4.5,
    badgeColor: '#e879f9',
    perks: ['Private Enclosed Sky Suite', 'Fast-Track Security & Lounge', '5-Star Sommelier Dining'],
  },
};

export interface NpcArchetypeSpec {
  archetype: NpcPassengerArchetype;
  shareWeight: number;
  preferredCabins: CabinClassId[];
  priceToleranceMult: number; // max fair price multiplier before balking
  reputationImportance: number;
  cateringImportance: number;
}

export const NPC_PASSENGER_ARCHETYPES: NpcArchetypeSpec[] = [
  { archetype: 'Business', shareWeight: 20, preferredCabins: ['business', 'premium_economy'], priceToleranceMult: 1.45, reputationImportance: 0.35, cateringImportance: 0.25 },
  { archetype: 'Tourist', shareWeight: 22, preferredCabins: ['economy', 'premium_economy'], priceToleranceMult: 1.2, reputationImportance: 0.25, cateringImportance: 0.25 },
  { archetype: 'Family', shareWeight: 18, preferredCabins: ['economy', 'premium_economy'], priceToleranceMult: 1.15, reputationImportance: 0.3, cateringImportance: 0.3 },
  { archetype: 'Student', shareWeight: 14, preferredCabins: ['economy'], priceToleranceMult: 1.0, reputationImportance: 0.15, cateringImportance: 0.1 },
  { archetype: 'Frequent', shareWeight: 12, preferredCabins: ['premium_economy', 'business'], priceToleranceMult: 1.3, reputationImportance: 0.4, cateringImportance: 0.25 },
  { archetype: 'Budget', shareWeight: 9, preferredCabins: ['economy'], priceToleranceMult: 0.92, reputationImportance: 0.1, cateringImportance: 0.05 },
  { archetype: 'Luxury', shareWeight: 5, preferredCabins: ['first_class', 'business'], priceToleranceMult: 1.85, reputationImportance: 0.45, cateringImportance: 0.45 },
];

export const NPC_PASSENGER_NAMES = [
  'Tunde Bakare', 'Chidinma Osei', 'Abdulrahman Bello', 'Iretioluwa Balogun',
  'Kofi Mensah', 'Zara Danjuma', 'Samuel Oladipo', 'Claire Desrosiers',
  'Liam MacKenzie', 'Priya Sharma', 'Obinna Nwachukwu', 'Adebayo Ogunlesi',
  'Hauwa Garba', 'David Chen', 'Sophia Tremblay', 'Nadia Al-Mansoor',
  'Olumide Coker', 'Simisola Williams', 'Daniel Okafor', 'Maya Patel',
];

export const DESTINATIONS_REGION_LIST: Array<{
  stateId: string;
  regionName: string;
  country: 'nigeria' | 'canada';
  city: string;
  iata: string;
  airportName: string;
  lat: number;
  lng: number;
}> = [
  ...Object.values(NIGERIA_STATE_COORDS).map((st) => ({
    stateId: st.id,
    regionName: st.name,
    country: 'nigeria' as const,
    city: st.id === 'fct' ? 'Abuja' : st.name,
    iata:
      st.id === 'lagos' ? 'LOS'
        : st.id === 'fct' ? 'ABV'
        : st.id === 'rivers' ? 'PHC'
        : st.id === 'kano' ? 'KAN'
        : st.id === 'enugu' ? 'ENU'
        : st.id === 'imo' ? 'QOW'
        : st.id === 'akwa_ibom' ? 'QUO'
        : st.id === 'cross_river' ? 'CBQ'
        : st.id === 'edo' ? 'BNI'
        : st.id === 'delta' ? 'QRW'
        : st.id === 'kaduna' ? 'KAD'
        : st.id === 'oyo' ? 'IBA'
        : st.id === 'plateau' ? 'JOS'
        : st.id === 'borno' ? 'MIU'
        : st.id === 'adamawa' ? 'YOL'
        : st.id === 'sokoto' ? 'SKO'
        : st.id.slice(0, 3).toUpperCase(),
    airportName: `${st.name} Regional Terminal`,
    lat: st.lat,
    lng: st.lng,
  })),
  {
    stateId: 'canada',
    regionName: 'Toronto / Ontario, Canada',
    country: 'canada',
    city: 'Toronto',
    iata: 'YYZ',
    airportName: 'Toronto Pearson Hub',
    lat: 43.6777,
    lng: -79.6248,
  },
];

export function calculateAviationDistanceKm(fromStateId: string, toStateId: string): {
  distanceKm: number;
  flightDurationMinutes: number;
  isInternational: boolean;
} {
  const from = DESTINATIONS_REGION_LIST.find((d) => d.stateId === fromStateId) || DESTINATIONS_REGION_LIST[0];
  const to = DESTINATIONS_REGION_LIST.find((d) => d.stateId === toStateId) || DESTINATIONS_REGION_LIST[1];
  const isInternational = from.country !== to.country;
  if (from.stateId === to.stateId && from.country === to.country) {
    // Intra-region short shuttle distance
    return { distanceKm: 120, flightDurationMinutes: 35, isInternational: false };
  }
  const R = 6371;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((from.lat * Math.PI) / 180) *
      Math.cos((to.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distKm = Math.max(110, Math.round(R * c));
  const avgCruiseKmh = isInternational ? 860 : 690;
  const mins = Math.max(30, Math.round((distKm / avgCruiseKmh) * 60 + 22));
  return { distanceKm: distKm, flightDurationMinutes: mins, isInternational };
}

export function computeSuggestedRoutePrices(distanceKm: number, isInternational: boolean): {
  cabinPricesNGN: Record<CabinClassId, number>;
  cabinPricesCAD: Record<CabinClassId, number>;
} {
  const econNGN = isInternational
    ? 1_650_000
    : Math.max(85_000, Math.round((78_000 + distanceKm * 185) / 5000) * 5000);
  const econCAD = isInternational
    ? 1_720
    : Math.max(110, Math.round(95 + distanceKm * 0.21));

  return {
    cabinPricesNGN: {
      economy: econNGN,
      premium_economy: Math.round((econNGN * 1.55) / 5000) * 5000,
      business: Math.round((econNGN * 2.75) / 5000) * 5000,
      first_class: Math.round((econNGN * 4.5) / 5000) * 5000,
    },
    cabinPricesCAD: {
      economy: econCAD,
      premium_economy: Math.round(econCAD * 1.55),
      business: Math.round(econCAD * 2.75),
      first_class: Math.round(econCAD * 4.5),
    },
  };
}
