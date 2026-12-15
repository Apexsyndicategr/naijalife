/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { EconomyEngine } from './economyEngine.ts';
import { majorToMinor } from '../utils/bigMoney.ts';
import {
  PET_CATALOG,
  PET_CARE_SHOP,
  PetCareActionId,
  PetSpeciesCatalog,
} from '../data/interactivePetsCatalog.ts';

export { PET_CATALOG };

import { LAPTOP_CATALOG, LaptopCatalogItem } from '../data/laptopCatalog.ts';

export { LAPTOP_CATALOG, type LaptopCatalogItem };

// =========================================================================
// 2. NAIJA RIDE (3 DISTINCT COMPANIES - STRICT >= 40,000 NGN MIN FARE)
// =========================================================================
export interface RideCompanyDef {
  id: 'ekogo' | 'swiftcab' | 'mapleride';
  name: string;
  tagline: string;
  color: string;
  rating: number;
  baseNGN: number;
  perUnitNGN: number;
  baseCAD: number;
  perUnitCAD: number;
  tierLabel: string;
  etaMins: number;
}

export const RIDE_COMPANIES: RideCompanyDef[] = [
  {
    id: 'ekogo',
    name: 'EkoGo',
    tagline: 'Standard City Sedan Dispatch',
    color: '#10b981',
    rating: 4.7,
    baseNGN: 40000,
    perUnitNGN: 1450,
    baseCAD: 45,
    perUnitCAD: 2.35,
    tierLabel: 'Economy Sedan',
    etaMins: 4,
  },
  {
    id: 'swiftcab',
    name: 'SwiftCab',
    tagline: 'AC Priority Comfort Sedan',
    color: '#f59e0b',
    rating: 4.9,
    baseNGN: 48500,
    perUnitNGN: 1850,
    baseCAD: 58,
    perUnitCAD: 2.95,
    tierLabel: 'Comfort Class',
    etaMins: 2,
  },
  {
    id: 'mapleride',
    name: 'RoyalLux Ride',
    tagline: 'Executive Armored SUV Chauffeur',
    color: '#38bdf8',
    rating: 4.95,
    baseNGN: 68000,
    perUnitNGN: 2650,
    baseCAD: 88,
    perUnitCAD: 4.2,
    tierLabel: 'Executive SUV',
    etaMins: 3,
  },
];

export interface RideBookingRecord {
  id: string;
  uid: string;
  companyId: RideCompanyDef['id'];
  companyName: string;
  country: 'nigeria' | 'canada';
  pickup: string;
  destination: string;
  distanceKm: number;
  trafficLabel?: string;
  trafficMultiplier?: number;
  fareMajor: number;
  currency: 'NGN' | 'CAD';
  status: 'SEARCHING' | 'DRIVER_EN_ROUTE' | 'IN_TRANSIT' | 'COMPLETED';
  driverName: string;
  vehiclePlate: string;
  createdAt: number;
}

export interface OwnedPetRecord {
  id: string;
  uid: string;
  speciesId: string;
  species: PetSpeciesCatalog['species'];
  breedName: string;
  petName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  hunger: number; // 0-100
  happiness: number; // 0-100
  health: number; // 0-100
  energy: number; // 0-100
  ageDays: number;
  adoptedAt: number;
  lastCareAt: number;
}

// =========================================================================
// 4. INSURANCE PLANS & POLICIES
// =========================================================================
export type InsuranceCategory = 'vehicle' | 'home' | 'health' | 'business' | 'property';

export interface InsurancePlanDef {
  id: string;
  category: InsuranceCategory;
  name: string;
  provider: string;
  premiumNGN: number;
  premiumCAD: number;
  coverageCapNGN: number;
  coverageCapCAD: number;
  deductiblePct: number;
  durationDays: number;
  benefits: string[];
}

