/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HotelFacilityId, HotelRoomType, HouseLayoutData, PlacedFurnitureItem, POIType } from '../../types/game';
import { LAPTOP_CATALOG } from '../../data/laptopCatalog';

export type HotelInteriorZone = 'lobby' | 'room' | 'facilities';

export type InteriorCategory =
  | 'house'
  | 'bank'
  | 'restaurant'
  | 'supermarket'
  | 'boutique'
  | 'salon'
  | 'hospital'
  | 'hotel'
  | 'school'
  | 'office'
  | 'police'
  | 'gov'
  | 'church'
  | 'mosque'
  | 'club'
  | 'warehouse'
  | 'factory'
  | 'petrol_station'
  | 'gym'
  | 'dealership'
  | 'stadium'
  | 'airport';

export interface WallRect {
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
  color?: number;
}

export interface InteractivePropSpec {
  id: string;
  furnitureId?: string;
  label: string;
  actionType:
    | 'exit_door'
    | 'sleep_bed'
    | 'watch_tv'
    | 'use_fridge'
    | 'use_stove'
    | 'use_shower'
    | 'open_wardrobe'
    | 'open_storage'
    | 'toggle_lights'
    | 'sit_sofa'
    | 'bank_teller'
    | 'use_atm'
    | 'order_food'
    | 'buy_groceries'
    | 'shop_clothing'
    | 'salon_chair'
    | 'hospital_heal'
    | 'hotel_rest'
    | 'hotel_reception'
    | 'hotel_zone_lobby'
    | 'hotel_zone_room'
    | 'hotel_zone_facilities'
    | 'hotel_pool'
    | 'hotel_spa'
    | 'work_desk'
    | 'study_desk'
    | 'police_service'
    | 'worship'
    | 'club_bar'
    | 'gym_workout'
    | 'fuel_counter'
    | 'warehouse_shift'
    | 'showroom_car'
    | 'open_laptop'
    | 'airport_checkin'
    | 'airport_security'
    | 'airport_board_plane'
    | 'airport_baggage'
    | 'airport_ops';
  propMeshType:
    | 'door'
    | 'bed'
    | 'tv'
    | 'fridge'
    | 'stove'
    | 'shower'
    | 'wardrobe'
    | 'storage_crate'
    | 'lamp'
    | 'sofa'
    | 'counter_desk'
    | 'atm'
    | 'dining_table'
    | 'shelf_rack'
    | 'clothing_rack'
    | 'salon_chair'
    | 'medical_bed'
    | 'office_desk'
    | 'pulpit'
    | 'dj_booth'
    | 'treadmill'
    | 'pallet_stack'
    | 'car_plinth'
    | 'laptop_desk'
    | 'npc_attendant'
    | 'pool_deck'
    | 'spa_bed'
    | 'elevator_door'
    | 'xray_scanner'
    | 'baggage_carousel'
    | 'flight_board'
    | 'parked_jet';
  x: number;
  z: number;
  rotationY?: number;
  w: number;
  d: number;
  collides: boolean;
  roomName: string;
  accentHex?: number;
}

