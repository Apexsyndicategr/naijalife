import fs from 'fs';
import path from 'path';
import { EconomyEngine, majorToMinor } from './economyEngine';

const DEALER_DATA_DIR = path.resolve(process.cwd(), 'server_data');
const DEALER_DATA_FILE = path.join(DEALER_DATA_DIR, 'dealerships_state.json');

export interface DealershipTierSpec {
  id: 'boutique_lot' | 'flagship_gallery' | 'continental_megamall';
  name: string;
  floorsCount: number;
  startupCostNGN: number;
  licenseCostNGN: number;
  startupCostCAD: number;
  licenseCostCAD: number;
  baseSlots: number;
  description: string;
}

export const DEALERSHIP_TIERS: DealershipTierSpec[] = [
  {
    id: 'boutique_lot',
    name: 'Boutique Motor Lot',
    floorsCount: 1,
    startupCostNGN: 9_500_000,
    licenseCostNGN: 1_500_000,
    startupCostCAD: 10_000,
    licenseCostCAD: 1_600,
    baseSlots: 8,
    description: 'Clean corner showroom lot ideal for dependable sedans and fast-moving pre-owned rides.',
  },
  {
    id: 'flagship_gallery',
    name: 'Flagship Auto Gallery',
    floorsCount: 2,
    startupCostNGN: 24_000_000,
    licenseCostNGN: 3_000_000,
    startupCostCAD: 25_000,
    licenseCostCAD: 3_200,
    baseSlots: 20,
    description: 'Glass-walled multi-bay dealership with executive lounge and SUV display turntable.',
  },
  {
    id: 'continental_megamall',
    name: 'Continental Auto Megamall',
    floorsCount: 3,
    startupCostNGN: 58_000_000,
    licenseCostNGN: 6_000_000,
    startupCostCAD: 61_000,
    licenseCostCAD: 6_400,
    baseSlots: 50,
    description: 'Premier high-volume exotic, luxury SUV, and superbike emporium across Nigeria & Canada.',
  },
];

export interface WholesaleVehicleSpec {
  catalogId: string;
  name: string;
  brand: string;
  modelYear: number;
  condition: 'New' | 'Used';
  category: 'sedan' | 'suv' | 'truck' | 'superbike' | 'sports';
  icon: string;
  wholesaleNGN: number;
  suggestedNGN: number;
  wholesaleCAD: number;
  suggestedCAD: number;
  mileageKm: number;
  speedBonus: number;
  fuelCapacity: number;
  description: string;
}

