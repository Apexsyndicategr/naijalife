/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Regional Hotel Catalog for Naija Life:
 * - Nigeria: >= 5 unique NPC-operated hotels across all 36 states + FCT Abuja (>= 185 hotels)
 * - Canada: >= 5 unique NPC-operated hotels across all 10 provinces + 3 territories (>= 65 hotels)
 *
 * IMPORTANT: Hotels are owned and operated strictly by NPCs/game management.
 * Players cannot purchase or own hotels.
 */

import {
  HotelCancellationPolicy,
  HotelCategory,
  HotelFacilityId,
  HotelListing,
  HotelRoomType,
  HotelRoomUnit,
  LocationPOI,
} from '../types/game';

export const HOTEL_FACILITY_LABELS: Record<
  HotelFacilityId,
  { label: string; short: string; emoji: string; description: string }
> = {
  wifi: { label: 'High-Speed Wi-Fi', short: 'Wi-Fi', emoji: '📶', description: 'Fibre connectivity throughout suites & lobby' },
  parking: { label: 'Valet & Secure Parking', short: 'Parking', emoji: '🅿️', description: 'Gated underground & courtyard parking' },
  restaurant: { label: 'Signature Restaurant', short: 'Dining', emoji: '🍽️', description: 'All-day local & continental dining' },
  bar: { label: 'Lounge & Cocktail Bar', short: 'Lounge', emoji: '🍸', description: 'Craft mocktails, chilled drinks & terrace seating' },
  pool: { label: 'Outdoor Swimming Pool', short: 'Pool', emoji: '🏊', description: 'Heated lap pool & sun loungers' },
  gym: { label: '24/7 Fitness Centre', short: 'Gym', emoji: '🏋️', description: 'Cardio studio & free weights' },
  spa: { label: 'Wellness Spa & Sauna', short: 'Spa', emoji: '🧖', description: 'Thermal hydrotherapy & deep relaxation treatments' },
  business_center: { label: 'Executive Business Hub', short: 'Business', emoji: '💼', description: 'Boardrooms & fibre workstations' },
  airport_shuttle: { label: 'Airport Chauffeur Shuttle', short: 'Shuttle', emoji: '🚐', description: 'Scheduled terminal pickup & drop-off' },
  room_service: { label: '24h Room Service', short: 'Room Svc', emoji: '🛎️', description: 'In-suite hot meals & refreshments' },
};

export const ROOM_TYPE_META: Record<
  HotelRoomType,
  { label: string; maxGuests: number; bedConfig: string; sizeSqm: number; ngnMult: number; cadMult: number; perks: string[] }
> = {
  standard: {
    label: 'Standard Room',
    maxGuests: 1,
    bedConfig: 'Queen Bed',
    sizeSqm: 24,
    ngnMult: 1.0,
    cadMult: 1.0,
    perks: ['En-suite rain shower', 'Smart LED TV', 'Writing desk'],
  },
  double: {
    label: 'Double Room',
    maxGuests: 2,
    bedConfig: '2 Double Beds',
    sizeSqm: 32,
    ngnMult: 1.35,
    cadMult: 1.28,
    perks: ['Twin luxury mattresses', 'Mini fridge & kettle', 'City view window'],
  },
  deluxe: {
    label: 'Deluxe Room',
    maxGuests: 2,
    bedConfig: 'King Bed',
    sizeSqm: 42,
    ngnMult: 1.85,
    cadMult: 1.65,
    perks: ['Plush seating corner', 'Espresso station', 'Balcony & complimentary breakfast'],
  },
  executive_suite: {
    label: 'Executive Suite',
    maxGuests: 3,
    bedConfig: 'King Bed + Living Lounge',
    sizeSqm: 64,
    ngnMult: 2.75,
    cadMult: 2.45,
    perks: ['Separate living room', 'Executive desk & club access', 'Soaking tub & late check-out'],
  },
  presidential_suite: {
    label: 'Presidential Suite',
    maxGuests: 4,
    bedConfig: 'Master King + Private Dining',
    sizeSqm: 118,
    ngnMult: 4.5,
    cadMult: 4.1,
    perks: ['Panoramic penthouse view', 'Private Butler desk & VIP spa credit', 'Complimentary minibar & chauffeur'],
  },
};

interface CompactHotelSeed {
  id: string;
  name: string;
  shortName: string;
  regionId: string;
  regionName: string;
  city: string;
  district: string;
  category: HotelCategory;
  starRating: 1 | 2 | 3 | 4 | 5;
  style: HotelListing['architecturalStyle'];
  description?: string;
  mapX?: number;
  mapY?: number;
  featured?: boolean;
}

const STYLE_PALETTES: Record<HotelListing['architecturalStyle'], { primary: string; accent: string }> = {
  urban_inn: { primary: '#334155', accent: '#f59e0b' },
  boutique_villa: { primary: '#78350f', accent: '#10b981' },
  glass_tower: { primary: '#0f172a', accent: '#38bdf8' },
  coastal_resort: { primary: '#064e3b', accent: '#fbbf24' },
  palace_crown: { primary: '#312e81', accent: '#f59e0b' },
  alpine_lodge: { primary: '#1e293b', accent: '#f97316' },
};

const CATEGORY_FACILITIES: Record<HotelCategory, HotelFacilityId[]> = {
  budget: ['wifi', 'parking', 'restaurant'],
  standard: ['wifi', 'parking', 'restaurant', 'bar', 'room_service'],
  business: ['wifi', 'parking', 'restaurant', 'bar', 'gym', 'business_center', 'airport_shuttle', 'room_service'],
  luxury: ['wifi', 'parking', 'restaurant', 'bar', 'pool', 'gym', 'spa', 'room_service'],
  five_star: ['wifi', 'parking', 'restaurant', 'bar', 'pool', 'gym', 'spa', 'business_center', 'airport_shuttle', 'room_service'],
};

const CATEGORY_CANCELLATION: Record<
  HotelCategory,
  { policy: HotelCancellationPolicy; summary: string }
> = {
  budget: {
    policy: 'FLEXIBLE_FREE',
    summary: 'Free cancellation (100% refund) before check-in day; 70% same-day refund.',
  },
  standard: {
    policy: 'FLEXIBLE_FREE',
    summary: 'Free cancellation (100% refund) up to check-in date.',
  },
  business: {
    policy: 'MODERATE_70',
    summary: '100% refund 2+ days before arrival; 70% refund within 48 hours of check-in.',
  },
  luxury: {
    policy: 'MODERATE_70',
    summary: '100% refund 2+ days prior; 70% refund inside 48 hours.',
  },
  five_star: {
    policy: 'STRICT_50',
    summary: '85% refund 2+ days prior; 50% refund on short-notice cancellations.',
  },
};

const CATEGORY_BASE_RATES: Record<HotelCategory, { ngn: number; cad: number; floors: number }> = {
  budget: { ngn: 22000, cad: 95, floors: 2 },
  standard: { ngn: 48000, cad: 165, floors: 3 },
  business: { ngn: 92000, cad: 255, floors: 4 },
  luxury: { ngn: 175000, cad: 390, floors: 5 },
  five_star: { ngn: 310000, cad: 620, floors: 6 },
};

