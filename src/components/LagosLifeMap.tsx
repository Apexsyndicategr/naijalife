/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapPin,
  Compass,
  Bus,
  Plane,
  Building,
  GraduationCap,
  ShoppingBag,
  ShoppingCart,
  HeartPulse,
  Hotel,
  Coins,
  DollarSign,
  Zap,
  Utensils,
  Smile,
  Heart,
  Search,
  X,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Lock,
  ChevronDown,
  Navigation,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Landmark,
  UtensilsCrossed,
  Wine,
  Church,
  Trophy,
  Dumbbell,
  Store,
  Phone,
  Home as HomeIcon,
  Car,
  Key,
  Crown,
  Bed,
  PartyPopper,
  Radio,
  Footprints,
  Users,
  MessageSquare,
  Send,
  Award,
  Layers,
  Eye,
  SlidersHorizontal,
  CloudSun,
  Volume2,
  VolumeX,
  Plus,
  Check,
  AlertTriangle,
  Laptop
} from 'lucide-react';
import {
  StateData,
  LocationPOI,
  POIType,
  PropertyAsset,
  VehicleAsset,
  InvestmentAsset,
  TransportMode,
  FurnitureItem
} from '../types/game';
import { NIGERIA_36_STATES_ALPHABETICAL } from '../data/stateLocationsData';
import { CANADA_STATE_DATA } from '../data/canadaLocations150';
import { MAP_100_LOCATIONS } from '../data/mapLocations100';
import { CharacterRenderer } from './CharacterRenderer';
import { UserProfile } from '../types/game';
import { NaijaPhone, PhoneAppType } from './NaijaPhone';
import { InteriorView } from './InteriorView';
import { BuyModeModal } from './BuyModeModal';
import { getLocationLogo } from './LagosLifeBuilding';
import { NaijaCity3DCanvas, NaijaCity3DHandle, HomePOIEntry } from './map3d/NaijaCity3DCanvas';
import { getStateLocations, getStateLandmarks } from '../data/multiStateLocations';
import {
  calculateInterstateTrip,
  calculateDomesticFlightDetails,
  DOMESTIC_AIRLINES,
  INTERNATIONAL_DESTINATIONS,
  STATE_AIRPORTS,
  AirlineOption,
  FlightCabinClass,
  FLIGHT_CABIN_CLASSES,
  FLIGHT_SCHEDULE_PLANS,
  CANADA_AIRLINES,
  CANADA_CABIN_CLASSES,
} from '../utils/travelPricing';
import { formatNaira, formatMoneyInWords, formatNairaFromKobo, formatCadFromCents } from '../utils/formatNaira';
import { parseMinorString, minorToMajorNumber, subtractMinorUnits, majorToMinor } from '../utils/bigMoney';
import { LaptopOS } from './LaptopOS';
import { fetchRealLifeWeather, LiveWeatherData } from '../utils/realWeather';
import { getStoredUsers } from './AuthPortal';
import { DeviceOptimizationProfile } from './DeviceOptimizationLoader';
import { InFlightSimulationOverlay } from './InFlightSimulationOverlay';
import { InterstateBusSimulationOverlay } from './InterstateBusSimulationOverlay';
import {
  ActiveWorldEncounterNode,
  EncounterResolutionPayload,
  SharedWorldStreetEvent,
  StreetProgressionState,
} from '../types/streetEncounters';
import {
  generateWorldEncounterNodes,
  getDefaultStreetProgression,
  getStreetRankTitle,
} from '../utils/streetEncounterEngine';
import { joinSharedStreetEvent } from '../services/economyService';
import { StreetEncounterOverlay } from './StreetEncounterOverlay';
import {
  safeFetchApiJson,
  staticGetDealershipsState,
  staticGetSchoolsState,
} from '../utils/staticApiFallback';
import { getEncounterPinAccent } from './map3d/streetEncounter3D';
import {
  fetchWorldDealershipsFromFirestore,
  fetchWorldSchoolsFromFirestore,
  mergeRealWorldEntities,
} from '../services/worldEntitiesService';

function hasCanadaTravelClearance(profile?: UserProfile | null): boolean {
  if (!profile) return false;
  const docs = Array.isArray(profile.ownedDocuments) ? profile.ownedDocuments : [];
  const canadaDocs = docs.filter(
    (d) =>
      d.country === 'Canada' ||
      ['visa', 'study_permit', 'work_permit', 'residence_permit', 'pr_card', 'citizenship'].includes(d.type)
  );
  const hasValidCanadaDoc = canadaDocs.some(
    (d) => !d.isExpired && !(d.expiresAtTimestamp ? Date.now() > d.expiresAtTimestamp : false)
  );
  if (hasValidCanadaDoc) return true;
  if (
    canadaDocs.length === 0 &&
    (profile.immigrationStatus === 'CANADA_VISA_APPROVED' || profile.immigrationStatus === 'CANADA_RESIDENT')
  ) {
    return true;
  }
  return false;
}

export interface LagosLifeMapProps {
  userProfile: UserProfile;
  currentState: StateData;
  spawnState: StateData;
  deviceOptimizationProfile?: DeviceOptimizationProfile;
  moneyNGN?: number;
  moneyUSD?: number;
  energy?: number;
  isMusicMuted?: boolean;
  onToggleMusicMute?: () => void;
  isBroadcastPlaying?: boolean;
  hunger?: number;
  thirst?: number;
  health?: number;
  happiness?: number;
  ownedProperties?: PropertyAsset[];
  activeHome?: PropertyAsset | null;
  onSelectActiveHome?: (home: PropertyAsset) => void;
  onBuyOrRentProperty?: (property: PropertyAsset, mode: 'rent' | 'buy') => void;
  ownedVehicles?: VehicleAsset[];
  activeVehicle?: VehicleAsset | null;
  onSelectActiveVehicle?: (vehicle: VehicleAsset) => void;
  onBuyVehicle?: (vehicle: VehicleAsset) => void;
  investments?: InvestmentAsset[];
  onInvest?: (assetId: string, amount: number) => void;
  onLiquidateInvestment?: (assetId: string) => void;
  onPerformAction?: (action: {
    type: string;
    label: string;
    cost?: number;
    earn?: number;
    energyEffect?: number;
    hungerEffect?: number;
    healthEffect?: number;
    happinessEffect?: number;
    logText: string;
  }) => void;
  onInterstateTravel?: (targetState: StateData, fare: number) => void;
  onLogout?: () => void;
  onNewLife?: () => void;
  onUpdateMoney?: (deltaNGN: number, deltaUSD?: number) => void;
  onUpdateStats?: (effects: { energy?: number; hunger?: number; thirst?: number; health?: number; happiness?: number }) => void;
  onLogAction?: (category: 'finance' | 'career' | 'lifestyle' | 'social', text: string) => void;
  onShowToast?: (message: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
  onUpdateUserProfile?: (updatedProfile: UserProfile) => void;
  onCurrencyExchange?: (params: {
    direction: 'ngn_to_cad' | 'cad_to_ngn';
    sourceAmount: number;
    targetAmount: number;
    receipts: any[];
    ngnKobo?: string;
    cadCents?: string;
  }) => void;
  cloudSyncStatus?: 'synced' | 'syncing' | 'conflict' | 'offline';
  onTriggerCloudSync?: () => Promise<void> | void;
  onOwnerResetAllProgress?: (freshOwnerProfile: UserProfile) => void;
  streetProgression?: StreetProgressionState;
  sharedStreetEvent?: SharedWorldStreetEvent | null;
  onResolveStreetEncounter?: (payload: EncounterResolutionPayload) => Promise<{ ok: boolean; error?: string }>;
  onAcquireDealershipVehicle?: (vehicle: VehicleAsset, updatedAccount?: any) => void;
}

export const LagosLifeMap: React.FC<LagosLifeMapProps> = ({
  userProfile,
  currentState,
  spawnState,
  deviceOptimizationProfile,
  moneyNGN = 0,
  moneyUSD = 0,
  energy = 100,
  isMusicMuted = false,
  onToggleMusicMute,
  isBroadcastPlaying = false,
  hunger = 100,
  thirst = 95,
  health = 100,
  happiness = 100,
  ownedProperties = [],
  activeHome = null,
  onSelectActiveHome,
  onBuyOrRentProperty,
  ownedVehicles = [],
  activeVehicle = null,
  onSelectActiveVehicle,
  onBuyVehicle,
  investments = [],
  onInvest,
  onLiquidateInvestment,
  onPerformAction,
  onInterstateTravel,
  onLogout,
  onNewLife,
  onUpdateMoney,
  onUpdateStats,
  onLogAction,
  onShowToast = () => {},
  triggerSound,
  onUpdateUserProfile,
  onCurrencyExchange,
  cloudSyncStatus = 'synced',
  onTriggerCloudSync,
  onOwnerResetAllProgress,
  streetProgression: streetProgressionProp,
  onAcquireDealershipVehicle,
  sharedStreetEvent = null,
  onResolveStreetEncounter,
}) => {
  const streetProgression = streetProgressionProp || getDefaultStreetProgression();
  const effectiveNGN = minorToMajorNumber(parseMinorString(userProfile?.ngnKobo, moneyNGN));
  const effectiveCAD = minorToMajorNumber(parseMinorString(userProfile?.cadCents, userProfile?.bankCAD || 0));
  const hasOwnedLaptop = (userProfile?.ownedLaptops?.length || 0) > 0;
  const [isLaptopOpen, setIsLaptopOpen] = useState<boolean>(false);
  // Three.js Top-Down 3D Aerial Map Controller Ref & HUD Zoom Percentage
  const map3dRef = useRef<NaijaCity3DHandle | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  // Map settings - naturally OFF by default per user request
  const [showLocationNames, setShowLocationNames] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);

  // Device detection state (Mobile, Tablet, Desktop)
  const [deviceType, setDeviceType] = useState<'mobile' | 'tablet' | 'desktop'>(
    deviceOptimizationProfile?.deviceCategory === 'phone'
      ? 'mobile'
      : deviceOptimizationProfile?.deviceCategory === 'tablet'
      ? 'tablet'
      : 'desktop'
  );

  useEffect(() => {
    const handleDeviceCheck = () => {
      const w = window.innerWidth;
      if (w < 640) {
        setDeviceType('mobile');
      } else if (w < 1024) {
        setDeviceType('tablet');
      } else {
        setDeviceType('desktop');
      }
    };
    handleDeviceCheck();
    window.addEventListener('resize', handleDeviceCheck);
    return () => window.removeEventListener('resize', handleDeviceCheck);
  }, []);

  // State Switcher: Lagos, Abuja, Imo, and Others dropdown
  const [isOthersDropdownOpen, setIsOthersDropdownOpen] = useState<boolean>(false);
  // Previewing state mode: if player clicks a state they are not in
  const [previewState, setPreviewState] = useState<StateData | null>(null);

  // Interstate Travel & Flight Booking Modal (Bus vs Flight with origin, destination & real prices)
  const [travelBookingModalState, setTravelBookingModalState] = useState<StateData | null>(null);
  const [travelBookingMode, setTravelBookingMode] = useState<'bus' | 'plane' | 'private'>('plane');
  const [canadaBusJokeModalOpen, setCanadaBusJokeModalOpen] = useState<boolean>(false);

  // Check owned luxury assets (private jet, helicopter, yacht)
  const userLuxuryVehicles = useMemo(() => {
    const inv = userProfile?.inventory || [];
    return inv.filter((item: string) => {
      const l = item.toLowerCase();
      return (
        l.includes('jet') ||
        l.includes('gulfstream') ||
        l.includes('bombardier') ||
        l.includes('helicopter') ||
        l.includes('sikorsky') ||
        l.includes('yacht') ||
        l.includes('benetti') ||
        l.includes('lurssen')
      );
    });
  }, [userProfile?.inventory]);
  const hasLuxuryFleet = userLuxuryVehicles.length > 0;

  // Modals & Panels
  const [isPhoneOpen, setIsPhoneOpen] = useState<boolean>(false);
  const [phoneInitialApp, setPhoneInitialApp] = useState<PhoneAppType>('home');
  const [isBuyModeOpen, setIsBuyModeOpen] = useState<boolean>(false);
  const [isAirportModalOpen, setIsAirportModalOpen] = useState<boolean>(false);
  const [airportModalTab, setAirportModalTab] = useState<'domestic' | 'international'>('domestic');
  const [worldEncounters, setWorldEncounters] = useState<ActiveWorldEncounterNode[]>([]);
  const [activeEncounter, setActiveEncounter] = useState<ActiveWorldEncounterNode | null>(null);
  const [isStreetHubOpen, setIsStreetHubOpen] = useState<boolean>(false);
  const [isEncounterSubmitting, setIsEncounterSubmitting] = useState<boolean>(false);
  const [delayDismissedUntil, setDelayDismissedUntil] = useState<number>(0);
  const [delayNowMs, setDelayNowMs] = useState<number>(() => Date.now());
  const [selectedFlightStateId, setSelectedFlightStateId] = useState<string>('fct');
  const [selectedAirlineId, setSelectedAirlineId] = useState<string>('air_peace');
  const [selectedCabinClass, setSelectedCabinClass] = useState<FlightCabinClass>('economy');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('morning_shuttle');

  // Real live online citizens count for flight surge demand
  const liveCitizensCount = useMemo(() => {
    try {
      const users = getStoredUsers();
      return Math.max(1, Object.keys(users).length);
    } catch {
      return 1;
    }
  }, []);

  // Real distance-based domestic flight details for Airport Terminal Modal
  const airportFlightDetails = useMemo(() => {
    return calculateDomesticFlightDetails(
      currentState.id,
      selectedFlightStateId,
      selectedAirlineId,
      liveCitizensCount,
      selectedCabinClass
    );
  }, [currentState.id, selectedFlightStateId, selectedAirlineId, liveCitizensCount, selectedCabinClass]);

  // Real distance-based flight and bus details for Interstate Travel Modal
  const travelModalFlightDetails = useMemo(() => {
    if (!travelBookingModalState) return null;
    const isCanada = travelBookingModalState.id === 'canada';
    const effectiveAirlineId = isCanada && !CANADA_AIRLINES.some((a) => a.id === selectedAirlineId)
      ? 'air_canada'
      : selectedAirlineId;
    return calculateDomesticFlightDetails(
      currentState.id,
      travelBookingModalState.id,
      effectiveAirlineId,
      liveCitizensCount,
      selectedCabinClass
    );
  }, [currentState.id, travelBookingModalState, selectedAirlineId, liveCitizensCount, selectedCabinClass]);

