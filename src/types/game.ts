/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SocialClass = 'lapo' | 'mapo' | 'nepo';

export interface CharacterAvatar {
  gender: 'male' | 'female' | 'unisex';
  skinTone: string;
  bodyBuild?: 'slim' | 'average' | 'athletic' | 'broad';
  faceShape?: 'oval' | 'square' | 'heart' | 'round';
  eyeStyle?: 'classic' | 'almond' | 'sharp' | 'bright';
  eyebrowStyle?: 'natural' | 'arched' | 'thick' | 'sleek';
  noseStyle?: 'balanced' | 'sculpted' | 'broad' | 'button';
  mouthStyle?: 'neutral' | 'smile' | 'confident' | 'full';
  hairstyle:
    | 'afro'
    | 'fade'
    | 'braids'
    | 'dreads'
    | 'gele'
    | 'buzz'
    | 'waves'
    | 'locs'
    | 'cornrows'
    | 'peaky_cap'
    | 'high_top'
    | 'afro_puff'
    | 'ponytail'
    | 'bob_cut'
    | 'long_wavy'
    | 'fulani_braids';
  hairColor: string;
  outfit:
    | 'ankara'
    | 'agbada'
    | 'streetwear'
    | 'corporate'
    | 'casual'
    | 'trad_senator'
    | 'designer'
    | 'peaky_dapper'
    | 'sporty_fit'
    | 'female_sundress'
    | 'female_casual'
    | 'female_corporate'
    | 'female_sporty'
    | 'female_gala'
    | 'streetwear_luxe'
    | 'beach_shorts';
  outfitColor?: string;
  pants?: 'jeans' | 'sweatpants' | 'slacks' | 'wrapper' | 'shorts' | 'pinstripe';
  pantsColor?: string;
  shoes?: 'sneakers' | 'loafers' | 'sandals' | 'boots' | 'heels' | 'oxford';
  shoesColor?: string;
  accessory:
    | 'none'
    | 'sunglasses'
    | 'gold_chain'
    | 'fila_cap'
    | 'designer_shades'
    | 'coral_beads'
    | 'rolex_watch'
    | 'diamond_chain'
    | 'peaky_cap'
    | 'red_tie';
  height?: 'short' | 'average' | 'tall' | 'towering';
}

export interface PlacedFurnitureItem {
  instanceId: string;
  furnitureId: string;
  name: string;
  category: 'kitchen' | 'bathroom' | 'room' | 'living_room' | 'comfort' | 'luxury';
  x: number;
  z: number;
  rotationY: number;
}

export interface HouseLayoutData {
  propertyId: string;
  wallTheme: 'cream' | 'sage' | 'charcoal' | 'terracotta' | 'ivory';
  floorTheme: 'oak' | 'marble' | 'slate' | 'terrazzo';
  lightsOn: boolean;
  placedFurniture: PlacedFurnitureItem[];
  updatedAt?: string;
}

export interface UserDocument {
  id: string;
  type:
    | 'passport'
    | 'visa'
    | 'study_permit'
    | 'work_permit'
    | 'residence_permit'
    | 'pr_card'
    | 'citizenship'
    | 'police_clearance'
    | 'medical_exam'
    | 'yellow_card'
    | 'nin_slip'
    | 'bank_statement'
    | 'travel_ticket'
    | 'other_travel_doc';
  title: string;
  country: 'Canada' | 'General' | 'Nigeria';
  documentNumber: string;
  issueDate: string;
  expiryDate?: string;
  expiresAtTimestamp?: number;
  validityWeeks?: number;
  isExpired?: boolean;
  status: 'Active' | 'Valid' | 'Permanent' | 'Expired';
  desc: string;
  costNGN?: number;
  costCAD?: number;
  institution?: string;
  visaType?: string;
}

export interface BankReceipt {
  id: string;
  title: string;
  category:
    | 'flight'
    | 'supermarket'
    | 'market'
    | 'property'
    | 'car'
    | 'vehicle'
    | 'investment'
    | 'job'
    | 'travel'
    | 'furniture'
    | 'luxury'
    | 'medical'
    | 'education'
    | 'general'
    | 'transfer'
    | 'immigration'
    | 'starter'
    | 'business'
    | 'career'
    | 'lifestyle'
    | 'street_encounter'
    | 'hotel'
    | 'airline'
    | 'electricity'
    | 'fuel'
    | 'power_equipment'
    | 'power_maintenance';
  amount: number;
  date: string;
  type: 'debit' | 'credit';
  currency?: 'NGN' | 'CAD';
  recipientOrSender?: string;
  referenceNo?: string;
}

