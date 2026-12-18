/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  LogOut,
  Lightbulb,
  LightbulbOff,
  Paintbrush,
  RotateCw,
  Trash2,
  Package,
  Shirt,
  Utensils,
  Droplets,
  HeartPulse,
  Landmark,
  Scissors,
  Sparkles,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bed,
  Tv,
  Briefcase,
  Building2,
  ShoppingBag,
  ArrowRightLeft,
  Key,
  Calendar,
  Star,
  Plane,
  ShieldCheck,
  Luggage,
  Ticket,
  Zap,
} from 'lucide-react';
import { isApplianceCurrentlyPowered } from '../utils/electricitySimulation';
import {
  BankReceipt,
  CharacterAvatar,
  FlightBooking,
  HotelBooking,
  HouseLayoutData,
  PlacedFurnitureItem,
  PropertyAsset,
  UserProfile,
} from '../types/game';
import { Interior3DCanvas } from './interior3d/Interior3DCanvas';
import {
  buildInteriorBlueprint,
  HotelInteriorZone,
  InteractivePropSpec,
  mapPoiTypeToInteriorCategory,
} from './interior3d/interiorLayouts';
import { CharacterCustomizer } from './CharacterCustomizer';
import { BUY_MODE_FURNITURE_CATALOG } from '../data/assetsData';
import { LAPTOP_CATALOG } from '../data/laptopCatalog';
import { EXPANDED_CHOWDECK } from '../data/expandedLifeData';
import {
  findHotelListing,
  HOTEL_FACILITY_LABELS,
  ROOM_TYPE_META,
} from '../data/hotelsCatalog';
import {
  checkInHotelBooking,
  checkOutHotelBooking,
  fetchGuestHotelBookings,
} from '../services/hotelService';
import {
  describeCancellationPolicy,
  formatReadableHotelDate,
  getGameTodayIsoDate,
} from '../utils/hotelDates';
import {
  advancePlayerFlightBookingStage,
  fetchMyFlightBookings,
  fetchPublicAirlineWorld,
  PublicAirlineWorldSnapshot,
} from '../services/airlineService';
import { PlayerFlightBookingApp } from './PlayerFlightBookingApp';
import { applyWalletMutationToProfile } from '../utils/staticApiFallback';
import {
  CLOTHING_SHOP_CATALOG,
  ECONOMY_CONFIG,
  inferDrinkStats,
  SALON_HAIRSTYLES_CATALOG,
} from '../config/economyConfig';
import {
  executeServerFxExchange,
  executeServerPurchase,
  executeServerTransfer,
} from '../services/economyService';
import { formatCAD, formatNaira } from '../utils/formatNaira';
import { parseMinorString, minorToMajorNumber, subtractMinorUnits, majorToMinor } from '../utils/bigMoney';

