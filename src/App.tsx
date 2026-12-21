/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Heart,
  Zap,
  Utensils,
  Smile,
  Coins,
  DollarSign,
  Globe,
  Plane,
  FileCheck,
  Briefcase,
  Home,
  RefreshCw,
  Volume2,
  VolumeX,
  Pause,
  Play,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Building,
  ShieldCheck,
  X,
  Send,
  Stethoscope,
  Compass,
  FileText,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Landmark,
  ArrowRightLeft,
  Skull,
  Scale,
  ShieldAlert,
  AlertOctagon,
  Map as MapIcon,
  HardDrive,
  Database,
  Save,
  Download,
  Upload,
  Check,
  Sparkles,
  RotateCcw,
  LogOut
} from 'lucide-react';
import { NigeriaMapVisualizer } from './components/NigeriaMapVisualizer';
import { LagosLifeMap } from './components/LagosLifeMap';
import { PropertyAsset, VehicleAsset, InvestmentAsset } from './types/game';
import { AVAILABLE_INVESTMENTS } from './data/assetsData';
import { calculateInterstateTrip } from './utils/travelPricing';
import { registerRealPlayerOnline } from './utils/multiplayerOnline';
import { NIGERIA_36_STATES_ALPHABETICAL } from './data/stateLocationsData';
import { CANADA_STATE_DATA } from './data/canadaLocations150';
import { normalizeStateId } from './utils/stateUtils';
import {
  saveGameState,
  loadSavedGame,
  clearSavedGame,
  exportSaveFile,
  importSaveFile,
  hasSavedGame,
} from './utils/saveGameManager';
import { SavedGameState } from './types/saveGame';
import {
  AuthPortal,
  UserProfile,
  getStoredSession,
  clearSession,
  saveSession,
  getStateById,
} from './components/AuthPortal';
import {
  DeviceOptimizationLoader,
  DeviceOptimizationProfile,
} from './components/DeviceOptimizationLoader';
import { ServerSyncLoader } from './components/ServerSyncLoader';
import { HomeScreen, AuthEntryMode } from './components/HomeScreen';
import { auth, db } from './firebase';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { isStrictOwnerIdentity } from './utils/authValidation';
import {
  claimPendingTransferInboxCredits,
  CloudGameSaveDoc,
  fetchGlobalBroadcastBlobUrl,
  GlobalBroadcastMeta,
  loadAuthenticatedCitizenSession,
  logoutFirebaseUser,
  subscribeToAuthState,
  syncGameSaveToCloud,
  syncProfileToCloud,
} from './services/firebaseAccountService';
import {
  fetchStreetEncountersState,
  resolveStreetEncounterServer,
  syncEconomyAccount,
} from './services/economyService';
import { realtimeClient } from './services/realtimeClient';
import {
  EncounterResolutionPayload,
  SharedWorldStreetEvent,
  StreetProgressionState,
} from './types/streetEncounters';
import {
  applyProgressionEffects,
  getDefaultStreetProgression,
  normalizeStreetProgression,
} from './utils/streetEncounterEngine';
import {
  OWNER_INITIAL_NGN_KOBO,
  OWNER_INITIAL_CAD_CENTS,
  addMinorUnits,
  computeFxCadToNgn,
  computeFxNgnToCad,
  majorToMinor,
  minorToMajorNumber,
  parseMinorString,
  subtractMinorUnits,
} from './utils/bigMoney';

/* =========================================================================
   1. RANDOM NIGERIAN SPAWN ENGINE: ALL 36 STATES + FCT
   ========================================================================= */

export type GeopoliticalZone =
  | 'South West'
  | 'South East'
  | 'South South'
  | 'North West'
  | 'North East'
  | 'North Central';

export interface NigeriaStateData {
  id: string;
  name: string;
  capital: string;
  zone: GeopoliticalZone;
  slogan: string;
  costMultiplier: number;
  delicacy: {
    name: string;
    desc: string;
    hunger: number;
    joy: number;
    cost: number;
  };
  jobMarket: {
    specialtyJob: string;
    desc: string;
    energy: number;
    earnMin: number;
    earnMax: number;
  };
}

export const ALL_36_NIGERIAN_STATES: NigeriaStateData[] = [
  {
    id: 'abia',
    name: 'Abia',
    capital: 'Umuahia / Aba',
    zone: 'South East',
    slogan: "God's Own State",
    costMultiplier: 1.0,
    delicacy: { name: 'Oha Soup & Akpu', desc: 'Aromatic oha leaves slow-cooked with stockfish & beef cuts', hunger: 35, joy: 18, cost: 2800 },
    jobMarket: { specialtyJob: 'Aba Garment & Shoe Manufacturing', desc: 'Craft bespoke leather loafers in Ariaria market clusters', energy: 18, earnMin: 15000, earnMax: 28000 },
  },
  {
    id: 'adamawa',
    name: 'Adamawa',
    capital: 'Yola',
    zone: 'North East',
    slogan: 'Land of Beauty',
    costMultiplier: 0.9,
    delicacy: { name: 'Tuwo Shinkafa & Miyan Kuka', desc: 'Baobab leaf soup with tender braised beef and soft rice swallow', hunger: 32, joy: 16, cost: 2200 },
    jobMarket: { specialtyJob: 'Cattle Ranching & Cotton Trade', desc: 'Manage grain supplies and cross-border pastoral logistics', energy: 20, earnMin: 13000, earnMax: 24000 },
  },
  {
    id: 'akwa_ibom',
    name: 'Akwa Ibom',
    capital: 'Uyo',
    zone: 'South South',
    slogan: 'Land of Promise',
    costMultiplier: 1.1,
    delicacy: { name: 'Afang Soup & Pounded Yam', desc: 'Wild afang leaf soup simmered with dried prawns and periwinkle', hunger: 42, joy: 24, cost: 3800 },
    jobMarket: { specialtyJob: 'Palm Oil Export & Maritime Logistics', desc: 'Supervise coastal palm extraction depots and barge supplies', energy: 19, earnMin: 18000, earnMax: 34000 },
  },
  {
    id: 'anambra',
    name: 'Anambra',
    capital: 'Awka / Onitsha',
    zone: 'South East',
    slogan: 'Light of the Nation',
    costMultiplier: 1.15,
    delicacy: { name: 'Onugbu (Bitterleaf) & Fufu', desc: 'Savory bitterleaf soup steeped with smoked catfish and fermented ogiri', hunger: 38, joy: 20, cost: 3200 },
    jobMarket: { specialtyJob: 'Onitsha Main Market Wholesale', desc: 'Broker massive container consignments of consumer electronics', energy: 22, earnMin: 22000, earnMax: 45000 },
  },
  {
    id: 'bauchi',
    name: 'Bauchi',
    capital: 'Bauchi',
    zone: 'North East',
    slogan: 'Pearl of Tourism',
    costMultiplier: 0.85,
    delicacy: { name: 'Masa & Miyan Taushe', desc: 'Golden fermented rice cakes with spiced pumpkin stew and lamb brisket', hunger: 30, joy: 17, cost: 2000 },
    jobMarket: { specialtyJob: 'Yankari Tourism & Sesame Depot', desc: 'Coordinate eco-safari tours and assemble sesame seed shipments', energy: 17, earnMin: 12000, earnMax: 23000 },
  },
  {
    id: 'bayelsa',
    name: 'Bayelsa',
    capital: 'Yenagoa',
    zone: 'South South',
    slogan: 'Glory of All Lands',
    costMultiplier: 1.05,
    delicacy: { name: 'Kikiyai & River Mangrove Fish', desc: 'Plantain potage with peppery fresh water mangrove fish', hunger: 36, joy: 20, cost: 3400 },
    jobMarket: { specialtyJob: 'Riverine Marine Speedboat Transport', desc: 'Pilot twin-outboard passenger speedboats along coastal creeks', energy: 20, earnMin: 17000, earnMax: 33000 },
  },
  {
    id: 'benue',
    name: 'Benue',
    capital: 'Makurdi',
    zone: 'North Central',
    slogan: 'Food Basket of the Nation',
    costMultiplier: 0.95,
    delicacy: { name: 'Pounded Yam & Egusi Soup', desc: 'Giant roasted yams pounded fluffy with goat meat melon seed sauce', hunger: 44, joy: 22, cost: 2600 },
    jobMarket: { specialtyJob: 'Zaki Biam Yam Tuber Aggregation', desc: 'Source trailer-loads of grade-A tubers for nationwide distribution', energy: 21, earnMin: 16000, earnMax: 30000 },
  },
  {
    id: 'borno',
    name: 'Borno',
    capital: 'Maiduguri',
    zone: 'North East',
    slogan: 'Home of Peace',
    costMultiplier: 0.9,
    delicacy: { name: 'Maiduguri Kilishi & Masa', desc: 'Spiced sun-dried beef wafers dusted in crushed kuli-kuli pepper', hunger: 35, joy: 24, cost: 2800 },
    jobMarket: { specialtyJob: 'Gum Arabic & Sahel Border Commerce', desc: 'Inspect premium acacia resin lots for international export brokers', energy: 19, earnMin: 14000, earnMax: 28000 },
  },
  {
    id: 'cross_river',
    name: 'Cross River',
    capital: 'Calabar',
    zone: 'South South',
    slogan: "The People's Paradise",
    costMultiplier: 1.1,
    delicacy: { name: 'Edikang Ikong & Yellow Garri', desc: 'Royal vegetable broth with waterleaf, snails, cow leg and dry fish', hunger: 42, joy: 26, cost: 3600 },
    jobMarket: { specialtyJob: 'Calabar Eco-Tourism & Cocoa Farming', desc: 'Guide rainforest excursions and process premium cocoa drying tables', energy: 18, earnMin: 16000, earnMax: 32000 },
  },
  {
    id: 'delta',
    name: 'Delta',
    capital: 'Asaba / Warri',
    zone: 'South South',
    slogan: 'The Big Heart',
    costMultiplier: 1.15,
    delicacy: { name: 'Banga Soup & Starch', desc: 'Fragrant palm fruit extract with beletiete spices and glossy yellow starch', hunger: 45, joy: 25, cost: 3800 },
    jobMarket: { specialtyJob: 'Warri Marine Rigging & Pipefitting', desc: 'Supply offshore industrial valves and marine mechanical fittings', energy: 22, earnMin: 22000, earnMax: 44000 },
  },
  {
    id: 'ebonyi',
    name: 'Ebonyi',
    capital: 'Abakaliki',
    zone: 'South East',
    slogan: 'Salt of the Nation',
    costMultiplier: 0.9,
    delicacy: { name: 'Ofe Nsala (White Soup) & Yam', desc: 'Spicy catfish broth thickened with boiled white yam paste', hunger: 37, joy: 21, cost: 2700 },
    jobMarket: { specialtyJob: 'Abakaliki Parboiled Rice Milling', desc: 'Operate de-stoning machines and package 50kg rice bags for retailers', energy: 20, earnMin: 14000, earnMax: 27000 },
  },
  {
    id: 'edo',
    name: 'Edo',
    capital: 'Benin City',
    zone: 'South South',
    slogan: 'Heartbeat of the Nation',
    costMultiplier: 1.05,
    delicacy: { name: 'Black Soup (Omobe) & Pounded Yam', desc: 'Medicinal ground herb soup with roasted cow meat from the ancient kingdom', hunger: 40, joy: 23, cost: 3200 },
    jobMarket: { specialtyJob: 'Bronze Casting & Industrial Starch', desc: 'Craft artistic bronze emblems and supervise industrial cassava tubers', energy: 19, earnMin: 16000, earnMax: 31000 },
  },
  {
    id: 'ekiti',
    name: 'Ekiti',
    capital: 'Ado-Ekiti',
    zone: 'South West',
    slogan: 'Land of Honour',
    costMultiplier: 0.9,
    delicacy: { name: 'Iyan Ekiti & Egusi Efo', desc: 'Velvety smooth pounded yam with melon seeds and bushmeat gravy', hunger: 40, joy: 21, cost: 2500 },
    jobMarket: { specialtyJob: 'Timber Logging & Cocoa Depot', desc: 'Measure mahogany timber logs and coordinate warehouse cocoa scales', energy: 20, earnMin: 13000, earnMax: 26000 },
  },
  {
    id: 'enugu',
    name: 'Enugu',
    capital: 'Enugu City',
    zone: 'South East',
    slogan: 'Coal City State',
    costMultiplier: 1.05,
    delicacy: { name: 'Okpa Di Oku & Spicy Abacha', desc: 'Steaming hot Bambara nut cake and shredded cassava salad with garden eggs', hunger: 36, joy: 24, cost: 2600 },
    jobMarket: { specialtyJob: 'Coal City Software Outsourcing', desc: 'Provide remote code services for Lagos fintech companies', energy: 19, earnMin: 18000, earnMax: 36000 },
  },
  {
    id: 'gombe',
    name: 'Gombe',
    capital: 'Gombe',
    zone: 'North East',
    slogan: 'Jewel in the Savannah',
    costMultiplier: 0.85,
    delicacy: { name: 'Dambun Shinkafa & Moringa', desc: 'Steamed crushed rice mixed with moringa, spices and dried minced meat', hunger: 33, joy: 16, cost: 2100 },
    jobMarket: { specialtyJob: 'Cotton Ginnery & Grain Warehousing', desc: 'Press cotton lint bales and manage regional sorghum silos', energy: 19, earnMin: 13000, earnMax: 24000 },
  },
  {
    id: 'imo',
    name: 'Imo',
    capital: 'Owerri',
    zone: 'South East',
    slogan: 'Eastern Heartland',
    costMultiplier: 1.15,
    delicacy: { name: 'Ofe Owerri with Stockfish & Snails', desc: 'Luxurious Igbo soup packed with fluted pumpkin, garden egg leaves and snail', hunger: 43, joy: 25, cost: 4000 },
    jobMarket: { specialtyJob: 'Hospitality & Luxury Real Estate', desc: 'Manage executive boutique hotels and broker prime residential plots', energy: 18, earnMin: 19000, earnMax: 38000 },
  },
  {
    id: 'jigawa',
    name: 'Jigawa',
    capital: 'Dutse',
    zone: 'North West',
    slogan: 'The New World',
    costMultiplier: 0.85,
    delicacy: { name: 'Tuwo Masara & Miyan Kubewa', desc: 'Corn meal swallow with sun-dried okra powder and braised meat', hunger: 31, joy: 15, cost: 1900 },
    jobMarket: { specialtyJob: 'Sweet Dates & Sesame Export Silos', desc: 'Pack desert dates in cartons for Middle East freight buyers', energy: 18, earnMin: 12000, earnMax: 22000 },
  },
  {
    id: 'kaduna',
    name: 'Kaduna',
    capital: 'Kaduna / Zaria',
    zone: 'North West',
    slogan: 'Centre of Learning',
    costMultiplier: 1.0,
    delicacy: { name: 'Tuwo Dawa & Miyan Zogale', desc: 'Nutritious guinea corn with fresh moringa soup and goat cuts', hunger: 34, joy: 18, cost: 2300 },
    jobMarket: { specialtyJob: 'Dry Port Rail Cargo & Textile Trade', desc: 'Coordinate container manifests arriving from Lagos sea ports', energy: 19, earnMin: 16000, earnMax: 32000 },
  },
  {
    id: 'kano',
    name: 'Kano',
    capital: 'Kano Municipal',
    zone: 'North West',
    slogan: 'Centre of Commerce',
    costMultiplier: 1.1,
    delicacy: { name: 'Tuwo Shinkafa & Dambu Nama', desc: 'Fluffy white rice swallow served with savory shredded seasoned dried beef', hunger: 36, joy: 22, cost: 2800 },
    jobMarket: { specialtyJob: 'Kurmi Market Wholesale Textiles & Leather', desc: 'Trade wholesale dyed fabrics and genuine goat leather hides', energy: 20, earnMin: 20000, earnMax: 42000 },
  },
  {
    id: 'katsina',
    name: 'Katsina',
    capital: 'Katsina',
    zone: 'North West',
    slogan: 'Home of Hospitality',
    costMultiplier: 0.85,
    delicacy: { name: 'Koko & Crispy Kosai', desc: 'Warm spiced millet porridge with crisp golden bean fritters', hunger: 28, joy: 16, cost: 1800 },
    jobMarket: { specialtyJob: 'Cross-Border Grain Clearing & Forwarding', desc: 'Broker bilateral border clearances for sorghum trailers', energy: 19, earnMin: 14000, earnMax: 26000 },
  },
  {
    id: 'kebbi',
    name: 'Kebbi',
    capital: 'Birnin Kebbi',
    zone: 'North West',
    slogan: 'Land of Equity',
    costMultiplier: 0.85,
    delicacy: { name: 'Tuwo & Miyan Karkashi', desc: 'Sorghum meal paired with restorative green herb draw soup', hunger: 32, joy: 15, cost: 2000 },
    jobMarket: { specialtyJob: 'Argungu Rice Paddies & Fish Hatchery', desc: 'Oversee mechanical harvesters in riverine rice fields', energy: 20, earnMin: 13000, earnMax: 26000 },
  },
  {
    id: 'kogi',
    name: 'Kogi',
    capital: 'Lokoja',
    zone: 'North Central',
    slogan: 'The Confluence State',
    costMultiplier: 0.95,
    delicacy: { name: 'Egusi Soup with Confluence Catfish', desc: 'Melon seed soup with huge fresh smoked fish from River Niger', hunger: 37, joy: 20, cost: 2700 },
    jobMarket: { specialtyJob: 'River Niger Cargo Barge Transfer', desc: 'Manage freight transfers at the confluence of Rivers Niger & Benue', energy: 19, earnMin: 15000, earnMax: 29000 },
  },
  {
    id: 'kwara',
    name: 'Kwara',
    capital: 'Ilorin',
    zone: 'North Central',
    slogan: 'State of Harmony',
    costMultiplier: 0.95,
    delicacy: { name: 'Fried Wara & Hot Amala', desc: 'Crispy fried local milk curds served with silky dark yam swallow', hunger: 35, joy: 20, cost: 2400 },
    jobMarket: { specialtyJob: 'Wara Curd Processing & Sobi Pottery', desc: 'Supply cheese curd wholesale to commercial restaurants', energy: 18, earnMin: 14000, earnMax: 27000 },
  },
  {
    id: 'lagos',
    name: 'Lagos',
    capital: 'Ikeja / Victoria Island',
    zone: 'South West',
    slogan: 'Centre of Excellence',
    costMultiplier: 1.5,
    delicacy: { name: 'Smokey Party Jollof & Asun', desc: 'Firewood party jollof with spicy charred goat meat and fried plantain', hunger: 46, joy: 30, cost: 5200 },
    jobMarket: { specialtyJob: 'Lekki Tech Unicorn / Brokerage', desc: 'Close digital software deals or broker luxury serviced flats in Ikoyi', energy: 24, earnMin: 28000, earnMax: 70000 },
  },
  {
    id: 'nasarawa',
    name: 'Nasarawa',
    capital: 'Lafia',
    zone: 'North Central',
    slogan: 'Home of Solid Minerals',
    costMultiplier: 0.9,
    delicacy: { name: 'Yam Porridge (Asaro) with Smoked Beef', desc: 'Slow-simmered yam chunks in red oil, crushed crayfish and tomatoes', hunger: 36, joy: 18, cost: 2300 },
    jobMarket: { specialtyJob: 'Tourmaline Gemstone & Mineral Quarry', desc: 'Inspect raw quartz and semi-precious mineral crystals', energy: 21, earnMin: 15000, earnMax: 32000 },
  },
  {
    id: 'niger',
    name: 'Niger',
    capital: 'Minna',
    zone: 'North Central',
    slogan: 'The Power State',
    costMultiplier: 0.9,
    delicacy: { name: 'Tuwo Masara & Miyan Taushe', desc: 'Maize meal with roasted pumpkin sauce and grilled river fish', hunger: 34, joy: 17, cost: 2100 },
    jobMarket: { specialtyJob: 'Kainji Dam Electrical Logistics & Shea Trade', desc: 'Package unrefined organic shea butter blocks for cosmetic export', energy: 19, earnMin: 14000, earnMax: 27000 },
  },
  {
    id: 'ogun',
    name: 'Ogun',
    capital: 'Abeokuta',
    zone: 'South West',
    slogan: 'Gateway State',
    costMultiplier: 1.1,
    delicacy: { name: 'Lafun (White Amala) & Gbegiri', desc: 'Cassava swallow paired with yellow bean soup and peppery stew', hunger: 38, joy: 20, cost: 2600 },
    jobMarket: { specialtyJob: 'Adire Indigo Tie-Dye Workshop', desc: 'Stamp and dye traditional adire fabrics under Olumo Rock', energy: 18, earnMin: 16000, earnMax: 32000 },
  },
  {
    id: 'ondo',
    name: 'Ondo',
    capital: 'Akure',
    zone: 'South West',
    slogan: 'Sunshine State',
    costMultiplier: 1.0,
    delicacy: { name: 'Pupuru & Marugbo Herbal Soup', desc: 'Smoked cassava dough with therapeutic 44-leaf aromatic soup', hunger: 39, joy: 22, cost: 2700 },
    jobMarket: { specialtyJob: 'Cocoa Plantation Export Depot', desc: 'Grade fermented cocoa beans on drying beds for shipping lines', energy: 20, earnMin: 15000, earnMax: 30000 },
  },
  {
    id: 'osun',
    name: 'Osun',
    capital: 'Osogbo',
    zone: 'South West',
    slogan: 'Land of Virtue',
    costMultiplier: 0.95,
    delicacy: { name: 'Amala Lafun & Gbegiri with Ewedu', desc: 'Silky smooth abula combo with goat meat chunks from local bukas', hunger: 37, joy: 21, cost: 2400 },
    jobMarket: { specialtyJob: 'Osogbo Sacred Woodcarving & Art Studio', desc: 'Carve ceremonial African hardwoods for gallery collectors', energy: 19, earnMin: 14000, earnMax: 28000 },
  },
  {
    id: 'oyo',
    name: 'Oyo',
    capital: 'Ibadan',
    zone: 'South West',
    slogan: 'Pace Setter State',
    costMultiplier: 1.1,
    delicacy: { name: 'Amala Dudu, Ewedu & Gbegiri (Abula)', desc: 'Iconic dark yam flour with slippery ewedu, fiery gbegiri and cow stripe', hunger: 43, joy: 27, cost: 2900 },
    jobMarket: { specialtyJob: 'Bodija Market Foodstuff Fleet Dispatch', desc: 'Coordinate 18-wheeler trailer dispatches of grains and tubers', energy: 20, earnMin: 18000, earnMax: 36000 },
  },
  {
    id: 'plateau',
    name: 'Plateau',
    capital: 'Jos',
    zone: 'North Central',
    slogan: 'Home of Peace and Tourism',
    costMultiplier: 1.0,
    delicacy: { name: 'Gwote & Irish Potato Stew', desc: 'Warm fonio cereal porridge with garden vegetables, brisket & chili', hunger: 38, joy: 24, cost: 2500 },
    jobMarket: { specialtyJob: 'Temperate Strawberry & Cold-Chain Crops', desc: 'Pack fresh strawberries and crisp cabbages for chilled airfreight', energy: 18, earnMin: 15000, earnMax: 31000 },
  },
  {
    id: 'rivers',
    name: 'Rivers',
    capital: 'Port Harcourt',
    zone: 'South South',
    slogan: 'Treasure Base of the Nation',
    costMultiplier: 1.4,
    delicacy: { name: 'PH Bole & Roasted Fish with Sauce', desc: 'Sweet charcoal-roasted plantain with giant croaker fish and pepper sauce', hunger: 45, joy: 28, cost: 4500 },
    jobMarket: { specialtyJob: 'Oilfield Engineering Subcontractor', desc: 'Service offshore petroleum valves and maritime welding contracts', energy: 22, earnMin: 25000, earnMax: 55000 },
  },
  {
    id: 'sokoto',
    name: 'Sokoto',
    capital: 'Sokoto',
    zone: 'North West',
    slogan: 'Seat of the Caliphate',
    costMultiplier: 0.9,
    delicacy: { name: 'Tuwo Shinkafa & Miya Zogale', desc: 'Moringa leaf soup cooked with crushed peanut paste and beef cuts', hunger: 33, joy: 17, cost: 2100 },
    jobMarket: { specialtyJob: 'Red Sokoto Moroccan Goat Leather Export', desc: 'Supply supple red goat leather to luxury tanneries', energy: 19, earnMin: 15000, earnMax: 29000 },
  },
  {
    id: 'taraba',
    name: 'Taraba',
    capital: 'Jalingo',
    zone: 'North East',
    slogan: "Nature's Gift to the Nation",
    costMultiplier: 0.85,
    delicacy: { name: 'Miyan Geda (Groundnut Soup) & Tuwo', desc: 'Creamy roasted peanut soup with spinach and smoked catfish', hunger: 37, joy: 19, cost: 2300 },
    jobMarket: { specialtyJob: 'Mambilla Highland Tea Estate Operations', desc: 'Grade orthodox black tea leaves on misty plateaus', energy: 19, earnMin: 14000, earnMax: 27000 },
  },
  {
    id: 'yobe',
    name: 'Yobe',
    capital: 'Damaturu',
    zone: 'North East',
    slogan: 'Pride of the Sahel',
    costMultiplier: 0.85,
    delicacy: { name: 'Tuwo Dawa & Miyan Karkashi', desc: 'Steamed sorghum swallow with thick mucilaginous herb sauce', hunger: 32, joy: 15, cost: 1900 },
    jobMarket: { specialtyJob: 'Potiskum Cattle Market Livestock Broker', desc: 'Broker prize bulls and desert camels at cattle exchange', energy: 20, earnMin: 15000, earnMax: 28000 },
  },
  {
    id: 'zamfara',
    name: 'Zamfara',
    capital: 'Gusau',
    zone: 'North West',
    slogan: 'Farming is Our Pride',
    costMultiplier: 0.85,
    delicacy: { name: 'Tuwo Masara & Miyan Taushe', desc: 'Traditional staple with roasted squash and slow-braised lamb cuts', hunger: 33, joy: 16, cost: 2000 },
    jobMarket: { specialtyJob: 'Artisanal Gold Prospecting & Cotton Lint', desc: 'Pan alluvial gold dust and bundle raw white cotton lint', energy: 21, earnMin: 15000, earnMax: 30000 },
  },
  {
    id: 'fct',
    name: 'FCT Abuja',
    capital: 'Maitama / Garki',
    zone: 'North Central',
    slogan: 'Centre of Unity',
    costMultiplier: 1.45,
    delicacy: { name: 'Maitama Suya Platter & Shawarma', desc: 'Sizzling prime sirloin beef with yaji spice, onions, and flatbread', hunger: 42, joy: 29, cost: 4800 },
    jobMarket: { specialtyJob: 'Federal Procurement & Policy Advisory', desc: 'Prepare compliance tenders for federal ministries in Central Area', energy: 22, earnMin: 26000, earnMax: 60000 },
  },
];