export const WHOLESALE_VEHICLE_CATALOG: WholesaleVehicleSpec[] = [
  {
    catalogId: 'corolla_tokunbo',
    name: 'Toyota Corolla LE (Clean Title)',
    brand: 'Toyota',
    modelYear: 2021,
    condition: 'Used',
    category: 'sedan',
    icon: '🚗',
    wholesaleNGN: 9_200_000,
    suggestedNGN: 11_500_000,
    wholesaleCAD: 12_500,
    suggestedCAD: 15_400,
    mileageKm: 42000,
    speedBonus: 22,
    fuelCapacity: 100,
    description: 'Dependable daily commuter with icy AC and verified maintenance history.',
  },
  {
    catalogId: 'camry_xse_new',
    name: 'Toyota Camry XSE',
    brand: 'Toyota',
    modelYear: 2025,
    condition: 'New',
    category: 'sedan',
    icon: '🚘',
    wholesaleNGN: 24_000_000,
    suggestedNGN: 29_500_000,
    wholesaleCAD: 28_000,
    suggestedCAD: 34_200,
    mileageKm: 0,
    speedBonus: 32,
    fuelCapacity: 100,
    description: 'Brand-new zero-mileage sport sedan with panoramic roof and leather cockpit.',
  },
  {
    catalogId: 'accord_used',
    name: 'Honda Accord Touring',
    brand: 'Honda',
    modelYear: 2022,
    condition: 'Used',
    category: 'sedan',
    icon: '🚙',
    wholesaleNGN: 14_500_000,
    suggestedNGN: 17_800_000,
    wholesaleCAD: 18_000,
    suggestedCAD: 22_000,
    mileageKm: 28500,
    speedBonus: 28,
    fuelCapacity: 100,
    description: 'Low-mileage executive sedan prized for turbo responsiveness and highway comfort.',
  },
  {
    catalogId: 'lexus_rx350',
    name: 'Lexus RX 350 Luxury',
    brand: 'Lexus',
    modelYear: 2024,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 42_000_000,
    suggestedNGN: 51_000_000,
    wholesaleCAD: 46_000,
    suggestedCAD: 55_500,
    mileageKm: 0,
    speedBonus: 36,
    fuelCapacity: 120,
    description: 'Plush luxury midsize SUV built for smooth Victoria Island & downtown cruises.',
  },
  {
    catalogId: 'hilux_adventure',
    name: 'Toyota Hilux Adventure 4x4',
    brand: 'Toyota',
    modelYear: 2025,
    condition: 'New',
    category: 'truck',
    icon: '🛻',
    wholesaleNGN: 38_500_000,
    suggestedNGN: 46_000_000,
    wholesaleCAD: 41_000,
    suggestedCAD: 49_500,
    mileageKm: 0,
    speedBonus: 30,
    fuelCapacity: 140,
    description: 'Heavy-duty all-terrain double-cab pickup conquering city floodways and expressways.',
  },
  {
    catalogId: 'c300_amg',
    name: 'Mercedes-Benz C300 AMG Line',
    brand: 'Mercedes-Benz',
    modelYear: 2023,
    condition: 'Used',
    category: 'sedan',
    icon: '🏎️',
    wholesaleNGN: 34_000_000,
    suggestedNGN: 41_500_000,
    wholesaleCAD: 35_000,
    suggestedCAD: 43_000,
    mileageKm: 14200,
    speedBonus: 42,
    fuelCapacity: 100,
    description: 'Lightly driven executive coupe-styled sedan with Burmester audio & digital cluster.',
  },
  {
    catalogId: 'range_velar',
    name: 'Range Rover Velar Dynamic',
    brand: 'Land Rover',
    modelYear: 2025,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 74_000_000,
    suggestedNGN: 88_000_000,
    wholesaleCAD: 76_000,
    suggestedCAD: 90_000,
    mileageKm: 0,
    speedBonus: 45,
    fuelCapacity: 130,
    description: 'Commanding flagship British luxury SUV with flush door handles and air suspension.',
  },
  {
    catalogId: 'suzuki_gsxr',
    name: 'Suzuki GSX-R1000R Superbike',
    brand: 'Suzuki',
    modelYear: 2025,
    condition: 'New',
    category: 'superbike',
    icon: '🏍️',
    wholesaleNGN: 16_000_000,
    suggestedNGN: 20_500_000,
    wholesaleCAD: 17_500,
    suggestedCAD: 22_200,
    mileageKm: 0,
    speedBonus: 55,
    fuelCapacity: 70,
    description: 'Track-bred inline-four superbike engineered to slice past peak city congestion.',
  },
  {
    catalogId: 'gwagon_g63',
    name: 'Mercedes-AMG G63 V8',
    brand: 'Mercedes-Benz',
    modelYear: 2025,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 185_000_000,
    suggestedNGN: 220_000_000,
    wholesaleCAD: 192_000,
    suggestedCAD: 228_000,
    mileageKm: 0,
    speedBonus: 52,
    fuelCapacity: 150,
    description: 'Iconic hand-built twin-turbo V8 flagship — ultimate prestige across Lagos & Toronto.',
  },
];