const CATEGORY_ROOM_SLOTS: Record<HotelCategory, Array<{ num: string; floor: number; type: HotelRoomType }>> = {
  budget: [
    { num: '101', floor: 1, type: 'standard' },
    { num: '102', floor: 1, type: 'standard' },
    { num: '103', floor: 1, type: 'double' },
    { num: '201', floor: 2, type: 'double' },
    { num: '202', floor: 2, type: 'deluxe' },
  ],
  standard: [
    { num: '101', floor: 1, type: 'standard' },
    { num: '102', floor: 1, type: 'double' },
    { num: '201', floor: 2, type: 'double' },
    { num: '202', floor: 2, type: 'deluxe' },
    { num: '301', floor: 3, type: 'executive_suite' },
  ],
  business: [
    { num: '101', floor: 1, type: 'standard' },
    { num: '201', floor: 2, type: 'double' },
    { num: '202', floor: 2, type: 'deluxe' },
    { num: '301', floor: 3, type: 'executive_suite' },
    { num: '302', floor: 3, type: 'executive_suite' },
    { num: '401', floor: 4, type: 'presidential_suite' },
  ],
  luxury: [
    { num: '201', floor: 2, type: 'standard' },
    { num: '202', floor: 2, type: 'double' },
    { num: '301', floor: 3, type: 'deluxe' },
    { num: '302', floor: 3, type: 'deluxe' },
    { num: '401', floor: 4, type: 'executive_suite' },
    { num: '501', floor: 5, type: 'presidential_suite' },
  ],
  five_star: [
    { num: '201', floor: 2, type: 'standard' },
    { num: '202', floor: 2, type: 'double' },
    { num: '301', floor: 3, type: 'deluxe' },
    { num: '401', floor: 4, type: 'executive_suite' },
    { num: '402', floor: 4, type: 'executive_suite' },
    { num: '501', floor: 5, type: 'presidential_suite' },
  ],
};

// Safe non-overlapping 3D map coordinates for extra hotel plots per state
const SAFE_HOTEL_COORDS: Array<{ x: number; y: number }> = [
  { x: 66, y: 58 },
  { x: 76, y: 60 },
  { x: 84, y: 56 },
  { x: 62, y: 68 },
  { x: 84, y: 72 },
  { x: 40, y: 60 },
  { x: 54, y: 62 },
  { x: 68, y: 78 },
  { x: 82, y: 80 },
];

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildHotelRecord(
  seed: CompactHotelSeed,
  country: 'nigeria' | 'canada',
  slotIdx: number
): HotelListing {
  const palette = STYLE_PALETTES[seed.style];
  const base = CATEGORY_BASE_RATES[seed.category];
  const cancelInfo = CATEGORY_CANCELLATION[seed.category];
  const h = hashString(seed.id);
  const priceJitter = 0.92 + ((h % 18) / 100);
  const coord = SAFE_HOTEL_COORDS[slotIdx % SAFE_HOTEL_COORDS.length];

  const tierDescMap: Record<HotelCategory, string> = {
    budget: `Clean, air-conditioned rooms with 24/7 reception, standby power, and reliable hospitality in ${seed.district}, ${seed.city}.`,
    standard: `Comfortable modern boutique stay featuring freshly prepared regional dishes, serene rooms, and attentive NPC concierge staff in ${seed.city}.`,
    business: `Corporate-ready tower designed for executives and travelers, equipped with high-speed fibre, conference lounges, fitness gym, and express airport transfers.`,
    luxury: `Upscale sanctuary in ${seed.district} boasting curated fine dining, heated swimming pool terrace, wellness spa, and spacious designer suites.`,
    five_star: `Flagship landmark luxury property in ${seed.city} offering panoramic penthouses, signature gourmet dining, tranquil spa rituals, and white-glove concierge.`,
  };

  const rooms: HotelRoomUnit[] = CATEGORY_ROOM_SLOTS[seed.category].map((slot) => {
    const meta = ROOM_TYPE_META[slot.type];
    const ngnPrice = Math.round((base.ngn * meta.ngnMult * priceJitter) / 500) * 500;
    const cadPrice = Math.round((base.cad * meta.cadMult * priceJitter) / 5) * 5;
    return {
      roomId: `${seed.id}_rm_${slot.num}`,
      roomNumber: slot.num,
      roomType: slot.type,
      label: meta.label,
      floor: slot.floor,
      maxGuests: meta.maxGuests,
      bedConfig: meta.bedConfig,
      sizeSqm: meta.sizeSqm,
      pricePerNightNGN: ngnPrice,
      pricePerNightCAD: cadPrice,
      perks: meta.perks,
    };
  });

  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    country,
    regionId: seed.regionId,
    regionName: seed.regionName,
    city: seed.city,
    district: seed.district,
    address: `${12 + (h % 88)} ${seed.district} Boulevard, ${seed.city}, ${seed.regionName}`,
    currency: country === 'canada' ? 'CAD' : 'NGN',
    starRating: seed.starRating,
    category: seed.category,
    description: seed.description || tierDescMap[seed.category],
    architecturalStyle: seed.style,
    primaryColorHex: palette.primary,
    accentColorHex: palette.accent,
    floorsCount: base.floors,
    mapX: seed.mapX ?? coord.x,
    mapY: seed.mapY ?? coord.y,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    cancellationPolicy: cancelInfo.policy,
    cancellationSummary: cancelInfo.summary,
    facilities: CATEGORY_FACILITIES[seed.category],
    rooms,
    featured: seed.featured,
  };
}

// ============================================================================
// NIGERIA HOTELS (ALL 36 STATES + FCT ABUJA — 5 TO 6 HOTELS PER STATE)
// ============================================================================