export interface InteriorViewProps {
  location: {
    id: string;
    name: string;
    type: string;
    floorsCount?: number;
    desc?: string;
  };
  userProfile: UserProfile;
  activeHome: PropertyAsset | null;
  currentStateId?: string;
  onExit: () => void;
  onUpdateStats: (effects: {
    energy?: number;
    hunger?: number;
    thirst?: number;
    health?: number;
    happiness?: number;
  }) => void;
  onUpdateMoney?: (deltaNGN: number, deltaUSD?: number) => void;
  onUpdateUserProfile?: (updatedProfile: UserProfile) => void;
  onOpenPhoneApp?: (
    app: 'bank' | 'jobs' | 'properties' | 'immigration' | 'my_school' | 'my_dealership' | 'hotels' | 'flight' | 'my_airline' | 'electricity'
  ) => void;
  nepaLightOn?: boolean;
  onBoardAirlineFlight?: (params: {
    destStateId: string;
    airlineName: string;
    aircraftModel: string;
    fareAlreadyPaid: number;
  }) => void;
  onOpenLaptopOS?: () => void;
  onShowToast: (message: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success' | 'generator') => void;
}

type ActiveModalType =
  | null
  | 'kitchen'
  | 'wardrobe'
  | 'storage'
  | 'food_menu'
  | 'boutique'
  | 'salon'
  | 'bank'
  | 'hotel_reception'
  | 'airport_desk'
  | 'airport_gate';

const DEFAULT_AVATAR: CharacterAvatar = {
  gender: 'male',
  skinTone: '#8d5524',
  bodyBuild: 'average',
  faceShape: 'oval',
  eyeStyle: 'classic',
  eyebrowStyle: 'natural',
  noseStyle: 'balanced',
  mouthStyle: 'neutral',
  hairstyle: 'fade',
  hairColor: '#18181b',
  outfit: 'casual',
  height: 'average',
  accessory: 'none',
};

const COLD_DRINKS_AND_WATER = [
  {
    id: 'drink_eva_water',
    name: 'Chilled Eva Bottled Water (75cl)',
    category: 'Chilled Drinks',
    cost: 500,
    hunger: 2,
    thirst: 65,
    joy: 8,
    icon: '💧',
    desc: 'Crisp chilled table water that quenches thirst fast.',
  },
  {
    id: 'drink_zobo_iced',
    name: 'Spiced Iced Zobo & Pineapple',
    category: 'Chilled Drinks',
    cost: 1200,
    hunger: 6,
    thirst: 55,
    joy: 16,
    icon: '🍹',
    desc: 'Fresh hibiscus blend infused with ginger and pineapple.',
  },
  {
    id: 'drink_chapman_vip',
    name: 'Lagos VIP Chapman Pitcher',
    category: 'Chilled Drinks',
    cost: 3500,
    hunger: 8,
    thirst: 62,
    joy: 24,
    icon: '🥂',
    desc: 'Fruity cucumber-citrus mocktail served frost cold.',
  },
];

export const InteriorView: React.FC<InteriorViewProps> = ({
  location,
  userProfile,
  activeHome,
  currentStateId,
  onExit,
  onUpdateStats,
  onUpdateMoney,
  onUpdateUserProfile,
  onOpenPhoneApp,
  nepaLightOn = true,
  onBoardAirlineFlight,
  onOpenLaptopOS,
  onShowToast,
  triggerSound,
}) => {
  const category = useMemo(
    () => mapPoiTypeToInteriorCategory(location.type, location.name),
    [location.type, location.name]
  );
  const isHome = category === 'house';
  const isHotel = category === 'hotel';
  const isAirport = category === 'airport';
  const hotelListing = useMemo(
    () => (isHotel ? findHotelListing(location.id, location.name) : null),
    [isHotel, location.id, location.name]
  );
  const isCanadaContext = hotelListing?.country === 'canada' || currentStateId === 'canada';

  const propertyKey = useMemo(() => {
    if (isHome) return activeHome?.id || location.id || 'player_home';
    return location.id;
  }, [isHome, activeHome?.id, location.id]);

  const savedLayout: HouseLayoutData = useMemo(() => {
    const existing = userProfile?.houseLayouts?.[propertyKey];
    if (existing) return existing;
    return {
      propertyId: propertyKey,
      wallTheme: 'cream',
      floorTheme: 'oak',
      lightsOn: true,
      placedFurniture: [],
    };
  }, [userProfile?.houseLayouts, propertyKey]);

  const activeHomePower = useMemo(() => {
    if (!isHome) return null;
    const map = userProfile?.electricityState?.propertiesById || {};
    return map[propertyKey] || map[location.id] || null;
  }, [isHome, userProfile?.electricityState?.propertiesById, propertyKey, location.id]);

  const effectiveZoneLight = isCanadaContext ? true : nepaLightOn;
  const lightsPowerCheck = useMemo(
    () => (isHome ? isApplianceCurrentlyPowered(activeHomePower, effectiveZoneLight, 'lights') : { powered: true }),
    [isHome, activeHomePower, effectiveZoneLight]
  );

  const [lightsOn, setLightsOn] = useState<boolean>(savedLayout.lightsOn !== false);
  const effectiveLightsOn = lightsOn && lightsPowerCheck.powered;
  const [isDecorateMode, setIsDecorateMode] = useState<boolean>(false);
  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Hotel Interior State
  const [hotelZone, setHotelZone] = useState<HotelInteriorZone>('lobby');
  const [hotelBookings, setHotelBookings] = useState<HotelBooking[]>([]);
  const [isHotelLoading, setIsHotelLoading] = useState(false);
  const [isHotelBusy, setIsHotelBusy] = useState(false);

  const refreshHotelBookings = async () => {
    if (!isHotel) return;
    setIsHotelLoading(true);
    try {
      const list = await fetchGuestHotelBookings(userProfile);
      setHotelBookings(list);
    } finally {
      setIsHotelLoading(false);
    }
  };

  useEffect(() => {
    setHotelZone('lobby');
    if (isHotel) {
      refreshHotelBookings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.id, isHotel]);

  const thisHotelBookings = useMemo(() => {
    if (!isHotel) return [];
    const targetId = hotelListing?.id || location.id;
    return hotelBookings.filter((b) => b.hotelId === targetId || b.hotelId === location.id);
  }, [isHotel, hotelBookings, hotelListing?.id, location.id]);

  const activeCheckedInBooking = useMemo(
    () => thisHotelBookings.find((b) => b.status === 'CHECKED_IN') || null,
    [thisHotelBookings]
  );

  const upcomingHotelBookings = useMemo(
    () => thisHotelBookings.filter((b) => b.status === 'UPCOMING'),
    [thisHotelBookings]
  );

  // Airport Terminal Interior State
  const [airportBookings, setAirportBookings] = useState<FlightBooking[]>([]);
  const [airportWorld, setAirportWorld] = useState<PublicAirlineWorldSnapshot | null>(null);
  const [isAirportLoading, setIsAirportLoading] = useState(false);
  const [isAirportBusy, setIsAirportBusy] = useState(false);

  const refreshAirportState = async () => {
    if (!isAirport) return;
    setIsAirportLoading(true);
    try {
      const [bks, world] = await Promise.all([
        fetchMyFlightBookings(userProfile),
        fetchPublicAirlineWorld(),
      ]);
      setAirportBookings(bks || []);
      setAirportWorld(world);
    } finally {
      setIsAirportLoading(false);
    }
  };

  useEffect(() => {
    if (isAirport) {
      void refreshAirportState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.id, isAirport]);

  const activeDepartureTickets = useMemo(
    () =>
      airportBookings.filter(
        (b) => b.status === 'BOOKED' || b.status === 'CHECKED_IN' || b.status === 'SECURITY_CLEARED'
      ),
    [airportBookings]
  );

  const handleAdvanceFlightStage = async (
    booking: FlightBooking,
    nextStatus: FlightBooking['status']
  ): Promise<boolean> => {
    setIsAirportBusy(true);
    const matchingFlight = airportWorld?.flights.find((f) => f.id === booking.flightId);
    const res = await advancePlayerFlightBookingStage(userProfile, {
      bookingId: booking.id,
      nextStatus,
      airlineOwnerUid: matchingFlight?.ownerUid,
    });
    setIsAirportBusy(false);
    if (!res?.success || !res?.booking) {
      onShowToast(res?.error || 'Could not update boarding stage.');
      triggerSound?.('alert');
      return false;
    }
    setAirportBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    return true;
  };

  const handleBoardFlightFromGate = async (booking: FlightBooking) => {
    const ok = await handleAdvanceFlightStage(booking, 'BOARDED');
    if (!ok) return;
    setActiveModal(null);
    onUpdateStats({ happiness: 8 });
    const matchingFlight = airportWorld?.flights.find((f) => f.id === booking.flightId);
    const aircraftModel = matchingFlight?.aircraftModel || 'Commercial Jet';
    showActionBanner(
      `🛫 Boarding ${booking.airlineName} (${booking.flightNumber}) to ${booking.destinationAirportName}!`
    );
    triggerSound?.('success');
    if (onBoardAirlineFlight) {
      onBoardAirlineFlight({
        destStateId: booking.destinationStateId,
        airlineName: booking.airlineName,
        aircraftModel,
        fareAlreadyPaid: 0,
      });
    }
  };

  // Bank inside-building state
  const [bankRecipient, setBankRecipient] = useState('');
  const [bankAmount, setBankAmount] = useState('10000');
  const [bankCurrency, setBankCurrency] = useState<'NGN' | 'CAD'>('NGN');
  const [fxDirection, setFxDirection] = useState<'NGN_TO_CAD' | 'CAD_TO_NGN'>('NGN_TO_CAD');
  const [fxAmount, setFxAmount] = useState('50000');
  const [isBankBusy, setIsBankBusy] = useState(false);

  const blueprint = useMemo(
    () =>
      buildInteriorBlueprint({
        id: location.id,
        name: location.name,
        type: location.type,
        houseLayout: savedLayout,
        hotelZone: isHotel ? hotelZone : undefined,
        bookedRoomType: activeCheckedInBooking?.roomType || null,
        bookedRoomNumber: activeCheckedInBooking?.roomNumber || null,
        hotelFacilities: hotelListing?.facilities,
        hotelStars: hotelListing?.starRating,
      }),
    [
      location.id,
      location.name,
      location.type,
      savedLayout,
      isHotel,
      hotelZone,
      activeCheckedInBooking?.roomType,
      activeCheckedInBooking?.roomNumber,
      hotelListing?.facilities,
      hotelListing?.starRating,
    ]
  );

  const updateHouseLayout = (updater: (prev: HouseLayoutData) => HouseLayoutData) => {
    if (!onUpdateUserProfile || !userProfile) return;
    const nextLayout = updater(savedLayout);
    onUpdateUserProfile({
      ...userProfile,
      houseLayouts: {
        ...(userProfile.houseLayouts || {}),
        [propertyKey]: nextLayout,
      },
    });
  };

  const showActionBanner = (msg: string) => {
    setStatusBanner(msg);
    onShowToast(msg);
    setTimeout(() => {
      setStatusBanner((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const applyDebitWithReceipt = async (params: {
    itemId: string;
    title: string;
    category: BankReceipt['category'];
    costNGN: number;
    unlockType?: 'clothing' | 'hairstyle' | 'furniture';
    unlockKey?: string;
    profilePatch?: Partial<UserProfile>;
  }): Promise<boolean> => {
    const curKobo = parseMinorString(userProfile.ngnKobo, (userProfile.cashNaira || 0) + (userProfile.bankNaira || 0));
    const totalAvail = minorToMajorNumber(curKobo);
    if (!userProfile.isOwner && totalAvail < params.costNGN) {
      onShowToast(`Insufficient funds! Need ${formatNaira(params.costNGN)}`);
      triggerSound?.('alert');
      return false;
    }

    const res = await executeServerPurchase({
      itemId: params.itemId,
      title: params.title,
      category: params.category,
      amountNGN: params.costNGN,
      unlockType: params.unlockType,
      unlockKey: params.unlockKey,
    });

    if (res.success && res.account) {
      onUpdateUserProfile?.({
        ...userProfile,
        ...(params.profilePatch || {}),
        ngnKobo: res.account.ngnKobo ?? userProfile.ngnKobo,
        cadCents: res.account.cadCents ?? userProfile.cadCents,
        bankNaira: res.account.bankNaira,
        cashNaira: res.account.cashNaira,
        bankCAD: res.account.bankCAD,
        ownedClothing: res.account.ownedClothing,
        ownedHairstyles: res.account.ownedHairstyles,
        furnitureBought: res.account.furnitureBought,
        receipts: res.account.receipts,
      });
      return true;
    }

    // Fallback when running guest/local offline profile
    if (res.error && !res.error.includes('Auth required') && !res.error.includes('Offline')) {
      onShowToast(res.error);
      triggerSound?.('alert');
      return false;
    }

    const nextKobo = subtractMinorUnits(curKobo, majorToMinor(params.costNGN));
    const nextMajor = minorToMajorNumber(nextKobo);
    const receipt: BankReceipt = {
      id: `rcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: params.title,
      amount: params.costNGN,
      date: new Date().toLocaleDateString('en-GB'),
      type: 'debit',
      category: params.category,
      currency: 'NGN',
    };
    if (onUpdateUserProfile) {
      onUpdateUserProfile({
        ...userProfile,
        ...(params.profilePatch || {}),
        ngnKobo: nextKobo,
        cashNaira: 0,
        bankNaira: nextMajor,
        receipts: [receipt, ...(userProfile.receipts || [])].slice(0, 60),
      });
    } else if (params.costNGN > 0) {
      onUpdateMoney?.(-params.costNGN);
    }
    return true;
  };

  const applyRegionalServiceCharge = async (params: {
    itemId: string;
    title: string;
    category: BankReceipt['category'];
    costNGN: number;
    costCAD?: number;
  }): Promise<{ ok: boolean; displayCost: string }> => {
    if (!isCanadaContext) {
      const ok = await applyDebitWithReceipt({
        itemId: params.itemId,
        title: params.title,
        category: params.category,
        costNGN: params.costNGN,
      });
      return { ok, displayCost: formatNaira(params.costNGN) };
    }

    const cadAmt = params.costCAD ?? Math.max(4, Math.round(params.costNGN / 400));
    const res = applyWalletMutationToProfile(userProfile, {
      currency: 'CAD',
      deltaMajor: -cadAmt,
      title: params.title,
      category: params.category,
    });
    if (!res.ok) {
      onShowToast(res.error);
      triggerSound?.('alert');
      return { ok: false, displayCost: formatCAD(cadAmt) };
    }
    onUpdateUserProfile?.({
      ...userProfile,
      cadCents: res.account.cadCents,
      bankCAD: res.account.bankCAD,
      receipts: res.account.receipts,
    });
    return { ok: true, displayCost: formatCAD(cadAmt) };
  };

  const handleEnterHotelRoom = () => {
    if (!activeCheckedInBooking) {
      setActiveModal('hotel_reception');
      refreshHotelBookings();
      onShowToast('Please check in at Front Desk Reception first to unlock your suite keycard!');
      triggerSound?.('alert');
      return;
    }
    setHotelZone('room');
    showActionBanner(
      `🔑 Entered Suite Room ${activeCheckedInBooking.roomNumber} (${activeCheckedInBooking.roomLabel})`
    );
    triggerSound?.('stamp');
  };

  const handleCheckInBooking = async (booking: HotelBooking) => {
    setIsHotelBusy(true);
    const res = await checkInHotelBooking(userProfile, booking);
    setIsHotelBusy(false);
    if (!res.ok || !res.booking) {
      onShowToast(res.error || 'Unable to check in yet.');
      triggerSound?.('alert');
      return;
    }
    setHotelBookings((prev) => prev.map((b) => (b.bookingId === res.booking!.bookingId ? res.booking! : b)));
    setActiveModal(null);
    setHotelZone('room');
    showActionBanner(
      `🛎️ Checked into Room ${res.booking.roomNumber} — Welcome to ${hotelListing?.name || location.name}!`
    );
    triggerSound?.('success');
  };

  const handleCheckOutBooking = async (booking: HotelBooking) => {
    setIsHotelBusy(true);
    const res = await checkOutHotelBooking(userProfile, booking);
    setIsHotelBusy(false);
    if (!res.ok || !res.booking) {
      onShowToast(res.error || 'Could not complete check-out.');
      triggerSound?.('alert');
      return;
    }
    setHotelBookings((prev) => prev.map((b) => (b.bookingId === res.booking!.bookingId ? res.booking! : b)));
    setHotelZone('lobby');
    setActiveModal(null);
    onUpdateStats({ happiness: 15, energy: 10 });
    showActionBanner(
      `🧳 Checked out of Room ${res.booking.roomNumber}. Safe travels from ${hotelListing?.name || location.name}!`
    );
    triggerSound?.('success');
  };

  const handleTriggerInteraction = async (prop: InteractivePropSpec) => {
    switch (prop.actionType) {
      case 'exit_door': {
        triggerSound?.('stamp');
        onExit();
        return;
      }
      case 'toggle_lights': {
        if (isHome && !lightsPowerCheck.powered) {
          showActionBanner(`⚡ ${lightsPowerCheck.reason || 'No active electricity! Open Phone → Electricity.'}`);
          triggerSound?.('alert');
          return;
        }
        const next = !lightsOn;
        setLightsOn(next);
        updateHouseLayout((prev) => ({ ...prev, lightsOn: next }));
        showActionBanner(next ? '💡 Interior lights switched ON' : '🌙 Interior lights dimmed OFF');
        triggerSound?.('stamp');
        return;
      }
      case 'sleep_bed': {
        onUpdateStats({ energy: 55, health: 12, happiness: 18 });
        showActionBanner('🛏️ Rested comfortably on your king bed (+55 Energy, +12 Health, +18 Joy)!');
        triggerSound?.('success');
        return;
      }
      case 'watch_tv': {
        if (isHome) {
          const chk = isApplianceCurrentlyPowered(activeHomePower, effectiveZoneLight, 'tv');
          if (!chk.powered) {
            showActionBanner(`📺 TV offline: ${chk.reason || 'No electricity supply available!'}`);
            triggerSound?.('alert');
            return;
          }
        }
        onUpdateStats({ happiness: 22, energy: 8 });
        showActionBanner('📺 Watched Africa Magic & Afrobeats Live on OLED TV (+22 Joy, +8 Energy)!');
        triggerSound?.('coin');
        return;
      }
      case 'sit_sofa': {
        onUpdateStats({ energy: 12, happiness: 12 });
        showActionBanner('🛋️ Relaxed on the plush lounge seating (+12 Energy, +12 Joy).');
        triggerSound?.('coin');
        return;
      }
      case 'use_shower': {
        onUpdateStats({ energy: 18, health: 14, happiness: 15 });
        showActionBanner('🚿 Fresh shower & grooming routine complete (+18 Energy, +14 Health, +15 Joy)!');
        triggerSound?.('success');
        return;
      }
      case 'use_fridge':
      case 'use_stove': {
        if (isHome) {
          const appKey = prop.actionType === 'use_fridge' ? 'fridge' : 'kitchen_stove';
          const chk = isApplianceCurrentlyPowered(activeHomePower, effectiveZoneLight, appKey);
          if (!chk.powered) {
            showActionBanner(
              `${prop.actionType === 'use_fridge' ? '❄️ Fridge' : '🍳 Electric Cooker'} offline: ${chk.reason || 'No active electricity!'}`
            );
            triggerSound?.('alert');
            return;
          }
        }
        setActiveModal('kitchen');
        triggerSound?.('stamp');
        return;
      }
      case 'open_wardrobe': {
        setActiveModal('wardrobe');
        triggerSound?.('stamp');
        return;
      }
      case 'open_storage': {
        setActiveModal('storage');
        triggerSound?.('stamp');
        return;
      }
      case 'order_food':
      case 'buy_groceries': {
        setActiveModal('food_menu');
        triggerSound?.('stamp');
        return;
      }
      case 'shop_clothing': {
        setActiveModal('boutique');
        triggerSound?.('stamp');
        return;
      }
      case 'salon_chair': {
        setActiveModal('salon');
        triggerSound?.('stamp');
        return;
      }
      case 'bank_teller':
      case 'use_atm': {
        setActiveModal('bank');
        triggerSound?.('stamp');
        return;
      }
      case 'hospital_heal': {
        const fee = ECONOMY_CONFIG.hospitalHealFeeNGN;
        const ok = await applyDebitWithReceipt({
          itemId: `heal_${Date.now()}`,
          title: `${location.name} Medical Treatment`,
          category: 'medical',
          costNGN: fee,
        });
        if (ok) {
          onUpdateStats({ health: 100, energy: 35, thirst: 20, happiness: 15 });
          showActionBanner(`🩺 Treated by resident physician (-${formatNaira(fee)}, Health 100%)!`);
          triggerSound?.('success');
        }
        return;
      }
      case 'hotel_reception': {
        setActiveModal('hotel_reception');
        refreshHotelBookings();
        triggerSound?.('stamp');
        return;
      }
      case 'hotel_zone_lobby': {
        setHotelZone('lobby');
        showActionBanner('🏛️ Entered Hotel Grand Lobby & Reception');
        triggerSound?.('stamp');
        return;
      }
      case 'hotel_zone_room': {
        handleEnterHotelRoom();
        return;
      }
      case 'hotel_zone_facilities': {
        setHotelZone('facilities');
        showActionBanner('🏊 Entered Hotel Pool, Dining & Wellness Wing');
        triggerSound?.('stamp');
        return;
      }
      case 'hotel_rest': {
        if (activeCheckedInBooking) {
          onUpdateStats({ energy: 100, health: 25, happiness: 32, thirst: 12 });
          showActionBanner(
            `🛏️ Slept peacefully in Room ${activeCheckedInBooking.roomNumber} (+100 Energy, +25 Health, +32 Joy)!`
          );
          triggerSound?.('success');
        } else {
          setActiveModal('hotel_reception');
          refreshHotelBookings();
          onShowToast('Reserve a room in the Hotels app & check in at Reception to rest!');
        }
        return;
      }
      case 'hotel_pool': {
        if (activeCheckedInBooking) {
          onUpdateStats({ energy: -8, health: 20, happiness: 30, thirst: -10 });
          showActionBanner(`🏊 Complimentary guest swim at ${location.name} (+20 Health, +30 Joy)!`);
          triggerSound?.('success');
          return;
        }
        const poolCharge = await applyRegionalServiceCharge({
          itemId: `hotel_pool_${Date.now()}`,
          title: `${location.name} Pool Day Pass`,
          category: 'hotel',
          costNGN: 5000,
          costCAD: 18,
        });
        if (poolCharge.ok) {
          onUpdateStats({ energy: -8, health: 20, happiness: 26, thirst: -10 });
          showActionBanner(`🏊 Resort pool day pass (-${poolCharge.displayCost}, +20 Health, +26 Joy)!`);
          triggerSound?.('coin');
        }
        return;
      }
      case 'hotel_spa': {
        const ngnFee = activeCheckedInBooking ? 12000 : 22000;
        const cadFee = activeCheckedInBooking ? 28 : 48;
        const spaCharge = await applyRegionalServiceCharge({
          itemId: `hotel_spa_${Date.now()}`,
          title: `${location.name} Wellness Spa Session`,
          category: 'hotel',
          costNGN: ngnFee,
          costCAD: cadFee,
        });
        if (spaCharge.ok) {
          onUpdateStats({ energy: 45, health: 28, happiness: 35 });
          showActionBanner(
            `💆 Luxury hotel spa & massage (-${spaCharge.displayCost}, +45 Energy, +28 Health, +35 Joy)!`
          );
          triggerSound?.('success');
        }
        return;
      }
      case 'gym_workout': {
        if (isHotel && activeCheckedInBooking) {
          onUpdateStats({ energy: -16, thirst: -16, hunger: -8, health: 24, happiness: 24 });
          showActionBanner('🏋️ Complimentary hotel guest workout (+24 Health, +24 Joy)!');
          triggerSound?.('success');
          return;
        }
        const fee = ECONOMY_CONFIG.gymSessionFeeNGN;
        const gymRes = await applyRegionalServiceCharge({
          itemId: `gym_${Date.now()}`,
          title: `${location.name} Fitness Session`,
          category: isHotel ? 'hotel' : 'lifestyle',
          costNGN: fee,
          costCAD: 15,
        });
        if (gymRes.ok) {
          onUpdateStats({ energy: -18, thirst: -18, hunger: -10, health: 24, happiness: 22 });
          showActionBanner(`🏋️ Completed high-intensity workout (-${gymRes.displayCost}, +24 Health, +22 Joy)!`);
          triggerSound?.('success');
        }
        return;
      }
      case 'work_desk': {
        const pay = 18500;
        onUpdateMoney?.(pay);
        onUpdateStats({ energy: -14, hunger: -8, thirst: -12, happiness: 10 });
        showActionBanner(`💼 Completed on-site contract task (+${formatNaira(pay)} earned)!`);
        triggerSound?.('coin');
        return;
      }
      case 'warehouse_shift': {
        const pay = 12000;
        onUpdateMoney?.(pay);
        onUpdateStats({ energy: -18, hunger: -10, thirst: -15, happiness: 8 });
        showActionBanner(`📦 Completed warehouse logistics dispatch shift (+${formatNaira(pay)})!`);
        triggerSound?.('coin');
        return;
      }
      case 'study_desk': {
        onUpdateStats({ energy: -10, happiness: 20 });
        if (location.id.startsWith('usr_school_') && onOpenPhoneApp) {
          onOpenPhoneApp('my_school');
          return;
        }
        showActionBanner('📚 Studied research journals & lecture notes (+20 Joy, Sharp Mind)!');
        triggerSound?.('stamp');
        return;
      }
      case 'worship': {
        onUpdateStats({ energy: 15, happiness: 30, health: 8 });
        showActionBanner('🙏 Peaceful prayer & community fellowship (+30 Joy, +15 Energy).');
        triggerSound?.('success');
        return;
      }
      case 'club_bar': {
        const drinkCost = 6500;
        const ok = await applyDebitWithReceipt({
          itemId: `club_drink_${Date.now()}`,
          title: `${location.name} VIP Lounge Drinks`,
          category: 'lifestyle',
          costNGN: drinkCost,
        });
        if (ok) {
          onUpdateStats({ thirst: 50, happiness: 35, energy: -6 });
          showActionBanner(`🍸 Served VIP chilled cocktail (-${formatNaira(drinkCost)}, +50 Thirst, +35 Joy)!`);
          triggerSound?.('coin');
        }
        return;
      }
      case 'fuel_counter': {
        const voucherCost = 8500;
        const ok = await applyDebitWithReceipt({
          itemId: `fuel_${Date.now()}`,
          title: `${location.name} Fuel Voucher`,
          category: 'car',
          costNGN: voucherCost,
        });
        if (ok) {
          onUpdateStats({ happiness: 12 });
          showActionBanner(`⛽ Purchased verified fuel voucher (-${formatNaira(voucherCost)}).`);
          triggerSound?.('coin');
        }
        return;
      }
      case 'police_service': {
        onUpdateStats({ happiness: 10 });
        showActionBanner(`🛡️ Met duty officer at ${location.name}. Civic clearance verified.`);
        triggerSound?.('stamp');
        return;
      }
      case 'showroom_car': {
        onUpdateStats({ happiness: 15 });
        if (location.id.startsWith('usr_dealership_') && onOpenPhoneApp) {
          onOpenPhoneApp('my_dealership');
          return;
        }
        showActionBanner('🚘 Inspected showroom vehicle! Open Auto Mart or My Dealership on your phone.');
        triggerSound?.('coin');
        return;
      }
      case 'open_laptop': {
        if (isHome) {
          const chk = isApplianceCurrentlyPowered(activeHomePower, effectiveZoneLight, 'laptop');
          if (!chk.powered) {
            showActionBanner(`💻 Workstation unpowered: ${chk.reason || 'No active electricity!'}`);
            triggerSound?.('alert');
            return;
          }
        }
        const lid = prop.furnitureId?.startsWith('laptop_') ? prop.furnitureId.replace('laptop_', '') : '';
        if (lid && userProfile && onUpdateUserProfile && userProfile.activeLaptopId !== lid) {
          onUpdateUserProfile({ ...userProfile, activeLaptopId: lid });
        }
        if (onOpenLaptopOS) {
          triggerSound?.('success');
          onOpenLaptopOS();
        } else {
          showActionBanner('💻 Laptop powered on!');
        }
        return;
      }
      case 'airport_checkin': {
        setActiveModal('airport_desk');
        void refreshAirportState();
        triggerSound?.('stamp');
        return;
      }
      case 'airport_security': {
        const checkedIn = activeDepartureTickets.find((b) => b.status === 'CHECKED_IN');
        if (checkedIn) {
          const ok = await handleAdvanceFlightStage(checkedIn, 'SECURITY_CLEARED');
          if (ok) {
            onUpdateStats({ happiness: 6 });
            showActionBanner(
              `🛡️ Security screening cleared for ${checkedIn.flightNumber} (${checkedIn.ticketCode})! Proceed to Gate A1.`
            );
            triggerSound?.('success');
          }
          return;
        }
        const alreadyCleared = activeDepartureTickets.find((b) => b.status === 'SECURITY_CLEARED');
        if (alreadyCleared) {
          showActionBanner(
            `✅ Boarding pass ${alreadyCleared.ticketCode} already security-cleared. Head straight to Gate A1!`
          );
          triggerSound?.('stamp');
          return;
        }
        const bookedOnly = activeDepartureTickets.find((b) => b.status === 'BOOKED');
        if (bookedOnly) {
          setActiveModal('airport_desk');
          onShowToast('Check in at the Airline Ticket Counter first before clearing security!');
          triggerSound?.('alert');
          return;
        }
        showActionBanner('🛂 Aviation Security Checkpoint verified. Book or check in a flight at the Ticket Counter.');
        triggerSound?.('stamp');
        return;
      }
      case 'airport_board_plane': {
        setActiveModal('airport_gate');
        void refreshAirportState();
        triggerSound?.('stamp');
        return;
      }
      case 'airport_baggage': {
        const boarded = airportBookings.find((b) => b.status === 'BOARDED');
        if (boarded) {
          const ok = await handleAdvanceFlightStage(boarded, 'COMPLETED');
          if (ok) {
            onUpdateStats({ happiness: 18 });
            showActionBanner(`🧳 Collected luggage from ${boarded.airlineName} carousel (+18 Joy)!`);
            triggerSound?.('success');
          }
          return;
        }
        onUpdateStats({ happiness: 6 });
        showActionBanner('🧳 Inspected baggage claim carousel & luggage conveyor (+6 Joy).');
        triggerSound?.('coin');
        return;
      }
      case 'airport_ops': {
        if (onOpenPhoneApp) {
          triggerSound?.('stamp');
          onOpenPhoneApp('my_airline');
          return;
        }
        showActionBanner('📡 Airport Control & Airline Operations Desk online.');
        triggerSound?.('stamp');
        return;
      }
    }
  };

  // Place furniture into the active home layout
  const handlePlaceFurniture = (catalogId: string, name: string, categoryTag: string) => {
    if (catalogId === 'comf_generator_mikano') {
      showActionBanner('⚡ Generators run outdoors in your property compound — start, refuel & service them in Phone → Electricity.');
      triggerSound?.('alert');
      return;
    }
    const newItem: PlacedFurnitureItem = {
      instanceId: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      furnitureId: catalogId,
      name,
      category: categoryTag as PlacedFurnitureItem['category'],
      x: 0,
      z: 0,
      rotationY: 0,
    };
    updateHouseLayout((prev) => ({
      ...prev,
      placedFurniture: [...(prev.placedFurniture || []), newItem],
    }));
    setSelectedCustomId(`custom_${newItem.instanceId}`);
    showActionBanner(`🛋️ Placed ${name} in your house! Drag or use arrows to position.`);
    triggerSound?.('success');
  };

  const selectedPlacedItem = useMemo(() => {
    if (!selectedCustomId?.startsWith('custom_')) return null;
    const rawId = selectedCustomId.replace('custom_', '');
    return (savedLayout.placedFurniture || []).find((f) => f.instanceId === rawId) || null;
  }, [selectedCustomId, savedLayout.placedFurniture]);

  const moveSelectedCustom = (dx: number, dz: number) => {
    if (!selectedPlacedItem) return;
    updateHouseLayout((prev) => ({
      ...prev,
      placedFurniture: prev.placedFurniture.map((f) =>
        f.instanceId === selectedPlacedItem.instanceId
          ? { ...f, x: Math.max(-7.5, Math.min(7.5, f.x + dx)), z: Math.max(-5.5, Math.min(5.2, f.z + dz)) }
          : f
      ),
    }));
  };

  const rotateSelectedCustom = () => {
    if (!selectedPlacedItem) return;
    updateHouseLayout((prev) => ({
      ...prev,
      placedFurniture: prev.placedFurniture.map((f) =>
        f.instanceId === selectedPlacedItem.instanceId ? { ...f, rotationY: (f.rotationY + Math.PI / 2) % (Math.PI * 2) } : f
      ),
    }));
  };

  const removeSelectedCustom = () => {
    if (!selectedPlacedItem) return;
    updateHouseLayout((prev) => ({
      ...prev,
      placedFurniture: prev.placedFurniture.filter((f) => f.instanceId !== selectedPlacedItem.instanceId),
    }));
    setSelectedCustomId(null);
    showActionBanner(`Stored ${selectedPlacedItem.name} back into house furniture inventory.`);
  };

  const moveItemToStorage = (itemName: string, idx: number) => {
    if (!onUpdateUserProfile) return;
    const nextInv = [...(userProfile.inventory || [])];
    nextInv.splice(idx, 1);
    const nextStored = [...(userProfile.storedItems || []), itemName];
    onUpdateUserProfile({ ...userProfile, inventory: nextInv, storedItems: nextStored });
    triggerSound?.('stamp');
  };

  const retrieveItemFromStorage = (itemName: string, idx: number) => {
    if (!onUpdateUserProfile) return;
    const nextStored = [...(userProfile.storedItems || [])];
    nextStored.splice(idx, 1);
    const nextInv = [...(userProfile.inventory || []), itemName];
    onUpdateUserProfile({ ...userProfile, inventory: nextInv, storedItems: nextStored });
    triggerSound?.('coin');
  };

  const foodMenuItems = useMemo(() => {
    const sample = EXPANDED_CHOWDECK.slice(0, 14).map((f) => ({
      ...f,
      thirst: inferDrinkStats(f.name, f.category).thirstGain,
    }));
    return [...COLD_DRINKS_AND_WATER, ...sample];
  }, []);

  const ownedFurnitureList = useMemo(() => {
    const ownedIds = userProfile?.furnitureBought || [];
    return BUY_MODE_FURNITURE_CATALOG.filter(
      (item) => ownedIds.includes(item.id) && item.id !== 'comf_generator_mikano'
    );
  }, [userProfile?.furnitureBought]);

  const ownedLaptopList = useMemo(() => {
    const ids = Array.isArray(userProfile?.ownedLaptops) ? userProfile.ownedLaptops : [];
    return LAPTOP_CATALOG.filter((lap) => ids.includes(lap.id));
  }, [userProfile?.ownedLaptops]);

  const avatar = userProfile?.avatar || DEFAULT_AVATAR;

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950 flex flex-col select-none overflow-hidden">
      {/* TOP BAR */}
      <header className="h-14 bg-zinc-950/95 border-b border-zinc-800 px-3 sm:px-5 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-white truncate flex items-center gap-2">
              <span>{location.name}</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-950/90 border border-emerald-500/30 text-[10px] font-mono text-emerald-300 uppercase">
                {category.replace('_', ' ')}
              </span>
            </h2>
            <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">
              {isHome
                ? 'Private 3D Residence · Decorate, Store Items, Change Outfits & Rest'
                : isHotel && hotelListing
                  ? `${hotelListing.starRating}★ ${hotelListing.category.replace('_', ' ').toUpperCase()} · ${hotelListing.city}, ${hotelListing.regionName} · NPC Managed`
                  : location.desc || 'Explorable 3D Naija Life Building Interior'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isHotel && (
            <div className="hidden lg:flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setHotelZone('lobby')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  hotelZone === 'lobby'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                Lobby
              </button>
              <button
                type="button"
                onClick={handleEnterHotelRoom}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1 ${
                  hotelZone === 'room'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <span>
                  {activeCheckedInBooking ? `Suite ${activeCheckedInBooking.roomNumber}` : 'Suite 🔒'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setHotelZone('facilities')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  hotelZone === 'facilities'
                    ? 'bg-sky-500 text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                Pool & Dining
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal('hotel_reception');
                  refreshHotelBookings();
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-zinc-800 hover:bg-zinc-700 text-amber-300 cursor-pointer flex items-center gap-1"
              >
                <Key className="w-3 h-3" />
                <span>Front Desk</span>
              </button>
            </div>
          )}

          {isAirport && (
            <div className="hidden lg:flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveModal('airport_desk');
                  void refreshAirportState();
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 cursor-pointer flex items-center gap-1"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Check-In & Tickets ({activeDepartureTickets.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal('airport_gate');
                  void refreshAirportState();
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 cursor-pointer flex items-center gap-1"
              >
                <Plane className="w-3.5 h-3.5" />
                <span>Gate A1 Boarding</span>
              </button>
              {onOpenPhoneApp && (
                <button
                  type="button"
                  onClick={() => onOpenPhoneApp('my_airline')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-zinc-800 hover:bg-zinc-700 text-amber-300 cursor-pointer"
                >
                  My Airline
                </button>
              )}
            </div>
          )}

          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono">
            <span className="text-zinc-400">{isCanadaContext ? 'CAD Bank:' : 'Cash/Bank:'}</span>
            <span className={`font-black ${isCanadaContext ? 'text-sky-400' : 'text-emerald-400'}`}>
              {isCanadaContext
                ? formatCAD(userProfile?.bankCAD || 0)
                : formatNaira((userProfile?.cashNaira || 0) + (userProfile?.bankNaira || 0))}
            </span>
          </div>

          {isHome && (
            <button
              type="button"
              onClick={() => onOpenPhoneApp?.('electricity')}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                !lightsPowerCheck.powered
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  : activeHomePower?.activeSource === 'SOLAR'
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : activeHomePower?.activeSource === 'INVERTER'
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      : activeHomePower?.activeSource === 'GENERATOR'
                        ? 'bg-orange-500/15 border-orange-500/40 text-orange-300'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              }`}
              title="Open Power & NEPA Utility Hub"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {!lightsPowerCheck.powered
                  ? 'No Power'
                  : activeHomePower?.activeSource === 'SOLAR'
                    ? 'Solar'
                    : activeHomePower?.activeSource === 'INVERTER'
                      ? 'Inverter'
                      : activeHomePower?.activeSource === 'GENERATOR'
                        ? 'Generator'
                        : 'NEPA Grid'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (isHome && !lightsPowerCheck.powered) {
                showActionBanner(`⚡ ${lightsPowerCheck.reason || 'No active electricity! Open Phone → Electricity.'}`);
                triggerSound?.('alert');
                return;
              }
              const next = !lightsOn;
              setLightsOn(next);
              if (isHome) updateHouseLayout((prev) => ({ ...prev, lightsOn: next }));
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              effectiveLightsOn
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
            }`}
            title="Toggle Interior Lighting"
          >
            {effectiveLightsOn ? <Lightbulb className="w-3.5 h-3.5" /> : <LightbulbOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{effectiveLightsOn ? 'Lights ON' : 'Lights OFF'}</span>
          </button>

          {isHome && (
            <button
              type="button"
              onClick={() => {
                setIsDecorateMode((v) => !v);
                setSelectedCustomId(null);
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDecorateMode
                  ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isDecorateMode ? 'Done Editing' : 'Decorate'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExit}
            className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* MOBILE HOTEL ZONE BAR */}
      {isHotel && (
        <div className="lg:hidden flex items-center justify-between gap-1.5 px-3 py-2 bg-zinc-900/95 border-b border-zinc-800 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setHotelZone('lobby')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
              hotelZone === 'lobby' ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            Lobby
          </button>
          <button
            type="button"
            onClick={handleEnterHotelRoom}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
              hotelZone === 'room' ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {activeCheckedInBooking ? `Suite ${activeCheckedInBooking.roomNumber}` : 'Guest Suite 🔒'}
          </button>
          <button
            type="button"
            onClick={() => setHotelZone('facilities')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
              hotelZone === 'facilities' ? 'bg-sky-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            Pool & Dining
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveModal('hotel_reception');
              refreshHotelBookings();
            }}
            className="px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap bg-zinc-800 text-amber-300 cursor-pointer"
          >
            Front Desk
          </button>
        </div>
      )}

      {/* REAL 3D EXPLORABLE INTERIOR CANVAS */}
      <div className="relative flex-1 overflow-hidden">
        <Interior3DCanvas
          blueprint={blueprint}
          avatar={avatar}
          lightsOn={effectiveLightsOn}
          isDecorateMode={isDecorateMode}
          selectedCustomId={selectedCustomId}
          onSelectCustomProp={(id) => setSelectedCustomId(id)}
          onMoveCustomProp={(rawId, nextX, nextZ) => {
            updateHouseLayout((prev) => ({
              ...prev,
              placedFurniture: prev.placedFurniture.map((f) =>
                f.instanceId === rawId ? { ...f, x: nextX, z: nextZ } : f
              ),
            }));
          }}
          onTriggerInteraction={handleTriggerInteraction}
        />

        {/* STATUS TOAST BANNER */}
        {statusBanner && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/95 border border-emerald-400/70 text-emerald-100 px-4 py-2 rounded-xl text-xs font-bold shadow-2xl flex items-center gap-2 pointer-events-none">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{statusBanner}</span>
          </div>
        )}

        {/* HOUSE DECORATE SIDE PANEL */}
        {isHome && isDecorateMode && (
          <div className="absolute top-3 right-3 z-30 w-72 max-h-[82vh] bg-zinc-950/95 border border-emerald-500/40 rounded-2xl p-3.5 shadow-2xl overflow-y-auto space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-xs font-black text-emerald-300 uppercase tracking-wide">
                House Customization
              </span>
              <button
                type="button"
                onClick={() => setIsDecorateMode(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wall Colors */}
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">Wall Paint</span>
              <div className="grid grid-cols-5 gap-1.5">
                {(['cream', 'sage', 'charcoal', 'terracotta', 'ivory'] as HouseLayoutData['wallTheme'][]).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => updateHouseLayout((prev) => ({ ...prev, wallTheme: theme }))}
                    className={`py-1.5 rounded-lg text-[10px] font-bold capitalize border cursor-pointer ${
                      savedLayout.wallTheme === theme
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            {/* Floor Materials */}
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">Floor Finish</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['oak', 'marble', 'slate', 'terrazzo'] as HouseLayoutData['floorTheme'][]).map((fl) => (
                  <button
                    key={fl}
                    type="button"
                    onClick={() => updateHouseLayout((prev) => ({ ...prev, floorTheme: fl }))}
                    className={`py-1.5 rounded-lg text-[10px] font-bold capitalize border cursor-pointer ${
                      savedLayout.floorTheme === fl
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {fl}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Furniture Controls */}
            {selectedPlacedItem && (
              <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-200 truncate">{selectedPlacedItem.name}</span>
                  <button
                    type="button"
                    onClick={removeSelectedCustom}
                    className="p-1 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                    title="Remove Furniture"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  <button type="button" onClick={() => moveSelectedCustom(-0.6, 0)} className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 flex justify-center cursor-pointer"><ArrowLeft className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveSelectedCustom(0, -0.6)} className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 flex justify-center cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveSelectedCustom(0, 0.6)} className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 flex justify-center cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveSelectedCustom(0.6, 0)} className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 flex justify-center cursor-pointer"><ArrowRight className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={rotateSelectedCustom} className="p-1.5 rounded bg-emerald-600 text-zinc-950 flex justify-center cursor-pointer" title="Rotate 90°"><RotateCw className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            )}

            {/* Owned Furniture Placement List */}
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                Place Owned Furniture ({ownedFurnitureList.length})
              </span>
              {ownedFurnitureList.length === 0 ? (
                <p className="text-[11px] text-zinc-500 p-2 rounded-xl bg-zinc-900 border border-zinc-800">
                  Buy furniture from the Buy Shop on the map to place custom pieces inside your rooms.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {ownedFurnitureList.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handlePlaceFurniture(f.id, f.name, f.category)}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-zinc-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{f.icon} {f.name}</span>
                      <span className="text-emerald-400 text-[10px] font-mono shrink-0 ml-2">+ Place</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Owned Laptops Placement List */}
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                Place Owned Laptops ({ownedLaptopList.length})
              </span>
              {ownedLaptopList.length === 0 ? (
                <p className="text-[11px] text-zinc-500 p-2 rounded-xl bg-zinc-900 border border-zinc-800">
                  Buy any laptop from Phone -&gt; Device Store to place a 3D workstation inside your house.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {ownedLaptopList.map((lap) => (
                    <button
                      key={lap.id}
                      type="button"
                      onClick={() => handlePlaceFurniture(`laptop_${lap.id}`, lap.name, 'luxury')}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/30 text-[11px] font-bold text-zinc-100 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                          style={{ backgroundColor: lap.color || '#10b981' }}
                        />
                        <span className="truncate">{lap.name}</span>
                      </span>
                      <span className="text-emerald-400 text-[10px] font-mono shrink-0 ml-2">+ Place Desk</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          INTERACTIVE STATION MODALS (REAL ACTIONS INSIDE BUILDINGS)
          ===================================================================== */}

      {/* 1. HOUSE KITCHEN & FRIDGE MODAL */}
      {activeModal === 'kitchen' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Utensils className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-black text-white">Home Kitchen & Chilled Fridge</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onUpdateStats({ thirst: 60, energy: 8, happiness: 10 });
                  showActionBanner('💧 Drank cold sachet/bottled water from the fridge (+60 Thirst, +8 Energy)!');
                  triggerSound?.('success');
                  setActiveModal(null);
                }}
                className="w-full p-3 rounded-xl bg-sky-950/50 hover:bg-sky-900/60 border border-sky-500/40 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black text-sky-200">💧 Cold Fridge Water</div>
                  <div className="text-[11px] text-zinc-400">Hydrate immediately (+60 Thirst)</div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">Free at Home</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok = await applyDebitWithReceipt({
                    itemId: `home_cook_${Date.now()}`,
                    title: 'Home Jollof & Plantain Ingredients',
                    category: 'supermarket',
                    costNGN: 2500,
                  });
                  if (ok) {
                    onUpdateStats({ hunger: 55, thirst: 10, energy: 15, happiness: 20 });
                    showActionBanner('🍛 Cooked fresh Smoky Jollof & Plantain (-₦2,500, +55 Hunger, +20 Joy)!');
                    triggerSound?.('success');
                    setActiveModal(null);
                  }
                }}
                className="w-full p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black text-white">🍛 Cook Home Jollof & Grilled Chicken</div>
                  <div className="text-[11px] text-zinc-400">+55 Hunger · +15 Energy · +20 Joy</div>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300">₦2,500</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok = await applyDebitWithReceipt({
                    itemId: `home_indomie_${Date.now()}`,
                    title: 'Quick Indomie & Two Fried Eggs',
                    category: 'supermarket',
                    costNGN: 1200,
                  });
                  if (ok) {
                    onUpdateStats({ hunger: 38, energy: 10, happiness: 14 });
                    showActionBanner('🍜 Prepared hot Indomie & fried eggs (-₦1,200, +38 Hunger)!');
                    triggerSound?.('coin');
                    setActiveModal(null);
                  }
                }}
                className="w-full p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black text-white">🍜 Prepare Quick Noodles & Eggs</div>
                  <div className="text-[11px] text-zinc-400">+38 Hunger · +10 Energy</div>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300">₦1,200</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. HOUSE WARDROBE MODAL (LIVE 3D WARDROBE SYNC) */}
      {activeModal === 'wardrobe' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-4xl max-h-[92vh] bg-zinc-950 border border-zinc-800 rounded-3xl overflow-y-auto p-4 sm:p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Shirt className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-black text-white">Home Wardrobe & Grooming Mirror</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <CharacterCustomizer
              avatar={avatar}
              onChange={(nextAvatar) => {
                if (onUpdateUserProfile) {
                  onUpdateUserProfile({ ...userProfile, avatar: nextAvatar });
                }
              }}
              onProceed={() => {
                setActiveModal(null);
                showActionBanner('✨ Outfit & 3D look updated on your character!');
                triggerSound?.('success');
              }}
              playerName={userProfile.firstName || userProfile.username}
              wardrobeMode={true}
              ownedClothing={userProfile.ownedClothing || []}
              ownedHairstyles={userProfile.ownedHairstyles || []}
              buttonLabel="Wear This Look"
            />
          </div>
        </div>
      )}

      {/* 3. HOUSE STORAGE TRUNK MODAL */}
      {activeModal === 'storage' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black text-white">Home Storage Vault & Backpack</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                <div className="text-xs font-bold text-emerald-300">🎒 Carrying ({userProfile.inventory?.length || 0})</div>
                {(userProfile.inventory || []).length === 0 ? (
                  <p className="text-xs text-zinc-500">Nothing in backpack.</p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {(userProfile.inventory || []).map((item, idx) => (
                      <div key={`${item}_${idx}`} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950 text-xs">
                        <span className="truncate text-zinc-200">{item}</span>
                        <button
                          type="button"
                          onClick={() => moveItemToStorage(item, idx)}
                          className="text-[10px] font-bold text-amber-300 hover:underline ml-2 shrink-0 cursor-pointer"
                        >
                          Store →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                <div className="text-xs font-bold text-amber-300">📦 Stored at Home ({userProfile.storedItems?.length || 0})</div>
                {(userProfile.storedItems || []).length === 0 ? (
                  <p className="text-xs text-zinc-500">Storage chest is empty.</p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {(userProfile.storedItems || []).map((item, idx) => (
                      <div key={`${item}_${idx}`} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-950 text-xs">
                        <span className="truncate text-zinc-200">{item}</span>
                        <button
                          type="button"
                          onClick={() => retrieveItemFromStorage(item, idx)}
                          className="text-[10px] font-bold text-emerald-400 hover:underline ml-2 shrink-0 cursor-pointer"
                        >
                          ← Take
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. RESTAURANT / SUPERMARKET / CHILLED DRINKS MENU */}
      {activeModal === 'food_menu' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Droplets className="w-5 h-5 text-sky-400" />
                <h3 className="text-sm font-black text-white">{location.name} — Fresh Meals & Cold Drinks</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {foodMenuItems.map((item) => {
                const cadCost = Math.max(4, Math.round(item.cost / 400));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      const res = await applyRegionalServiceCharge({
                        itemId: item.id,
                        title: `${location.name}: ${item.name}`,
                        category: isHotel ? 'hotel' : 'lifestyle',
                        costNGN: item.cost,
                        costCAD: cadCost,
                      });
                      if (res.ok) {
                        onUpdateStats({
                          hunger: item.hunger,
                          thirst: item.thirst,
                          happiness: item.joy,
                        });
                        showActionBanner(
                          `${item.icon} Enjoyed ${item.name} (-${res.displayCost}, +${item.hunger} Hunger, +${item.thirst} Thirst)!`
                        );
                        triggerSound?.('coin');
                      }
                    }}
                    className="p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{item.icon} {item.name}</div>
                      <div className="text-[10px] text-zinc-400">
                        +{item.hunger} Hunger · +{item.thirst} Thirst · +{item.joy} Joy
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold shrink-0">
                      {isCanadaContext ? formatCAD(cadCost) : formatNaira(item.cost)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5. CLOTHING BOUTIQUE MODAL */}
      {activeModal === 'boutique' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black text-white">{location.name} — Luxury 3D Boutique</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {CLOTHING_SHOP_CATALOG.filter((c) => !c.isStarter).map((item) => {
                const owned = (userProfile.ownedClothing || []).includes(item.outfitKey);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      if (owned) {
                        onUpdateUserProfile?.({
                          ...userProfile,
                          avatar: { ...avatar, outfit: item.outfitKey as CharacterAvatar['outfit'] },
                        });
                        showActionBanner(`👔 Equipped ${item.name}!`);
                        triggerSound?.('success');
                        return;
                      }
                      const ok = await applyDebitWithReceipt({
                        itemId: item.id,
                        title: `Boutique: ${item.name}`,
                        category: 'lifestyle',
                        costNGN: item.priceNGN,
                        unlockType: 'clothing',
                        unlockKey: item.outfitKey,
                        profilePatch: {
                          ownedClothing: Array.from(new Set([...(userProfile.ownedClothing || []), item.outfitKey])),
                          avatar: { ...avatar, outfit: item.outfitKey as CharacterAvatar['outfit'] },
                        },
                      });
                      if (ok) {
                        onUpdateStats({ happiness: 20 });
                        showActionBanner(`🛍️ Purchased & equipped ${item.name} (-${formatNaira(item.priceNGN)})!`);
                        triggerSound?.('success');
                      }
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                      owned ? 'bg-emerald-950/30 border-emerald-500/40' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{item.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{item.desc}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-mono font-bold shrink-0">
                      {owned ? 'Wear' : formatNaira(item.priceNGN)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 6. HAIR SALON / BARBERSHOP MODAL */}
      {activeModal === 'salon' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Scissors className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-black text-white">{location.name} — Hair Salon & Grooming</h3>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {SALON_HAIRSTYLES_CATALOG.filter(
                (h) => h.gender === avatar.gender || h.gender === 'unisex'
              ).map((style) => {
                const owned = style.isStarter || (userProfile.ownedHairstyles || []).includes(style.id);
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={async () => {
                      if (owned) {
                        onUpdateUserProfile?.({
                          ...userProfile,
                          avatar: { ...avatar, hairstyle: style.id as CharacterAvatar['hairstyle'] },
                        });
                        showActionBanner(`💇 Styled hair into ${style.name}!`);
                        triggerSound?.('success');
                        return;
                      }
                      const ok = await applyDebitWithReceipt({
                        itemId: style.id,
                        title: `Salon Cut: ${style.name}`,
                        category: 'lifestyle',
                        costNGN: style.priceNGN,
                        unlockType: 'hairstyle',
                        unlockKey: style.id,
                        profilePatch: {
                          ownedHairstyles: Array.from(new Set([...(userProfile.ownedHairstyles || []), style.id])),
                          avatar: { ...avatar, hairstyle: style.id as CharacterAvatar['hairstyle'] },
                        },
                      });
                      if (ok) {
                        onUpdateStats({ happiness: 18 });
                        showActionBanner(`💇 New 3D Hairstyle: ${style.name} (-${formatNaira(style.priceNGN)})!`);
                        triggerSound?.('success');
                      }
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                      avatar.hairstyle === style.id
                        ? 'bg-emerald-950/40 border-emerald-500'
                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{style.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{style.desc}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold shrink-0">
                      {avatar.hairstyle === style.id ? 'Active' : owned ? 'Style' : formatNaira(style.priceNGN)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 7. BANK TELLER & FX MODAL */}
      {activeModal === 'bank' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-black text-white">{location.name} — Teller Counter</h3>
                  <p className="text-[10px] font-mono text-emerald-400">
                    Acct: {userProfile.walletAccountNumber || 'N/A'} · @{userProfile.username}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[10px] text-zinc-400 block">NGN Balance</span>
                <span className="font-mono font-black text-emerald-400">{formatNaira(userProfile.bankNaira || 0)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[10px] text-zinc-400 block">CAD Balance</span>
                <span className="font-mono font-black text-sky-400">${(userProfile.bankCAD || 0).toLocaleString()} CAD</span>
              </div>
            </div>

            {/* P2P Transfer */}
            <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2.5">
              <div className="text-xs font-black text-white">Send Funds (Username or 10-Digit NUBAN)</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={bankRecipient}
                  onChange={(e) => setBankRecipient(e.target.value)}
                  placeholder="@username or 30..."
                  className="col-span-2 px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                <select
                  value={bankCurrency}
                  onChange={(e) => setBankCurrency(e.target.value as 'NGN' | 'CAD')}
                  className="px-2 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                >
                  <option value="NGN">NGN (₦)</option>
                  <option value="CAD">CAD ($)</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={bankAmount}
                  onChange={(e) => setBankAmount(e.target.value)}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white font-mono"
                />
                <button
                  type="button"
                  disabled={isBankBusy}
                  onClick={async () => {
                    const amt = Number(bankAmount);
                    if (!bankRecipient.trim() || !amt || amt <= 0) {
                      onShowToast('Enter valid recipient and positive amount.');
                      return;
                    }
                    setIsBankBusy(true);
                    const res = await executeServerTransfer({
                      senderUsername: userProfile.username,
                      recipientIdentifier: bankRecipient.trim(),
                      amount: amt,
                      currency: bankCurrency,
                      note: `Counter transfer at ${location.name}`,
                    });
                    setIsBankBusy(false);
                    if (res.success && res.senderProfile) {
                      onUpdateUserProfile?.({
                        ...userProfile,
                        bankNaira: res.senderProfile.bankNaira,
                        bankCAD: res.senderProfile.bankCAD,
                        receipts: res.senderProfile.receipts || userProfile.receipts,
                      });
                      setBankRecipient('');
                      showActionBanner(res.message || 'Transfer successful!');
                      triggerSound?.('success');
                    } else {
                      onShowToast(res.error || 'Transfer failed');
                      triggerSound?.('alert');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </div>

            {/* FX Exchange */}
            <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2.5">
              <div className="text-xs font-black text-white flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                <span>FX Desk (1 CAD ≈ ₦{ECONOMY_CONFIG.cadToNgnRate})</span>
              </div>
              <div className="flex gap-2">
                <select
                  value={fxDirection}
                  onChange={(e) => setFxDirection(e.target.value as 'NGN_TO_CAD' | 'CAD_TO_NGN')}
                  className="px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                >
                  <option value="NGN_TO_CAD">NGN → CAD</option>
                  <option value="CAD_TO_NGN">CAD → NGN</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={fxAmount}
                  onChange={(e) => setFxAmount(e.target.value)}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white font-mono"
                />
                <button
                  type="button"
                  disabled={isBankBusy}
                  onClick={async () => {
                    const amt = Number(fxAmount);
                    if (!amt || amt <= 0) return;
                    setIsBankBusy(true);
                    const res = await executeServerFxExchange({
                      direction: fxDirection,
                      amount: amt,
                    });
                    setIsBankBusy(false);
                    if (res.success && res.account) {
                      onUpdateUserProfile?.({
                        ...userProfile,
                        bankNaira: res.account.bankNaira,
                        bankCAD: res.account.bankCAD,
                        receipts: res.account.receipts,
                      });
                      showActionBanner(res.message || 'FX exchange completed!');
                      triggerSound?.('success');
                    } else {
                      onShowToast(res.error || 'FX failed');
                      triggerSound?.('alert');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  Convert
                </button>
              </div>
            </div>

            {onOpenPhoneApp && (
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onOpenPhoneApp('bank');
                }}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Open Full Bank App & Ledger History
              </button>
            )}
          </div>
        </div>
      )}

      {/* 8. HOTEL FRONT DESK RECEPTION & GUEST CHECK-IN MODAL */}
      {activeModal === 'hotel_reception' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-400 shrink-0" />
                  <h3 className="text-base font-black text-white">
                    {hotelListing?.name || location.name} — Front Desk Reception
                  </h3>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Managed by <span className="text-amber-300 font-semibold">NPC Hotel Management</span> · {hotelListing?.starRating || 4}★ Hospitality · Owned & operated by Naija Life Hotels
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {hotelListing && (
              <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-300 font-semibold flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400" />
                    {hotelListing.address}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-300">
                    Check-In {hotelListing.checkInTime} · Check-Out {hotelListing.checkOutTime}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">{describeCancellationPolicy(hotelListing.cancellationPolicy)}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {hotelListing.facilities.map((fac) => (
                    <span
                      key={fac}
                      className="px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-[10px] text-zinc-300"
                    >
                      {HOTEL_FACILITY_LABELS[fac]?.emoji} {HOTEL_FACILITY_LABELS[fac]?.label || fac}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {isHotelLoading ? (
              <div className="p-6 text-center text-xs text-zinc-400">Checking guest ledger at front desk...</div>
            ) : (
              <div className="space-y-3">
                {/* Active Checked-In Suite */}
                {activeCheckedInBooking && (
                  <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-500/45 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-emerald-300">Active Keycard</span>
                        <h4 className="text-sm font-black text-white">
                          Room {activeCheckedInBooking.roomNumber} · {ROOM_TYPE_META[activeCheckedInBooking.roomType]?.label || activeCheckedInBooking.roomLabel}
                        </h4>
                        <p className="text-[11px] text-zinc-300 mt-0.5">
                          {formatReadableHotelDate(activeCheckedInBooking.checkInDate)} →{' '}
                          {formatReadableHotelDate(activeCheckedInBooking.checkOutDate)} ({activeCheckedInBooking.nights} nights)
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black uppercase">
                        Checked In
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          setHotelZone('room');
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
                      >
                        Take Elevator to Room {activeCheckedInBooking.roomNumber}
                      </button>
                      <button
                        type="button"
                        disabled={isHotelBusy}
                        onClick={() => handleCheckOutBooking(activeCheckedInBooking)}
                        className="py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isHotelBusy ? 'Processing...' : 'Check Out'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Upcoming Reservations Ready for Check-In */}
                {upcomingHotelBookings.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-black text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Your Reservations Here ({upcomingHotelBookings.length})</span>
                    </div>
                    {upcomingHotelBookings.map((bk) => {
                      const todayIso = getGameTodayIsoDate();
                      const canCheckInNow = todayIso >= bk.checkInDate && todayIso < bk.checkOutDate;
                      return (
                        <div
                          key={bk.bookingId}
                          className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-black text-white">
                              Room {bk.roomNumber} — {bk.roomLabel}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Check-in {formatReadableHotelDate(bk.checkInDate)} · Check-out{' '}
                              {formatReadableHotelDate(bk.checkOutDate)} ({bk.nights} night{bk.nights > 1 ? 's' : ''})
                            </div>
                            {!canCheckInNow && (
                              <div className="text-[10px] text-amber-400 mt-0.5">
                                {todayIso < bk.checkInDate
                                  ? `Keycard activates on ${formatReadableHotelDate(bk.checkInDate)}`
                                  : 'Reservation window ended'}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isHotelBusy || !canCheckInNow}
                            onClick={() => handleCheckInBooking(bk)}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 text-xs font-black cursor-pointer shrink-0"
                          >
                            {isHotelBusy ? 'Checking In...' : canCheckInNow ? 'Check In Now' : 'Scheduled'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!activeCheckedInBooking && upcomingHotelBookings.length === 0 && (
                  <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 text-center space-y-2.5">
                    <p className="text-xs text-zinc-300">
                      Welcome to <span className="font-bold text-white">{hotelListing?.name || location.name}</span>. You have no active room reservation here yet.
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Book a room from the <span className="text-amber-300 font-semibold">Hotels</span> app on your phone using your Bank balance, then check in here for room access!
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {onOpenPhoneApp && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onOpenPhoneApp('hotels');
                      }}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer"
                    >
                      Open Hotels App (Browse & Book Rooms)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setHotelZone('facilities');
                    }}
                    className="py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
                  >
                    Visit Pool, Restaurant & Spa
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 9. AIRPORT TICKET COUNTER & FLIGHT CHECK-IN MODAL */}
      {activeModal === 'airport_desk' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-sky-400 shrink-0" />
                  <h3 className="text-base font-black text-white">
                    {location.name} — Airline Check-In & Ticket Counter
                  </h3>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Search citizen-owned airlines, purchase tickets, or check in before Security Screening.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isAirportLoading ? (
              <div className="p-6 text-center text-xs text-zinc-400">Loading passenger manifest...</div>
            ) : activeDepartureTickets.length > 0 ? (
              <div className="space-y-2.5">
                <div className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Your Active Flight Tickets ({activeDepartureTickets.length})</span>
                </div>
                {activeDepartureTickets.map((tk) => (
                  <div
                    key={tk.id}
                    className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-black text-white flex items-center gap-2">
                        <span>{tk.airlineName} · {tk.flightNumber}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px]">
                          {tk.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {tk.originIata} → {tk.destinationIata} · Seat {tk.seatNumber} ({tk.cabinClass})
                      </div>
                      <div className="text-[10px] font-mono text-amber-300 mt-0.5">
                        Pass Code: {tk.ticketCode}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {tk.status === 'BOOKED' && (
                        <button
                          type="button"
                          disabled={isAirportBusy}
                          onClick={async () => {
                            const ok = await handleAdvanceFlightStage(tk, 'CHECKED_IN');
                            if (ok) {
                              showActionBanner(
                                `🎫 Checked in for ${tk.flightNumber} (Seat ${tk.seatNumber})! Walk through Security Arch next.`
                              );
                              triggerSound?.('success');
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50"
                        >
                          {isAirportBusy ? 'Checking In...' : 'Check In Now'}
                        </button>
                      )}
                      {tk.status === 'CHECKED_IN' && (
                        <button
                          type="button"
                          disabled={isAirportBusy}
                          onClick={async () => {
                            const ok = await handleAdvanceFlightStage(tk, 'SECURITY_CLEARED');
                            if (ok) {
                              showActionBanner(`🛡️ Cleared Security for ${tk.flightNumber}! Head to Gate A1.`);
                              triggerSound?.('success');
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50"
                        >
                          Clear Security
                        </button>
                      )}
                      {tk.status === 'SECURITY_CLEARED' && (
                        <button
                          type="button"
                          disabled={isAirportBusy}
                          onClick={() => handleBoardFlightFromGate(tk)}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50"
                        >
                          Board Aircraft
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="border-t border-zinc-800 pt-3">
              <div className="text-xs font-black uppercase tracking-wider text-zinc-300 mb-2">
                Book Citizen Airline Tickets
              </div>
              <div className="h-[430px] rounded-2xl overflow-hidden border border-zinc-800">
                <PlayerFlightBookingApp
                  userProfile={userProfile}
                  currentStateId={currentStateId || 'lagos'}
                  moneyNGN={(userProfile?.cashNaira || 0) + (userProfile?.bankNaira || 0)}
                  moneyCAD={userProfile?.bankCAD || 0}
                  hasCanadaVisa={Boolean(
                    userProfile?.immigrationStatus === 'CANADA_VISA_APPROVED' ||
                      userProfile?.immigrationStatus === 'CANADA_RESIDENT' ||
                      userProfile?.isOwner
                  )}
                  onUpdateUserProfile={(updated) => {
                    onUpdateUserProfile?.(updated);
                    void refreshAirportState();
                  }}
                  onBoardFlight={({ destState, airlineName, aircraftModel, fareAlreadyPaid, booking }) => {
                    setActiveModal(null);
                    if (booking) {
                      void refreshAirportState();
                    }
                    onBoardAirlineFlight?.({
                      destStateId: destState?.id || String(destState),
                      airlineName,
                      aircraftModel,
                      fareAlreadyPaid,
                    });
                  }}
                  onOpenMyAirline={() => {
                    setActiveModal(null);
                    onOpenPhoneApp?.('my_airline');
                  }}
                  onShowToast={onShowToast}
                  triggerSound={triggerSound}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. AIRPORT GATE A1 DEPARTURES & BOARDING MODAL */}
      {activeModal === 'airport_gate' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Plane className="w-5 h-5 text-emerald-400 shrink-0" />
                  <h3 className="text-base font-black text-white">
                    {location.name} — Gate A1 & Departures Board
                  </h3>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Scan your boarding pass at Gate A1 to board player-operated scheduled flights.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isAirportLoading ? (
              <div className="p-6 text-center text-xs text-zinc-400">Syncing live gate departures...</div>
            ) : (
              <div className="space-y-4">
                {/* Ready Boarding Passes */}
                {activeDepartureTickets.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Your Boarding Passes</span>
                    </div>
                    {activeDepartureTickets.map((tk) => (
                      <div
                        key={tk.id}
                        className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-black text-white">
                            {tk.airlineName} · {tk.flightNumber} ({tk.originIata} → {tk.destinationIata})
                          </div>
                          <div className="text-[11px] text-zinc-300 mt-0.5">
                            {tk.originAirportName} → {tk.destinationAirportName} · Seat {tk.seatNumber} · Pass {tk.ticketCode}
                          </div>
                          <div className="text-[10px] font-mono text-amber-300 mt-0.5">
                            Status: {tk.status.replace('_', ' ')}
                          </div>
                        </div>
                        {tk.status === 'SECURITY_CLEARED' ? (
                          <button
                            type="button"
                            disabled={isAirportBusy}
                            onClick={() => handleBoardFlightFromGate(tk)}
                            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {isAirportBusy ? 'Boarding...' : 'Board Aircraft Now'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isAirportBusy}
                            onClick={async () => {
                              const next = tk.status === 'BOOKED' ? 'CHECKED_IN' : 'SECURITY_CLEARED';
                              const ok = await handleAdvanceFlightStage(tk, next);
                              if (ok) {
                                showActionBanner(
                                  next === 'CHECKED_IN'
                                    ? `🎫 Checked in (${tk.flightNumber}). Tap again to clear security.`
                                    : `🛡️ Security cleared! Ready to board ${tk.flightNumber}.`
                                );
                                triggerSound?.('success');
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {tk.status === 'BOOKED' ? '1. Check In' : '2. Clear Security'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-center space-y-2">
                    <Luggage className="w-6 h-6 text-zinc-500 mx-auto" />
                    <div className="text-xs font-bold text-zinc-200">No Boarding Passes in Wallet</div>
                    <p className="text-[11px] text-zinc-400">
                      Visit the Check-In & Ticket Counter inside this terminal to purchase a ticket on a citizen-owned airline.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveModal('airport_desk')}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black cursor-pointer"
                    >
                      Open Ticket Counter
                    </button>
                  </div>
                )}

                {/* Live Scheduled Citizen Flights */}
                <div className="space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-zinc-400">
                    Scheduled Citizen Airline Departures ({airportWorld?.flights.length || 0})
                  </div>
                  {(airportWorld?.flights || []).slice(0, 6).map((fl) => (
                    <div
                      key={fl.id}
                      className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">
                          {fl.airlineLogo} {fl.airlineName} · {fl.flightNumber}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {fl.originIata} → {fl.destinationIata} · {fl.aircraftModel}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-700 font-mono text-[10px] text-emerald-300">
                        {fl.status}
                      </span>
                    </div>
                  ))}
                  {(!airportWorld || airportWorld.flights.length === 0) && (
                    <div className="p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/80 text-[11px] text-zinc-400">
                      No citizen-owned airlines have scheduled departures yet. Open <span className="text-amber-300 font-semibold">My Airline</span> to launch your own carrier and schedule routes!
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