export interface DealershipVehicleListing {
  vehicleId: string;
  catalogId: string;
  name: string;
  brand: string;
  modelYear: number;
  condition: 'New' | 'Used';
  category: WholesaleVehicleSpec['category'];
  icon: string;
  color: string;
  mileageKm: number;
  wholesaleNGN: number;
  wholesaleCAD: number;
  sellingNGN: number;
  sellingCAD: number;
  speedBonus: number;
  fuelCapacity: number;
  description: string;
  status: 'AVAILABLE' | 'SOLD';
  acquiredAt: string;
  soldToUid?: string;
  soldToUsername?: string;
  soldAt?: string;
  soldCurrency?: 'NGN' | 'CAD';
  soldPriceMajor?: number;
}

export interface DealershipLedgerEntry {
  id: string;
  type: 'STARTUP' | 'LICENSE' | 'WHOLESALE_BUY' | 'UPGRADE' | 'VEHICLE_SALE';
  description: string;
  amountMajor: number;
  currency: 'NGN' | 'CAD';
  direction: 'credit' | 'debit';
  profitMajor?: number;
  createdAt: string;
}

export interface PlayerDealership {
  id: string;
  ownerUid: string;
  ownerUsername: string;
  name: string;
  tagline: string;
  brandColor: string;
  tierId: DealershipTierSpec['id'];
  tierName: string;
  floorsCount: number;
  stateId: string;
  x: number;
  y: number;
  showroomLevel: number;
  maxSlots: number;
  inventory: DealershipVehicleListing[];
  ledger: DealershipLedgerEntry[];
  totalRevenueNGN: number;
  totalRevenueCAD: number;
  totalWholesaleSpentNGN: number;
  totalWholesaleSpentCAD: number;
  createdAt: string;
}

interface DealershipStoreShape {
  dealerships: PlayerDealership[];
  processedRequests: Record<string, any>;
}

export class DealershipEngine {
  private store: DealershipStoreShape;
  private purchasingVehicleIds = new Set<string>();

  constructor() {
    this.store = this.loadFromDisk();
  }