  const travelModalBusDetails = useMemo(() => {
    if (!travelBookingModalState) return null;
    return calculateInterstateTrip(
      currentState.id,
      travelBookingModalState.id,
      currentState.name,
      travelBookingModalState.name
    );
  }, [currentState.id, travelBookingModalState]);

  // Locations Dropdown state (button to the left of Lagos)
  const [isLocationsDropdownOpen, setIsLocationsDropdownOpen] = useState<boolean>(false);
  const [locationsSearchQuery, setLocationsSearchQuery] = useState<string>('');
  const [locationsCategoryFilter, setLocationsCategoryFilter] = useState<string>('All');
  const [highlightedLocationId, setHighlightedLocationId] = useState<string | null>(null);

  // Dynamic Traffic State (Changes dynamically all the time across 5 Nigerian traffic levels)
  const TRAFFIC_CONDITIONS = useMemo(() => [
    { id: 'free_flow', label: 'Clear Road', subtitle: 'Smooth Cruising · 0 Delay', color: 'text-emerald-300', dot: 'bg-emerald-400', border: 'border-emerald-500/40' },
    { id: 'light', label: 'Light Traffic', subtitle: 'Moving Freely · Minimal Delay', color: 'text-teal-300', dot: 'bg-teal-400', border: 'border-teal-500/40' },
    { id: 'moderate', label: 'Go-Slow', subtitle: 'Moderate Congestion · 15m Delay', color: 'text-amber-300', dot: 'bg-amber-400', border: 'border-amber-500/40' },
    { id: 'heavy', label: 'Heavy Hold-Up', subtitle: 'Bottleneck Slowdown · 35m Delay', color: 'text-orange-400', dot: 'bg-orange-500', border: 'border-orange-500/40' },
    { id: 'gridlock', label: 'Standstill Gridlock', subtitle: 'Severe Jam / Breakdown · Standstill', color: 'text-rose-400', dot: 'bg-rose-500', border: 'border-rose-500/40' },
  ], []);

  const [trafficIndex, setTrafficIndex] = useState<number>(2); // Starts on Go-Slow then shifts dynamically

  useEffect(() => {
    // Dynamically change traffic condition every 14 seconds to simulate real-world Nigerian traffic shifts
    const interval = setInterval(() => {
      setTrafficIndex((prev) => {
        const next = Math.floor(Math.random() * TRAFFIC_CONDITIONS.length);
        return next !== prev ? next : (prev + 1) % TRAFFIC_CONDITIONS.length;
      });
    }, 14000);
    return () => clearInterval(interval);
  }, [TRAFFIC_CONDITIONS.length]);

  // Real-Life Live Weather matching Nigerian States
  const [liveWeather, setLiveWeather] = useState<LiveWeatherData | null>(null);

  const activeStateId = previewState ? previewState.id : currentState?.id || 'lagos';