export interface BankAlert {
  id: string;
  text: string;
  amount: number;
  date: string;
  type: 'credit' | 'debit';
  senderOrRecipient: string;
}

export interface UserProfile {
  uid?: string;
  username: string;
  citizenName?: string;
  walletAccountNumber?: string;
  role?: 'citizen' | 'owner';
  accountStatus?: 'active' | 'suspended';
  isOwner?: boolean;
  isOwnerAccount?: boolean;
  isVerified?: boolean;
  gmail?: string;
  email?: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string; // Real life DOB as requested
  createdAt: string;
  avatar: CharacterAvatar;
  spawnStateId: string; // Fixed birthplace/spawn state
  lastLocationStateId?: string; // Current state/country where user left off
  migratedToNigeriaOriginalStateV1?: boolean;
  immigrationStatus?: 'NIGERIA_RESIDENT' | 'CANADA_VISA_APPROVED' | 'CANADA_RESIDENT';
  travelHistory?: string[];
  socialClass: SocialClass;
  phoneModel: string;
  cashNaira: number;
  bankNaira: number;
  ngnKobo?: string;
  loanBalanceNGN: number;
  savingsBalanceNGN: number;
  savingsNgnKobo?: string;
  cashUSD: number;
  cashGBP?: number;
  cashEUR?: number;
  bankCAD?: number;
  cadCents?: string;
  savingsCAD?: number;
  savingsCadCents?: string;
  currentCountry?: 'nigeria' | 'canada' | string;
  ownedDocuments?: UserDocument[];
  energy: number;
  hunger: number;
  thirst?: number;
  health: number;
  happiness: number;
  inventory: string[];
  ownedClothing?: string[];
  ownedHairstyles?: string[];
  houseLayouts?: Record<string, HouseLayoutData>;
  storedItems?: string[];
  fatherRentSubsidyPct: number; // 0 for Lapo, 35 for Mapo, 100 for Nepo
  completedCourses: string[];
  academyProgress?: Record<string, any>;
  activeJobId?: string;
  jobTitle?: string;
  jobLevel?: number;
  jobRank?: string;
  jobShiftsWorked?: number;
  jobWeeklySalaryNGN?: number;
  jobAutoAttend?: boolean;
  furnitureBought: string[];
  receipts: BankReceipt[];
  alerts: BankAlert[];
  savedNotes?: string[];
  phoneWallpaper?: string;
  ownedBusinesses?: BusinessVenture[];
  snapUsername?: string;
  isSnapPlus?: boolean;
  snapPlusExpiresAt?: number;
  naijaChatPlusAutoRenew?: boolean;
  naijaChatPlusCancelled?: boolean;
  naijaChatPlusNextBillingAt?: number;
  ownedLaptops?: string[];
  activeLaptopId?: string;
  codingXp?: number;
  codingLevel?: number;
  completedCodingChallenges?: string[];
  completedCyberMissions?: string[];
  predictionPoints?: number;
  familyId?: string;
  electricityState?: UserElectricityState;
}

export interface BusinessVenture {
  id: string;
  name: string;
  typeId: string;
  typeName: string;
  registeredDate: string;
  level: number;
  dailyRevenueNGN: number;
  lastCollectedDate?: string;
}

export type POIType =
  | 'market'
  | 'supermarket'
  | 'school'
  | 'university'
  | 'hospital'
  | 'hotel'
  | 'airport'
  | 'bank'
  | 'police'
  | 'club'
  | 'eatery'
  | 'restaurant'
  | 'church'
  | 'mosque'
  | 'gym'
  | 'betting'
  | 'mechanic'
  | 'gov'
  | 'court'
  | 'stadium'
  | 'zoo'
  | 'golf'
  | 'lake'
  | 'mall'
  | 'boutique'
  | 'salon'
  | 'dealership'
  | 'techhub'
  | 'office'
  | 'warehouse'
  | 'factory'
  | 'petrol_station'
  | 'bungalow'
  | 'detached_house'
  | 'semi_detached'
  | 'duplex'
  | 'mansion'
  | 'apartment'
  | 'estate'
  | 'home';