  private loadFromDisk(): DealershipStoreShape {
    try {
      if (!fs.existsSync(DEALER_DATA_DIR)) {
        fs.mkdirSync(DEALER_DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DEALER_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DEALER_DATA_FILE, 'utf8'));
        return {
          dealerships: Array.isArray(parsed?.dealerships) ? parsed.dealerships : [],
          processedRequests:
            parsed?.processedRequests && typeof parsed.processedRequests === 'object' ? parsed.processedRequests : {},
        };
      }
    } catch (err) {
      console.error('Failed loading dealerships store:', err);
    }
    return { dealerships: [], processedRequests: {} };
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(DEALER_DATA_DIR)) {
        fs.mkdirSync(DEALER_DATA_DIR, { recursive: true });
      }
      const reqKeys = Object.keys(this.store.processedRequests);
      if (reqKeys.length > 1500) {
        reqKeys.slice(0, reqKeys.length - 1000).forEach((k) => delete this.store.processedRequests[k]);
      }
      const tmp = `${DEALER_DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
      fs.renameSync(tmp, DEALER_DATA_FILE);
    } catch (err) {
      console.error('Failed saving dealerships store:', err);
    }
  }

  public getPublicState(uid?: string) {
    return {
      tiers: DEALERSHIP_TIERS,
      wholesaleCatalog: WHOLESALE_VEHICLE_CATALOG,
      dealerships: this.store.dealerships,
      myDealerships: uid ? this.store.dealerships.filter((d) => d.ownerUid === uid) : [],
    };
  }

  public establishDealership(params: {
    uid: string;
    username: string;
    name: string;
    tagline?: string;
    brandColor?: string;
    tierId: DealershipTierSpec['id'];
    stateId: string;
    x?: number;
    y?: number;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; dealership?: PlayerDealership; account?: any; licenseDocument?: any } {
    const cleanName = String(params.name || '').trim();
    if (cleanName.length < 3 || cleanName.length > 64) {
      return { ok: false, error: 'Dealership name must be 3 to 64 characters.' };
    }
    const tier = DEALERSHIP_TIERS.find((t) => t.id === params.tierId);
    if (!tier) return { ok: false, error: 'Invalid dealership tier.' };

    if (params.requestId && this.store.processedRequests[params.requestId]) {
      return {
        ok: true,
        dealership: this.store.processedRequests[params.requestId].dealership,
        account: params.economy.getAccount(params.uid),
      };
    }

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const startupMajor = currency === 'CAD' ? tier.startupCostCAD : tier.startupCostNGN;
    const licenseMajor = currency === 'CAD' ? tier.licenseCostCAD : tier.licenseCostNGN;
    const totalMajor = startupMajor + licenseMajor;

    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(totalMajor),
      title: `Established Dealership: ${cleanName} (${tier.name})`,
      category: 'business',
      counterparty: 'Motor Vehicle Registry',
      requestId: params.requestId || `DLR_EST_${Date.now()}`,
    });
    if (!debitRes.ok) {
      return { ok: false, error: debitRes.error || 'Insufficient funds to launch dealership.' };
    }

    const now = Date.now();
    const id = `usr_dealership_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const coordX = Math.max(14, Math.min(86, Number(params.x ?? (24 + (this.store.dealerships.length * 15) % 52))));
    const coordY = Math.max(14, Math.min(86, Number(params.y ?? (34 + (this.store.dealerships.length * 11) % 44))));

    const dealership: PlayerDealership = {
      id,
      ownerUid: params.uid,
      ownerUsername: params.username || 'citizen',
      name: cleanName,
      tagline: String(params.tagline || 'Verified Clean Title & Factory Warranty Motors').trim().slice(0, 90),
      brandColor: String(params.brandColor || '#0284c7'),
      tierId: tier.id,
      tierName: tier.name,
      floorsCount: tier.floorsCount,
      stateId: String(params.stateId || 'lagos').toLowerCase(),
      x: coordX,
      y: coordY,
      showroomLevel: 1,
      maxSlots: tier.baseSlots,
      inventory: [],
      ledger: [
        {
          id: `dled_st_${now}`,
          type: 'STARTUP',
          description: `3D Auto Showroom built (${tier.name})`,
          amountMajor: startupMajor,
          currency,
          direction: 'debit',
          createdAt: new Date(now).toISOString(),
        },
        {
          id: `dled_lic_${now}`,
          type: 'LICENSE',
          description: `Licensed Motor Dealer Permit (${cleanName})`,
          amountMajor: licenseMajor,
          currency,
          direction: 'debit',
          createdAt: new Date(now).toISOString(),
        },
      ],
      totalRevenueNGN: 0,
      totalRevenueCAD: 0,
      totalWholesaleSpentNGN: currency === 'NGN' ? totalMajor : 0,
      totalWholesaleSpentCAD: currency === 'CAD' ? totalMajor : 0,
      createdAt: new Date(now).toISOString(),
    };

    this.store.dealerships.unshift(dealership);
    const licenseDocument = {
      id: `doc_dealer_license_${id}`,
      title: `Auto Dealer Trade License — ${cleanName}`,
      type: 'certificate' as const,
      issuedBy: 'Naija Life Vehicle Trade Board',
      issueDate: new Date(now).toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' }),
      serialNo: `DLR-${now.toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`,
      verified: true,
      details: `${tier.name} authorized in ${dealership.stateId.toUpperCase()} for @${dealership.ownerUsername}.`,
    };

    if (params.requestId) {
      this.store.processedRequests[params.requestId] = { dealership };
    }
    this.saveToDisk();

    return { ok: true, dealership, account: debitRes.account, licenseDocument };
  }

  public buyWholesaleVehicle(params: {
    uid: string;
    dealershipId: string;
    catalogId: string;
    color?: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; dealership?: PlayerDealership; listing?: DealershipVehicleListing; account?: any } {
    const dlr = this.store.dealerships.find((d) => d.id === params.dealershipId);
    if (!dlr) return { ok: false, error: 'Dealership not found.' };
    if (dlr.ownerUid !== params.uid) return { ok: false, error: 'Only the dealership owner can purchase wholesale stock.' };

    const activeCount = dlr.inventory.filter((v) => v.status === 'AVAILABLE').length;
    if (activeCount >= dlr.maxSlots) {
      return { ok: false, error: `Showroom capacity (${dlr.maxSlots} vehicles) full. Upgrade showroom capacity first.` };
    }

    const spec = WHOLESALE_VEHICLE_CATALOG.find((v) => v.catalogId === params.catalogId);
    if (!spec) return { ok: false, error: 'Wholesale vehicle model not found.' };

    if (params.requestId && this.store.processedRequests[params.requestId]) {
      return {
        ok: true,
        dealership: dlr,
        listing: this.store.processedRequests[params.requestId].listing,
        account: params.economy.getAccount(params.uid),
      };
    }

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const costMajor = currency === 'CAD' ? spec.wholesaleCAD : spec.wholesaleNGN;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(costMajor),
      title: `Wholesale Stock: ${spec.name} for ${dlr.name}`,
      category: 'business',
      counterparty: `${spec.brand} Wholesale Port`,
      requestId: params.requestId || `DLR_WHL_${Date.now()}`,
    });
    if (!debitRes.ok) return { ok: false, error: debitRes.error };

    const now = Date.now();
    const listing: DealershipVehicleListing = {
      vehicleId: `veh_${now}_${Math.random().toString(36).slice(2, 7)}`,
      catalogId: spec.catalogId,
      name: spec.name,
      brand: spec.brand,
      modelYear: spec.modelYear,
      condition: spec.condition,
      category: spec.category,
      icon: spec.icon,
      color: String(params.color || 'Pearl White'),
      mileageKm: spec.mileageKm,
      wholesaleNGN: spec.wholesaleNGN,
      wholesaleCAD: spec.wholesaleCAD,
      sellingNGN: spec.suggestedNGN,
      sellingCAD: spec.suggestedCAD,
      speedBonus: spec.speedBonus,
      fuelCapacity: spec.fuelCapacity,
      description: spec.description,
      status: 'AVAILABLE',
      acquiredAt: new Date(now).toISOString(),
    };

    // Stored STRICTLY inside dealership showroom inventory — never inside owner's personal ownedVehicles garage
    dlr.inventory.unshift(listing);
    dlr.ledger.unshift({
      id: `dled_whl_${now}`,
      type: 'WHOLESALE_BUY',
      description: `Stocked ${spec.name} (${spec.condition}) into ${dlr.name} showroom`,
      amountMajor: costMajor,
      currency,
      direction: 'debit',
      createdAt: new Date(now).toISOString(),
    });
    if (currency === 'NGN') dlr.totalWholesaleSpentNGN += costMajor;
    else dlr.totalWholesaleSpentCAD += costMajor;

    if (params.requestId) {
      this.store.processedRequests[params.requestId] = { listing };
    }
    this.saveToDisk();

    return { ok: true, dealership: dlr, listing, account: debitRes.account };
  }

  public updateListing(params: {
    uid: string;
    dealershipId: string;
    vehicleId: string;
    sellingNGN?: number;
    sellingCAD?: number;
    condition?: 'New' | 'Used';
    description?: string;
    color?: string;
  }): { ok: boolean; error?: string; dealership?: PlayerDealership; listing?: DealershipVehicleListing } {
    const dlr = this.store.dealerships.find((d) => d.id === params.dealershipId);
    if (!dlr) return { ok: false, error: 'Dealership not found.' };
    if (dlr.ownerUid !== params.uid) return { ok: false, error: 'Only the dealership owner can edit listings.' };
    const listing = dlr.inventory.find((v) => v.vehicleId === params.vehicleId);
    if (!listing) return { ok: false, error: 'Vehicle listing not found.' };
    if (listing.status !== 'AVAILABLE') return { ok: false, error: 'Cannot edit an already sold vehicle.' };

    if (Number.isFinite(params.sellingNGN) && Number(params.sellingNGN) >= 100_000) {
      listing.sellingNGN = Math.round(Number(params.sellingNGN));
    }
    if (Number.isFinite(params.sellingCAD) && Number(params.sellingCAD) >= 250) {
      listing.sellingCAD = Math.round(Number(params.sellingCAD));
    }
    if (params.condition === 'New' || params.condition === 'Used') {
      listing.condition = params.condition;
    }
    if (typeof params.description === 'string' && params.description.trim()) {
      listing.description = params.description.trim().slice(0, 180);
    }
    if (typeof params.color === 'string' && params.color.trim()) {
      listing.color = params.color.trim().slice(0, 32);
    }

    this.saveToDisk();
    return { ok: true, dealership: dlr, listing };
  }

  public upgradeShowroom(params: {
    uid: string;
    dealershipId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; dealership?: PlayerDealership; account?: any } {
    const dlr = this.store.dealerships.find((d) => d.id === params.dealershipId);
    if (!dlr) return { ok: false, error: 'Dealership not found.' };
    if (dlr.ownerUid !== params.uid) return { ok: false, error: 'Only owner can expand showroom.' };
    if (dlr.showroomLevel >= 5) return { ok: false, error: 'Showroom is already at maximum Tier 5.' };

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const costMajor = currency === 'CAD' ? dlr.showroomLevel * 4_500 : dlr.showroomLevel * 4_200_000;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(costMajor),
      title: `Dealership Showroom Expansion Tier ${dlr.showroomLevel + 1} (${dlr.name})`,
      category: 'business',
      counterparty: 'Auto Showroom Architects',
      requestId: params.requestId || `DLR_UPG_${Date.now()}`,
    });
    if (!debitRes.ok) return { ok: false, error: debitRes.error };

    dlr.showroomLevel += 1;
    dlr.maxSlots += 8;
    dlr.floorsCount = Math.min(4, dlr.floorsCount + 1);
    dlr.ledger.unshift({
      id: `dled_upg_${Date.now()}`,
      type: 'UPGRADE',
      description: `Expanded showroom to Tier ${dlr.showroomLevel} (+8 vehicle bays)`,
      amountMajor: costMajor,
      currency,
      direction: 'debit',
      createdAt: new Date().toISOString(),
    });
    if (currency === 'NGN') dlr.totalWholesaleSpentNGN += costMajor;
    else dlr.totalWholesaleSpentCAD += costMajor;

    this.saveToDisk();
    return { ok: true, dealership: dlr, account: debitRes.account };
  }

  public buyPublicVehicle(params: {
    uid: string;
    username: string;
    dealershipId: string;
    vehicleId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): {
    ok: boolean;
    conflict?: boolean;
    error?: string;
    dealership?: PlayerDealership;
    listing?: DealershipVehicleListing;
    buyerVehicleAsset?: any;
    account?: any;
  } {
    if (this.purchasingVehicleIds.has(params.vehicleId)) {
      return {
        ok: false,
        conflict: true,
        error: 'Vehicle purchase already in progress by another buyer. No funds charged.',
      };
    }

    this.purchasingVehicleIds.add(params.vehicleId);
    try {
      const dlr = this.store.dealerships.find((d) => d.id === params.dealershipId);
      if (!dlr) return { ok: false, error: 'Dealership not found.' };

      const listing = dlr.inventory.find((v) => v.vehicleId === params.vehicleId);
      if (!listing) return { ok: false, error: 'Vehicle not found in showroom.' };

      if (listing.status !== 'AVAILABLE') {
        return {
          ok: false,
          conflict: true,
          error: `This ${listing.name} has already been sold! No funds charged.`,
        };
      }

      if (dlr.ownerUid === params.uid) {
        return { ok: false, error: 'Dealership owners cannot purchase their own showroom listing.' };
      }

      const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
      const salePriceMajor = currency === 'CAD' ? listing.sellingCAD : listing.sellingNGN;
      const wholesaleCostMajor = currency === 'CAD' ? listing.wholesaleCAD : listing.wholesaleNGN;
      const priceMinor = majorToMinor(salePriceMajor);

      params.economy.ensureAccount({
        uid: dlr.ownerUid,
        username: dlr.ownerUsername,
      });

      const txRef = params.requestId || `DLR_BUY_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const debitRes = params.economy.debit({
        uid: params.uid,
        currency,
        amountMinor: priceMinor,
        title: `Purchased ${listing.modelYear} ${listing.name} from ${dlr.name}`,
        category: 'vehicle',
        counterparty: dlr.name,
        requestId: `${txRef}_deb`,
      });
      if (!debitRes.ok) {
        return { ok: false, error: debitRes.error || 'Insufficient funds to buy vehicle.' };
      }

      const creditRes = params.economy.credit({
        uid: dlr.ownerUid,
        currency,
        amountMinor: priceMinor,
        title: `Showroom Sale: ${listing.name} to @${params.username}`,
        category: 'business',
        counterparty: `@${params.username}`,
        requestId: `${txRef}_cred`,
      });
      if (!creditRes.ok) {
        params.economy.credit({
          uid: params.uid,
          currency,
          amountMinor: priceMinor,
          title: `Refund: Vehicle settlement error (${listing.name})`,
          category: 'refund',
          requestId: `${txRef}_rb`,
        });
        return { ok: false, error: 'Could not settle payment to dealer. Buyer funds refunded.' };
      }

      listing.status = 'SOLD';
      listing.soldToUid = params.uid;
      listing.soldToUsername = params.username;
      listing.soldAt = new Date().toISOString();
      listing.soldCurrency = currency;
      listing.soldPriceMajor = salePriceMajor;

      const profitMajor = salePriceMajor - wholesaleCostMajor;
      dlr.ledger.unshift({
        id: `dled_sale_${Date.now()}`,
        type: 'VEHICLE_SALE',
        description: `Sold ${listing.modelYear} ${listing.name} to @${params.username}`,
        amountMajor: salePriceMajor,
        currency,
        direction: 'credit',
        profitMajor,
        createdAt: new Date().toISOString(),
      });
      if (currency === 'NGN') dlr.totalRevenueNGN += salePriceMajor;
      else dlr.totalRevenueCAD += salePriceMajor;

      const buyerVehicleAsset = {
        id: listing.vehicleId,
        name: `${listing.modelYear} ${listing.name} (${listing.color})`,
        type:
          listing.category === 'superbike'
            ? 'motorcycle'
            : listing.category === 'suv' || listing.category === 'truck'
            ? 'suv'
            : 'sedan',
        price: salePriceMajor,
        icon: listing.icon,
        speedBonus: listing.speedBonus,
        fuelLevel: listing.fuelCapacity,
        condition: 100,
        mileageKm: listing.mileageKm,
        purchasedFromDealership: dlr.name,
        isOwned: true,
      };

      const buyerAcc = params.economy.getAccount(params.uid);
      if (buyerAcc) {
        buyerAcc.ownedVehicles = Array.isArray(buyerAcc.ownedVehicles) ? buyerAcc.ownedVehicles : [];
        buyerAcc.ownedVehicles.push(buyerVehicleAsset);
        buyerAcc.inventory = Array.isArray(buyerAcc.inventory) ? buyerAcc.inventory : [];
        buyerAcc.inventory.push(`${buyerVehicleAsset.name} Key`);
      }

      this.saveToDisk();
      return {
        ok: true,
        dealership: dlr,
        listing,
        buyerVehicleAsset,
        account: params.economy.getAccount(params.uid),
      };
    } finally {
      this.purchasingVehicleIds.delete(params.vehicleId);
    }
  }
}

export const dealershipEngine = new DealershipEngine();