/* =========================================================================
   2. DESTINATION COUNTRIES & GLOBAL DATA
   ========================================================================= */

export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR' | 'CAD';

export type LegalStatus =
  | 'CITIZEN_NIGERIA'
  | 'LEGAL_RESIDENT'
  | 'UNDOCUMENTED'
  | 'LEGALIZED_PERMANENT_RESIDENT';

export interface ForeignJob {
  id: string;
  title: string;
  hourlyWage: number;
  currency: CurrencyCode;
  currencySymbol: string;
  energyCost: number;
  hungerCost: number;
  reqSkill?: string;
  desc: string;
}

export interface CashInHandJob {
  id: string;
  countryId: string;
  title: string;
  hourlyWage: number;
  currency: CurrencyCode;
  currencySymbol: string;
  energyCost: number;
  hungerCost: number;
  raidRisk: number; // 0.08 - 0.14
  desc: string;
}

export interface CountryData {
  id: string;
  name: string;
  flag: string;
  city: string;
  currency: CurrencyCode;
  currencySymbol: string;
  visaName: string;
  visaFeeUSD: number;
  proofOfFundsNGN: number;
  flightTicketUSD: number;
  delicacy: {
    name: string;
    desc: string;
    hunger: number;
    joy: number;
    costForeign: number;
  };
  foreignJobs: ForeignJob[];
  cashJobs: CashInHandJob[];
  rejectionReasons: string[];
  interviewQuestions: {
    prompt: string;
    choices: { text: string; score: number }[];
  }[];
}

export const DESTINATION_COUNTRIES: CountryData[] = [
  {
    id: 'canada',
    name: 'Canada',
    flag: '🇨🇦',
    city: 'Toronto',
    currency: 'CAD',
    currencySymbol: 'C$',
    visaName: 'Canada Visa & Nigerian Passport',
    visaFeeUSD: 150,
    proofOfFundsNGN: 2500000,
    flightTicketUSD: 1150,
    delicacy: { name: 'Poutine with Quebec Curds & Maple Bacon', desc: 'Golden hot fries drenched in savory brown gravy & squeaky curds', hunger: 44, joy: 28, costForeign: 18 },
    foreignJobs: [
      { id: 'ca_uber', title: 'Toronto Rideshare & Uber Driver', hourlyWage: 26, currency: 'CAD', currencySymbol: 'C$', energyCost: 18, hungerCost: 12, desc: 'Drive snow-cleared downtown avenues and ferry commuters to Union Station.' },
      { id: 'ca_logistics', title: 'Ontario Cold-Chain Coordinator', hourlyWage: 32, currency: 'CAD', currencySymbol: 'C$', energyCost: 19, hungerCost: 14, desc: 'Manage temperature-controlled vaccine and grocery fleet manifests.' },
      { id: 'ca_cloud', title: 'Cloud Solutions Architect', hourlyWage: 75, currency: 'CAD', currencySymbol: 'C$', energyCost: 18, hungerCost: 10, reqSkill: 'coding_cert', desc: 'Deploy fault-tolerant Kubernetes clusters for Bay Street banking clients.' },
    ],
    cashJobs: [
      { id: 'ca_cash_snow', countryId: 'canada', title: 'Cash Snow Shoveling & Moving', hourlyWage: 15, currency: 'CAD', currencySymbol: 'C$', energyCost: 22, hungerCost: 15, raidRisk: 0.09, desc: 'Clear driveways in freezing sub-zero weather for direct cash tips.' },
      { id: 'ca_cash_sort', countryId: 'canada', title: 'Off-the-Books Vegetable Packer', hourlyWage: 13, currency: 'CAD', currencySymbol: 'C$', energyCost: 18, hungerCost: 13, raidRisk: 0.11, desc: 'Crate potatoes and carrots in unheated food terminal warehouses.' },
    ],
    rejectionReasons: [
      'IRCC Section 216(1): Complete all application fields accurately.',
      'Proof of settlement funds must cover application fee.',
    ],
    interviewQuestions: [
      {
        prompt: 'How do you satisfy IRCC settlement funds criteria for living in Ontario?',
        choices: [
          { text: 'Personal funds unencumbered by liens, held in my personal commercial bank.', score: 40 },
          { text: 'Informal loans taken with 50% weekly interest from neighbourhood lenders.', score: -60 },
          { text: 'Certified bank manager letter and audited financial portfolio.', score: 35 },
        ],
      },
      {
        prompt: 'Why choose Canada specifically over educational and career options in Nigeria?',
        choices: [
          { text: 'To gain advanced specialization in critical STEM sectors and global business.', score: 35 },
          { text: 'Anywhere outside Nigeria is fine, I just took the easiest option.', score: -40 },
          { text: 'Canada has world-class post-graduate research laboratories in my field.', score: 30 },
        ],
      },
    ],
  },
];

/* =========================================================================
   3. UNOFFICIAL ROUTES (CANADA ONLY)
   ========================================================================= */

export interface UnofficialRoute {
  id: string;
  destinationCountryId: string;
  name: string;
  pathway: string;
  agentFeeNGN: number;
  failureRate: number;
  dangerDescription: string;
  possibleDisasters: {
    title: string;
    narrative: string;
    healthDrop: number;
    energyDrop: number;
  }[];
}

export const UNOFFICIAL_SMUGGLING_ROUTES: UnofficialRoute[] = [
  {
    id: 'route_canada_snow',
    destinationCountryId: 'canada',
    name: 'Northern Border Winter Forest Crossing',
    pathway: 'Transit Flight → Northern Rural Post → Unpatrolled Quebec Snow Trail Trek → Montreal / Toronto',
    agentFeeNGN: 4800000,
    failureRate: 0.60,
    dangerDescription: 'Severe frostbite, disorientation in deep Canadian winter blizzards, RCMP thermal imaging patrols.',
    possibleDisasters: [
      { title: 'Severe Frostbite in Snowdrift', narrative: 'You lost your path in a blinding blizzard at -22°C. Forest rangers found you semi-conscious with frostbitten fingers and transported you to hospital.', healthDrop: 55, energyDrop: 65 },
      { title: 'RCMP Thermal Drone Interception', narrative: 'Thermal cameras spotted foot tracks in the snow within 500 meters of the border fence. You were intercepted and refused entry.', healthDrop: 35, energyDrop: 45 },
    ],
  },
];

/* =========================================================================
   4. NIGERIAN REAL ESTATE & LAND ASSETS FOR REMITTANCE
   ========================================================================= */

export interface NigerianLandAsset {
  id: string;
  title: string;
  location: string;
  costNGN: number;
  passiveYieldPerDayNGN: number;
  desc: string;
}

export const NIGERIAN_LAND_ASSETS: NigerianLandAsset[] = [
  {
    id: 'ibadan_plot',
    title: 'Moniya / Ido Commercial Plot (Ibadan)',
    location: 'Ibadan, Oyo State',
    costNGN: 1800000,
    passiveYieldPerDayNGN: 4500,
    desc: 'Rapidly appreciating 600sqm dry plot close to the Lagos-Ibadan railway terminal. Generates steady agricultural lease yields.',
  },
  {
    id: 'enugu_plot',
    title: 'Centenary City Estate Plot (Enugu)',
    location: 'Enugu City, Enugu State',
    costNGN: 4500000,
    passiveYieldPerDayNGN: 12000,
    desc: 'Prime gated development plot on the rolling hills of Coal City. Appreciates steadily with capital infrastructure growth.',
  },
  {
    id: 'lekki_plot',
    title: 'Prime Lekki Coastal Corridor Plot (Lagos)',
    location: 'Lekki Phase 1 / Epe, Lagos',
    costNGN: 14000000,
    passiveYieldPerDayNGN: 45000,
    desc: 'Commercial dry land along the booming coastal highway corridor. Leased out to logistics operators for solid daily returns.',
  },
  {
    id: 'duplex_block',
    title: '4-Unit Residential Apartment Block (Abuja)',
    location: 'Guzape / Garki, FCT Abuja',
    costNGN: 32000000,
    passiveYieldPerDayNGN: 110000,
    desc: 'Fully tenanted luxury residential block generating passive monthly executive rent directly into your FirstBank account.',
  },
];

/* =========================================================================
   5. LOCAL NIGERIAN CAREERS & SKILL COURSES
   ========================================================================= */

export interface LocalHustleJob {
  id: string;
  title: string;
  category: 'Street & Retail' | 'Civil & Enterprise' | 'Digital & Tech';
  earnMin: number;
  earnMax: number;
  energyCost: number;
  hungerCost: number;
  reqSkill?: string;
  reqDegree?: boolean;
  tieBonus: number;
  desc: string;
}

export const LOCAL_NIGERIAN_JOBS: LocalHustleJob[] = [
  {
    id: 'pos_attendant',
    title: 'POS Terminal Cash-Out & Agent Banking',
    category: 'Street & Retail',
    earnMin: 6500,
    earnMax: 13000,
    energyCost: 12,
    hungerCost: 8,
    tieBonus: 5,
    desc: 'Run a busy agent banking kiosk. Provide instant cash withdrawals and utility bill payments.',
  },
  {
    id: 'okada_hustle',
    title: 'Okada & Commercial Dispatch Riding',
    category: 'Street & Retail',
    earnMin: 12000,
    earnMax: 26000,
    energyCost: 20,
    hungerCost: 15,
    tieBonus: 8,
    desc: 'Beat notorious city gridlocks on two wheels delivering packages and ferrying passengers.',
  },
  {
    id: 'civil_servant',
    title: 'State Civil Service Executive Officer',
    category: 'Civil & Enterprise',
    earnMin: 40000,
    earnMax: 75000,
    energyCost: 16,
    hungerCost: 10,
    reqDegree: true,
    tieBonus: 35,
    desc: 'Process ministry paperwork, attend departmental hearings, and earn steady pensionable pay.',
  },
  {
    id: 'tech_freelancer',
    title: 'Remote Software Engineer / Web Dev',
    category: 'Digital & Tech',
    earnMin: 90000,
    earnMax: 240000,
    energyCost: 20,
    hungerCost: 12,
    reqSkill: 'coding_cert',
    tieBonus: 25,
    desc: 'Build full-stack React and Node applications for overseas clients with inverter power humming.',
  },
];

export interface SkillTrainingCourse {
  id: string;
  title: string;
  cost: number;
  energyReq: number;
  benefit: string;
  desc: string;
}

export const SKILL_COURSES: SkillTrainingCourse[] = [
  {
    id: 'coding_cert',
    title: 'Full-Stack Software Engineering Bootcamp',
    cost: 160000,
    energyReq: 35,
    benefit: 'Unlocks Tech Freelancer (₦90k-₦240k) & Global Tech Engineer roles (£65/hr, $85/hr)',
    desc: 'Master React, TypeScript, cloud deployments, and system architecture with real-world projects.',
  },
  {
    id: 'degree',
    title: 'B.Sc University Degree & NYSC Discharge',
    cost: 500000,
    energyReq: 40,
    benefit: 'Unlocks Civil Service Officer & +20% Embassy Visa Approval',
    desc: 'Complete accredited four-year university program and national service year.',
  },
  {
    id: 'ielts_exam',
    title: 'IELTS Academic & Language Test Coaching',
    cost: 180000,
    energyReq: 20,
    benefit: '+15% IRCC Express Entry Approval for Canada',
    desc: 'Score Band 8.5 on British Council test to satisfy Canadian immigration points.',
  },
];

/* =========================================================================
   6. WEB AUDIO SYNTHESIZER
   ========================================================================= */

function playSynth(type: 'coin' | 'alert' | 'stamp' | 'plane' | 'eat' | 'siren' | 'generator') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'coin') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else if (type === 'stamp') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'plane') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.4);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } else if (type === 'eat') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(350, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === 'alert') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.setValueAtTime(240, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else if (type === 'siren') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.2);
      osc.frequency.linearRampToValueAtTime(600, ctx.currentTime + 0.4);
      osc.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.6);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.7);
    } else if (type === 'generator') {
      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      oscMain.type = 'sawtooth';
      oscSub.type = 'triangle';
      oscMain.frequency.setValueAtTime(52, ctx.currentTime);
      oscMain.frequency.linearRampToValueAtTime(68, ctx.currentTime + 0.25);
      oscSub.frequency.setValueAtTime(104, ctx.currentTime);
      oscSub.frequency.linearRampToValueAtTime(132, ctx.currentTime + 0.25);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.58);
      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      oscMain.start();
      oscSub.start();
      oscMain.stop(ctx.currentTime + 0.58);
      oscSub.stop(ctx.currentTime + 0.58);
    }
  } catch {
    // Ignore audio permission errors
  }
}

/* =========================================================================
   7. TYPES & INTERFACES FOR STATE
   ========================================================================= */

export interface VisaDoc {
  countryId: string;
  status: 'NONE' | 'APPROVED' | 'REJECTED';
  expiryDay?: number;
  rejectionNotice?: string;
}

export interface TerminalEvent {
  id: string;
  timestamp: string;
  category:
    | 'finance'
    | 'travel'
    | 'health'
    | 'career'
    | 'immigration'
    | 'remittance'
    | 'deportation'
    | 'lifestyle'
    | 'save';
  text: string;
}

export interface MultiWallet {
  NGN: number;
  USD: number;
  GBP: number;
  EUR: number;
  CAD: number;
}

export interface ForexRates {
  USD: number;
  GBP: number;
  EUR: number;
  CAD: number;
}

/* =========================================================================
   8. MAIN COMPONENT: NAIJA LIFE ENGINE WITH HIGH-RISK PATHWAYS
   ========================================================================= */

const MINOR_DIGITS_RE = /^-?\d+$/;

function isStrictOwnerProfile(profile?: UserProfile | null): boolean {
  if (!profile) return false;
  const authEmail =
    profile.email ||
    profile.gmail ||
    (auth.currentUser && auth.currentUser.uid === profile.uid && auth.currentUser.emailVerified
      ? auth.currentUser.email || ''
      : '');
  return Boolean(
    profile.isOwner === true &&
      profile.role === 'owner' &&
      profile.isVerified === true &&
      isStrictOwnerIdentity({
        email: authEmail,
        emailVerified: profile.isVerified,
        username: profile.username,
      })
  );
}

/**
 * Ensures `ngnKobo` / `cadCents` are initialized ONCE on first hydration without
 * ever overwriting real accumulated spending, transfers, or FX conversions.
 */
function ensureProfileWithMinorUnits(profile: UserProfile): UserProfile {
  const isOwner = isStrictOwnerProfile(profile);
  const rawNgn = typeof profile.ngnKobo === 'string' && MINOR_DIGITS_RE.test(profile.ngnKobo.trim()) ? profile.ngnKobo.trim() : null;
  const rawCad = typeof profile.cadCents === 'string' && MINOR_DIGITS_RE.test(profile.cadCents.trim()) ? profile.cadCents.trim() : null;
  const hasSavNgn = typeof profile.savingsNgnKobo === 'string' && MINOR_DIGITS_RE.test(profile.savingsNgnKobo.trim());
  const hasSavCad = typeof profile.savingsCadCents === 'string' && MINOR_DIGITS_RE.test(profile.savingsCadCents.trim());

  const ngnKobo =
    rawNgn !== null && (!isOwner || BigInt(rawNgn) > 0n)
      ? rawNgn
      : isOwner
      ? OWNER_INITIAL_NGN_KOBO
      : majorToMinor((profile.cashNaira || 0) + (profile.bankNaira || 0)).toString();

  const cadCents =
    rawCad !== null && (!isOwner || BigInt(rawCad) > 0n)
      ? rawCad
      : isOwner
      ? OWNER_INITIAL_CAD_CENTS
      : majorToMinor(profile.bankCAD || 0).toString();

  const savingsNgnKobo = hasSavNgn
    ? profile.savingsNgnKobo!.trim()
    : majorToMinor(profile.savingsBalanceNGN || 0).toString();

  const savingsCadCents = hasSavCad
    ? profile.savingsCadCents!.trim()
    : majorToMinor(profile.savingsCAD || 0).toString();

  return {
    ...profile,
    ngnKobo,
    cadCents,
    savingsNgnKobo,
    savingsCadCents,
    bankNaira: minorToMajorNumber(ngnKobo),
    cashNaira: 0,
    bankCAD: minorToMajorNumber(cadCents),
    savingsBalanceNGN: minorToMajorNumber(savingsNgnKobo),
    savingsCAD: minorToMajorNumber(savingsCadCents),
    cashUSD: isOwner ? (profile.cashUSD ?? 1000000000) : (profile.cashUSD ?? 0),
    cashGBP: isOwner ? (profile.cashGBP ?? 1000000000) : (profile.cashGBP ?? 0),
    cashEUR: isOwner ? (profile.cashEUR ?? 1000000000) : (profile.cashEUR ?? 0),
  };
}

function resolveFullStateData(stateId: string | undefined | null, fallbackState?: any): any {
  const cleanId = normalizeStateId(stateId);
  if (cleanId === 'canada') {
    return CANADA_STATE_DATA;
  }
  const fullState =
    NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === cleanId) ||
    NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === 'lagos') ||
    NIGERIA_36_STATES_ALPHABETICAL[0];
  const legacyMatch =
    ALL_36_NIGERIAN_STATES.find((s) => normalizeStateId(s.id) === cleanId) ||
    fallbackState ||
    ALL_36_NIGERIAN_STATES[0];
  return {
    ...legacyMatch,
    ...fullState,
    id: fullState?.id || cleanId || 'lagos',
    locations: fullState?.locations || [],
  };
}