export interface InteriorSceneBlueprint {
  category: InteriorCategory;
  title: string;
  zoneTag?: string;
  width: number;
  depth: number;
  spawnX: number;
  spawnZ: number;
  wallColorHex: number;
  floorColorHex: number;
  floorTileGrid: boolean;
  walls: WallRect[];
  props: InteractivePropSpec[];
  roomLabels: { name: string; x: number; z: number }[];
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function mapPoiTypeToInteriorCategory(poiType: POIType | string, name = ''): InteriorCategory {
  const n = name.toLowerCase();
  if (n.includes('salon') || n.includes('barber') || poiType === 'salon') return 'salon';
  if (n.includes('petrol') || n.includes('nnpc') || n.includes('filling') || poiType === 'petrol_station') return 'petrol_station';
  switch (poiType) {
    case 'home':
    case 'bungalow':
    case 'detached_house':
    case 'semi_detached':
    case 'duplex':
    case 'mansion':
    case 'apartment':
    case 'estate':
      return 'house';
    case 'bank':
      return 'bank';
    case 'restaurant':
    case 'eatery':
      return 'restaurant';
    case 'supermarket':
    case 'mall':
    case 'market':
      return 'supermarket';
    case 'boutique':
      return 'boutique';
    case 'hospital':
      return 'hospital';
    case 'hotel':
      return 'hotel';
    case 'school':
    case 'university':
      return 'school';
    case 'techhub':
    case 'office':
      return 'office';
    case 'police':
      return 'police';
    case 'gov':
    case 'court':
      return 'gov';
    case 'church':
      return 'church';
    case 'mosque':
      return 'mosque';
    case 'club':
    case 'betting':
      return 'club';
    case 'warehouse':
      return 'warehouse';
    case 'factory':
    case 'mechanic':
      return 'factory';
    case 'gym':
      return 'gym';
    case 'dealership':
      return 'dealership';
    case 'airport':
      return 'airport';
    case 'stadium':
    case 'golf':
    case 'zoo':
    case 'lake':
      return 'stadium';
    default:
      return 'office';
  }
}

export const WALL_THEMES: Record<HouseLayoutData['wallTheme'], number> = {
  cream: 0xf5efe6,
  sage: 0xd1e2d7,
  charcoal: 0x334155,
  terracotta: 0xe6c8b6,
  ivory: 0xfafaf9,
};

export const FLOOR_THEMES: Record<HouseLayoutData['floorTheme'], number> = {
  oak: 0x8b5a2b,
  marble: 0xe2e8f0,
  slate: 0x334155,
  terrazzo: 0xcbd5e1,
};

export function buildInteriorBlueprint(params: {
  id: string;
  name: string;
  type: string;
  houseLayout?: HouseLayoutData | null;
  hotelZone?: HotelInteriorZone;
  bookedRoomType?: HotelRoomType | null;
  bookedRoomNumber?: string | null;
  hotelFacilities?: HotelFacilityId[];
  hotelStars?: number;
}): InteriorSceneBlueprint {
  const category = mapPoiTypeToInteriorCategory(params.type, params.name);
  const seed = hashSeed(`${params.id}_${params.name}`);

  // Default 18m x 14m interior hall unless house
  if (category === 'house') {
    const w = 18;
    const d = 14;
    const wallHex = params.houseLayout ? WALL_THEMES[params.houseLayout.wallTheme] : 0xf4efe6;
    const floorHex = params.houseLayout ? FLOOR_THEMES[params.houseLayout.floorTheme] : 0x8d5b32;

    // Multi-room House Floorplan:
    // Top-Left: Bedroom (-5.5, -3.5) | Top-Right: Kitchen + Dining (4.5, -3.5)
    // Bottom-Left: Living Room (-4.5, 3.0) | Bottom-Right: Bathroom (6.2, 3.2)
    // Central Entrance Doorway at (0, 6.7) -> Spawn safely inside at (0, 5.1)
    const walls: WallRect[] = [
      // Bedroom partition wall with wide doorway gap
      { x: -1.0, z: -4.2, w: 0.3, d: 5.4, h: 3.1, color: wallHex },
      { x: -6.8, z: -0.6, w: 4.2, d: 0.3, h: 3.1, color: wallHex },
      // Bathroom enclosure bottom-right with doorway facing hall
      { x: 3.5, z: 3.6, w: 0.3, d: 6.4, h: 3.1, color: wallHex },
      { x: 6.6, z: 0.5, w: 4.6, d: 0.3, h: 3.1, color: wallHex },
    ];

    const props: InteractivePropSpec[] = [
      {
        id: 'house_exit',
        label: 'Exit to City',
        actionType: 'exit_door',
        propMeshType: 'door',
        x: 0,
        z: 6.75,
        w: 1.6,
        d: 0.35,
        collides: false,
        roomName: 'Foyer',
        accentHex: 0x10b981,
      },
      // Living Room
      {
        id: 'house_sofa',
        label: 'Relax on Sectional Sofa',
        actionType: 'sit_sofa',
        propMeshType: 'sofa',
        x: -4.8,
        z: 3.4,
        w: 2.8,
        d: 1.2,
        collides: true,
        roomName: 'Living Room',
        accentHex: 0x334155,
      },
      {
        id: 'house_tv',
        label: 'Watch 4K Smart TV',
        actionType: 'watch_tv',
        propMeshType: 'tv',
        x: -8.2,
        z: 3.4,
        rotationY: Math.PI / 2,
        w: 0.5,
        d: 2.4,
        collides: true,
        roomName: 'Living Room',
        accentHex: 0x0ea5e9,
      },
      {
        id: 'house_light_switch',
        label: 'Toggle Room Lights',
        actionType: 'toggle_lights',
        propMeshType: 'lamp',
        x: -1.6,
        z: 6.1,
        w: 0.5,
        d: 0.5,
        collides: true,
        roomName: 'Living Room',
        accentHex: 0xfacc15,
      },
      // Bedroom
      {
        id: 'house_bed',
        label: 'Sleep in King Bed (+Energy)',
        actionType: 'sleep_bed',
        propMeshType: 'bed',
        x: -6.4,
        z: -4.7,
        w: 2.6,
        d: 2.2,
        collides: true,
        roomName: 'Bedroom',
        accentHex: 0x065f46,
      },
      {
        id: 'house_wardrobe',
        label: 'Open Wardrobe (Change Outfits)',
        actionType: 'open_wardrobe',
        propMeshType: 'wardrobe',
        x: -2.4,
        z: -5.8,
        w: 1.8,
        d: 0.85,
        collides: true,
        roomName: 'Bedroom',
        accentHex: 0x78350f,
      },
      {
        id: 'house_storage',
        label: 'Storage Trunk',
        actionType: 'open_storage',
        propMeshType: 'storage_crate',
        x: -3.2,
        z: -2.2,
        w: 1.1,
        d: 0.8,
        collides: true,
        roomName: 'Bedroom',
        accentHex: 0xd97706,
      },
      // Kitchen & Dining
      {
        id: 'house_fridge',
        label: 'Grab Cold Drink / Snack (Fridge)',
        actionType: 'use_fridge',
        propMeshType: 'fridge',
        x: 7.8,
        z: -5.6,
        w: 1.1,
        d: 0.95,
        collides: true,
        roomName: 'Kitchen',
        accentHex: 0xcbd5e1,
      },
      {
        id: 'house_stove',
        label: 'Cook Home Meal (Gas Cooker)',
        actionType: 'use_stove',
        propMeshType: 'stove',
        x: 5.2,
        z: -5.8,
        w: 1.6,
        d: 0.9,
        collides: true,
        roomName: 'Kitchen',
        accentHex: 0x1e293b,
      },
      {
        id: 'house_dining',
        label: 'Dining Table',
        actionType: 'use_stove',
        propMeshType: 'dining_table',
        x: 4.5,
        z: -2.2,
        w: 2.4,
        d: 1.4,
        collides: true,
        roomName: 'Dining Area',
        accentHex: 0x92400e,
      },
      // Bathroom
      {
        id: 'house_shower',
        label: 'Take Refreshing Shower (+Energy/Joy)',
        actionType: 'use_shower',
        propMeshType: 'shower',
        x: 7.4,
        z: 5.2,
        w: 1.5,
        d: 1.5,
        collides: true,
        roomName: 'Bathroom',
        accentHex: 0x38bdf8,
      },
    ];

    // Add player-placed custom furniture items if persisted!
    const customFurniture: PlacedFurnitureItem[] = params.houseLayout?.placedFurniture || [];
    for (const pf of customFurniture) {
      const fid = pf.furnitureId;
      if (fid === 'comf_generator_mikano') continue; // Generators are strictly outdoor compound units
      let actionType: InteractivePropSpec['actionType'] = 'sit_sofa';
      let propMeshType: InteractivePropSpec['propMeshType'] = 'sofa';
      let propW = 1.6;
      let propD = 1.2;
      let collides = true;
      let accentHex = 0x10b981;

      if (fid.startsWith('laptop_')) {
        const lapId = fid.replace('laptop_', '');
        const lap = LAPTOP_CATALOG.find((l) => l.id === lapId);
        const parsedHex = lap?.color ? Number.parseInt(lap.color.replace('#', ''), 16) : 0x10b981;
        actionType = 'open_laptop';
        propMeshType = 'laptop_desk';
        propW = 1.5;
        propD = 0.85;
        accentHex = Number.isFinite(parsedHex) ? parsedHex : 0x10b981;
      } else switch (fid) {
        case 'liv_ps5_disc':
          actionType = 'watch_tv';
          propMeshType = 'tv';
          propW = 1.5;
          propD = 0.7;
          accentHex = 0x2563eb;
          break;
        case 'liv_gaming_pc':
          actionType = 'work_desk';
          propMeshType = 'office_desk';
          propW = 1.7;
          propD = 0.85;
          accentHex = 0xa855f7;
          break;
        case 'liv_oled_tv':
          actionType = 'watch_tv';
          propMeshType = 'tv';
          propW = 2.2;
          propD = 0.65;
          accentHex = 0x0ea5e9;
          break;
        case 'liv_leather_sofa':
          actionType = 'sit_sofa';
          propMeshType = 'sofa';
          propW = 2.6;
          propD = 1.3;
          accentHex = 0x451a03;
          break;
        case 'liv_soundbar':
          actionType = 'watch_tv';
          propMeshType = 'tv';
          propW = 1.6;
          propD = 0.6;
          accentHex = 0x18181b;
          break;
        case 'liv_chandelier':
          actionType = 'toggle_lights';
          propMeshType = 'lamp';
          propW = 1.4;
          propD = 1.4;
          collides = false;
          accentHex = 0xfef08a;
          break;
        case 'kit_fridge_double':
          actionType = 'use_fridge';
          propMeshType = 'fridge';
          propW = 1.15;
          propD = 0.95;
          accentHex = 0xdbeafe;
          break;
        case 'kit_smart_cooker':
        case 'kit_yam_pounder':
        case 'kit_microwave':
          actionType = 'use_stove';
          propMeshType = 'stove';
          propW = fid === 'kit_smart_cooker' ? 1.5 : 0.9;
          propD = 0.85;
          accentHex = 0x94a3b8;
          break;
        case 'kit_marble_island':
          actionType = 'use_stove';
          propMeshType = 'dining_table';
          propW = 2.4;
          propD = 1.25;
          accentHex = 0xf8fafc;
          break;
        case 'bath_jacuzzi':
        case 'bath_rain_shower':
        case 'bath_smart_toilet':
          actionType = 'use_shower';
          propMeshType = 'shower';
          propW = fid === 'bath_jacuzzi' ? 2.1 : fid === 'bath_smart_toilet' ? 0.8 : 1.4;
          propD = fid === 'bath_jacuzzi' ? 1.5 : fid === 'bath_smart_toilet' ? 0.85 : 1.4;
          accentHex = 0x38bdf8;
          break;
        case 'bath_egyptian_towels':
          actionType = 'use_shower';
          propMeshType = 'lamp';
          propW = 1.0;
          propD = 0.7;
          collides = false;
          accentHex = 0xfef3c7;
          break;
        case 'room_king_bed':
          actionType = 'sleep_bed';
          propMeshType = 'bed';
          propW = 2.5;
          propD = 2.2;
          accentHex = 0x065f46;
          break;
        case 'room_inverter_ac':
          actionType = 'toggle_lights';
          propMeshType = 'lamp';
          propW = 1.3;
          propD = 0.45;
          collides = false;
          accentHex = 0xe0f2fe;
          break;
        case 'room_wardrobe':
          actionType = 'open_wardrobe';
          propMeshType = 'wardrobe';
          propW = 2.0;
          propD = 0.85;
          accentHex = 0xcbd5e1;
          break;
        case 'room_persian_rug':
          actionType = 'sit_sofa';
          propMeshType = 'sofa';
          propW = 2.4;
          propD = 1.8;
          collides = false;
          accentHex = 0x991b1b;
          break;
        case 'comf_pure_inverter':
        case 'comf_solar_array':
        case 'comf_generator_mikano':
          actionType = 'toggle_lights';
          propMeshType = 'storage_crate';
          propW = fid === 'comf_generator_mikano' ? 2.1 : 1.3;
          propD = fid === 'comf_generator_mikano' ? 1.25 : 0.85;
          accentHex = fid === 'comf_generator_mikano' ? 0xeab308 : fid === 'comf_solar_array' ? 0x1d4ed8 : 0x0284c7;
          break;
        case 'comf_massage_chair':
        case 'comf_herman_miller':
          actionType = 'sit_sofa';
          propMeshType = 'salon_chair';
          propW = 1.1;
          propD = 1.2;
          accentHex = fid === 'comf_massage_chair' ? 0x7c2d12 : 0x27272a;
          break;
        case 'comf_treadmill_gym':
          actionType = 'gym_workout';
          propMeshType = 'treadmill';
          propW = 1.1;
          propD = 2.0;
          accentHex = 0xef4444;
          break;
        case 'lux_steinway_piano':
          actionType = 'watch_tv';
          propMeshType = 'dining_table';
          propW = 2.1;
          propD = 1.85;
          accentHex = 0xf59e0b;
          break;
        default:
          actionType =
            pf.category === 'kitchen'
              ? 'use_fridge'
              : pf.category === 'bathroom'
              ? 'use_shower'
              : pf.category === 'room'
              ? 'sleep_bed'
              : 'sit_sofa';
          propMeshType =
            pf.category === 'kitchen'
              ? 'fridge'
              : pf.category === 'bathroom'
              ? 'shower'
              : pf.category === 'room'
              ? 'bed'
              : pf.name.toLowerCase().includes('tv')
              ? 'tv'
              : 'sofa';
          break;
      }

      props.push({
        id: `custom_${pf.instanceId}`,
        furnitureId: fid,
        label: fid.startsWith('laptop_') ? `Open Laptop OS (${pf.name})` : `${pf.name} (Placed)`,
        actionType,
        propMeshType,
        x: pf.x,
        z: pf.z,
        rotationY: pf.rotationY,
        w: propW,
        d: propD,
        collides,
        roomName: fid.startsWith('laptop_') ? 'Laptop Workstation' : 'Custom Decor',
        accentHex,
      });
    }

    return {
      category: 'house',
      title: params.name,
      width: w,
      depth: d,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: wallHex,
      floorColorHex: floorHex,
      floorTileGrid: true,
      walls,
      props,
      roomLabels: [
        { name: 'Living Room', x: -5.2, z: 1.6 },
        { name: 'Bedroom', x: -5.5, z: -3.5 },
        { name: 'Kitchen & Dining', x: 5.2, z: -3.5 },
        { name: 'Bathroom', x: 6.2, z: 3.2 },
      ],
    };
  }

  // Non-residential tailored interiors
  const exitProp: InteractivePropSpec = {
    id: 'poi_exit',
    label: 'Exit Building',
    actionType: 'exit_door',
    propMeshType: 'door',
    x: 0,
    z: 6.75,
    w: 1.8,
    d: 0.35,
    collides: false,
    roomName: 'Entrance',
    accentHex: 0x10b981,
  };

  if (category === 'bank') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: seed % 2 === 0 ? 0xf8fafc : 0xe2e8f0,
      floorColorHex: 0xdbeafe,
      floorTileGrid: true,
      walls: [{ x: 0, z: -2.2, w: 12, d: 0.4, h: 1.3, color: 0x064e3b }],
      props: [
        exitProp,
        { id: 'bank_teller_1', label: 'Bank Teller Counter (Transfers & FX)', actionType: 'bank_teller', propMeshType: 'counter_desk', x: -3.2, z: -3.2, w: 3.4, d: 1.2, collides: true, roomName: 'Teller Hall', accentHex: 0x10b981 },
        { id: 'bank_teller_2', label: 'VIP Accounts Desk', actionType: 'bank_teller', propMeshType: 'counter_desk', x: 3.2, z: -3.2, w: 3.4, d: 1.2, collides: true, roomName: 'Teller Hall', accentHex: 0x10b981 },
        { id: 'bank_atm_1', label: '24/7 ATM Terminal', actionType: 'use_atm', propMeshType: 'atm', x: -7.5, z: 2.2, rotationY: Math.PI / 2, w: 0.9, d: 1.1, collides: true, roomName: 'ATM Lobby', accentHex: 0x0ea5e9 },
        { id: 'bank_atm_2', label: 'FX / CAD Exchange Kiosk', actionType: 'use_atm', propMeshType: 'atm', x: -7.5, z: 0.2, rotationY: Math.PI / 2, w: 0.9, d: 1.1, collides: true, roomName: 'ATM Lobby', accentHex: 0xf59e0b },
        { id: 'bank_wait_sofa', label: 'Customer Lounge Seating', actionType: 'sit_sofa', propMeshType: 'sofa', x: 5.8, z: 2.5, rotationY: -Math.PI / 2, w: 1.4, d: 2.8, collides: true, roomName: 'Lounge' },
      ],
      roomLabels: [
        { name: 'Teller Counters', x: 0, z: -4.2 },
        { name: 'ATM Zone', x: -6.2, z: 1.2 },
        { name: 'Customer Lounge', x: 5.0, z: 2.2 },
      ],
    };
  }

  if (category === 'restaurant') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xfef3c7,
      floorColorHex: 0x78350f,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'rest_counter', label: 'Order Food & Chilled Drinks', actionType: 'order_food', propMeshType: 'counter_desk', x: 0, z: -4.2, w: 7.5, d: 1.4, collides: true, roomName: 'Ordering Counter', accentHex: 0xe11d48 },
        { id: 'rest_table_1', label: 'Dine at Table 1', actionType: 'order_food', propMeshType: 'dining_table', x: -4.8, z: 0.2, w: 2.2, d: 1.6, collides: true, roomName: 'Dining Hall' },
        { id: 'rest_table_2', label: 'Dine at Table 2', actionType: 'order_food', propMeshType: 'dining_table', x: 4.8, z: 0.2, w: 2.2, d: 1.6, collides: true, roomName: 'Dining Hall' },
        { id: 'rest_table_3', label: 'VIP Booth Seating', actionType: 'sit_sofa', propMeshType: 'sofa', x: -5.2, z: 3.5, w: 2.6, d: 1.3, collides: true, roomName: 'Lounge Booth' },
      ],
      roomLabels: [
        { name: 'Chef Kitchen & Order Counter', x: 0, z: -5.4 },
        { name: 'Dining Floor', x: 0, z: 0.5 },
      ],
    };
  }

  if (category === 'supermarket') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xf1f5f9,
      floorColorHex: 0xe2e8f0,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'sup_aisle_1', label: 'Beverages & Cold Water Aisle', actionType: 'buy_groceries', propMeshType: 'shelf_rack', x: -5.0, z: -1.8, w: 1.4, d: 5.2, collides: true, roomName: 'Aisle 1', accentHex: 0x0ea5e9 },
        { id: 'sup_aisle_2', label: 'Snacks & Fresh Foods Aisle', actionType: 'buy_groceries', propMeshType: 'shelf_rack', x: 0, z: -1.8, w: 1.4, d: 5.2, collides: true, roomName: 'Aisle 2', accentHex: 0x10b981 },
        { id: 'sup_aisle_3', label: 'Household & Provisions Aisle', actionType: 'buy_groceries', propMeshType: 'shelf_rack', x: 5.0, z: -1.8, w: 1.4, d: 5.2, collides: true, roomName: 'Aisle 3', accentHex: 0xf59e0b },
        { id: 'sup_checkout', label: 'Express POS Checkout', actionType: 'buy_groceries', propMeshType: 'counter_desk', x: -4.2, z: 3.4, w: 3.2, d: 1.1, collides: true, roomName: 'Checkout', accentHex: 0x10b981 },
      ],
      roomLabels: [
        { name: 'Drinks & Fridge', x: -5.0, z: -4.8 },
        { name: 'Fresh Groceries', x: 0, z: -4.8 },
        { name: 'Checkout Till', x: -4.2, z: 4.5 },
      ],
    };
  }

  if (category === 'boutique' || category === 'salon') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xfdf4ff,
      floorColorHex: 0xf5d0fe,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'btq_rack_1', label: 'Browse Men & Women Fashion Racks', actionType: 'shop_clothing', propMeshType: 'clothing_rack', x: -5.2, z: -1.6, w: 3.2, d: 1.1, collides: true, roomName: 'Runway Floor', accentHex: 0xa855f7 },
        { id: 'btq_rack_2', label: 'Luxury Agbada, Gowns & Accessories', actionType: 'shop_clothing', propMeshType: 'clothing_rack', x: 5.2, z: -1.6, w: 3.2, d: 1.1, collides: true, roomName: 'VIP Atelier', accentHex: 0xfbbf24 },
        { id: 'salon_station_1', label: 'Hair Salon & Grooming Chair', actionType: 'salon_chair', propMeshType: 'salon_chair', x: 0, z: -3.8, w: 1.5, d: 1.5, collides: true, roomName: 'Styling Studio', accentHex: 0xec4899 },
        { id: 'btq_wardrobe', label: 'Full-Length Try-On Mirror (Wardrobe)', actionType: 'open_wardrobe', propMeshType: 'wardrobe', x: -6.8, z: 2.2, rotationY: Math.PI / 2, w: 0.9, d: 2.0, collides: true, roomName: 'Fitting Area' },
      ],
      roomLabels: [
        { name: 'Designer Racks', x: -5.2, z: -3.2 },
        { name: '3D Hair Salon', x: 0, z: -5.2 },
        { name: 'Couture Fitting', x: 5.2, z: -3.2 },
      ],
    };
  }

  if (category === 'hospital') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xf8fafc,
      floorColorHex: 0xdbeafe,
      floorTileGrid: true,
      walls: [{ x: 0, z: -2.0, w: 0.3, d: 7.5, h: 2.6, color: 0xe2e8f0 }],
      props: [
        exitProp,
        { id: 'hosp_recep', label: 'Triage & Pharmacy Counter (Full Heal)', actionType: 'hospital_heal', propMeshType: 'counter_desk', x: -4.2, z: 1.8, w: 3.4, d: 1.2, collides: true, roomName: 'Reception', accentHex: 0xe11d48 },
        { id: 'hosp_bed_1', label: 'Medical Ward Bed 1 (Treatment)', actionType: 'hospital_heal', propMeshType: 'medical_bed', x: -5.5, z: -3.8, w: 2.4, d: 1.5, collides: true, roomName: 'Ward A', accentHex: 0x38bdf8 },
        { id: 'hosp_bed_2', label: 'Medical Ward Bed 2 (Treatment)', actionType: 'hospital_heal', propMeshType: 'medical_bed', x: 5.5, z: -3.8, w: 2.4, d: 1.5, collides: true, roomName: 'Ward B', accentHex: 0x38bdf8 },
      ],
      roomLabels: [
        { name: 'Emergency Triage', x: -4.2, z: 3.2 },
        { name: 'Treatment Ward', x: 4.5, z: -5.2 },
      ],
    };
  }

  if (category === 'hotel') {
    const zone: HotelInteriorZone = params.hotelZone || 'lobby';
    const stars = params.hotelStars || 4;
    const roomType: HotelRoomType = params.bookedRoomType || 'standard';
    const roomNum = params.bookedRoomNumber || 'Rm';
    const facSet = new Set<HotelFacilityId>(params.hotelFacilities || ['wifi', 'restaurant', 'pool', 'gym', 'spa']);

    const goldTone = stars >= 5 ? 0xfbbf24 : stars === 4 ? 0xf59e0b : 0x0ea5e9;
    const marbleFloor = stars >= 5 ? 0xf1f5f9 : stars === 4 ? 0xe2e8f0 : 0xcbd5e1;
    const warmWall = stars >= 5 ? 0xfefce8 : 0xf8fafc;

    if (zone === 'room') {
      const isSuite = roomType === 'executive_suite' || roomType === 'presidential_suite';
      const isDeluxe = roomType === 'deluxe' || isSuite;
      const isDouble = roomType === 'double';
      const roomW = isSuite ? 20 : 18;
      const roomD = 14;
      const roomProps: InteractivePropSpec[] = [
        exitProp,
        {
          id: 'hotel_to_lobby_door',
          label: 'Corridor Elevator → Grand Lobby',
          actionType: 'hotel_zone_lobby',
          propMeshType: 'elevator_door',
          x: -4.8,
          z: 6.65,
          w: 1.8,
          d: 0.4,
          collides: false,
          roomName: 'Guest Corridor',
          accentHex: goldTone,
        },
        {
          id: 'hotel_to_fac_door',
          label: 'Guest Wing → Pool, Spa & Dining',
          actionType: 'hotel_zone_facilities',
          propMeshType: 'elevator_door',
          x: 4.8,
          z: 6.65,
          w: 1.8,
          d: 0.4,
          collides: false,
          roomName: 'Guest Corridor',
          accentHex: 0x10b981,
        },
        {
          id: 'hotel_suite_bed',
          furnitureId: 'room_king_bed',
          label: `Rest in ${roomType.replace('_', ' ').toUpperCase()} (${roomNum})`,
          actionType: 'hotel_rest',
          propMeshType: 'bed',
          x: isDouble ? -5.8 : -4.8,
          z: -3.6,
          w: 2.6,
          d: 2.2,
          collides: true,
          roomName: `Suite ${roomNum}`,
          accentHex: goldTone,
        },
        {
          id: 'hotel_suite_shower',
          furnitureId: 'bath_rain_shower',
          label: 'En-Suite Rain Shower & Freshen Up',
          actionType: 'use_shower',
          propMeshType: 'shower',
          x: 6.4,
          z: -4.4,
          w: 1.6,
          d: 1.6,
          collides: true,
          roomName: 'En-Suite Bath',
          accentHex: 0x38bdf8,
        },
        {
          id: 'hotel_suite_tv',
          furnitureId: 'liv_oled_tv',
          label: 'Smart 4K Hospitality TV',
          actionType: 'watch_tv',
          propMeshType: 'tv',
          x: -4.2,
          z: 0.2,
          w: 2.2,
          d: 0.6,
          collides: true,
          roomName: 'Living Area',
          accentHex: 0x0ea5e9,
        },
        {
          id: 'hotel_suite_minibar',
          furnitureId: 'kit_fridge_double',
          label: 'In-Room Refreshment Mini-Bar',
          actionType: 'order_food',
          propMeshType: 'fridge',
          x: 2.2,
          z: -5.4,
          w: 1.2,
          d: 0.9,
          collides: true,
          roomName: 'Refreshment Bar',
          accentHex: 0xcbd5e1,
        },
        {
          id: 'hotel_suite_service',
          label: 'Reception Intercom & Check-Out',
          actionType: 'hotel_reception',
          propMeshType: 'counter_desk',
          x: 2.4,
          z: 1.2,
          w: 2.2,
          d: 1.0,
          collides: true,
          roomName: 'Suite Concierge',
          accentHex: goldTone,
        },
      ];

      if (isDouble || roomType === 'presidential_suite') {
        roomProps.push({
          id: 'hotel_suite_bed_2',
          furnitureId: 'room_king_bed',
          label: isDouble ? 'Second Queen Bed (Rest)' : 'VIP Guest Lounge Bed',
          actionType: 'hotel_rest',
          propMeshType: 'bed',
          x: -2.0,
          z: -3.6,
          w: 2.4,
          d: 2.1,
          collides: true,
          roomName: `Suite ${roomNum}`,
          accentHex: 0x0ea5e9,
        });
      }

      if (isDeluxe) {
        roomProps.push({
          id: 'hotel_suite_sofa',
          furnitureId: 'liv_leather_sofa',
          label: 'Executive Lounge Sofa',
          actionType: 'sit_sofa',
          propMeshType: 'sofa',
          x: 0.4,
          z: -1.8,
          w: 2.6,
          d: 1.2,
          collides: true,
          roomName: 'Parlor Lounge',
          accentHex: 0x7c2d12,
        });
      }

      if (isSuite) {
        roomProps.push({
          id: 'hotel_suite_workstation',
          label: 'Executive Suite Desk Workstation',
          actionType: 'open_laptop',
          propMeshType: 'laptop_desk',
          x: -6.8,
          z: 1.4,
          w: 1.8,
          d: 1.0,
          collides: true,
          roomName: 'Private Study',
          accentHex: goldTone,
        });
      }

      return {
        category,
        title: params.name,
        zoneTag: `hotel_room_${roomType}_${roomNum}`,
        width: roomW,
        depth: roomD,
        spawnX: 0,
        spawnZ: 4.9,
        wallColorHex: warmWall,
        floorColorHex: isSuite ? 0x78350f : 0x92400e,
        floorTileGrid: !isSuite,
        walls: [
          // Hotel corridor threshold wall framing entry
          { x: -6.0, z: 3.3, w: 6.0, d: 0.28, h: 3.0, color: 0xf5f5f4 },
          { x: 6.0, z: 3.3, w: 6.0, d: 0.28, h: 3.0, color: 0xf5f5f4 },
          // Bathroom privacy wall
          { x: 4.4, z: -4.1, w: 0.28, d: 4.8, h: 3.0, color: 0xe2e8f0 },
        ],
        props: roomProps,
        roomLabels: [
          { name: `Corridor Hallway`, x: 0, z: 5.1 },
          { name: `Room ${roomNum} (${roomType.replace('_', ' ')})`, x: -4.5, z: -5.4 },
          { name: 'En-Suite Bath', x: 6.4, z: -5.8 },
        ],
      };
    }

    if (zone === 'facilities') {
      const facProps: InteractivePropSpec[] = [
        exitProp,
        {
          id: 'fac_to_lobby',
          label: 'Return to Grand Lobby & Reception',
          actionType: 'hotel_zone_lobby',
          propMeshType: 'elevator_door',
          x: -4.8,
          z: 6.65,
          w: 1.8,
          d: 0.4,
          collides: false,
          roomName: 'Main Hallway',
          accentHex: goldTone,
        },
        {
          id: 'fac_to_room',
          label: 'Guest Suites Elevator',
          actionType: 'hotel_zone_room',
          propMeshType: 'elevator_door',
          x: 4.8,
          z: 6.65,
          w: 1.8,
          d: 0.4,
          collides: false,
          roomName: 'Suite Lift',
          accentHex: 0x10b981,
        },
        {
          id: 'fac_bar_counter',
          label: 'Signature Restaurant & Cocktail Bar',
          actionType: 'order_food',
          propMeshType: 'counter_desk',
          x: -5.4,
          z: -2.0,
          w: 4.2,
          d: 1.2,
          collides: true,
          roomName: 'Hotel Dining',
          accentHex: goldTone,
        },
        {
          id: 'fac_bartender_npc',
          label: 'Order Meals & Drinks from Chef/Bartender',
          actionType: 'order_food',
          propMeshType: 'npc_attendant',
          x: -5.4,
          z: -3.2,
          w: 1.0,
          d: 1.0,
          collides: true,
          roomName: 'NPC Hospitality Chef',
          accentHex: 0x0f172a,
        },
        {
          id: 'fac_dining_tbl',
          label: 'Hotel Fine Dining Table',
          actionType: 'order_food',
          propMeshType: 'dining_table',
          x: -5.4,
          z: 1.2,
          w: 2.2,
          d: 1.8,
          collides: true,
          roomName: 'Dining Hall',
          accentHex: 0xb45309,
        },
        {
          id: 'fac_pool_deck',
          label: facSet.has('pool') ? 'Resort Swimming Pool & Cabana Deck' : 'Courtyard Fountain Plunge Deck',
          actionType: 'hotel_pool',
          propMeshType: 'pool_deck',
          x: 0.6,
          z: -2.6,
          w: 4.6,
          d: 3.4,
          collides: true,
          roomName: 'Pool Terrace',
          accentHex: 0x0ea5e9,
        },
        {
          id: 'fac_gym_treadmill',
          furnitureId: 'comf_treadmill_gym',
          label: 'Hotel Fitness Center Treadmill',
          actionType: 'gym_workout',
          propMeshType: 'treadmill',
          x: 6.8,
          z: 1.6,
          w: 1.4,
          d: 2.2,
          collides: true,
          roomName: 'Fitness Studio',
          accentHex: 0xef4444,
        },
        {
          id: 'fac_spa_bed',
          label: facSet.has('spa') ? 'Wellness Spa Massage & Sauna' : 'Relaxation Lounge Therapy',
          actionType: 'hotel_spa',
          propMeshType: 'spa_bed',
          x: 6.4,
          z: -3.2,
          w: 2.4,
          d: 1.5,
          collides: true,
          roomName: 'Wellness Spa',
          accentHex: 0x10b981,
        },
        {
          id: 'fac_spa_npc',
          label: 'Speak with Spa Wellness Attendant',
          actionType: 'hotel_spa',
          propMeshType: 'npc_attendant',
          x: 6.4,
          z: -4.6,
          w: 1.0,
          d: 1.0,
          collides: true,
          roomName: 'NPC Spa Therapist',
          accentHex: 0x0f766e,
        },
      ];

      return {
        category,
        title: params.name,
        zoneTag: 'hotel_facilities',
        width: 20,
        depth: 14,
        spawnX: 0,
        spawnZ: 4.8,
        wallColorHex: 0xf0fdf4,
        floorColorHex: 0xd6d3d1,
        floorTileGrid: true,
        walls: [
          { x: -2.5, z: -2.5, w: 0.28, d: 6.5, h: 2.8, color: 0xe7e5e4 },
          { x: 3.8, z: -2.5, w: 0.28, d: 6.5, h: 2.8, color: 0xe7e5e4 },
        ],
        props: facProps,
        roomLabels: [
          { name: 'Restaurant & Bar', x: -5.5, z: -5.4 },
          { name: 'Swimming Pool Deck', x: 0.6, z: -5.4 },
          { name: 'Spa & Fitness Wing', x: 6.5, z: -5.4 },
        ],
      };
    }

    // Default zone: 'lobby'
    return {
      category,
      title: params.name,
      zoneTag: 'hotel_lobby',
      width: 20,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.0,
      wallColorHex: warmWall,
      floorColorHex: marbleFloor,
      floorTileGrid: true,
      walls: [
        { x: -6.4, z: -5.2, w: 5.2, d: 0.3, h: 3.0, color: 0xe2e8f0 },
        { x: 6.4, z: -5.2, w: 5.2, d: 0.3, h: 3.0, color: 0xe2e8f0 },
      ],
      props: [
        exitProp,
        {
          id: 'hotel_reception_desk',
          label: 'Front Desk Check-In / Check-Out',
          actionType: 'hotel_reception',
          propMeshType: 'counter_desk',
          x: 0,
          z: -2.2,
          w: 5.2,
          d: 1.3,
          collides: true,
          roomName: 'Reception',
          accentHex: goldTone,
        },
        {
          id: 'hotel_receptionist_npc',
          label: 'Speak with Hotel Receptionist (Check-In)',
          actionType: 'hotel_reception',
          propMeshType: 'npc_attendant',
          x: -0.9,
          z: -3.5,
          w: 1.0,
          d: 1.0,
          collides: true,
          roomName: 'NPC Receptionist',
          accentHex: 0x0f172a,
        },
        {
          id: 'hotel_concierge_npc',
          label: 'Hotel Manager & Bellhop Concierge',
          actionType: 'hotel_reception',
          propMeshType: 'npc_attendant',
          x: 1.2,
          z: -3.5,
          w: 1.0,
          d: 1.0,
          collides: true,
          roomName: 'NPC Hotel Manager',
          accentHex: 0x78350f,
        },
        {
          id: 'hotel_lounge_left',
          furnitureId: 'liv_leather_sofa',
          label: 'Grand Lobby Velvet Lounge',
          actionType: 'sit_sofa',
          propMeshType: 'sofa',
          x: -6.2,
          z: 1.2,
          w: 2.8,
          d: 1.3,
          collides: true,
          roomName: 'Lobby Lounge',
          accentHex: 0x7c2d12,
        },
        {
          id: 'hotel_lounge_right',
          label: 'Lobby Coffee & Refreshment Lounge',
          actionType: 'order_food',
          propMeshType: 'dining_table',
          x: 6.2,
          z: 1.2,
          w: 2.2,
          d: 1.8,
          collides: true,
          roomName: 'Lobby Cafe',
          accentHex: 0x059669,
        },
        {
          id: 'hotel_elevator_rooms',
          label: 'Hotel Elevators → Guest Suites',
          actionType: 'hotel_zone_room',
          propMeshType: 'elevator_door',
          x: -4.8,
          z: -6.65,
          w: 2.0,
          d: 0.45,
          collides: false,
          roomName: 'Guest Room Lifts',
          accentHex: goldTone,
        },
        {
          id: 'hotel_door_facilities',
          label: 'Amenities Hall → Pool, Dining & Spa',
          actionType: 'hotel_zone_facilities',
          propMeshType: 'elevator_door',
          x: 4.8,
          z: -6.65,
          w: 2.0,
          d: 0.45,
          collides: false,
          roomName: 'Facilities Wing',
          accentHex: 0x10b981,
        },
        {
          id: 'hotel_chandelier_ctrl',
          furnitureId: 'liv_chandelier',
          label: 'Grand Lobby Chandelier Lighting',
          actionType: 'toggle_lights',
          propMeshType: 'lamp',
          x: 5.8,
          z: 4.6,
          w: 0.9,
          d: 0.9,
          collides: true,
          roomName: 'Foyer',
          accentHex: goldTone,
        },
      ],
      roomLabels: [
        { name: 'Grand Lobby & Concierge', x: 0, z: 2.5 },
        { name: 'Front Desk Check-In', x: 0, z: -2.5 },
        { name: 'Suite Elevators & Amenities', x: 0, z: -6.0 },
      ],
    };
  }

  if (category === 'airport') {
    return {
      category: 'airport',
      title: params.name,
      zoneTag: 'TERMINAL CONCOURSE',
      width: 22,
      depth: 16,
      spawnX: 0,
      spawnZ: 6.1,
      wallColorHex: 0xf1f5f9,
      floorColorHex: 0xcbd5e1,
      floorTileGrid: true,
      walls: [
        // Glass/Security partition separating Landside Check-in from Airside Boarding Gates (central walk-through)
        { x: -6.6, z: 0.4, w: 8.8, d: 0.28, h: 2.2, color: 0x94a3b8 },
        { x: 6.6, z: 0.4, w: 8.8, d: 0.28, h: 2.2, color: 0x94a3b8 },
      ],
      props: [
        {
          id: 'poi_exit',
          label: 'Exit Terminal to City',
          actionType: 'exit_door',
          propMeshType: 'door',
          x: 0,
          z: 7.75,
          w: 2.2,
          d: 0.4,
          collides: false,
          roomName: 'Terminal Entrance',
        },
        {
          id: 'apt_checkin_desk',
          label: 'Airline Check-In & Ticket Counter',
          actionType: 'airport_checkin',
          propMeshType: 'counter_desk',
          x: -5.8,
          z: 3.4,
          w: 4.6,
          d: 1.3,
          collides: true,
          roomName: 'Check-In Hall',
          accentHex: 0x0284c7,
        },
        {
          id: 'apt_agent_checkin',
          label: 'Ticketing & Check-In Agent',
          actionType: 'airport_checkin',
          propMeshType: 'npc_attendant',
          x: -5.8,
          z: 2.35,
          rotationY: 0,
          w: 0.9,
          d: 0.9,
          collides: false,
          roomName: 'Check-In Hall',
          accentHex: 0x0284c7,
        },
        {
          id: 'apt_baggage_claim',
          label: 'Baggage Claim Carousel (Collect Luggage)',
          actionType: 'airport_baggage',
          propMeshType: 'baggage_carousel',
          x: 6.2,
          z: 3.8,
          w: 4.4,
          d: 2.2,
          collides: true,
          roomName: 'Baggage Claim',
          accentHex: 0xf59e0b,
        },
        {
          id: 'apt_security_arch',
          label: 'Security Screening & X-Ray Belt',
          actionType: 'airport_security',
          propMeshType: 'xray_scanner',
          x: 0,
          z: 0.4,
          w: 3.6,
          d: 1.6,
          collides: false,
          roomName: 'Security Checkpoint',
          accentHex: 0x10b981,
        },
        {
          id: 'apt_agent_security',
          label: 'Aviation Security Officer',
          actionType: 'airport_security',
          propMeshType: 'npc_attendant',
          x: 2.1,
          z: 1.25,
          rotationY: -0.5,
          w: 0.9,
          d: 0.9,
          collides: false,
          roomName: 'Security Checkpoint',
          accentHex: 0x0f172a,
        },
        {
          id: 'apt_flight_board',
          label: 'Live Flight Departures Board',
          actionType: 'airport_board_plane',
          propMeshType: 'flight_board',
          x: -4.4,
          z: -2.6,
          w: 3.4,
          d: 0.65,
          collides: true,
          roomName: 'Departure Concourse',
          accentHex: 0xf59e0b,
        },
        {
          id: 'apt_boarding_gate',
          label: 'Gate A1 Boarding Bridge → Aircraft',
          actionType: 'airport_board_plane',
          propMeshType: 'elevator_door',
          x: 0,
          z: -7.55,
          w: 2.6,
          d: 0.5,
          collides: false,
          roomName: 'Boarding Gate A1',
          accentHex: 0x0284c7,
        },
        {
          id: 'apt_agent_gate',
          label: 'Gate Agent (Scan Boarding Pass)',
          actionType: 'airport_board_plane',
          propMeshType: 'npc_attendant',
          x: -1.75,
          z: -6.4,
          rotationY: 0.35,
          w: 0.9,
          d: 0.9,
          collides: false,
          roomName: 'Boarding Gate A1',
          accentHex: 0x0284c7,
        },
        {
          id: 'apt_vip_lounge',
          label: 'Executive Departure Lounge (+Rest)',
          actionType: 'sit_sofa',
          propMeshType: 'sofa',
          x: -7.8,
          z: -4.8,
          w: 3.2,
          d: 1.3,
          collides: true,
          roomName: 'VIP Lounge',
          accentHex: 0xd97706,
        },
        {
          id: 'apt_cafe',
          label: 'Terminal Cafe & Refreshments',
          actionType: 'order_food',
          propMeshType: 'dining_table',
          x: -8.0,
          z: -2.0,
          w: 1.8,
          d: 1.8,
          collides: true,
          roomName: 'Departure Cafe',
          accentHex: 0x10b981,
        },
        {
          id: 'apt_ops_office',
          label: 'Airport Control & Airline Management Desk',
          actionType: 'airport_ops',
          propMeshType: 'office_desk',
          x: 7.4,
          z: -3.2,
          w: 2.8,
          d: 1.3,
          collides: true,
          roomName: 'Airline Ops Office',
          accentHex: 0x0ea5e9,
        },
        {
          id: 'apt_window_jet',
          label: 'Parked Airliner on Apron (Board via Gate A1)',
          actionType: 'airport_board_plane',
          propMeshType: 'parked_jet',
          x: 4.8,
          z: -6.4,
          rotationY: -0.45,
          w: 3.6,
          d: 2.6,
          collides: true,
          roomName: 'Apron Stand 1',
          accentHex: 0x0284c7,
        },
      ],
      roomLabels: [
        { name: 'Check-In & Ticketing', x: -5.8, z: 5.0 },
        { name: 'Baggage Claim', x: 6.2, z: 5.4 },
        { name: 'Security Screening', x: 0, z: 1.6 },
        { name: 'Departure Concourse & Gate A1', x: 0, z: -4.4 },
      ],
    };
  }

  if (category === 'school') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xecfdf5,
      floorColorHex: 0xb45309,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'sch_podium', label: 'Attend Lecture (+Career Skill / Happiness)', actionType: 'study_desk', propMeshType: 'pulpit', x: 0, z: -4.8, w: 2.2, d: 1.2, collides: true, roomName: 'Lecture Hall', accentHex: 0x047857 },
        { id: 'sch_desk_1', label: 'Study Desk', actionType: 'study_desk', propMeshType: 'office_desk', x: -4.2, z: -0.6, w: 2.2, d: 1.1, collides: true, roomName: 'Classroom' },
        { id: 'sch_desk_2', label: 'Computer Lab Desk', actionType: 'study_desk', propMeshType: 'office_desk', x: 4.2, z: -0.6, w: 2.2, d: 1.1, collides: true, roomName: 'Classroom' },
        { id: 'sch_books', label: 'University Library Shelf', actionType: 'study_desk', propMeshType: 'shelf_rack', x: -7.2, z: -3.8, w: 1.2, d: 4.2, collides: true, roomName: 'Library' },
      ],
      roomLabels: [
        { name: 'Lecture Podium', x: 0, z: -5.8 },
        { name: 'Student Desks', x: 0, z: 1.2 },
      ],
    };
  }

  if (category === 'church' || category === 'mosque') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xfafaf9,
      floorColorHex: category === 'mosque' ? 0x065f46 : 0x7c2d12,
      floorTileGrid: false,
      walls: [],
      props: [
        exitProp,
        { id: 'wsp_altar', label: category === 'mosque' ? 'Pray & Reflect (+Peace / Happiness)' : 'Attend Service (+Peace / Happiness)', actionType: 'worship', propMeshType: 'pulpit', x: 0, z: -4.8, w: 2.6, d: 1.4, collides: true, roomName: 'Sanctuary', accentHex: 0xfbbf24 },
        { id: 'wsp_pew_l', label: 'Sanctuary Seating', actionType: 'sit_sofa', propMeshType: 'sofa', x: -4.2, z: -0.5, w: 3.4, d: 1.2, collides: true, roomName: 'Congregation' },
        { id: 'wsp_pew_r', label: 'Sanctuary Seating', actionType: 'sit_sofa', propMeshType: 'sofa', x: 4.2, z: -0.5, w: 3.4, d: 1.2, collides: true, roomName: 'Congregation' },
      ],
      roomLabels: [
        { name: category === 'mosque' ? 'Mihrab & Prayer Hall' : 'Altar & Sanctuary', x: 0, z: -5.6 },
      ],
    };
  }

  if (category === 'club') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0x1e1b4b,
      floorColorHex: 0x0f172a,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'club_dj', label: 'DJ Booth (Dance & Party)', actionType: 'club_bar', propMeshType: 'dj_booth', x: 0, z: -4.8, w: 4.0, d: 1.4, collides: true, roomName: 'DJ Stage', accentHex: 0xa855f7 },
        { id: 'club_bar', label: 'VIP Bottle & Cocktail Bar', actionType: 'order_food', propMeshType: 'counter_desk', x: -6.4, z: -0.5, rotationY: Math.PI / 2, w: 1.4, d: 4.6, collides: true, roomName: 'Bar', accentHex: 0xec4899 },
        { id: 'club_vip', label: 'VIP Velvet Booth', actionType: 'sit_sofa', propMeshType: 'sofa', x: 5.4, z: -0.5, w: 2.6, d: 1.4, collides: true, roomName: 'VIP Section' },
      ],
      roomLabels: [
        { name: 'Dance Floor & DJ', x: 0, z: -2.0 },
        { name: 'Cocktail Bar', x: -5.5, z: 1.5 },
      ],
    };
  }

  if (category === 'gym' || category === 'stadium') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0x18181b,
      floorColorHex: category === 'stadium' ? 0x15803d : 0x27272a,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'gym_run_1', label: 'Cardio Workout (+Health & Happiness)', actionType: 'gym_workout', propMeshType: 'treadmill', x: -4.5, z: -2.6, w: 1.4, d: 2.2, collides: true, roomName: 'Cardio Zone', accentHex: 0x10b981 },
        { id: 'gym_run_2', label: 'Strength Conditioning (+Health)', actionType: 'gym_workout', propMeshType: 'treadmill', x: 4.5, z: -2.6, w: 1.4, d: 2.2, collides: true, roomName: 'Weights Zone', accentHex: 0xf59e0b },
        { id: 'gym_bar', label: 'Protein & Cold Hydration Bar', actionType: 'order_food', propMeshType: 'counter_desk', x: 0, z: -5.0, w: 3.4, d: 1.1, collides: true, roomName: 'Juice Bar', accentHex: 0x0ea5e9 },
      ],
      roomLabels: [
        { name: category === 'stadium' ? 'Arena Training Turf' : 'Training Floor', x: 0, z: -1.5 },
      ],
    };
  }

  if (category === 'warehouse' || category === 'factory') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0x475569,
      floorColorHex: 0x64748b,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'wh_stack_1', label: 'Inspect Cargo Pallets (+Shift Pay)', actionType: 'warehouse_shift', propMeshType: 'pallet_stack', x: -4.8, z: -2.2, w: 2.6, d: 2.2, collides: true, roomName: 'Bay A', accentHex: 0xf59e0b },
        { id: 'wh_stack_2', label: 'Logistics Dispatch Rack', actionType: 'warehouse_shift', propMeshType: 'shelf_rack', x: 4.8, z: -2.2, w: 1.6, d: 4.6, collides: true, roomName: 'Bay B', accentHex: 0xd97706 },
        { id: 'wh_desk', label: 'Operations Foreman Desk', actionType: 'work_desk', propMeshType: 'office_desk', x: 0, z: -4.5, w: 2.6, d: 1.2, collides: true, roomName: 'Control Desk' },
      ],
      roomLabels: [
        { name: 'Cargo & Production Floor', x: 0, z: -1.5 },
      ],
    };
  }

  if (category === 'petrol_station') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xfef2f2,
      floorColorHex: 0xe2e8f0,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'fuel_till', label: 'Fuel Voucher & POS Counter', actionType: 'fuel_counter', propMeshType: 'counter_desk', x: 0, z: -4.2, w: 4.4, d: 1.2, collides: true, roomName: 'Station Mart', accentHex: 0xdc2626 },
        { id: 'fuel_drinks', label: 'Grab Chilled Drinks & Snacks', actionType: 'buy_groceries', propMeshType: 'fridge', x: 6.4, z: -3.8, w: 1.4, d: 1.1, collides: true, roomName: 'Cooler Wall', accentHex: 0x0ea5e9 },
      ],
      roomLabels: [
        { name: 'Mini Mart & Fuel POS', x: 0, z: -5.4 },
      ],
    };
  }

  if (category === 'dealership') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xf8fafc,
      floorColorHex: 0x1e293b,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'dlr_car', label: 'Inspect Showroom Flagship Vehicle', actionType: 'showroom_car', propMeshType: 'car_plinth', x: -3.5, z: -1.5, w: 4.0, d: 2.2, collides: true, roomName: 'Showroom', accentHex: 0x0284c7 },
        { id: 'dlr_desk', label: 'Sales & Financing Desk', actionType: 'work_desk', propMeshType: 'office_desk', x: 5.2, z: -3.2, w: 2.8, d: 1.3, collides: true, roomName: 'Sales Office' },
      ],
      roomLabels: [
        { name: 'Luxury Auto Showroom', x: -2.0, z: -4.2 },
      ],
    };
  }

  if (category === 'police' || category === 'gov') {
    return {
      category,
      title: params.name,
      width: 18,
      depth: 14,
      spawnX: 0,
      spawnZ: 5.1,
      wallColorHex: 0xf1f5f9,
      floorColorHex: 0xcbd5e1,
      floorTileGrid: true,
      walls: [],
      props: [
        exitProp,
        { id: 'civic_desk', label: category === 'police' ? 'Clearance & Desk Sergeant' : 'Civic Affairs & Permit Desk', actionType: 'police_service', propMeshType: 'counter_desk', x: 0, z: -3.8, w: 5.6, d: 1.3, collides: true, roomName: 'Front Desk', accentHex: category === 'police' ? 0x0284c7 : 0x059669 },
        { id: 'civic_bench', label: 'Waiting Bench', actionType: 'sit_sofa', propMeshType: 'sofa', x: -5.4, z: 1.5, w: 2.6, d: 1.1, collides: true, roomName: 'Lobby' },
      ],
      roomLabels: [
        { name: category === 'police' ? 'Command Counter' : 'Federal Ministry Desk', x: 0, z: -5.0 },
      ],
    };
  }

  // Default: Modern Office / TechHub
  return {
    category: 'office',
    title: params.name,
    width: 18,
    depth: 14,
    spawnX: 0,
    spawnZ: 5.1,
    wallColorHex: 0xf8fafc,
    floorColorHex: 0x475569,
    floorTileGrid: true,
    walls: [],
    props: [
      exitProp,
      { id: 'ofc_desk_1', label: 'Complete Freelance Sprint (+NGN)', actionType: 'work_desk', propMeshType: 'office_desk', x: -4.2, z: -2.2, w: 2.4, d: 1.2, collides: true, roomName: 'Work Pods', accentHex: 0x10b981 },
      { id: 'ofc_desk_2', label: 'Executive Conference Desk', actionType: 'work_desk', propMeshType: 'office_desk', x: 4.2, z: -2.2, w: 2.4, d: 1.2, collides: true, roomName: 'Executive Desk', accentHex: 0x0ea5e9 },
      { id: 'ofc_coffee', label: 'Refreshment Bar', actionType: 'use_fridge', propMeshType: 'fridge', x: 7.2, z: -5.2, w: 1.2, d: 1.0, collides: true, roomName: 'Break Corner', accentHex: 0xcbd5e1 },
    ],
    roomLabels: [
      { name: 'Workstations', x: 0, z: -3.5 },
    ],
  };
}