export interface LocationPOI {
  id: string;
  name: string;
  type: POIType;
  tagLabel: string;
  x: number; // Percentage X (0 - 100) on isometric grid
  y: number; // Percentage Y (0 - 100) on isometric grid
  desc: string;
  buildingIcon?: string;
  comingSoon?: boolean;
  floorsCount?: number;
  constructionCompletesAt?: number;
  isPlayerBuilt?: boolean;
  ownerUsername?: string;
  airportTier?: AirportTierId;
  airlineBrandColor?: string;
  airlineAccentColor?: string;
  airlineId?: string;
  airportIata?: string;
  parkedAircraftModels?: string[];
  actions?: {
    label: string;
    cost?: number;
    earn?: number;
    energyEffect?: number;
    hungerEffect?: number;
    thirstEffect?: number;
    healthEffect?: number;
    happinessEffect?: number;
  }[];
}

export interface PropertyAsset {
  id: string;
  title: string;
  type: 'self_contain' | 'flat' | 'duplex' | 'mansion' | 'villa';
  stateId: string;
  neighborhood: string;
  annualRent: number;
  buyPrice: number;
  icon: string;
  desc: string;
  roomsCount: number;
  floorsCount: number;
  isOwned?: boolean;
  isRented?: boolean;
  isRentedOut?: boolean;
  rentalIncomeDaily?: number;
  x: number;
  y: number;
}

export interface VehicleAsset {
  id: string;
  name: string;
  type: 'bike' | 'keke' | 'sedan' | 'luxury_sedan' | 'suv' | 'hyper_luxury' | 'supercar';
  price: number;
  speed: string;
  prestige: number;
  icon: string;
  desc: string;
  isOwned?: boolean;
}

export interface InvestmentAsset {
  id: string;
  title: string;
  category: 'tbills' | 'stocks' | 'agro' | 'reits' | 'crypto' | 'vc';
  minDeposit: number;
  annualYieldPct: number;
  risk: 'Low (Guaranteed)' | 'Moderate' | 'High';
  investedAmount: number;
  earnedReturns: number;
  desc: string;
}

export type TransportMode = 'leg' | 'keke' | 'danfo' | 'taxi' | 'car';

export interface StateData {
  id: string;
  name: string;
  capital: string;
  zone: string;
  slogan: string;
  locations: LocationPOI[];
  delicacy: {
    name: string;
    cost: number;
    hunger: number;
    joy: number;
  };
}

export interface FurnitureItem {
  id: string;
  name: string;
  category: 'kitchen' | 'bathroom' | 'room' | 'living_room' | 'comfort' | 'luxury';
  priceNGN: number;
  icon: string;
  desc: string;
  statBonus?: {
    energy?: number;
    hunger?: number;
    happiness?: number;
  };
}

export type HotelCategory = 'budget' | 'standard' | 'business' | 'luxury' | 'five_star';

export type HotelRoomType =
  | 'standard'
  | 'double'
  | 'deluxe'
  | 'executive_suite'
  | 'presidential_suite';

export type HotelFacilityId =
  | 'wifi'
  | 'parking'
  | 'restaurant'
  | 'bar'
  | 'pool'
  | 'gym'
  | 'spa'
  | 'business_center'
  | 'airport_shuttle'
  | 'room_service';

export type HotelCancellationPolicy = 'FLEXIBLE_FREE' | 'MODERATE_70' | 'STRICT_50';

export type HotelBookingStatus = 'UPCOMING' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED';

export interface HotelRoomUnit {
  roomId: string;
  roomNumber: string;
  roomType: HotelRoomType;
  label: string;
  floor: number;
  maxGuests: number;
  bedConfig: string;
  sizeSqm: number;
  pricePerNightNGN: number;
  pricePerNightCAD: number;
  perks: string[];
}