const NIGERIA_STATE_BLUEPRINTS: Array<{
  id: string;
  name: string;
  city: string;
  hotels: Array<{
    id?: string;
    name: string;
    short: string;
    district: string;
    cat: HotelCategory;
    stars: 1 | 2 | 3 | 4 | 5;
    style: HotelListing['architecturalStyle'];
    mapX?: number;
    mapY?: number;
    featured?: boolean;
    desc?: string;
  }>;
}> = [
  {
    id: 'lagos',
    name: 'Lagos State',
    city: 'Lagos',
    hotels: [
      { id: 'htl_federal_palace', name: 'Federal Palace Hotel & Casino Victoria Island', short: 'Federal Palace', district: 'Victoria Island', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 68, mapY: 56, featured: true, desc: 'Historic 5-star colonial waterfront hotel, Atlantic terrace pool, casino lounge, and executive suites.' },
      { id: 'htl_the_george', name: 'The George Hotel Luxury Suites Ikoyi', short: 'The George', district: 'Ikoyi Waterfront', cat: 'luxury', stars: 4, style: 'boutique_villa', mapX: 88, mapY: 56, featured: true, desc: 'Boutique luxury sanctuary in serene Ikoyi with fine dining and private courtyard pool.' },
      { id: 'htl_eko_hotel', name: 'Eko Suites & Convention Centre', short: 'Eko Hotel', district: 'Victoria Island', cat: 'five_star', stars: 5, style: 'coastal_resort', mapX: 90, mapY: 72, featured: true, desc: 'Iconic oceanfront convention hotel hosting gala halls, infinity pools, and VIP residences.' },
      { id: 'htl_radisson', name: 'Radisson Blu Anchorage Hotel', short: 'Radisson Blu', district: 'Ozumba Mbadiwe', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 74, mapY: 82, desc: 'Lagoon-front hotel featuring wooden jetty deck, infinity pool, and waterfront grill.' },
      { id: 'htl_continental', name: 'Lagos Continental Skyscraper Hotel', short: 'Lagos Continental', district: 'Kofo Abayomi VI', cat: 'five_star', stars: 5, style: 'glass_tower', mapX: 82, mapY: 82, featured: true, desc: 'Towering glass landmark overlooking Lagos Island with panoramic sky bar and executive spa.' },
      { id: 'htl_oriental', name: 'Oriental Luxury Waterfront Hotel', short: 'Oriental Hotel', district: 'Lekki Expressway', cat: 'business', stars: 4, style: 'glass_tower', mapX: 90, mapY: 82, desc: 'Grand Lekki-VI corporate tower renowned for Asian fine dining and harbour terrace views.' },
      { id: 'lag_ikeja_inn', name: 'Alade Boutique Inn Ikeja', short: 'Alade Inn', district: 'Ikeja Allen', cat: 'budget', stars: 2, style: 'urban_inn', mapX: 44, mapY: 58, desc: 'Affordable clean commuter rooms minutes from Computer Village and Ikeja Mall.' },
    ],
  },
  {
    id: 'fct',
    name: 'FCT Abuja',
    city: 'Abuja',
    hotels: [
      { id: 'abj_hilton', name: 'Transcorp Hilton 5-Star Hotel Maitama', short: 'Transcorp Hilton', district: 'Maitama Diplomatic', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 68, mapY: 56, featured: true, desc: 'Flagship diplomatic 5-star landmark in central Maitama with international buffets and executive pool.' },
      { id: 'abj_fraser', name: 'Fraser Suites Diplomatic Central', short: 'Fraser Suites', district: 'Central Area', cat: 'luxury', stars: 4, style: 'boutique_villa', mapX: 88, mapY: 56, featured: true, desc: 'Gold-standard serviced residences with tranquil courtyard pool and executive meeting lounge.' },
      { name: 'Abuja Continental Sheraton Tower', short: 'Abuja Continental', district: 'Wuse Zone 4', cat: 'business', stars: 4, style: 'glass_tower', mapX: 78, mapY: 64 },
      { name: 'Summerset Continental Hotel Maitama', short: 'Summerset Maitama', district: 'Maitama', cat: 'standard', stars: 3, style: 'boutique_villa', mapX: 62, mapY: 66 },
      { name: 'Jabi Lakefront Boutique Lodge', short: 'Jabi Lodge', district: 'Jabi Promenade', cat: 'budget', stars: 2, style: 'urban_inn', mapX: 34, mapY: 54 },
    ],
  },
  {
    id: 'abia',
    name: 'Abia State',
    city: 'Umuahia & Aba',
    hotels: [
      { id: 'abi_abi_htl', name: 'Enyimba International Hotel Aba', short: 'Enyimba Hotel', district: 'GRA Aba', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 70, mapY: 58, featured: true },
      { name: 'Abia Golden Guinea Towers Umuahia', short: 'Golden Guinea', district: 'Government Station', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Aba Meridian Suites & Conference', short: 'Meridian Aba', district: 'Brass Street', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Umuahia Villa Royale Hotel', short: 'Villa Royale', district: 'World Bank Layout', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Ariaria Merchants Express Inn', short: 'Ariaria Inn', district: 'Faulks Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'adamawa',
    name: 'Adamawa State',
    city: 'Yola',
    hotels: [
      { id: 'ada_ada_htl', name: 'Aun Hotel & Conference Centre Yola', short: 'Aun Conference', district: 'Lamido Zubairu Way', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Madugu Rockview Hotel Jimeta', short: 'Madugu Rockview', district: 'Karewa GRA', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Jokems Airport View Hotel Yola', short: 'Jokems Yola', district: 'Doubeli Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Benue Valley Savannah Lodge', short: 'Savannah Lodge', district: 'Jimeta', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Bekaji Budget Guest Inn', short: 'Bekaji Inn', district: 'Bekaji Estate', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'akwa_ibom',
    name: 'Akwa Ibom State',
    city: 'Uyo',
    hotels: [
      { id: 'akw_akw_htl', name: 'Ibom Icon Hotel & Golf Resort', short: 'Ibom Icon Resort', district: 'Nwaniba Waterfront', cat: 'five_star', stars: 5, style: 'coastal_resort', mapX: 72, mapY: 56, featured: true },
      { name: 'Four Points by Sheraton Ikot Ekpene', short: 'Four Points', district: 'Ikot Ekpene', cat: 'luxury', stars: 4, style: 'glass_tower' },
      { name: 'Ewet Luxury Tropicana Suites', short: 'Ewet Suites', district: 'Ewet Housing', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Monty Suites & Lounge Uyo', short: 'Monty Suites', district: 'Shelter Afrique', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Abak Road Transit Guest Inn', short: 'Abak Guest Inn', district: 'Uyo Plaza', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'anambra',
    name: 'Anambra State',
    city: 'Awka & Onitsha',
    hotels: [
      { id: 'ana_ana_htl', name: 'Golden Tulip Agulu Lake Resort', short: 'Agulu Lake Resort', district: 'Agulu Lake', cat: 'five_star', stars: 5, style: 'coastal_resort', mapX: 72, mapY: 56, featured: true },
      { name: 'Finotel Classique Hotel Awka', short: 'Finotel Awka', district: 'Agu Awka', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Dolly Hills Hotels Onitsha', short: 'Dolly Hills', district: 'GRA Onitsha', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Crunches Executive Suites Nnewi', short: 'Crunches Suites', district: 'Nnewi Core', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Main Market Merchants Lodge', short: 'Onitsha Inn', district: 'Nkpor Junction', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'bauchi',
    name: 'Bauchi State',
    city: 'Bauchi',
    hotels: [
      { id: 'bau_bau_htl', name: 'Wikki Camp & Yankari Safari Resort', short: 'Yankari Resort', district: 'Yankari Reserve', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 70, mapY: 58 },
      { name: 'Zaranda Grand Hotel Bauchi', short: 'Zaranda Hotel', district: 'GRA Bauchi', cat: 'business', stars: 4, style: 'palace_crown' },
      { name: 'Destination Royale Hotel Bauchi', short: 'Destination Bauchi', district: 'Dass Road', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Chartwell Pearl Hotel Bauchi', short: 'Chartwell Pearl', district: 'Wunti Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Gubi Savannah Express Inn', short: 'Gubi Inn', district: 'Gubi Valley', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'bayelsa',
    name: 'Bayelsa State',
    city: 'Yenagoa',
    hotels: [
      { id: 'bay_bay_htl', name: 'Aridolf Resort Wellness & Spa Yenagoa', short: 'Aridolf Resort', district: 'Okaka Layout', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 70, mapY: 58 },
      { name: 'Castle Hotel & Ox-Bow Suites', short: 'Castle Yenagoa', district: 'Ox-Bow Lake', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Tombia Creek Executive Hotel', short: 'Tombia Executive', district: 'Tombia Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Matho Crystal Hotel Yenagoa', short: 'Matho Crystal', district: 'Opolo Express', cat: 'standard', stars: 3, style: 'glass_tower' },
      { name: 'Swali Creekside Lodge', short: 'Swali Lodge', district: 'Swali Waterfront', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'benue',
    name: 'Benue State',
    city: 'Makurdi',
    hotels: [
      { id: 'ben_ben_htl', name: 'Benue Metropolitan Hotel Makurdi', short: 'Benue Metro', district: 'Old GRA Makurdi', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Hampton Mews Luxury Hotel', short: 'Hampton Mews', district: 'Judges Quarters', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Smile View Hotel Extension Makurdi', short: 'Smile View', district: 'High Level', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Makurdi Riverbank Suites', short: 'Riverbank Suites', district: 'River Benue Bank', cat: 'standard', stars: 3, style: 'coastal_resort' },
      { name: 'Wurukum Transit Rest Inn', short: 'Wurukum Inn', district: 'Wurukum', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'borno',
    name: 'Borno State',
    city: 'Maiduguri',
    hotels: [
      { id: 'bor_bor_htl', name: 'Dujima International Hotel Maiduguri', short: 'Dujima Hotel', district: 'Kashim Ibrahim Way', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Borno Oasis Conference Suites', short: 'Borno Oasis', district: 'GRA Maiduguri', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Forshams Hotel & Gardens', short: 'Forshams Hotel', district: 'Pompomari', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Chad Basin Horizon Hotel', short: 'Chad Horizon', district: 'Bama Road', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Monday Market Express Inn', short: 'Sahel Rest Inn', district: 'Post Office', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'cross_river',
    name: 'Cross River State',
    city: 'Calabar',
    hotels: [
      { id: 'cro_cro_htl', name: 'Transcorp Hotels Calabar & Marina', short: 'Transcorp Calabar', district: 'Marian Road', cat: 'five_star', stars: 5, style: 'coastal_resort', mapX: 72, mapY: 56, featured: true },
      { name: 'Obudu Mountain Cloudtop Resort', short: 'Obudu Resort', district: 'Obudu Plateau', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Channel View Hotels Calabar', short: 'Channel View', district: 'MCC Road', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Tinapa Lakeside Convention Hotel', short: 'Tinapa Lakeside', district: 'Tinapa Zone', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Watt Market Heritage Inn', short: 'Watt Heritage Inn', district: 'Calabar South', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'delta',
    name: 'Delta State',
    city: 'Asaba & Warri',
    hotels: [
      { id: 'del_del_htl', name: 'Bon Hotel Hyatti Warri Waterfront', short: 'Bon Hotel Warri', district: 'GRA Warri', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 72, mapY: 56 },
      { name: 'Best Western Plus Elomaz Asaba', short: 'Elomaz Asaba', district: 'Core Area Asaba', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Protea Hotel Delta Asaba', short: 'Protea Asaba', district: 'Okpanam Road', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Wellington Hotel Effurun Warri', short: 'Wellington Effurun', district: 'Effurun', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'River Niger Bridge Transit Inn', short: 'Asaba Transit Inn', district: 'Nnebisi Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'ebonyi',
    name: 'Ebonyi State',
    city: 'Abakaliki',
    hotels: [
      { id: 'ebo_ebo_htl', name: 'Grace Court Hotel & Suites Abakaliki', short: 'Grace Court', district: 'Centenary City', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Osborn La Palm Royal Resort', short: 'Osborn La Palm', district: 'Kpirikpiri GRA', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Salt City Grand Suites', short: 'Salt City', district: 'Ezza Road', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Afikpo Rockview Lodge', short: 'Afikpo Lodge', district: 'Afikpo Axis', cat: 'standard', stars: 3, style: 'alpine_lodge' },
      { name: 'Rice Mill Crossroads Inn', short: 'Rice Mill Inn', district: 'Waterworks', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'edo',
    name: 'Edo State',
    city: 'Benin City',
    hotels: [
      { id: 'edo_edo_htl', name: 'Protea Hotel Select Emotan Benin', short: 'Protea Emotan', district: 'GRA Benin City', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 72, mapY: 56, featured: true },
      { name: 'Royal Marble Hotel GRA Benin', short: 'Royal Marble', district: 'Golf Course Rd', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Prestige Hotel & Suites Benin', short: 'Prestige Benin', district: 'Airport Road', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Randekhi Royal Hotel', short: 'Randekhi Royal', district: 'Oredo Core', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Ring Road Bronze Inn', short: 'Bronze Inn', district: 'King Square', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'ekiti',
    name: 'Ekiti State',
    city: 'Ado-Ekiti',
    hotels: [
      { id: 'eki_eki_htl', name: 'Ikogosi Warm Springs Eco Resort', short: 'Ikogosi Resort', district: 'Ikogosi Springs', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 70, mapY: 58 },
      { name: 'Delight Hotel & Suites Ado-Ekiti', short: 'Delight Hotel', district: 'GRA Ado-Ekiti', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Pathfinder Premier Hotel', short: 'Pathfinder', district: 'Iworoko Road', cat: 'standard', stars: 3, style: 'glass_tower' },
      { name: 'Fajuyi Heritage Manor Hotel', short: 'Fajuyi Manor', district: 'Fajuyi Park', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Ajilosun Hills Budget Inn', short: 'Ajilosun Inn', district: 'Ajilosun', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'enugu',
    name: 'Enugu State',
    city: 'Enugu',
    hotels: [
      { id: 'enu_enu_htl', name: 'Golden Royale Hotel Independence Layout', short: 'Golden Royale', district: 'Independence Layout', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 72, mapY: 56, featured: true },
      { name: 'Nike Lake Resort Enugu', short: 'Nike Lake Resort', district: 'Abakpa Nike', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'Bon Hotel Platinum Roban Enugu', short: 'Bon Platinum', district: 'GRA Enugu', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Maxbe Continental Hotel New Haven', short: 'Maxbe Hotel', district: 'New Haven', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Coal City Travelers Inn', short: 'Coal City Inn', district: 'Ogui Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'gombe',
    name: 'Gombe State',
    city: 'Gombe',
    hotels: [
      { id: 'gom_gom_htl', name: 'Gombe Jewel International Hotel', short: 'Gombe Jewel', district: 'GRA Gombe', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Custodian Suites & Spa Gombe', short: 'Custodian Suites', district: 'Tudun Wada', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Savannah Hilltop Hotel Gombe', short: 'Savannah Hilltop', district: 'Pantami Axis', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Biu Road Garden Lodge', short: 'Biu Lodge', district: 'Jeka Da Fari', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kaltungo Gateway Budget Inn', short: 'Kaltungo Inn', district: 'Biu Bypass', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'imo',
    name: 'Imo State',
    city: 'Owerri',
    hotels: [
      { id: 'imo_concorde', name: 'Imo Concorde Hotel & Casino', short: 'Concorde Hotel', district: 'New Owerri', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 68, mapY: 56, featured: true },
      { id: 'imo_landmark_htl', name: 'Landmark International Hotel Owerri', short: 'Landmark Hotel', district: 'Port Harcourt Rd', cat: 'luxury', stars: 4, style: 'glass_tower', mapX: 88, mapY: 56 },
      { id: 'imo_oguta_resort', name: 'Oguta Lake Motel & Golf Resort', short: 'Oguta Resort', district: 'Oguta Lakefront', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 90, mapY: 72 },
      { name: 'Full Moon Hotel & Lounge Ikenegbu', short: 'Full Moon', district: 'Ikenegbu Layout', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Aladinma Classic Budget Inn', short: 'Aladinma Inn', district: 'Aladinma Estate', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'jigawa',
    name: 'Jigawa State',
    city: 'Dutse',
    hotels: [
      { id: 'jig_jig_htl', name: 'Three Star Luxury Hotel Dutse', short: 'Three Star Dutse', district: 'GRA Dutse', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Jigawa Royal Palace Suites', short: 'Jigawa Royal', district: 'Dutse Rock Core', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Hadejia Riverview Hotel', short: 'Hadejia Riverview', district: 'Kiyawa Road', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kazaure Emirate Guest Lodge', short: 'Kazaure Lodge', district: 'Takur Estate', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Dutse Savannah Budget Inn', short: 'Dutse Inn', district: 'Gida Dubu', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'kaduna',
    name: 'Kaduna State',
    city: 'Kaduna & Zaria',
    hotels: [
      { id: 'kad_kad_htl', name: 'Asaa Pyramid Hotel Kaduna', short: 'Asaa Pyramid', district: 'Independence Way', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 72, mapY: 56, featured: true },
      { name: 'Hamdala Royal Hotel Kaduna', short: 'Hamdala Hotel', district: 'Waff Road', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Fifth Chukker Polo & Country Resort', short: 'Fifth Chukker', district: 'Maraban Jos', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'Barnawa Continental Business Suites', short: 'Barnawa Suites', district: 'Barnawa GRA', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Kawo Transit & Station Inn', short: 'Kawo Inn', district: 'Kawo Junction', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'kano',
    name: 'Kano State',
    city: 'Kano',
    hotels: [
      { id: 'kan_tahir_palace', name: 'Tahir Guest Palace 5-Star Hotel', short: 'Tahir Palace', district: 'Nassarawa GRA', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 68, mapY: 56, featured: true },
      { name: 'Bristol Palace Hotel Kano', short: 'Bristol Palace', district: 'Guda Abdullahi Rd', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Central Hotel Bompai Towers', short: 'Central Bompai', district: 'Bompai', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Dala Heritage Boutique Suites', short: 'Dala Suites', district: 'Dala Hill', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Sabon Gari Merchants Rest Inn', short: 'Sabon Gari Inn', district: 'Fagge', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'katsina',
    name: 'Katsina State',
    city: 'Katsina',
    hotels: [
      { id: 'kat_kat_htl', name: 'Liyafa Palace Hotel Katsina', short: 'Liyafa Palace', district: 'GRA Katsina', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Fadama View Executive Hotel', short: 'Fadama View', district: 'IBB Way', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Katsina Grand Heritage Suites', short: 'Grand Heritage', district: 'Kofar Kaura', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Daura Royal Court Lodge', short: 'Daura Court', district: 'Batagarawa', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kofar Marusa Gate Inn', short: 'Kofar Inn', district: 'Kofar Marusa', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'kebbi',
    name: 'Kebbi State',
    city: 'Birnin Kebbi',
    hotels: [
      { id: 'keb_keb_htl', name: 'Saffar Guest Inn & Luxury Suites', short: 'Saffar Suites', district: 'GRA Birnin Kebbi', cat: 'luxury', stars: 4, style: 'boutique_villa', mapX: 70, mapY: 58 },
      { name: 'Shukura Coral Hotel Birnin Kebbi', short: 'Shukura Coral', district: 'Emir Haruna Rd', cat: 'business', stars: 4, style: 'palace_crown' },
      { name: 'Argungu River Fishing Resort', short: 'Argungu Resort', district: 'Argungu Waterfront', cat: 'standard', stars: 3, style: 'coastal_resort' },
      { name: 'Haliru Royal Plaza Hotel', short: 'Haliru Plaza', district: 'Murtala Way', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kalgo Crossroads Budget Inn', short: 'Kalgo Inn', district: 'Kalgo Axis', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'kogi',
    name: 'Kogi State',
    city: 'Lokoja',
    hotels: [
      { id: 'kog_kog_htl', name: 'Confluence Beach Hotel Lokoja', short: 'Confluence Hotel', district: 'River Niger Bank', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 72, mapY: 58 },
      { name: 'Reverton Grand Hotel & Towers', short: 'Reverton Lokoja', district: 'GRA Lokoja', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Mount Patti Summit Lodge', short: 'Patti Summit', district: 'Patti Ridge', cat: 'standard', stars: 3, style: 'alpine_lodge' },
      { name: 'Ganaja Bridge Business Suites', short: 'Ganaja Suites', district: 'Ganaja Junction', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Nataco Travelers Express Inn', short: 'Nataco Inn', district: 'Felele', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'kwara',
    name: 'Kwara State',
    city: 'Ilorin',
    hotels: [
      { id: 'kwa_kwa_htl', name: 'Princess Luxury Hotels Ilorin', short: 'Princess Hotels', district: 'GRA Ilorin', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 72, mapY: 56 },
      { name: 'Bovinas View Hotels & Spa', short: 'Bovinas Ilorin', district: 'New Yidi Rd', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Kwara Hotel Presidential Wing', short: 'Kwara Hotel', district: 'Ahmadu Bello Way', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Tanke Academic Suites', short: 'Tanke Suites', district: 'Tanke Road', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Post Office Transit Inn', short: 'Ilorin Inn', district: 'Fate Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'nasarawa',
    name: 'Nasarawa State',
    city: 'Lafia & Keffi',
    hotels: [
      { id: 'nas_nas_htl', name: 'Ta’al Conference Hotel Lafia', short: 'Ta’al Hotel', district: 'GRA Lafia', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Kina Crystal Hotel Keffi', short: 'Kina Keffi', district: 'Keffi Corridor', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Akwanga Hills Green Resort', short: 'Akwanga Resort', district: 'Akwanga Ridge', cat: 'standard', stars: 3, style: 'alpine_lodge' },
      { name: 'Karu Metro Executive Suites', short: 'Karu Metro', district: 'Karu Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Mararaba Junction Budget Inn', short: 'Mararaba Inn', district: 'Mararaba', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'niger',
    name: 'Niger State',
    city: 'Minna',
    hotels: [
      { id: 'nig_nig_htl', name: 'Hydro Hotels & Gurara Falls Lodge', short: 'Hydro Hotel', district: 'GRA Minna', cat: 'luxury', stars: 4, style: 'coastal_resort', mapX: 72, mapY: 58 },
      { name: 'Haske Luxury Hotel & Suites Minna', short: 'Haske Suites', district: 'David Mark Rd', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Shiroro Lakeside Executive Hotel', short: 'Shiroro Hotel', district: 'Shiroro Basin', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Suleja Rock Gateway Suites', short: 'Suleja Suites', district: 'Suleja', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kpakungu Travelers Budget Inn', short: 'Kpakungu Inn', district: 'Bosso Axis', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'ogun',
    name: 'Ogun State',
    city: 'Abeokuta',
    hotels: [
      { id: 'ogu_ogu_htl', name: 'Park Inn by Radisson Abeokuta', short: 'Park Inn Radisson', district: 'Ibara GRA', cat: 'five_star', stars: 5, style: 'glass_tower', mapX: 72, mapY: 56, featured: true },
      { name: 'Green Legacy Resort OOPL Abeokuta', short: 'Green Legacy', district: 'Oke-Mosan', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'Conference Hotel Abeokuta', short: 'Conference Ogun', district: 'Presidential Blvd', cat: 'business', stars: 4, style: 'palace_crown' },
      { name: 'Grand Style Hotels Sagamu', short: 'Grand Sagamu', district: 'Sagamu Gate', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Olumo Rock Heritage Inn', short: 'Olumo Inn', district: 'Itoku Axis', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'ondo',
    name: 'Ondo State',
    city: 'Akure',
    hotels: [
      { id: 'ond_ond_htl', name: 'Sunview Hotel GRA Akure', short: 'Sunview Akure', district: 'Alagbaka GRA', cat: 'luxury', stars: 4, style: 'boutique_villa', mapX: 72, mapY: 56 },
      { name: 'Royal Birds Hotel & Towers Akure', short: 'Royal Birds', district: 'Oba Adesida Rd', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Idanre Hilltop Eco Resort', short: 'Idanre Resort', district: 'Idanre Hills', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'St Jacobs Executive Suites Akure', short: 'St Jacobs', district: 'Ijapo Estate', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'FUTA South Gate Express Inn', short: 'Akure Inn', district: 'Arakale Axis', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'osun',
    name: 'Osun State',
    city: 'Osogbo & Ile-Ife',
    hotels: [
      { id: 'osu_osu_htl', name: 'MicCom Golf Hotels & Resort Ada', short: 'MicCom Resort', district: 'Ada Golf Greens', cat: 'five_star', stars: 5, style: 'coastal_resort', mapX: 70, mapY: 58 },
      { name: 'Western Sun International Hotel Ede', short: 'Western Sun', district: 'Ede Boulevard', cat: 'luxury', stars: 4, style: 'palace_crown' },
      { name: 'Hilton Royal Suites Ile-Ife', short: 'Ifẹ Royal', district: 'OAU Axis', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Atlantis Civic Suites Osogbo', short: 'Atlantis Osogbo', district: 'GRA Osogbo', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Alekuwodo Grove Guest Inn', short: 'Alekuwodo Inn', district: 'Station Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'oyo',
    name: 'Oyo State',
    city: 'Ibadan',
    hotels: [
      { id: 'oyo_oyo_htl', name: 'Premier Hotel Mokola Hill Ibadan', short: 'Premier Hotel', district: 'Mokola Hill', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 72, mapY: 56, featured: true },
      { name: 'Golden Tulip Ibadan Jericho', short: 'Golden Tulip', district: 'Jericho GRA', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Capital Inn Plus Bodija', short: 'Capital Inn', district: 'Bodija Estate', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Cocoa House View Business Suites', short: 'Dugbe Suites', district: 'Dugbe Core', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Iwo Road Interstate Transit Inn', short: 'Iwo Road Inn', district: 'Iwo Road', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'plateau',
    name: 'Plateau State',
    city: 'Jos',
    hotels: [
      { id: 'pla_pla_htl', name: 'Hill Station Hotel Jos', short: 'Hill Station', district: 'Tudun Wada', cat: 'five_star', stars: 5, style: 'alpine_lodge', mapX: 72, mapY: 56, featured: true },
      { name: 'Valada Hotel & Resorts Rayfield', short: 'Valada Rayfield', district: 'Rayfield Golf', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Crispan Suites & Event Centre Jos', short: 'Crispan Jos', district: 'Lamingo Heights', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Crest Hotel & Highland Gardens', short: 'Crest Jos', district: 'Old Airport Rd', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Terminus Cool Breeze Inn', short: 'Terminus Inn', district: 'Ahmadu Bello Way', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'rivers',
    name: 'Rivers State',
    city: 'Port Harcourt',
    hotels: [
      { id: 'riv_presidential', name: 'Hotel Presidential 5-Star GRA Phase 2', short: 'Hotel Presidential', district: 'GRA Phase 2', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 68, mapY: 56, featured: true },
      { id: 'riv_le_meridien', name: 'Novotel Hotel Port Harcourt Stadium Road', short: 'Novotel PH', district: 'Stadium Road', cat: 'luxury', stars: 4, style: 'glass_tower', mapX: 88, mapY: 56 },
      { name: 'Golden Tulip Port Harcourt', short: 'Golden Tulip PH', district: 'Onne Axis', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'Swiss Spirit Hotel & Suites Danag', short: 'Swiss Spirit PH', district: 'D-Line Core', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Mile 1 Harbor Budget Inn', short: 'Mile 1 Inn', district: 'Diobu', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'sokoto',
    name: 'Sokoto State',
    city: 'Sokoto',
    hotels: [
      { id: 'sok_sok_htl', name: 'Giginya Coral Hotel Sokoto', short: 'Giginya Hotel', district: 'GRA Sokoto', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Dankani Guest Palace Sokoto', short: 'Dankani Palace', district: 'Kalambaina Rd', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Shukura Grand Suites Sokoto', short: 'Shukura Sokoto', district: 'Kano Road', cat: 'standard', stars: 3, style: 'glass_tower' },
      { name: 'Sultanate Heritage Inn', short: 'Sultanate Inn', district: 'Hubbare Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Runjin Sambo Travelers Inn', short: 'Runjin Inn', district: 'Runjin Sambo', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'taraba',
    name: 'Taraba State',
    city: 'Jalingo',
    hotels: [
      { id: 'tar_tar_htl', name: 'Mambilla Mountain Eco Resort', short: 'Mambilla Resort', district: 'Gembu Highlands', cat: 'luxury', stars: 4, style: 'alpine_lodge', mapX: 70, mapY: 58 },
      { name: 'Shield Luxury Hotel & Suites Jalingo', short: 'Shield Jalingo', district: 'GRA Jalingo', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Jolly Nyame Hills Convention Hotel', short: 'Jolly Nyame', district: 'Hammaruwa Way', cat: 'standard', stars: 3, style: 'glass_tower' },
      { name: 'Benue Valley River Lodge', short: 'Ibi River Lodge', district: 'Wukari Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Jalingo Main Market Inn', short: 'Jalingo Inn', district: 'Mile Six', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'yobe',
    name: 'Yobe State',
    city: 'Damaturu',
    hotels: [
      { id: 'yob_yob_htl', name: 'Desert View Executive Suites Damaturu', short: 'Desert View', district: 'GRA Damaturu', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Sahel Oasis International Hotel', short: 'Sahel Oasis', district: 'Maiduguri Rd', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Potiskum Caravan Executive Hotel', short: 'Potiskum Hotel', district: 'Potiskum Hub', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Gashua River Wetland Lodge', short: 'Gashua Lodge', district: 'Gashua Axis', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Gujba Express Travelers Inn', short: 'Gujba Inn', district: 'Gujba Bypass', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    id: 'zamfara',
    name: 'Zamfara State',
    city: 'Gusau',
    hotels: [
      { id: 'zam_zam_htl', name: 'Gusau International Royal Hotel', short: 'Gusau Royal', district: 'Canteen Road', cat: 'luxury', stars: 4, style: 'palace_crown', mapX: 70, mapY: 58 },
      { name: 'Jaiz Executive Hotel & Suites', short: 'Jaiz Gusau', district: 'GRA Gusau', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Bakolori Dam Waterfront Lodge', short: 'Bakolori Lodge', district: 'Talata Mafara', cat: 'standard', stars: 3, style: 'coastal_resort' },
      { name: 'Samaru Crescent Hotel', short: 'Samaru Hotel', district: 'Samaru Layout', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Kaura Railway Budget Inn', short: 'Kaura Inn', district: 'Zaria Bypass', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
];

// ============================================================================
// CANADA HOTELS (ALL 10 PROVINCES + 3 TERRITORIES — 5 TO 6 PER REGION)
// ============================================================================

const CANADA_REGION_BLUEPRINTS: Array<{
  regionId: string;
  regionName: string;
  city: string;
  hotels: Array<{
    id?: string;
    name: string;
    short: string;
    district: string;
    cat: HotelCategory;
    stars: 1 | 2 | 3 | 4 | 5;
    style: HotelListing['architecturalStyle'];
    mapX?: number;
    mapY?: number;
    featured?: boolean;
    desc?: string;
  }>;
}> = [
  {
    regionId: 'ca_on',
    regionName: 'Ontario',
    city: 'Toronto & Ottawa',
    hotels: [
      { id: 'can_delta_hotel_toronto', name: 'Delta Hotels by Marriott Toronto Downtown', short: 'Delta Toronto', district: 'Financial District', cat: 'five_star', stars: 5, style: 'glass_tower', mapX: 49, mapY: 45, featured: true, desc: 'Modern 46-storey glass tower situated between the CN Tower and Union Station.' },
      { id: 'can_westin_ottawa', name: 'The Westin Ottawa (Rideau Canal Panorama)', short: 'Westin Ottawa', district: 'Rideau Canal, Ottawa', cat: 'luxury', stars: 4, style: 'glass_tower', mapX: 66, mapY: 35, desc: 'Premier capital conference hotel connected to Rideau Centre with canal views.' },
      { name: 'Fairmont Royal York Toronto', short: 'Fairmont Royal York', district: 'Front Street W', cat: 'five_star', stars: 5, style: 'palace_crown', featured: true },
      { name: 'Shangri-La Hotel Downtown Toronto', short: 'Shangri-La Toronto', district: 'University Ave', cat: 'five_star', stars: 5, style: 'glass_tower' },
      { name: 'Marriott Niagara Fallsview Hotel & Spa', short: 'Niagara Fallsview', district: 'Niagara Falls', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'King West Boutique Budget Inn', short: 'King West Inn', district: 'Queen West, Toronto', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_qc',
    regionName: 'Quebec',
    city: 'Montreal & Quebec City',
    hotels: [
      { id: 'can_ritz_carlton_mtl', name: 'The Ritz-Carlton Montreal (Sherbrooke St W)', short: 'Ritz-Carlton Mtl', district: 'Golden Square Mile', cat: 'five_star', stars: 5, style: 'palace_crown', mapX: 86, mapY: 40, featured: true, desc: 'Legendary Grand Dame of Sherbrooke Street opened in 1912 with saltwater pool & fine dining.' },
      { name: 'Fairmont Le Chateau Frontenac Quebec', short: 'Chateau Frontenac', district: 'Old Quebec', cat: 'five_star', stars: 5, style: 'palace_crown', featured: true },
      { name: 'Hotel Place d’Armes Old Montreal', short: 'Place d’Armes', district: 'Old Port Montreal', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Fairmont Tremblant Alpine Resort', short: 'Tremblant Resort', district: 'Mont-Tremblant', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Saint-Laurent Business Suites', short: 'St-Laurent Suites', district: 'Downtown Montreal', cat: 'business', stars: 3, style: 'glass_tower' },
      { name: 'Plateau Mont-Royal Cozy Inn', short: 'Plateau Inn', district: 'Plateau, Montreal', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_bc',
    regionName: 'British Columbia',
    city: 'Vancouver & Victoria',
    hotels: [
      { name: 'Fairmont Pacific Rim Vancouver', short: 'Pacific Rim', district: 'Coal Harbour', cat: 'five_star', stars: 5, style: 'coastal_resort', featured: true },
      { name: 'Fairmont Empress Harbour Hotel Victoria', short: 'The Empress', district: 'Inner Harbour, Victoria', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'Fairmont Chateau Whistler Resort', short: 'Chateau Whistler', district: 'Whistler Village', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Parq Vancouver Luxury Casino Resort', short: 'Parq Vancouver', district: 'False Creek', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Granville Island Marina Inn', short: 'Granville Inn', district: 'Granville Island', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Commercial Drive Express Lodge', short: 'East Van Lodge', district: 'East Vancouver', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_ab',
    regionName: 'Alberta',
    city: 'Calgary, Banff & Edmonton',
    hotels: [
      { id: 'can_lake_louise_fairmont', name: 'Fairmont Chateau Lake Louise Luxury Wing', short: 'Chateau Lake Louise', district: 'Banff National Park', cat: 'five_star', stars: 5, style: 'alpine_lodge', mapX: 21, mapY: 35, featured: true, desc: 'Iconic 5-star alpine chateau overlooking turquoise glacial waters in the Canadian Rockies.' },
      { id: 'can_le_germain_calgary', name: 'Hotel Le Germain Downtown Calgary', short: 'Le Germain Calgary', district: 'Stephen Ave, Calgary', cat: 'luxury', stars: 4, style: 'glass_tower', mapX: 34, mapY: 47, desc: 'Contemporary geothermal boutique hotel directly across from Calgary Tower.' },
      { name: 'Fairmont Banff Springs Mountain Castle', short: 'Banff Springs', district: 'Banff Rockies', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'JW Marriott Edmonton ICE District', short: 'JW ICE District', district: 'Downtown Edmonton', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Jasper Park Alpine Cedar Cabins', short: 'Jasper Cabins', district: 'Jasper Valley', cat: 'standard', stars: 3, style: 'alpine_lodge' },
      { name: 'Bow River Beltline Budget Inn', short: 'Beltline Inn', district: 'Beltline, Calgary', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_mb',
    regionName: 'Manitoba',
    city: 'Winnipeg',
    hotels: [
      { name: 'The Fort Garry Hotel Spa & Conference', short: 'Fort Garry', district: 'Broadway, Winnipeg', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'Inn at the Forks Riverside Boutique', short: 'Inn at the Forks', district: 'The Forks Market', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Alt Hotel Downtown Winnipeg', short: 'Alt Winnipeg', district: 'SHED District', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Mere Hotel Red Riverfront', short: 'Mere Hotel', district: 'Exchange District', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Portage Avenue Prairie Inn', short: 'Portage Inn', district: 'West End, Winnipeg', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_sk',
    regionName: 'Saskatchewan',
    city: 'Regina & Saskatoon',
    hotels: [
      { name: 'Delta Hotels by Marriott Regina', short: 'Delta Regina', district: 'Downtown Regina', cat: 'luxury', stars: 4, style: 'glass_tower' },
      { name: 'The James Hotel Riverbank Saskatoon', short: 'The James', district: 'Spadina Crescent', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Delta Bessborough Castle Hotel', short: 'The Bessborough', district: 'Saskatoon', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'Wascana Executive Park Suites', short: 'Wascana Suites', district: 'Wascana Centre', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Prairie Sky Budget Motel', short: 'Prairie Sky Inn', district: 'Victoria Ave, Regina', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_ns',
    regionName: 'Nova Scotia',
    city: 'Halifax',
    hotels: [
      { name: 'Muir Autograph Collection Waterfront', short: 'Muir Halifax', district: 'Queen’s Marque', cat: 'five_star', stars: 5, style: 'coastal_resort', featured: true },
      { name: 'Halifax Marriott Harbourfront Hotel', short: 'Halifax Marriott', district: 'Harbourwalk', cat: 'luxury', stars: 4, style: 'glass_tower' },
      { name: 'The Sutton Place Hotel Nova Centre', short: 'Sutton Place Hfx', district: 'Argyle Street', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Peggy’s Cove Lighthouse Ocean Inn', short: 'Cove Ocean Inn', district: 'St. Margarets Bay', cat: 'standard', stars: 3, style: 'coastal_resort' },
      { name: 'Spring Garden Maritime Inn', short: 'Maritime Inn', district: 'Downtown Halifax', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_nb',
    regionName: 'New Brunswick',
    city: 'Moncton, Fredericton & Saint John',
    hotels: [
      { name: 'Algonquin Resort St. Andrews by-the-Sea', short: 'Algonquin Resort', district: 'Passamaquoddy Bay', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'Delta Hotels Fredericton Riverside', short: 'Delta Fredericton', district: 'Saint John River', cat: 'luxury', stars: 4, style: 'coastal_resort' },
      { name: 'Canvas Moncton Tapestry Suites', short: 'Canvas Moncton', district: 'Main St, Moncton', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Hilton Saint John Uptown Harbour', short: 'Hilton Saint John', district: 'Harbour Station', cat: 'standard', stars: 3, style: 'glass_tower' },
      { name: 'Fundy Tides Express Inn', short: 'Fundy Inn', district: 'Hopewell Cape', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_nl',
    regionName: 'Newfoundland and Labrador',
    city: 'St. John’s',
    hotels: [
      { name: 'Fogo Island Coastal Architectural Inn', short: 'Fogo Island Inn', cat: 'five_star', district: 'North Atlantic Coast', stars: 5, style: 'coastal_resort' },
      { name: 'JAG Soundhouse Boutique Hotel', short: 'JAG St. John’s', district: 'Water Street', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Sheraton Hotel Newfoundland', short: 'Sheraton NL', district: 'Cavendish Square', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Murray Premises Harbour Hotel', short: 'Murray Premises', district: 'Downtown St. John’s', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Signal Hill Atlantic Budget Inn', short: 'Signal Hill Inn', district: 'Battery Rd', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_pe',
    regionName: 'Prince Edward Island',
    city: 'Charlottetown',
    hotels: [
      { name: 'The Sydney Boutique Inn & Suites', short: 'Sydney Inn PEI', district: 'Weymouth St', cat: 'five_star', stars: 5, style: 'palace_crown' },
      { name: 'The Holman Grand Hotel Charlottetown', short: 'Holman Grand', district: 'Confederation Court', cat: 'luxury', stars: 4, style: 'boutique_villa' },
      { name: 'Delta Prince Edward by Marriott', short: 'Delta PEI', district: 'Charlottetown Harbour', cat: 'business', stars: 4, style: 'coastal_resort' },
      { name: 'Rodd Charlottetown Georgian Inn', short: 'Rodd PEI', district: 'Kent Street', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Cavendish Red Cliffs Lodge', short: 'Red Cliffs Inn', district: 'North Shore PEI', cat: 'budget', stars: 2, style: 'alpine_lodge' },
    ],
  },
  {
    regionId: 'ca_yt',
    regionName: 'Yukon',
    city: 'Whitehorse',
    hotels: [
      { name: 'Kwanlin Dun Borealis Lodge', short: 'Borealis Yukon', district: 'Yukon Riverbank', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Edgewater Hotel Downtown Whitehorse', short: 'Edgewater Hotel', district: 'Main Street', cat: 'business', stars: 4, style: 'boutique_villa' },
      { name: 'Sternwheeler Hotel & Conference Centre', short: 'Sternwheeler', district: '2nd Ave Whitehorse', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Aurora Glass Mountain Chalets', short: 'Aurora Chalets', district: 'Takhini Hot Springs', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Klondike Gold Rush Budget Inn', short: 'Klondike Inn', district: 'Dawson Highway', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_nt',
    regionName: 'Northwest Territories',
    city: 'Yellowknife',
    hotels: [
      { name: 'The Explorer Hotel Yellowknife', short: 'Explorer Hotel', district: '50th Ave Summit', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Chateau Nova Yellowknife Arctic Suites', short: 'Chateau Nova YK', district: 'Frame Lake', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Blachford Lake Aurora Wilderness Lodge', short: 'Blachford Lodge', district: 'Great Slave Lake', cat: 'five_star', stars: 5, style: 'coastal_resort' },
      { name: 'Nova Inn Yellowknife Downtown', short: 'Nova Inn YK', district: 'Airport Road', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Old Town Floatplane Pilot Inn', short: 'Old Town Inn', district: 'Old Town Dock', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
  {
    regionId: 'ca_nu',
    regionName: 'Nunavut',
    city: 'Iqaluit',
    hotels: [
      { name: 'Aqsarniit Hotel & Conference Centre', short: 'Aqsarniit Hotel', district: 'Frobisher Bay', cat: 'luxury', stars: 4, style: 'alpine_lodge' },
      { name: 'Frobisher Inn Astro Hill Complex', short: 'Frobisher Inn', district: 'Astro Hill', cat: 'business', stars: 4, style: 'glass_tower' },
      { name: 'Discovery Lodge Hotel Iqaluit', short: 'Discovery Lodge', district: 'Queen Elizabeth Way', cat: 'standard', stars: 3, style: 'boutique_villa' },
      { name: 'Tundra Horizon Arctic Suites', short: 'Tundra Horizon', district: 'Apex Trail', cat: 'standard', stars: 3, style: 'urban_inn' },
      { name: 'Baffin Island North Star Inn', short: 'North Star Inn', district: 'Ring Road, Iqaluit', cat: 'budget', stars: 2, style: 'urban_inn' },
    ],
  },
];

// Build complete master array
const compiledHotels: HotelListing[] = [];

NIGERIA_STATE_BLUEPRINTS.forEach((st) => {
  st.hotels.forEach((h, idx) => {
    const slug = `${st.id}_htl_${idx + 1}`;
    compiledHotels.push(
      buildHotelRecord(
        {
          id: h.id || slug,
          name: h.name,
          shortName: h.short,
          regionId: st.id,
          regionName: st.name,
          city: st.city,
          district: h.district,
          category: h.cat,
          starRating: h.stars,
          style: h.style,
          description: h.desc,
          mapX: h.mapX,
          mapY: h.mapY,
          featured: h.featured,
        },
        'nigeria',
        idx
      )
    );
  });
});

CANADA_REGION_BLUEPRINTS.forEach((reg) => {
  reg.hotels.forEach((h, idx) => {
    const slug = `${reg.regionId}_htl_${idx + 1}`;
    compiledHotels.push(
      buildHotelRecord(
        {
          id: h.id || slug,
          name: h.name,
          shortName: h.short,
          regionId: reg.regionId,
          regionName: reg.regionName,
          city: reg.city,
          district: h.district,
          category: h.cat,
          starRating: h.stars,
          style: h.style,
          description: h.desc,
          mapX: h.mapX,
          mapY: h.mapY,
          featured: h.featured,
        },
        'canada',
        idx
      )
    );
  });
});

export const HOTELS_CATALOG: HotelListing[] = compiledHotels;

export const HOTELS_BY_ID: Record<string, HotelListing> = Object.fromEntries(
  HOTELS_CATALOG.map((h) => [h.id, h])
);

export const NIGERIA_HOTEL_REGIONS: Array<{ id: string; name: string }> =
  NIGERIA_STATE_BLUEPRINTS.map((s) => ({ id: s.id, name: s.name }));

export const CANADA_HOTEL_REGIONS: Array<{ id: string; name: string }> =
  CANADA_REGION_BLUEPRINTS.map((r) => ({ id: r.regionId, name: r.regionName }));

export function findHotelListing(hotelId: string, fallbackName = ''): HotelListing | null {
  if (HOTELS_BY_ID[hotelId]) return HOTELS_BY_ID[hotelId];
  const unprefixed = hotelId.replace(/^[a-z]+_/, '');
  if (HOTELS_BY_ID[unprefixed]) return HOTELS_BY_ID[unprefixed];
  const cleanName = fallbackName.toLowerCase().trim();
  if (cleanName) {
    const byName = HOTELS_CATALOG.find(
      (h) =>
        h.name.toLowerCase() === cleanName ||
        h.shortName.toLowerCase() === cleanName ||
        cleanName.includes(h.shortName.toLowerCase())
    );
    if (byName) return byName;
  }
  return null;
}

export function getStateHotelPOIs(stateId: string): LocationPOI[] {
  const sid = (stateId || 'lagos').toLowerCase().trim();
  const normalized = sid === 'abuja' || sid === 'fct_abuja' ? 'fct' : sid;
  const matches =
    normalized === 'canada'
      ? HOTELS_CATALOG.filter((h) => h.country === 'canada')
      : HOTELS_CATALOG.filter((h) => h.country === 'nigeria' && h.regionId === normalized);

  return matches.map((h) => ({
    id: h.id,
    name: h.name,
    type: 'hotel',
    tagLabel: h.shortName,
    x: h.mapX,
    y: h.mapY,
    desc: `${h.starRating}★ ${h.category.replace('_', ' ')} hotel in ${h.district}, ${h.city}. ${h.description}`,
    floorsCount: h.floorsCount,
  }));
}
