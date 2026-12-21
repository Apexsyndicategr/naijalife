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
import { TopUpModal } from './TopUpModal';
import { getLocationLogo } from './LagosLifeBuilding';
import { NaijaCity3DCanvas, NaijaCity3DHandle, HomePOIEntry } from './map3d/NaijaCity3DCanvas';
import { getStateLocations, getStateLandmarks } from '../data/multiStateLocations';
import {
  calculateInterstateTrip,
  STATE_AIRPORTS,
} from '../utils/travelPricing';
import { formatNaira, formatMoneyInWords, formatNairaFromKobo, formatCadFromCents } from '../utils/formatNaira';
import {
  bookPlayerAirlineTicket,
  fetchPublicAirlineWorld,
} from '../services/airlineService';
import { PlayerFlightBookingApp } from './PlayerFlightBookingApp';
import { CABIN_META } from '../data/airlineCatalog';
import {
  CabinClassId,
  FlightSchedule,
  OwnedAircraft,
  PlayerAirport,
} from '../types/game';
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
import { StatePowerCondition } from '../types/game';
import {
  fetchNationalElectricityGrid,
  mergeElectricityResponseIntoProfile,
  syncElectricityState,
} from '../services/electricityService';
import { resolveZoneForProperty, WeatherLightSnapshot } from '../utils/electricitySimulation';
import { normalizePowerStateId } from '../data/electricityCatalog';
import { normalizeStateId, statesMatch, resolveClearResidentialCoords } from '../utils/stateUtils';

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
  onShowNepaPopup?: (popup: {
    message: string;
    subMessage: string;
    hasSolar: boolean;
    variant?: 'outage' | 'restored' | 'backup' | 'bill';
  }) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success' | 'generator') => void;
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
  onShowNepaPopup,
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
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState<boolean>(false);
  const [topUpVerifyRef, setTopUpVerifyRef] = useState<string | null>(null);

  // Auto-open Top Up modal and verify when returning from hosted card/bank checkout
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const ref =
        url.searchParams.get('topup_ref') ||
        url.searchParams.get('reference') ||
        url.searchParams.get('trxref') ||
        url.searchParams.get('tx_ref');
      if (ref && ref.startsWith('NLTP_')) {
        setTopUpVerifyRef(ref);
        setIsTopUpModalOpen(true);
        url.searchParams.delete('topup_ref');
        url.searchParams.delete('reference');
        url.searchParams.delete('trxref');
        url.searchParams.delete('tx_ref');
        url.searchParams.delete('status');
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore URL parsing issues
    }
  }, []);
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
  const [worldEncounters, setWorldEncounters] = useState<ActiveWorldEncounterNode[]>([]);
  const [activeEncounter, setActiveEncounter] = useState<ActiveWorldEncounterNode | null>(null);
  const [isStreetHubOpen, setIsStreetHubOpen] = useState<boolean>(false);
  const [isEncounterSubmitting, setIsEncounterSubmitting] = useState<boolean>(false);
  const [delayDismissedUntil, setDelayDismissedUntil] = useState<number>(0);
  const [delayNowMs, setDelayNowMs] = useState<number>(() => Date.now());
  const [selectedTravelFlightId, setSelectedTravelFlightId] = useState<string | null>(null);
  const [selectedTravelCabin, setSelectedTravelCabin] = useState<CabinClassId>('economy');
  const [isBookingRouteFlight, setIsBookingRouteFlight] = useState<boolean>(false);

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
  const [playerAirports, setPlayerAirports] = useState<PlayerAirport[]>([]);
  const [playerAircraft, setPlayerAircraft] = useState<OwnedAircraft[]>([]);
  const [publicFlights, setPublicFlights] = useState<FlightSchedule[]>([]);

  useEffect(() => {
    let active = true;
    const loadWorldBusinesses = async () => {
      try {
        const [schRes, dlrRes, fsSchools, fsDealers, airlineWorld] = await Promise.all([
          safeFetchApiJson<any>('/api/schools/state'),
          safeFetchApiJson<any>('/api/dealerships/state'),
          fetchWorldSchoolsFromFirestore(),
          fetchWorldDealershipsFromFirestore(),
          fetchPublicAirlineWorld(),
        ]);
        if (!active) return;
        const apiSchools = schRes.apiAvailable && schRes.ok ? schRes.data?.schools : null;
        const apiDealers = dlrRes.apiAvailable && dlrRes.ok ? dlrRes.data?.dealerships : null;
        setPlayerSchools(mergeRealWorldEntities([apiSchools, staticGetSchoolsState().schools, fsSchools]));
        setPlayerDealerships(mergeRealWorldEntities([apiDealers, staticGetDealershipsState().dealerships, fsDealers]));
        setPlayerAirports(airlineWorld.airports || []);
        setPlayerAircraft(airlineWorld.aircraft || []);
        setPublicFlights(airlineWorld.flights || []);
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
  }, [activeStateId, isPhoneOpen, isAirportModalOpen, Boolean(travelBookingModalState)]);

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
      airlineName: customAirlineName || 'Player Aviation Charter',
      aircraftModel: customAircraft || 'Boeing 737-800 NextGen',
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

  // Handle Home Button Click -> Smoothly glide 3D aerial camera directly over player's house in the displayed state
  const handleGoToMyHouse = () => {
    const displayedName = previewState ? previewState.name : currentState.name;

    if (activeHomeLocations.length > 0) {
      const targetHome =
        activeHomeLocations.find((h) => activeHome && h.id === activeHome.id) || activeHomeLocations[0];
      map3dRef.current?.flyToPercent(targetHome.x, targetHome.y, 70);
      setHighlightedLocationId(targetHome.id);
      triggerSound?.('stamp');
      onShowToast(
        previewState
          ? `📍 Centered on your ${displayedName} residence (${targetHome.name}). Travel here to enter!`
          : `📍 Centered on ${targetHome.name}! Click your house to enter.`
      );
      return;
    }

    const otherStates = Array.from(
      new Set(
        (ownedProperties || [])
          .map((p) => {
            const nid = normalizeStateId(p.stateId);
            if (nid === 'canada') return 'Canada';
            if (nid === 'fct') return 'Abuja';
            return NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === nid)?.name || p.stateId;
          })
          .filter(Boolean)
      )
    );
    triggerSound?.('alert');
    if (otherStates.length > 0) {
      onShowToast(
        `No house in ${displayedName} yet. Your houses are in: ${otherStates.join(', ')}. Open Phone → Houses to buy one here!`
      );
    } else {
      onShowToast(`No residence in ${displayedName} yet. Open Phone → Houses to rent or buy!`);
    }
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

  // Real player-owned commercial flights operating between currentState and travelBookingModalState
  const matchingRoutePlayerFlights = useMemo(() => {
    if (!travelBookingModalState) return [];
    const normOrigin = currentState.id.toLowerCase();
    const normDest = travelBookingModalState.id.toLowerCase();
    const matchState = (a: string, b: string) =>
      a === b || ((a === 'fct' || a === 'fct_abuja' || a === 'abuja') && (b === 'fct' || b === 'fct_abuja' || b === 'abuja'));
    return (publicFlights || []).filter(
      (f) =>
        (f.status === 'SCHEDULED' || f.status === 'BOARDING') &&
        matchState(String(f.originStateId || '').toLowerCase(), normOrigin) &&
        matchState(String(f.destinationStateId || '').toLowerCase(), normDest)
    );
  }, [publicFlights, travelBookingModalState, currentState.id]);

  // Handle Travel Confirmation from Travel Booking Modal
  const handleConfirmStateTravel = async (mode: 'bus' | 'plane' | 'private') => {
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
      if (effectiveNGN < fuelCost && !isOwner) {
        onShowToast(`Insufficient funds for VIP Fleet Fuel! Fuel surcharge is ${formatNaira(fuelCost)}.`);
        triggerSound?.('alert');
        return;
      }
      if (destState.id === 'canada' && !hasCanadaTravelClearance(userProfile)) {
        onShowToast('CBSA Clearance Blocked: Valid Canadian Visa / Permit required even for private fleet entry!');
        triggerSound?.('alert');
        return;
      }
      if (onUpdateStats) onUpdateStats({ happiness: 50, energy: -5 });
      const assetTitle = userLuxuryVehicles[0] || 'Private Jet Fleet';
      triggerFlightWithSimulation(destState, isOwner ? 0 : fuelCost, assetTitle, 'Gulfstream G700 VIP Transit');
      onShowToast(`Cruising to ${destState.name} in your ${assetTitle}!`);
      triggerSound?.('success');
      setTravelBookingModalState(null);
      setPreviewState(null);
      return;
    }

    if (mode === 'bus') {
      const trip = calculateInterstateTrip(currentState.id, destState.id, currentState.name, destState.name);
      const fare = trip.fareNGN;
      if (effectiveNGN < fare && !isOwner) {
        onShowToast(`Insufficient funds for bus ticket! Need ${formatNaira(fare)}`);
        triggerSound?.('alert');
        return;
      }
      triggerBusWithSimulation(destState, isOwner ? 0 : fare, 'GIGM / Young Shall Grow Luxury Coach');
      return;
    }

    // Commercial Flight — strictly real player-owned airlines
    if (destState.id === 'canada' && !hasCanadaTravelClearance(userProfile)) {
      onShowToast('CBSA Clearance Blocked: Valid Canadian Visa, Study Permit, Work Permit, or PR Card required!');
      triggerSound?.('alert');
      return;
    }
    const chosenFlight =
      matchingRoutePlayerFlights.find((f) => f.id === selectedTravelFlightId) || matchingRoutePlayerFlights[0];
    if (!chosenFlight) {
      onShowToast('No player-owned commercial flight is scheduled on this route yet. Launch an airline in My Airline or take Interstate Bus.');
      triggerSound?.('alert');
      return;
    }
    setIsBookingRouteFlight(true);
    try {
      const res = await bookPlayerAirlineTicket(userProfile, {
        flightId: chosenFlight.id,
        cabinClass: selectedTravelCabin,
        hasInternationalVisa: hasCanadaTravelClearance(userProfile),
      });
      if (!res.success) {
        onShowToast(res.error || 'Could not complete ticket booking.');
        triggerSound?.('alert');
        return;
      }
      if (res.account && onUpdateUserProfile) {
        onUpdateUserProfile({
          ...userProfile,
          ngnKobo: res.account.ngnKobo ?? userProfile.ngnKobo,
          cadCents: res.account.cadCents ?? userProfile.cadCents,
          bankNaira: res.account.bankNaira ?? userProfile.bankNaira,
          cashNaira: res.account.cashNaira ?? userProfile.cashNaira,
          bankCAD: res.account.bankCAD ?? userProfile.bankCAD,
          receipts: res.account.receipts ?? userProfile.receipts,
        });
      }
      if (onUpdateStats) onUpdateStats({ happiness: 14, energy: -4 });
      triggerFlightWithSimulation(destState, 0, chosenFlight.airlineName, chosenFlight.aircraftModel);
      onShowToast(`Ticket booked on ${chosenFlight.airlineName} (${chosenFlight.flightNumber})!`);
      triggerSound?.('success');
    } finally {
      setIsBookingRouteFlight(false);
    }
  };

  // Handle Location Click on Map
  const handleLocationClick = (loc: LocationPOI) => {
    if (previewState) {
      onShowToast(`You are currently previewing ${previewState.name}! Travel here by Bus or Plane to enter ${loc.name}.`);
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
    const stateMatches = (rawId: string) => {
      const s = String(rawId || '').toLowerCase();
      if (s === normState) return true;
      return (normState === 'fct' || normState === 'fct_abuja' || normState === 'abuja') &&
        (s === 'fct' || s === 'fct_abuja' || s === 'abuja');
    };
    const dynamicSchools: LocationPOI[] = (playerSchools || [])
      .filter((s) => stateMatches(s.stateId))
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
      .filter((d) => stateMatches(d.stateId))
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
    const dynamicAirports: LocationPOI[] = (playerAirports || [])
      .filter((apt) => stateMatches(apt.stateId))
      .map((apt) => ({
        id: apt.id,
        name: apt.name,
        type: 'airport',
        tagLabel:
          apt.status === 'UNDER_CONSTRUCTION'
            ? `AIRPORT CONSTRUCTION (${apt.iataCode})`
            : `${apt.airlineName} · ${apt.iataCode}`,
        x: Number(apt.x) || 24,
        y: Number(apt.y) || 74,
        desc: `${apt.tier.replace(/_/g, ' ').toUpperCase()} Airport · Owned by @${apt.ownerUsername}`,
        floorsCount:
          apt.tier === 'major_international'
            ? 5
            : apt.tier === 'international'
            ? 4
            : apt.tier === 'domestic'
            ? 3
            : 2,
        constructionCompletesAt: apt.status === 'UNDER_CONSTRUCTION' ? Number(apt.completesAt) : undefined,
        isPlayerBuilt: true,
        ownerUsername: apt.ownerUsername,
        airportTier: apt.tier,
        airlineBrandColor: apt.brandColor,
        airlineAccentColor: apt.accentColor,
        airlineId: apt.airlineId,
        airportIata: apt.iataCode,
        parkedAircraftModels: (playerAircraft || [])
          .filter((ac) => ac.homeAirportId === apt.id && ac.status !== 'IN_FLIGHT')
          .map((ac) => `${ac.modelName} (${ac.tailNumber})`),
      }));
    return [...base, ...dynamicSchools, ...dynamicDealers, ...dynamicAirports];
  }, [activeStateId, playerSchools, playerDealerships, playerAirports, playerAircraft]);
  const stateLandmarks = useMemo(() => getStateLandmarks(activeStateId), [activeStateId]);

  // Complete 36 States + FCT + Canada Neighbourhood Electricity Grid & Transition Engine
  const [detailedGrid, setDetailedGrid] = useState<Record<string, StatePowerCondition>>({});
  const [nepaLightOn, setNepaLightOn] = useState<boolean>(() => {
    if (activeStateId === 'canada') return true;
    try {
      const raw = localStorage.getItem('naija_life_nepa_grid');
      if (raw) {
        const parsed = JSON.parse(raw);
        const normKey = normalizePowerStateId(activeStateId || 'lagos');
        const st = parsed[normKey] || parsed[activeStateId];
        if (st && typeof st.lightOn === 'boolean') return st.lightOn;
      }
    } catch {}
    return true;
  });

  // Compute Player Residences placed on the active state's 3D map
  const activeHomeLocations = useMemo<HomePOIEntry[]>(() => {
    const displayedId = normalizeStateId(previewState ? previewState.id : currentState.id);
    const defaultSpawnNorm = normalizeStateId(userProfile?.spawnStateId || currentState.id) || 'lagos';
    const propMatchesDisplayed = (p: PropertyAsset) => {
      const pState = normalizeStateId(p.stateId) || defaultSpawnNorm;
      return statesMatch(pState, displayedId);
    };

    const stateProperties = [...(ownedProperties || [])].filter(propMatchesDisplayed);

    if (activeHome && propMatchesDisplayed(activeHome)) {
      if (!stateProperties.some((p) => p.id === activeHome.id)) {
        stateProperties.push(activeHome);
      }
    }

    const occupiedPoints: { x: number; y: number }[] = activeStateLocations.map((l) => ({ x: l.x, y: l.y }));

    if (
      stateProperties.length === 0 &&
      !previewState &&
      (ownedProperties || []).length === 0 &&
      statesMatch(defaultSpawnNorm, displayedId)
    ) {
      const rawX = userProfile?.socialClass === 'nepo' ? 74 : userProfile?.socialClass === 'mapo' ? 52 : 36;
      const rawY = userProfile?.socialClass === 'nepo' ? 32 : userProfile?.socialClass === 'mapo' ? 48 : 70;
      const clearCoords = resolveClearResidentialCoords(rawX, rawY, occupiedPoints, 'player_home');
      const pState = userProfile?.electricityState?.propertiesById?.['player_home'];
      return [
        {
          id: 'player_home',
          name: `${userProfile?.firstName || 'Citizen'}'s Residence`,
          type: 'home',
          tagLabel: 'MY RESIDENCE',
          x: clearCoords.x,
          y: clearCoords.y,
          desc: 'Personal private residence',
          floorsCount: userProfile?.socialClass === 'nepo' ? 3 : 1,
          isPrimaryHome: true,
          hasSolar: Boolean(pState?.solar),
          hasGenerator: Boolean(pState?.generator),
          isGeneratorRunning: Boolean(pState?.generator?.isRunning),
          hasEffectivePower: displayedId === 'canada' ? true : pState ? pState.activeSource !== 'NONE' : nepaLightOn,
        },
      ];
    }

    return stateProperties.map((prop) => {
      const isPrimary = !activeHome || activeHome?.id === prop.id;
      const pState = userProfile?.electricityState?.propertiesById?.[prop.id];
      const clearCoords = resolveClearResidentialCoords(prop.x, prop.y, occupiedPoints, prop.id);
      occupiedPoints.push(clearCoords);
      return {
        id: prop.id,
        name: prop.title,
        type: 'home',
        tagLabel: isPrimary ? 'MY HOUSE (PRIMARY)' : 'MY HOUSE',
        x: clearCoords.x,
        y: clearCoords.y,
        desc: prop.desc || `${prop.neighborhood} · Personal residence`,
        floorsCount: prop.floorsCount || (prop.type === 'mansion' || prop.type === 'villa' ? 3 : prop.type === 'duplex' ? 2 : 1),
        isPrimaryHome: isPrimary,
        propertyRef: prop,
        hasSolar: Boolean(pState?.solar),
        hasGenerator: Boolean(pState?.generator),
        isGeneratorRunning: Boolean(pState?.generator?.isRunning),
        hasEffectivePower: displayedId === 'canada' ? true : pState ? pState.activeSource !== 'NONE' : nepaLightOn,
      };
    });
  }, [
    ownedProperties,
    activeHome,
    activeStateLocations,
    currentState.id,
    previewState,
    userProfile?.spawnStateId,
    userProfile?.socialClass,
    userProfile?.firstName,
    userProfile?.electricityState?.propertiesById,
    nepaLightOn,
  ]);

  // Locations filtered by category and search (including active player houses in this state)
  const filteredLocations = useMemo(() => {
    const combined: LocationPOI[] = [...activeHomeLocations, ...activeStateLocations];
    return combined.filter((loc) => {
      let matchCat = true;
      if (locationsCategoryFilter === 'My Houses') {
        matchCat = loc.type === 'home';
      } else if (locationsCategoryFilter === 'Markets') {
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
  }, [activeHomeLocations, activeStateLocations, locationsCategoryFilter, locationsSearchQuery]);

  // Jump to location with smooth 3D aerial glide and close dropdown automatically
  const handleFlyToLocation = (loc: LocationPOI) => {
    setIsLocationsDropdownOpen(false);
    map3dRef.current?.flyToPercent(loc.x, loc.y, 76);
    setHighlightedLocationId(loc.id);
    triggerSound?.('coin');
    onShowToast(`📍 Moved camera to ${loc.name}!`);
  };

  const elecRefs = useRef({
    userProfile,
    ownedProperties,
    activeHome,
    liveWeather,
    activeStateId,
    onUpdateUserProfile,
    onShowToast,
    onShowNepaPopup,
    onLogAction,
    triggerSound,
  });
  elecRefs.current = {
    userProfile,
    ownedProperties,
    activeHome,
    liveWeather,
    activeStateId,
    onUpdateUserProfile,
    onShowToast,
    onShowNepaPopup,
    onLogAction,
    triggerSound,
  };
  const elecSyncInFlightRef = useRef<boolean>(false);
  const seenElecAlertIdsRef = useRef<Set<string>>(new Set());

  // Seed seen alerts on initial load so returning players aren't re-notified for old history
  useEffect(() => {
    const existing = userProfile?.electricityState?.recentAlerts || [];
    for (const al of existing) {
      seenElecAlertIdsRef.current.add(al.id);
    }
  }, [userProfile?.uid]);

  // Resolve exact neighbourhood feeder status for active residence or active state
  const resolveZoneLightFromGrid = (gridMap: Record<string, StatePowerCondition>, stId: string): boolean => {
    const normKey = normalizePowerStateId(stId);
    if (normKey === 'canada') return true;
    const stPower = gridMap[normKey];
    if (!stPower) return true;
    const { activeHome: curHome, ownedProperties: curProps, userProfile: curProf } = elecRefs.current;
    const stateProp =
      (curHome && normalizePowerStateId(curHome.stateId || curProf?.spawnStateId || 'lagos') === normKey ? curHome : null) ||
      curProps.find((p) => normalizePowerStateId(p.stateId || curProf?.spawnStateId || 'lagos') === normKey) ||
      null;
    const pState = stateProp
      ? curProf?.electricityState?.propertiesById?.[stateProp.id]
      : curProf?.electricityState?.propertiesById?.['player_home'];
    const { stateCondition, zone } = resolveZoneForProperty(gridMap, normKey, pState?.zoneId || stateProp?.title || '');
    return zone ? zone.lightOn : stateCondition.lightOn;
  };

  useEffect(() => {
    let active = true;

    const runGridAndPropertySync = async (syncUser = true) => {
      const refs = elecRefs.current;
      try {
        // Fast grid refresh
        const gridRes = await fetchNationalElectricityGrid();
        if (!active) return;
        if (gridRes.detailedGrid && Object.keys(gridRes.detailedGrid).length > 0) {
          setDetailedGrid(gridRes.detailedGrid);
          setNepaLightOn(resolveZoneLightFromGrid(gridRes.detailedGrid, refs.activeStateId));
        }

        // Synchronize owned properties (or virtual primary residence), backup consumption & Sunday billing
        if (!syncUser || elecSyncInFlightRef.current || !refs.userProfile?.uid) return;
        elecSyncInFlightRef.current = true;
        try {
          const propsToSync: PropertyAsset[] =
            refs.ownedProperties && refs.ownedProperties.length > 0
              ? refs.ownedProperties
              : [
                  {
                    id: 'player_home',
                    title: `${refs.userProfile.firstName || 'Citizen'}'s Residence`,
                    type: 'flat',
                    stateId: refs.userProfile.spawnStateId || refs.activeStateId || 'lagos',
                    neighborhood: refs.activeHome?.neighborhood || 'Central District',
                    annualRent: 0,
                    buyPrice: 0,
                    icon: '🏠',
                    desc: 'Primary residence',
                    roomsCount: 2,
                    floorsCount: 1,
                    isRented: true,
                    x: 54,
                    y: 76,
                  },
                ];

          const weatherSnap: Record<string, WeatherLightSnapshot> = {};
          if (refs.liveWeather) {
            weatherSnap[normalizePowerStateId(refs.activeStateId)] = {
              isDay: refs.liveWeather.isDay,
              cloudCoverPct: refs.liveWeather.cloudCoverPct,
              weatherCode: refs.liveWeather.weatherCode,
              weatherType: refs.liveWeather.weatherType,
            };
          }

          const syncRes = await syncElectricityState({
            userProfile: refs.userProfile,
            ownedProperties: propsToSync,
            weatherByState: weatherSnap,
          });
          if (!active || !syncRes.success) return;

          if (syncRes.grid) {
            setDetailedGrid(syncRes.grid);
            setNepaLightOn(resolveZoneLightFromGrid(syncRes.grid, refs.activeStateId));
          }

          if (syncRes.userState && refs.onUpdateUserProfile) {
            const latest = elecRefs.current.userProfile;
            const prevState = latest.electricityState;
            const prevDigest = JSON.stringify({
              props: prevState?.propertiesById || {},
              bills: (prevState?.bills || []).map((b) => `${b.id}:${b.status}`),
              ngn: latest.ngnKobo,
              cad: latest.cadCents,
            });
            const nextProf = mergeElectricityResponseIntoProfile(latest, syncRes);
            const nextDigest = JSON.stringify({
              props: nextProf.electricityState?.propertiesById || {},
              bills: (nextProf.electricityState?.bills || []).map((b) => `${b.id}:${b.status}`),
              ngn: nextProf.ngnKobo,
              cad: nextProf.cadCents,
            });
            if (prevDigest !== nextDigest) {
              refs.onUpdateUserProfile(nextProf);
            }
          }

          // Emit transition-only notifications (never Nigerian NEPA popups in Canada)
          const isCurrentlyInCanada = normalizePowerStateId(refs.activeStateId) === 'canada';
          for (const al of syncRes.alerts || []) {
            if (seenElecAlertIdsRef.current.has(al.id)) continue;
            seenElecAlertIdsRef.current.add(al.id);

            if (isCurrentlyInCanada && al.country !== 'canada') continue;

            if (al.kind === 'nepa_off' || al.kind === 'unstable') {
              refs.onShowNepaPopup?.({
                message: al.title || 'NEPA electricity has gone off.',
                subMessage: al.message,
                hasSolar: al.hasBackup,
                variant: 'outage',
              });
              refs.triggerSound?.(al.hasBackup ? 'stamp' : 'alert');
              refs.onLogAction?.('lifestyle', al.message);
            } else if (al.kind === 'nepa_on') {
              refs.onShowNepaPopup?.({
                message: al.title || 'Up NEPA! Electricity has been restored.',
                subMessage: al.message,
                hasSolar: true,
                variant: 'restored',
              });
              refs.triggerSound?.('success');
              refs.onLogAction?.('lifestyle', al.message);
            } else if (al.kind === 'generator_auto_start') {
              refs.onShowNepaPopup?.({
                message: 'Generator Running Outdoors',
                subMessage: al.message,
                hasSolar: true,
                variant: 'backup',
              });
              refs.triggerSound?.('generator');
            } else if (al.kind === 'solar_takeover' || al.kind === 'inverter_takeover') {
              refs.onShowNepaPopup?.({
                message: al.title,
                subMessage: al.message,
                hasSolar: true,
                variant: 'backup',
              });
              refs.triggerSound?.('stamp');
            } else if (al.kind === 'fuel_empty' || al.kind === 'battery_depleted' || al.kind === 'disconnected') {
              refs.onShowNepaPopup?.({
                message: al.title,
                subMessage: al.message,
                hasSolar: false,
                variant: 'outage',
              });
              refs.triggerSound?.('alert');
              refs.onShowToast(al.message);
              refs.onLogAction?.('lifestyle', al.message);
            } else if (al.kind === 'bill_paid') {
              refs.onShowToast(`⚡ ${al.message}`);
              refs.triggerSound?.('coin');
              refs.onLogAction?.('finance', al.message);
            } else if (al.kind === 'bill_unpaid' || al.kind === 'reconnected' || al.kind === 'fuel_low' || al.kind === 'battery_low') {
              refs.onShowToast(`⚡ ${al.message}`);
              if (al.kind === 'reconnected') refs.triggerSound?.('success');
              else if (al.kind === 'bill_unpaid') refs.triggerSound?.('alert');
              refs.onLogAction?.('finance', al.message);
            }
          }
        } finally {
          elecSyncInFlightRef.current = false;
        }
      } catch {}
    };

    void runGridAndPropertySync(true);
    const interval = setInterval(() => void runGridAndPropertySync(true), 10000);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('naija_life_nepa');
      bc.onmessage = (evt) => {
        if (evt.data?.detailedGrid) {
          setDetailedGrid(evt.data.detailedGrid);
          setNepaLightOn(resolveZoneLightFromGrid(evt.data.detailedGrid, elecRefs.current.activeStateId));
          void runGridAndPropertySync(true);
        } else if (evt.data?.grid) {
          const normKey = normalizePowerStateId(elecRefs.current.activeStateId);
          const stData = evt.data.grid[normKey] || evt.data.grid[elecRefs.current.activeStateId];
          if (stData && typeof stData.lightOn === 'boolean') {
            setNepaLightOn(normKey === 'canada' ? true : stData.lightOn);
          }
          void runGridAndPropertySync(true);
        }
      };
    } catch {}

    return () => {
      active = false;
      clearInterval(interval);
      try { bc?.close(); } catch {}
    };
  }, [activeStateId, ownedProperties.length, activeHome?.id]);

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

          {/* Green Wallet Pill + Quick Top Up (+) Button */}
          <div className="flex items-center gap-1 shrink-0">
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
            <button
              type="button"
              onClick={() => {
                setIsTopUpModalOpen(true);
                triggerSound?.('coin');
              }}
              aria-label="Top Up Naija Life Cash"
              title="Top Up Naija Life Cash (Real-money NGN store)"
              className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center shadow-md border border-emerald-200/70 transition-all active:scale-90 cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* ROW 2: NEPA (NIGERIA ONLY), STATE SELECTOR, LOCATIONS DIRECTORY & DYNAMIC LIVE TRAFFIC STATUS */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 max-w-[98vw]">
          {/* NEPA Status Indicator: Disappears in Canada as requested! Realistic for Nigerian states */}
          {activeStateId !== 'canada' && (() => {
            const pMap = userProfile?.electricityState?.propertiesById || {};
            const activePropPower =
              (activeHome?.id ? pMap[activeHome.id] : null) ||
              Object.values(pMap).find((p) => normalizePowerStateId(p.stateId) === normalizePowerStateId(activeStateId)) ||
              pMap['player_home'];
            const backupTag =
              activePropPower?.activeSource === 'SOLAR'
                ? 'SOLAR'
                : activePropPower?.activeSource === 'INVERTER'
                  ? 'INV'
                  : activePropPower?.activeSource === 'GENERATOR'
                    ? 'GEN'
                    : null;
            return (
              <button
                type="button"
                onClick={() => {
                  setPhoneInitialApp('electricity');
                  setIsPhoneOpen(true);
                }}
                className={`border rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 flex items-center gap-1.5 shadow-xl backdrop-blur-md text-[9px] sm:text-[11px] font-black uppercase font-mono transition-colors shrink-0 cursor-pointer hover:brightness-110 ${
                  nepaLightOn
                    ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                    : backupTag
                      ? 'bg-amber-950/90 border-amber-500/70 text-amber-300'
                      : 'bg-rose-950/90 border-rose-500/70 text-rose-300 animate-pulse'
                }`}
                title={`Click to open Electricity & NEPA Utility App (${displayedStateName}: ${nepaLightOn ? 'Light ON' : 'NEPA Outage'})`}
              >
                <Zap className={`w-3 h-3 ${nepaLightOn ? 'text-emerald-400' : backupTag ? 'text-amber-400' : 'text-rose-400'}`} />
                <span>NEPA: {nepaLightOn ? 'ON' : 'OFF'}</span>
                {backupTag && !nepaLightOn && (
                  <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-200 text-[8px]">{backupTag}</span>
                )}
                <span className={`w-1.5 h-1.5 rounded-full ${nepaLightOn ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]' : backupTag ? 'bg-amber-400' : 'bg-rose-500 shadow-[0_0_8px_#ef4444]'}`} />
              </button>
            );
          })()}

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
              { id: 'My Houses', label: `My Houses (${activeHomeLocations.length})`, icon: '🏡' },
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
          AIRPORT TERMINAL MODAL (STRICTLY PLAYER-OWNED AIRLINE FLIGHTS)
          ========================================================================= */}
      {isAirportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border-2 border-sky-500/60 rounded-3xl p-4 sm:p-5 shadow-[0_0_50px_rgba(14,165,233,0.3)] text-left flex flex-col max-h-[90vh]">
            <div className="flex items-start justify-between pb-3 border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-950 border border-sky-400 flex items-center justify-center text-sky-300">
                  <Plane className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">{stateLandmarks.airportName}</h3>
                  <p className="text-xs text-sky-300 font-mono">
                    {currentState.name} Terminal ({STATE_AIRPORTS[currentState.id]?.iata || 'LOS'}) · Live Player Airlines
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAirportModalOpen(false)}
                className="text-zinc-500 hover:text-white cursor-pointer p-1.5 rounded-xl hover:bg-zinc-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto pr-1">
              <PlayerFlightBookingApp
                userProfile={userProfile}
                currentStateId={currentState.id}
                moneyNGN={effectiveNGN}
                moneyCAD={effectiveCAD}
                hasCanadaVisa={hasCanadaTravelClearance(userProfile)}
                hasPrivateJet={hasLuxuryFleet}
                privateJetName={userLuxuryVehicles[0] || 'Private Executive Jet'}
                onUpdateUserProfile={(updated) => onUpdateUserProfile?.(updated)}
                onOpenMyAirline={() => {
                  setIsAirportModalOpen(false);
                  setPhoneInitialApp('my_airline');
                  setIsPhoneOpen(true);
                }}
                onShowToast={onShowToast}
                triggerSound={triggerSound}
                onBoardFlight={({ destState, airlineName, aircraftModel }) => {
                  if (onUpdateStats) onUpdateStats({ happiness: 14, energy: -4 });
                  triggerFlightWithSimulation(destState, 0, airlineName, aircraftModel);
                }}
                onCharterPrivateJet={(destState, fuelFeeNGN, jetName) => {
                  if (onUpdateStats) onUpdateStats({ happiness: 50, energy: -5 });
                  triggerFlightWithSimulation(destState, fuelFeeNGN, jetName, 'Private Executive Jet');
                }}
              />
            </div>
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

            {/* FLIGHT DETAILS — STRICTLY REAL PLAYER-OWNED AIRLINES */}
            {(travelBookingModalState.id === 'canada' || travelBookingMode === 'plane') && (() => {
              const chosenFlight =
                matchingRoutePlayerFlights.find((f) => f.id === selectedTravelFlightId) ||
                matchingRoutePlayerFlights[0] ||
                null;
              const isCurCAD = chosenFlight?.currency === 'CAD';
              const ticketPrice = chosenFlight
                ? Math.round(
                    ((isCurCAD ? chosenFlight.cabinPricesCAD[selectedTravelCabin] : chosenFlight.cabinPricesNGN[selectedTravelCabin]) || 0) *
                      (1 - (chosenFlight.promoDiscountPct || 0) / 100)
                  )
                : 0;
              return (
                <div className="space-y-3 bg-zinc-900/90 p-4 rounded-2xl border border-zinc-800">
                  {matchingRoutePlayerFlights.length === 0 ? (
                    <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-center space-y-2.5">
                      <Plane className="w-7 h-7 text-sky-400 mx-auto" />
                      <div className="text-xs font-black text-white">
                        No Player-Owned Flights Scheduled on {currentState.name} → {travelBookingModalState.name}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        All commercial flights are operated strictly by real player-owned airlines. Establish your own airline or check other routes in Flight Exchange.
                      </p>
                      <div className="flex flex-wrap gap-2 justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setTravelBookingModalState(null);
                            setPreviewState(null);
                            setPhoneInitialApp('flight');
                            setIsPhoneOpen(true);
                          }}
                          className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[11px] font-black cursor-pointer"
                        >
                          Open Flight Exchange
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTravelBookingModalState(null);
                            setPreviewState(null);
                            setPhoneInitialApp('my_airline');
                            setIsPhoneOpen(true);
                          }}
                          className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-[11px] font-black cursor-pointer border border-zinc-700"
                        >
                          Launch Airline (My Airline)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-zinc-400 uppercase font-bold">Real Player Airlines Operating This Corridor:</span>
                          <span className="text-sky-400 font-bold">{matchingRoutePlayerFlights.length} Flight(s)</span>
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {matchingRoutePlayerFlights.map((flt) => {
                            const isSel = chosenFlight?.id === flt.id;
                            const baseP = flt.currency === 'CAD' ? flt.cabinPricesCAD[selectedTravelCabin] : flt.cabinPricesNGN[selectedTravelCabin];
                            const finP = Math.round(baseP * (1 - (flt.promoDiscountPct || 0) / 100));
                            return (
                              <button
                                key={flt.id}
                                type="button"
                                onClick={() => setSelectedTravelFlightId(flt.id)}
                                className={`w-full p-2.5 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between gap-2 ${
                                  isSel ? 'bg-sky-950 border-sky-400 ring-1 ring-sky-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-white truncate">
                                    {flt.airlineLogo} {flt.airlineName} · <span className="font-mono text-sky-300">{flt.flightNumber}</span>
                                  </div>
                                  <div className="text-[10px] text-zinc-400 truncate">
                                    by @{flt.ownerUsername} · {flt.aircraftModel} · {flt.departureTimeLabel}
                                  </div>
                                </div>
                                <div className="text-right font-mono shrink-0">
                                  <div className="text-xs font-black text-emerald-400 tabular-nums">
                                    {flt.currency === 'CAD' ? `$${finP.toLocaleString()} CAD` : formatNaira(finP)}
                                  </div>
                                  <div className="text-[9px] text-zinc-400">★ {flt.airlineReputation}/100</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {chosenFlight && (
                        <>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                            {(['economy', 'premium_economy', 'business', 'first'] as CabinClassId[]).map((cb) => {
                              const seatsLeft = Math.max(0, (chosenFlight.cabinTotalSeats[cb] || 0) - (chosenFlight.cabinBookedSeats[cb] || 0));
                              return (
                                <button
                                  key={cb}
                                  type="button"
                                  disabled={seatsLeft <= 0}
                                  onClick={() => setSelectedTravelCabin(cb)}
                                  className={`p-1.5 rounded-lg border text-left cursor-pointer text-[10px] disabled:opacity-40 ${
                                    selectedTravelCabin === cb
                                      ? 'bg-sky-950 border-sky-400 text-white font-bold'
                                      : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                                  }`}
                                >
                                  <div className="truncate">{CABIN_META[cb]?.label || cb}</div>
                                  <div className="text-[9px] font-mono text-emerald-400">{seatsLeft} seats</div>
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2 font-mono">
                            <div>
                              <span className="text-zinc-500 text-[10px] block">ROUTE</span>
                              <span className="text-white font-bold">
                                {chosenFlight.originIata} → {chosenFlight.destinationIata}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-zinc-500 text-[10px] block">DISTANCE · DURATION</span>
                              <span className="text-sky-300 font-bold">
                                {chosenFlight.distanceKm} km · {chosenFlight.flightDurationMinutes}m
                              </span>
                            </div>
                          </div>

                          {travelBookingModalState.id === 'canada' && (
                            <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[10px]">
                              {hasCanadaTravelClearance(userProfile) ? (
                                <span className="text-emerald-400 font-bold flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" /> CBSA Clearance: Valid Canadian travel documents verified.
                                </span>
                              ) : (
                                <span className="text-amber-400 font-bold flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Valid Canadian Visa or Permit required in Immigration App.
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between font-mono">
                            <div>
                              <span className="text-[10px] text-zinc-400 block">TICKET FARE:</span>
                              <span className="text-lg font-black text-emerald-400 tabular-nums">
                                {isCurCAD ? `$${ticketPrice.toLocaleString()} CAD` : formatNaira(ticketPrice)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-zinc-400 block">YOUR WALLET:</span>
                              <span className="text-xs font-bold text-zinc-200 tabular-nums">
                                {isCurCAD ? `$${effectiveCAD.toLocaleString()} CAD` : formatNaira(effectiveNGN)}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isBookingRouteFlight}
                            onClick={() => handleConfirmStateTravel('plane')}
                            className="w-full py-3 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-50 text-black font-black text-xs rounded-xl cursor-pointer shadow-lg flex items-center justify-center gap-2"
                          >
                            <Plane className="w-4 h-4 fill-black" />
                            <span>
                              {isBookingRouteFlight
                                ? 'Booking & Boarding...'
                                : `Book Ticket & Board ${chosenFlight.airlineName} (${isCurCAD ? `$${ticketPrice.toLocaleString()} CAD` : formatNaira(ticketPrice)})`}
                            </span>
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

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
                    {pendingCommuteTarget.type === 'airport'
                      ? 'Airport Construction in Progress'
                      : 'Campus Construction in Progress'}
                  </div>
                  <p className="text-xs text-zinc-300">
                    {pendingCommuteTarget.type === 'airport'
                      ? 'Civil engineers are paving the runway and outfitting the terminal. Operations open in '
                      : 'Contractors are finishing this 3D school building. It will open in '}
                    <span className="font-mono font-bold text-white">
                      {Math.max(1, Math.ceil((pendingCommuteTarget.constructionCompletesAt - Date.now()) / 1000))}s
                    </span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const isApt = pendingCommuteTarget.type === 'airport';
                    setPendingCommuteTarget(null);
                    setPhoneInitialApp(isApt ? 'my_airline' : 'my_school');
                    setIsPhoneOpen(true);
                  }}
                  className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
                >
                  {pendingCommuteTarget.type === 'airport'
                    ? 'Track Live Build Timer in My Airline App'
                    : 'Track Live Build Timer in My School App'}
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
          nepaLightOn={nepaLightOn}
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
          onBoardAirlineFlight={({ destStateId, airlineName, aircraftModel }) => {
            setActiveInteriorLocation(null);
            const target =
              destStateId === 'canada'
                ? CANADA_STATE_DATA
                : NIGERIA_36_STATES_ALPHABETICAL.find((s) => s.id === destStateId) || CANADA_STATE_DATA;
            triggerFlightWithSimulation(target as StateData, 0, airlineName, aircraftModel);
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
              const isOutdoorGenerator = item.id === 'comf_generator_mikano';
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
                houseLayouts: isOutdoorGenerator
                  ? userProfile.houseLayouts
                  : {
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
            onShowToast(
              item.id === 'comf_generator_mikano'
                ? `⚡ Generators run outdoors in your compound — manage & refuel backup generators in Phone → Electricity!`
                : `🎉 Purchased and placed ${item.name} inside your house!`
            );
            triggerSound?.('success');
          }}
          triggerSound={triggerSound}
        />
      )}

      {/* =========================================================================
          REAL-MONEY TOP UP MODAL (Shared with Phone -> Top Up App)
          ========================================================================= */}
      <TopUpModal
        isOpen={isTopUpModalOpen}
        onClose={() => setIsTopUpModalOpen(false)}
        userProfile={userProfile}
        moneyNGN={effectiveNGN}
        initialVerifyRef={topUpVerifyRef}
        onClearInitialVerifyRef={() => setTopUpVerifyRef(null)}
        onAccountUpdated={(account) => {
          if (!account || !userProfile || !onUpdateUserProfile) return;
          const nextKobo = typeof account.ngnKobo === 'string' ? account.ngnKobo : userProfile.ngnKobo;
          const nextCad = typeof account.cadCents === 'string' ? account.cadCents : userProfile.cadCents;
          onUpdateUserProfile({
            ...userProfile,
            ngnKobo: nextKobo,
            cadCents: nextCad,
            cashNaira: 0,
            bankNaira: typeof account.bankNaira === 'number' ? account.bankNaira : minorToMajorNumber(parseMinorString(nextKobo, effectiveNGN)),
            bankCAD: typeof account.bankCAD === 'number' ? account.bankCAD : userProfile.bankCAD,
            receipts: Array.isArray(account.receipts) ? account.receipts : userProfile.receipts,
          });
        }}
        onShowToast={onShowToast}
        triggerSound={triggerSound}
      />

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
        detailedGrid={detailedGrid}
        liveWeather={
          liveWeather
            ? ({
                isDay: liveWeather.isDay,
                cloudCoverPct: liveWeather.cloudCoverPct,
                weatherCode: liveWeather.weatherCode,
                weatherType: liveWeather.weatherType,
              } as WeatherLightSnapshot)
            : undefined
        }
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