export default function App() {
  // Navigation Tabs: Map & Travel, Home, Careers, Immigration, Forex, Airport
  const [activeTab, setActiveTab] = useState<'map' | 'home' | 'career' | 'immigration' | 'forex' | 'airport'>('map');

  // Immigration Sub-Tab: Official vs Unofficial
  const [immigrationSubTab, setImmigrationSubTab] = useState<'official' | 'unofficial'>('official');

  // User Authentication Session State (Restored via Firebase Auth persistence when Remember Me is enabled)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isRestoringAuth, setIsRestoringAuth] = useState<boolean>(true);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [pendingGoogleCompletionEmail, setPendingGoogleCompletionEmail] = useState<string | null>(null);
  const [suspendedNoticeReason, setSuspendedNoticeReason] = useState<string | null>(null);

  // Device hardware profile & optimization state (unskippable authentic scan before login)
  const [deviceOptimizationProfile, setDeviceOptimizationProfile] = useState<DeviceOptimizationProfile | null>(null);
  // Special animated server sync state
  const [isServerSyncCompleted, setIsServerSyncCompleted] = useState<boolean>(false);

  // Cloud Save Sync & Conflict Handling State
  const cloudSaveVersionRef = useRef<number>(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'conflict' | 'offline'>('synced');
  const [saveConflictData, setSaveConflictData] = useState<CloudGameSaveDoc | null>(null);

  // Storage, Save & Load State
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [showWelcomeBackModal, setShowWelcomeBackModal] = useState(false);
  const [savedGamePreview, setSavedGamePreview] = useState<SavedGameState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');
  const [nepaPopup, setNepaPopup] = useState<{
    message: string;
    subMessage: string;
    hasSolar: boolean;
    variant?: 'outage' | 'restored' | 'backup' | 'bill';
  } | null>(null);
  const nepaPopupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [streetProgression, setStreetProgression] = useState<StreetProgressionState>(() =>
    getDefaultStreetProgression()
  );
  const [sharedStreetEvent, setSharedStreetEvent] = useState<SharedWorldStreetEvent | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showNepaPopup = useCallback(
    (popup: {
      message: string;
      subMessage: string;
      hasSolar: boolean;
      variant?: 'outage' | 'restored' | 'backup' | 'bill';
    }) => {
      if (nepaPopupTimerRef.current) clearTimeout(nepaPopupTimerRef.current);
      setNepaPopup(popup);
      nepaPopupTimerRef.current = setTimeout(() => {
        setNepaPopup(null);
      }, 5500);
    },
    []
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4000);
  }, []);

  // One-time purge of legacy & stale local game progress (preserves Firebase Auth session)
  useEffect(() => {
    try {
      localStorage.removeItem('naija_life_savegame_v1');
      localStorage.removeItem('naija_life_users');
      if (!localStorage.getItem('naija_life_local_wipe_v3')) {
        const keysToClear = [
          'naija_life_bet_slips',
          'naija_life_active_sickness',
          'naija_life_course_progress_v3',
          'naija_life_biz_accrued_profit',
          'naija_life_community_feedback_v1',
          'naija_life_snap_session',
        ];
        keysToClear.forEach((k) => localStorage.removeItem(k));
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('snap_friends_') || k.startsWith('snap_reqs_') || k.startsWith('snap_messages_'))) {
            localStorage.removeItem(k);
          }
        }
        localStorage.setItem('naija_life_local_wipe_v3', String(Date.now()));
      }
    } catch {
      // ignore
    }
  }, []);

  // Owner Broadcast Radio Player (Synchronized across all servers & players)
  const broadcastAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioSrcRef = useRef<string>('');
  const currentBroadcastTrackIdRef = useRef<string>('');
  const broadcastObjectUrlRef = useRef<string>('');
  const lastGlobalCounterRef = useRef<number | null>(null);
  const lastCloudSyncDigestRef = useRef<string>('');
  const lastCloudSyncAtRef = useRef<number>(0);
  const lastStatusCheckAtRef = useRef<number>(0);
  const [isMusicMuted, setIsMusicMuted] = useState<boolean>(false);
  const [isBroadcastPlaying, setIsBroadcastPlaying] = useState<boolean>(false);
  const [activeBroadcastTitle, setActiveBroadcastTitle] = useState<string>('');
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState<boolean>(false);

  const applyBroadcastSource = useCallback(
    (srcUrl: string, trackId: string, title?: string, isBlobUrl = false) => {
      const audio = broadcastAudioRef.current;
      if (!audio || !srcUrl) return;

      if (broadcastObjectUrlRef.current && broadcastObjectUrlRef.current !== srcUrl) {
        try {
          URL.revokeObjectURL(broadcastObjectUrlRef.current);
        } catch {}
        broadcastObjectUrlRef.current = '';
      }
      if (isBlobUrl) {
        broadcastObjectUrlRef.current = srcUrl;
      }

      if (currentAudioSrcRef.current !== srcUrl || currentBroadcastTrackIdRef.current !== trackId) {
        currentAudioSrcRef.current = srcUrl;
        currentBroadcastTrackIdRef.current = trackId;
        if (title) setActiveBroadcastTitle(title);
        audio.src = srcUrl;
        audio.loop = true;
        audio.load();
      }

      if (!isMusicMuted) {
        audio
          .play()
          .then(() => {
            setIsBroadcastPlaying(true);
            setNeedsAudioUnlock(false);
          })
          .catch(() => {
            setNeedsAudioUnlock(true);
          });
      }
    },
    [isMusicMuted]
  );

  const stopBroadcastPlayback = useCallback(() => {
    const audio = broadcastAudioRef.current;
    currentAudioSrcRef.current = '';
    currentBroadcastTrackIdRef.current = '';
    setActiveBroadcastTitle('');
    setNeedsAudioUnlock(false);
    setIsBroadcastPlaying(false);
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (broadcastObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(broadcastObjectUrlRef.current);
      } catch {}
      broadcastObjectUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    const audio = broadcastAudioRef.current;
    if (audio) {
      audio.loop = true;
      audio.onended = () => {
        audio.currentTime = 0;
        if (!isMusicMuted && currentAudioSrcRef.current) {
          audio.play().catch(() => {
            audio.load();
            audio.play().catch(() => {});
          });
        }
      };
      audio.onerror = () => {
        if (!isMusicMuted && currentAudioSrcRef.current && !currentAudioSrcRef.current.startsWith('blob:')) {
          setTimeout(() => {
            if (audio && currentAudioSrcRef.current && !isMusicMuted) {
              audio.src = currentAudioSrcRef.current;
              audio.load();
              audio.play().catch(() => {});
            }
          }, 800);
        }
      };
    }
  }, [isMusicMuted]);

  // Keep audio playing indefinitely on user interaction if browser suspended autoplay
  useEffect(() => {
    const resumeAudioIfIdle = () => {
      const audio = broadcastAudioRef.current;
      if (audio && currentAudioSrcRef.current && !isMusicMuted && audio.paused) {
        audio
          .play()
          .then(() => {
            setIsBroadcastPlaying(true);
            setNeedsAudioUnlock(false);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('click', resumeAudioIfIdle, { passive: true });
    window.addEventListener('touchstart', resumeAudioIfIdle, { passive: true });
    window.addEventListener('keydown', resumeAudioIfIdle, { passive: true });
    return () => {
      window.removeEventListener('click', resumeAudioIfIdle);
      window.removeEventListener('touchstart', resumeAudioIfIdle);
      window.removeEventListener('keydown', resumeAudioIfIdle);
    };
  }, [isMusicMuted]);

  // Immediate local event listener when Owner uploads or removes a track on this device
  useEffect(() => {
    const handleLocalBroadcastEvent = (evt: Event) => {
      const customEvt = evt as CustomEvent<{
        active: boolean;
        trackId?: string;
        title?: string;
        audioUrl?: string;
        localBlobUrl?: string;
      }>;
      const detail = customEvt.detail;
      if (!detail) return;
      if (!detail.active) {
        stopBroadcastPlayback();
      } else if (detail.localBlobUrl || detail.audioUrl) {
        const chosenUrl = detail.localBlobUrl || detail.audioUrl || '';
        applyBroadcastSource(
          chosenUrl,
          detail.trackId || `trk_${Date.now()}`,
          detail.title || 'Owner Custom Soundtrack',
          chosenUrl.startsWith('blob:')
        );
      }
    };
    window.addEventListener('naija-broadcast-updated', handleLocalBroadcastEvent);
    return () => window.removeEventListener('naija-broadcast-updated', handleLocalBroadcastEvent);
  }, [applyBroadcastSource, stopBroadcastPlayback]);

  // Real-time Firestore cross-server radio listener (plays instantly across ALL devices)
  useEffect(() => {
    if (!currentUser || !auth.currentUser) return;
    let isMounted = true;
    const unsubBroadcast = onSnapshot(
      doc(db, 'global_state', 'broadcast'),
      async (snap) => {
        if (!isMounted) return;
        if (!snap.exists()) {
          // Check Express server fallback if Firestore doc hasn't been created yet
          try {
            const res = await fetch('/api/broadcast/music', { cache: 'no-store' });
            if (res.ok) {
              const data = await res.json();
              if (data.active && (data.streamUrl || data.audioData)) {
                applyBroadcastSource(
                  data.streamUrl || data.audioData,
                  data.trackId || 'server_track',
                  data.title || 'Owner Custom Soundtrack',
                  false
                );
              }
            }
          } catch {}
          return;
        }
        const meta = snap.data() as GlobalBroadcastMeta;
        if (!meta.active || !meta.trackId) {
          stopBroadcastPlayback();
          return;
        }
        if (currentBroadcastTrackIdRef.current === meta.trackId && currentAudioSrcRef.current) {
          return;
        }
        try {
          const resolvedUrl = await fetchGlobalBroadcastBlobUrl(meta);
          if (!isMounted) return;
          if (resolvedUrl) {
            applyBroadcastSource(resolvedUrl, meta.trackId, meta.title, resolvedUrl.startsWith('blob:'));
          }
        } catch {}
      },
      () => {}
    );
    return () => {
      isMounted = false;
      unsubBroadcast();
    };
  }, [currentUser?.uid, applyBroadcastSource, stopBroadcastPlayback]);

  useEffect(() => {
    const syncServerMusicAndGlobalState = async () => {
      try {
        // 1. Poll Express server broadcast as secondary fallback when Firestore hasn't pushed yet
        try {
          const res = await fetch('/api/broadcast/music', { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data.active && (data.streamUrl || data.audioData)) {
              const srvTrackId = data.trackId || 'server_track';
              if (currentBroadcastTrackIdRef.current !== srvTrackId || !currentAudioSrcRef.current) {
                applyBroadcastSource(
                  data.streamUrl || data.audioData,
                  srvTrackId,
                  data.title || 'Owner Custom Soundtrack',
                  false
                );
              } else {
                const audio = broadcastAudioRef.current;
                if (audio && !isMusicMuted && audio.paused) {
                  audio.play().then(() => {
                    setIsBroadcastPlaying(true);
                    setNeedsAudioUnlock(false);
                  }).catch(() => {});
                }
              }
            }
          }
        } catch {}

        // 2. Poll global status to trigger server-wide state refresh if owner bumped globalRefreshCounter
        const statusRes = await fetch('/api/global/status');
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData.globalRefreshCounter) {
            if (lastGlobalCounterRef.current === null) {
              lastGlobalCounterRef.current = statusData.globalRefreshCounter;
            } else if (statusData.globalRefreshCounter !== lastGlobalCounterRef.current) {
              lastGlobalCounterRef.current = statusData.globalRefreshCounter;
              if (auth.currentUser && currentUserUidRef.current) {
                const refreshed = await loadAuthenticatedCitizenSession(auth.currentUser);
                if (refreshed.status === 'SUSPENDED') {
                  await logoutFirebaseUser().catch(() => {});
                  clearSession();
                  setCurrentUser(null);
                  setSuspendedNoticeReason(refreshed.reason);
                  showToast('Your account has been suspended by administration.');
                } else if (refreshed.status === 'AUTHENTICATED') {
                  const normalized = ensureProfileWithMinorUnits(refreshed.profile);
                  saveSession(normalized);
                  setCurrentUser(normalized);
                  setWallet((w) => ({
                    ...w,
                    NGN: minorToMajorNumber(normalized.ngnKobo || '0'),
                    CAD: minorToMajorNumber(normalized.cadCents || '0'),
                  }));
                }
              }
            }
          }
        }
      } catch {}
    };

    syncServerMusicAndGlobalState();
    const interval = setInterval(syncServerMusicAndGlobalState, 5000);

    // Cross-tab / cross-device live event synchronization
    let transferChannel: BroadcastChannel | null = null;
    let globalChannel: BroadcastChannel | null = null;
    try {
      transferChannel = new BroadcastChannel('naija_life_bank_transfer');
      transferChannel.onmessage = (evt) => {
        if (evt.data?.recipient && currentUser) {
          const cleanCur = currentUser.username.toLowerCase().trim();
          const cleanRec = String(evt.data.recipient).toLowerCase().trim();
          if (cleanCur === cleanRec) {
            const addedAmount = Number(evt.data.amount) || 0;
            const addedMinor = majorToMinor(addedAmount);
            const curr = evt.data.currency || 'NGN';
            if (curr === 'CAD') {
              setCurrentUser((prev) => {
                if (!prev) return null;
                const norm = ensureProfileWithMinorUnits(prev);
                const nextCad = addMinorUnits(norm.cadCents || '0', addedMinor);
                const updated = { ...norm, cadCents: nextCad, bankCAD: minorToMajorNumber(nextCad) };
                saveSession(updated);
                return updated;
              });
              showToast(`🔔 CREDIT ALERT: +$${addedAmount.toLocaleString()} CAD from @${evt.data.sender}!`);
            } else {
              setCurrentUser((prev) => {
                if (!prev) return null;
                const norm = ensureProfileWithMinorUnits(prev);
                const nextNgn = addMinorUnits(norm.ngnKobo || '0', addedMinor);
                const nextMajor = minorToMajorNumber(nextNgn);
                setWallet((w) => ({ ...w, NGN: nextMajor }));
                const updated = { ...norm, ngnKobo: nextNgn, bankNaira: nextMajor, cashNaira: 0 };
                saveSession(updated);
                return updated;
              });
              showToast(`🔔 CREDIT ALERT: +₦${addedAmount.toLocaleString()} NGN from @${evt.data.sender}!`);
            }
            triggerSound('coin');
          }
        }
      };

      globalChannel = new BroadcastChannel('naija_life_global_sync');
      globalChannel.onmessage = () => {
        const curSession = getStoredSession();
        if (curSession) {
          const norm = ensureProfileWithMinorUnits(curSession);
          setCurrentUser(norm);
          setWallet((w) => ({
            ...w,
            NGN: minorToMajorNumber(norm.ngnKobo || '0'),
            CAD: minorToMajorNumber(norm.cadCents || '0'),
          }));
        }
      };
    } catch {}

    return () => {
      clearInterval(interval);
      try {
        transferChannel?.close();
        globalChannel?.close();
      } catch {}
    };
  }, [isMusicMuted, currentUser, applyBroadcastSource, showToast]);

  const handleToggleMusicMute = () => {
    setIsMusicMuted((prev) => {
      const next = !prev;
      const audio = broadcastAudioRef.current;
      if (audio) {
        if (next) {
          audio.pause();
          setIsBroadcastPlaying(false);
        } else if (audio.src) {
          audio.play().then(() => {
            setIsBroadcastPlaying(true);
            setNeedsAudioUnlock(false);
          }).catch(() => {});
        }
      }
      return next;
    });
  };

  // Player Identity & Birth System
  const [playerName, setPlayerName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);

  // Birth State (Always randomly chosen on New Game from all 36 States + FCT)
  const [birthState, setBirthState] = useState<NigeriaStateData>(() => {
    return ALL_36_NIGERIAN_STATES[Math.floor(Math.random() * ALL_36_NIGERIAN_STATES.length)];
  });

  // Current Location & Legal Residence Status
  const [currentState, setCurrentState] = useState<NigeriaStateData>(() => birthState);
  const [locationMode, setLocationMode] = useState<'NIGERIA' | 'INTERNATIONAL'>('NIGERIA');
  const [internationalCountry, setInternationalCountry] = useState<CountryData | null>(null);

  // LEGAL RESIDENCE STATUS: Citizen / Legal Resident / Undocumented / Legalized PR
  const [legalStatus, setLegalStatus] = useState<LegalStatus>('CITIZEN_NIGERIA');
  const [undocumentedDaysAbroad, setUndocumentedDaysAbroad] = useState<number>(0);

  // Time Engine (Ticks every 4 seconds)
  const [gameDay, setGameDay] = useState(1);
  const [gameHour, setGameHour] = useState(8);
  const [isPaused, setIsPaused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Need Meters (0 - 100%, decay gradually)
  const [energy, setEnergy] = useState(85);
  const [hunger, setHunger] = useState(80);
  const [thirst, setThirst] = useState(95);
  const [health, setHealth] = useState(95);
  const [happiness, setHappiness] = useState(75);

  // Family Happiness / Karma
  const [familyHappiness, setFamilyHappiness] = useState(65);

  // MULTI-CURRENCY WALLET
  const [wallet, setWallet] = useState<MultiWallet>({
    NGN: 95000,
    USD: 0,
    GBP: 0,
    EUR: 0,
    CAD: 0,
  });

  // Real-Time Fluctuating Forex Rates
  const [fxRates, setFxRates] = useState<ForexRates>({
    USD: 1530,
    GBP: 1980,
    EUR: 1660,
    CAD: 1120,
  });

  const [fxTrends, setFxTrends] = useState<Record<keyof ForexRates, 'up' | 'down' | 'stable'>>({
    USD: 'stable',
    GBP: 'stable',
    EUR: 'stable',
    CAD: 'stable',
  });

  // Real Estate Land Holdings in Nigeria
  const [ownedLandAssets, setOwnedLandAssets] = useState<string[]>([]);

  // PROPERTIES & REAL ESTATE (HOUSE APP)
  const [ownedProperties, setOwnedProperties] = useState<PropertyAsset[]>([]);
  const [activeHome, setActiveHome] = useState<PropertyAsset | null>(null);

  // VEHICLES & CARS (CAR APP)
  const [ownedVehicles, setOwnedVehicles] = useState<VehicleAsset[]>([]);
  const [activeVehicle, setActiveVehicle] = useState<VehicleAsset | null>(null);

  // INVESTMENTS PORTFOLIO (INVESTMENT APP)
  const [investments, setInvestments] = useState<InvestmentAsset[]>(AVAILABLE_INVESTMENTS);

  const applyMinorDelta = useCallback(
    (
      deltaNGNMajor: number,
      deltaUSDMajor = 0,
      meta?: {
        title?: string;
        category?: import('./types/game').BankReceipt['category'];
        currency?: 'NGN' | 'CAD';
        deltaCADMajor?: number;
        allowRentOverdraft?: boolean;
      }
    ) => {
      const deltaKobo = majorToMinor(deltaNGNMajor);
      const deltaCadCents = majorToMinor(meta?.deltaCADMajor || 0);
      const nowStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const refId = `TX_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      setCurrentUser((prev) => {
        if (!prev) {
          setWallet((w) => ({
            ...w,
            NGN: meta?.allowRentOverdraft ? w.NGN + deltaNGNMajor : Math.max(0, w.NGN + deltaNGNMajor),
            USD: Math.max(0, w.USD + deltaUSDMajor),
            CAD: Math.max(0, w.CAD + (meta?.deltaCADMajor || 0)),
          }));
          return prev;
        }
        const norm = ensureProfileWithMinorUnits(prev);
        const curKobo = parseMinorString(norm.ngnKobo, 0);
        const rawNextKobo = curKobo + deltaKobo;
        // Ensure Firestore ngnKobo remains non-negative digits (^[0-9]+$); route rent overdraft shortfall to loanBalanceNGN if needed
        let leaseShortfallMajor = 0;
        let nextKoboBi = rawNextKobo;
        if (rawNextKobo < 0n) {
          nextKoboBi = 0n;
          if (meta?.allowRentOverdraft) {
            leaseShortfallMajor = minorToMajorNumber((-rawNextKobo).toString());
          }
        }
        const nextKobo = nextKoboBi.toString();
        const nextMajor = minorToMajorNumber(nextKobo);

        const curCadCents = parseMinorString(norm.cadCents, 0);
        const rawNextCad = curCadCents + deltaCadCents;
        const nextCadCents = (rawNextCad < 0n ? 0n : rawNextCad).toString();
        const nextCadMajor = minorToMajorNumber(nextCadCents);

        const nextUSD = Math.max(0, (norm.cashUSD || 0) + deltaUSDMajor);

        let nextReceipts = Array.isArray(norm.receipts) ? norm.receipts : [];
        if (meta?.title && (deltaNGNMajor !== 0 || (meta.deltaCADMajor || 0) !== 0)) {
          const isCadReceipt = Boolean(meta.deltaCADMajor && meta.deltaCADMajor !== 0 && deltaNGNMajor === 0);
          const amtVal = isCadReceipt ? Math.abs(meta.deltaCADMajor || 0) : Math.abs(deltaNGNMajor);
          const txType = (isCadReceipt ? (meta.deltaCADMajor || 0) : deltaNGNMajor) >= 0 ? 'credit' : 'debit';
          nextReceipts = [
            {
              id: refId,
              title: meta.title,
              category: meta.category || 'general',
              amount: amtVal,
              date: nowStr,
              type: txType as 'credit' | 'debit',
              currency: isCadReceipt ? ('CAD' as const) : ('NGN' as const),
              referenceNo: refId,
            },
            ...nextReceipts,
          ].slice(0, 500);
        }

        setWallet((w) => ({
          ...w,
          NGN: meta?.allowRentOverdraft && rawNextKobo < 0n ? -leaseShortfallMajor : nextMajor,
          USD: nextUSD,
          CAD: nextCadMajor,
        }));

        const nextLoanBalance = leaseShortfallMajor > 0 ? (norm.loanBalanceNGN || 0) + leaseShortfallMajor : norm.loanBalanceNGN;

        const updated: UserProfile = {
          ...norm,
          ngnKobo: nextKobo,
          cadCents: nextCadCents,
          bankNaira: nextMajor,
          cashNaira: 0,
          bankCAD: nextCadMajor,
          cashUSD: nextUSD,
          loanBalanceNGN: nextLoanBalance,
          receipts: nextReceipts,
        };
        saveSession(updated);
        if (updated.uid) {
          syncProfileToCloud(updated.uid, {
            ngnKobo: updated.ngnKobo,
            cadCents: updated.cadCents,
            bankNaira: updated.bankNaira,
            cashNaira: 0,
            bankCAD: updated.bankCAD,
            cashUSD: updated.cashUSD,
            loanBalanceNGN: updated.loanBalanceNGN,
            receipts: updated.receipts,
          }).catch(() => {});
        }
        return updated;
      });
    },
    []
  );

  const flushPropertySaveRef = useRef<
    ((nextOwned: PropertyAsset[], nextActive: PropertyAsset | null) => void) | null
  >(null);

  const handleBuyOrRentProperty = (property: PropertyAsset, mode: 'rent' | 'buy') => {
    const canonicalStateId = normalizeStateId(property.stateId) || normalizeStateId(currentState.id) || 'lagos';
    const isCanadaProp = canonicalStateId === 'canada';
    const cost = mode === 'rent' ? property.annualRent : property.buyPrice;

    if (!isCanadaProp) {
      const effectiveNgn = currentUser?.ngnKobo ? minorToMajorNumber(currentUser.ngnKobo) : wallet.NGN;
      if (effectiveNgn < cost) {
        addLog('finance', `Insufficient funds to ${mode} ${property.title} (Requires ₦${cost.toLocaleString()}).`);
        showToast(`Insufficient funds! Requires ₦${cost.toLocaleString()}.`);
        triggerSound('alert');
        return;
      }
      applyMinorDelta(-cost, 0, {
        title: `${mode === 'rent' ? 'Rented' : 'Purchased'} ${property.title}`,
        category: 'property',
      });
    }

    const updatedProp: PropertyAsset = {
      ...property,
      stateId: canonicalStateId,
      isRented: mode === 'rent',
      isOwned: mode === 'buy',
    };
    const nextOwned = [...ownedProperties.filter((p) => p.id !== property.id), updatedProp];
    setOwnedProperties(nextOwned);
    setActiveHome(updatedProp);
    flushPropertySaveRef.current?.(nextOwned, updatedProp);

    if (isCanadaProp) {
      addLog('lifestyle', `Canada Real Estate: ${mode === 'rent' ? 'Leased' : 'Purchased'} ${property.title} in ${property.neighborhood}.`);
    } else {
      addLog('lifestyle', `Real Estate: ${mode === 'rent' ? 'Rented' : 'Purchased'} ${property.title} in ${property.neighborhood} (-₦${cost.toLocaleString()}).`);
      showToast(`🏡 ${mode === 'rent' ? 'Rented' : 'Purchased'} ${property.title}! Saved to your map & account.`);
    }
    triggerSound('stamp');
  };

  const handleSelectActiveHome = (home: PropertyAsset) => {
    const normalizedHome: PropertyAsset = {
      ...home,
      stateId: normalizeStateId(home.stateId) || normalizeStateId(currentState.id) || 'lagos',
    };
    setActiveHome(normalizedHome);
    flushPropertySaveRef.current?.(ownedProperties, normalizedHome);
    addLog('lifestyle', `Set primary residence to ${normalizedHome.title}.`);
    showToast(`Home set to ${normalizedHome.title}!`);
  };

  const handleBuyVehicle = (vehicle: VehicleAsset) => {
    if (wallet.NGN < vehicle.price) {
      addLog('finance', `Insufficient funds to buy ${vehicle.name} (Requires ₦${vehicle.price.toLocaleString()}).`);
      showToast(`Insufficient funds! Requires ₦${vehicle.price.toLocaleString()}.`);
      triggerSound('alert');
      return;
    }
    applyMinorDelta(-vehicle.price, 0, {
      title: `Vehicle Purchase: ${vehicle.name}`,
      category: 'vehicle',
    });
    const updatedVeh: VehicleAsset = { ...vehicle, isOwned: true };
    setOwnedVehicles((prev) => [...prev.filter((v) => v.id !== vehicle.id), updatedVeh]);
    setActiveVehicle(updatedVeh);
    setHappiness((h) => Math.min(100, h + 25));
    addLog('lifestyle', `Auto Dealership: Purchased ${vehicle.name} (-₦${vehicle.price.toLocaleString()}, +25% Joy).`);
    triggerSound('coin');
  };

  const handleSelectActiveVehicle = (vehicle: VehicleAsset) => {
    setActiveVehicle(vehicle);
    addLog('lifestyle', `Switched active ride to ${vehicle.name}.`);
    showToast(`Now driving ${vehicle.name}!`);
  };

  const handleAcquireDealershipVehicle = (vehicle: VehicleAsset, updatedAccount?: any) => {
    const ownedVeh: VehicleAsset = { ...vehicle, isOwned: true };
    setOwnedVehicles((prev) => [...prev.filter((v) => v.id !== ownedVeh.id), ownedVeh]);
    setActiveVehicle(ownedVeh);
    setHappiness((h) => Math.min(100, h + 25));
    setCurrentUser((prev) => {
      if (!prev) return prev;
      const nextNgnKobo = updatedAccount?.ngnKobo ?? prev.ngnKobo;
      const nextCadCents = updatedAccount?.cadCents ?? prev.cadCents;
      const nextInv = Array.isArray(updatedAccount?.inventory)
        ? updatedAccount.inventory
        : [...(prev.inventory || []), `${ownedVeh.name} Key`];
      const next: UserProfile = {
        ...prev,
        ngnKobo: nextNgnKobo,
        cadCents: nextCadCents,
        bankNaira: typeof updatedAccount?.ngnMajor === 'number' ? updatedAccount.ngnMajor : prev.bankNaira,
        bankCAD: typeof updatedAccount?.cadMajor === 'number' ? updatedAccount.cadMajor : prev.bankCAD,
        receipts: Array.isArray(updatedAccount?.receipts) ? updatedAccount.receipts : prev.receipts,
        inventory: Array.from(new Set(nextInv)),
      };
      saveSession(next);
      return next;
    });
    if (updatedAccount) {
      setWallet((w) => ({
        ...w,
        NGN: typeof updatedAccount.ngnMajor === 'number' ? updatedAccount.ngnMajor : w.NGN,
        CAD: typeof updatedAccount.cadMajor === 'number' ? updatedAccount.cadMajor : w.CAD,
      }));
    }
    addLog('lifestyle', `Dealership Purchase: ${ownedVeh.name} added to Garage (+25% Joy).`);
    triggerSound('coin');
  };

  const handleInvest = (assetId: string, amount: number) => {
    if (amount <= 0 || wallet.NGN < amount) {
      showToast('Insufficient funds for investment placement.');
      triggerSound('alert');
      return;
    }
    const targetAsset = investments.find((i) => i.id === assetId);
    applyMinorDelta(-amount, 0, {
      title: `Sim Portfolio Deposit: ${targetAsset?.title || 'Asset'}`,
      category: 'investment',
    });
    setInvestments((prev) =>
      prev.map((inv) =>
        inv.id === assetId ? { ...inv, investedAmount: inv.investedAmount + amount } : inv
      )
    );
    addLog('finance', `Investment: Placed ₦${amount.toLocaleString()} into ${targetAsset?.title || 'portfolio'}.`);
    triggerSound('coin');
  };

  const handleLiquidateInvestment = (assetId: string) => {
    const inv = investments.find((i) => i.id === assetId);
    if (!inv || inv.investedAmount <= 0) return;
    const totalPayout = inv.investedAmount + inv.earnedReturns;
    applyMinorDelta(totalPayout, 0, {
      title: `Sim Portfolio Liquidation: ${inv.title}`,
      category: 'investment',
    });
    setInvestments((prev) =>
      prev.map((i) => (i.id === assetId ? { ...i, investedAmount: 0, earnedReturns: 0 } : i))
    );
    addLog('finance', `Liquidated ${inv.title}: Credited ₦${totalPayout.toLocaleString()} back to bank wallet.`);
    showToast(`Liquidated ₦${totalPayout.toLocaleString()}!`);
    triggerSound('coin');
  };

  // Online Multiplayer Presence Sync (Every user who logs in plays with everyone else)
  useEffect(() => {
    if (currentUser) {
      registerRealPlayerOnline(currentUser, currentState.id, currentState.name, wallet.NGN, activeVehicle);
    }
  }, [currentUser, currentState.id, currentState.name, wallet.NGN, activeVehicle]);

  const tickCounterRef = useRef(0);

  // STEP 1: Passport & NIN System
  const [passportStatus, setPassportStatus] = useState<
    'NOT_APPLIED' | 'APPLYING' | 'FILE_LOST_DELAY' | 'READY_FOR_COLLECTION' | 'OWNED'
  >('NOT_APPLIED');
  const [passportChecksDone, setPassportChecksDone] = useState(0);
  const [passportApplicationDay, setPassportApplicationDay] = useState(0);
  const [passportBookletNo, setPassportBookletNo] = useState<string>('');

  // Official Embassy Visas
  const [visas, setVisas] = useState<Record<string, VisaDoc>>({
    uk: { countryId: 'uk', status: 'NONE' },
    usa: { countryId: 'usa', status: 'NONE' },
    canada: { countryId: 'canada', status: 'NONE' },
    germany: { countryId: 'germany', status: 'NONE' },
    uae: { countryId: 'uae', status: 'NONE' },
    ghana: { countryId: 'ghana', status: 'NONE' },
  });

  // Skills & Degrees
  const [skills, setSkills] = useState<string[]>([]);

  // Travel History
  const [travelHistory, setTravelHistory] = useState<string[]>([]);

  // Terminal Event Log
  const [terminalLogs, setTerminalLogs] = useState<TerminalEvent[]>([
    {
      id: 'init-1',
      timestamp: 'Day 1 · 08:00',
      category: 'immigration',
      text: `Welcome to Naija Life! You were born in ${birthState.name} State (${birthState.capital}) — "${birthState.slogan}". Current legal status: Nigerian Citizen.`,
    },
    {
      id: 'init-2',
      timestamp: 'Day 1 · 08:01',
      category: 'finance',
      text: 'FirstBank multi-currency wallet initialized with ₦95,000. Live Forex bureau rates connected.',
    },
  ]);

  const terminalRef = useRef<HTMLDivElement>(null);

  // Modals
  const [showInterviewModal, setShowInterviewModal] = useState(false);
  const [activeInterviewCountry, setActiveInterviewCountry] = useState<CountryData | null>(null);
  const [interviewQuestionIndex, setInterviewQuestionIndex] = useState(0);
  const [interviewScore, setInterviewScore] = useState(0);
  const [interviewOutcome, setInterviewOutcome] = useState<{
    approved: boolean;
    notice: string;
    expiryDay?: number;
  } | null>(null);

  const [showClinicModal, setShowClinicModal] = useState(false);
  const [showNewGameModal, setShowNewGameModal] = useState(false);
  const [hasEnteredWorld, setHasEnteredWorld] = useState(false);
  const [authEntryMode, setAuthEntryMode] = useState<AuthEntryMode | null>(null);
  const [showInterstateModal, setShowInterstateModal] = useState(false);

  // Smuggling Outcome Modal
  const [smugglingOutcome, setSmugglingOutcome] = useState<{
    success: boolean;
    route: UnofficialRoute;
    disaster?: { title: string; narrative: string };
  } | null>(null);

  // Deportation Notice Modal
  const [deportationNotice, setDeportationNotice] = useState<{
    countryName: string;
    reason: string;
  } | null>(null);

  // Legalization Decision Modal
  const [legalizationResult, setLegalizationResult] = useState<{
    approved: boolean;
    narrative: string;
  } | null>(null);

  // Sound triggering
  const triggerSound = useCallback(
    (type: 'coin' | 'alert' | 'stamp' | 'plane' | 'eat' | 'siren' | 'generator') => {
      if (soundEnabled) {
        playSynth(type);
      }
    },
    [soundEnabled]
  );

  // Logging to Live Terminal
  const addLog = useCallback(
    (category: TerminalEvent['category'], text: string) => {
      const newEntry: TerminalEvent = {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: `Day ${gameDay} · ${String(gameHour).padStart(2, '0')}:00`,
        category,
        text,
      };
      setTerminalLogs((prev) => [newEntry, ...prev.slice(0, 59)]);
    },
    [gameDay, gameHour]
  );

  // Auto scroll terminal
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = 0;
    }
  }, [terminalLogs]);

  // Total Net Worth in NGN equivalent
  const totalNetWorthNGN = useMemo(() => {
    return (
      wallet.NGN +
      wallet.USD * fxRates.USD +
      wallet.GBP * fxRates.GBP +
      wallet.EUR * fxRates.EUR +
      wallet.CAD * fxRates.CAD
    );
  }, [wallet, fxRates]);

  /* =========================================================================
     9. CORE GAME LOOP: 4-SECOND TICK & DEPORTATION PROBABILITY
     ========================================================================= */
  useEffect(() => {
    if (!currentUser || isPaused) return;

    const interval = setInterval(() => {
      tickCounterRef.current += 1;
      const ticks = tickCounterRef.current;

      // 1. Advance Game Time & Check Scheduled Daily Events
      setGameHour((prevHour) => {
        const nextHour = prevHour >= 23 ? 0 : prevHour + 1;
        if (prevHour >= 23) {
          setGameDay((d) => {
            const nextDay = d + 1;
            // WEEKLY RENT SETTLEMENT: PAID EVERY SATURDAY (Day 6 of 7-day cycle)
            const isSaturday = (nextDay % 7 === 6);
            if (isSaturday && activeHome && activeHome.isRented) {
              // Rents calibrated between least ₦400k to max ₦1.7m paid every Saturday
              const annual = activeHome.annualRent || 1200000;
              let weeklyRent = 400000;
              if (annual >= 40000000) weeklyRent = 1700000;
              else if (annual >= 20000000) weeklyRent = 1450000;
              else if (annual >= 10000000) weeklyRent = 1150000;
              else if (annual >= 5000000) weeklyRent = 850000;
              else if (annual >= 2000000) weeklyRent = 650000;
              else weeklyRent = 400000;

              const subsidyPct = currentUser?.fatherRentSubsidyPct ?? 0;
              const subsidizedCost = Math.round(weeklyRent * (1 - subsidyPct / 100));

              if (subsidizedCost > 0) {
                // STRICT RULE: Saturday rent is the ONLY situation allowed to create a lease overdraft
                applyMinorDelta(-subsidizedCost, 0, {
                  title: `Saturday Weekly Rent: ${activeHome.title}`,
                  category: 'property',
                  allowRentOverdraft: true,
                });
                addLog('lifestyle', `Saturday Weekly Rent: ₦${subsidizedCost.toLocaleString()} debited for ${activeHome.title} (Father subsidized ${subsidyPct}%).`);
                showToast(`🏠 Saturday Rent: ₦${subsidizedCost.toLocaleString()} debited for weekly lease.`);
              } else {
                addLog('lifestyle', `Saturday Weekly Rent: ₦${weeklyRent.toLocaleString()} for ${activeHome.title} was 100% covered by Father!`);
                showToast(`🏠 Saturday Rent: 100% covered by Father!`);
              }
            }

            // WEEKLY SALARY SETTLEMENT: PAID EVERY SUNDAY (Day 0 of 7-day cycle)
            const isSunday = (nextDay % 7 === 0);
            if (isSunday && (currentUser?.jobWeeklySalaryNGN || currentUser?.jobRank)) {
              const rank = String(currentUser?.jobRank || 'Apprentice');
              const multipliers: Record<string, number> = {
                'Apprentice': 1.0,
                'Junior': 1.0,
                'Associate': 1.8,
                'Senior': 3.5,
                'Manager': 6.0,
              };
              const mult = multipliers[rank] || 1.0;
              const baseSalary = currentUser?.jobWeeklySalaryNGN || 28000;
              const weeklySalary = Math.round(baseSalary * mult);
              applyMinorDelta(weeklySalary, 0, {
                title: `Sunday Weekly Salary (${rank})`,
                category: 'job',
              });
              addLog('finance', `🗓️ Sunday Payday: Credited +₦${weeklySalary.toLocaleString()} weekly salary as ${rank}!`);
              showToast(`💼 Sunday Payday: +₦${weeklySalary.toLocaleString()} deposited to your bank!`);
              triggerSound('coin');
            }
            return nextDay;
          });
        }

        // NEPA POWER OUTAGE CHANCE (STATE-BASED)
        // Completely disabled in Canada (there is ALWAYS light in Canada)
        const isCanadaLoc = currentState?.id === 'canada' || locationMode === 'INTERNATIONAL';
        if (!isCanadaLoc && ticks % 30 === 0 && locationMode === 'NIGERIA') {
          const stateId = currentState?.id?.toLowerCase() || 'lagos';
          const blackoutChance = (stateId === 'fct' || stateId === 'fct_abuja' || stateId === 'abuja') ? 0.015 : stateId === 'lagos' ? 0.06 : 0.12;
          if (Math.random() < blackoutChance) {
            const isOwnerUser = Boolean(
              currentUser?.isOwner === true &&
                currentUser?.role === 'owner' &&
                currentUser?.isVerified === true &&
                isStrictOwnerIdentity({
                  email: currentUser.email || currentUser.gmail,
                  emailVerified: currentUser.isVerified,
                  username: currentUser.username,
                })
            );
            const hasSolarOrInverter =
              isOwnerUser ||
              currentUser?.furnitureBought?.includes('comf_solar_array') ||
              currentUser?.furnitureBought?.includes('comf_pure_inverter') ||
              currentUser?.inventory?.some((item) => item.toLowerCase().includes('solar') || item.toLowerCase().includes('inverter'));

            if (hasSolarOrInverter) {
              setNepaPopup({
                message: '⚡ NEPA has taken light!',
                subMessage: '☀️ Solar to the rescue!',
                hasSolar: true,
              });
              addLog('lifestyle', `NEPA Grid Failure: Solar Array & Inverter engaged. Solar to the rescue! 100% green power.`);
              triggerSound('coin');
            } else {
              setNepaPopup({
                message: '⚡ NEPA has taken light!',
                subMessage: '',
                hasSolar: false,
              });
              addLog('lifestyle', `NEPA Blackout: DISCO cut electricity in ${currentState?.name || 'State'}.`);
              setHappiness((hp) => Math.max(15, hp - 3));
              triggerSound('alert');
            }

            // Message lasts exactly 5.5 seconds then disappears
            setTimeout(() => {
              setNepaPopup(null);
            }, 5500);
          }
        }

        return nextHour;
      });

      // 2. Realistic, Slow Needs Decay
      if (ticks % 11 === 0) {
        setThirst((t) => Math.max(10, t - 1));
      }
      if (ticks % 15 === 0) {
        setHunger((h) => Math.max(15, h - 1));
      }
      if (ticks % 20 === 0) {
        setEnergy((e) => Math.max(15, e - 1));
      }
      if (ticks % 30 === 0) {
        setHappiness((hp) => Math.max(20, hp - 1));
      }

      // 4. Track days lived abroad as undocumented for Legalization (5 in-game years)
      if (locationMode === 'INTERNATIONAL' && legalStatus === 'UNDOCUMENTED') {
        setUndocumentedDaysAbroad((days) => days + 1);

        // RANDOM IMMIGRATION CHECK WHILE LIVING ABROAD AS UNDOCUMENTED (3% chance per tick)
        if (Math.random() < 0.03) {
          executeDeportation('Street Immigration Checkpoint: Border officers conducted random biometric sweep on transit line.');
          return;
        }
      }

      // 5. Live Multi-Currency Forex Rate Fluctuations
      setFxRates((prev) => {
        const deltaUSD = Math.floor(Math.random() * 11) - 5;
        const deltaGBP = Math.floor(Math.random() * 13) - 6;
        const deltaEUR = Math.floor(Math.random() * 11) - 5;
        const deltaCAD = Math.floor(Math.random() * 9) - 4;

        const nextUSD = Math.max(1480, Math.min(1600, prev.USD + deltaUSD));
        const nextGBP = Math.max(1920, Math.min(2080, prev.GBP + deltaGBP));
        const nextEUR = Math.max(1600, Math.min(1740, prev.EUR + deltaEUR));
        const nextCAD = Math.max(1080, Math.min(1180, prev.CAD + deltaCAD));

        setFxTrends({
          USD: nextUSD > prev.USD ? 'up' : nextUSD < prev.USD ? 'down' : 'stable',
          GBP: nextGBP > prev.GBP ? 'up' : nextGBP < prev.GBP ? 'down' : 'stable',
          EUR: nextEUR > prev.EUR ? 'up' : nextEUR < prev.EUR ? 'down' : 'stable',
          CAD: nextCAD > prev.CAD ? 'up' : nextCAD < prev.CAD ? 'down' : 'stable',
        });

        return { USD: nextUSD, GBP: nextGBP, EUR: nextEUR, CAD: nextCAD };
      });

      // 6. Passive Yield from Owned Nigerian Land Assets
      setOwnedLandAssets((owned) => {
        if (owned.length > 0) {
          let totalDailyYield = 0;
          owned.forEach((assetId) => {
            const asset = NIGERIAN_LAND_ASSETS.find((a) => a.id === assetId);
            if (asset) totalDailyYield += Math.round(asset.passiveYieldPerDayNGN / 6);
          });
          if (totalDailyYield > 0) {
            applyMinorDelta(totalDailyYield);
          }
        }
        return owned;
      });

      // 7. Passive Yield from Investments Portfolio
      setInvestments((prev) =>
        prev.map((inv) => {
          if (inv.investedAmount <= 0) return inv;
          const returnTick = Math.max(1, Math.round((inv.investedAmount * (inv.annualYieldPct / 100)) / 180));
          return {
            ...inv,
            earnedReturns: inv.earnedReturns + returnTick,
          };
        })
      );
    }, 4000);

    return () => clearInterval(interval);
  }, [currentUser, isPaused, locationMode, legalStatus, addLog, triggerSound]);

  // Passport 30-day completion check
  useEffect(() => {
    if (passportStatus === 'APPLYING' && gameDay - passportApplicationDay >= 30) {
      setPassportStatus('READY_FOR_COLLECTION');
      addLog('immigration', 'NIS Biometric Alert: 30 days completed! Your Green International Passport is ready for collection.');
      triggerSound('stamp');
    }
  }, [gameDay, passportApplicationDay, passportStatus, addLog, triggerSound]);

  // Visa expiration check
  useEffect(() => {
    setVisas((prevVisas) => {
      let changed = false;
      const updated = { ...prevVisas };
      Object.keys(updated).forEach((cId) => {
        const doc = updated[cId];
        if (doc.status === 'APPROVED' && doc.expiryDay && gameDay > doc.expiryDay) {
          changed = true;
          updated[cId] = {
            countryId: cId,
            status: 'NONE',
            rejectionNotice: `Expired on Day ${doc.expiryDay}. Re-application required.`,
          };
          addLog('immigration', `Notice: Your ${cId.toUpperCase()} Visa has EXPIRED (Validity passed on Day ${doc.expiryDay}). Work authorization revoked.`);
          triggerSound('alert');

          // If player is currently in that country, their legal status drops to UNDOCUMENTED!
          if (locationMode === 'INTERNATIONAL' && internationalCountry?.id === cId && legalStatus === 'LEGAL_RESIDENT') {
            setLegalStatus('UNDOCUMENTED');
            addLog('deportation', `CRITICAL: Your visa expired while in ${internationalCountry.name}! You are now an Undocumented Resident facing deportation risk.`);
          }
        }
      });
      return changed ? updated : prevVisas;
    });
  }, [gameDay, locationMode, internationalCountry, legalStatus, addLog, triggerSound]);

  /* =========================================================================
     10. DEPORTATION ENGINE
     ========================================================================= */

  const executeDeportation = (reason: string) => {
    const fromCountryName = internationalCountry?.name || 'Abroad';
    triggerSound('siren');

    // 1. Reset location to original Nigerian birth state
    setLocationMode('NIGERIA');
    setCurrentState(birthState);
    setInternationalCountry(null);
    setLegalStatus('CITIZEN_NIGERIA');
    persistTravelLocationRef.current?.({
      nextStateId: birthState.id,
      nextLocationMode: 'NIGERIA',
      nextInternationalCountry: null,
      nextLegalStatus: 'CITIZEN_NIGERIA',
    });

    // 2. Clear visas & reduce happiness and energy
    setVisas({
      uk: { countryId: 'uk', status: 'NONE' },
      usa: { countryId: 'usa', status: 'NONE' },
      canada: { countryId: 'canada', status: 'NONE' },
      germany: { countryId: 'germany', status: 'NONE' },
      uae: { countryId: 'uae', status: 'NONE' },
      ghana: { countryId: 'ghana', status: 'NONE' },
    });

    setHappiness((h) => Math.max(10, h - 45));
    setEnergy((e) => Math.max(15, e - 40));

    // 3. Confiscate 50% of foreign cash during deportation processing
    setWallet((w) => ({
      ...w,
      USD: Math.floor(w.USD * 0.5),
      GBP: Math.floor(w.GBP * 0.5),
      EUR: Math.floor(w.EUR * 0.5),
      CAD: Math.floor(w.CAD * 0.5),
    }));

    // Record deportation in travel history
    setTravelHistory((prev) => [...prev, `Deported from ${fromCountryName} (Day ${gameDay})`]);

    setDeportationNotice({
      countryName: fromCountryName,
      reason,
    });

    addLog(
      'deportation',
      `DEPORTED TO NIGERIA: ${reason} Escorted to charter flight and expelled back to ${birthState.name} State! 50% foreign funds confiscated.`
    );
  };

  /* =========================================================================
     11. UNOFFICIAL SMUGGLING ENGINE (60% FAILURE RATE)
     ========================================================================= */

  const handleContractSmugglingRoute = (route: UnofficialRoute) => {
    if (wallet.NGN < route.agentFeeNGN) {
      addLog('finance', `Insufficient funds for smuggling agent. Requires ₦${route.agentFeeNGN.toLocaleString()}.`);
      triggerSound('alert');
      return;
    }

    // Deduct agent fee
    applyMinorDelta(-route.agentFeeNGN, 0, {
      title: `Unofficial Route Fee (${route.name})`,
      category: 'travel',
    });

    // Target destination country
    const targetCountry = DESTINATION_COUNTRIES.find((c) => c.id === route.destinationCountryId);
    if (!targetCountry) return;

    // 60% FAILURE RATE
    const isSuccess = Math.random() >= route.failureRate;

    if (isSuccess) {
      // SUCCESSFUL TRANSIT AS UNDOCUMENTED RESIDENT
      const nextStateId = targetCountry.id === 'canada' ? 'canada' : currentState.id;
      if (targetCountry.id === 'canada') {
        setCurrentState(CANADA_STATE_DATA as any);
      }
      setLocationMode('INTERNATIONAL');
      setInternationalCountry(targetCountry);
      setLegalStatus('UNDOCUMENTED');
      setHappiness((h) => Math.min(100, h + 30));
      setEnergy((e) => Math.max(20, e - 35));
      persistTravelLocationRef.current?.({
        nextStateId,
        nextLocationMode: 'INTERNATIONAL',
        nextInternationalCountry: targetCountry,
        nextLegalStatus: 'UNDOCUMENTED',
      });

      const tripRecord = `${targetCountry.name} (${targetCountry.city}) - Undocumented`;
      if (!travelHistory.includes(tripRecord)) {
        setTravelHistory((prev) => [...prev, tripRecord]);
      }

      setSmugglingOutcome({
        success: true,
        route,
      });

      addLog(
        'immigration',
        `UNOFFICIAL TRANSIT SUCCESS: Survived the perilous trek along ${route.name}! Arrived in ${targetCountry.city}, ${targetCountry.name} as an Undocumented Resident.`
      );
      triggerSound('plane');
    } else {
      // FAILED TRANSIT (60%): Scam, Health Drop, or Stranded
      const disaster = route.possibleDisasters[Math.floor(Math.random() * route.possibleDisasters.length)];

      setHealth((h) => Math.max(10, h - disaster.healthDrop));
      setEnergy((e) => Math.max(10, e - disaster.energyDrop));
      setHappiness((hp) => Math.max(10, hp - 30));

      setSmugglingOutcome({
        success: false,
        route,
        disaster,
      });

      addLog(
        'immigration',
        `SMUGGLING FAILURE: ${disaster.title} — ${disaster.narrative} Lost ₦${route.agentFeeNGN.toLocaleString()} agent fee (-${disaster.healthDrop}% Health).`
      );
      triggerSound('alert');
    }
  };

  /* =========================================================================
     12. LEGALIZATION / ASYLUM REGULARIZATION SYSTEM (5 IN-GAME YEARS)
     ========================================================================= */

  const yearsSurvivedAbroad = useMemo(() => {
    // 1 in-game year = 30 in-game days
    return Math.floor(undocumentedDaysAbroad / 30);
  }, [undocumentedDaysAbroad]);

  const canApplyLegalization = undocumentedDaysAbroad >= 150 || (undocumentedDaysAbroad >= 20 && health < 40);

  const handleApplyLegalization = () => {
    if (!internationalCountry || legalStatus !== 'UNDOCUMENTED') return;

    const legalFeeUSD = 2500;
    const legalFeeNGN = legalFeeUSD * fxRates.USD;

    if (wallet.USD < legalFeeUSD && wallet.NGN < legalFeeNGN) {
      addLog('finance', `Humanitarian Legal Retainer fee is $${legalFeeUSD} (~₦${Math.round(legalFeeNGN).toLocaleString()}). Insufficient funds.`);
      triggerSound('alert');
      return;
    }

    // Deduct lawyer retainer
    if (wallet.USD >= legalFeeUSD) {
      applyMinorDelta(0, -legalFeeUSD, {
        title: `Legalization Retainer Fee ($${legalFeeUSD})`,
        category: 'immigration',
      });
    } else {
      applyMinorDelta(-legalFeeNGN, 0, {
        title: `Legalization Retainer Fee`,
        category: 'immigration',
      });
    }

    // Evaluate asylum / regularization petition
    // 75% approval if survived 5 full years (150 days); 50% if under humanitarian hardship
    const successProb = undocumentedDaysAbroad >= 150 ? 0.85 : 0.60;
    const isApproved = Math.random() <= successProb;

    if (isApproved) {
      setLegalStatus('LEGALIZED_PERMANENT_RESIDENT');
      setHappiness((h) => Math.min(100, h + 45));

      setLegalizationResult({
        approved: true,
        narrative: `LEGALIZATION GRANTED! The Immigration Tribunal ruled in your favor. You have been granted Indefinite Leave to Remain / Permanent Residence in ${internationalCountry.name}. Deportation risk eliminated forever!`,
      });

      addLog(
        'immigration',
        `LEGAL STATUS CONFERRED: Regularization petition granted in ${internationalCountry.name}! Converted to Permanent Resident with full legal working rights.`
      );
      triggerSound('stamp');
    } else {
      setHappiness((h) => Math.max(10, h - 25));

      setLegalizationResult({
        approved: false,
        narrative: `PETITION ADJOURNED: The tribunal cited insufficient proof of continuous community integration. Retainer fee spent, but case remains open for future re-filing.`,
      });

      addLog('immigration', `Legalization Appeal Adjourned: Tribunal requested additional documentary evidence.`);
      triggerSound('alert');
    }
  };

  /* =========================================================================
     13. WORK HUSTLES: FORMAL & CASH-IN-HAND
     ========================================================================= */

  // Work Cash-in-Hand Job (Under-the-Table)
  const handleWorkCashJob = (job: CashInHandJob) => {
    if (!internationalCountry) return;

    if (energy < job.energyCost) {
      addLog('career', 'Too fatigued for this shift. Rest first!');
      triggerSound('alert');
      return;
    }

    // IMMIGRATION RAID RISK CHECK
    if (Math.random() < job.raidRisk) {
      executeDeportation(`Workplace Raid: Immigration enforcement raided the premises during your shift at ${job.title}!`);
      return;
    }

    const shiftPay = job.hourlyWage * 8;
    setEnergy((e) => Math.max(0, e - job.energyCost));
    setHunger((h) => Math.max(0, h - job.hungerCost));
    if (job.currency === 'CAD') {
      applyMinorDelta(0, 0, { title: `Cash Shift: ${job.title}`, category: 'job', deltaCADMajor: shiftPay });
    } else if (job.currency === 'NGN') {
      applyMinorDelta(shiftPay, 0, { title: `Cash Shift: ${job.title}`, category: 'job' });
    } else if (job.currency === 'USD') {
      applyMinorDelta(0, shiftPay);
    } else {
      setWallet((w) => ({ ...w, [job.currency]: w[job.currency] + shiftPay }));
    }
    addLog(
      'career',
      `Cash Shift Done: Completed 8 hours as ${job.title} in ${internationalCountry.city}. Received cash in envelope: +${job.currencySymbol}${shiftPay} ${job.currency}.`
    );
    triggerSound('coin');
  };

  // Work Formal Foreign Job
  const handleWorkFormalJob = (job: ForeignJob) => {
    if (!internationalCountry) return;

    // Formal jobs CANNOT be accessed by undocumented residents!
    if (legalStatus === 'UNDOCUMENTED') {
      addLog('career', `ACCESS DENIED: Formal career (${job.title}) strictly requires legal work authorization or permanent residency! Undocumented residents cannot pass HR biometric background checks.`);
      triggerSound('alert');
      return;
    }

    if (job.reqSkill && !skills.includes(job.reqSkill)) {
      addLog('career', `Missing qualification: Requires ${job.reqSkill.replace('_', ' ')}.`);
      triggerSound('alert');
      return;
    }

    if (energy < job.energyCost) {
      addLog('career', 'Too exhausted for this shift. Rest first!');
      triggerSound('alert');
      return;
    }

    const shiftPay = job.hourlyWage * 8;
    setEnergy((e) => Math.max(0, e - job.energyCost));
    setHunger((h) => Math.max(0, h - job.hungerCost));
    if (job.currency === 'CAD') {
      applyMinorDelta(0, 0, { title: `Formal Shift: ${job.title}`, category: 'job', deltaCADMajor: shiftPay });
    } else if (job.currency === 'NGN') {
      applyMinorDelta(shiftPay, 0, { title: `Formal Shift: ${job.title}`, category: 'job' });
    } else if (job.currency === 'USD') {
      applyMinorDelta(0, shiftPay);
    } else {
      setWallet((w) => ({ ...w, [job.currency]: w[job.currency] + shiftPay }));
    }
    addLog(
      'career',
      `Formal Shift Completed: Worked as ${job.title} in ${internationalCountry.city}! Paid directly into foreign account: +${job.currencySymbol}${shiftPay} ${job.currency}.`
    );
    triggerSound('coin');
  };

  // Local Nigerian Career
  const handleWorkLocalJob = (job: LocalHustleJob) => {
    if (energy < job.energyCost) {
      addLog('career', `Insufficient energy for ${job.title}. Need ${job.energyCost}% energy.`);
      triggerSound('alert');
      return;
    }
    if (job.reqSkill && !skills.includes(job.reqSkill)) {
      addLog('career', `Missing Qualification: Requires completed ${job.reqSkill.replace('_', ' ')}.`);
      triggerSound('alert');
      return;
    }
    if (job.reqDegree && !skills.includes('degree')) {
      addLog('career', 'Missing Prerequisite: State Civil Service requires University Degree & NYSC.');
      triggerSound('alert');
      return;
    }

    const earned = Math.floor(Math.random() * (job.earnMax - job.earnMin + 1) + job.earnMin);
    setEnergy((e) => Math.max(0, e - job.energyCost));
    setHunger((h) => Math.max(0, h - job.hungerCost));
    applyMinorDelta(earned, 0, { title: `Work Shift: ${job.title}`, category: 'job' });
    addLog('career', `Shift Completed: Worked as ${job.title}. Credited ₦${earned.toLocaleString()} to bank account.`);
    triggerSound('coin');
  };

  // State Specialty Trade
  const handleStateSpecialtyTrade = () => {
    const trade = currentState.jobMarket;
    if (energy < trade.energy) {
      addLog('career', `Too exhausted for ${trade.specialtyJob}. Rest first!`);
      triggerSound('alert');
      return;
    }
    const earned = Math.floor(Math.random() * (trade.earnMax - trade.earnMin + 1) + trade.earnMin);
    setEnergy((e) => Math.max(0, e - trade.energy));
    setHunger((h) => Math.max(0, h - 10));
    applyMinorDelta(earned, 0, { title: `State Trade: ${trade.specialtyJob}`, category: 'job' });
    addLog('career', `State Trade Done: Executed ${trade.specialtyJob} in ${currentState.name}! Earned ₦${earned.toLocaleString()}.`);
    triggerSound('coin');
  };

  // Skill Course
  const handleEnrollCourse = (course: SkillTrainingCourse) => {
    if (skills.includes(course.id)) return;
    if (wallet.NGN < course.cost) {
      addLog('finance', `Insufficient funds for ${course.title}. Requires ₦${course.cost.toLocaleString()}.`);
      triggerSound('alert');
      return;
    }
    if (energy < course.energyReq) {
      addLog('career', `Need at least ${course.energyReq}% energy to study.`);
      triggerSound('alert');
      return;
    }

    applyMinorDelta(-course.cost, 0, { title: `Course Enrollment: ${course.title}`, category: 'education' });
    setEnergy((e) => Math.max(0, e - course.energyReq));
    setSkills((prev) => [...prev, course.id]);
    addLog('career', `Certification Achieved: Enrolled and completed ${course.title}! ${course.benefit}.`);
    triggerSound('stamp');
  };

  /* =========================================================================
     14. FOREX & REMITTANCES
     ========================================================================= */

  const [fxFromCurrency, setFxFromCurrency] = useState<CurrencyCode>('NGN');
  const [fxToCurrency, setFxToCurrency] = useState<CurrencyCode>('USD');
  const [fxAmountInput, setFxAmountInput] = useState<string>('153000');

  const calculateConversion = (amount: number, from: CurrencyCode, to: CurrencyCode): number => {
    if (from === to) return amount;
    let amountInNGN = 0;
    if (from === 'NGN') amountInNGN = amount;
    else amountInNGN = amount * fxRates[from as keyof ForexRates];

    if (to === 'NGN') return Math.floor(amountInNGN);
    return Math.floor((amountInNGN / fxRates[to as keyof ForexRates]) * 100) / 100;
  };

  const handleExecuteForexExchange = () => {
    const amt = parseFloat(fxAmountInput);
    if (isNaN(amt) || amt <= 0) return;

    const norm = currentUser ? ensureProfileWithMinorUnits(currentUser) : null;
    if ((fxFromCurrency === 'NGN' || fxFromCurrency === 'CAD') && (fxToCurrency === 'NGN' || fxToCurrency === 'CAD') && norm) {
      const sourceMinor = majorToMinor(amt);
      if (fxFromCurrency === 'NGN' && fxToCurrency === 'CAD') {
        const curNgn = parseMinorString(norm.ngnKobo, 0);
        if (curNgn < sourceMinor) {
          addLog('finance', 'Insufficient NGN balance to complete exchange.');
          triggerSound('alert');
          return;
        }
        const { creditCadCents } = computeFxNgnToCad(sourceMinor, fxRates.CAD || 960.54);
        const nextNgn = subtractMinorUnits(curNgn, sourceMinor);
        const nextCad = addMinorUnits(norm.cadCents || '0', creditCadCents);
        const updated: UserProfile = {
          ...norm,
          ngnKobo: nextNgn,
          cadCents: nextCad,
          bankNaira: minorToMajorNumber(nextNgn),
          cashNaira: 0,
          bankCAD: minorToMajorNumber(nextCad),
        };
        setWallet((w) => ({ ...w, NGN: updated.bankNaira || 0, CAD: updated.bankCAD || 0 }));
        setCurrentUser(updated);
        saveSession(updated);
        if (updated.uid) {
          syncProfileToCloud(updated.uid, {
            ngnKobo: updated.ngnKobo,
            cadCents: updated.cadCents,
            bankNaira: updated.bankNaira,
            cashNaira: 0,
            bankCAD: updated.bankCAD,
          }).catch(() => {});
        }
        addLog('finance', `Forex Bureau: Exchanged NGN ₦${amt.toLocaleString()} for CAD $${minorToMajorNumber(creditCadCents).toLocaleString()}.`);
        triggerSound('coin');
        return;
      }
      if (fxFromCurrency === 'CAD' && fxToCurrency === 'NGN') {
        const curCad = parseMinorString(norm.cadCents, 0);
        if (curCad < sourceMinor) {
          addLog('finance', 'Insufficient CAD balance to complete exchange.');
          triggerSound('alert');
          return;
        }
        const { creditNgnKobo } = computeFxCadToNgn(sourceMinor, fxRates.CAD || 960.54);
        const nextCad = subtractMinorUnits(curCad, sourceMinor);
        const nextNgn = addMinorUnits(norm.ngnKobo || '0', creditNgnKobo);
        const updated: UserProfile = {
          ...norm,
          ngnKobo: nextNgn,
          cadCents: nextCad,
          bankNaira: minorToMajorNumber(nextNgn),
          cashNaira: 0,
          bankCAD: minorToMajorNumber(nextCad),
        };
        setWallet((w) => ({ ...w, NGN: updated.bankNaira || 0, CAD: updated.bankCAD || 0 }));
        setCurrentUser(updated);
        saveSession(updated);
        if (updated.uid) {
          syncProfileToCloud(updated.uid, {
            ngnKobo: updated.ngnKobo,
            cadCents: updated.cadCents,
            bankNaira: updated.bankNaira,
            cashNaira: 0,
            bankCAD: updated.bankCAD,
          }).catch(() => {});
        }
        addLog('finance', `Forex Bureau: Exchanged CAD $${amt.toLocaleString()} for NGN ₦${minorToMajorNumber(creditNgnKobo).toLocaleString()}.`);
        triggerSound('coin');
        return;
      }
    }

    if (wallet[fxFromCurrency] < amt) {
      addLog('finance', `Insufficient ${fxFromCurrency} balance to complete exchange.`);
      triggerSound('alert');
      return;
    }

    const converted = calculateConversion(amt, fxFromCurrency, fxToCurrency);
    if (converted <= 0) return;

    const nextFromVal = Math.max(0, Math.round((wallet[fxFromCurrency] - amt) * 100) / 100);
    const nextToVal = Math.round((wallet[fxToCurrency] + converted) * 100) / 100;

    const nextWallet = {
      ...wallet,
      [fxFromCurrency]: nextFromVal,
      [fxToCurrency]: nextToVal,
    };
    setWallet(nextWallet);

    if (norm) {
      let nextNgnKobo = norm.ngnKobo || '0';
      let nextCadCents = norm.cadCents || '0';
      if (fxFromCurrency === 'NGN') nextNgnKobo = subtractMinorUnits(nextNgnKobo, majorToMinor(amt));
      if (fxToCurrency === 'NGN') nextNgnKobo = addMinorUnits(nextNgnKobo, majorToMinor(converted));
      if (fxFromCurrency === 'CAD') nextCadCents = subtractMinorUnits(nextCadCents, majorToMinor(amt));
      if (fxToCurrency === 'CAD') nextCadCents = addMinorUnits(nextCadCents, majorToMinor(converted));

      const updated: UserProfile = {
        ...norm,
        ngnKobo: nextNgnKobo,
        cadCents: nextCadCents,
        cashNaira: 0,
        bankNaira: minorToMajorNumber(nextNgnKobo),
        bankCAD: minorToMajorNumber(nextCadCents),
        cashUSD: nextWallet.USD,
        cashGBP: nextWallet.GBP,
        cashEUR: nextWallet.EUR,
      };
      setCurrentUser(updated);
      saveSession(updated);
      if (updated.uid) {
        syncProfileToCloud(updated.uid, {
          ngnKobo: updated.ngnKobo,
          cadCents: updated.cadCents,
          cashNaira: 0,
          bankNaira: updated.bankNaira,
          bankCAD: updated.bankCAD,
          cashUSD: updated.cashUSD,
          cashGBP: updated.cashGBP,
          cashEUR: updated.cashEUR,
        }).catch(() => {});
      }
    }

    addLog('finance', `Forex Bureau: Exchanged ${fxFromCurrency} ${amt.toLocaleString()} for ${fxToCurrency} ${converted.toLocaleString()} at live rate.`);
    triggerSound('coin');
  };

  const handleSendFamilyRemittance = (foreignCurr: CurrencyCode, amount: number) => {
    if (wallet[foreignCurr] < amount) {
      addLog('finance', `Insufficient ${foreignCurr} balance to send remittance.`);
      triggerSound('alert');
      return;
    }

    const rate = foreignCurr === 'NGN' ? 1 : fxRates[foreignCurr as keyof ForexRates];
    const nairaReceived = Math.round(amount * rate);

    if (foreignCurr === 'NGN') {
      applyMinorDelta(-amount, 0, { title: 'Family Remittance', category: 'transfer' });
    } else if (foreignCurr === 'CAD') {
      applyMinorDelta(0, 0, { title: 'Family Remittance (CAD)', category: 'transfer', deltaCADMajor: -amount });
    } else if (foreignCurr === 'USD') {
      applyMinorDelta(0, -amount);
    } else {
      setWallet((w) => ({
        ...w,
        [foreignCurr]: w[foreignCurr] - amount,
      }));
    }

    setFamilyHappiness((fh) => Math.min(100, fh + 20));
    setHappiness((h) => Math.min(100, h + 18));

    addLog(
      'remittance',
      `Remittance Sent Home: Sent ${foreignCurr} ${amount} (~₦${nairaReceived.toLocaleString()}) to family in Nigeria! Family prayed for your prosperity (+20% Family Karma, +18% Joy).`
    );
    triggerSound('coin');
  };

  const handleBuyLandAsset = (asset: NigerianLandAsset) => {
    if (ownedLandAssets.includes(asset.id)) return;
    if (wallet.NGN < asset.costNGN) {
      addLog('finance', `Insufficient Naira balance for ${asset.title}. Requires ₦${asset.costNGN.toLocaleString()}. Exchange foreign currency at Forex Bureau first!`);
      triggerSound('alert');
      return;
    }

    applyMinorDelta(-asset.costNGN, 0, { title: `Land Acquisition: ${asset.title}`, category: 'property' });
    setOwnedLandAssets((prev) => [...prev, asset.id]);
    setHappiness((h) => Math.min(100, h + 25));

    addLog(
      'remittance',
      `Land Acquired: Purchased ${asset.title} for ₦${asset.costNGN.toLocaleString()}! Generates passive lease returns (+₦${asset.passiveYieldPerDayNGN.toLocaleString()}/day).`
    );
    triggerSound('stamp');
  };

  /* =========================================================================
     15. PASSPORT & EMBASSY INTERVIEWS
     ========================================================================= */

  const handleApplyPassport = () => {
    const fee = 60000;
    if (wallet.NGN < fee) {
      addLog('immigration', `Insufficient funds for NIS Passport Capture. You need ₦${fee.toLocaleString()}.`);
      triggerSound('alert');
      return;
    }
    applyMinorDelta(-fee, 0, { title: 'NIS e-Passport Biometric Capture', category: 'immigration' });
    setPassportStatus('APPLYING');
    setPassportChecksDone(0);
    setPassportApplicationDay(gameDay);
    addLog('immigration', 'NIS Passport Office: NIN verified & Biometric capture completed (-₦60,000). Requires 5 manual status checks or 30 in-game days.');
    triggerSound('stamp');
  };

  const handleCheckPassportStatus = () => {
    if (passportStatus !== 'APPLYING') return;
    if (energy < 5) {
      addLog('immigration', 'Need at least 5% energy to queue at the immigration portal.');
      triggerSound('alert');
      return;
    }
    setEnergy((e) => Math.max(0, e - 5));

    if (Math.random() < 0.15) {
      setPassportStatus('FILE_LOST_DELAY');
      addLog('immigration', 'SYSTEM DELAY: NIS Alausa server downtime and physical file lost! Officer requested ₦10,000 file tracing fee.');
      triggerSound('alert');
      return;
    }

    const nextChecks = passportChecksDone + 1;
    setPassportChecksDone(nextChecks);
    if (nextChecks >= 5) {
      setPassportStatus('READY_FOR_COLLECTION');
      addLog('immigration', 'STATUS CHECK (5/5): Biometrics approved! Green 32-Page ECOWAS Passport is READY FOR COLLECTION.');
      triggerSound('stamp');
    } else {
      addLog('immigration', `STATUS CHECK (${nextChecks}/5): Dossier verified at NIS headquarters (${5 - nextChecks} checks remaining).`);
    }
  };

  const handlePayFileTracingFee = () => {
    if (wallet.NGN < 10000) {
      addLog('finance', 'Need ₦10,000 to settle the officer file tracing fee.');
      triggerSound('alert');
      return;
    }
    applyMinorDelta(-10000, 0, { title: 'NIS File Tracing Fee', category: 'immigration' });
    setPassportStatus('APPLYING');
    addLog('immigration', 'FILE RECOVERED: Paid ₦10,000 mobilization fee. Resumed status checking.');
    triggerSound('stamp');
  };

  const handleCollectPassport = () => {
    const randomBooklet = `A0${Math.floor(Math.random() * 899999 + 100000)}`;
    setPassportBookletNo(randomBooklet);
    setPassportStatus('OWNED');
    addLog('immigration', `PASSPORT ISSUED: Official 32-Page ECOWAS Green Passport collected! Booklet No: ${randomBooklet}.`);
    triggerSound('stamp');
  };

  const handleStartEmbassyApplication = (country: CountryData) => {
    if (passportStatus !== 'OWNED') {
      addLog('immigration', 'Embassy Refusal: You cannot apply for a foreign visa without an official, issued Nigerian Passport!');
      triggerSound('alert');
      return;
    }

    const feeInNGN = country.visaFeeUSD * fxRates.USD;
    if (wallet.USD < country.visaFeeUSD && wallet.NGN < feeInNGN) {
      addLog('finance', `Insufficient funds for non-refundable visa application fee ($${country.visaFeeUSD} or ~₦${Math.round(feeInNGN).toLocaleString()}).`);
      triggerSound('alert');
      return;
    }

    if (wallet.USD >= country.visaFeeUSD) {
      applyMinorDelta(0, -country.visaFeeUSD, { title: `Visa Application Fee (${country.name})`, category: 'immigration' });
    } else {
      applyMinorDelta(-feeInNGN, 0, { title: `Visa Application Fee (${country.name})`, category: 'immigration' });
    }

    setActiveInterviewCountry(country);
    setInterviewQuestionIndex(0);
    setInterviewScore(0);
    setInterviewOutcome(null);
    setShowInterviewModal(true);

    addLog('immigration', `NON-REFUNDABLE FEE PAID: Paid $${country.visaFeeUSD} for ${country.name} (${country.visaName}). Consular interview commenced.`);
    triggerSound('stamp');
  };

  const handleAnswerInterviewChoice = (score: number) => {
    const newScore = interviewScore + score;
    setInterviewScore(newScore);

    if (!activeInterviewCountry) return;

    if (interviewQuestionIndex < activeInterviewCountry.interviewQuestions.length - 1) {
      setInterviewQuestionIndex((prev) => prev + 1);
    } else {
      const fundsRatio = totalNetWorthNGN / activeInterviewCountry.proofOfFundsNGN;
      let proofScore = 0;
      if (fundsRatio >= 2.0) proofScore = 40;
      else if (fundsRatio >= 1.0) proofScore = 25;
      else if (fundsRatio >= 0.7) proofScore = -25;
      else proofScore = -70;

      const travelBonus = Math.min(20, travelHistory.length * 10);
      const eduBonus = skills.includes('degree') ? 15 : 0;
      const ieltsBonus = skills.includes('ielts_exam') ? 15 : 0;
      const luckRoll = Math.floor(Math.random() * 31) - 15;

      const totalScore = newScore + proofScore + travelBonus + eduBonus + ieltsBonus + luckRoll;
      const isApproved = fundsRatio >= 1.0 && totalScore >= 50;

      if (isApproved) {
        const expiry = gameDay + 180;
        setVisas((prev) => ({
          ...prev,
          [activeInterviewCountry.id]: {
            countryId: activeInterviewCountry.id,
            status: 'APPROVED',
            expiryDay: expiry,
          },
        }));

        setInterviewOutcome({
          approved: true,
          notice: `Congratulations! Consular Officer granted your ${activeInterviewCountry.visaName}. Visa Foil stamped into passport! Valid until Day ${expiry}.`,
          expiryDay: expiry,
        });

        addLog('immigration', `VISA APPROVED: ${activeInterviewCountry.name} granted entry & work clearance! Valid until Day ${expiry}.`);
        triggerSound('stamp');
      } else {
        let refusalReason = '';
        if (fundsRatio < 1.0) {
          refusalReason = `Insufficient Proof of Funds: Declared balance (₦${Math.round(totalNetWorthNGN).toLocaleString()}) is below statutory minimum (₦${activeInterviewCountry.proofOfFundsNGN.toLocaleString()}).`;
        } else {
          const reasons = activeInterviewCountry.rejectionReasons;
          refusalReason = reasons[Math.floor(Math.random() * reasons.length)];
        }

        setVisas((prev) => ({
          ...prev,
          [activeInterviewCountry.id]: {
            countryId: activeInterviewCountry.id,
            status: 'REJECTED',
            rejectionNotice: refusalReason,
          },
        }));

        setInterviewOutcome({
          approved: false,
          notice: `VISA APPLICATION REFUSED: ${refusalReason} The non-refundable fee of $${activeInterviewCountry.visaFeeUSD} is forfeited. You must save up to re-apply.`,
        });

        addLog('immigration', `VISA REFUSED (${activeInterviewCountry.name}): ${refusalReason} Application fee forfeited.`);
        triggerSound('alert');
      }
    }
  };

  /* =========================================================================
     16. FLIGHT BOOKING & OFFICIAL RELOCATION
     ========================================================================= */

  const handleBookFlightRelocate = (country: CountryData) => {
    if (passportStatus !== 'OWNED') {
      addLog('travel', 'Airport Desk: Boarding denied. No valid Nigerian Passport presented.');
      triggerSound('alert');
      return;
    }

    const visa = visas[country.id];
    if (!visa || visa.status !== 'APPROVED' || (visa.expiryDay && gameDay > visa.expiryDay)) {
      addLog('travel', `Airport Desk: Boarding denied. No valid/unexpired visa for ${country.name}.`);
      triggerSound('alert');
      return;
    }

    const ticketCostNGN = country.flightTicketUSD * fxRates.USD;
    if (wallet.USD < country.flightTicketUSD && wallet.NGN < ticketCostNGN) {
      addLog('finance', `Cannot afford flight ticket to ${country.name} ($${country.flightTicketUSD} or ~₦${Math.round(ticketCostNGN).toLocaleString()}).`);
      triggerSound('alert');
      return;
    }

    if (wallet.USD >= country.flightTicketUSD) {
      applyMinorDelta(0, -country.flightTicketUSD, { title: `International Flight to ${country.name}`, category: 'flight' });
    } else {
      applyMinorDelta(-ticketCostNGN, 0, { title: `International Flight to ${country.name}`, category: 'flight' });
    }

    const nextStateId = country.id === 'canada' ? 'canada' : currentState.id;
    if (country.id === 'canada') {
      setCurrentState(CANADA_STATE_DATA as any);
    }
    setLocationMode('INTERNATIONAL');
    setInternationalCountry(country);
    setLegalStatus('LEGAL_RESIDENT');
    setHappiness((h) => Math.min(100, h + 35));
    persistTravelLocationRef.current?.({
      nextStateId,
      nextLocationMode: 'INTERNATIONAL',
      nextInternationalCountry: country,
      nextLegalStatus: 'LEGAL_RESIDENT',
    });

    const tripEntry = `${country.name} (${country.city}) - Lawful Visa`;
    if (!travelHistory.includes(tripEntry)) {
      setTravelHistory((prev) => [...prev, tripEntry]);
    }

    addLog('travel', `OFFICIAL FLIGHT DEPARTED: Arrived in ${country.city}, ${country.name}! Lawful resident status activated (+35% joy).`);
    triggerSound('plane');
  };

  const handleReturnFlightToNigeria = () => {
    const returnCostUSD = 600;
    const returnCostNGN = returnCostUSD * fxRates.USD;

    if (wallet.USD < returnCostUSD && wallet.NGN < returnCostNGN) {
      addLog('finance', `Return flight to Lagos costs $${returnCostUSD}. Insufficient funds.`);
      triggerSound('alert');
      return;
    }

    if (wallet.USD >= returnCostUSD) {
      applyMinorDelta(0, -returnCostUSD, { title: 'Return Flight to Lagos (LOS)', category: 'flight' });
    } else {
      applyMinorDelta(-returnCostNGN, 0, { title: 'Return Flight to Lagos (LOS)', category: 'flight' });
    }

    const lagosHome = resolveFullStateData('lagos');
    setCurrentState(lagosHome);
    setLocationMode('NIGERIA');
    setInternationalCountry(null);
    setLegalStatus('CITIZEN_NIGERIA');
    setHappiness((h) => Math.min(100, h + 10));
    persistTravelLocationRef.current?.({
      nextStateId: lagosHome.id,
      nextLocationMode: 'NIGERIA',
      nextInternationalCountry: null,
      nextLegalStatus: 'CITIZEN_NIGERIA',
    });

    addLog('travel', 'Landed back at Murtala Muhammed International Airport Lagos (LOS). Welcome back home to Nigeria!');
    triggerSound('plane');
  };

  const handleInterstateTravel = (targetState: NigeriaStateData) => {
    const trip = calculateInterstateTrip(currentState.id, targetState.id, currentState.name, targetState.name);
    const fare = trip.fareNGN;
    if (wallet.NGN < fare) {
      addLog(
        'finance',
        `Interstate coach (${trip.busOperator}) to ${targetState.name} costs ₦${fare.toLocaleString()} (${trip.distanceKm} km, ~${trip.travelTimeFormatted}). Insufficient balance.`
      );
      triggerSound('alert');
      showToast(`Insufficient balance for ticket to ${targetState.name} (₦${fare.toLocaleString()}).`);
      return;
    }
    const resolvedTarget = resolveFullStateData(targetState.id, targetState);
    applyMinorDelta(-fare, 0, { title: `Interstate Coach to ${targetState.name}`, category: 'travel' });
    setEnergy((e) => Math.max(10, e - 10));
    setCurrentState(resolvedTarget);
    setLocationMode('NIGERIA');
    setInternationalCountry(null);
    setShowInterstateModal(false);
    persistTravelLocationRef.current?.({
      nextStateId: resolvedTarget.id,
      nextLocationMode: 'NIGERIA',
      nextInternationalCountry: null,
      nextLegalStatus: 'CITIZEN_NIGERIA',
    });
    addLog(
      'travel',
      `Interstate Coach (${trip.busOperator}): Traveled from ${currentState.name} to ${targetState.name} (${trip.distanceKm} km, ~${trip.travelTimeFormatted}) — "${targetState.slogan}". (-₦${fare.toLocaleString()}).`
    );
    triggerSound('stamp');
    showToast(`Arrived in ${targetState.name} State!`);
  };

  /* =========================================================================
     MAP & TRAVEL 2D VISUALIZER HANDLERS
     ========================================================================= */

  const handleMapTravelBus = (targetState: NigeriaStateData, fare: number) => {
    if (wallet.NGN < fare) {
      addLog('finance', `Cannot afford bus to ${targetState.name} (₦${fare.toLocaleString()}).`);
      triggerSound('alert');
      showToast('Insufficient Naira balance for bus fare.');
      return;
    }
    if (energy < 20) {
      addLog('career', 'Too physically exhausted for a long interstate bus trip. Rest first!');
      triggerSound('alert');
      showToast('Too exhausted for 6-hour bus trip.');
      return;
    }

    applyMinorDelta(-fare, 0, { title: `Interstate Bus: ${currentState.name} -> ${targetState.name}`, category: 'travel' });
    setEnergy((e) => Math.max(10, e - 20));
    setHunger((h) => Math.max(10, h - 25));
    setHappiness((hp) => Math.min(100, hp + 5));
    setGameHour((hr) => {
      const next = hr + 6;
      if (next >= 24) {
        setGameDay((d) => d + 1);
        return next - 24;
      }
      return next;
    });

    const resolvedTarget = resolveFullStateData(targetState.id, targetState);
    setCurrentState(resolvedTarget);
    setLocationMode('NIGERIA');
    setInternationalCountry(null);
    persistTravelLocationRef.current?.({
      nextStateId: resolvedTarget.id,
      nextLocationMode: 'NIGERIA',
      nextInternationalCountry: null,
      nextLegalStatus: 'CITIZEN_NIGERIA',
    });
    const tripEntry = `Interstate Bus: ${currentState.name} → ${targetState.name}`;
    setTravelHistory((prev) => [...prev, tripEntry]);
    addLog(
      'travel',
      `Interstate Commercial Bus: Boarded Peace Mass / GIGM coach from ${currentState.name} to ${targetState.name} (-₦${fare.toLocaleString()}, +6 hrs). Reached ${targetState.capital}!`
    );
    showToast(`Arrived in ${targetState.name} State (${targetState.capital})!`);
    triggerSound('stamp');
  };

  const handleMapTravelFlight = (targetState: NigeriaStateData, fare: number) => {
    if (wallet.NGN < fare) {
      addLog('finance', `Cannot afford domestic flight to ${targetState.name} (₦${fare.toLocaleString()}).`);
      triggerSound('alert');
      showToast('Insufficient Naira for domestic flight ticket.');
      return;
    }
    if (energy < 5) {
      addLog('career', 'Too fatigued for airport check-in.');
      triggerSound('alert');
      return;
    }

    applyMinorDelta(-fare, 0, { title: `Domestic Flight: ${currentState.name} -> ${targetState.name}`, category: 'flight' });
    setEnergy((e) => Math.max(10, e - 5));
    setHunger((h) => Math.max(10, h - 5));
    setHappiness((hp) => Math.min(100, hp + 15));
    setGameHour((hr) => {
      const next = hr + 1;
      if (next >= 24) {
        setGameDay((d) => d + 1);
        return 0;
      }
      return next;
    });

    const resolvedTarget = resolveFullStateData(targetState.id, targetState);
    setCurrentState(resolvedTarget);
    setLocationMode('NIGERIA');
    setInternationalCountry(null);
    persistTravelLocationRef.current?.({
      nextStateId: resolvedTarget.id,
      nextLocationMode: 'NIGERIA',
      nextInternationalCountry: null,
      nextLegalStatus: 'CITIZEN_NIGERIA',
    });
    const tripEntry = `Domestic Flight: ${currentState.name} → ${targetState.name}`;
    setTravelHistory((prev) => [...prev, tripEntry]);
    addLog(
      'travel',
      `Domestic Flight (Air Peace / Ibom Air): Express flight from ${currentState.name} to ${targetState.capital}, ${targetState.name} (-₦${fare.toLocaleString()}, +15 joy). Welcome!`
    );
    showToast(`Landed in ${targetState.capital}, ${targetState.name} via Domestic Flight!`);
    triggerSound('plane');
  };

  /* =========================================================================
     LOCAL STORAGE SAVE / LOAD / AUTO-SAVE ENGINE
     ========================================================================= */

  const buildCurrentSaveState = useCallback((): SavedGameState => {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      savedAtFormatted: new Date().toLocaleString(),
      playerName,
      birthStateId: birthState.id,
      currentStateId: currentState.id,
      locationMode,
      internationalCountryId: internationalCountry?.id || null,
      legalStatus,
      undocumentedDaysAbroad,
      gameDay,
      gameHour,
      energy,
      hunger,
      thirst,
      health,
      happiness,
      familyHappiness,
      wallet,
      fxRates,
      fxTrends,
      ownedLandAssets,
      passportStatus,
      passportChecksDone,
      passportApplicationDay,
      passportBookletNo,
      visas,
      skills,
      travelHistory,
      streetProgression,
      ownedProperties,
      activeHome,
      ownedVehicles,
      activeVehicle,
      investments,
      terminalLogs,
    };
  }, [
    playerName,
    birthState,
    currentState,
    locationMode,
    internationalCountry,
    legalStatus,
    undocumentedDaysAbroad,
    gameDay,
    gameHour,
    energy,
    hunger,
    thirst,
    health,
    happiness,
    familyHappiness,
    wallet,
    fxRates,
    fxTrends,
    ownedLandAssets,
    passportStatus,
    passportChecksDone,
    passportApplicationDay,
    passportBookletNo,
    visas,
    skills,
    travelHistory,
    streetProgression,
    ownedProperties,
    activeHome,
    ownedVehicles,
    activeVehicle,
    investments,
    terminalLogs,
  ]);

  const restoreSavedState = useCallback((saved: SavedGameState & {
    ownedProperties?: PropertyAsset[];
    activeHome?: PropertyAsset | null;
    ownedVehicles?: VehicleAsset[];
    activeVehicle?: VehicleAsset | null;
    investments?: InvestmentAsset[];
  }) => {
    const bState = resolveFullStateData(saved.birthStateId);
    const cState = resolveFullStateData(saved.currentStateId || saved.birthStateId, bState);
    const intlCountry = saved.internationalCountryId === 'canada' || cState.id === 'canada'
      ? DESTINATION_COUNTRIES.find((c) => c.id === 'canada') || null
      : null;
    const resolvedMode: 'NIGERIA' | 'INTERNATIONAL' =
      cState.id === 'canada' || !!intlCountry ? 'INTERNATIONAL' : 'NIGERIA';

    setPlayerName(saved.playerName || 'Citizen');
    setBirthState(bState);
    setCurrentState(cState);
    setLocationMode(resolvedMode);
    setInternationalCountry(intlCountry);
    setLegalStatus(saved.legalStatus || (resolvedMode === 'INTERNATIONAL' ? 'LEGAL_RESIDENT' : 'CITIZEN_NIGERIA'));
    setUndocumentedDaysAbroad(saved.undocumentedDaysAbroad || 0);
    setGameDay(saved.gameDay || 1);
    setGameHour(saved.gameHour || 8);
    setEnergy(saved.energy ?? 85);
    setHunger(saved.hunger ?? 80);
    setThirst(saved.thirst ?? 95);
    setHealth(saved.health ?? 95);
    setHappiness(saved.happiness ?? 75);
    setFamilyHappiness(saved.familyHappiness ?? 65);
    setWallet(saved.wallet || { NGN: 95000, USD: 0, GBP: 0, EUR: 0, CAD: 0 });
    setFxRates(saved.fxRates || { USD: 1530, GBP: 1980, EUR: 1660, CAD: 1120 });
    setFxTrends(saved.fxTrends || { USD: 'stable', GBP: 'stable', EUR: 'stable', CAD: 'stable' });
    setOwnedLandAssets(saved.ownedLandAssets || []);
    setPassportStatus(saved.passportStatus || 'NOT_APPLIED');
    setPassportChecksDone(saved.passportChecksDone || 0);
    setPassportApplicationDay(saved.passportApplicationDay || 0);
    setPassportBookletNo(saved.passportBookletNo || '');
    setVisas(saved.visas || {
      uk: { countryId: 'uk', status: 'NONE' },
      usa: { countryId: 'usa', status: 'NONE' },
      canada: { countryId: 'canada', status: 'NONE' },
      germany: { countryId: 'germany', status: 'NONE' },
      uae: { countryId: 'uae', status: 'NONE' },
      ghana: { countryId: 'ghana', status: 'NONE' },
    });
    setSkills(saved.skills || []);
    setTravelHistory(saved.travelHistory || []);
    if (saved.streetProgression) {
      setStreetProgression(normalizeStreetProgression(saved.streetProgression));
    }
    const fallbackStateId = normalizeStateId(cState?.id || bState?.id) || 'lagos';
    if (Array.isArray(saved.ownedProperties)) {
      setOwnedProperties(
        saved.ownedProperties.map((p) => ({
          ...p,
          stateId: normalizeStateId(p.stateId) || fallbackStateId,
        }))
      );
    }
    if (saved.activeHome !== undefined) {
      setActiveHome(
        saved.activeHome
          ? {
              ...saved.activeHome,
              stateId: normalizeStateId(saved.activeHome.stateId) || fallbackStateId,
            }
          : null
      );
    }
    if (Array.isArray(saved.ownedVehicles)) setOwnedVehicles(saved.ownedVehicles);
    if (saved.activeVehicle !== undefined) setActiveVehicle(saved.activeVehicle);
    if (Array.isArray(saved.investments)) setInvestments(saved.investments);
    if (saved.terminalLogs && saved.terminalLogs.length > 0) {
      setTerminalLogs(saved.terminalLogs);
    }
  }, []);

  const buildCloudSaveSnapshot = useCallback((): CloudGameSaveDoc['saveData'] => {
    return {
      ...buildCurrentSaveState(),
      ownedProperties,
      activeHome,
      ownedVehicles,
      activeVehicle,
      investments,
    };
  }, [buildCurrentSaveState, ownedProperties, activeHome, ownedVehicles, activeVehicle, investments]);

  flushPropertySaveRef.current = (nextOwned, nextActive) => {
    const baseSnapshot = buildCloudSaveSnapshot();
    const updatedSnapshot: CloudGameSaveDoc['saveData'] = {
      ...baseSnapshot,
      savedAt: new Date().toISOString(),
      savedAtFormatted: new Date().toLocaleString(),
      ownedProperties: nextOwned,
      activeHome: nextActive,
    };
    saveGameState(updatedSnapshot);
    const uid = auth.currentUser?.uid || currentUser?.uid;
    if (uid && auth.currentUser && auth.currentUser.emailVerified) {
      syncGameSaveToCloud({
        uid,
        saveState: updatedSnapshot,
        knownVersion: cloudSaveVersionRef.current,
        clientUpdatedAtMs: Date.now(),
      })
        .then((res) => {
          if (res.status === 'SYNCED') {
            cloudSaveVersionRef.current = res.version;
            setCloudSyncStatus('synced');
            setLastAutoSaveTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
          }
        })
        .catch(() => {});
    }
  };

  const persistTravelLocationRef = useRef<
    ((params: {
      nextStateId: string;
      nextLocationMode: 'NIGERIA' | 'INTERNATIONAL';
      nextInternationalCountry: CountryData | null;
      nextLegalStatus?: LegalStatus;
    }) => void) | null
  >(null);

  persistTravelLocationRef.current = ({
    nextStateId,
    nextLocationMode,
    nextInternationalCountry,
    nextLegalStatus,
  }) => {
    const cleanCountry =
      nextLocationMode === 'INTERNATIONAL'
        ? nextInternationalCountry?.id || (nextStateId === 'canada' ? 'canada' : 'nigeria')
        : nextStateId === 'canada'
        ? 'canada'
        : 'nigeria';

    const baseSnapshot = buildCloudSaveSnapshot();
    const updatedSnapshot: CloudGameSaveDoc['saveData'] = {
      ...baseSnapshot,
      savedAt: new Date().toISOString(),
      savedAtFormatted: new Date().toLocaleString(),
      currentStateId: nextStateId,
      locationMode: nextLocationMode,
      internationalCountryId: nextInternationalCountry?.id || (nextStateId === 'canada' ? 'canada' : null),
      legalStatus: nextLegalStatus || baseSnapshot.legalStatus,
    };
    saveGameState(updatedSnapshot);

    if (currentUser) {
      const nextProfile: UserProfile = {
        ...currentUser,
        lastLocationStateId: nextStateId,
        currentCountry: cleanCountry,
      };
      setCurrentUser(nextProfile);
      saveSession(nextProfile);

      const uid = auth.currentUser?.uid || nextProfile.uid;
      if (uid && auth.currentUser && auth.currentUser.emailVerified) {
        syncProfileToCloud(uid, {
          lastLocationStateId: nextStateId,
          currentCountry: cleanCountry,
        }).catch(() => {});

        syncGameSaveToCloud({
          uid,
          saveState: updatedSnapshot,
          knownVersion: cloudSaveVersionRef.current,
          clientUpdatedAtMs: Date.now(),
        })
          .then((res) => {
            if (res.status === 'SYNCED') {
              cloudSaveVersionRef.current = res.version;
              setCloudSyncStatus('synced');
            }
          })
          .catch(() => {});
      }
    }
  };

  const performCloudSaveSync = useCallback(async (profileToSync?: UserProfile | null, forceOverwrite = false) => {
    const uid = auth.currentUser?.uid || profileToSync?.uid || currentUser?.uid;
    if (!uid || !auth.currentUser || !auth.currentUser.emailVerified) return;

    const targetProfile = profileToSync || currentUser;
    const saveSnap = buildCloudSaveSnapshot();
    const { savedAt: _sa, savedAtFormatted: _saf, ...stableSave } = saveSnap as any;
    const digest = JSON.stringify({
      uid,
      ngnKobo: targetProfile?.ngnKobo,
      cadCents: targetProfile?.cadCents,
      savNgn: targetProfile?.savingsNgnKobo,
      savCad: targetProfile?.savingsCadCents,
      loc: targetProfile?.lastLocationStateId,
      invLen: targetProfile?.inventory?.length || 0,
      rcptLen: targetProfile?.receipts?.length || 0,
      lapLen: targetProfile?.ownedLaptops?.length || 0,
      docLen: targetProfile?.ownedDocuments?.length || 0,
      stableSave,
    });

    const now = Date.now();
    if (
      !forceOverwrite &&
      digest === lastCloudSyncDigestRef.current &&
      now - lastCloudSyncAtRef.current < 300_000
    ) {
      return;
    }
    if (!forceOverwrite && now - lastCloudSyncAtRef.current < 15_000) {
      return;
    }

    setCloudSyncStatus('syncing');
    try {
      if (targetProfile) {
        await syncProfileToCloud(uid, targetProfile);
      }

      const knownVersion = forceOverwrite
        ? Math.max(cloudSaveVersionRef.current, saveConflictData?.version || 0)
        : cloudSaveVersionRef.current;

      const result = await syncGameSaveToCloud({
        uid,
        saveState: saveSnap,
        knownVersion,
        clientUpdatedAtMs: now,
      });

      if (result.status === 'SYNCED') {
        lastCloudSyncDigestRef.current = digest;
        lastCloudSyncAtRef.current = now;
        cloudSaveVersionRef.current = result.version;
        setSaveConflictData(null);
        setCloudSyncStatus('synced');
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastAutoSaveTime(timeStr);
      } else if (result.status === 'CONFLICT_CLOUD_NEWER' && result.newerCloudSave) {
        setCloudSyncStatus('conflict');
        setSaveConflictData(result.newerCloudSave);
        showToast('Newer cloud save detected from another device! Please resolve conflict.');
      } else {
        setCloudSyncStatus('offline');
      }
    } catch {
      setCloudSyncStatus('offline');
    }
  }, [currentUser, buildCloudSaveSnapshot, saveConflictData, showToast]);

  const handleManualSave = () => {
    const saveObj = buildCurrentSaveState();
    const ok = saveGameState(saveObj);
    if (ok) {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastAutoSaveTime(timeStr);
      showToast('Game saved locally & syncing to cloud...');
      addLog('save', `Manual Save: Character "${playerName}" saved at Day ${gameDay} (${String(gameHour).padStart(2, '0')}:00).`);
      triggerSound('stamp');
      performCloudSaveSync();
    } else {
      showToast('Failed to save to local storage.');
    }
  };

  const handleAutoSave = useCallback(() => {
    if (isPaused) return;
    const saveObj = buildCurrentSaveState();
    const ok = saveGameState(saveObj);
    if (ok) {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastAutoSaveTime(timeStr);
    }
  }, [isPaused, buildCurrentSaveState]);

  // 30-Second Auto-Save Interval Engine
  useEffect(() => {
    if (!currentUser) return;
    const timer = setInterval(() => {
      handleAutoSave();
    }, 30000);
    return () => clearInterval(timer);
  }, [currentUser, handleAutoSave]);

  const handleExportSave = () => {
    const saveObj = buildCurrentSaveState();
    exportSaveFile(saveObj);
    showToast(`Save exported as JSON for ${playerName}!`);
    addLog('save', `Exported save file backup (${playerName}_day${gameDay}.json).`);
  };

  const handleImportSave = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importSaveFile(file);
      restoreSavedState(imported);
      saveGameState(imported);
      setShowStorageModal(false);
      showToast(`Successfully imported save for ${imported.playerName}!`);
      addLog('save', `Imported save file from external JSON. Progress restored to Day ${imported.gameDay}.`);
      triggerSound('stamp');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid JSON file';
      showToast(`Import failed: ${message}`);
      triggerSound('alert');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleContinueSavedGame = () => {
    if (savedGamePreview) {
      restoreSavedState(savedGamePreview);
      addLog('save', `Welcome back, ${savedGamePreview.playerName}! Resumed saved journey at Day ${savedGamePreview.gameDay}.`);
      showToast(`Welcome back, ${savedGamePreview.playerName}!`);
      triggerSound('stamp');
    }
    setShowWelcomeBackModal(false);
  };

  const handleStartFreshFromWelcome = () => {
    clearSavedGame();
    setShowWelcomeBackModal(false);
    handleNewGame();
    showToast('Started brand new life! Previous save erased.');
  };

  const handleNewGame = () => {
    // Wipe previous save from storage when starting fresh
    clearSavedGame();

    const randomPick = ALL_36_NIGERIAN_STATES[Math.floor(Math.random() * ALL_36_NIGERIAN_STATES.length)];
    setBirthState(randomPick);
    setCurrentState(randomPick);
    setLocationMode('NIGERIA');
    setInternationalCountry(null);
    setLegalStatus('CITIZEN_NIGERIA');
    setUndocumentedDaysAbroad(0);

    setGameDay(1);
    setGameHour(8);
    setEnergy(85);
    setHunger(80);
    setThirst(95);
    setHealth(95);
    setHappiness(75);
    setFamilyHappiness(65);

    setWallet({ NGN: 95000, USD: 0, GBP: 0, EUR: 0, CAD: 0 });
    setFxRates({ USD: 1530, GBP: 1980, EUR: 1660, CAD: 1120 });

    setPassportStatus('NOT_APPLIED');
    setPassportChecksDone(0);
    setPassportApplicationDay(0);
    setPassportBookletNo('');

    setVisas({
      uk: { countryId: 'uk', status: 'NONE' },
      usa: { countryId: 'usa', status: 'NONE' },
      canada: { countryId: 'canada', status: 'NONE' },
      germany: { countryId: 'germany', status: 'NONE' },
      uae: { countryId: 'uae', status: 'NONE' },
      ghana: { countryId: 'ghana', status: 'NONE' },
    });

    setSkills([]);
    setOwnedLandAssets([]);
    setOwnedProperties([]);
    setActiveHome(null);
    setOwnedVehicles([]);
    setActiveVehicle(null);
    setInvestments(AVAILABLE_INVESTMENTS);
    setShowNewGameModal(false);
    setShowClinicModal(false);
    setShowStorageModal(false);
    setDeportationNotice(null);
    setSmugglingOutcome(null);
    setLegalizationResult(null);

    setTerminalLogs([
      {
        id: `ng-${Date.now()}`,
        timestamp: 'Day 1 · 08:00',
        category: 'immigration',
        text: `New Life Initialized! Born in ${randomPick.name} State (${randomPick.capital}) — "${randomPick.slogan}". Starting balance ₦95,000.`,
      },
    ]);

    triggerSound('stamp');
  };

  const applyAuthenticatedSession = useCallback(
    (profile: UserProfile, spawnState: any, cloudSave?: CloudGameSaveDoc | null) => {
      const isOwner = isStrictOwnerProfile(profile);
      let hydratedProfile: UserProfile = ensureProfileWithMinorUnits(profile);
      const needsOneTimeNigeriaReturn =
        !hydratedProfile.migratedToNigeriaOriginalStateV1 &&
        (String(hydratedProfile.currentCountry || '').toLowerCase() !== 'nigeria' ||
          String(hydratedProfile.lastLocationStateId || '').toLowerCase() === 'canada' ||
          String(cloudSave?.saveData?.currentStateId || '').toLowerCase() === 'canada' ||
          cloudSave?.saveData?.locationMode === 'INTERNATIONAL');

      const originalBirthId = hydratedProfile.spawnStateId || spawnState?.id || 'lagos';
      if (needsOneTimeNigeriaReturn) {
        hydratedProfile = {
          ...hydratedProfile,
          lastLocationStateId: originalBirthId,
          currentCountry: 'nigeria',
          migratedToNigeriaOriginalStateV1: true,
        };
        if (hydratedProfile.uid) {
          syncProfileToCloud(hydratedProfile.uid, {
            lastLocationStateId: originalBirthId,
            currentCountry: 'nigeria',
            migratedToNigeriaOriginalStateV1: true,
          }).catch(() => {});
        }
      }

      setPendingVerificationEmail(null);
      setSuspendedNoticeReason(null);
      setCurrentUser(hydratedProfile);
      setPlayerName(`${hydratedProfile.firstName || hydratedProfile.username} ${hydratedProfile.lastName || ''}`.trim());
      saveSession(hydratedProfile);

      if (cloudSave && cloudSave.saveData) {
        cloudSaveVersionRef.current = cloudSave.version || 1;
        const resolvedSaveStateId = needsOneTimeNigeriaReturn
          ? originalBirthId
          : cloudSave.saveData.currentStateId || hydratedProfile.lastLocationStateId || hydratedProfile.spawnStateId || 'lagos';
        const mergedSaveData = {
          ...cloudSave.saveData,
          currentStateId: resolvedSaveStateId,
          locationMode: needsOneTimeNigeriaReturn ? ('NIGERIA' as const) : cloudSave.saveData.locationMode,
          internationalCountryId: needsOneTimeNigeriaReturn ? null : cloudSave.saveData.internationalCountryId,
        };
        restoreSavedState(mergedSaveData);
        const syncedNGN = minorToMajorNumber(hydratedProfile.ngnKobo || '0');
        const syncedCAD = minorToMajorNumber(hydratedProfile.cadCents || '0');
        setWallet((w) => ({
          ...w,
          NGN: hydratedProfile.ngnKobo ? syncedNGN : w.NGN,
          CAD: hydratedProfile.cadCents ? syncedCAD : (cloudSave.saveData.wallet?.CAD ?? w.CAD),
        }));
        saveGameState(mergedSaveData);
        setCloudSyncStatus('synced');
      } else {
        cloudSaveVersionRef.current = 0;
        const targetLocId = (hydratedProfile?.lastLocationStateId || spawnState?.id || hydratedProfile?.spawnStateId || 'lagos').toLowerCase().trim();
        const targetCountry = String(hydratedProfile?.currentCountry || (targetLocId === 'canada' ? 'canada' : 'nigeria')).toLowerCase().trim();
        const birthResolved = resolveFullStateData(hydratedProfile?.spawnStateId || spawnState?.id || 'lagos');
        setBirthState(birthResolved);

        if (targetLocId === 'canada' || targetCountry === 'canada') {
          setLocationMode('INTERNATIONAL');
          setCurrentState(CANADA_STATE_DATA as any);
          setInternationalCountry(DESTINATION_COUNTRIES.find((c) => c.id === 'canada') || null);
          setLegalStatus('LEGAL_RESIDENT');
        } else {
          setLocationMode('NIGERIA');
          setInternationalCountry(null);
          setCurrentState(resolveFullStateData(targetLocId));
          setLegalStatus('CITIZEN_NIGERIA');
        }

        setWallet({
          NGN: minorToMajorNumber(hydratedProfile.ngnKobo || '0'),
          USD: hydratedProfile.cashUSD || 0,
          GBP: hydratedProfile.cashGBP || 0,
          EUR: hydratedProfile.cashEUR || 0,
          CAD: minorToMajorNumber(hydratedProfile.cadCents || '0'),
        });
        setEnergy(hydratedProfile.energy ?? 100);
        setHunger(hydratedProfile.hunger ?? 90);
        setThirst(hydratedProfile.thirst ?? 95);
        setHappiness(hydratedProfile.happiness ?? 85);

        if (isOwner) {
          const ownerVilla: PropertyAsset = {
            id: 'owner_banana_island_villa',
            title: 'Banana Island 7-Bedroom Waterfront Mansion',
            type: 'villa',
            stateId: 'lagos',
            neighborhood: 'Banana Island, Ikoyi, Lagos',
            annualRent: 120000000,
            buyPrice: 1500000000,
            icon: '🏰',
            desc: 'Grand palatial waterfront estate with private yacht jetty, infinity pool, smart elevator, and helipad.',
            roomsCount: 7,
            floorsCount: 3,
            isOwned: true,
            x: 82,
            y: 28,
          };
          const ownerRide: VehicleAsset = {
            id: 'owner_rolls_royce',
            name: 'Rolls-Royce Phantom VIII Mansory Edition',
            type: 'hyper_luxury',
            price: 850000000,
            speed: '280 km/h',
            prestige: 100,
            icon: '👑',
            desc: 'Bespoke Starlight ceiling, bulletproof executive luxury cruiser.',
            isOwned: true,
          };
          setOwnedProperties([ownerVilla]);
          setActiveHome(ownerVilla);
          setOwnedVehicles([ownerRide]);
          setActiveVehicle(ownerRide);
        } else {
          const userStateId = hydratedProfile.spawnStateId || 'lagos';
          let starterHouse: PropertyAsset;
          if (hydratedProfile.socialClass === 'nepo') {
            starterHouse = {
              id: `starter_nepo_home_${hydratedProfile.username}`,
              title: `${hydratedProfile.firstName}'s Luxury Villa & Compound`,
              type: 'villa',
              stateId: userStateId,
              neighborhood: userStateId === 'lagos' ? 'Lekki Phase 1' : 'Maitama District',
              annualRent: 12000000,
              buyPrice: 180000000,
              icon: '🏰',
              desc: 'Two-story private luxury duplex villa with swimming pool, generator house and gated perimeter.',
              roomsCount: 5,
              floorsCount: 2,
              isOwned: true,
              x: 72,
              y: 32,
            };
          } else if (hydratedProfile.socialClass === 'mapo') {
            starterHouse = {
              id: `starter_mapo_home_${hydratedProfile.username}`,
              title: `${hydratedProfile.firstName}'s 4-Bedroom Flat Residence`,
              type: 'flat',
              stateId: userStateId,
              neighborhood: userStateId === 'lagos' ? 'Surulere High Street' : 'Garki Area 2',
              annualRent: 2500000,
              buyPrice: 45000000,
              icon: '🏢',
              desc: 'Spacious serviced 4-bedroom flat with dedicated prepaid meter and balcony.',
              roomsCount: 4,
              floorsCount: 1,
              isRented: true,
              x: 48,
              y: 46,
            };
          } else {
            starterHouse = {
              id: `starter_lapo_home_${hydratedProfile.username}`,
              title: `${hydratedProfile.firstName}'s Self-Contain Apartment`,
              type: 'self_contain',
              stateId: userStateId,
              neighborhood: userStateId === 'lagos' ? 'Yaba Tech Corridor' : 'Kubwa Suburb',
              annualRent: 400000,
              buyPrice: 9000000,
              icon: '🏠',
              desc: 'Neat self-contain apartment with ensuite bathroom, water tank and front veranda.',
              roomsCount: 1,
              floorsCount: 1,
              isRented: true,
              x: 32,
              y: 68,
            };
          }
          setOwnedProperties([starterHouse]);
          setActiveHome(starterHouse);
        }
      }

      // Sync with server-authoritative economy ledger (NUBAN, BigInt minor units, receipts, WAT settlements)
      syncEconomyAccount(hydratedProfile).then((syncRes) => {
        if (!syncRes.success || !syncRes.account) return;
        const srv = syncRes.account;
        setCurrentUser((prev) => {
          if (!prev) return prev;
          const merged = ensureProfileWithMinorUnits({
            ...prev,
            walletAccountNumber: srv.walletAccountNumber || prev.walletAccountNumber,
            ngnKobo: srv.ngnKobo || prev.ngnKobo,
            cadCents: srv.cadCents || prev.cadCents,
            savingsNgnKobo: srv.savingsNgnKobo || prev.savingsNgnKobo,
            savingsCadCents: srv.savingsCadCents || prev.savingsCadCents,
            migratedToNigeriaOriginalStateV1: srv.migratedToNigeriaOriginalStateV1 ?? prev.migratedToNigeriaOriginalStateV1,
            immigrationStatus: (srv.immigrationStatus as UserProfile['immigrationStatus']) || prev.immigrationStatus,
            ownedClothing: srv.ownedClothing?.length ? srv.ownedClothing : prev.ownedClothing,
            ownedHairstyles: srv.ownedHairstyles?.length ? srv.ownedHairstyles : prev.ownedHairstyles,
            ownedDocuments: srv.ownedDocuments?.length ? srv.ownedDocuments : prev.ownedDocuments,
            ownedLaptops: srv.ownedLaptops?.length ? srv.ownedLaptops : prev.ownedLaptops,
            activeLaptopId: srv.activeLaptopId || prev.activeLaptopId,
            codingXp: srv.codingXp ?? prev.codingXp,
            codingLevel: srv.codingLevel ?? prev.codingLevel,
            completedCodingChallenges: srv.completedCodingChallenges?.length ? srv.completedCodingChallenges : prev.completedCodingChallenges,
            completedCyberMissions: srv.completedCyberMissions?.length ? srv.completedCyberMissions : prev.completedCyberMissions,
            snapPlusExpiresAt: srv.snapPlusExpiresAt ?? prev.snapPlusExpiresAt,
            predictionPoints: srv.predictionPoints ?? prev.predictionPoints,
            receipts: srv.receipts?.length ? srv.receipts : prev.receipts,
            alerts: srv.alerts?.length ? srv.alerts : prev.alerts,
          });
          setWallet((w) => ({
            ...w,
            NGN: minorToMajorNumber(merged.ngnKobo || '0'),
            CAD: minorToMajorNumber(merged.cadCents || '0'),
          }));
          saveSession(merged);
          return merged;
        });
        if (syncRes.watBizSettlements && syncRes.watBizSettlements.length > 0) {
          showToast(`💼 Settled ${syncRes.watBizSettlements.length} Empire Biz 8:30 PM WAT payout(s)!`);
        }
        if (syncRes.restoredToNigeria) {
          const homeState = resolveFullStateData(originalBirthId);
          setCurrentState(homeState);
          setLocationMode('NIGERIA');
          setInternationalCountry(null);
          setLegalStatus('CITIZEN_NIGERIA');
          showToast(`Returned safely to your Nigerian home state (${homeState.name}) with all assets preserved!`);
        }
      }).catch(() => {});

      // Claim any pending incoming Firestore transfer_inbox credits immediately upon login
      if (hydratedProfile.uid && auth.currentUser?.emailVerified) {
        claimPendingTransferInboxCredits(hydratedProfile.uid)
          .then((claimed) => {
            if (claimed.claimedCount > 0 && claimed.updatedProfileFields) {
              setCurrentUser((prev) => {
                if (!prev) return prev;
                const merged = ensureProfileWithMinorUnits({
                  ...prev,
                  ...claimed.updatedProfileFields,
                });
                setWallet((w) => ({
                  ...w,
                  NGN: minorToMajorNumber(merged.ngnKobo || '0'),
                  CAD: minorToMajorNumber(merged.cadCents || '0'),
                }));
                saveSession(merged);
                syncEconomyAccount(merged).catch(() => {});
                return merged;
              });
              const first = claimed.creditedItems[0];
              if (first) {
                const fmt =
                  first.currency === 'CAD'
                    ? `$${first.amountMajor.toLocaleString()} CAD`
                    : `₦${first.amountMajor.toLocaleString()}`;
                showToast(`🔔 Received ${fmt} transfer from @${first.fromUsername}!`);
                triggerSound('coin');
              }
            }
          })
          .catch(() => {});
      }

      const activeStateId = (
        (needsOneTimeNigeriaReturn ? originalBirthId : cloudSave?.saveData?.currentStateId) ||
        hydratedProfile?.lastLocationStateId ||
        spawnState?.id ||
        hydratedProfile?.spawnStateId ||
        'lagos'
      ).toLowerCase();
      addLog(
        'immigration',
        `Cloud Session Authenticated: Welcome @${hydratedProfile.username} to Naija Life! Active Region: ${activeStateId === 'canada' ? 'Canada' : activeStateId.toUpperCase()}.`
      );
      showToast(
        needsOneTimeNigeriaReturn
          ? `Returned to ${resolveFullStateData(originalBirthId).name} State, Nigeria — all balances & items preserved!`
          : `Welcome, ${hydratedProfile.firstName}! Cloud profile synchronized.`
      );
    },
    [restoreSavedState, addLog, showToast]
  );

  const currentUserUidRef = useRef<string | undefined>(undefined);
  currentUserUidRef.current = currentUser?.uid;

  // Firebase Auth Remember-Me Session Restoration Listener (attaches once)
  useEffect(() => {
    const unsubscribe = subscribeToAuthState(async (fbUser) => {
      if (!fbUser) {
        setIsRestoringAuth(false);
        return;
      }
      if (currentUserUidRef.current && currentUserUidRef.current === fbUser.uid) {
        setIsRestoringAuth(false);
        return;
      }
      try {
        const result = await loadAuthenticatedCitizenSession(fbUser);
        if (result.status === 'NEEDS_VERIFICATION') {
          setPendingVerificationEmail(result.email);
          setPendingGoogleCompletionEmail(null);
          setSuspendedNoticeReason(null);
          setCurrentUser(null);
        } else if (result.status === 'NEEDS_PROFILE_COMPLETION') {
          setPendingGoogleCompletionEmail(result.email || fbUser.email || 'Google Account');
          setPendingVerificationEmail(null);
          setSuspendedNoticeReason(null);
          setCurrentUser(null);
        } else if (result.status === 'SUSPENDED') {
          await logoutFirebaseUser().catch(() => {});
          clearSession();
          setSuspendedNoticeReason(result.reason);
          setPendingVerificationEmail(null);
          setPendingGoogleCompletionEmail(null);
          setCurrentUser(null);
        } else if (result.status === 'AUTHENTICATED') {
          setPendingVerificationEmail(null);
          setPendingGoogleCompletionEmail(null);
          const spawnState = getStateById(result.profile.spawnStateId);
          applyAuthenticatedSession(result.profile, spawnState, result.cloudSave);
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('daily read quota')) {
          showToast(err.message);
        }
      } finally {
        setIsRestoringAuth(false);
      }
    });
    return () => unsubscribe();
  }, [applyAuthenticatedSession, showToast]);

  const persistLatestUserState = useCallback(async () => {
    if (!currentUser) return;
    try {
      const norm = ensureProfileWithMinorUnits(currentUser);
      const updatedProfile: UserProfile = {
        ...norm,
        cashUSD: wallet.USD,
        cashGBP: wallet.GBP,
        cashEUR: wallet.EUR,
        energy,
        hunger,
        thirst,
        health,
        happiness,
        spawnStateId: norm.spawnStateId || 'lagos',
        lastLocationStateId: currentState?.id || norm.lastLocationStateId || norm.spawnStateId || 'lagos',
        currentCountry:
          locationMode === 'INTERNATIONAL'
            ? internationalCountry?.id || (currentState?.id === 'canada' ? 'canada' : 'nigeria')
            : currentState?.id === 'canada'
            ? 'canada'
            : 'nigeria',
        furnitureBought: norm.furnitureBought || [],
        inventory: norm.inventory || [],
        completedCourses: norm.completedCourses || [],
        ownedBusinesses: norm.ownedBusinesses || [],
      };

      saveSession(updatedProfile);
      await performCloudSaveSync(updatedProfile);
      return updatedProfile;
    } catch {}
  }, [currentUser, wallet.USD, wallet.GBP, wallet.EUR, energy, hunger, thirst, health, happiness, currentState, locationMode, internationalCountry, performCloudSaveSync]);

  // Real-time WebSocket connection & live economy / transfer / settlement synchronization
  useEffect(() => {
    if (!currentUser?.username) return;
    realtimeClient.connect(currentUser.username, currentUser.uid);
    const unsub = realtimeClient.subscribe((evt) => {
      if (evt.type === 'economy:balance_updated' || evt.type === 'transfer:received' || evt.type === 'business:wat_settlement') {
        const acc = evt.account;
        if (acc) {
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const updated = ensureProfileWithMinorUnits({
              ...prev,
              ngnKobo: acc.ngnKobo || prev.ngnKobo,
              cadCents: acc.cadCents || prev.cadCents,
              savingsNgnKobo: acc.savingsNgnKobo || prev.savingsNgnKobo,
              savingsCadCents: acc.savingsCadCents || prev.savingsCadCents,
              receipts: acc.receipts || prev.receipts,
              alerts: acc.alerts || prev.alerts,
              ownedLaptops: acc.ownedLaptops || prev.ownedLaptops,
              activeLaptopId: acc.activeLaptopId || prev.activeLaptopId,
              codingXp: acc.codingXp ?? prev.codingXp,
              codingLevel: acc.codingLevel ?? prev.codingLevel,
              completedCodingChallenges: acc.completedCodingChallenges || prev.completedCodingChallenges,
              completedCyberMissions: acc.completedCyberMissions || prev.completedCyberMissions,
              snapPlusExpiresAt: acc.snapPlusExpiresAt ?? prev.snapPlusExpiresAt,
              predictionPoints: acc.predictionPoints ?? prev.predictionPoints,
            });
            setWallet((w) => ({
              ...w,
              NGN: minorToMajorNumber(updated.ngnKobo || '0'),
              CAD: minorToMajorNumber(updated.cadCents || '0'),
            }));
            saveSession(updated);
            return updated;
          });
        }
        if (evt.type === 'transfer:received' && evt.amountFormatted) {
          showToast(`💳 Credit Alert: Received ${evt.amountFormatted} from @${evt.fromUsername}`);
          triggerSound('coin');
        }
        if (evt.type === 'business:wat_settlement' && evt.summary) {
          showToast(`💼 ${evt.summary}`);
          triggerSound('coin');
        }
      }
      if (evt.type === 'topup:credited' || evt.type === 'topup:refunded') {
        if (evt.ngnKobo) {
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const nextReceipts = evt.receipt
              ? [evt.receipt, ...(Array.isArray(prev.receipts) ? prev.receipts.filter((r) => r.id !== evt.receipt.id) : [])].slice(0, 500)
              : prev.receipts;
            const updated = ensureProfileWithMinorUnits({
              ...prev,
              ngnKobo: String(evt.ngnKobo),
              cadCents: evt.cadCents ? String(evt.cadCents) : prev.cadCents,
              cashNaira: 0,
              bankNaira: minorToMajorNumber(String(evt.ngnKobo)),
              receipts: nextReceipts,
            });
            setWallet((w) => ({
              ...w,
              NGN: minorToMajorNumber(updated.ngnKobo || '0'),
              CAD: minorToMajorNumber(updated.cadCents || '0'),
            }));
            saveSession(updated);
            return updated;
          });
        }
        if (evt.type === 'topup:credited') {
          showToast(
            `Top Up credited! +₦${Number(evt.totalVirtualCashNGN || 0).toLocaleString()} added to your balance.`
          );
          triggerSound('coin');
        } else {
          showToast(
            `Top Up refunded (Ref: ${evt.reference}). Adjusted -₦${Number(evt.debitedVirtualNGN || 0).toLocaleString()} from your balance.`
          );
          triggerSound('alert');
        }
      }
      if (evt.type === 'street:world_event' && evt.event) {
        setSharedStreetEvent(evt.event as SharedWorldStreetEvent);
      }
    });
    return () => {
      unsub();
      realtimeClient.disconnect();
    };
  }, [currentUser?.username, currentUser?.uid, showToast, triggerSound]);

  // Synchronize Street Encounters progression & live shared world event for the active state
  useEffect(() => {
    let active = true;
    fetchStreetEncountersState(currentState.id).then((res) => {
      if (!active || !res.success) return;
      if (res.sharedEvent) setSharedStreetEvent(res.sharedEvent);
      if (res.progression) {
        setStreetProgression(normalizeStreetProgression(res.progression));
      }
    });
    return () => {
      active = false;
    };
  }, [currentState.id, currentUser?.uid]);

  const handleResolveStreetEncounter = useCallback(
    async (payload: EncounterResolutionPayload): Promise<{ ok: boolean; error?: string }> => {
      if (streetProgression.completedRequestIds.includes(payload.requestId)) {
        return { ok: true };
      }

      let resolvedViaServer = false;
      if (currentUser?.uid) {
        const srv = await resolveStreetEncounterServer(payload);
        if (srv.success) {
          resolvedViaServer = true;
          if (srv.progression) {
            setStreetProgression(normalizeStreetProgression(srv.progression));
          } else {
            setStreetProgression((prev) => applyProgressionEffects(prev, payload));
          }
          if (srv.account) {
            setCurrentUser((prev) => {
              if (!prev) return prev;
              const updated = ensureProfileWithMinorUnits({
                ...prev,
                ngnKobo: srv.account.ngnKobo || prev.ngnKobo,
                cadCents: srv.account.cadCents || prev.cadCents,
                receipts: srv.account.receipts || prev.receipts,
              });
              setWallet((w) => ({
                ...w,
                NGN: minorToMajorNumber(updated.ngnKobo || '0'),
                CAD: minorToMajorNumber(updated.cadCents || '0'),
              }));
              saveSession(updated);
              return updated;
            });
          }
        } else if (srv.error !== 'Offline / unauthenticated session') {
          return { ok: false, error: srv.error || 'Street transaction failed.' };
        }
      }

      if (!resolvedViaServer) {
        const ngnDelta = payload.currency === 'NGN' ? payload.moneyDeltaMajor : 0;
        const cadDelta = payload.currency === 'CAD' ? payload.moneyDeltaMajor : 0;
        if (ngnDelta !== 0 || cadDelta !== 0) {
          applyMinorDelta(ngnDelta, 0, {
            title: `Street: ${payload.title}`,
            category: 'street_encounter',
            currency: payload.currency,
            deltaCADMajor: cadDelta,
          });
        }
        setStreetProgression((prev) => applyProgressionEffects(prev, payload));
      }

      // Apply stat & inventory updates consistently
      const se = payload.statEffects || {};
      if (se.energy) setEnergy((e) => Math.max(0, Math.min(100, e + se.energy!)));
      if (se.hunger) setHunger((h) => Math.max(0, Math.min(100, h + se.hunger!)));
      if (se.thirst) setThirst((t) => Math.max(0, Math.min(100, t + se.thirst!)));
      if (se.health) setHealth((hl) => Math.max(0, Math.min(100, hl + se.health!)));
      if (se.happiness) setHappiness((hp) => Math.max(0, Math.min(100, hp + se.happiness!)));

      if (payload.addItemToInventory || payload.removeItemFromInventory) {
        setCurrentUser((prev) => {
          if (!prev) return prev;
          let nextInv = Array.isArray(prev.inventory) ? [...prev.inventory] : [];
          if (payload.removeItemFromInventory) {
            const idx = nextInv.indexOf(payload.removeItemFromInventory);
            if (idx >= 0) nextInv.splice(idx, 1);
          }
          if (payload.addItemToInventory) {
            nextInv.unshift(payload.addItemToInventory);
          }
          const updated = { ...prev, inventory: nextInv.slice(0, 100) };
          saveSession(updated);
          if (updated.uid) {
            syncProfileToCloud(updated.uid, { inventory: updated.inventory }).catch(() => {});
          }
          return updated;
        });
      }

      if (payload.actionId !== 'leave') {
        addLog('lifestyle', `Street Encounter (${payload.npcName}): ${payload.title} — ${payload.narrative}`);
        showToast(payload.title);
        triggerSound(payload.moneyDeltaMajor < 0 ? 'stamp' : 'coin');
      }

      return { ok: true };
    },
    [streetProgression.completedRequestIds, currentUser?.uid, applyMinorDelta, addLog, showToast, triggerSound]
  );

  // Live Firestore transfer_inbox listener so incoming player-to-player transfers credit instantly across devices
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) return;
    const q = query(
      collection(db, 'transfer_inbox'),
      where('toUid', '==', uid),
      where('status', '==', 'pending'),
      limit(10)
    );
    const unsubInbox = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        claimPendingTransferInboxCredits(uid)
          .then((claimed) => {
            if (claimed.claimedCount > 0 && claimed.updatedProfileFields) {
              setCurrentUser((prev) => {
                if (!prev) return prev;
                const merged = ensureProfileWithMinorUnits({
                  ...prev,
                  ...claimed.updatedProfileFields,
                });
                setWallet((w) => ({
                  ...w,
                  NGN: minorToMajorNumber(merged.ngnKobo || '0'),
                  CAD: minorToMajorNumber(merged.cadCents || '0'),
                }));
                saveSession(merged);
                syncEconomyAccount(merged).catch(() => {});
                return merged;
              });
              for (const item of claimed.creditedItems) {
                const fmt =
                  item.currency === 'CAD'
                    ? `$${item.amountMajor.toLocaleString()} CAD`
                    : `₦${item.amountMajor.toLocaleString()}`;
                showToast(`🔔 CREDIT ALERT: Received ${fmt} from @${item.fromUsername}!`);
                addLog('finance', `Incoming Transfer: Received +${fmt} from @${item.fromUsername} (Ref: ${item.txId})`);
              }
              triggerSound('coin');
            }
          })
          .catch(() => {});
      },
      () => {}
    );
    return () => unsubInbox();
  }, [currentUser?.uid, showToast, addLog, triggerSound]);

  const persistLatestUserStateRef = useRef(persistLatestUserState);
  persistLatestUserStateRef.current = persistLatestUserState;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Quota-friendly periodic cloud sync (every 2 min when dirty) + 5-min suspension check
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return;
    const interval = setInterval(async () => {
      try {
        const now = Date.now();
        if (auth.currentUser && now - lastStatusCheckAtRef.current >= 300_000) {
          lastStatusCheckAtRef.current = now;
          const accSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
          if (accSnap.exists() && accSnap.data()?.accountStatus === 'suspended') {
            const reason = String(accSnap.data()?.suspensionReason || 'Your account was suspended by administration.');
            await logoutFirebaseUser().catch(() => {});
            clearSession();
            setCurrentUser(null);
            setSuspendedNoticeReason(reason);
            showToastRef.current('Session ended: Account suspended by administration.');
            return;
          }
        }
      } catch {}
      persistLatestUserStateRef.current();
    }, 120_000);
    return () => clearInterval(interval);
  }, [currentUser?.uid]);

  const handleLogout = async () => {
    await persistLatestUserState();
    await logoutFirebaseUser().catch(() => {});
    clearSession();
    cloudSaveVersionRef.current = 0;
    setSaveConflictData(null);
    setPendingVerificationEmail(null);
    setPendingGoogleCompletionEmail(null);
    setSuspendedNoticeReason(null);
    setHasEnteredWorld(false);
    setAuthEntryMode(null);
    setCurrentUser(null);
    showToast('Logged out cleanly. Your progress has been saved to the cloud.');
  };

  const handleOwnerResetAllProgress = useCallback(
    (freshOwnerProfile: UserProfile) => {
      try {
        clearSavedGame();
        const keysToClear = [
          'naija_life_savegame_v1',
          'naija_life_users',
          'naija_life_bet_slips',
          'naija_life_active_sickness',
          'naija_life_course_progress_v3',
          'naija_life_biz_accrued_profit',
          'naija_life_community_feedback_v1',
          'naija_life_snap_session',
        ];
        keysToClear.forEach((k) => localStorage.removeItem(k));
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('snap_friends_') || k.startsWith('snap_reqs_') || k.startsWith('snap_messages_'))) {
            localStorage.removeItem(k);
          }
        }
      } catch {}

      cloudSaveVersionRef.current = 0;
      setSaveConflictData(null);
      handleNewGame();
      applyAuthenticatedSession(freshOwnerProfile, getStateById('lagos'), null);
    },
    [applyAuthenticatedSession]
  );

  /* =========================================================================
     0. UN-SKIPPABLE AUTHENTIC HARDWARE DETECTION & DEVICE OPTIMIZER
     Runs first before the login screen appears!
     ========================================================================= */
  if (!deviceOptimizationProfile) {
    return (
      <DeviceOptimizationLoader
        onOptimizationComplete={setDeviceOptimizationProfile}
      />
    );
  }

  /* =========================================================================
     0b. SPECIAL ANIMATED NAIJA LIFE CENTRAL SERVERS SYNCHRONIZATION SCREEN
     ========================================================================= */
  if (!isServerSyncCompleted) {
    return (
      <ServerSyncLoader
        onSyncComplete={() => setIsServerSyncCompleted(true)}
      />
    );
  }

  /* =========================================================================
     0c. CLOUD AUTH SESSION RESTORE SPINNER (WHEN REMEMBER ME IS ACTIVE)
     ========================================================================= */
  if (isRestoringAuth) {
    return (
      <div className="fixed inset-0 w-screen h-screen bg-black flex flex-col items-center justify-center text-white gap-3">
        <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
        <p className="text-xs font-mono text-zinc-400">Restoring encrypted Naija Life cloud session...</p>
      </div>
    );
  }

  /* =========================================================================
     HOME SCREEN & AUTH GATEKEEPER
     Logged-in users land on the Home Screen with CONTINUE LIFE;
     Logged-out users see the Home Screen landing view or AuthPortal.
     ========================================================================= */
  const shouldShowAuthPortal =
    !currentUser &&
    Boolean(
      authEntryMode ||
        pendingVerificationEmail ||
        pendingGoogleCompletionEmail ||
        suspendedNoticeReason
    );

  if (shouldShowAuthPortal) {
    return (
      <div className="fixed inset-0 w-screen h-screen min-h-[100dvh] bg-black overflow-hidden flex items-center justify-center select-none">
        <AuthPortal
          initialMode={authEntryMode || 'login'}
          initialVerificationEmail={pendingVerificationEmail}
          initialGoogleCompletionEmail={pendingGoogleCompletionEmail}
          initialSuspendedReason={suspendedNoticeReason}
          onBackToHome={() => {
            setAuthEntryMode(null);
            setPendingVerificationEmail(null);
            setPendingGoogleCompletionEmail(null);
            setSuspendedNoticeReason(null);
          }}
          onAuthSuccess={(profile, spawnState, cloudSave) => {
            setPendingGoogleCompletionEmail(null);
            setPendingVerificationEmail(null);
            setAuthEntryMode(null);
            setHasEnteredWorld(false);
            applyAuthenticatedSession(profile, spawnState, cloudSave);
          }}
          triggerSound={(t: any) => triggerSound(t === 'success' ? 'coin' : t)}
        />
      </div>
    );
  }

  if (!currentUser || !hasEnteredWorld) {
    return (
      <HomeScreen
        currentUser={currentUser}
        currentState={currentState as any}
        locationMode={locationMode}
        energy={energy}
        hunger={hunger}
        health={health}
        happiness={happiness}
        ownedPropertiesCount={ownedProperties.length}
        ownedVehiclesCount={ownedVehicles.length}
        ownedBusinessesCount={
          Array.isArray(currentUser?.ownedBusinesses) ? currentUser.ownedBusinesses.length : 0
        }
        cloudSyncStatus={cloudSyncStatus}
        isMusicMuted={isMusicMuted}
        onToggleMusicMute={handleToggleMusicMute}
        onTriggerCloudSync={() => performCloudSaveSync(currentUser)}
        onContinueLife={() => setHasEnteredWorld(true)}
        onStartNewLife={handleNewGame}
        onLogout={handleLogout}
        onOpenAuth={(mode) => setAuthEntryMode(mode)}
        onShowToast={showToast}
        onImportedSaveReload={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-black text-white select-none">
      <LagosLifeMap
        userProfile={currentUser}
        onUpdateUserProfile={(newProf) => {
          const normalized = ensureProfileWithMinorUnits(newProf);
          setCurrentUser(normalized);
          setPlayerName(`${normalized.firstName || normalized.username} ${normalized.lastName || ''}`.trim());
          saveSession(normalized);
          setWallet((w) => ({
            ...w,
            NGN: minorToMajorNumber(normalized.ngnKobo || '0'),
            CAD: minorToMajorNumber(normalized.cadCents || '0'),
          }));
          if (normalized.uid) {
            syncProfileToCloud(normalized.uid, normalized).catch(() => {});
          }
        }}
        onOwnerResetAllProgress={handleOwnerResetAllProgress}
        onCurrencyExchange={({ direction, sourceAmount, targetAmount, ngnKobo, cadCents, receipts: nextReceipts }) => {
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const norm = ensureProfileWithMinorUnits(prev);
            let nextNgnKobo = ngnKobo || norm.ngnKobo || '0';
            let nextCadCents = cadCents || norm.cadCents || '0';
            if (!ngnKobo || !cadCents) {
              const srcMinor = majorToMinor(sourceAmount);
              const dstMinor = majorToMinor(targetAmount);
              if (direction === 'ngn_to_cad') {
                nextNgnKobo = subtractMinorUnits(nextNgnKobo, srcMinor);
                nextCadCents = addMinorUnits(nextCadCents, dstMinor);
              } else {
                nextCadCents = subtractMinorUnits(nextCadCents, srcMinor);
                nextNgnKobo = addMinorUnits(nextNgnKobo, dstMinor);
              }
            }
            const nextNGN = minorToMajorNumber(nextNgnKobo);
            const nextCAD = minorToMajorNumber(nextCadCents);
            setWallet((w) => ({ ...w, NGN: nextNGN, CAD: nextCAD }));
            const updated: UserProfile = {
              ...norm,
              ngnKobo: nextNgnKobo,
              cadCents: nextCadCents,
              cashNaira: 0,
              bankNaira: nextNGN,
              bankCAD: nextCAD,
              receipts: nextReceipts,
            };
            saveSession(updated);
            if (updated.uid) {
              syncProfileToCloud(updated.uid, {
                ngnKobo: updated.ngnKobo,
                cadCents: updated.cadCents,
                cashNaira: 0,
                bankNaira: updated.bankNaira,
                bankCAD: updated.bankCAD,
                receipts: updated.receipts,
              }).catch(() => {});
            }
            return updated;
          });

          addLog(
            'finance',
            direction === 'ngn_to_cad'
              ? `BANK FX: Exchanged ₦${sourceAmount.toLocaleString()} NGN ➔ $${targetAmount.toLocaleString()} CAD.`
              : `BANK FX: Exchanged $${sourceAmount.toLocaleString()} CAD ➔ ₦${targetAmount.toLocaleString()} NGN.`
          );
        }}
        cloudSyncStatus={cloudSyncStatus}
        onTriggerCloudSync={() => performCloudSaveSync(currentUser)}
        currentState={currentState as any}
        spawnState={birthState as any}
        deviceOptimizationProfile={deviceOptimizationProfile || undefined}
        moneyNGN={wallet.NGN}
        moneyUSD={wallet.USD}
        energy={energy}
        isMusicMuted={isMusicMuted}
        onToggleMusicMute={handleToggleMusicMute}
        isBroadcastPlaying={isBroadcastPlaying}
        hunger={hunger}
        thirst={thirst}
        health={health}
        happiness={happiness}
        ownedProperties={ownedProperties}
        activeHome={activeHome}
        onSelectActiveHome={handleSelectActiveHome}
        onBuyOrRentProperty={handleBuyOrRentProperty}
        ownedVehicles={ownedVehicles}
        activeVehicle={activeVehicle}
        onSelectActiveVehicle={handleSelectActiveVehicle}
        onBuyVehicle={handleBuyVehicle}
        onAcquireDealershipVehicle={handleAcquireDealershipVehicle}
        investments={investments}
        onInvest={handleInvest}
        onLiquidateInvestment={handleLiquidateInvestment}
        onPerformAction={(action) => {
          if (action.cost) applyMinorDelta(-action.cost);
          if (action.earn) applyMinorDelta(action.earn);
          if (action.energyEffect) setEnergy((e) => Math.max(0, Math.min(100, e + action.energyEffect!)));
          if (action.hungerEffect) setHunger((h) => Math.max(0, Math.min(100, h + action.hungerEffect!)));
          if (action.healthEffect) setHealth((hl) => Math.max(0, Math.min(100, hl + action.healthEffect!)));
          if (action.happinessEffect) setHappiness((hp) => Math.max(0, Math.min(100, hp + action.happinessEffect!)));
          addLog('career', action.logText);
          showToast(action.label);
          triggerSound('coin');
        }}
        onInterstateTravel={(targetState, fare) => {
          const curKobo = parseMinorString(currentUser?.ngnKobo, wallet.NGN);
          const fareKobo = majorToMinor(fare);
          if (curKobo < fareKobo) {
            showToast(`Insufficient funds for interstate travel! Need ₦${fare.toLocaleString()}`);
            triggerSound('alert');
            return;
          }
          if (fare > 0) {
            applyMinorDelta(-fare);
          }
          const isCanada = targetState.id === 'canada';
          const match = resolveFullStateData(targetState.id, targetState);
          const nextMode: 'NIGERIA' | 'INTERNATIONAL' = isCanada ? 'INTERNATIONAL' : 'NIGERIA';
          const nextIntlCountry = isCanada ? DESTINATION_COUNTRIES.find((c) => c.id === 'canada') || null : null;
          const nextLegal: LegalStatus = isCanada ? 'LEGAL_RESIDENT' : 'CITIZEN_NIGERIA';

          setCurrentState(match as any);
          setLocationMode(nextMode);
          setInternationalCountry(nextIntlCountry);
          setLegalStatus(nextLegal);

          persistTravelLocationRef.current?.({
            nextStateId: targetState.id,
            nextLocationMode: nextMode,
            nextInternationalCountry: nextIntlCountry,
            nextLegalStatus: nextLegal,
          });

          setEnergy((e) => Math.max(10, e - 15));
          setHunger((h) => Math.max(10, h - 12));
          addLog('travel', isCanada ? `International Flight: Arrived at Toronto Pearson YYZ, Canada (-₦${fare.toLocaleString()}).` : `Interstate Travel: Traveled to ${targetState.name} State (-₦${fare.toLocaleString()}).`);
          showToast(isCanada ? `🇨🇦 Welcome to Canada! 150 real Canadian locations unlocked!` : `Arrived in ${targetState.name} State!`);
          triggerSound('coin');
        }}
        onLogout={handleLogout}
        onNewLife={handleNewGame}
        onUpdateMoney={(deltaNGN, deltaUSD) => {
          applyMinorDelta(deltaNGN, deltaUSD || 0);
        }}
        onUpdateStats={(effects) => {
          if (effects.energy !== undefined) setEnergy((e) => Math.max(0, Math.min(100, e + effects.energy!)));
          if (effects.hunger !== undefined) setHunger((h) => Math.max(0, Math.min(100, h + effects.hunger!)));
          if (effects.thirst !== undefined) setThirst((t) => Math.max(0, Math.min(100, t + effects.thirst!)));
          if (effects.health !== undefined) setHealth((hl) => Math.max(0, Math.min(100, hl + effects.health!)));
          if (effects.happiness !== undefined) setHappiness((hp) => Math.max(0, Math.min(100, hp + effects.happiness!)));
        }}
        onLogAction={(category, text) => addLog(category === 'social' ? 'lifestyle' : (category as any), text)}
        onShowToast={showToast}
        onShowNepaPopup={showNepaPopup}
        triggerSound={(t: any) => triggerSound(t === 'success' ? 'coin' : t)}
        streetProgression={streetProgression}
        sharedStreetEvent={sharedStreetEvent}
        onResolveStreetEncounter={handleResolveStreetEncounter}
      />

      {/* Synchronized Server Background Broadcast Audio */}
      <audio ref={broadcastAudioRef} loop playsInline className="hidden" />

      {/* One-Tap Audio Unlock Prompt (only shown if browser blocks autoplay on server track) */}
      {needsAudioUnlock && !isMusicMuted && activeBroadcastTitle && (
        <button
          type="button"
          onClick={() => {
            const audio = broadcastAudioRef.current;
            if (audio && currentAudioSrcRef.current) {
              audio.play().then(() => {
                setIsBroadcastPlaying(true);
                setNeedsAudioUnlock(false);
              }).catch(() => {});
            }
          }}
          className="fixed bottom-20 left-4 z-[90] px-4 py-2.5 rounded-2xl bg-zinc-950/95 border border-amber-500/60 text-amber-200 text-xs font-bold shadow-2xl flex items-center gap-2 cursor-pointer hover:bg-zinc-900 active:scale-95 transition-all"
        >
          <Volume2 className="w-4 h-4 text-amber-400" />
          <span>Play Server Radio: {activeBroadcastTitle}</span>
        </button>
      )}

      {/* CLOUD SAVE CONFLICT RESOLUTION MODAL */}
      {saveConflictData && (
        <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-950 border border-amber-500/50 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white">Newer Cloud Save Detected</h3>
                <p className="text-xs text-zinc-400">
                  Progress was saved on another device (v{saveConflictData.version} · {saveConflictData.saveData.savedAtFormatted || 'recent'}).
                </p>
              </div>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              To protect your progress, Naija Life never silently overwrites newer cloud saves. Choose which save state to keep:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  cloudSaveVersionRef.current = saveConflictData.version;
                  restoreSavedState(saveConflictData.saveData);
                  saveGameState(saveConflictData.saveData);
                  setSaveConflictData(null);
                  setCloudSyncStatus('synced');
                  showToast('Loaded newer cloud save successfully!');
                  triggerSound('coin');
                }}
                className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs cursor-pointer"
              >
                Load Newer Cloud Save
              </button>
              <button
                type="button"
                onClick={() => {
                  performCloudSaveSync(currentUser, true);
                }}
                className="py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs border border-zinc-700 cursor-pointer"
              >
                Keep Local &amp; Sync
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEPA POWER & BACKUP ALERT POPUP (Lasts 5.5s on transition) */}
      {nepaPopup && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[100] max-w-md w-[92%] sm:w-auto shadow-2xl pointer-events-none animate-in fade-in zoom-in-95 duration-200">
          <div
            className={`bg-zinc-950/95 border-2 rounded-2xl px-5 py-3 text-center backdrop-blur-md ${
              nepaPopup.variant === 'restored'
                ? 'border-emerald-500 shadow-[0_0_25px_rgba(16,185,129,0.45)]'
                : nepaPopup.variant === 'outage' && !nepaPopup.hasSolar
                  ? 'border-rose-500 shadow-[0_0_25px_rgba(244,63,94,0.45)]'
                  : 'border-amber-500 shadow-[0_0_25px_rgba(245,158,11,0.45)]'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <span className="text-lg">
                {nepaPopup.variant === 'restored' ? '⚡' : nepaPopup.hasSolar ? '🔋' : '⚠️'}
              </span>
              <span
                className={`text-sm font-black tracking-wide uppercase ${
                  nepaPopup.variant === 'restored'
                    ? 'text-emerald-300'
                    : nepaPopup.variant === 'outage' && !nepaPopup.hasSolar
                      ? 'text-rose-300'
                      : 'text-amber-300'
                }`}
              >
                {nepaPopup.message}
              </span>
            </div>
            <p
              className={`text-xs font-semibold mt-1.5 ${
                nepaPopup.hasSolar ? 'text-emerald-300' : 'text-zinc-300'
              }`}
            >
              {nepaPopup.subMessage || (nepaPopup.hasSolar ? 'Backup power active.' : 'Total blackout offline — start backup in Phone → Electricity.')}
            </p>
          </div>
        </div>
      )}

      {/* FLOATING TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-20 right-6 z-50 bg-zinc-900 border border-emerald-500/60 shadow-2xl px-4 py-3 rounded-xl flex items-center gap-2.5 text-xs text-white pointer-events-none">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