export const INSURANCE_PLANS: InsurancePlanDef[] = [
  { id: 'ins_vehicle', category: 'vehicle', name: 'Comprehensive Auto Shield', provider: 'AXA Mansard / Intact', premiumNGN: 45000, premiumCAD: 120, coverageCapNGN: 15000000, coverageCapCAD: 35000, deductiblePct: 10, durationDays: 30, benefits: ['Collision & road damage reimbursement', 'Theft protection on active vehicle'] },
  { id: 'ins_home', category: 'home', name: 'Home & Contents Protect', provider: 'Leadway Assurance', premiumNGN: 65000, premiumCAD: 145, coverageCapNGN: 25000000, coverageCapCAD: 55000, deductiblePct: 5, durationDays: 30, benefits: ['Power surge & fire repair cover', 'Residential furniture coverage'] },
  { id: 'ins_health', category: 'health', name: 'Prime Health HMO + OHIP Care', provider: 'Hygeia / SunLife', premiumNGN: 28000, premiumCAD: 85, coverageCapNGN: 5000000, coverageCapCAD: 20000, deductiblePct: 0, durationDays: 30, benefits: ['Emergency clinic & hospital bill reimbursement', 'Zero deductible checkups'] },
  { id: 'ins_business', category: 'business', name: 'Empire Venture Continuity', provider: 'AIICO Corporate', premiumNGN: 110000, premiumCAD: 220, coverageCapNGN: 40000000, coverageCapCAD: 85000, deductiblePct: 8, durationDays: 30, benefits: ['Inventory & supply chain recovery', 'Commercial liability protection'] },
  { id: 'ins_property', category: 'property', name: 'Real Estate Title & Landlord Guard', provider: 'Custodian PLC', premiumNGN: 95000, premiumCAD: 195, coverageCapNGN: 60000000, coverageCapCAD: 120000, deductiblePct: 10, durationDays: 30, benefits: ['Structural storm damage claim', 'Rental interruption compensation'] },
];

export interface InsurancePolicyRecord {
  id: string;
  uid: string;
  planId: string;
  category: InsuranceCategory;
  name: string;
  currency: 'NGN' | 'CAD';
  coverageCapMajor: number;
  deductiblePct: number;
  purchasedAt: number;
  expiresAt: number;
  claimsHistory: Array<{
    id: string;
    incidentKey: string;
    reason: string;
    requestedMajor: number;
    payoutMajor: number;
    status: 'APPROVED' | 'REJECTED';
    note: string;
    createdAt: number;
  }>;
}

export interface LifestyleState {
  rides: RideBookingRecord[];
  pets: OwnedPetRecord[];
  policies: InsurancePolicyRecord[];
}

export class LifestyleEngine {
  private filePath: string;
  public state: LifestyleState;

  constructor(dbDir: string) {
    this.filePath = path.resolve(dbDir, 'lifestyle_state.json');
    this.state = this.load();
  }