  useEffect(() => {
    let isMounted = true;
    fetchRealLifeWeather(activeStateId).then((data) => {
      if (isMounted) setLiveWeather(data);
    });
    // Refresh weather every 5 minutes
    const interval = setInterval(() => {
      fetchRealLifeWeather(activeStateId).then((data) => {
        if (isMounted) setLiveWeather(data);
      });
    }, 5 * 60 * 1000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [activeStateId]);

  const [activeInteriorLocation, setActiveInteriorLocation] = useState<{
    id: string;
    name: string;
    type: string;
    floorsCount?: number;
    desc?: string;
  } | null>(null);

  // Commute Transport Modal state (when player clicks building to travel to it)
  const [pendingCommuteTarget, setPendingCommuteTarget] = useState<LocationPOI | null>(null);
  const [playerSchools, setPlayerSchools] = useState<any[]>([]);
  const [playerDealerships, setPlayerDealerships] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    const loadWorldBusinesses = async () => {
      try {
        const [schRes, dlrRes, fsSchools, fsDealers] = await Promise.all([
          safeFetchApiJson<any>('/api/schools/state'),
          safeFetchApiJson<any>('/api/dealerships/state'),
          fetchWorldSchoolsFromFirestore(),
          fetchWorldDealershipsFromFirestore(),
        ]);
        if (!active) return;
        const apiSchools = schRes.apiAvailable && schRes.ok ? schRes.data?.schools : null;
        const apiDealers = dlrRes.apiAvailable && dlrRes.ok ? dlrRes.data?.dealerships : null;
        setPlayerSchools(mergeRealWorldEntities([apiSchools, staticGetSchoolsState().schools, fsSchools]));
        setPlayerDealerships(mergeRealWorldEntities([apiDealers, staticGetDealershipsState().dealerships, fsDealers]));
      } catch {
        if (!active) return;
        setPlayerSchools(mergeRealWorldEntities([staticGetSchoolsState().schools]));
        setPlayerDealerships(mergeRealWorldEntities([staticGetDealershipsState().dealerships]));
      }
    };
    loadWorldBusinesses();
    const timer = setInterval(loadWorldBusinesses, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activeStateId, isPhoneOpen]);

  // Active in-flight live simulation state (30s domestic, 60s international)
  const [activeFlightSimulation, setActiveFlightSimulation] = useState<{
    originName: string;
    originIata: string;
    originCity?: string;
    destinationName: string;
    destinationIata: string;
    destinationCity?: string;
    isInternational: boolean;
    airlineName: string;
    aircraftModel: string;
    destState: StateData;
    fare: number;
  } | null>(null);

  const triggerFlightWithSimulation = (
    destState: StateData,
    fare: number,
    customAirlineName?: string,
    customAircraft?: string
  ) => {
    const isCanada = destState.id === 'canada' || currentState.id === 'canada';
    const originAirportObj = STATE_AIRPORTS[currentState.id] || {
      airportName: currentState.name + ' Airport',
      iata: currentState.id === 'canada' ? 'YYZ' : (currentState.id.slice(0, 3).toUpperCase() || 'LOS'),
      city: currentState.name,
      type: 'major_domestic' as const,
    };
    const destAirportObj = destState.id === 'canada'
      ? { airportName: 'Toronto Pearson International Airport (YYZ)', iata: 'YYZ', city: 'Toronto, Canada' }
      : (STATE_AIRPORTS[destState.id] || { airportName: destState.name + ' Airport', iata: destState.id.slice(0, 3).toUpperCase() || 'ABV', city: destState.capital });

    // Close any open travel/booking modals
    setTravelBookingModalState(null);
    setPreviewState(null);
    setIsAirportModalOpen(false);
    setIsPhoneOpen(false);

    setActiveFlightSimulation({
      originName: currentState.name,
      originIata: originAirportObj.iata,
      originCity: originAirportObj.city,
      destinationName: destState.name,
      destinationIata: destAirportObj.iata,
      destinationCity: destAirportObj.city,
      isInternational: isCanada,
      airlineName: customAirlineName || (isCanada ? 'Air Canada / Air Peace Transatlantic Jet' : (DOMESTIC_AIRLINES.find(a => a.id === selectedAirlineId)?.name || 'Air Peace')),
      aircraftModel: customAircraft || (isCanada ? 'Boeing 787-9 Dreamliner' : 'Boeing 737-800 NextGen'),
      destState,
      fare,
    });
  };

  // Active interstate bus road simulation state (strictly 60 seconds / 1 minute)
  const [activeBusSimulation, setActiveBusSimulation] = useState<{
    destinationState: StateData;
    busOperator: string;
    fare: number;
  } | null>(null);

  const triggerBusWithSimulation = (
    destState: StateData,
    fare: number,
    busOperator: string = 'GIGM / Young Shall Grow Luxury Coach'
  ) => {
    setTravelBookingModalState(null);
    setPreviewState(null);
    setIsAirportModalOpen(false);
    setIsPhoneOpen(false);

    setActiveBusSimulation({
      destinationState: destState,
      busOperator,
      fare,
    });
  };

  // Real-world clock & live date (Dynamic for Canada Eastern Time vs Nigeria WAT)
  const [realClock, setRealClock] = useState<string>('8:20 PM');
  const [realDate, setRealDate] = useState<string>('Mon 12');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      if (activeStateId === 'canada') {
        setRealClock(now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }));
        setRealDate(now.toLocaleDateString([], { weekday: 'short', day: 'numeric', timeZone: 'America/Toronto' }));
      } else {
        setRealClock(now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }));
        setRealDate(now.toLocaleDateString([], { weekday: 'short', day: 'numeric', timeZone: 'Africa/Lagos' }));
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [activeStateId]);

  // Player's Dynamic Mood Calculation (dynamically reacts to health, hunger, energy & happiness)
  const playerMood = useMemo(() => {
    if (health < 25) return { label: 'Sick / Unwell', emoji: '🤒' };
    if (hunger < 25) return { label: 'Starving', emoji: '🤤' };
    if (energy < 25) return { label: 'Exhausted', emoji: '😴' };
    if (happiness < 25) return { label: 'Depressed', emoji: '😞' };

    const avg = (energy + hunger + happiness + health) / 4;
    if (avg >= 85) return { label: 'Thriving', emoji: '🤩' };
    if (avg >= 70) return { label: 'Very Happy', emoji: '😄' };
    if (avg >= 50) return { label: 'Content', emoji: '😌' };
    if (avg >= 35) return { label: 'Stressed', emoji: '🥱' };
    return { label: 'Struggling', emoji: '😫' };
  }, [energy, hunger, happiness, health]);

  // Handle Home Button Click -> Smoothly glide 3D aerial camera directly over player's house
  const handleGoToMyHouse = () => {
    if (previewState) {
      onShowToast(`You are currently previewing ${previewState.name}. Travel back to your home state to view your house!`);
      return;
    }

    let xPct = 50;
    let yPct = 72;
    let houseId = 'player_home';

    if (activeHome) {
      xPct = activeHome.x || 54;
      yPct = activeHome.y || 76;
      houseId = activeHome.id;
    } else {
      xPct = userProfile?.socialClass === 'nepo' ? 74 : userProfile?.socialClass === 'mapo' ? 52 : 36;
      yPct = userProfile?.socialClass === 'nepo' ? 32 : userProfile?.socialClass === 'mapo' ? 48 : 70;
    }

    map3dRef.current?.flyToPercent(xPct, yPct, 74);
    setHighlightedLocationId(houseId);
    triggerSound?.('stamp');
    onShowToast("📍 Centered on your residence! Click your house to enter.");
  };

  // State selection logic: opens the travel booking modal showing current state, destination and real prices
  const handleSelectStateTab = (stateId: string) => {
    setIsOthersDropdownOpen(false);
    const targetState = stateId === 'canada'
      ? CANADA_STATE_DATA
      : NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === stateId);
    if (!targetState) return;

    if (stateId === currentState.id) {
      setPreviewState(null);
      setTravelBookingModalState(null);
      onShowToast(`Active in ${targetState.name}!`);
    } else {
      setPreviewState(targetState);
      setTravelBookingModalState(targetState);
      if (targetState.id === 'canada') {
        setTravelBookingMode('plane');
      }
      triggerSound?.('coin');
    }
  };

  // Handle Travel Confirmation from Travel Booking Modal
  const handleConfirmStateTravel = (mode: 'bus' | 'plane' | 'private') => {
    const destState = travelBookingModalState || previewState;
    if (!destState) return;

    if (destState.id === 'canada' && mode === 'bus') {
      setCanadaBusJokeModalOpen(true);
      return;
    }

    const isOwner = Boolean(userProfile?.isOwner === true && userProfile?.role === 'owner' && userProfile?.isVerified === true);

    // PRIVATE FLEET TRAVEL (Private Jet, Helicopter, Yacht)
    if (mode === 'private') {
      const fuelCost = destState.id === 'canada' ? 3850000 : 1650000;
      if (moneyNGN < fuelCost && !isOwner) {
        onShowToast(`Insufficient funds for VIP Fleet Fuel! Fuel surcharge is ${formatNaira(fuelCost)}.`);
        triggerSound?.('alert');
        return;
      }
      if (destState.id === 'canada') {
        if (!hasCanadaTravelClearance(userProfile)) {
          onShowToast('⛔ CBSA Clearance Blocked: Valid Canadian Visa / Permit required even for private fleet entry!');
          triggerSound?.('alert');
          return;
        }
      }
      if (onUpdateMoney) onUpdateMoney(-fuelCost);
      if (onUpdateStats) onUpdateStats({ happiness: 50, energy: -5 });
      const assetTitle = userLuxuryVehicles[0] || 'Private Jet Fleet';
      triggerFlightWithSimulation(destState, fuelCost, assetTitle, 'Gulfstream G700 / Superyacht VIP Transit');
      onShowToast(`👑 Cruised to ${destState.name} in your ${assetTitle} (-${formatNaira(fuelCost)} Fuel, +50 Joy)!`);
      triggerSound?.('success');
      setTravelBookingModalState(null);
      setPreviewState(null);
      return;
    }

    let fare = 0;
    let airlineName = '';
    let aircraftModel = '';
    if (destState.id === 'canada') {
      if (!hasCanadaTravelClearance(userProfile)) {
        onShowToast('⛔ CBSA Clearance Blocked: Valid Canadian Visa, Study Permit, Work Permit, or PR Card required! Open phone to apply in Immigration App.');
        triggerSound?.('alert');
        return;
      }
      const effectiveAirlineId = CANADA_AIRLINES.some((a) => a.id === selectedAirlineId)
        ? selectedAirlineId
        : 'air_canada';
      const flight = calculateDomesticFlightDetails(currentState.id, destState.id, effectiveAirlineId, liveCitizensCount, selectedCabinClass);
      fare = flight.totalFareNGN;
      airlineName = flight.airlineName;
      aircraftModel = flight.aircraftModel;
    } else if (mode === 'bus') {
      const trip = calculateInterstateTrip(currentState.id, destState.id, currentState.name, destState.name);
      fare = trip.fareNGN;
    } else {
      const flight = calculateDomesticFlightDetails(currentState.id, destState.id, selectedAirlineId, liveCitizensCount, selectedCabinClass);
      fare = flight.totalFareNGN;
      airlineName = flight.airlineName;
      aircraftModel = flight.aircraftModel;
    }

    if (moneyNGN < fare && !isOwner) {
      onShowToast(`Insufficient funds for ${mode === 'plane' ? 'flight' : 'bus ticket'}! Need ${formatNaira(fare)}`);
      triggerSound?.('alert');
      return;
    }

    if (mode === 'plane') {
      triggerFlightWithSimulation(destState, fare, airlineName, aircraftModel);
      return;
    }

    // Interstate road travel by bus -> Trigger strictly 60s (1m) coach bus animation
    triggerBusWithSimulation(destState, fare, 'GIGM / Young Shall Grow Luxury Coach');
  };

  // Handle Location Click on Map
  const handleLocationClick = (loc: LocationPOI) => {
    if (previewState) {
      onShowToast(`You are currently previewing ${previewState.name}! Travel here by Bus or Plane to enter ${loc.name}.`);
      return;
    }
    if (loc.type === 'airport') {
      setIsAirportModalOpen(true);
      triggerSound?.('stamp');
      return;
    }
    setPendingCommuteTarget(loc);
    triggerSound?.('stamp');
  };

  // Handle Commute Selection (Trek, Keke, Danfo, Bolt, Car)
  const handleConfirmCommute = (mode: 'trek' | 'keke' | 'danfo' | 'bolt' | 'car') => {
    if (!pendingCommuteTarget) return;

    let fare = 0;
    let energyCost = 0;
    let hungerCost = 0;
    let joyGain = 0;
    let label = '';

    if (mode === 'trek') {
      fare = 0;
      energyCost = 6;
      hungerCost = 5;
      label = '🚶 Trekked on foot under the Nigerian sun (Free, ₦0)!';
    } else if (mode === 'keke') {
      fare = 300;
      energyCost = 2;
      hungerCost = 2;
      label = '🛺 Commuted via Keke Napep (-₦300)!';
    } else if (mode === 'danfo') {
      fare = 600;
      energyCost = 3;
      hungerCost = 3;
      label = '🚐 Boarded yellow Danfo bus with conductor (-₦600)!';
    } else if (mode === 'bolt') {
      fare = 2500;
      joyGain = 8;
      label = '🚕 Arrived in air-conditioned Bolt cab (-₦2,500, +8 Joy)!';
    } else if (mode === 'car') {
      fare = 1200;
      joyGain = 10;
      label = '🚗 Drove personal luxury ride (-₦1,200 Fuel, +10 Joy)!';
    }

    if (moneyNGN < fare) {
      onShowToast(`Insufficient funds! Need ₦${fare.toLocaleString()}`);
      triggerSound?.('alert');
      return;
    }

    if (fare > 0 && onUpdateMoney) onUpdateMoney(-fare);
    if (onUpdateStats) {
      const thirstCost = mode === 'trek' ? 6 : mode === 'keke' || mode === 'danfo' ? 3 : 0;
      onUpdateStats({
        energy: -energyCost,
        hunger: -hungerCost,
        thirst: thirstCost > 0 ? -thirstCost : undefined,
        happiness: joyGain,
      });
    }

    const target = pendingCommuteTarget;
    setPendingCommuteTarget(null);
    onShowToast(label);
    triggerSound?.(fare > 0 ? 'coin' : 'stamp');

    // Enter building interior!
    setActiveInteriorLocation({
      id: target.id,
      name: target.name,
      type: target.type,
      floorsCount: target.floorsCount || 2,
      desc: target.desc,
    });
  };

  // Handle Airport Flight Booking from Airport Terminal Modal
  const handleConfirmFlightBooking = () => {
    const destState = NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === selectedFlightStateId);
    if (!destState) return;

    const details = calculateDomesticFlightDetails(
      currentState.id,
      selectedFlightStateId,
      selectedAirlineId,
      liveCitizensCount,
      selectedCabinClass
    );
    const flightFare = details.totalFareNGN;

    const isOwner = Boolean(userProfile?.isOwner === true && userProfile?.role === 'owner' && userProfile?.isVerified === true);
    if (moneyNGN < flightFare && !isOwner) {
      onShowToast(`Insufficient funds! Flight ticket costs ${formatNaira(flightFare)}`);
      triggerSound?.('alert');
      return;
    }

    const selectedCabin = FLIGHT_CABIN_CLASSES.find((c) => c.id === selectedCabinClass) || FLIGHT_CABIN_CLASSES[0];
    if (onUpdateStats) {
      onUpdateStats({ happiness: selectedCabin.joyBonus, energy: -5 });
    }

    setIsAirportModalOpen(false);
    setPreviewState(null);
    triggerFlightWithSimulation(destState, flightFare, details.airlineName, details.aircraftModel);
  };

  // Other 33 states excluding Lagos, Abuja (fct/fct_abuja), and Imo
  const otherStatesList = useMemo(() => {
    return NIGERIA_36_STATES_ALPHABETICAL.filter(
      (s) => s.id !== 'lagos' && s.id !== 'fct' && s.id !== 'fct_abuja' && s.id !== 'imo'
    );
  }, []);

  const displayedStateName = previewState ? previewState.name : currentState?.name || 'Lagos';
  const activeStateLocations = useMemo(() => {
    const base = getStateLocations(activeStateId);
    const normState = activeStateId.toLowerCase();
    const dynamicSchools: LocationPOI[] = (playerSchools || [])
      .filter((s) => String(s.stateId || '').toLowerCase() === normState)
      .map((s) => ({
        id: s.id,
        name: s.name,
        type: s.poiType === 'university' ? 'university' : 'school',
        tagLabel:
          s.status === 'UNDER_CONSTRUCTION'
            ? `UNDER CONSTRUCTION (${s.schoolTypeName})`
            : `${s.schoolTypeName} · @${s.ownerUsername}`,
        x: Number(s.x) || 44,
        y: Number(s.y) || 40,
        desc: s.motto || 'Player-founded academic institution',
        floorsCount: s.floorsCount || 2,
        constructionCompletesAt: s.status === 'UNDER_CONSTRUCTION' ? Number(s.completesAt) : undefined,
        isPlayerBuilt: true,
        ownerUsername: s.ownerUsername,
      }));
    const dynamicDealers: LocationPOI[] = (playerDealerships || [])
      .filter((d) => String(d.stateId || '').toLowerCase() === normState)
      .map((d) => ({
        id: d.id,
        name: d.name,
        type: 'dealership',
        tagLabel: `AUTO DEALERSHIP · @${d.ownerUsername}`,
        x: Number(d.x) || 64,
        y: Number(d.y) || 44,
        desc: `${d.tagline} (${(d.inventory || []).filter((v: any) => v.status === 'AVAILABLE').length} cars on lot)`,
        floorsCount: d.floorsCount || 2,
        isPlayerBuilt: true,
        ownerUsername: d.ownerUsername,
      }));
    return [...base, ...dynamicSchools, ...dynamicDealers];
  }, [activeStateId, playerSchools, playerDealerships]);
  const stateLandmarks = useMemo(() => getStateLandmarks(activeStateId), [activeStateId]);

  // Locations filtered by category and search
  const filteredLocations = useMemo(() => {
    return activeStateLocations.filter((loc) => {
      let matchCat = true;
      if (locationsCategoryFilter === 'Markets') {
        matchCat = loc.type === 'market' || loc.type === 'mall' || loc.type === 'supermarket';
      } else if (locationsCategoryFilter === 'Schools') {
        matchCat = loc.type === 'school' || loc.type === 'university';
      } else if (locationsCategoryFilter === 'Hospitals') {
        matchCat = loc.type === 'hospital' || (loc.type as string) === 'pharmacy';
      } else if (locationsCategoryFilter === 'Banks') {
        matchCat = loc.type === 'bank' || loc.type === 'betting';
      } else if (locationsCategoryFilter === 'Eateries') {
        matchCat = loc.type === 'eatery' || loc.type === 'restaurant';
      } else if (locationsCategoryFilter === 'Hotels & Nightlife') {
        matchCat = loc.type === 'hotel' || loc.type === 'club' || loc.type === 'stadium' || loc.type === 'zoo';
      } else if (locationsCategoryFilter === 'Govt & Law') {
        matchCat = loc.type === 'gov' || loc.type === 'police' || loc.type === 'court';
      } else if (locationsCategoryFilter === 'Transit & Auto') {
        matchCat = loc.type === 'airport' || loc.type === 'mechanic' || loc.type === 'dealership';
      }

      const query = locationsSearchQuery.trim().toLowerCase();
      const matchSearch =
        !query ||
        loc.name.toLowerCase().includes(query) ||
        loc.tagLabel.toLowerCase().includes(query) ||
        (loc.desc && loc.desc.toLowerCase().includes(query)) ||
        loc.type.toLowerCase().includes(query);

      return matchCat && matchSearch;
    });
  }, [activeStateLocations, locationsCategoryFilter, locationsSearchQuery]);

  // Compute Player Residences placed on the active state's 3D map
  const activeHomeLocations = useMemo<HomePOIEntry[]>(() => {
    const displayedId = (previewState ? previewState.id : currentState.id).toLowerCase();
    const stateProperties = [...(ownedProperties || [])].filter(
      (p) => !p.stateId || p.stateId.toLowerCase() === displayedId
    );

    if (activeHome && (!activeHome.stateId || activeHome.stateId.toLowerCase() === displayedId)) {
      if (!stateProperties.some((p) => p.id === activeHome.id)) {
        stateProperties.push(activeHome);
      }
    }

    if (
      stateProperties.length === 0 &&
      !previewState &&
      (!userProfile?.spawnStateId || userProfile.spawnStateId.toLowerCase() === currentState.id.toLowerCase())
    ) {
      const defX = userProfile?.socialClass === 'nepo' ? 74 : userProfile?.socialClass === 'mapo' ? 52 : 36;
      const defY = userProfile?.socialClass === 'nepo' ? 32 : userProfile?.socialClass === 'mapo' ? 48 : 70;
      return [
        {
          id: 'player_home',
          name: `${userProfile?.firstName || 'Citizen'}'s Residence`,
          type: 'home',
          tagLabel: 'MY RESIDENCE',
          x: defX,
          y: defY,
          desc: 'Personal private residence',
          floorsCount: userProfile?.socialClass === 'nepo' ? 3 : 1,
          isPrimaryHome: true,
        },
      ];
    }

    return stateProperties.map((prop) => {
      const isPrimary = !activeHome || activeHome?.id === prop.id;
      return {
        id: prop.id,
        name: prop.title,
        type: 'home',
        tagLabel: isPrimary ? 'PRIMARY HOME' : 'RESIDENCE',
        x: prop.x || 54,
        y: prop.y || 76,
        desc: prop.desc || 'Personal residence',
        floorsCount: prop.floorsCount || 2,
        isPrimaryHome: isPrimary,
        propertyRef: prop,
      };
    });
  }, [ownedProperties, activeHome, currentState.id, previewState, userProfile?.spawnStateId, userProfile?.socialClass, userProfile?.firstName]);

  // Jump to location with smooth 3D aerial glide and close dropdown automatically
  const handleFlyToLocation = (loc: LocationPOI) => {
    setIsLocationsDropdownOpen(false);
    map3dRef.current?.flyToPercent(loc.x, loc.y, 76);
    setHighlightedLocationId(loc.id);
    triggerSound?.('coin');
    onShowToast(`📍 Moved camera to ${loc.name}!`);
  };

  // Realistic NEPA Power Grid State (Abuja ~92% light ON, Lagos ~68%, varying across Nigeria; completely hidden & 100% in Canada)
  const getStateNepaProb = (stId: string): number => {
    const s = stId.toLowerCase().trim();
    if (s === 'fct' || s === 'fct_abuja' || s === 'abuja') return 0.92; // Abuja: takes light but barely
    if (s === 'lagos') return 0.68;
    if (s === 'rivers') return 0.70;
    if (['edo', 'delta', 'enugu', 'anambra', 'ogun', 'oyo', 'kano', 'kaduna'].includes(s)) return 0.60;
    return 0.48;
  };

  const [nepaLightOn, setNepaLightOn] = useState<boolean>(() => {
    if (activeStateId === 'canada') return true;
    try {
      const raw = localStorage.getItem('naija_life_nepa_grid');
      if (raw) {
        const parsed = JSON.parse(raw);
        const normKey = (activeStateId || 'lagos').toLowerCase().replace(/\s+/g, '_');
        const targetKey = (normKey === 'fct_abuja' || normKey === 'fct') ? 'fct' : normKey;
        const st = parsed[targetKey] || parsed['fct_abuja'] || parsed[normKey];
        if (st && typeof st.lightOn === 'boolean') return st.lightOn;
      }
    } catch {}
    return false;
  });

  useEffect(() => {
    if (activeStateId === 'canada') {
      setNepaLightOn(true);
      return;
    }

    const normKey = (activeStateId || 'lagos').toLowerCase().replace(/\s+/g, '_');
    const targetKey = (normKey === 'fct_abuja' || normKey === 'fct') ? 'fct' : normKey;

    const resolveStateLight = (gridObj: any): boolean | null => {
      if (!gridObj) return null;
      const stateData = gridObj[targetKey] || (targetKey === 'fct' ? gridObj['fct_abuja'] : null) || gridObj[normKey];
      if (stateData && typeof stateData.lightOn === 'boolean') {
        return stateData.lightOn;
      }
      return null;
    };

    const fetchNepaStatus = async () => {
      try {
        const res = await safeFetchApiJson<{ grid?: any }>('/api/nepa/grid');
        if (res.ok && res.data?.grid) {
          const lightStatus = resolveStateLight(res.data.grid);
          if (lightStatus !== null) {
            setNepaLightOn(lightStatus);
          }
        }
      } catch {}
    };

    fetchNepaStatus();
    // Fast 2s polling so the live dynamic cycle and owner phone overrides correspond seamlessly
    const interval = setInterval(fetchNepaStatus, 2000);

    // Real-time broadcast channel coordination between phone control room and map
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('naija_life_nepa');
      bc.onmessage = (evt) => {
        if (evt.data?.grid) {
          const lightStatus = resolveStateLight(evt.data.grid);
          if (lightStatus !== null) {
            setNepaLightOn(lightStatus);
          }
        }
      };
    } catch {}

    return () => {
      clearInterval(interval);
      try { bc?.close(); } catch {}
    };
  }, [activeStateId]);

  // Location, weather, and time-of-day aware Random Street Encounters spawner
  useEffect(() => {
    if (previewState) {
      setWorldEncounters([]);
      return;
    }

    const syncNodes = (forceInitial = false) => {
      setWorldEncounters((prev) =>
        generateWorldEncounterNodes({
          existingNodes: prev,
          stateId: activeStateId,
          stateName: displayedStateName,
          locations: activeStateLocations,
          homeLocations: activeHomeLocations,
          weather: liveWeather,
          progression: streetProgression,
          sharedEvent: sharedStreetEvent,
          maxNodes: 4,
          forceImmediate: forceInitial,
        })
      );
    };

    syncNodes(true);
    const timer = setInterval(() => syncNodes(false), 22_000);
    return () => clearInterval(timer);
  }, [
    previewState,
    activeStateId,
    displayedStateName,
    activeStateLocations,
    activeHomeLocations,
    liveWeather?.weatherType,
    liveWeather?.isDay,
    sharedStreetEvent?.eventId,
    sharedStreetEvent?.participants?.length,
  ]);

  // Optional brief street delay timer tick
  useEffect(() => {
    if (!streetProgression.activeDelayUntil || streetProgression.activeDelayUntil <= Date.now()) return;
    const t = setInterval(() => setDelayNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, [streetProgression.activeDelayUntil]);

  const activeDelaySecsLeft =
    streetProgression.activeDelayUntil &&
    streetProgression.activeDelayUntil > delayNowMs &&
    streetProgression.activeDelayUntil !== delayDismissedUntil
      ? Math.ceil((streetProgression.activeDelayUntil - delayNowMs) / 1000)
      : 0;

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#0a1610] select-none text-white"
    >
      {/* =========================================================================
          TOP FLOATING CAPSULES (HUD STATUS BAR)
          ========================================================================= */}
      <div className="absolute top-1.5 sm:top-2.5 inset-x-0 z-30 flex flex-col items-center gap-1 sm:gap-1.5 pointer-events-none px-1 sm:px-2 select-none">
        {/* ROW 1: FLOATING STATUS CAPSULE */}
        <div className="pointer-events-auto bg-[#101b14]/95 border border-zinc-700/70 rounded-full px-2.5 sm:px-5 py-1 sm:py-1.5 flex items-center gap-2 sm:gap-4 text-[10px] sm:text-xs shadow-2xl max-w-[98vw] overflow-x-auto no-scrollbar">
          {/* Weather & Time */}
          <div
            className="flex items-center gap-1 sm:gap-1.5 text-zinc-100 font-bold shrink-0"
            title={`Live Weather in ${displayedStateName}: ${liveWeather?.temperatureC ?? 28}°C · ${liveWeather?.conditionLabel ?? 'Clear'} · Wind ${liveWeather?.windSpeedKmh ?? 10} km/h`}
          >
            <span>{liveWeather?.conditionEmoji || '☀️'}</span>
            <span className="font-mono text-[10px] sm:text-xs text-amber-300">
              {liveWeather?.temperatureC ?? 28}°C
            </span>
            <span className="hidden md:inline text-[10px] text-emerald-300/90 font-semibold">
              {liveWeather?.conditionLabel || 'Clear'}
            </span>
            <span className="text-zinc-500">·</span>
            <span className="font-mono text-[10px] sm:text-xs">
              {realDate} · {realClock}
            </span>
          </div>

          <div className="h-3 w-px bg-zinc-700/80" />

          {/* Player Mood */}
          <div className="flex items-center gap-1 text-emerald-400 font-bold text-[10px] sm:text-xs shrink-0">
            <span>{playerMood.emoji}</span>
            <span>{playerMood.label}</span>
          </div>



          <div className="h-3 w-px bg-zinc-700/80" />

          {/* Sound Toggle (Mute/Unmute owner broadcast music or game audio) */}
          <button
            type="button"
            onClick={() => {
              if (onToggleMusicMute) onToggleMusicMute();
              else setSoundMuted(!soundMuted);
            }}
            className="text-zinc-400 hover:text-white transition-colors cursor-pointer p-0.5 shrink-0"
            title={isMusicMuted ? 'Unmute Owner Radio / Music' : 'Mute Owner Radio / Music'}
          >
            {isMusicMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
            ) : (
              <Volume2 className={`w-3.5 h-3.5 ${isBroadcastPlaying ? 'text-emerald-400 animate-pulse' : 'text-zinc-300'}`} />
            )}
          </button>

          {/* Green Wallet Pill: Live BigInt minor-unit precision for Nigeria (NGN) & Canada (CAD) */}
          <div
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full bg-[#1e6f47] text-white font-mono font-black text-[10px] sm:text-xs shadow-md border border-emerald-400/30 shrink-0"
            title={`Nigeria: ${formatNairaFromKobo(userProfile?.ngnKobo, effectiveNGN)} · Canada: ${formatCadFromCents(userProfile?.cadCents, effectiveCAD)}`}
          >
            <span>
              {activeStateId === 'canada'
                ? formatCadFromCents(userProfile?.cadCents, effectiveCAD)
                : formatNairaFromKobo(userProfile?.ngnKobo, effectiveNGN)}
            </span>
          </div>
        </div>

        {/* ROW 2: NEPA (NIGERIA ONLY), STATE SELECTOR, LOCATIONS DIRECTORY & DYNAMIC LIVE TRAFFIC STATUS */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 max-w-[98vw]">
          {/* NEPA Status Indicator: Disappears in Canada as requested! Realistic for Nigerian states */}
          {activeStateId !== 'canada' && (
            <div
              className={`border rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 flex items-center gap-1.5 shadow-xl backdrop-blur-md text-[9px] sm:text-[11px] font-black uppercase font-mono transition-colors shrink-0 ${
                nepaLightOn
                  ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                  : 'bg-rose-950/90 border-rose-500/70 text-rose-300 animate-pulse'
              }`}
              title={`NEPA Power Grid Status in ${displayedStateName}: ${nepaLightOn ? 'Light is ON (Grid Active)' : 'No Light (NEPA Outage)'}`}
            >
              <Zap className={`w-3 h-3 ${nepaLightOn ? 'text-emerald-400' : 'text-rose-400'}`} />
              <span>NEPA: {nepaLightOn ? 'ON' : 'OFF'}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${nepaLightOn ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]' : 'bg-rose-500 shadow-[0_0_8px_#ef4444]'}`} />
            </div>
          )}

          <div className="bg-[#101b14]/90 border border-zinc-700/70 rounded-full px-2 sm:px-3 py-0.5 sm:py-1 flex items-center gap-1.5 sm:gap-2 shadow-xl backdrop-blur-md text-[10px] sm:text-xs">
            {/* State Dropdown Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsOthersDropdownOpen(!isOthersDropdownOpen);
                  setIsLocationsDropdownOpen(false);
                }}
                className="flex items-center gap-1 sm:gap-1.5 text-white hover:text-amber-300 font-black transition-colors cursor-pointer px-1.5 sm:px-2 py-0.5"
              >
                <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
                <span className="truncate max-w-[85px] sm:max-w-none">{displayedStateName}</span>
                <ChevronDown className={`w-3 h-3 text-zinc-400 transition-transform ${isOthersDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Nigerian States Selection Dropdown */}
              {isOthersDropdownOpen && (
                <div className="absolute left-0 top-8 w-56 max-h-80 overflow-y-auto bg-zinc-950/98 border border-zinc-700 rounded-2xl p-1.5 shadow-2xl backdrop-blur-md z-50 space-y-0.5">
                  <div className="text-[10px] font-mono font-bold text-amber-300 px-2 py-1 uppercase border-b border-zinc-800">
                    Switch Active State Map
                  </div>
                  {/* International Expansion Section (Canada) */}
                  <div className="py-1 border-b border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => handleSelectStateTab('canada')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                        (previewState?.id === 'canada' || (!previewState && currentState?.id === 'canada'))
                          ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white font-black'
                          : 'text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>🇨🇦</span>
                        <span>Canada (International)</span>
                      </span>
                      <span className="text-[9px] uppercase tracking-wider text-red-300 font-mono font-bold">150 Locations Live</span>
                    </button>
                  </div>
                  {/* Primary 3 States first */}
                  <div className="py-1 border-b border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => handleSelectStateTab('lagos')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                        (previewState?.id === 'lagos' || (!previewState && currentState?.id === 'lagos'))
                          ? 'bg-emerald-600 text-white'
                          : 'text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span>🏙️ Lagos State</span>
                      <span className="text-[9px] uppercase tracking-wider text-emerald-300">Commercial Hub</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectStateTab('fct')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                        (previewState?.id === 'fct' || previewState?.id === 'fct_abuja' || (!previewState && (currentState?.id === 'fct' || currentState?.id === 'fct_abuja')))
                          ? 'bg-blue-600 text-white'
                          : 'text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span>🏛️ Abuja (FCT)</span>
                      <span className="text-[9px] uppercase tracking-wider text-sky-300">Federal Capital</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectStateTab('imo')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                        (previewState?.id === 'imo' || (!previewState && currentState?.id === 'imo'))
                          ? 'bg-emerald-600 text-white'
                          : 'text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span>🌴 Imo State</span>
                      <span className="text-[9px] uppercase tracking-wider text-emerald-300">Eastern Heartland</span>
                    </button>
                  </div>
                  {/* All other states */}
                  {otherStatesList.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSelectStateTab(st.id)}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer flex items-center justify-between"
                    >
                      <span>{st.name} State</span>
                      <span className="text-[10px] text-zinc-500">{st.zone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="h-3 w-px bg-zinc-700/80" />

            {/* Locations Directory Button (shows full list of every location in state) */}
            <button
              type="button"
              onClick={() => {
                setIsLocationsDropdownOpen(!isLocationsDropdownOpen);
                setIsOthersDropdownOpen(false);
              }}
              className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold transition-all cursor-pointer flex items-center gap-1 sm:gap-1.5 ${
                isLocationsDropdownOpen
                  ? 'bg-amber-400 text-zinc-950 font-black shadow-lg shadow-amber-400/30'
                  : 'text-amber-300 hover:text-white hover:bg-zinc-800'
              }`}
              title={`View directory of all ${activeStateLocations.length} locations in ${displayedStateName}`}
            >
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
              <span className="font-bold">Locations</span>
              <span className="text-[9px] sm:text-[10px] px-1 sm:px-1.5 py-0.2 rounded-full bg-zinc-800/90 text-amber-200 font-mono font-bold">
                {activeStateLocations.length}
              </span>
            </button>

            {/* Names Toggle Button (Auto shows full names of all locations across map) */}
            <button
              type="button"
              onClick={() => {
                const nextState = !showLocationNames;
                setShowLocationNames(nextState);
                onShowToast(nextState ? '🏷️ Full location names visible across all buildings!' : '🏷️ Location names hidden (hover pins to view)');
              }}
              className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold transition-all cursor-pointer flex items-center gap-1 sm:gap-1.5 ${
                showLocationNames
                  ? 'bg-emerald-500 text-zinc-950 font-black shadow-lg shadow-emerald-500/30 ring-1 ring-emerald-300'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
              title="Toggle full location names on the map"
            >
              <span className="text-xs">🏷️</span>
              <span className="font-bold">Names</span>
              <span className={`text-[8px] sm:text-[9px] px-1 sm:px-1.5 py-0.2 rounded font-mono font-black uppercase ${showLocationNames ? 'bg-zinc-950 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                {showLocationNames ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="h-3 w-px bg-zinc-700/80" />

            {/* Dynamic Live Traffic Indicator Pill */}
            <div
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-zinc-900/90 border ${TRAFFIC_CONDITIONS[trafficIndex].border} text-[9px] sm:text-[10px] font-bold ${TRAFFIC_CONDITIONS[trafficIndex].color} transition-all duration-300 whitespace-nowrap`}
              title={`Live Traffic in ${displayedStateName}: ${TRAFFIC_CONDITIONS[trafficIndex].subtitle}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${TRAFFIC_CONDITIONS[trafficIndex].dot} animate-pulse`} />
              <span>{TRAFFIC_CONDITIONS[trafficIndex].label}</span>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          LOCATIONS DIRECTORY DROPDOWN (PULLED WHEN CLICKING LOCATIONS BUTTON)
          ========================================================================= */}
      {isLocationsDropdownOpen && (
        <div className="absolute top-28 right-4 sm:right-16 w-[92vw] sm:w-[420px] max-h-[75vh] bg-zinc-950/95 border-2 border-amber-500/50 rounded-3xl p-4 shadow-2xl backdrop-blur-2xl z-40 flex flex-col pointer-events-auto animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 font-bold">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <span>{displayedStateName} Locations Directory</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400/20 text-amber-300 text-[10px]">
                    {filteredLocations.length} Places
                  </span>
                </h3>
                <p className="text-[10px] text-zinc-400">Click any location to automatically move map there</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsLocationsDropdownOpen(false)}
              className="p-1 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative mt-3 mb-2.5">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={locationsSearchQuery}
              onChange={(e) => setLocationsSearchQuery(e.target.value)}
              placeholder={`Search in ${displayedStateName} (e.g. Market, Hospital, Bank)...`}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-7 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {locationsSearchQuery && (
              <button
                type="button"
                onClick={() => setLocationsSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-none mb-2">
            {[
              { id: 'All', label: 'All', icon: '📍' },
              { id: 'Markets', label: 'Markets & Malls', icon: '🛒' },
              { id: 'Schools', label: 'Schools & Unis', icon: '🎓' },
              { id: 'Hospitals', label: 'Hospitals', icon: '🏥' },
              { id: 'Banks', label: 'Banks & Money', icon: '🏦' },
              { id: 'Eateries', label: 'Eateries', icon: '🍲' },
              { id: 'Hotels & Nightlife', label: 'Hotels & Clubs', icon: '🎉' },
              { id: 'Govt & Law', label: 'Govt & Law', icon: '⚖️' },
              { id: 'Transit & Auto', label: 'Transit & Auto', icon: '🚗' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setLocationsCategoryFilter(cat.id)}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                  locationsCategoryFilter === cat.id
                    ? 'bg-amber-400 text-zinc-950 font-black shadow-md'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {/* Locations List */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 scrollbar-none">
            {filteredLocations.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No locations found matching "{locationsSearchQuery}" in {displayedStateName}.
              </div>
            ) : (
              filteredLocations.map((loc) => {
                const logo = getLocationLogo(loc.type);
                return (
                  <div
                    key={loc.id}
                    onClick={() => handleFlyToLocation(loc)}
                    className="p-2.5 rounded-2xl bg-zinc-900/80 hover:bg-zinc-800/90 border border-zinc-800/80 hover:border-amber-400/50 flex items-center justify-between gap-3 cursor-pointer transition-all group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-base shrink-0 group-hover:scale-110 transition-transform">
                        {logo}
                      </div>
                      <div className="truncate">
                        <div className="text-xs font-black text-white group-hover:text-amber-300 transition-colors truncate">
                          {loc.name}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5">
                          <span className="uppercase text-[9px] font-bold text-amber-400/80">{loc.tagLabel}</span>
                          <span>·</span>
                          <span className="truncate">{loc.desc}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1 text-[10px] font-bold text-amber-400 group-hover:translate-x-0.5 transition-transform">
                      <span className="hidden sm:inline">Move Map</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          PREVIEW MODE FLOATING BANNER (WHEN USER CLICKS STATE THEY ARE NOT IN)
          ========================================================================= */}
      {previewState && (
        <div className="absolute top-28 inset-x-4 z-35 pointer-events-auto max-w-2xl mx-auto">
          <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 border-2 border-amber-500/60 rounded-3xl p-3.5 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-amber-500 text-black font-black text-[10px] uppercase">
                  PREVIEW MODE
                </span>
                <span className="text-xs font-bold text-white">Viewing {previewState.name} State Map</span>
              </div>
              <p className="text-[10px] text-zinc-400 mt-0.5">
                You currently reside in <span className="text-emerald-400 font-bold">{currentState.name} State</span>. Travel here to live, work, and enter buildings!
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Option 1: Travel by Bus (Hidden for Canada - Flight only!) */}
              {previewState.id !== 'canada' && (
                <button
                  type="button"
                  onClick={() => {
                    setTravelBookingMode('bus');
                    setTravelBookingModalState(previewState);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-all hover:scale-105"
                >
                  <Bus className="w-3.5 h-3.5" />
                  <span>Book Bus</span>
                </button>
              )}

              {/* Option 2: Travel by Plane */}
              <button
                type="button"
                onClick={() => {
                  setTravelBookingMode('plane');
                  setTravelBookingModalState(previewState);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-all hover:scale-105"
              >
                <Plane className="w-3.5 h-3.5" />
                <span>{previewState.id === 'canada' ? 'Board Flight to Canada (₦5,000,000)' : 'Book Flight'}</span>
              </button>

              {/* Option 3: Return to current state map */}
              <button
                type="button"
                onClick={() => setPreviewState(null)}
                className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                title="Return to your current state map"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TRUE 3D TOP-DOWN AERIAL CITY MAP VIEWPORT (THREE.JS WEBGL)
          ========================================================================= */}
      <NaijaCity3DCanvas
        ref={map3dRef}
        activeStateId={activeStateId}
        locations={activeStateLocations}
        homeLocations={activeHomeLocations}
        stateLandmarks={stateLandmarks}
        userProfile={userProfile}
        showLocationNames={showLocationNames}
        highlightedLocationId={highlightedLocationId}
        liveWeather={liveWeather}
        nepaLightOn={nepaLightOn}
        trafficLevelId={TRAFFIC_CONDITIONS[trafficIndex].id}
        reduceShadows={deviceOptimizationProfile?.reducedShadows || deviceType === 'mobile'}
        isModalBlocking={
          isPhoneOpen ||
          isBuyModeOpen ||
          isAirportModalOpen ||
          isStreetHubOpen ||
          Boolean(activeEncounter) ||
          Boolean(pendingCommuteTarget) ||
          Boolean(travelBookingModalState) ||
          Boolean(activeInteriorLocation) ||
          Boolean(activeFlightSimulation) ||
          Boolean(activeBusSimulation)
        }
        streetEncounters={worldEncounters}
        onEncounterClick={(enc) => {
          if (previewState) {
            onShowToast(`Travel to ${previewState.name} first to interact with street encounters there!`);
            return;
          }
          setActiveEncounter(enc);
          triggerSound?.('coin');
        }}
        onLocationClick={(loc, homeProp) => {
          if (homeProp && onSelectActiveHome) {
            onSelectActiveHome(homeProp);
          }
          handleLocationClick(loc);
        }}
        onAirportClick={() => {
          if (previewState) {
            onShowToast(`You are currently previewing ${previewState.name}! Travel here by Bus or Plane to use this airport.`);
            return;
          }
          setIsAirportModalOpen(true);
          triggerSound?.('stamp');
        }}
        onZoomPercentChange={setZoomPercent}
      />

      {/* =========================================================================
          ZOOM IN / OUT / AERIAL RESET FLOATING CONTROLS
          ========================================================================= */}
      <div className="absolute right-5 bottom-24 z-35 pointer-events-auto flex flex-col gap-1.5 bg-[#101b14]/95 border border-zinc-700/80 p-1.5 rounded-2xl shadow-2xl">
        <button
          type="button"
          onClick={() => map3dRef.current?.zoomByFactor(0.8)}
          className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-black text-base flex items-center justify-center transition-colors cursor-pointer border border-zinc-700"
          title="Zoom In"
        >
          +
        </button>
        <div className="text-[9px] font-mono font-bold text-center text-zinc-400 select-none">
          {zoomPercent}%
        </div>
        <button
          type="button"
          onClick={() => map3dRef.current?.zoomByFactor(1.24)}
          className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-black text-base flex items-center justify-center transition-colors cursor-pointer border border-zinc-700"
          title="Zoom Out"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => map3dRef.current?.resetAerialView()}
          className="w-8 h-8 rounded-xl bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 flex items-center justify-center transition-colors cursor-pointer border border-emerald-700/60"
          title="Reset Top-Down Aerial Camera"
        >
          <Compass className="w-4 h-4" />
        </button>
      </div>

      {/* =========================================================================
          BOTTOM-LEFT HUD: 3D AVATAR PORTRAIT RING + VITALS (HUNGER, THIRST, ENERGY, HEALTH, JOY)
          ========================================================================= */}
      <div className="absolute bottom-[66px] sm:bottom-5 left-2 sm:left-5 z-30 pointer-events-auto flex items-center gap-2 sm:gap-3 bg-[#101b14]/95 border border-zinc-750/90 rounded-2xl sm:rounded-3xl p-1.5 sm:p-2.5 shadow-2xl backdrop-blur-md scale-90 sm:scale-100 origin-bottom-left">
        {/* Circular 3D Avatar Portrait with Neon Green Ring */}
        <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-emerald-950 border-2 sm:border-3 border-emerald-400 p-0.5 shadow-[0_0_15px_rgba(52,211,153,0.5)] flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-emerald-500/30">
          <CharacterRenderer avatar={userProfile?.avatar} size="sm" fullBody={false} showBackground={false} />
        </div>

        {/* Vitals Bars in 2 Clean Rows */}
        <div className="flex flex-col gap-1 sm:gap-1.5">
          {/* Row 1: Hunger (orange), Thirst (sky), Energy (yellow) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1" title={`Hunger: ${Math.round(hunger)}%`}>
              <span className="text-[9px] sm:text-[10px]">🍔</span>
              <div className="w-8 sm:w-10 h-1.5 sm:h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-orange-500 transition-all duration-300" style={{ width: `${Math.max(0, Math.min(100, hunger))}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-1" title={`Thirst: ${Math.round(thirst)}%`}>
              <span className="text-[9px] sm:text-[10px]">💧</span>
              <div className="w-8 sm:w-10 h-1.5 sm:h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${Math.max(0, Math.min(100, thirst))}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-1" title={`Energy: ${Math.round(energy)}%`}>
              <span className="text-[9px] sm:text-[10px]">⚡</span>
              <div className="w-8 sm:w-10 h-1.5 sm:h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${Math.max(0, Math.min(100, energy))}%` }} />
              </div>
            </div>
          </div>

          {/* Row 2: Health (rose), Happiness (emerald), Status (purple) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1" title={`Health: ${Math.round(health)}%`}>
              <span className="text-[9px] sm:text-[10px]">❤️</span>
              <div className="w-8 sm:w-10 h-1.5 sm:h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${Math.max(0, Math.min(100, health))}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-1" title={`Joy: ${Math.round(happiness)}%`}>
              <span className="text-[9px] sm:text-[10px]">🎉</span>
              <div className="w-8 sm:w-10 h-1.5 sm:h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all duration-300" style={{ width: `${Math.max(0, Math.min(100, happiness))}%` }} />
              </div>
            </div>

            {(() => {
              const avgVitals = (energy + hunger + thirst + health + happiness) / 5;
              const feeling = avgVitals >= 75
                ? { emoji: '😁', label: 'Thriving' }
                : avgVitals >= 50
                ? { emoji: '🙂', label: 'Balanced' }
                : avgVitals >= 25
                ? { emoji: '😓', label: 'Strained' }
                : { emoji: '🆘', label: 'Critical' };
              return (
                <div className="flex items-center gap-1" title="Overall Vitals & Mood">
                  <span className="text-[9px] sm:text-[10px]">{feeling.emoji}</span>
                  <span className="text-[9px] font-bold text-zinc-300 hidden sm:inline truncate max-w-[54px]">{feeling.label}</span>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* =========================================================================
          BOTTOM DOCK (MATCHING LAGOS LIFE REFERENCE PHOTO WITH MY HOUSE & BUY)
          ========================================================================= */}
      <div className="absolute bottom-2 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 bg-[#101b14]/95 border border-zinc-700/80 rounded-full px-3 sm:px-5 py-1.5 sm:py-2 shadow-2xl backdrop-blur-md flex items-center gap-3 sm:gap-6 max-w-[96vw]">
        {/* 1. HOME BUTTON */}
        <button
          type="button"
          onClick={handleGoToMyHouse}
          className="flex flex-col items-center gap-0.5 text-zinc-300 hover:text-white transition-colors cursor-pointer group"
          title="Home / Residence"
        >
          <HomeIcon className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-300 group-hover:text-emerald-400 transition-colors" />
        </button>

        {/* 2. DRIVE / VEHICLES BUTTON */}
        <button
          type="button"
          onClick={() => {
            if (activeVehicle) {
              onShowToast(`🚗 Cruising in ${activeVehicle.name} (${activeVehicle.speed} · Prestige +${activeVehicle.prestige})`);
              triggerSound?.('coin');
            } else {
              setIsPhoneOpen(true);
              onShowToast('Visit Auto Mart in Phone to buy a ride!');
            }
          }}
          className="flex flex-col items-center gap-0.5 text-zinc-300 hover:text-white transition-colors cursor-pointer group"
          title="Drive / Vehicles"
        >
          <Car className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-300 group-hover:text-amber-400 transition-colors" />
        </button>

        {/* 3. MAP BUTTON (GREEN ACTIVE PILL MATCHING REFERENCE PHOTO) */}
        <div className="px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full bg-[#1b432a] border border-emerald-400/50 flex items-center gap-1.5 sm:gap-2 text-white font-bold text-[11px] sm:text-xs shadow-inner">
          <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
          <span className="text-emerald-200">Map</span>
        </div>

        {/* 4. "MY HOUSE" BUTTON (DIRECT SHORTCUT KEPT PER EXPLICIT REQUEST) */}
        <button
          type="button"
          onClick={handleGoToMyHouse}
          className="flex flex-col items-center gap-0.5 text-zinc-300 hover:text-emerald-400 transition-colors cursor-pointer group"
          title="Enter your house interior"
        >
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-emerald-950/80 border border-emerald-500/50 flex items-center justify-center">
            <span className="text-[10px] sm:text-xs">🏡</span>
          </div>
          <span className="text-[8px] sm:text-[9px] font-black text-emerald-400 whitespace-nowrap">My House</span>
        </button>

        {/* 5. "BUY" BUTTON (DIRECT SHORTCUT KEPT PER EXPLICIT REQUEST) */}
        <button
          type="button"
          onClick={() => setIsBuyModeOpen(true)}
          className="flex flex-col items-center gap-0.5 text-zinc-300 hover:text-amber-400 transition-colors cursor-pointer group"
          title="Open Buy Mart"
        >
          <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 group-hover:scale-110 transition-transform" />
          <span className="text-[8px] sm:text-[9px] font-bold text-amber-300">Buy</span>
        </button>

        {/* 6. LAPTOP OS DOCK LAUNCHER */}
        <button
          type="button"
          onClick={() => {
            if (!hasOwnedLaptop) {
              onShowToast('💻 Buy a laptop in Device Store inside NaijaPhone to unlock Laptop OS!');
              triggerSound?.('alert');
              return;
            }
            setIsLaptopOpen(true);
            triggerSound?.('coin');
          }}
          className={`flex flex-col items-center gap-0.5 transition-colors cursor-pointer group ${
            hasOwnedLaptop ? 'text-sky-300 hover:text-sky-200' : 'text-zinc-500 hover:text-zinc-300'
          }`}
          title={hasOwnedLaptop ? 'Open Laptop OS & Code Studio' : 'Locked — Purchase a laptop in Device Store'}
        >
          <div className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg border flex items-center justify-center relative ${
            hasOwnedLaptop
              ? 'bg-sky-950/90 border-sky-400/60 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
              : 'bg-zinc-900/80 border-zinc-700/60'
          }`}>
            <Laptop className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${hasOwnedLaptop ? 'text-sky-300' : 'text-zinc-500'}`} />
            {!hasOwnedLaptop && <Lock className="w-2.5 h-2.5 text-amber-400 absolute -top-1 -right-1" />}
          </div>
          <span className={`text-[8px] sm:text-[9px] font-bold whitespace-nowrap ${hasOwnedLaptop ? 'text-sky-300' : 'text-zinc-500'}`}>
            Laptop
          </span>
        </button>

        {/* 7. STREET ENCOUNTERS HUB BUTTON */}
        <button
          type="button"
          onClick={() => setIsStreetHubOpen((v) => !v)}
          className="relative flex flex-col items-center gap-0.5 text-zinc-300 hover:text-emerald-300 transition-colors cursor-pointer group"
          title="Street Encounters, Live Events & Contacts"
        >
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-emerald-950/85 border border-emerald-500/50 flex items-center justify-center">
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />
          </div>
          <span className="text-[8px] sm:text-[9px] font-bold text-emerald-300 whitespace-nowrap">
            Street ({worldEncounters.length})
          </span>
        </button>

        {/* 8. PHONE BUTTON (SLEEK TILTED SMARTPHONE GRAPHIC MATCHING REFERENCE PHOTO) */}
        <button
          type="button"
          onClick={() => setIsPhoneOpen(true)}
          className="relative flex flex-col items-center cursor-pointer group hover:scale-110 transition-transform"
          title="Open Naija Phone"
        >
          <div className="w-5 h-7 sm:w-6 sm:h-8 rounded-md bg-gradient-to-tr from-purple-600 via-indigo-500 to-sky-400 border border-white/60 p-0.5 shadow-lg flex flex-col justify-between items-center rotate-6 group-hover:rotate-0 transition-transform">
            <div className="w-2 sm:w-2.5 h-0.5 bg-black rounded-full" />
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <span className="w-2 h-2 rounded-full bg-emerald-400 absolute -top-1 -right-1 ring-2 ring-zinc-950 animate-ping" />
        </button>
      </div>

      {/* =========================================================================
          OPTIONAL DISMISSIBLE BRIEF STREET DELAY BANNER
          ========================================================================= */}
      {activeDelaySecsLeft > 0 && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-xl bg-amber-950/95 border border-amber-500/70 text-amber-200 text-xs font-bold shadow-xl flex items-center gap-3">
          <span>⏳ {streetProgression.activeDelayReason || 'Short street delay'} ({activeDelaySecsLeft}s)</span>
          <button
            type="button"
            onClick={() => setDelayDismissedUntil(streetProgression.activeDelayUntil || 0)}
            className="text-amber-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =========================================================================
          STREET ENCOUNTERS & CONTACTS DRAWER
          ========================================================================= */}
      {isStreetHubOpen && (
        <div className="fixed inset-0 z-45 bg-black/70 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-lg rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden text-white">
            <div className="px-4 py-3 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Footprints className="w-4 h-4 text-emerald-400" />
                  Street Encounters & Contacts — {displayedStateName}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Rank: <strong className="text-emerald-300">{getStreetRankTitle(streetProgression.streetReputation, activeStateId === 'canada')}</strong> · Rep {streetProgression.streetReputation} · Charisma {streetProgression.charisma}
                  {activeStateId !== 'canada' ? ` · Pidgin ${streetProgression.pidginFluency}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsStreetHubOpen(false)}
                className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Shared World Event Banner */}
              {sharedStreetEvent && sharedStreetEvent.stateId === activeStateId && (
                <div className="rounded-xl bg-purple-950/40 border border-purple-700/70 p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-black uppercase text-purple-300">Live Shared World Event</div>
                    <div className="text-sm font-bold text-white">{sharedStreetEvent.title}</div>
                    <div className="text-xs text-zinc-300">
                      {sharedStreetEvent.zoneLabel} · {sharedStreetEvent.participants.length} joined
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await joinSharedStreetEvent({
                        stateId: activeStateId,
                        username: userProfile?.username || 'Citizen',
                      });
                      const matching = worldEncounters.find((e) => e.isSharedWorldEvent);
                      setIsStreetHubOpen(false);
                      if (matching) {
                        map3dRef.current?.flyToWorld(matching.worldX, matching.worldZ, 64);
                        setActiveEncounter(matching);
                      } else {
                        map3dRef.current?.flyToWorld(sharedStreetEvent.worldX, sharedStreetEvent.worldZ, 64);
                        onShowToast(`Joined ${sharedStreetEvent.title}!`);
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-xs shrink-0 cursor-pointer"
                  >
                    Join Event
                  </button>
                </div>
              )}

              {/* Active 3D Encounters on Map */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-zinc-400">
                  Active Street Scenes Nearby ({worldEncounters.length})
                </div>
                {worldEncounters.length === 0 ? (
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-xs text-zinc-400">
                    The streets are calm right now. New encounters spawn naturally based on location, weather, and time of day.
                  </div>
                ) : (
                  worldEncounters.map((enc) => {
                    const accent = getEncounterPinAccent(enc.category);
                    return (
                      <div
                        key={enc.instanceId}
                        className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl shrink-0">{accent.emoji}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate">{enc.title}</div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {enc.npcName} · {enc.zoneLabel}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsStreetHubOpen(false);
                              map3dRef.current?.flyToWorld(enc.worldX, enc.worldZ, 64);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
                          >
                            Locate
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsStreetHubOpen(false);
                              setActiveEncounter(enc);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
                          >
                            Interact
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Remembered NPC Contacts */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-zinc-400">
                  Street Contacts & Memory ({Object.keys(streetProgression.npcMemories).length})
                </div>
                {Object.values(streetProgression.npcMemories).length === 0 ? (
                  <div className="text-xs text-zinc-500">
                    Interact with citizens on the 3D city map to build friendships, favors, and NPC memory.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.values(streetProgression.npcMemories)
                      .sort((a, b) => b.bond - a.bond)
                      .map((mem) => (
                        <div
                          key={mem.npcId}
                          className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{mem.name}</span>
                            <span className={mem.isFriend ? 'text-emerald-400 font-bold' : 'text-zinc-400'}>
                              {mem.isFriend ? 'Friend' : `Bond ${mem.bond}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400">{mem.role} · Met {mem.metCount}x</div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          AIRPORT TERMINAL MODAL (DOMESTIC REAL FARES + INTERNATIONAL CORRIDORS)
          ========================================================================= */}
      {isAirportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-xl bg-zinc-950 border-2 border-sky-500/60 rounded-3xl p-5 sm:p-6 shadow-[0_0_50px_rgba(14,165,233,0.3)] text-left space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-sky-950 border border-sky-400 flex items-center justify-center text-2xl shadow-inner">
                  ✈️
                </div>
                <div>
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <span>{stateLandmarks.airportName}</span>
                  </h3>
                  <p className="text-xs text-sky-300 font-mono">
                    Departure Terminal · Origin: {currentState.name} State ({STATE_AIRPORTS[currentState.id]?.iata || 'LOS'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAirportModalOpen(false)}
                className="text-zinc-500 hover:text-white cursor-pointer p-1 rounded-xl hover:bg-zinc-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Wing Switcher Tabs: Domestic vs International */}
            <div className="grid grid-cols-2 p-1 bg-zinc-900 border border-zinc-800 rounded-2xl">
              <button
                type="button"
                onClick={() => setAirportModalTab('domestic')}
                className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  airportModalTab === 'domestic'
                    ? 'bg-sky-500 text-zinc-950 shadow-md font-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <span>🇳🇬 Domestic Flights (36 States)</span>
              </button>
              <button
                type="button"
                onClick={() => setAirportModalTab('international')}
                className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  airportModalTab === 'international'
                    ? 'bg-sky-500 text-zinc-950 shadow-md font-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <span>🌍 International Concourse (Japa)</span>
              </button>
            </div>

            {/* TAB 1: DOMESTIC FLIGHTS */}
            {airportModalTab === 'domestic' && (
              <div className="space-y-4">
                {/* Destination Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-300 block">
                    Choose Destination Airport (36 Nigerian States):
                  </label>
                  <select
                    value={selectedFlightStateId}
                    onChange={(e) => setSelectedFlightStateId(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-3.5 py-2.5 text-xs text-white cursor-pointer focus:outline-none focus:border-sky-400"
                  >
                    {NIGERIA_36_STATES_ALPHABETICAL.map((st) => {
                      const isCurrent = st.id === currentState.id;
                      return (
                        <option
                          key={st.id}
                          value={st.id}
                          disabled={isCurrent}
                          className={isCurrent ? 'text-zinc-500 bg-zinc-950 font-bold' : ''}
                        >
                          {st.name} State {isCurrent ? '— (Current Location - Already Here / Unavailable)' : `— ${STATE_AIRPORTS[st.id]?.airportName || `${st.name} Airport`} (${STATE_AIRPORTS[st.id]?.iata || 'NGA'})`}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Real Live Surge Notice if triggered by live player volume */}
                {airportFlightDetails.isSurgeActive && (
                  <div className="p-3 rounded-2xl bg-amber-950/70 border border-amber-500/60 text-amber-300 text-xs flex items-start gap-2 shadow-inner">
                    <span className="text-base shrink-0">🔥</span>
                    <div>
                      <span className="font-black uppercase text-[10px] tracking-wide block">Peak Airspace Traffic Alert:</span>
                      <p className="text-[11px] text-amber-200 mt-0.5">{airportFlightDetails.surgeReason}</p>
                    </div>
                  </div>
                )}

                {/* Airline Selection (5 Real Nigerian Carriers) */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-zinc-300 block">
                    Select Commercial Carrier:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {DOMESTIC_AIRLINES.map((carrier) => {
                      const carrierFlight = calculateDomesticFlightDetails(
                        currentState.id,
                        selectedFlightStateId,
                        carrier.id,
                        liveCitizensCount
                      );
                      const isSelected = selectedAirlineId === carrier.id;
                      return (
                        <button
                          key={carrier.id}
                          type="button"
                          onClick={() => setSelectedAirlineId(carrier.id)}
                          className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-sky-950/90 border-sky-400 ring-2 ring-sky-400/40 shadow-lg shadow-sky-950'
                              : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-lg">{carrier.logo}</span>
                            <span className="text-[9px] font-mono font-bold text-zinc-400">{carrier.multiplier}x</span>
                          </div>
                          <div className="text-xs font-black text-white mt-1">{carrier.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{carrier.aircraft}</div>
                          <div className="text-xs font-mono text-emerald-400 font-black mt-1">
                            {formatNaira(carrierFlight.totalFareNGN)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cabin Class Selection (All 4 Real Flying Plans: Economy, Premium Economy, Business, First Class) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Select Travel Cabin Class & Flying Plan:
                    </label>
                    <span className="text-[10px] text-amber-300 font-mono font-bold">4 Cabin Tiers</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {FLIGHT_CABIN_CLASSES.map((cabin) => {
                      const isSelected = selectedCabinClass === cabin.id;
                      const cabinDetails = calculateDomesticFlightDetails(
                        currentState.id,
                        selectedFlightStateId,
                        selectedAirlineId,
                        liveCitizensCount,
                        cabin.id
                      );
                      return (
                        <button
                          key={cabin.id}
                          type="button"
                          onClick={() => setSelectedCabinClass(cabin.id)}
                          className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-gradient-to-br from-amber-950/60 via-zinc-900 to-sky-950/60 border-amber-400 ring-2 ring-amber-400/40 shadow-xl'
                              : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xl">{cabin.icon}</span>
                              <div>
                                <div className="text-xs font-black text-white flex items-center gap-1.5">
                                  <span>{cabin.name}</span>
                                  {isSelected && (
                                    <span className="px-1.5 py-0.2 rounded bg-amber-400 text-black text-[8px] font-black uppercase">
                                      Selected
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-zinc-400 font-mono">
                                  Baggage: <span className="text-zinc-300 font-bold">{cabin.baggage}</span>
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-mono font-black text-emerald-400 block">
                                {formatNaira(cabinDetails.totalFareNGN)}
                              </span>
                              <span className="text-[9px] font-mono text-amber-300">+{cabin.joyBonus} Joy</span>
                            </div>
                          </div>
                          {/* Cabin perks */}
                          <div className="mt-2 pt-2 border-t border-zinc-800/80 flex flex-wrap gap-1">
                            {cabin.perks.slice(0, 3).map((perk, pIdx) => (
                              <span
                                key={pIdx}
                                className="px-1.5 py-0.5 rounded-md bg-zinc-950/80 border border-zinc-800 text-[9px] text-zinc-300 font-sans"
                              >
                                {perk}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Flight Route & Ticket Summary */}
                <div className="bg-zinc-900/90 rounded-2xl p-3.5 border border-zinc-800 space-y-2 font-mono">
                  <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2">
                    <div>
                      <span className="text-zinc-500 text-[10px] block">FLIGHT ROUTE</span>
                      <span className="text-white font-bold">
                        {STATE_AIRPORTS[currentState.id]?.iata || 'LOS'} ➔ {STATE_AIRPORTS[selectedFlightStateId]?.iata || 'ABV'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-zinc-500 text-[10px] block">AIR DISTANCE & TIME</span>
                      <span className="text-sky-300 font-bold">
                        {airportFlightDetails.distanceKm} km · {airportFlightDetails.flightTimeFormatted}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">TOTAL COMMERCIAL AIRFARE:</span>
                      <span className="text-base font-black text-emerald-400">
                        {formatNaira(airportFlightDetails.totalFareNGN)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-zinc-400 block">WALLET BALANCE:</span>
                      <span className={`text-xs font-bold ${moneyNGN >= airportFlightDetails.totalFareNGN ? 'text-zinc-200' : 'text-rose-400'}`}>
                        {formatNaira(moneyNGN)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Confirm Flight Button */}
                <button
                  type="button"
                  onClick={handleConfirmFlightBooking}
                  className="w-full py-3.5 bg-gradient-to-r from-sky-500 via-blue-500 to-sky-500 hover:brightness-110 text-black font-black text-sm rounded-2xl cursor-pointer shadow-xl shadow-sky-950/80 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
                >
                  <Plane className="w-4 h-4 fill-black" />
                  <span>Confirm & Board Flight ({formatNaira(airportFlightDetails.totalFareNGN)})</span>
                </button>
              </div>
            )}

            {/* TAB 2: INTERNATIONAL CONCOURSE (CANADA EXCLUSIVE CORRIDOR) */}
            {airportModalTab === 'international' && (
              <div className="space-y-3">
                <div className="bg-red-950/50 border border-red-500/40 rounded-2xl p-3 text-xs text-red-200">
                  <p className="font-bold flex items-center gap-1.5">
                    <span>🇨🇦</span>
                    <span>Direct Nigeria-to-Canada International Air Corridor</span>
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Canada is the active international destination. Obtain an IRCC Canada Visa &amp; Nigerian Passport to board direct flights.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {INTERNATIONAL_DESTINATIONS.map((dest) => (
                    <div
                      key={dest.id}
                      className="p-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{dest.flag}</span>
                          <div>
                            <div className="text-xs font-black text-white flex items-center gap-2">
                              <span>{dest.country}</span>
                              <span className="text-zinc-400 font-mono text-[10px]">({dest.city})</span>
                            </div>
                            <div className="text-[10px] text-sky-300 font-mono">{dest.airport}</div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-mono font-black uppercase whitespace-nowrap">
                          {dest.status.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono bg-zinc-950/60 p-2 rounded-xl border border-zinc-800/80">
                        <div>
                          <span className="text-zinc-500 block">Flight Duration</span>
                          <span className="text-zinc-200 font-bold">{dest.flightDuration}</span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Ticket Price</span>
                          <span className="text-amber-400 font-bold">{dest.priceDisplay}</span>
                        </div>
                      </div>

                      <div className="text-[10px] text-zinc-400">{dest.desc}</div>
                      <div className="text-[9px] text-zinc-500 font-mono">
                        Requirements: {dest.visaRequirements}
                      </div>

                      {dest.id === 'canada' ? (
                        <div className="pt-2 border-t border-zinc-800 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              if (!hasCanadaTravelClearance(userProfile)) {
                                onShowToast('⛔ CBSA Clearance Blocked: Valid Canadian Visa, Study Permit, Work Permit, or PR Card required! Open phone to apply in Immigration App.');
                                triggerSound?.('alert');
                                return;
                              }
                              if (moneyNGN < 5000000) {
                                onShowToast('Insufficient funds! Direct transatlantic flight to Canada costs ₦5,000,000.');
                                triggerSound?.('alert');
                                return;
                              }
                              if (onUpdateMoney) onUpdateMoney(-5000000);
                              if (userProfile && onUpdateUserProfile) {
                                const flightReceipt = {
                                  id: `TX_AIR_CAN_${Date.now()}`,
                                  title: 'Transatlantic Flight to Toronto Pearson (YYZ)',
                                  category: 'flight' as const,
                                  amount: 5000000,
                                  date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                                  type: 'debit' as const,
                                  currency: 'NGN' as const,
                                };
                                onUpdateUserProfile({
                                  ...userProfile,
                                  receipts: [flightReceipt, ...(Array.isArray(userProfile.receipts) ? userProfile.receipts : [])].slice(0, 500),
                                });
                              }
                              triggerFlightWithSimulation(
                                CANADA_STATE_DATA as any,
                                5000000,
                                'Air Canada / Air Peace Transatlantic Jet',
                                'Boeing 787-9 Dreamliner'
                              );
                            }}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs shadow-lg cursor-pointer hover:scale-105 active:scale-95 transition-all"
                          >
                            Book & Board Direct Flight (₦5,000,000)
                          </button>
                        </div>
                      ) : (
                        <div className="pt-1 text-[9px] font-mono text-zinc-500">
                          Status: Diplomatic aviation clearance and bilaterial route integration in progress.
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          INTERSTATE TRAVEL & FLIGHT BOOKING MODAL (WHEN CLICKING STATE TABS)
          ========================================================================= */}
      {travelBookingModalState && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-lg bg-zinc-950 border-2 border-emerald-500/60 rounded-3xl p-5 sm:p-6 shadow-[0_0_50px_rgba(16,185,129,0.3)] text-left space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-950 border border-emerald-400 flex items-center justify-center text-xl shadow-inner">
                  🗺️
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-widest block">
                    Interstate Travel Booking
                  </span>
                  <h3 className="text-base font-black text-white">
                    {currentState.name} ➔ {travelBookingModalState.name} State
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTravelBookingModalState(null)}
                className="text-zinc-500 hover:text-white cursor-pointer p-1 rounded-xl hover:bg-zinc-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Travel Method Switcher: Bus vs Plane vs Private Fleet */}
            <div className={`grid ${hasLuxuryFleet ? 'grid-cols-3' : 'grid-cols-2'} p-1 bg-zinc-900 border border-zinc-800 rounded-2xl`}>
              <button
                type="button"
                onClick={() => {
                  if (travelBookingModalState.id === 'canada') {
                    setCanadaBusJokeModalOpen(true);
                  } else {
                    setTravelBookingMode('bus');
                  }
                }}
                className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  travelBookingMode === 'bus' && travelBookingModalState.id !== 'canada'
                    ? 'bg-teal-500 text-zinc-950 shadow-md font-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Bus className="w-4 h-4" />
                <span>Interstate Bus</span>
              </button>
              <button
                type="button"
                onClick={() => setTravelBookingMode('plane')}
                className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  travelBookingMode === 'plane'
                    ? 'bg-sky-500 text-zinc-950 shadow-md font-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Plane className="w-4 h-4" />
                <span>{travelBookingModalState.id === 'canada' ? 'Transatlantic Flight' : 'Domestic Flight'}</span>
              </button>
              {hasLuxuryFleet && (
                <button
                  type="button"
                  onClick={() => setTravelBookingMode('private')}
                  className={`py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    travelBookingMode === 'private'
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-black shadow-md font-black'
                      : 'text-amber-400 hover:text-white'
                  }`}
                >
                  <span>👑</span>
                  <span>Private Fleet</span>
                </button>
              )}
            </div>

            {/* BUS DETAILS (Strictly hidden if destination is Canada) */}
            {travelBookingModalState.id !== 'canada' && travelBookingMode === 'bus' && travelModalBusDetails && (
              <div className="space-y-3 bg-zinc-900/90 p-4 rounded-2xl border border-zinc-800">
                <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2">
                  <div>
                    <span className="text-zinc-500 text-[10px] block font-mono">OPERATOR</span>
                    <span className="text-white font-bold">{travelModalBusDetails.busOperator}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-zinc-500 text-[10px] block font-mono">ROAD DISTANCE</span>
                    <span className="text-teal-300 font-bold font-mono">
                      {travelModalBusDetails.distanceKm} km ({travelModalBusDetails.travelTimeFormatted})
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-zinc-400 block font-mono">COMMERCIAL BUS TARIFF:</span>
                    <span className="text-lg font-mono font-black text-emerald-400">
                      {formatNaira(travelModalBusDetails.fareNGN)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-zinc-400 block font-mono">YOUR WALLET:</span>
                    <span className={`text-xs font-mono font-bold ${moneyNGN >= travelModalBusDetails.fareNGN ? 'text-zinc-200' : 'text-rose-400'}`}>
                      {formatNaira(moneyNGN)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleConfirmStateTravel('bus')}
                  className="w-full py-3 bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 text-zinc-950 font-black text-xs rounded-xl cursor-pointer shadow-lg shadow-teal-950/80 flex items-center justify-center gap-2 mt-2"
                >
                  <Bus className="w-4 h-4" />
                  <span>Board Bus & Travel to {travelBookingModalState.name} ({formatNaira(travelModalBusDetails.fareNGN)})</span>
                </button>
              </div>
            )}

            {/* FLIGHT DETAILS */}
            {(travelBookingModalState.id === 'canada' || travelBookingMode === 'plane') && travelModalFlightDetails && (
              <div className="space-y-3 bg-zinc-900/90 p-4 rounded-2xl border border-zinc-800">
                {/* Airline Selector / Banner */}
                {travelBookingModalState.id === 'canada' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-zinc-400 uppercase font-bold">Select Transatlantic Carrier:</span>
                      <span className="text-red-400 font-bold">🍁 6 Approved Carriers</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {CANADA_AIRLINES.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => setSelectedAirlineId(al.id)}
                          className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                            selectedAirlineId === al.id
                              ? 'bg-red-950/70 border-red-500 ring-1 ring-red-400 shadow-md'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">{al.logo}</span>
                            <div className="text-[11px] font-bold text-white truncate">{al.name}</div>
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">{al.aircraft}</div>
                          <div className="text-[9px] text-emerald-400 font-mono font-bold mt-0.5">
                            {formatNaira(calculateDomesticFlightDetails(currentState.id, travelBookingModalState.id, al.id, liveCitizensCount, selectedCabinClass).totalFareNGN)}
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Cabin Class Selector for Canada */}
                    <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-zinc-400 uppercase font-bold">Cabin Class:</span>
                        <span className="text-amber-300 font-bold">4 Flying Tiers</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {CANADA_CABIN_CLASSES.map((cb) => (
                          <button
                            key={cb.id}
                            type="button"
                            onClick={() => setSelectedCabinClass(cb.id)}
                            className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                              selectedCabinClass === cb.id
                                ? 'bg-amber-950/60 border-amber-400 ring-1 ring-amber-400 shadow-md'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-white flex items-center gap-1">
                                <span>{cb.icon}</span>
                                <span>{cb.name}</span>
                              </span>
                              <span className="text-[9px] font-mono text-amber-300 font-bold">+{cb.joyBonus} Joy</span>
                            </div>
                            <div className="text-[9px] text-zinc-400 font-mono mt-0.5 truncate">{cb.baggage}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-1.5">
                      {DOMESTIC_AIRLINES.slice(0, 3).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => setSelectedAirlineId(al.id)}
                          className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                            selectedAirlineId === al.id
                              ? 'bg-sky-950 border-sky-400 ring-1 ring-sky-400'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          <div className="text-xs font-bold text-white">{al.name}</div>
                          <div className="text-[9px] text-sky-400 font-mono font-bold mt-0.5">
                            {formatNaira(calculateDomesticFlightDetails(currentState.id, travelBookingModalState.id, al.id, liveCitizensCount, selectedCabinClass).totalFareNGN)}
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Cabin Class Selector for Domestic */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {FLIGHT_CABIN_CLASSES.map((cb) => (
                        <button
                          key={cb.id}
                          type="button"
                          onClick={() => setSelectedCabinClass(cb.id)}
                          className={`p-1.5 rounded-lg border text-left cursor-pointer transition-all text-[10px] ${
                            selectedCabinClass === cb.id
                              ? 'bg-sky-950 border-sky-400 text-white font-bold'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          <div className="truncate">{cb.icon} {cb.name}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2 font-mono">
                  <div>
                    <span className="text-zinc-500 text-[10px] block">AIR ROUTE</span>
                    <span className="text-white font-bold">
                      {STATE_AIRPORTS[currentState.id]?.iata || 'LOS'} ➔ {travelBookingModalState.id === 'canada' ? 'YYZ (Toronto)' : (STATE_AIRPORTS[travelBookingModalState.id]?.iata || 'ABV')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-zinc-500 text-[10px] block">FLIGHT TIME</span>
                    <span className="text-sky-300 font-bold">
                      {travelModalFlightDetails.distanceKm} km · {travelModalFlightDetails.flightTimeFormatted}
                    </span>
                  </div>
                </div>

                {/* Canada Document Status Notice */}
                {travelBookingModalState.id === 'canada' && (
                  <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[10px]">
                    {hasCanadaTravelClearance(userProfile) ? (
                      <span className="text-emerald-400 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> CBSA Clearance: Valid Canadian travel documents verified!
                      </span>
                    ) : (
                      <span className="text-amber-400 font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> CBSA Requirement: Valid Canadian Visa, Study Permit, Work Permit, or PR Card required. Apply in Immigration App on your phone.
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between font-mono">
                  <div>
                    <span className="text-[10px] text-zinc-400 block">
                      {travelBookingModalState.id === 'canada' ? 'TRANSATLANTIC FARE:' : 'DOMESTIC TICKET PRICE:'}
                    </span>
                    <span className="text-lg font-black text-emerald-400">
                      {formatNaira(travelModalFlightDetails.totalFareNGN)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-zinc-400 block">YOUR WALLET:</span>
                    <span className={`text-xs font-bold ${moneyNGN >= travelModalFlightDetails.totalFareNGN ? 'text-zinc-200' : 'text-rose-400'}`}>
                      {formatNaira(moneyNGN)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleConfirmStateTravel('plane')}
                  className="w-full py-3 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-black font-black text-xs rounded-xl cursor-pointer shadow-lg shadow-sky-950/80 flex items-center justify-center gap-2 mt-2"
                >
                  <Plane className="w-4 h-4 fill-black" />
                  <span>
                    {travelBookingModalState.id === 'canada'
                      ? `Board Transatlantic Flight & Fly to Canada (${formatNaira(travelModalFlightDetails.totalFareNGN)})`
                      : `Board Flight & Fly to ${travelBookingModalState.name} (${formatNaira(travelModalFlightDetails.totalFareNGN)})`}
                  </span>
                </button>
              </div>
            )}

            {/* PRIVATE FLEET DETAILS (JET / HELICOPTER / YACHT) */}
            {hasLuxuryFleet && travelBookingMode === 'private' && (
              <div className="space-y-3 bg-gradient-to-br from-amber-950/70 via-zinc-950 to-neutral-900 p-4 rounded-2xl border-2 border-amber-500/60 shadow-xl">
                <div className="flex items-center justify-between border-b border-amber-500/30 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">👑</span>
                    <div>
                      <span className="text-[10px] text-amber-400 font-mono font-bold uppercase block">
                        VIP Hangar & Marina Fleet
                      </span>
                      <h4 className="text-xs font-black text-white">
                        {userLuxuryVehicles[0] || 'Private Jet / Yacht Fleet'}
                      </h4>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[9px] font-black uppercase">
                    VIP OWNED
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 text-[10px] font-mono space-y-1">
                  <div className="flex justify-between text-zinc-400">
                    <span>Aviation / Marine Route:</span>
                    <span className="text-white font-bold">
                      {currentState.name} ➔ {travelBookingModalState.name}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>VIP Prestige & Joy Boost:</span>
                    <span className="text-amber-300 font-bold">+50 Joy (Pure Executive Comfort)</span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Flight Time:</span>
                    <span className="text-emerald-400 font-bold">Direct Supersonic / Express Cruise</span>
                  </div>
                </div>

                {/* Canada Document Requirement notice for private jet */}
                {travelBookingModalState.id === 'canada' && (
                  <div className="p-2 rounded-xl bg-red-950/50 border border-red-500/40 text-[9px] text-red-200">
                    CBSA Border Notice: Even on private charter or yacht, international aviation law requires valid Canadian documents.
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-zinc-800 font-mono">
                  <div>
                    <span className="text-[9px] text-zinc-400 uppercase block">Jet / Marine Fuel Surcharge:</span>
                    <span className="text-base font-black text-amber-400">
                      {formatNaira(travelBookingModalState.id === 'canada' ? 3850000 : 1650000)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] text-zinc-400 uppercase block">Wallet Balance:</span>
                    <span className={`text-xs font-bold ${moneyNGN >= (travelBookingModalState.id === 'canada' ? 3850000 : 1650000) ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatNaira(moneyNGN)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleConfirmStateTravel('private')}
                  className="w-full py-3 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-300 text-black font-black text-xs rounded-xl cursor-pointer shadow-lg shadow-amber-950/80 flex items-center justify-center gap-2 mt-2 transition-all active:scale-98"
                >
                  <span>👑</span>
                  <span>
                    Depart in {userLuxuryVehicles[0] || 'Private Fleet'} ({formatNaira(travelBookingModalState.id === 'canada' ? 3850000 : 1650000)} Fuel)
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          CANADA BUS JOKE MODAL ("shey you be mumu, you wan use bus go canada, ole, gerrout jorr😂")
          ========================================================================= */}
      {canadaBusJokeModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-gradient-to-b from-zinc-950 via-zinc-900 to-black border-2 border-amber-500 rounded-3xl p-6 shadow-[0_0_60px_rgba(245,158,11,0.5)] text-center space-y-4 animate-in zoom-in-95">
            <div className="w-20 h-20 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-4xl mx-auto shadow-inner">
              😂
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-widest block">
                Naija Life Transit Authority 🇳🇬
              </span>
              <h3 className="text-lg font-black text-white leading-tight">
                "shey you be mumu, you wan use bus go canada, ole, gerrout jorr😂"
              </h3>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-xs text-zinc-300 leading-relaxed font-sans">
              Oga who wan drive yellow Danfo or GIGM interstate bus cross Atlantic Ocean to Toronto? Water go drown you o! Transatlantic travel to Canada is strictly commercial flight or private jet.
            </div>
            <button
              type="button"
              onClick={() => setCanadaBusJokeModalOpen(false)}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-black font-black text-xs cursor-pointer shadow-xl transition-all"
            >
              Oya I hear you, gerrout! (Close)
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          COMMUTE & ENTER 3D INTERIOR MODAL
          ========================================================================= */}
      {pendingCommuteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-zinc-950 border border-emerald-500/40 rounded-3xl p-5 shadow-2xl text-left space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-zinc-800">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-black uppercase">
                  ENTER BUILDING INTERIOR
                </span>
                <h3 className="text-lg font-black text-white mt-1">{pendingCommuteTarget.name}</h3>
                <p className="text-xs text-zinc-400">
                  {currentState.name} · {pendingCommuteTarget.desc || pendingCommuteTarget.tagLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingCommuteTarget(null)}
                className="p-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingCommuteTarget.constructionCompletesAt &&
            pendingCommuteTarget.constructionCompletesAt > Date.now() ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/40 space-y-1.5">
                  <div className="text-xs font-black text-amber-300">
                    Campus Construction in Progress
                  </div>
                  <p className="text-xs text-zinc-300">
                    Contractors are finishing this 3D school building. It will open for tours, lectures, and student enrollment in{' '}
                    <span className="font-mono font-bold text-white">
                      {Math.max(1, Math.ceil((pendingCommuteTarget.constructionCompletesAt - Date.now()) / 1000))}s
                    </span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingCommuteTarget(null);
                    setPhoneInitialApp('my_school');
                    setIsPhoneOpen(true);
                  }}
                  className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
                >
                  Track Live Build Timer in My School App
                </button>
              </div>
            ) : pendingCommuteTarget.type === 'home' ? (
              <div className="space-y-3">
                <p className="text-xs text-zinc-300">
                  Step inside your private 3D residence to rest, cook, change clothes, store items, or decorate rooms.
                </p>
                <button
                  type="button"
                  onClick={() => handleConfirmCommute('trek')}
                  className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>ENTER RESIDENCE</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase text-zinc-400">Choose how to get there & enter:</p>
                {[
                  { mode: 'trek' as const, label: 'Trek on Foot', meta: 'Free (₦0) · -6 Energy, -5 Hunger', icon: '🚶' },
                  { mode: 'keke' as const, label: 'Keke Napep', meta: '₦300 · -2 Energy', icon: '🛺' },
                  { mode: 'danfo' as const, label: 'Yellow Danfo Bus', meta: '₦600 · -3 Energy', icon: '🚐' },
                  { mode: 'bolt' as const, label: 'Air-Con Bolt Ride', meta: '₦2,500 · +8 Joy', icon: '🚕' },
                  ...((ownedVehicles && ownedVehicles.length > 0)
                    ? [{ mode: 'car' as const, label: `Drive ${activeVehicle?.name || ownedVehicles[0].name}`, meta: '₦1,200 Fuel · +10 Joy', icon: '🚗' }]
                    : []),
                ].map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => handleConfirmCommute(opt.mode)}
                    className="w-full p-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-emerald-500/50 flex items-center justify-between text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{opt.icon}</span>
                      <div>
                        <div className="text-xs font-black text-white">{opt.label}</div>
                        <div className="text-[10px] text-zinc-400 font-mono">{opt.meta}</div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] font-black">
                      ENTER
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          INTERIOR VIEW MODAL (3D WALKABLE INTERIOR)
          ========================================================================= */}
      {activeInteriorLocation && (
        <InteriorView
          location={activeInteriorLocation}
          userProfile={userProfile}
          activeHome={activeHome}
          currentStateId={currentState.id}
          onExit={() => setActiveInteriorLocation(null)}
          onUpdateStats={onUpdateStats || (() => {})}
          onUpdateMoney={onUpdateMoney}
          onUpdateUserProfile={onUpdateUserProfile}
          onOpenPhoneApp={(app) => {
            setActiveInteriorLocation(null);
            const mappedApp =
              app === 'bank' ? 'banking' : app === 'properties' ? 'houses' : app;
            setPhoneInitialApp(mappedApp);
            setIsPhoneOpen(true);
          }}
          onOpenLaptopOS={() => {
            setActiveInteriorLocation(null);
            setIsLaptopOpen(true);
          }}
          onShowToast={onShowToast}
          triggerSound={triggerSound}
        />
      )}

      {/* =========================================================================
          BUY MODE MODAL (House Furnishings)
          ========================================================================= */}
      {isBuyModeOpen && (
        <BuyModeModal
          isOpen={isBuyModeOpen}
          onClose={() => setIsBuyModeOpen(false)}
          moneyNGN={effectiveNGN}
          ownedFurnitureIds={userProfile?.furnitureBought || []}
          onPurchaseItem={(item) => {
            if (effectiveNGN < item.priceNGN) {
              onShowToast(`Insufficient funds for ${item.name}!`);
              triggerSound?.('alert');
              return;
            }
            if (userProfile) {
              const curKobo = parseMinorString(userProfile.ngnKobo, effectiveNGN);
              const nextKobo = subtractMinorUnits(curKobo, majorToMinor(item.priceNGN));
              const nextMajor = minorToMajorNumber(nextKobo);
              const homeKey = activeHome?.id || 'player_home';
              const existingLayout = userProfile.houseLayouts?.[homeKey] || {
                propertyId: homeKey,
                wallTheme: 'cream' as const,
                floorTheme: 'oak' as const,
                lightsOn: true,
                placedFurniture: [],
              };
              const autoPlaced: import('../types/game').PlacedFurnitureItem = {
                instanceId: `pf_${Date.now()}_${item.id}`,
                furnitureId: item.id,
                name: item.name,
                category: item.category,
                x: ((existingLayout.placedFurniture.length % 4) - 1.5) * 2.1,
                z: 0.4 + Math.floor(existingLayout.placedFurniture.length / 4) * 1.4,
                rotationY: 0,
              };
              const purchaseReceipt: import('../types/game').BankReceipt = {
                id: `rcp_furn_${Date.now()}`,
                title: `Home Furnishings: ${item.name}`,
                amount: item.priceNGN,
                date: new Date().toLocaleDateString('en-GB'),
                type: 'debit',
                category: 'furniture',
                currency: 'NGN',
              };
              const updatedProfile: UserProfile = {
                ...userProfile,
                ngnKobo: nextKobo,
                cashNaira: 0,
                bankNaira: nextMajor,
                receipts: [purchaseReceipt, ...(Array.isArray(userProfile.receipts) ? userProfile.receipts : [])].slice(0, 500),
                furnitureBought: Array.from(new Set([...(userProfile.furnitureBought || []), item.id])),
                houseLayouts: {
                  ...(userProfile.houseLayouts || {}),
                  [homeKey]: {
                    ...existingLayout,
                    placedFurniture: [...existingLayout.placedFurniture, autoPlaced],
                  },
                },
              };
              onUpdateUserProfile?.(updatedProfile);
            } else if (onUpdateMoney) {
              onUpdateMoney(-item.priceNGN);
            }
            onShowToast(`🎉 Purchased and placed ${item.name} inside your house!`);
            triggerSound?.('success');
          }}
          triggerSound={triggerSound}
        />
      )}

      {/* =========================================================================
          NAIJA PHONE MODAL
          ========================================================================= */}
      <NaijaPhone
        isOpen={isPhoneOpen}
        onClose={() => setIsPhoneOpen(false)}
        userProfile={userProfile}
        moneyNGN={effectiveNGN}
        moneyUSD={moneyUSD}
        energy={energy}
        hunger={hunger}
        health={health}
        happiness={happiness}
        ownedProperties={ownedProperties}
        activeHome={activeHome}
        onSelectActiveHome={onSelectActiveHome || (() => {})}
        onBuyOrRentProperty={onBuyOrRentProperty || (() => {})}
        ownedVehicles={ownedVehicles}
        activeVehicle={activeVehicle}
        onSelectActiveVehicle={onSelectActiveVehicle || (() => {})}
        onBuyVehicle={onBuyVehicle || (() => {})}
        investments={investments}
        onInvest={onInvest || (() => {})}
        onLiquidateInvestment={onLiquidateInvestment || (() => {})}
        onUpdateMoney={onUpdateMoney || (() => {})}
        onUpdateStats={onUpdateStats || (() => {})}
        onLogAction={onLogAction || (() => {})}
        onShowToast={onShowToast}
        onLogout={onLogout}
        onUpdateProfile={onUpdateUserProfile}
        onCurrencyExchange={onCurrencyExchange}
        cloudSyncStatus={cloudSyncStatus}
        onTriggerCloudSync={onTriggerCloudSync}
        onOwnerResetAllProgress={onOwnerResetAllProgress}
        triggerSound={triggerSound}
        currentStateId={currentState.id}
        currentLocationLabel={(() => {
          const spot =
            activeInteriorLocation?.name ||
            activeStateLocations.find((l) => l.id === highlightedLocationId)?.name ||
            activeHome?.title ||
            (currentState.id === 'canada' ? 'Downtown Toronto Core' : `${currentState.name} Central District`);
          return `${spot} · ${currentState.name}`;
        })()}
        trafficLabel={TRAFFIC_CONDITIONS[trafficIndex]?.label || 'Go-Slow'}
        trafficMultiplier={
          trafficIndex === 0 ? 1.0 : trafficIndex === 1 ? 1.08 : trafficIndex === 2 ? 1.22 : trafficIndex === 3 ? 1.42 : 1.68
        }
        onOpenLaptopOS={() => {
          setIsPhoneOpen(false);
          setIsLaptopOpen(true);
        }}
        onAcquireDealershipVehicle={onAcquireDealershipVehicle}
        onFlyToMapCoord={(x, y, name) => {
          setIsPhoneOpen(false);
          map3dRef.current?.flyToPercent(x, y, 76);
          onShowToast(`Located ${name} on 3D aerial city map!`);
        }}
        initialApp={phoneInitialApp}
        onInterstateTravel={(targetState, fare) => {
          // Bus fallback
          triggerBusWithSimulation(targetState as any, fare);
        }}
        onFlightTravel={(targetState, fare, airlineName, aircraftModel) => {
          // Trigger the high-altitude airline flight simulation (30s domestic, 60s international)
          triggerFlightWithSimulation(targetState as any, fare, airlineName, aircraftModel);
        }}
        onBusTravel={(targetState, fare, busOperator) => {
          // Trigger the interstate coach bus simulation (strictly 60s / 1m)
          triggerBusWithSimulation(targetState as any, fare, busOperator);
        }}
      />

      {/* =========================================================================
          LAPTOP OS DESKTOP MODAL (Unlocked upon Laptop purchase in Device Store)
          ========================================================================= */}
      <LaptopOS
        isOpen={isLaptopOpen}
        onClose={() => setIsLaptopOpen(false)}
        userProfile={userProfile}
        currentStateId={currentState.id}
        onUpdateProfile={onUpdateUserProfile}
        onUpdateStats={onUpdateStats}
        onShowToast={onShowToast}
        triggerSound={triggerSound}
      />

      {/* =========================================================================
          CRAZY ANIMATED IN-FLIGHT SIMULATION OVERLAY (30s DOMESTIC, 60s INTERNATIONAL)
          ========================================================================= */}
      {activeFlightSimulation && (
        <InFlightSimulationOverlay
          originName={activeFlightSimulation.originName}
          originIata={activeFlightSimulation.originIata}
          originCity={activeFlightSimulation.originCity}
          destinationName={activeFlightSimulation.destinationName}
          destinationIata={activeFlightSimulation.destinationIata}
          destinationCity={activeFlightSimulation.destinationCity}
          isInternational={activeFlightSimulation.isInternational}
          airlineName={activeFlightSimulation.airlineName}
          aircraftModel={activeFlightSimulation.aircraftModel}
          triggerSound={triggerSound}
          onFlightComplete={() => {
            const { destState, fare, isInternational } = activeFlightSimulation;
            if (onInterstateTravel) {
              onInterstateTravel(destState, fare);
            } else if (onUpdateMoney) {
              onUpdateMoney(-fare);
            }
            setActiveFlightSimulation(null);
            onShowToast(
              isInternational
                ? '🇨🇦 Welcome to Canada! Landed safely at Toronto Pearson International Airport (YYZ)!'
                : `🛬 Touchdown! Landed safely in ${destState.name} State (${destState.capital})!`
            );
            triggerSound?.('success');
          }}
        />
      )}

      {/* =========================================================================
          INTERSTATE BUS ROAD TRAVEL ANIMATION (STRICTLY 60s / 1 MINUTE DURATION)
          ========================================================================= */}
      {activeBusSimulation && (
        <InterstateBusSimulationOverlay
          originStateName={currentState.name}
          destinationState={{
            id: activeBusSimulation.destinationState.id,
            name: activeBusSimulation.destinationState.name,
            capital: activeBusSimulation.destinationState.capital,
            region: activeBusSimulation.destinationState.zone,
          }}
          busOperator={activeBusSimulation.busOperator}
          fare={activeBusSimulation.fare}
          triggerSound={triggerSound}
          onBusComplete={() => {
            const { destinationState, fare } = activeBusSimulation;
            if (onInterstateTravel) {
              onInterstateTravel(destinationState, fare);
            } else if (onUpdateMoney) {
              onUpdateMoney(-fare);
            }
            setActiveBusSimulation(null);
            onShowToast(`🎉 Arrived safely in ${destinationState.name} State terminal via Interstate Coach (-${formatNaira(fare)})!`);
            triggerSound?.('success');
          }}
        />
      )}

      {/* =========================================================================
          ACTIVE RANDOM STREET ENCOUNTER OVERLAY
          ========================================================================= */}
      {activeEncounter && (
        <StreetEncounterOverlay
          encounter={activeEncounter}
          progression={streetProgression}
          userProfile={userProfile}
          ownedVehicles={ownedVehicles}
          energy={energy}
          health={health}
          balanceNGN={effectiveNGN}
          balanceCAD={effectiveCAD}
          isSubmitting={isEncounterSubmitting}
          onClose={() => setActiveEncounter(null)}
          onResolve={async (payload) => {
            if (!onResolveStreetEncounter) {
              setActiveEncounter(null);
              return { ok: true };
            }
            setIsEncounterSubmitting(true);
            try {
              const res = await onResolveStreetEncounter(payload);
              if (res.ok) {
                setWorldEncounters((prev) => prev.filter((item) => item.instanceId !== activeEncounter.instanceId));
              }
              return res;
            } finally {
              setIsEncounterSubmitting(false);
            }
          }}
        />
      )}
    </div>
  );
};