export interface HotelListing {
  id: string;
  name: string;
  shortName: string;
  country: 'nigeria' | 'canada';
  regionId: string;
  regionName: string;
  city: string;
  district: string;
  address: string;
  currency: 'NGN' | 'CAD';
  starRating: 1 | 2 | 3 | 4 | 5;
  category: HotelCategory;
  description: string;
  architecturalStyle: 'urban_inn' | 'boutique_villa' | 'glass_tower' | 'coastal_resort' | 'palace_crown' | 'alpine_lodge';
  primaryColorHex: string;
  accentColorHex: string;
  floorsCount: number;
  mapX: number;
  mapY: number;
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: HotelCancellationPolicy;
  cancellationSummary: string;
  facilities: HotelFacilityId[];
  rooms: HotelRoomUnit[];
  featured?: boolean;
}

export interface HotelBooking {
  bookingId: string;
  guestUid: string;
  guestUsername: string;
  hotelId: string;
  hotelName: string;
  regionId: string;
  city: string;
  country: 'nigeria' | 'canada';
  currency: 'NGN' | 'CAD';
  roomId: string;
  roomNumber: string;
  roomType: HotelRoomType;
  roomLabel: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  pricePerNight: number;
  totalCost: number;
  cancellationPolicy: HotelCancellationPolicy;
  refundAmount: number;
  status: HotelBookingStatus;
  checkedInAt?: string;
  checkedOutAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HotelRoomLock {
  lockId: string;
  bookingId: string;
  guestUid: string;
  hotelId: string;
  roomId: string;
  roomType: HotelRoomType;
  checkInDate: string;
  checkOutDate: string;
  status: HotelBookingStatus;
  visibility: 'public';
  updatedAt: string;
}

// ============================================================================
// MY AIRLINE & PLAYER AVIATION ECOSYSTEM TYPES
// ============================================================================

export type AirportTierId = 'regional' | 'domestic' | 'international' | 'major_international';
export type AircraftSizeCategory = 'small' | 'regional' | 'medium' | 'large' | 'long_distance';
export type CabinClassId = 'economy' | 'premium_economy' | 'business' | 'first_class';

export type AirlineRoleId =
  | 'pilot'
  | 'copilot'
  | 'flight_attendant'
  | 'cabin_crew'
  | 'ground_staff'
  | 'checkin_agent'
  | 'baggage_handler'
  | 'airport_security'
  | 'maintenance_engineer'
  | 'airport_manager'
  | 'ops_coordinator';

export type NpcPassengerArchetype =
  | 'Business'
  | 'Tourist'
  | 'Family'
  | 'Student'
  | 'Frequent'
  | 'Budget'
  | 'Luxury';

export type CateringItemId =
  | 'bottled_water'
  | 'soft_drinks'
  | 'light_snacks'
  | 'sandwiches'
  | 'standard_meals'
  | 'special_meals'
  | 'vip_meals';

export interface AirlineLedgerEntry {
  id: string;
  type: 'credit' | 'debit';
  category:
    | 'deposit'
    | 'withdrawal'
    | 'establishment'
    | 'airport_construction'
    | 'aircraft_purchase'
    | 'maintenance'
    | 'catering'
    | 'payroll'
    | 'ticket_npc'
    | 'ticket_player'
    | 'fuel_ops'
    | 'upkeep'
    | 'refund';
  title: string;
  currency: 'NGN' | 'CAD';
  amountMajor: number;
  createdAt: string;
  actorUsername?: string;
}

export interface AirlineNotification {
  id: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface AirlineReview {
  id: string;
  passengerUid: string;
  passengerUsername: string;
  flightId: string;
  rating: number; // 1-5
  comment: string;
  createdAt: string;
}

export interface AirlineCompany {
  id: string;
  ownerUid: string;
  ownerUsername: string;
  name: string;
  iataPrefix: string; // e.g. 'NJA' or 'SK'
  logoIcon: string;
  brandColor: string;
  accentColor: string;
  description: string;
  country: 'nigeria' | 'canada';
  headquartersStateId: string;
  headquartersLabel: string;
  currency: 'NGN' | 'CAD';
  businessBalanceNGN: number;
  businessBalanceCAD: number;
  totalRevenueNGN: number;
  totalRevenueCAD: number;
  totalExpensesNGN: number;
  totalExpensesCAD: number;
  reputation: number; // 0 - 100
  safetyScore: number; // 0 - 100
  serviceScore: number; // 0 - 100
  totalNpcPassengers: number;
  totalPlayerPassengers: number;
  isSuspendedOperations: boolean;
  ticketSalesPaused: boolean;
  lastPayrollWeekKey: string; // YYYY-MM-DD (Sunday in Africa/Lagos)
  unpaidPayrollTotalNGN: number;
  unpaidPayrollTotalCAD: number;
  cateringInventory: Record<CateringItemId, number>;
  payrollHistory: AirlinePayrollRun[];
  ledger: AirlineLedgerEntry[];
  notifications: AirlineNotification[];
  reviews: AirlineReview[];
  visibility: 'public';
  createdAt: string;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface PlayerAirport {
  id: string;
  airlineId: string;
  airlineName: string;
  airlineLogo: string;
  brandColor: string;
  accentColor: string;
  ownerUid: string;
  ownerUsername: string;
  name: string;
  iataCode: string;
  country: 'nigeria' | 'canada';
  stateId: string; // e.g. 'lagos' | 'canada'
  regionName: string; // e.g. 'Lagos' | 'Ontario'
  city: string;
  x: number;
  y: number;
  tier: AirportTierId;
  runwayLengthM: number;
  gatesCount: number;
  currency: 'NGN' | 'CAD';
  buildCostMajor: number;
  weeklyUpkeepMajor: number;
  status: 'UNDER_CONSTRUCTION' | 'OPERATIONAL';
  startedAt: number;
  completesAt: number;
  hasTerminal: boolean;
  hasControlTower: boolean;
  hasBaggageSystem: boolean;
  hasVipLounge: boolean;
  staffAssignedCount: number;
  passengersHandled: number;
  visibility: 'public';
  createdAt: string;
  updatedAt: string;
}

export interface OwnedAircraft {
  id: string;
  airlineId: string;
  ownerUid: string;
  catalogId: string;
  modelName: string;
  manufacturer: string;
  tailNumber: string; // e.g. '5N-NJA1'
  sizeCategory: AircraftSizeCategory;
  minAirportTier: AirportTierId;
  rangeKm: number;
  cruiseSpeedKmh: number;
  totalSeats: number;
  cabinSeats: Record<CabinClassId, number>;
  fuelCostPerFlightNGN: number;
  fuelCostPerFlightCAD: number;
  weeklyMaintenanceNGN: number;
  weeklyMaintenanceCAD: number;
  conditionPct: number; // 0 - 100
  homeAirportId: string;
  homeAirportName: string;
  assignedRouteId?: string | null;
  status: 'AVAILABLE' | 'IN_FLIGHT' | 'SCHEDULED' | 'MAINTENANCE_REQUIRED';
  flightHours: number;
  purchasedAt: string;
}

export interface AirlineEmployee {
  id: string;
  airlineId: string;
  ownerUid: string;
  name: string;
  roleId: AirlineRoleId;
  roleTitle: string;
  department: 'Flight Deck' | 'Cabin' | 'Ground & Airport' | 'Engineering' | 'Operations';
  qualification: string;
  licenseCode: string;
  skillRating: number; // 65 - 99
  weeklySalaryMajor: number;
  currency: 'NGN' | 'CAD';
  assignedAirportId?: string | null;
  assignedAirportName?: string | null;
  assignedFlightId?: string | null;
  status: 'AVAILABLE' | 'ASSIGNED' | 'ON_FLIGHT' | 'UNAVAILABLE';
  salaryStatus: 'PAID' | 'UNPAID' | 'PENDING_FIRST_SUNDAY';
  unpaidWeeksCount: number;
  owedAmountMajor: number;
  totalPaidMajor: number;
  lastPaidAt?: string;
  lastPaidWeekKey?: string;
  paymentHistory: Array<{
    id: string;
    weekKey: string;
    amountMajor: number;
    currency: 'NGN' | 'CAD';
    status: 'PAID' | 'UNPAID';
    paidAt: string;
  }>;
  hiredAt: string;
}

export interface AirlinePayrollRun {
  id: string;
  weekKey: string; // Sunday YYYY-MM-DD (Africa/Lagos)
  executedAt: string;
  currency: 'NGN' | 'CAD';
  totalDueMajor: number;
  totalPaidMajor: number;
  totalUnpaidMajor: number;
  employeesPaidCount: number;
  employeesUnpaidCount: number;
  status: 'PAID_FULL' | 'PARTIAL_ARREARS' | 'UNPAID_INSUFFICIENT_FUNDS';
}

export interface AirlineRoute {
  id: string;
  airlineId: string;
  ownerUid: string;
  originAirportId: string;
  originAirportName: string;
  originIata: string;
  originStateId: string;
  originRegionName: string;
  originCountry: 'nigeria' | 'canada';
  destinationStateId: string;
  destinationRegionName: string;
  destinationAirportId?: string;
  destinationAirportName: string;
  destinationIata: string;
  destinationCountry: 'nigeria' | 'canada';
  distanceKm: number;
  flightDurationMinutes: number;
  isInternational: boolean;
  isActive: boolean;
  suggestedEconomyNGN: number;
  suggestedEconomyCAD: number;
  cabinPricesNGN: Record<CabinClassId, number>;
  cabinPricesCAD: Record<CabinClassId, number>;
  promoDiscountPct: number; // 0 - 50
  promoLabel?: string;
  totalFlightsFlown: number;
  totalRevenueNGN: number;
  totalRevenueCAD: number;
  createdAt: string;
}

export interface FlightSchedule {
  id: string;
  flightNumber: string; // e.g. 'NJA-104'
  airlineId: string;
  airlineName: string;
  airlineLogo: string;
  airlineBrandColor: string;
  airlineReputation: number;
  ownerUid: string;
  ownerUsername: string;
  routeId: string;
  originAirportId: string;
  originAirportName: string;
  originIata: string;
  originStateId: string;
  originCountry: 'nigeria' | 'canada';
  destinationStateId: string;
  destinationAirportName: string;
  destinationIata: string;
  destinationCountry: 'nigeria' | 'canada';
  distanceKm: number;
  flightDurationMinutes: number;
  isInternational: boolean;
  aircraftId: string;
  aircraftModel: string;
  tailNumber: string;
  pilotId: string;
  pilotName: string;
  copilotId?: string;
  copilotName?: string;
  cabinCrewIds: string[];
  cabinCrewNames: string[];
  gateNumber: string;
  departureTimestamp: number;
  arrivalTimestamp: number;
  departureTimeLabel: string;
  recurring: 'NONE' | 'DAILY' | 'WEEKLY';
  currency: 'NGN' | 'CAD';
  cabinPricesNGN: Record<CabinClassId, number>;
  cabinPricesCAD: Record<CabinClassId, number>;
  promoDiscountPct: number;
  cabinTotalSeats: Record<CabinClassId, number>;
  cabinBookedSeats: Record<CabinClassId, number>;
  npcBookedCount: number;
  playerBookedCount: number;
  fuelCostMajor: number;
  cateringPlan: Record<CateringItemId, number>;
  cateringScore: number; // 0 - 100
  status: 'SCHEDULED' | 'BOARDING' | 'DEPARTED' | 'COMPLETED' | 'CANCELLED';
  lastNpcDemandTickAt?: number;
  visibility: 'public';
  createdAt: string;
  updatedAt: string;
}

export interface FlightBooking {
  id: string;
  ticketCode: string; // e.g. 'TKT-98412'
  flightId: string;
  flightNumber: string;
  airlineId: string;
  airlineName: string;
  airlineOwnerUsername: string;
  passengerType: 'player' | 'npc';
  passengerUid: string;
  passengerName: string;
  npcArchetype?: NpcPassengerArchetype;
  cabinClass: CabinClassId;
  seatNumber: string;
  currency: 'NGN' | 'CAD';
  farePaidMajor: number;
  originAirportName: string;
  originIata: string;
  originStateId: string;
  destinationAirportName: string;
  destinationIata: string;
  destinationStateId: string;
  isInternational: boolean;
  departureTimestamp: number;
  status: 'BOOKED' | 'CHECKED_IN' | 'SECURITY_CLEARED' | 'BOARDED' | 'COMPLETED' | 'CANCELLED';
  reviewed?: boolean;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// REALISTIC ELECTRICITY, NEPA, GENERATORS, INVERTERS, SOLAR & SUNDAY BILLING
// ============================================================================

export type PowerSupplyStatus =
  | 'Electricity Available'
  | 'Power Outage'
  | 'Supply Restored'
  | 'Unstable Supply';

export type PowerSourceType = 'PUBLIC_GRID' | 'SOLAR' | 'INVERTER' | 'GENERATOR' | 'NONE';

export type PropertyTariffCategory = 'residential' | 'commercial' | 'industrial';

export type GeneratorTierId = 'small' | 'medium' | 'large' | 'industrial';
export type InverterTierId = 'basic' | 'standard' | 'premium' | 'large_home' | 'commercial';
export type SolarTierId = 'basic' | 'standard' | 'premium' | 'large_home' | 'commercial';
export type FuelKind = 'petrol' | 'diesel';

export type ApplianceKey =
  | 'lights'
  | 'fans'
  | 'tv'
  | 'fridge'
  | 'laptop'
  | 'gaming_pc'
  | 'ac'
  | 'washer'
  | 'kitchen_stove';

export interface PowerOutageLogEntry {
  id: string;
  zoneId: string;
  zoneName: string;
  stateId: string;
  status: PowerSupplyStatus;
  reason: string;
  startedAtMs: number;
  restoredAtMs?: number;
  voltage: number;
}

export interface NeighbourhoodPowerZone {
  zoneId: string;
  stateId: string;
  name: string;
  bandLabel: string; // e.g. 'Band A (20h+ Target)' .. 'Band D' or 'Hydro-24/7'
  status: PowerSupplyStatus;
  lightOn: boolean;
  voltage: number; // e.g. 220-235V steady, 165-188V unstable, 0V outage, 120V Canada
  reliabilityPct: number; // 0-100
  outageFrequencyLabel: 'Very Low' | 'Low' | 'Moderate' | 'High' | 'Frequent';
  typicalRestorationPattern: string;
  currentCondition: string;
  estimatedRestorationAtMs?: number | null;
  lastTransitionAtMs: number;
  ownerOverrideLocked?: boolean;
}

export interface StatePowerCondition {
  stateId: string;
  stateName: string;
  country: 'nigeria' | 'canada';
  feederCompany: string; // e.g. 'IKEDC', 'EKEDC', 'AEDC', 'PHED', 'Hydro-Québec / Toronto Hydro'
  status: PowerSupplyStatus;
  lightOn: boolean; // summary of primary zone / majority of zones
  reliabilityPct: number;
  outageFrequencyLabel: 'Zero (24/7 Grid)' | 'Very Low' | 'Low' | 'Moderate' | 'High' | 'Frequent';
  typicalRestorationPattern: string;
  currentCondition: string;
  voltage: number;
  megawatt: number;
  zones: NeighbourhoodPowerZone[];
  recentHistory: PowerOutageLogEntry[];
  updatedAtMs: number;
}

export interface GeneratorUnit {
  id: string;
  modelId: string;
  name: string;
  tier: GeneratorTierId;
  capacityWatts: number;
  kvaRating: number;
  fuelType: FuelKind;
  tankCapacityLiters: number;
  currentFuelLiters: number;
  consumptionLitersPerHour: number; // base rate at ~70% load
  conditionPct: number; // 0-100 (degrades with runtime)
  isRunning: boolean;
  hasChangeoverSwitch: boolean;
  hasSoundproofEnclosure: boolean;
  runtimeHours: number;
  installLocation: 'exterior_compound'; // Strictly outside property!
  installedAtMs: number;
  lastServicedAtMs?: number;
}

export interface InverterUnit {
  id: string;
  modelId: string;
  name: string;
  tier: InverterTierId;
  capacityWatts: number;
  batteryCapacityWh: number;
  storedWh: number;
  chargePct: number; // 0-100
  batteryHealthPct: number; // 0-100 (reduces available effective capacity)
  conditionPct: number; // 0-100
  isEnabled: boolean;
  isCharging: boolean;
  cycleCount: number;
  installedAtMs: number;
  lastServicedAtMs?: number;
}

export interface SolarSystemUnit {
  id: string;
  modelId: string;
  name: string;
  tier: SolarTierId;
  panelCapacityWatts: number;
  batteryCapacityWh: number;
  storedWh: number;
  chargePct: number; // 0-100
  batteryHealthPct: number; // 0-100
  panelCleanlinessPct: number; // 0-100 (dust/dirt reduces output)
  systemConditionPct: number; // 0-100
  isEnabled: boolean;
  currentGenerationWatts: number;
  weatherEfficiencyPct: number; // 0-100
  installedAtMs: number;
  lastCleanedAtMs?: number;
  lastServicedAtMs?: number;
}

export interface PowerManagementSettings {
  preferredBackupSource: 'SOLAR_FIRST' | 'INVERTER_FIRST' | 'GENERATOR_FIRST';
  solarPriority: boolean;
  autoInverterSwitching: boolean;
  generatorSwitchMode: 'AUTO' | 'MANUAL';
  changeoverEnabled: boolean;
  energySavingMode: boolean; // Automatically sheds AC/washer/gaming PC during backup
}

export interface ElectricityBillRecord {
  id: string;
  propertyId: string;
  propertyTitle: string;
  country: 'nigeria' | 'canada';
  currency: 'NGN' | 'CAD';
  tariffCategory: PropertyTariffCategory;
  weekKey: string; // Sunday YYYY-MM-DD (Africa/Lagos WAT)
  periodLabel: string; // e.g. 'Weekly Cycle ending Sun 2026-12-20'
  kwhConsumed: number;
  tariffPerKwhMajor: number;
  standingChargeMajor: number;
  latePenaltyMajor: number;
  amountMajor: number;
  status: 'PAID' | 'UNPAID' | 'OVERDUE_DISCONNECTED';
  paidAtMs?: number;
  receiptRef?: string;
  failureReason?: string;
  createdAtMs: number;
}

export interface FuelPurchaseRecord {
  id: string;
  propertyId: string;
  fuelType: FuelKind;
  liters: number;
  unitPriceMajor: number;
  totalCostMajor: number;
  currency: 'NGN' | 'CAD';
  createdAtMs: number;
}

export interface PowerMaintenanceRecord {
  id: string;
  propertyId: string;
  equipmentType: 'generator' | 'inverter' | 'solar' | 'grid_reconnect';
  serviceId: string;
  serviceTitle: string;
  costMajor: number;
  currency: 'NGN' | 'CAD';
  conditionRestoredPct: number;
  createdAtMs: number;
}

export interface PropertyElectricityState {
  propertyId: string;
  propertyTitle: string;
  stateId: string;
  neighborhood: string;
  zoneId: string;
  country: 'nigeria' | 'canada';
  currency: 'NGN' | 'CAD';
  tariffCategory: PropertyTariffCategory;
  publicGridDisconnected: boolean;
  unpaidSundaysCount: number;
  lastBilledSundayKey: string;
  activeSource: PowerSourceType;
  currentLoadWatts: number;
  availableCapacityWatts: number;
  overloadBlockedReason?: string | null;
  unbilledKwh: number; // Grid kWh consumed since last Sunday
  totalLifetimeKwh: number;
  connectedAppliances: Record<ApplianceKey, boolean>;
  settings: PowerManagementSettings;
  generator: GeneratorUnit | null;
  inverter: InverterUnit | null;
  solar: SolarSystemUnit | null;
  pendingInstallationUntilMs?: number | null;
  lastTickAtMs: number;
  lastNoticeCode?: string;
}

export interface PowerTransitionAlert {
  id: string;
  propertyId: string;
  propertyTitle: string;
  zoneId: string;
  country: 'nigeria' | 'canada';
  kind:
    | 'nepa_off'
    | 'nepa_on'
    | 'unstable'
    | 'solar_takeover'
    | 'inverter_takeover'
    | 'generator_auto_start'
    | 'battery_low'
    | 'battery_depleted'
    | 'battery_charging'
    | 'fuel_empty'
    | 'fuel_low'
    | 'bill_paid'
    | 'bill_unpaid'
    | 'disconnected'
    | 'reconnected';
  title: string;
  message: string;
  hasBackup: boolean;
  activeBackupLabel?: string;
  createdAtMs: number;
}

export interface UserElectricityState {
  propertiesById: Record<string, PropertyElectricityState>;
  bills: ElectricityBillRecord[];
  fuelHistory: FuelPurchaseRecord[];
  maintenanceHistory: PowerMaintenanceRecord[];
  recentAlerts: PowerTransitionAlert[];
  updatedAtMs: number;
}