  private load(): LifestyleState {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        return {
          rides: Array.isArray(parsed.rides) ? parsed.rides : [],
          pets: Array.isArray(parsed.pets) ? parsed.pets : [],
          policies: Array.isArray(parsed.policies) ? parsed.policies : [],
        };
      }
    } catch (err) {
      console.error('Error loading lifestyle state:', err);
    }
    return { rides: [], pets: [], policies: [] };
  }

  public save(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('Error saving lifestyle state:', err);
    }
  }

  // ---- LAPTOPS, FREELANCE & CODING CAREER ----
  public buyLaptop(params: {
    uid: string;
    laptopId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; alreadyOwned?: boolean; duplicate?: boolean; account?: any; laptop?: LaptopCatalogItem } {
    const cached = params.economy.getIdempotent(params.requestId);
    if (cached && cached.ok) {
      return { ok: true, duplicate: true, account: params.economy.store.accountsByUid[params.uid] || cached.account, laptop: cached.laptop };
    }

    const item = LAPTOP_CATALOG.find((l) => l.id === params.laptopId);
    if (!item) return { ok: false, error: 'Laptop model not found.' };
    const acc = params.economy.store.accountsByUid[params.uid];
    if (!acc) return { ok: false, error: 'Account not initialized.' };

    if (!Array.isArray(acc.ownedLaptops)) acc.ownedLaptops = [];
    if (!Array.isArray(acc.inventory)) acc.inventory = [];

    if (acc.ownedLaptops.includes(item.id)) {
      return {
        ok: false,
        alreadyOwned: true,
        error: `You already own ${item.name}! Launch Laptop OS or select it in Inventory.`,
        account: acc,
        laptop: item,
      };
    }

    const price = params.currency === 'CAD' ? item.priceCAD : item.priceNGN;
    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(price),
      title: `Device Store: ${item.name}`,
      category: 'luxury',
      recipientOrSender: `${item.brand} Authorized Store`,
      requestId: params.requestId,
    });
    if (!debit.ok || !debit.account) return { ok: false, error: debit.error };

    debit.account.ownedLaptops = Array.from(new Set([...(debit.account.ownedLaptops || []), item.id]));
    debit.account.activeLaptopId = item.id;
    const invLabel = `${item.name} (Laptop)`;
    const curInv = Array.isArray(debit.account.inventory) ? debit.account.inventory : [];
    if (!curInv.includes(invLabel)) {
      debit.account.inventory = [invLabel, ...curInv];
    }
    params.economy.saveIdempotent(params.requestId, { ok: true, account: debit.account, laptop: item });
    params.economy.save();
    return { ok: true, account: debit.account, laptop: item };
  }

  public selectActiveLaptop(params: {
    uid: string;
    laptopId: string;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: any } {
    const acc = params.economy.store.accountsByUid[params.uid];
    if (!acc) return { ok: false, error: 'Account not initialized.' };
    if (!Array.isArray(acc.ownedLaptops) || !acc.ownedLaptops.includes(params.laptopId)) {
      return { ok: false, error: 'You do not own this laptop model.' };
    }
    acc.activeLaptopId = params.laptopId;
    params.economy.save();
    return { ok: true, account: acc };
  }

  public recordCodingCompletion(params: {
    uid: string;
    challengeId: string;
    xpGain: number;
    isCyberMission?: boolean;
    rewardNGN?: number;
    rewardCAD?: number;
    currency?: 'NGN' | 'CAD';
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: any; level: number; xp: number; cyberUnlocked: boolean } {
    const acc = params.economy.store.accountsByUid[params.uid];
    if (!acc) return { ok: false, error: 'Account not initialized.', level: 1, xp: 0, cyberUnlocked: false };

    if (params.isCyberMission && acc.codingLevel < 7) {
      return {
        ok: false,
        error: `Cybersecurity Defense Career unlocks at Coding Level 7 (current: Level ${acc.codingLevel}).`,
        level: acc.codingLevel,
        xp: acc.codingXp,
        cyberUnlocked: false,
      };
    }

    if (!acc.completedCodingChallenges.includes(params.challengeId)) {
      acc.completedCodingChallenges.push(params.challengeId);
      acc.codingXp += Math.max(25, Math.min(400, params.xpGain));
      acc.codingLevel = Math.max(1, Math.floor(acc.codingXp / 150) + 1);
    }

    if (params.isCyberMission && !acc.completedCyberMissions.includes(params.challengeId)) {
      acc.completedCyberMissions.push(params.challengeId);
      const curr: 'NGN' | 'CAD' = params.currency === 'CAD' ? 'CAD' : 'NGN';
      const bounty = curr === 'CAD' ? (params.rewardCAD || 350) : (params.rewardNGN || 180000);
      params.economy.creditMinor({
        uid: params.uid,
        currency: curr,
        amountMinor: majorToMinor(bounty),
        title: `Cyber Defense Bounty (${params.challengeId})`,
        category: 'career',
        recipientOrSender: 'Apex Cyber Defense Command',
        persist: false,
      });
    }
    params.economy.save();
    return {
      ok: true,
      account: acc,
      level: acc.codingLevel,
      xp: acc.codingXp,
      cyberUnlocked: acc.codingLevel >= 7,
    };
  }

  public recordFreelanceCompletion(params: {
    uid: string;
    contractId: string;
    contractTitle: string;
    clientName: string;
    currency: 'NGN' | 'CAD';
    rewardMajor: number;
    xpGain: number;
    requestId?: string;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: any; rewardMajor?: number } {
    const cached = params.economy.getIdempotent(params.requestId);
    if (cached && cached.ok) return { ...cached, account: params.economy.store.accountsByUid[params.uid] || cached.account };

    const acc = params.economy.store.accountsByUid[params.uid];
    if (!acc) return { ok: false, error: 'Account not initialized.' };
    if (!Array.isArray(acc.ownedLaptops) || acc.ownedLaptops.length === 0) {
      return { ok: false, error: 'Own a laptop first to run remote freelance contracts.' };
    }
    const cleanReward = Math.max(10, Math.min(25000000, Number(params.rewardMajor) || 0));
    const credit = params.economy.creditMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(cleanReward),
      title: `Freelance Payout: ${params.contractTitle.slice(0, 64)}`,
      category: 'career',
      recipientOrSender: params.clientName.slice(0, 48) || 'Remote Tech Client',
      requestId: params.requestId,
      persist: false,
    });
    if (!credit.ok || !credit.account) return { ok: false, error: credit.error || 'Payout failed.' };

    credit.account.codingXp = Number(credit.account.codingXp || 0) + Math.max(20, Math.min(300, Number(params.xpGain) || 60));
    credit.account.codingLevel = Math.max(1, Math.floor(credit.account.codingXp / 150) + 1);
    const result = { ok: true, account: credit.account, rewardMajor: cleanReward };
    params.economy.saveIdempotent(params.requestId, result);
    params.economy.save();
    return result;
  }

  public runUndergroundCyberOp(params: {
    uid: string;
    opId: string;
    opName: string;
    puzzleCorrect: boolean;
    riskPct: number;
    rewardNGN: number;
    rewardCAD: number;
    penaltyNGN: number;
    penaltyCAD: number;
    currency: 'NGN' | 'CAD';
    requestId?: string;
    economy: EconomyEngine;
  }): {
    ok: boolean;
    outcome?: 'SUCCESS' | 'DETECTED';
    deltaMajor?: number;
    xpDelta?: number;
    healthDelta?: number;
    happinessDelta?: number;
    message?: string;
    account?: any;
    error?: string;
  } {
    const cached = params.economy.getIdempotent(params.requestId);
    if (cached && cached.ok) return { ...cached, account: params.economy.store.accountsByUid[params.uid] || cached.account };

    const acc = params.economy.store.accountsByUid[params.uid];
    if (!acc) return { ok: false, error: 'Account not initialized.' };
    if (!Array.isArray(acc.ownedLaptops) || acc.ownedLaptops.length === 0) {
      return { ok: false, error: 'Laptop hardware required for Terminal Ops.' };
    }

    // Abstract risk & puzzle simulation (purely fictional signal/protocol gameplay)
    const clampedRisk = Math.max(10, Math.min(85, Number(params.riskPct) || 35));
    const effectiveSuccessProb = params.puzzleCorrect
      ? Math.max(0.25, (100 - clampedRisk * 0.7) / 100)
      : 0.15;
    const isSuccess = Math.random() < effectiveSuccessProb;

    if (isSuccess) {
      const payout = params.currency === 'CAD' ? Math.max(50, params.rewardCAD) : Math.max(25000, params.rewardNGN);
      const credit = params.economy.creditMinor({
        uid: params.uid,
        currency: params.currency,
        amountMinor: majorToMinor(payout),
        title: `Cyber Node Simulation Bounty: ${params.opName.slice(0, 48)}`,
        category: 'career',
        recipientOrSender: 'Zero-Day Sandbox Relay',
        requestId: params.requestId,
        persist: false,
      });
      if (!credit.ok || !credit.account) return { ok: false, error: credit.error };
      credit.account.codingXp = Number(credit.account.codingXp || 0) + 95;
      credit.account.codingLevel = Math.max(1, Math.floor(credit.account.codingXp / 150) + 1);
      if (!credit.account.completedCyberMissions.includes(params.opId)) {
        credit.account.completedCyberMissions.push(params.opId);
      }
      const res = {
        ok: true,
        outcome: 'SUCCESS' as const,
        deltaMajor: payout,
        xpDelta: 95,
        healthDelta: -4,
        happinessDelta: 14,
        message: `Signal node cleared! Credited ${params.currency === 'CAD' ? `$${payout.toLocaleString()} CAD` : `₦${payout.toLocaleString()}`}.`,
        account: credit.account,
      };
      params.economy.saveIdempotent(params.requestId, res);
      params.economy.save();
      return res;
    } else {
      const fine = params.currency === 'CAD' ? Math.max(20, params.penaltyCAD) : Math.max(10000, params.penaltyNGN);
      // Cap deduction at current balance if lower so trace fine never throws error on empty wallet
      const curMinor = BigInt(params.currency === 'CAD' ? acc.cadCents : acc.ngnKobo);
      const reqMinor = majorToMinor(fine);
      const actualFineMinor = curMinor >= reqMinor ? reqMinor : curMinor;
      let nextAcc = acc;
      if (actualFineMinor > 0n) {
        const deb = params.economy.debitMinor({
          uid: params.uid,
          currency: params.currency,
          amountMinor: actualFineMinor,
          title: `Firewall Counter-Trace Penalty: ${params.opName.slice(0, 45)}`,
          category: 'general',
          recipientOrSender: 'Sandbox Trace Mitigation',
          requestId: params.requestId,
          persist: false,
        });
        if (deb.account) nextAcc = deb.account;
      }
      params.economy.save();
      const res = {
        ok: true,
        outcome: 'DETECTED' as const,
        deltaMajor: -Number(actualFineMinor / 100n),
        xpDelta: 15,
        healthDelta: -10,
        happinessDelta: -12,
        message: `Trace tripped (${clampedRisk}% risk)! Proxy hardware burned and ${params.currency === 'CAD' ? `$${Number(actualFineMinor / 100n).toLocaleString()} CAD` : `₦${Number(actualFineMinor / 100n).toLocaleString()}`} deducted.`,
        account: nextAcc,
      };
      params.economy.saveIdempotent(params.requestId, res);
      return res;
    }
  }

  // ---- NAIJA RIDE ----
  public bookRide(params: {
    uid: string;
    companyId: RideCompanyDef['id'];
    pickup: string;
    destination: string;
    distanceKm: number;
    trafficMultiplier?: number;
    trafficLabel?: string;
    country: 'nigeria' | 'canada';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; ride?: RideBookingRecord; account?: any } {
    const company = RIDE_COMPANIES.find((c) => c.id === params.companyId);
    if (!company) return { ok: false, error: 'Ride company not found.' };
    if (!params.pickup.trim() || !params.destination.trim()) {
      return { ok: false, error: 'Pickup and destination are required.' };
    }
    if (params.pickup.trim().toLowerCase() === params.destination.trim().toLowerCase()) {
      return { ok: false, error: 'Pickup and destination cannot be identical.' };
    }
    const km = Math.max(2, Math.min(85, Number(params.distanceKm) || 8));
    const trafficMult = Math.max(1.0, Math.min(2.0, Number(params.trafficMultiplier) || 1.0));
    const trafficLabel = String(params.trafficLabel || 'Standard Flow').trim();
    const currency: 'NGN' | 'CAD' = params.country === 'canada' ? 'CAD' : 'NGN';
    const rawCAD = Number(((company.baseCAD + company.perUnitCAD * km) * trafficMult).toFixed(2));
    const rawNGN = Math.round((company.baseNGN + company.perUnitNGN * km) * trafficMult);
    const fareMajor =
      currency === 'CAD'
        ? Math.max(45, rawCAD)
        : Math.max(40000, rawNGN);

    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(fareMajor),
      title: `${company.name} Ride: ${params.pickup} -> ${params.destination}`,
      category: 'general',
      recipientOrSender: `${company.name} Mobility`,
      requestId: params.requestId,
    });
    if (!debit.ok) return { ok: false, error: debit.error };

    const drivers = ['Tunde Adeyemi', 'Chukwuemeka Obi', 'Ibrahim Musa', 'Liam Tremblay', 'Amara Nwosu'];
    const driverName = drivers[Math.floor(Math.random() * drivers.length)];
    const ride: RideBookingRecord = {
      id: `ride_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      uid: params.uid,
      companyId: company.id,
      companyName: company.name,
      country: params.country,
      pickup: params.pickup.trim(),
      destination: params.destination.trim(),
      distanceKm: km,
      trafficLabel,
      trafficMultiplier: trafficMult,
      fareMajor,
      currency,
      status: 'DRIVER_EN_ROUTE',
      driverName,
      vehiclePlate: params.country === 'canada' ? `ON-${Math.floor(1000 + Math.random() * 8999)}` : `LND-${Math.floor(100 + Math.random() * 899)}KY`,
      createdAt: Date.now(),
    };
    this.state.rides.unshift(ride);
    this.save();
    return { ok: true, ride, account: debit.account };
  }

  public advanceRideStatus(uid: string, rideId: string, status: RideBookingRecord['status']): { ok: boolean; ride?: RideBookingRecord } {
    const ride = this.state.rides.find((r) => r.id === rideId && r.uid === uid);
    if (!ride) return { ok: false };
    ride.status = status;
    this.save();
    return { ok: true, ride };
  }

  // ---- 3D PETS ----
  public buyPet(params: {
    uid: string;
    speciesId: string;
    petName: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; pet?: OwnedPetRecord; account?: any } {
    const spec = PET_CATALOG.find((p) => p.id === params.speciesId);
    if (!spec) return { ok: false, error: 'Pet breed not found.' };
    const cleanName = String(params.petName || '').trim().slice(0, 28) || spec.name.split(' ')[0];
    const price = params.currency === 'CAD' ? spec.priceCAD : spec.priceNGN;

    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(price),
      title: `Pet Adoption: ${cleanName} (${spec.name})`,
      category: 'lifestyle',
      recipientOrSender: 'Naija Paws & Companion Guild',
      requestId: params.requestId,
    });
    if (!debit.ok) return { ok: false, error: debit.error };

    const pet: OwnedPetRecord = {
      id: `pet_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      uid: params.uid,
      speciesId: spec.id,
      species: spec.species,
      breedName: spec.name,
      petName: cleanName,
      primaryColor: spec.primaryColor,
      secondaryColor: spec.secondaryColor,
      accentColor: spec.accentColor,
      hunger: 85,
      happiness: 90,
      health: 100,
      energy: 90,
      ageDays: 1,
      adoptedAt: Date.now(),
      lastCareAt: Date.now(),
    };
    this.state.pets.unshift(pet);
    this.save();
    return { ok: true, pet, account: debit.account };
  }

  public carePet(params: {
    uid: string;
    petId: string;
    action: PetCareActionId;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; pet?: OwnedPetRecord; account?: any } {
    const pet = this.state.pets.find((p) => p.id === params.petId && p.uid === params.uid);
    if (!pet) return { ok: false, error: 'Pet not found in your care.' };

    const cfg = PET_CARE_SHOP.find((c) => c.id === params.action) || PET_CARE_SHOP[0];
    const cost = params.currency === 'CAD' ? cfg.costCAD : cfg.costNGN;
    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(cost),
      title: `Pet Care (${pet.petName}): ${cfg.label}`,
      category: 'lifestyle',
      recipientOrSender: 'Naija Paws Veterinary & Care',
    });
    if (!debit.ok) return { ok: false, error: debit.error };

    if (typeof cfg.effects.hunger === 'number') {
      pet.hunger = Math.max(5, Math.min(100, pet.hunger + cfg.effects.hunger));
    }
    if (typeof cfg.effects.energy === 'number') {
      pet.energy = Math.max(10, Math.min(100, pet.energy + cfg.effects.energy));
    }
    if (typeof cfg.effects.happiness === 'number') {
      pet.happiness = Math.max(10, Math.min(100, pet.happiness + cfg.effects.happiness));
    }
    if (typeof cfg.effects.health === 'number') {
      pet.health = cfg.effects.health >= 100 ? 100 : Math.max(10, Math.min(100, pet.health + cfg.effects.health));
    }
    pet.lastCareAt = Date.now();
    this.save();
    return { ok: true, pet, account: debit.account };
  }

  // ---- INSURANCE ----
  public buyPolicy(params: {
    uid: string;
    planId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; policy?: InsurancePolicyRecord; account?: any } {
    const plan = INSURANCE_PLANS.find((p) => p.id === params.planId);
    if (!plan) return { ok: false, error: 'Insurance plan not found.' };

    const now = Date.now();
    const existingActive = this.state.policies.find(
      (p) => p.uid === params.uid && p.planId === plan.id && p.expiresAt > now
    );
    if (existingActive) {
      return { ok: false, error: `You already hold an active ${plan.name} policy.` };
    }

    const premium = params.currency === 'CAD' ? plan.premiumCAD : plan.premiumNGN;
    const cap = params.currency === 'CAD' ? plan.coverageCapCAD : plan.coverageCapNGN;
    const debit = params.economy.debitMinor({
      uid: params.uid,
      currency: params.currency,
      amountMinor: majorToMinor(premium),
      title: `Insurance Policy: ${plan.name}`,
      category: 'general',
      recipientOrSender: plan.provider,
      requestId: params.requestId,
    });
    if (!debit.ok) return { ok: false, error: debit.error };

    const policy: InsurancePolicyRecord = {
      id: `pol_${now}_${Math.random().toString(36).slice(2, 5)}`,
      uid: params.uid,
      planId: plan.id,
      category: plan.category,
      name: plan.name,
      currency: params.currency,
      coverageCapMajor: cap,
      deductiblePct: plan.deductiblePct,
      purchasedAt: now,
      expiresAt: now + plan.durationDays * 24 * 60 * 60 * 1000,
      claimsHistory: [],
    };
    this.state.policies.unshift(policy);
    this.save();
    return { ok: true, policy, account: debit.account };
  }

  public submitClaim(params: {
    uid: string;
    policyId: string;
    incidentKey: string;
    reason: string;
    requestedMajor: number;
    hasMatchingAsset: boolean;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; payoutMajor?: number; policy?: InsurancePolicyRecord; account?: any } {
    const policy = this.state.policies.find((p) => p.id === params.policyId && p.uid === params.uid);
    if (!policy) return { ok: false, error: 'Insurance policy not found.' };

    const now = Date.now();
    if (policy.expiresAt <= now) {
      return { ok: false, error: 'Claim rejected: Policy has expired. Renew your coverage first.' };
    }

    const cleanIncident = String(params.incidentKey || '').trim().toLowerCase();
    if (!cleanIncident) {
      return { ok: false, error: 'Valid incident reference is required.' };
    }

    if (policy.claimsHistory.some((c) => c.incidentKey === cleanIncident && c.status === 'APPROVED')) {
      return { ok: false, error: 'Duplicate claim rejected: Incident already reimbursed under this policy.' };
    }

    // Asset ownership enforcement for asset-backed plans
    if (['vehicle', 'business', 'property'].includes(policy.category) && !params.hasMatchingAsset) {
      policy.claimsHistory.unshift({
        id: `clm_${now}`,
        incidentKey: cleanIncident,
        reason: params.reason,
        requestedMajor: params.requestedMajor,
        payoutMajor: 0,
        status: 'REJECTED',
        note: `No owned ${policy.category} asset verified on account.`,
        createdAt: now,
      });
      this.save();
      return {
        ok: false,
        error: `Claim rejected: Account must own an eligible ${policy.category} asset to claim ${policy.name}.`,
        policy,
      };
    }

    const reqAmt = Number(params.requestedMajor);
    if (!Number.isFinite(reqAmt) || reqAmt <= 0 || reqAmt > policy.coverageCapMajor) {
      return {
        ok: false,
        error: `Claim amount must be between 1 and policy cap (${policy.coverageCapMajor.toLocaleString()} ${policy.currency}).`,
      };
    }

    const netPayout = Number((reqAmt * (1 - policy.deductiblePct / 100)).toFixed(2));
    const credit = params.economy.creditMinor({
      uid: params.uid,
      currency: policy.currency,
      amountMinor: majorToMinor(netPayout),
      title: `Insurance Claim Settlement: ${policy.name}`,
      category: 'general',
      recipientOrSender: 'Insurance Underwriting Claims Desk',
    });
    if (!credit.ok) return { ok: false, error: credit.error };

    policy.claimsHistory.unshift({
      id: `clm_${now}`,
      incidentKey: cleanIncident,
      reason: params.reason.slice(0, 140),
      requestedMajor: reqAmt,
      payoutMajor: netPayout,
      status: 'APPROVED',
      note: `Settled after ${policy.deductiblePct}% deductible.`,
      createdAt: now,
    });
    this.save();
    return { ok: true, payoutMajor: netPayout, policy, account: credit.account };
  }
}
