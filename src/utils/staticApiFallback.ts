/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-side persistence & deterministic fallback engine for static exports
 * (GitHub Pages / Vite static hosting where no Express `/api/*` server is running).
 *
 * When the Express backend IS running, `safeFetchApiJson` returns `{ apiAvailable: true }`
 * so components use the authoritative server response untouched.
 */

import {
  BankReceipt,
  HotelBooking,
  HotelRoomLock,
  UserDocument,
  UserProfile,
  VehicleAsset,
} from '../types/game';
import { HOTELS_BY_ID } from '../data/hotelsCatalog';
import {
  calculateNights,
  computeCancellationRefund,
  datesOverlap,
  getGameTodayIsoDate,
  getRoomNightPrice,
  isValidIsoDate,
} from './hotelDates';
import {
  addMinorUnits,
  computeFxCadToNgn,
  computeFxNgnToCad,
  majorToMinor,
  minorToMajorNumber,
  parseMinorString,
  subtractMinorUnits,
} from './bigMoney';
import {
  SHARED_BANK_CATALOG,
  SHARED_DEALERSHIP_TIERS,
  SHARED_SCHOOL_COURSE_CATALOG,
  SHARED_SCHOOL_TYPES,
  SHARED_WHOLESALE_CATALOG,
} from '../data/sharedEcosystemCatalogs';
import { PET_CATALOG, PET_CARE_SHOP, PetCareActionId } from '../data/interactivePetsCatalog';
import { buildFallbackMarketSnapshot } from '../data/simMarketCatalog';

export interface SafeApiFetchResult<T = any> {
  apiAvailable: boolean;
  ok: boolean;
  status: number;
  data: T | null;
}

/**
 * Performs `fetch` and detects whether an Express JSON API actually responded vs
 * a static host (GitHub Pages / Vite preview / CDN returning HTML 404 or network failure).
 */
export async function safeFetchApiJson<T = any>(
  url: string,
  options?: RequestInit
): Promise<SafeApiFetchResult<T>> {
  try {
    const resp = await fetch(url, options);
    const rawText = await resp.text();
    const trimmed = rawText.trim();
    const looksLikeHtml =
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('<head') ||
      trimmed.startsWith('<');

    let parsed: any = null;
    if (trimmed && !looksLikeHtml) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = null;
      }
    }

    // If static host returns 404/405 with HTML or empty body, or serves index.html SPA fallback for `/api/*`:
    if (looksLikeHtml || ((resp.status === 404 || resp.status === 405 || resp.status >= 502) && parsed === null)) {
      return { apiAvailable: false, ok: false, status: resp.status, data: null };
    }

    return {
      apiAvailable: true,
      ok: resp.ok,
      status: resp.status,
      data: parsed as T,
    };
  } catch {
    return { apiAvailable: false, ok: false, status: 0, data: null };
  }
}

function lsRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function lsWrite(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

function userKey(profile?: Partial<UserProfile> | null): string {
  return (profile?.uid || profile?.username || 'guest').toLowerCase().trim() || 'guest';
}

function fastHash(secret: string, salt: string): string {
  let h = 2166136261;
  const combo = `${salt}:${secret}`;
  for (let i = 0; i < combo.length; i++) {
    h ^= combo.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}

export function applyWalletMutationToProfile(
  profile: UserProfile | null | undefined,
  opts: {
    currency: 'NGN' | 'CAD';
    deltaMajor: number; // positive credit, negative debit
    title: string;
    category: BankReceipt['category'];
    extraProfilePatch?: Partial<UserProfile>;
  }
): { ok: true; account: any; receipt: BankReceipt } | { ok: false; error: string } {
  const curNgnKobo = parseMinorString(profile?.ngnKobo, profile?.bankNaira || 0);
  const curCadCents = parseMinorString(profile?.cadCents, profile?.bankCAD || 0);
  const absMajor = Math.abs(opts.deltaMajor);
  const deltaMinor = majorToMinor(absMajor);

  let nextNgnKobo = curNgnKobo.toString();
  let nextCadCents = curCadCents.toString();

  if (opts.currency === 'CAD') {
    if (opts.deltaMajor < 0) {
      if (curCadCents < deltaMinor) {
        return { ok: false, error: `Insufficient CAD funds! Requires $${absMajor.toLocaleString()} CAD.` };
      }
      nextCadCents = subtractMinorUnits(curCadCents, deltaMinor);
    } else if (opts.deltaMajor > 0) {
      nextCadCents = addMinorUnits(curCadCents, deltaMinor);
    }
  } else {
    if (opts.deltaMajor < 0) {
      if (curNgnKobo < deltaMinor) {
        return { ok: false, error: `Insufficient NGN funds! Requires ₦${absMajor.toLocaleString()}.` };
      }
      nextNgnKobo = subtractMinorUnits(curNgnKobo, deltaMinor);
    } else if (opts.deltaMajor > 0) {
      nextNgnKobo = addMinorUnits(curNgnKobo, deltaMinor);
    }
  }

  const receipt: BankReceipt = {
    id: `rcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: opts.title,
    amount: absMajor,
    currency: opts.currency,
    type: opts.deltaMajor >= 0 ? 'credit' : 'debit',
    category: opts.category,
    date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    referenceNo: `REF-${Date.now().toString(36).toUpperCase()}`,
  };

  const nextReceipts = [receipt, ...(Array.isArray(profile?.receipts) ? profile!.receipts : [])].slice(0, 100);
  const nextNgnMajor = minorToMajorNumber(nextNgnKobo);
  const nextCadMajor = minorToMajorNumber(nextCadCents);

  return {
    ok: true,
    receipt,
    account: {
      uid: profile?.uid || 'guest',
      ngnKobo: nextNgnKobo,
      cadCents: nextCadCents,
      bankNaira: nextNgnMajor,
      ngnMajor: nextNgnMajor,
      cashNaira: 0,
      bankCAD: nextCadMajor,
      cadMajor: nextCadMajor,
      savingsNgnKobo: profile?.savingsNgnKobo || '0',
      savingsCadCents: profile?.savingsCadCents || '0',
      savingsBalanceNGN: profile?.savingsBalanceNGN || 0,
      savingsCAD: profile?.savingsCAD || 0,
      receipts: nextReceipts,
      ...opts.extraProfilePatch,
    },
  };
}

// ============================================================================
// 1. MULTI-BANKING STATIC FALLBACK
// ============================================================================

const STATIC_BANK_STORE_KEY = 'nl_static_v1_banking';

function genAccountNumber(prefix: string): string {
  const rand = Math.floor(1000000 + Math.random() * 8999999);
  return `${prefix}${rand}`.slice(0, 10);
}

function getOrCreateUserBankAccounts(profile?: UserProfile | null): any[] {
  const uid = userKey(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  let dirty = false;

  const holderName =
    `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() ||
    profile?.username ||
    'Naija Citizen';
  const username = profile?.username || 'citizen';

  let primaryNgn = store.accounts.find((a) => a.uid === uid && a.isPrimary && a.currency === 'NGN');
  let primaryCad = store.accounts.find((a) => a.uid === uid && a.isPrimary && a.currency === 'CAD');

  const curNgnKobo = parseMinorString(profile?.ngnKobo, profile?.bankNaira || 0).toString();
  const curCadCents = parseMinorString(profile?.cadCents, profile?.bankCAD || 0).toString();

  if (!primaryNgn) {
    primaryNgn = {
      accountId: `bnk_ngn_${uid}`,
      uid,
      ownerUsername: username,
      bankId: 'apex_ng',
      bankName: 'Apex Bank Nigeria',
      holderName,
      accountNumber: profile?.walletAccountNumber || genAccountNumber('011'),
      currency: 'NGN',
      isPrimary: true,
      balanceMinor: curNgnKobo,
      balanceMajor: minorToMajorNumber(curNgnKobo),
      status: 'NEEDS_SETUP',
      credentialsConfigured: false,
      passwordHash: '',
      passwordSalt: '',
      pinHash: '',
      pinSalt: '',
      transactions: [],
      createdAt: new Date().toISOString(),
    };
    store.accounts.unshift(primaryNgn);
    dirty = true;
  } else {
    primaryNgn.balanceMinor = curNgnKobo;
    primaryNgn.balanceMajor = minorToMajorNumber(curNgnKobo);
  }

  if (!primaryCad) {
    primaryCad = {
      accountId: `bnk_cad_${uid}`,
      uid,
      ownerUsername: username,
      bankId: 'maple_ca',
      bankName: 'Maple Trust Bank',
      holderName,
      accountNumber: genAccountNumber('804'),
      currency: 'CAD',
      isPrimary: true,
      balanceMinor: curCadCents,
      balanceMajor: minorToMajorNumber(curCadCents),
      status: 'NEEDS_SETUP',
      credentialsConfigured: false,
      passwordHash: '',
      passwordSalt: '',
      pinHash: '',
      pinSalt: '',
      transactions: [],
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(primaryCad);
    dirty = true;
  } else {
    primaryCad.balanceMinor = curCadCents;
    primaryCad.balanceMajor = minorToMajorNumber(curCadCents);
  }

  if (dirty) lsWrite(STATIC_BANK_STORE_KEY, store);

  return store.accounts.filter((a) => a.uid === uid);
}

export function staticGetBankState(profile?: UserProfile | null) {
  const accounts = getOrCreateUserBankAccounts(profile);
  return {
    success: true,
    banks: SHARED_BANK_CATALOG,
    accounts,
  };
}

export function staticSetupBankCredentials(
  profile: UserProfile | null | undefined,
  params: { accountId: string; holderName: string; bankPassword: string; pin4: string }
) {
  if (!params.bankPassword || params.bankPassword.length < 6) {
    return { success: false, error: 'Bank password must be at least 6 characters.' };
  }
  if (!/^\d{4}$/.test(params.pin4)) {
    return { success: false, error: 'Transfer PIN must be exactly 4 digits.' };
  }
  getOrCreateUserBankAccounts(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  const acct = store.accounts.find((a) => a.accountId === params.accountId);
  if (!acct) return { success: false, error: 'Account not found.' };

  const pSalt = `ps_${Date.now()}`;
  const pinSalt = `pn_${Date.now()}`;
  acct.holderName = params.holderName.trim() || acct.holderName;
  acct.passwordSalt = pSalt;
  acct.passwordHash = fastHash(params.bankPassword, pSalt);
  acct.pinSalt = pinSalt;
  acct.pinHash = fastHash(params.pin4, pinSalt);
  acct.credentialsConfigured = true;
  acct.status = 'ACTIVE';

  lsWrite(STATIC_BANK_STORE_KEY, store);
  return {
    success: true,
    bankToken: `sbt_${acct.accountId}_${Date.now()}`,
    account: acct,
  };
}

export function staticLoginBankAccount(
  profile: UserProfile | null | undefined,
  params: { accountNumberOrId: string; bankPassword: string }
) {
  getOrCreateUserBankAccounts(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  const acct = store.accounts.find(
    (a) => a.accountId === params.accountNumberOrId || a.accountNumber === params.accountNumberOrId
  );
  if (!acct) return { success: false, error: 'Account not found.' };
  if (fastHash(params.bankPassword, acct.passwordSalt) !== acct.passwordHash) {
    return { success: false, error: 'Incorrect bank password.' };
  }
  return {
    success: true,
    bankToken: `sbt_${acct.accountId}_${Date.now()}`,
    account: acct,
  };
}

export function staticCreateBankAccount(
  profile: UserProfile | null | undefined,
  params: {
    bankId: string;
    holderName: string;
    bankPassword: string;
    pin4: string;
    initialDepositMajor: number;
  }
) {
  if (!params.bankPassword || params.bankPassword.length < 6) {
    return { success: false, error: 'Bank password must be at least 6 characters.' };
  }
  if (!/^\d{4}$/.test(params.pin4)) {
    return { success: false, error: 'Transfer PIN must be exactly 4 digits.' };
  }
  const bankDef = SHARED_BANK_CATALOG.find((b) => b.id === params.bankId) || SHARED_BANK_CATALOG[0];
  const deposit = Math.max(0, Number(params.initialDepositMajor) || 0);

  let updatedEcon: any = null;
  if (deposit > 0) {
    const res = applyWalletMutationToProfile(profile, {
      currency: bankDef.currency,
      deltaMajor: -deposit,
      title: `Opening Deposit -> ${bankDef.name}`,
      category: 'transfer',
    });
    if (!res.ok) return { success: false, error: res.error };
    updatedEcon = res.account;
  }

  getOrCreateUserBankAccounts(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  const uid = userKey(profile);
  const pSalt = `ps_${Date.now()}`;
  const pinSalt = `pn_${Date.now()}`;
  const initMinor = majorToMinor(deposit).toString();
  const acct = {
    accountId: `bnk_${bankDef.id}_${Date.now()}`,
    uid,
    ownerUsername: profile?.username || 'citizen',
    bankId: bankDef.id,
    bankName: bankDef.name,
    holderName: params.holderName.trim() || profile?.username || 'Account Holder',
    accountNumber: genAccountNumber(bankDef.routingPrefix),
    currency: bankDef.currency,
    isPrimary: false,
    balanceMinor: initMinor,
    balanceMajor: deposit,
    status: 'ACTIVE',
    credentialsConfigured: true,
    passwordSalt: pSalt,
    passwordHash: fastHash(params.bankPassword, pSalt),
    pinSalt,
    pinHash: fastHash(params.pin4, pinSalt),
    transactions:
      deposit > 0
        ? [
            {
              id: `btx_${Date.now()}`,
              referenceNo: `REF${Date.now().toString().slice(-6)}`,
              type: 'credit',
              title: 'Opening Wallet Deposit',
              currency: bankDef.currency,
              amountMajor: deposit,
              counterpartyAccountNumber: 'PRIMARY',
              counterpartyBankName: 'Main Wallet',
              createdAt: new Date().toISOString(),
            },
          ]
        : [],
    createdAt: new Date().toISOString(),
  };

  store.accounts.push(acct);
  lsWrite(STATIC_BANK_STORE_KEY, store);

  return {
    success: true,
    bankToken: `sbt_${acct.accountId}_${Date.now()}`,
    account: acct,
    economyAccount: updatedEcon,
  };
}

export function staticBankTransfer(
  profile: UserProfile | null | undefined,
  params: {
    fromAccountId: string;
    toIdentifier: string;
    toBankId?: string;
    amountMajor: number;
    pin4: string;
    note?: string;
  }
) {
  const amt = Number(params.amountMajor);
  if (!Number.isFinite(amt) || amt <= 0) return { success: false, error: 'Invalid amount.' };
  getOrCreateUserBankAccounts(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  const src = store.accounts.find((a) => a.accountId === params.fromAccountId);
  if (!src) return { success: false, error: 'Source account not found.' };
  if (fastHash(params.pin4, src.pinSalt) !== src.pinHash) {
    return { success: false, error: 'Invalid 4-digit PIN.' };
  }

  const cleanIdent = params.toIdentifier.replace(/^@/, '').trim();
  const destBank = SHARED_BANK_CATALOG.find((b) => b.id === params.toBankId);
  const destAcct = store.accounts.find(
    (a) =>
      a.accountNumber === cleanIdent ||
      a.accountId === cleanIdent ||
      (a.ownerUsername.toLowerCase() === cleanIdent.toLowerCase() &&
        a.isPrimary &&
        (!destBank || a.bankId === destBank.id))
  );

  const srcCur: 'NGN' | 'CAD' = src.currency;
  const destCur: 'NGN' | 'CAD' = destAcct?.currency || destBank?.currency || srcCur;
  const amtMinor = majorToMinor(amt);
  const refNo = `NLB-${Date.now().toString().slice(-6)}`;

  let updatedEcon: any = null;
  if (src.isPrimary) {
    const res = applyWalletMutationToProfile(profile, {
      currency: srcCur,
      deltaMajor: -amt,
      title: `Transfer -> ${destBank?.name || destAcct?.bankName || cleanIdent}`,
      category: 'transfer',
    });
    if (!res.ok) return { success: false, error: res.error };
    updatedEcon = res.account;
    src.balanceMinor = srcCur === 'CAD' ? updatedEcon.cadCents : updatedEcon.ngnKobo;
    src.balanceMajor = minorToMajorNumber(src.balanceMinor);
  } else {
    const balMinor = parseMinorString(src.balanceMinor);
    if (balMinor < amtMinor) {
      return { success: false, error: 'Insufficient balance in selected bank account.' };
    }
    src.balanceMinor = subtractMinorUnits(balMinor, amtMinor);
    src.balanceMajor = minorToMajorNumber(src.balanceMinor);
  }

  let creditMajor = amt;
  let creditMinor = amtMinor;
  if (srcCur === 'NGN' && destCur === 'CAD') {
    const fx = computeFxNgnToCad(amtMinor);
    creditMinor = fx.creditCadCents;
    creditMajor = minorToMajorNumber(creditMinor);
  } else if (srcCur === 'CAD' && destCur === 'NGN') {
    const fx = computeFxCadToNgn(amtMinor);
    creditMinor = fx.creditNgnKobo;
    creditMajor = minorToMajorNumber(creditMinor);
  }

  const destBankName = destAcct?.bankName || destBank?.name || 'External Partner Bank';
  const destAcctNo = destAcct?.accountNumber || (/^\d{8,10}$/.test(cleanIdent) ? cleanIdent : genAccountNumber('099'));

  src.transactions = [
    {
      id: `txd_${Date.now()}`,
      referenceNo: refNo,
      type: 'debit',
      title: params.note || `Transfer to ${cleanIdent}`,
      currency: srcCur,
      amountMajor: amt,
      counterpartyAccountNumber: destAcctNo,
      counterpartyBankName: destBankName,
      createdAt: new Date().toISOString(),
    },
    ...(src.transactions || []),
  ].slice(0, 60);

  if (destAcct) {
    if (destAcct.isPrimary) {
      const baseProfile = updatedEcon ? { ...profile, ...updatedEcon } : profile;
      const res = applyWalletMutationToProfile(baseProfile as UserProfile, {
        currency: destCur,
        deltaMajor: creditMajor,
        title: `Incoming Transfer <- ${src.bankName}`,
        category: 'transfer',
      });
      if (res.ok) {
        updatedEcon = res.account;
        destAcct.balanceMinor = destCur === 'CAD' ? updatedEcon.cadCents : updatedEcon.ngnKobo;
        destAcct.balanceMajor = minorToMajorNumber(destAcct.balanceMinor);
      }
    } else {
      destAcct.balanceMinor = addMinorUnits(parseMinorString(destAcct.balanceMinor), creditMinor);
      destAcct.balanceMajor = minorToMajorNumber(destAcct.balanceMinor);
    }
    destAcct.transactions = [
      {
        id: `txc_${Date.now()}`,
        referenceNo: refNo,
        type: 'credit',
        title: params.note || `From ${src.ownerUsername}`,
        currency: destCur,
        amountMajor: creditMajor,
        counterpartyAccountNumber: src.accountNumber,
        counterpartyBankName: src.bankName,
        createdAt: new Date().toISOString(),
      },
      ...(destAcct.transactions || []),
    ].slice(0, 60);
  }

  lsWrite(STATIC_BANK_STORE_KEY, store);

  return {
    success: true,
    referenceNo: refNo,
    destinationBankName: destBankName,
    destinationAccountNumber: destAcctNo,
    economyAccount: updatedEcon,
  };
}

export function staticChangeBankPin(
  profile: UserProfile | null | undefined,
  params: { accountId: string; bankPassword: string; oldPin4: string; newPin4: string }
) {
  if (!/^\d{4}$/.test(params.newPin4)) {
    return { success: false, error: 'New PIN must be 4 digits.' };
  }
  getOrCreateUserBankAccounts(profile);
  const store = lsRead<{ accounts: any[] }>(STATIC_BANK_STORE_KEY, { accounts: [] });
  const acct = store.accounts.find((a) => a.accountId === params.accountId);
  if (!acct) return { success: false, error: 'Account not found.' };
  if (fastHash(params.bankPassword, acct.passwordSalt) !== acct.passwordHash) {
    return { success: false, error: 'Incorrect bank password.' };
  }
  if (fastHash(params.oldPin4, acct.pinSalt) !== acct.pinHash) {
    return { success: false, error: 'Current 4-digit PIN is incorrect.' };
  }
  const newSalt = `pn_${Date.now()}`;
  acct.pinSalt = newSalt;
  acct.pinHash = fastHash(params.newPin4, newSalt);
  lsWrite(STATIC_BANK_STORE_KEY, store);
  return { success: true };
}

// ============================================================================
// 2. MY SCHOOL STATIC FALLBACK
// ============================================================================

const STATIC_SCHOOLS_KEY = 'nl_static_v1_schools';

function isRealCitizenWorldRecord(item: any): boolean {
  if (!item || typeof item !== 'object') return false;
  const id = String(item.id || '');
  const ownerUid = String(item.ownerUid || '');
  const ownerUsername = String(item.ownerUsername || '').toLowerCase();
  if (!id || !ownerUid) return false;
  if (id.startsWith('sch_seed_') || id.startsWith('dlr_seed_')) return false;
  if (ownerUid.startsWith('npc_') || ownerUid === 'guest') return false;
  if (['lagos_dean', 'ontario_provost', 'vi_autos', 'maple_motors'].includes(ownerUsername)) return false;
  return true;
}

function getSeededSchoolsStore(): { schools: any[] } {
  const existing = lsRead<{ schools: any[] } | null>(STATIC_SCHOOLS_KEY, null);
  const rawList = Array.isArray(existing?.schools) ? existing!.schools : [];
  const realOnly = rawList.filter(isRealCitizenWorldRecord);
  const now = Date.now();
  let changed = realOnly.length !== rawList.length;
  for (const s of realOnly) {
    if (s.status === 'UNDER_CONSTRUCTION' && s.completesAt <= now) {
      s.status = 'COMPLETED';
      changed = true;
    }
  }
  const clean = { schools: realOnly };
  if (changed) lsWrite(STATIC_SCHOOLS_KEY, clean);
  return clean;
}

export function staticGetSchoolsState(profile?: UserProfile | null) {
  const store = getSeededSchoolsStore();
  const uid = profile?.uid || 'guest';
  const myEnrollments = store.schools.flatMap((s) =>
    (s.enrollments || [])
      .filter((e: any) => e.studentUid === uid || (profile?.username && e.studentUsername === profile.username))
      .map((e: any) => ({ ...e, schoolName: s.name }))
  );

  return {
    success: true,
    schoolTypes: SHARED_SCHOOL_TYPES,
    courseCatalog: SHARED_SCHOOL_COURSE_CATALOG,
    schools: store.schools,
    myEnrollments,
  };
}

function upsertLocalSchool(store: { schools: any[] }, externalSchool?: any): any | undefined {
  if (externalSchool && isRealCitizenWorldRecord(externalSchool)) {
    const idx = store.schools.findIndex((s) => s.id === externalSchool.id);
    if (idx >= 0) {
      store.schools[idx] = { ...store.schools[idx], ...externalSchool };
    } else {
      store.schools.unshift({ ...externalSchool });
    }
    return store.schools.find((s) => s.id === externalSchool.id);
  }
  return undefined;
}

export function staticEstablishSchool(
  profile: UserProfile | null | undefined,
  params: {
    name: string;
    motto: string;
    schoolTypeId: string;
    brandColor: string;
    stateId: string;
    x: number;
    y: number;
    currency: 'NGN' | 'CAD';
  }
) {
  if (!profile?.uid) {
    return { success: false, error: 'Sign in with a verified citizen account to establish a global school.' };
  }
  const spec = SHARED_SCHOOL_TYPES.find((t) => t.id === params.schoolTypeId) || SHARED_SCHOOL_TYPES[0];
  const cost =
    params.currency === 'CAD'
      ? spec.startupCostCAD + spec.licenseCostCAD
      : spec.startupCostNGN + spec.licenseCostNGN;

  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Founded ${params.name} (${spec.name})`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const store = getSeededSchoolsStore();
  const now = Date.now();
  const defaultCourse = SHARED_SCHOOL_COURSE_CATALOG[0];
  const school = {
    id: `sch_${now}_${Math.random().toString(36).slice(2, 6)}`,
    ownerUid: profile?.uid || 'guest',
    ownerUsername: profile?.username || 'founder',
    name: params.name.trim(),
    motto: params.motto.trim() || 'Knowledge, Character & Impact',
    brandColor: params.brandColor || '#059669',
    schoolTypeId: spec.id,
    schoolTypeName: spec.name,
    poiType: spec.poiType,
    floorsCount: spec.floorsCount,
    stateId: params.stateId || 'lagos',
    x: params.x,
    y: params.y,
    currency: params.currency,
    status: 'UNDER_CONSTRUCTION',
    startedAt: now,
    completesAt: now + 60_000, // 1 minute in static play
    facilityLevel: 1,
    maxStudents: spec.baseCapacity,
    admissionRules: {
      openEnrollment: true,
      minCodingLevel: 1,
      admissionNote: `Admissions open at ${params.name}.`,
    },
    courses: [
      {
        courseId: defaultCourse.id,
        code: defaultCourse.code,
        title: defaultCourse.title,
        faculty: defaultCourse.faculty,
        tuitionNGN: defaultCourse.defaultTuitionNGN,
        tuitionCAD: defaultCourse.defaultTuitionCAD,
        addedAt: new Date().toISOString(),
      },
    ],
    enrollments: [],
    ledger: [],
    totalRevenueNGN: 0,
    totalRevenueCAD: 0,
    totalExpensesNGN: params.currency === 'NGN' ? cost : 0,
    totalExpensesCAD: params.currency === 'CAD' ? cost : 0,
  };

  store.schools.unshift(school);
  lsWrite(STATIC_SCHOOLS_KEY, store);

  const licenseDocument: UserDocument = {
    id: `doc_sch_${now}`,
    title: `Education Charter — ${school.name}`,
    type: 'other_travel_doc',
    country: params.currency === 'CAD' ? 'Canada' : 'Nigeria',
    documentNumber: `MOE-${now.toString().slice(-6)}`,
    issueDate: new Date().toLocaleDateString('en-GB'),
    status: 'Active',
    institution: params.currency === 'CAD' ? 'Ministry of Colleges & Universities' : 'Federal Ministry of Education',
    desc: `Official school founder charter issued to ${`${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || profile?.username || 'Founder'}.`,
  };

  return {
    success: true,
    school,
    account: debit.account,
    licenseDocument,
  };
}

export function staticAddSchoolCourse(
  profile: UserProfile | null | undefined,
  params: { schoolId: string; courseId: string; currency: 'NGN' | 'CAD'; tuitionNGN?: number; tuitionCAD?: number; externalSchool?: any }
) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return { success: false, error: 'School not found.' };
  if (school.courses.some((c: any) => c.courseId === params.courseId)) {
    return { success: false, error: 'This course is already offered at your school.' };
  }
  const cat = SHARED_SCHOOL_COURSE_CATALOG.find((c) => c.id === params.courseId);
  if (!cat) return { success: false, error: 'Course not found.' };
  const cost = params.currency === 'CAD' ? cat.setupCostCAD : cat.setupCostNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Accredited Course: ${cat.title} (${school.name})`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  school.courses.push({
    courseId: cat.id,
    code: cat.code,
    title: cat.title,
    faculty: cat.faculty,
    tuitionNGN: params.tuitionNGN || cat.defaultTuitionNGN,
    tuitionCAD: params.tuitionCAD || cat.defaultTuitionCAD,
    addedAt: new Date().toISOString(),
  });
  if (params.currency === 'CAD') school.totalExpensesCAD += cost;
  else school.totalExpensesNGN += cost;

  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, school, account: debit.account };
}

export function staticUpdateSchoolTuition(params: {
  schoolId: string;
  courseId: string;
  tuitionNGN?: number;
  tuitionCAD?: number;
  externalSchool?: any;
}) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return { success: false, error: 'School not found.' };
  const crs = school.courses.find((c: any) => c.courseId === params.courseId);
  if (!crs) return { success: false, error: 'Course not found.' };
  if (params.tuitionNGN && params.tuitionNGN > 0) crs.tuitionNGN = params.tuitionNGN;
  if (params.tuitionCAD && params.tuitionCAD > 0) crs.tuitionCAD = params.tuitionCAD;
  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, school };
}

export function staticUpgradeSchool(
  profile: UserProfile | null | undefined,
  params: { schoolId: string; currency: 'NGN' | 'CAD'; externalSchool?: any }
) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return { success: false, error: 'School not found.' };
  if (school.facilityLevel >= 5) return { success: false, error: 'Already at max Tier 5.' };
  const cost = params.currency === 'CAD' ? school.facilityLevel * 2500 : school.facilityLevel * 2_400_000;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Campus Tier ${school.facilityLevel + 1} Upgrade (${school.name})`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  school.facilityLevel += 1;
  school.maxStudents += 80;
  if (params.currency === 'CAD') school.totalExpensesCAD += cost;
  else school.totalExpensesNGN += cost;
  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, school, account: debit.account };
}

export function staticUpdateSchoolAdmission(params: {
  schoolId: string;
  openEnrollment: boolean;
  minCodingLevel: number;
  admissionNote: string;
  externalSchool?: any;
}) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return { success: false, error: 'School not found.' };
  school.admissionRules = {
    openEnrollment: params.openEnrollment,
    minCodingLevel: params.minCodingLevel,
    admissionNote: params.admissionNote,
  };
  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, school };
}

export function staticEnrollSchoolCourse(
  profile: UserProfile | null | undefined,
  params: { schoolId: string; courseId: string; currency: 'NGN' | 'CAD'; codingLevel: number; externalSchool?: any }
) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return { success: false, error: 'School not found.' };
  if (!school.admissionRules?.openEnrollment) {
    return { success: false, error: 'Admissions are currently closed at this campus.' };
  }
  if ((params.codingLevel || 1) < (school.admissionRules?.minCodingLevel || 1)) {
    return { success: false, error: `Requires Tech/Coding Level ${school.admissionRules.minCodingLevel}+.` };
  }
  const crs = school.courses.find((c: any) => c.courseId === params.courseId);
  if (!crs) return { success: false, error: 'Course not found.' };
  const uid = profile?.uid || 'guest';
  if ((school.enrollments || []).some((e: any) => e.studentUid === uid && e.courseId === crs.courseId)) {
    return { success: false, error: 'Already enrolled in this course.' };
  }
  const fee = params.currency === 'CAD' ? crs.tuitionCAD : crs.tuitionNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -fee,
    title: `Tuition: ${crs.title} (${school.name})`,
    category: 'lifestyle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const enrollment = {
    enrollmentId: `enr_${Date.now()}`,
    schoolId: school.id,
    courseId: crs.courseId,
    courseTitle: crs.title,
    studentUid: uid,
    studentUsername: profile?.username || 'student',
    tuitionPaidMajor: fee,
    currency: params.currency,
    lessonsCompleted: [],
    assignmentSubmitted: false,
    status: 'ENROLLED',
    enrolledAt: new Date().toISOString(),
  };
  school.enrollments.push(enrollment);
  if (params.currency === 'CAD') school.totalRevenueCAD += fee;
  else school.totalRevenueNGN += fee;

  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, enrollment, school, account: debit.account };
}

export function staticCompleteSchoolLesson(
  profile: UserProfile | null | undefined,
  params: { schoolId: string; courseId: string; lessonIndex: number; externalSchool?: any }
) {
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  const uid = profile?.uid || 'guest';
  const enr = school?.enrollments.find((e: any) => e.schoolId === params.schoolId && e.courseId === params.courseId && e.studentUid === uid);
  if (!enr) return { success: false, error: 'Enrollment not found.' };
  if (!enr.lessonsCompleted.includes(params.lessonIndex)) {
    enr.lessonsCompleted.push(params.lessonIndex);
  }
  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, enrollment: enr, school };
}

export function staticSubmitSchoolExam(
  profile: UserProfile | null | undefined,
  params: { schoolId: string; courseId: string; assignmentSummary: string; answers: number[]; externalSchool?: any }
) {
  if (!params.assignmentSummary || params.assignmentSummary.trim().length < 10) {
    return { success: false, error: 'Write at least 10 characters in your assignment summary.' };
  }
  const store = getSeededSchoolsStore();
  if (params.externalSchool) upsertLocalSchool(store, params.externalSchool);
  const school = store.schools.find((s) => s.id === params.schoolId);
  const uid = profile?.uid || 'guest';
  const enr = school?.enrollments.find((e: any) => e.schoolId === params.schoolId && e.courseId === params.courseId && e.studentUid === uid);
  const cat = SHARED_SCHOOL_COURSE_CATALOG.find((c) => c.id === params.courseId);
  if (!enr || !cat) return { success: false, error: 'Course enrollment not found.' };

  let correct = 0;
  cat.examQuestions.forEach((q, idx) => {
    if (params.answers[idx] === q.correctIndex) correct += 1;
  });
  const score = Math.round((correct / Math.max(1, cat.examQuestions.length)) * 100);
  const passed = score >= 60;
  const grade = score >= 90 ? 'Distinction' : score >= 75 ? 'Merit' : passed ? 'Pass' : 'Retry Required';

  enr.assignmentSubmitted = true;
  enr.assignmentSummary = params.assignmentSummary.trim();
  enr.examScore = score;
  enr.grade = grade;

  let certificateDocument: UserDocument | undefined;
  if (passed) {
    enr.status = 'GRADUATED';
    enr.graduatedAt = new Date().toISOString();
    enr.certificateSerial = `CERT-${Date.now().toString().slice(-6)}`;
    certificateDocument = {
      id: `doc_cert_${Date.now()}`,
      title: `${cat.title} Certificate (${grade})`,
      type: 'other_travel_doc',
      country: school.currency === 'CAD' ? 'Canada' : 'Nigeria',
      documentNumber: enr.certificateSerial,
      issueDate: new Date().toLocaleDateString('en-GB'),
      status: 'Valid',
      institution: school.name,
      desc: `Graduated with ${grade} (${score}%) for ${`${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || profile?.username || 'Graduate'}.`,
    };
  }

  lsWrite(STATIC_SCHOOLS_KEY, store);
  return { success: true, passed, score, grade, certificateDocument, school };
}

// ============================================================================
// 3. MY DEALERSHIP STATIC FALLBACK
// ============================================================================

const STATIC_DEALERSHIPS_KEY = 'nl_static_v1_dealerships';

function getSeededDealershipsStore(): { dealerships: any[] } {
  const existing = lsRead<{ dealerships: any[] } | null>(STATIC_DEALERSHIPS_KEY, null);
  const rawList = Array.isArray(existing?.dealerships) ? existing!.dealerships : [];
  const realOnly = rawList.filter(isRealCitizenWorldRecord);
  const clean = { dealerships: realOnly };
  if (realOnly.length !== rawList.length) {
    lsWrite(STATIC_DEALERSHIPS_KEY, clean);
  }
  return clean;
}

export function staticGetDealershipsState() {
  const store = getSeededDealershipsStore();
  return {
    success: true,
    tiers: SHARED_DEALERSHIP_TIERS,
    wholesaleCatalog: SHARED_WHOLESALE_CATALOG,
    dealerships: store.dealerships,
  };
}

function buildWholesaleVehicleListing(catalogId: string, color: string): any {
  const spec = SHARED_WHOLESALE_CATALOG.find((w) => w.catalogId === catalogId) || SHARED_WHOLESALE_CATALOG[0];
  return {
    vehicleId: `veh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    catalogId: spec.catalogId,
    name: spec.name,
    brand: spec.brand,
    modelYear: spec.modelYear,
    condition: spec.condition,
    category: spec.category,
    icon: spec.icon,
    color,
    mileageKm: spec.mileageKm,
    wholesaleNGN: spec.wholesaleNGN,
    wholesaleCAD: spec.wholesaleCAD,
    sellingNGN: spec.suggestedNGN,
    sellingCAD: spec.suggestedCAD,
    speedBonus: spec.speedBonus,
    fuelCapacity: spec.fuelCapacity,
    description: spec.description,
    status: 'AVAILABLE',
    acquiredAt: new Date().toISOString(),
  };
}

function upsertLocalDealership(store: { dealerships: any[] }, externalDealership?: any): any | undefined {
  if (externalDealership && isRealCitizenWorldRecord(externalDealership)) {
    const idx = store.dealerships.findIndex((d) => d.id === externalDealership.id);
    if (idx >= 0) {
      store.dealerships[idx] = { ...store.dealerships[idx], ...externalDealership };
    } else {
      store.dealerships.unshift({ ...externalDealership });
    }
    return store.dealerships.find((d) => d.id === externalDealership.id);
  }
  return undefined;
}

export function staticEstablishDealership(
  profile: UserProfile | null | undefined,
  params: {
    name: string;
    tagline: string;
    tierId: string;
    brandColor: string;
    stateId: string;
    x: number;
    y: number;
    currency: 'NGN' | 'CAD';
  }
) {
  if (!profile?.uid) {
    return { success: false, error: 'Sign in with a verified citizen account to open a global dealership.' };
  }
  const tier = SHARED_DEALERSHIP_TIERS.find((t) => t.id === params.tierId) || SHARED_DEALERSHIP_TIERS[0];
  const cost =
    params.currency === 'CAD'
      ? tier.startupCostCAD + tier.licenseCostCAD
      : tier.startupCostNGN + tier.licenseCostNGN;

  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Opened Auto Dealership: ${params.name}`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const store = getSeededDealershipsStore();
  const dealership = {
    id: `dlr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerUid: profile.uid,
    ownerUsername: profile?.username || 'dealer',
    name: params.name.trim(),
    tagline: params.tagline.trim() || 'Certified Clean Title Motors',
    brandColor: params.brandColor || '#0284c7',
    tierId: tier.id,
    tierName: tier.name,
    floorsCount: tier.floorsCount,
    stateId: params.stateId || 'lagos',
    x: params.x,
    y: params.y,
    currency: params.currency,
    showroomLevel: 1,
    maxSlots: tier.baseSlots,
    totalRevenueNGN: 0,
    totalRevenueCAD: 0,
    totalSoldCount: 0,
    inventory: [],
  };

  store.dealerships.unshift(dealership);
  lsWrite(STATIC_DEALERSHIPS_KEY, store);

  const licenseDocument: UserDocument = {
    id: `doc_dlr_${Date.now()}`,
    title: `Motor Trade License — ${dealership.name}`,
    type: 'other_travel_doc',
    country: params.currency === 'CAD' ? 'Canada' : 'Nigeria',
    documentNumber: `OMVIC-FRSC-${Date.now().toString().slice(-5)}`,
    issueDate: new Date().toLocaleDateString('en-GB'),
    status: 'Active',
    institution: params.currency === 'CAD' ? 'Ontario Motor Vehicle Council' : 'FRSC & Ministry of Commerce',
    desc: `Motor vehicle dealership trade license held by ${`${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || profile?.username || 'Dealer'}.`,
  };

  return { success: true, dealership, account: debit.account, licenseDocument };
}

export function staticBuyWholesaleVehicle(
  profile: UserProfile | null | undefined,
  params: { dealershipId: string; catalogId: string; color: string; currency: 'NGN' | 'CAD'; externalDealership?: any }
) {
  const store = getSeededDealershipsStore();
  if (params.externalDealership) upsertLocalDealership(store, params.externalDealership);
  const dlr = store.dealerships.find((d) => d.id === params.dealershipId);
  if (!dlr) return { success: false, error: 'Dealership not found.' };
  const availCount = dlr.inventory.filter((v: any) => v.status === 'AVAILABLE').length;
  if (availCount >= dlr.maxSlots) {
    return { success: false, error: 'Showroom floor is full! Expand your showroom first.' };
  }
  const spec = SHARED_WHOLESALE_CATALOG.find((w) => w.catalogId === params.catalogId);
  if (!spec) return { success: false, error: 'Vehicle model not found.' };

  const cost = params.currency === 'CAD' ? spec.wholesaleCAD : spec.wholesaleNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Wholesale Import: ${spec.name}`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const listing = buildWholesaleVehicleListing(spec.catalogId, params.color || 'Metallic Silver');
  dlr.inventory.unshift(listing);
  lsWrite(STATIC_DEALERSHIPS_KEY, store);
  return { success: true, listing, dealership: dlr, account: debit.account };
}

export function staticUpdateDealerListing(params: {
  dealershipId: string;
  vehicleId: string;
  sellingNGN?: number;
  sellingCAD?: number;
  externalDealership?: any;
}) {
  const store = getSeededDealershipsStore();
  if (params.externalDealership) upsertLocalDealership(store, params.externalDealership);
  const dlr = store.dealerships.find((d) => d.id === params.dealershipId);
  const veh = dlr?.inventory.find((v: any) => v.vehicleId === params.vehicleId);
  if (!veh) return { success: false, error: 'Listing not found.' };
  if (params.sellingNGN && params.sellingNGN > 0) veh.sellingNGN = params.sellingNGN;
  if (params.sellingCAD && params.sellingCAD > 0) veh.sellingCAD = params.sellingCAD;
  lsWrite(STATIC_DEALERSHIPS_KEY, store);
  return { success: true, dealership: dlr };
}

export function staticUpgradeDealership(
  profile: UserProfile | null | undefined,
  params: { dealershipId: string; currency: 'NGN' | 'CAD'; externalDealership?: any }
) {
  const store = getSeededDealershipsStore();
  if (params.externalDealership) upsertLocalDealership(store, params.externalDealership);
  const dlr = store.dealerships.find((d) => d.id === params.dealershipId);
  if (!dlr) return { success: false, error: 'Dealership not found.' };
  if (dlr.showroomLevel >= 5) return { success: false, error: 'Already at Tier 5 max.' };
  const cost = params.currency === 'CAD' ? dlr.showroomLevel * 4500 : dlr.showroomLevel * 4_200_000;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Showroom Expansion Tier ${dlr.showroomLevel + 1}`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };
  dlr.showroomLevel += 1;
  dlr.maxSlots += 8;
  lsWrite(STATIC_DEALERSHIPS_KEY, store);
  return { success: true, dealership: dlr, account: debit.account };
}

export function staticBuyPublicVehicle(
  profile: UserProfile | null | undefined,
  params: { dealershipId: string; vehicleId: string; currency: 'NGN' | 'CAD'; externalDealership?: any }
) {
  const store = getSeededDealershipsStore();
  if (params.externalDealership) upsertLocalDealership(store, params.externalDealership);
  const dlr = store.dealerships.find((d) => d.id === params.dealershipId);
  const veh = dlr?.inventory.find((v: any) => v.vehicleId === params.vehicleId && v.status === 'AVAILABLE');
  if (!veh) return { success: false, error: 'Vehicle is no longer available.' };

  const price = params.currency === 'CAD' ? veh.sellingCAD : veh.sellingNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -price,
    title: `Bought ${veh.modelYear} ${veh.name} (${dlr.name})`,
    category: 'vehicle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  veh.status = 'SOLD';
  veh.soldToUid = profile?.uid || 'guest';
  veh.soldToUsername = profile?.username || 'buyer';
  veh.soldAt = new Date().toISOString();
  if (params.currency === 'CAD') dlr.totalRevenueCAD += price;
  else dlr.totalRevenueNGN += price;
  dlr.totalSoldCount = (dlr.totalSoldCount || 0) + 1;

  const mappedVehicleType: VehicleAsset['type'] =
    veh.category === 'superbike'
      ? 'bike'
      : veh.category === 'suv'
      ? 'suv'
      : veh.category === 'supercar'
      ? 'supercar'
      : veh.category === 'luxury_sedan'
      ? 'luxury_sedan'
      : 'sedan';

  const buyerVehicleAsset: VehicleAsset = {
    id: veh.vehicleId,
    name: `${veh.modelYear} ${veh.name}`,
    type: mappedVehicleType,
    price: veh.sellingNGN,
    speed: `+${veh.speedBonus} Speed`,
    prestige: Number(veh.prestigeBonus || 15),
    icon: veh.icon,
    desc: `${veh.condition} · ${veh.color} (${dlr.name})`,
    isOwned: true,
  };

  lsWrite(STATIC_DEALERSHIPS_KEY, store);
  return { success: true, buyerVehicleAsset, dealership: dlr, account: debit.account };
}

// ============================================================================
// 4. BUSINESS APP STATIC FALLBACK
// ============================================================================

const STATIC_BUSINESS_KEY_PREFIX = 'nl_static_v1_biz_';

export function staticGetBusinessesState(profile?: UserProfile | null) {
  const uid = userKey(profile);
  const key = `${STATIC_BUSINESS_KEY_PREFIX}${uid}`;
  const list = lsRead<any[]>(key, []);
  return { success: true, businesses: list, watSettlements: [] };
}

export function staticCreateBusiness(
  profile: UserProfile | null | undefined,
  params: {
    name: string;
    typeId: string;
    typeName: string;
    country: 'nigeria' | 'canada';
    startupCost: number;
    dailyRevenue: number;
    dailyExpenses: number;
  }
) {
  const cur: 'NGN' | 'CAD' = params.country === 'canada' ? 'CAD' : 'NGN';
  const debit = applyWalletMutationToProfile(profile, {
    currency: cur,
    deltaMajor: -params.startupCost,
    title: `Launched Venture: ${params.name}`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const uid = userKey(profile);
  const key = `${STATIC_BUSINESS_KEY_PREFIX}${uid}`;
  const list = lsRead<any[]>(key, []);
  const business = {
    id: `biz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: params.name,
    typeId: params.typeId,
    typeName: params.typeName,
    country: params.country,
    registeredDate: new Date().toISOString().slice(0, 10),
    level: 1,
    dailyRevenueMinor: majorToMinor(params.dailyRevenue).toString(),
    dailyExpensesMinor: majorToMinor(params.dailyExpenses).toString(),
    employeesCount: 2,
    upgrades: [],
    totalCollectedMinor: '0',
  };
  list.unshift(business);
  lsWrite(key, list);
  return { success: true, business, account: debit.account };
}

export function staticManageBusiness(
  profile: UserProfile | null | undefined,
  params: { businessId: string; action: 'hire' | 'upgrade'; upgradeName?: string }
) {
  const uid = userKey(profile);
  const key = `${STATIC_BUSINESS_KEY_PREFIX}${uid}`;
  const list = lsRead<any[]>(key, []);
  const biz = list.find((b) => b.id === params.businessId);
  if (!biz) return { success: false, error: 'Business not found.' };

  const isCad = biz.country === 'canada';
  const cur: 'NGN' | 'CAD' = isCad ? 'CAD' : 'NGN';
  const cost =
    params.action === 'hire' ? (isCad ? 600 : 120000) : isCad ? 1400 : 300000;

  const debit = applyWalletMutationToProfile(profile, {
    currency: cur,
    deltaMajor: -cost,
    title: `${params.action === 'hire' ? 'Hired Staff' : 'Upgraded Tier'}: ${biz.name}`,
    category: 'business',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const rev = parseMinorString(biz.dailyRevenueMinor);
  const boostPct = params.action === 'hire' ? 18n : 32n;
  biz.dailyRevenueMinor = (rev + (rev * boostPct) / 100n).toString();
  if (params.action === 'hire') {
    biz.employeesCount = (biz.employeesCount || 1) + 1;
  } else {
    biz.level = (biz.level || 1) + 1;
    biz.upgrades = [...(biz.upgrades || []), params.upgradeName || `Tier ${biz.level}`];
  }
  lsWrite(key, list);
  return { success: true, business: biz, account: debit.account };
}

// ============================================================================
// 5. FAMILY APP STATIC FALLBACK
// ============================================================================

const STATIC_FAMILY_KEY = 'nl_static_v1_family';
const STARTER_CITIZENS = [
  { username: 'tunde_lekki', usernameLower: 'tunde_lekki', state: 'lagos' },
  { username: 'ada_abuja', usernameLower: 'ada_abuja', state: 'abuja' },
  { username: 'kofi_toronto', usernameLower: 'kofi_toronto', state: 'canada' },
  { username: 'zainab_kano', usernameLower: 'zainab_kano', state: 'kano' },
  { username: 'chidi_enugu', usernameLower: 'chidi_enugu', state: 'enugu' },
];

function getStaticFamilyStore() {
  return lsRead<{ families: any[]; invites: any[] }>(STATIC_FAMILY_KEY, {
    families: [],
    invites: [],
  });
}

export function staticGetFamilyState(usernameLower: string) {
  const store = getStaticFamilyStore();
  const fam =
    store.families.find((f) =>
      (f.members || []).some((m: any) => m.username.toLowerCase() === usernameLower)
    ) || null;
  const incomingInvites = store.invites.filter(
    (i) => i.toUsername.toLowerCase() === usernameLower && i.status === 'pending'
  );
  const outgoingInvites = store.invites.filter(
    (i) => i.fromUsername.toLowerCase() === usernameLower && i.status === 'pending'
  );
  return {
    success: true,
    family: fam,
    incomingInvites,
    outgoingInvites,
    citizens: STARTER_CITIZENS,
  };
}

export function staticCreateFamily(usernameLower: string, params: { familyName: string; motto: string }) {
  const store = getStaticFamilyStore();
  const fam = {
    id: `fam_${Date.now()}`,
    name: params.familyName,
    motto: params.motto || 'Unity & Legacy',
    headUsername: usernameLower,
    members: [
      {
        username: usernameLower,
        displayName: usernameLower,
        role: 'Head',
        joinedAt: Date.now(),
      },
    ],
    activitiesLog: [
      {
        id: `act_${Date.now()}`,
        actor: usernameLower,
        summary: `@${usernameLower} established ${params.familyName}.`,
        timestamp: Date.now(),
      },
    ],
    events: [],
  };
  store.families.unshift(fam);
  lsWrite(STATIC_FAMILY_KEY, store);
  return { success: true, family: fam };
}

export function staticInviteFamily(
  usernameLower: string,
  params: { toUsername: string; proposedRole: string; isMarriageProposal: boolean }
) {
  const store = getStaticFamilyStore();
  const fam = store.families.find((f) =>
    f.members.some((m: any) => m.username.toLowerCase() === usernameLower)
  );
  if (!fam) return { success: false, error: 'Create a family first before inviting citizens.' };
  const target = params.toUsername.replace(/^@/, '').toLowerCase();
  if (target === usernameLower) return { success: false, error: 'You cannot invite yourself.' };

  const inv = {
    id: `finv_${Date.now()}`,
    familyId: fam.id,
    familyName: fam.name,
    fromUsername: usernameLower,
    toUsername: target,
    isMarriageProposal: params.isMarriageProposal,
    proposedRole: params.proposedRole,
    message: params.isMarriageProposal ? 'Marriage proposal' : 'Household invite',
    status: 'pending',
    createdAt: Date.now(),
  };
  store.invites.unshift(inv);

  // If inviting a starter NPC, accept automatically so static users can test tree & events live
  if (STARTER_CITIZENS.some((c) => c.usernameLower === target)) {
    inv.status = 'accepted';
    if (!fam.members.some((m: any) => m.username.toLowerCase() === target)) {
      fam.members.push({
        username: target,
        displayName: target,
        role: params.isMarriageProposal ? 'Spouse' : params.proposedRole,
        joinedAt: Date.now(),
        spouseUsername: params.isMarriageProposal ? usernameLower : undefined,
      });
      if (params.isMarriageProposal) {
        const selfMember = fam.members.find((m: any) => m.username.toLowerCase() === usernameLower);
        if (selfMember) selfMember.spouseUsername = target;
      }
      fam.activitiesLog.unshift({
        id: `act_${Date.now()}_acc`,
        actor: target,
        summary: `@${target} accepted ${params.isMarriageProposal ? 'marriage proposal' : 'household invite'} and joined ${fam.name}!`,
        timestamp: Date.now(),
      });
    }
  }

  lsWrite(STATIC_FAMILY_KEY, store);
  return { success: true, invite: inv };
}

export function staticRespondFamilyInvite(usernameLower: string, params: { inviteId: string; accept: boolean }) {
  const store = getStaticFamilyStore();
  const inv = store.invites.find((i) => i.id === params.inviteId);
  if (!inv) return { success: false, error: 'Invitation not found.' };
  inv.status = params.accept ? 'accepted' : 'declined';
  if (params.accept) {
    const fam = store.families.find((f) => f.id === inv.familyId);
    if (fam && !fam.members.some((m: any) => m.username.toLowerCase() === usernameLower)) {
      fam.members.push({
        username: usernameLower,
        role: inv.proposedRole,
        joinedAt: Date.now(),
      });
    }
  }
  lsWrite(STATIC_FAMILY_KEY, store);
  return { success: true };
}

export function staticUpdateFamilyRole(usernameLower: string, params: { targetUsername: string; role: string }) {
  const store = getStaticFamilyStore();
  const fam = store.families.find((f) => f.headUsername === usernameLower);
  const member = fam?.members.find((m: any) => m.username.toLowerCase() === params.targetUsername.toLowerCase());
  if (member) {
    member.role = params.role;
    lsWrite(STATIC_FAMILY_KEY, store);
    return { success: true };
  }
  return { success: false, error: 'Member not found.' };
}

export function staticCreateFamilyEvent(
  usernameLower: string,
  params: { title: string; activityType: string; scheduledDateTime: string }
) {
  const store = getStaticFamilyStore();
  const fam = store.families.find((f) =>
    f.members.some((m: any) => m.username.toLowerCase() === usernameLower)
  );
  if (!fam) return { success: false, error: 'Create or join a family first.' };
  const ev = {
    id: `fev_${Date.now()}`,
    title: params.title,
    activityType: params.activityType,
    scheduledDateTime: params.scheduledDateTime,
    createdBy: usernameLower,
    rsvps: { [usernameLower]: 'going' },
  };
  fam.events.unshift(ev);
  lsWrite(STATIC_FAMILY_KEY, store);
  return { success: true, event: ev };
}

export function staticRsvpFamilyEvent(usernameLower: string, params: { eventId: string; status: string }) {
  const store = getStaticFamilyStore();
  const fam = store.families.find((f) =>
    f.members.some((m: any) => m.username.toLowerCase() === usernameLower)
  );
  const ev = fam?.events.find((e: any) => e.id === params.eventId);
  if (ev) {
    ev.rsvps[usernameLower] = params.status;
    lsWrite(STATIC_FAMILY_KEY, store);
    return { success: true };
  }
  return { success: false };
}

export function staticLeaveFamily(usernameLower: string) {
  const store = getStaticFamilyStore();
  for (const fam of store.families) {
    fam.members = (fam.members || []).filter((m: any) => m.username.toLowerCase() !== usernameLower);
  }
  store.families = store.families.filter((f) => f.members.length > 0);
  lsWrite(STATIC_FAMILY_KEY, store);
  return { success: true };
}

// ============================================================================
// 6. NAIJA CHAT STATIC FALLBACK
// ============================================================================

const STATIC_CHAT_KEY = 'nl_static_v2_naijachat';

const SEED_CHAT_DIRECTORY = [
  { username: 'tunde_lekki', usernameLower: 'tunde_lekki', displayName: 'Tunde Adeyemi', bio: 'VI Tech & Espresso ☕', avatarEmoji: '🚀', isPlusActive: true, online: true },
  { username: 'ada_abuja', usernameLower: 'ada_abuja', displayName: 'Adaeze Nwosu', bio: 'Wuse Architect · Design', avatarEmoji: '✨', isPlusActive: false, online: true },
  { username: 'kofi_toronto', usernameLower: 'kofi_toronto', displayName: 'Kofi Mensah', bio: 'Toronto -> Lagos Bridge 🇨🇦🇳🇬', avatarEmoji: '🍁', isPlusActive: true, online: true },
  { username: 'zainab_kano', usernameLower: 'zainab_kano', displayName: 'Zainab Bello', bio: 'Entrepreneur & Foodie', avatarEmoji: '👑', isPlusActive: false, online: false },
];

function makeInitialChatProfile(myUsername: string, profile?: UserProfile | null, now = Date.now()) {
  const uname = myUsername.toLowerCase();
  return {
    usernameLower: uname,
    chatUsername: myUsername,
    displayName: `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || myUsername,
    bio: 'Naija Life Citizen',
    avatarEmoji: '😎',
    friends: ['tunde_lekki', 'ada_abuja'],
    incomingRequests: [{ from: 'kofi_toronto', createdAt: now - 3600_000 }],
    outgoingRequests: [],
    blockedUsers: [],
    streaks: {
      tunde_lekki: { days: 3, lastInteracted: now - 1800_000 },
      ada_abuja: { days: 2, lastInteracted: now - 900_000 },
    },
    privacyMessages: 'everyone',
    privacyStories: 'everyone',
    isPlusActive: Boolean(profile?.isSnapPlus),
    plusExpiresAt: profile?.snapPlusExpiresAt || 0,
    plusAutoRenew: Boolean(profile?.naijaChatPlusAutoRenew),
    plusCancelled: Boolean(profile?.naijaChatPlusCancelled),
    plusCustom: {
      profileTheme: 'emerald',
      appIcon: 'classic',
      chatBackground: 'default',
      storyFrame: 'classic',
    },
  };
}

function getStaticChatStore(myUsername: string, profile?: UserProfile | null) {
  const store = lsRead<any>(STATIC_CHAT_KEY, null);
  const now = Date.now();
  const uname = myUsername.toLowerCase();

  if (store && store.profiles) {
    if (!store.profiles[uname]) {
      store.profiles[uname] = makeInitialChatProfile(myUsername, profile, now);
      lsWrite(STATIC_CHAT_KEY, store);
    }
    return store;
  }

  const initial = {
    profiles: {
      [uname]: makeInitialChatProfile(myUsername, profile, now),
    },
    messages: [
      {
        id: 'nc_welcome_1',
        threadType: 'dm',
        fromUser: 'tunde_lekki',
        toUser: uname,
        text: 'E kaabo! Welcome to Naija Chat — your chats, stories, voice notes & Plus perks are live!',
        disappearSeconds: 0,
        timestamp: now - 1800_000,
        deliveredTo: [uname],
        readBy: [],
        reactions: [{ user: 'tunde_lekki', emoji: '🔥' }],
      },
      {
        id: 'nc_welcome_2',
        threadType: 'dm',
        fromUser: 'ada_abuja',
        toUser: uname,
        text: 'Check out the Stories tab or start a Group Chat with Lagos & Toronto friends anytime!',
        disappearSeconds: 0,
        timestamp: now - 900_000,
        deliveredTo: [uname],
        readBy: [],
        reactions: [],
      },
    ],
    stories: [
      {
        id: 'nc_st_1',
        author: 'tunde_lekki',
        authorDisplayName: 'Tunde Adeyemi',
        caption: 'Evening sunset drive across Lekki-Ikoyi Link Bridge 🌉✨',
        audience: 'public',
        storyStyle: 'gold_halo',
        bgGradient: 'from-amber-600 via-emerald-800 to-zinc-950',
        createdAt: now - 3600_000,
        expiresAt: now + 20 * 3600_000,
        viewers: [],
        reactions: [{ user: 'ada_abuja', emoji: '🔥' }],
      },
      {
        id: 'nc_st_2',
        author: 'kofi_toronto',
        authorDisplayName: 'Kofi Mensah',
        caption: 'Fresh suya + Tim Hortons coffee in downtown Toronto 🍁🔥',
        audience: 'public',
        storyStyle: 'emerald_pulse',
        bgGradient: 'from-rose-700 via-zinc-900 to-black',
        createdAt: now - 7200_000,
        expiresAt: now + 18 * 3600_000,
        viewers: [],
        reactions: [{ user: 'tunde_lekki', emoji: '❤️' }],
      },
    ],
    groups: [
      {
        id: 'grp_lagos_founders',
        name: 'Lagos & Diaspora Hub',
        creator: 'tunde_lekki',
        members: ['tunde_lekki', 'ada_abuja', uname],
        createdAt: now - 86400_000,
      },
    ],
  };

  lsWrite(STATIC_CHAT_KEY, initial);
  return initial;
}

export function staticGetChatState(myUsername: string, profile?: UserProfile | null) {
  const store = getStaticChatStore(myUsername, profile);
  const uname = myUsername.toLowerCase();
  const now = Date.now();
  store.stories = (store.stories || []).filter((s: any) => s.expiresAt > now);
  store.messages = (store.messages || []).filter((m: any) => !m.expiresAt || m.expiresAt > now);
  lsWrite(STATIC_CHAT_KEY, store);

  const prof = store.profiles[uname];
  const relMsgs = store.messages.filter(
    (m: any) =>
      (m.threadType === 'dm' && (m.fromUser === uname || m.toUser === uname)) ||
      (m.threadType === 'group' &&
        store.groups.some((g: any) => g.id === m.groupId && g.members.includes(uname)))
  );

  return {
    success: true,
    profile: prof,
    messages: relMsgs,
    stories: store.stories,
    groups: store.groups.filter((g: any) => g.members.includes(uname)),
    onlineUsers: ['tunde_lekki', 'ada_abuja', 'kofi_toronto', uname],
  };
}

export function staticGetChatUsers(myUsername: string, profile?: UserProfile | null) {
  const store = getStaticChatStore(myUsername, profile);
  const selfProf = store.profiles[myUsername.toLowerCase()];
  const users = [...SEED_CHAT_DIRECTORY];
  if (selfProf && !users.some((u) => u.usernameLower === selfProf.usernameLower)) {
    users.unshift({
      username: selfProf.chatUsername || myUsername,
      usernameLower: selfProf.usernameLower,
      displayName: selfProf.displayName,
      bio: selfProf.bio,
      avatarEmoji: selfProf.avatarEmoji,
      isPlusActive: Boolean(selfProf.isPlusActive),
      online: true,
    });
  }
  return { success: true, users };
}

export function staticChatRead(myUsername: string, peerOrGroupId: string, isGroup: boolean) {
  const store = getStaticChatStore(myUsername);
  const uname = myUsername.toLowerCase();
  for (const m of store.messages) {
    const match = isGroup
      ? m.groupId === peerOrGroupId
      : m.threadType === 'dm' &&
        ((m.fromUser === peerOrGroupId && m.toUser === uname) ||
          (m.fromUser === uname && m.toUser === peerOrGroupId));
    if (match && !m.readBy.includes(uname)) {
      m.readBy.push(uname);
    }
  }
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true };
}

export function staticChatSend(
  myUsername: string,
  params: {
    toUsername?: string;
    groupId?: string;
    text: string;
    mediaDataUrl?: string;
    mediaType?: 'image' | 'video' | 'voice';
    durationSecs?: number;
    filterUsed?: string;
    disappearSeconds?: number;
    replyToStoryId?: string;
  }
) {
  const store = getStaticChatStore(myUsername);
  const uname = myUsername.toLowerCase();
  const now = Date.now();
  const dis = Number(params.disappearSeconds) || 0;
  const msg = {
    id: `nc_m_${now}_${Math.random().toString(36).slice(2, 6)}`,
    threadType: params.groupId ? 'group' : 'dm',
    groupId: params.groupId,
    fromUser: uname,
    toUser: params.toUsername?.toLowerCase(),
    text: params.text,
    mediaDataUrl: params.mediaDataUrl,
    mediaType: params.mediaType,
    durationSecs: params.durationSecs,
    filterUsed: params.filterUsed,
    disappearSeconds: dis,
    expiresAt: dis > 0 ? now + dis * 1000 : undefined,
    replyToStoryId: params.replyToStoryId,
    timestamp: now,
    deliveredTo: params.toUsername ? [params.toUsername.toLowerCase()] : [],
    readBy: [uname],
    reactions: [],
  };
  store.messages.push(msg);

  // Update chat streak for DM
  if (params.toUsername) {
    const peer = params.toUsername.toLowerCase();
    const prof = store.profiles[uname];
    if (prof) {
      prof.streaks = prof.streaks || {};
      const prev = prof.streaks[peer];
      prof.streaks[peer] = { days: (prev?.days || 0) + 1, lastInteracted: now };
    }
  }

  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true, message: msg };
}

export function staticChatReact(myUsername: string, messageId: string, emoji: string) {
  const store = getStaticChatStore(myUsername);
  const uname = myUsername.toLowerCase();
  const m = store.messages.find((x: any) => x.id === messageId);
  if (m) {
    const cur: Array<{ user: string; emoji: string }> = Array.isArray(m.reactions) ? m.reactions : [];
    const exists = cur.some((r) => r.user === uname && r.emoji === emoji);
    m.reactions = exists
      ? cur.filter((r) => !(r.user === uname && r.emoji === emoji))
      : [...cur, { user: uname, emoji }];
    lsWrite(STATIC_CHAT_KEY, store);
  }
  return { success: true };
}

export function staticFriendRequest(myUsername: string, toUsername: string) {
  const store = getStaticChatStore(myUsername);
  const prof = store.profiles[myUsername.toLowerCase()];
  const target = toUsername.replace(/^@/, '').toLowerCase();
  if (SEED_CHAT_DIRECTORY.some((u) => u.usernameLower === target)) {
    if (!prof.friends.includes(target)) prof.friends.push(target);
  } else if (!(prof.outgoingRequests || []).some((r: any) => (r.to || r) === target)) {
    prof.outgoingRequests = [...(prof.outgoingRequests || []), { to: target, createdAt: Date.now() }];
  }
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true };
}

export function staticFriendRespond(myUsername: string, requesterUsername: string, accept: boolean) {
  const store = getStaticChatStore(myUsername);
  const prof = store.profiles[myUsername.toLowerCase()];
  const req = requesterUsername.toLowerCase();
  prof.incomingRequests = (prof.incomingRequests || []).filter((r: any) => (r.from || r) !== req);
  if (accept && !prof.friends.includes(req)) prof.friends.push(req);
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true };
}

export function staticCreateChatGroup(myUsername: string, name: string, members: string[]) {
  const store = getStaticChatStore(myUsername);
  const uname = myUsername.toLowerCase();
  const group = {
    id: `grp_${Date.now()}`,
    name,
    creator: uname,
    members: Array.from(new Set([uname, ...members.map((m) => m.toLowerCase())])),
    createdAt: Date.now(),
  };
  store.groups.unshift(group);
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true, group };
}

export function staticPostChatStory(
  myUsername: string,
  params: {
    caption: string;
    mediaDataUrl?: string;
    mediaType?: 'image' | 'video';
    audience: 'friends' | 'public';
    storyStyle: string;
  }
) {
  const store = getStaticChatStore(myUsername);
  const prof = store.profiles[myUsername.toLowerCase()];
  const now = Date.now();
  const story = {
    id: `nc_st_${now}`,
    author: myUsername.toLowerCase(),
    authorDisplayName: prof?.displayName || myUsername,
    caption: params.caption,
    mediaDataUrl: params.mediaDataUrl,
    mediaType: params.mediaType,
    audience: params.audience,
    storyStyle: params.storyStyle || 'classic',
    bgGradient:
      params.storyStyle === 'gold_halo'
        ? 'from-amber-600 via-yellow-900 to-black'
        : params.storyStyle === 'emerald_pulse'
        ? 'from-emerald-600 via-teal-950 to-black'
        : 'from-emerald-800 to-zinc-950',
    createdAt: now,
    expiresAt: now + 24 * 3600_000,
    viewers: [],
    reactions: [],
  };
  store.stories.unshift(story);
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true, story };
}

export function staticViewChatStory(myUsername: string, storyId: string) {
  const store = getStaticChatStore(myUsername);
  const st = store.stories.find((s: any) => s.id === storyId);
  const uname = myUsername.toLowerCase();
  if (st && !st.viewers.includes(uname)) {
    st.viewers.push(uname);
    lsWrite(STATIC_CHAT_KEY, store);
  }
  return { success: true };
}

export function staticReactChatStory(myUsername: string, storyId: string, emoji: string) {
  const store = getStaticChatStore(myUsername);
  const st = store.stories.find((s: any) => s.id === storyId);
  const uname = myUsername.toLowerCase();
  if (st) {
    const cur: Array<{ user: string; emoji: string }> = Array.isArray(st.reactions) ? st.reactions : [];
    if (!cur.some((r) => r.user === uname && r.emoji === emoji)) {
      st.reactions = [...cur, { user: uname, emoji }];
      lsWrite(STATIC_CHAT_KEY, store);
    }
  }
  return { success: true };
}

export function staticUpdateChatProfile(myUsername: string, patch: any) {
  const store = getStaticChatStore(myUsername);
  const uname = myUsername.toLowerCase();
  store.profiles[uname] = { ...store.profiles[uname], ...patch };
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true, profile: store.profiles[uname] };
}

export function staticSubscribeChatPlus(myUsername: string, profile?: UserProfile | null) {
  const debit = applyWalletMutationToProfile(profile, {
    currency: 'NGN',
    deltaMajor: -10_000,
    title: 'Naija Chat Plus (Weekly Subscription)',
    category: 'lifestyle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const store = getStaticChatStore(myUsername, profile);
  const prof = store.profiles[myUsername.toLowerCase()];
  const expiresAt = Date.now() + 7 * 86400_000;
  prof.isPlusActive = true;
  prof.plusExpiresAt = expiresAt;
  prof.plusAutoRenew = true;
  prof.plusCancelled = false;
  prof.plusNextBillingAt = expiresAt;
  lsWrite(STATIC_CHAT_KEY, store);
  return {
    success: true,
    profile: prof,
    account: { ...debit.account, snapPlusExpiresAt: expiresAt },
    message: 'Naija Chat Plus activated (₦10,000/week)!',
  };
}

export function staticCancelChatPlus(myUsername: string, cancelled: boolean) {
  const store = getStaticChatStore(myUsername);
  const prof = store.profiles[myUsername.toLowerCase()];
  prof.plusCancelled = cancelled;
  prof.plusAutoRenew = !cancelled;
  lsWrite(STATIC_CHAT_KEY, store);
  return {
    success: true,
    message: cancelled ? 'Auto-renewal cancelled cleanly.' : 'Sunday auto-renewal resumed.',
  };
}

export function staticToggleBlockChatUser(myUsername: string, targetUsername: string, block: boolean) {
  const store = getStaticChatStore(myUsername);
  const prof = store.profiles[myUsername.toLowerCase()];
  const target = targetUsername.toLowerCase();
  if (block) {
    if (!prof.blockedUsers.includes(target)) prof.blockedUsers.push(target);
  } else {
    prof.blockedUsers = (prof.blockedUsers || []).filter((u: string) => u !== target);
  }
  lsWrite(STATIC_CHAT_KEY, store);
  return { success: true };
}

// ============================================================================
// 7. PETS, RIDES, GOVERNMENT, INVEST, PREDICTIONS & LAPTOP OS FALLBACKS
// ============================================================================

const STATIC_PETS_KEY_PREFIX = 'nl_static_v1_pets_';

export function staticGetPetsState(profile?: UserProfile | null) {
  const key = `${STATIC_PETS_KEY_PREFIX}${userKey(profile)}`;
  const stored = lsRead<any[]>(key, []);
  const profilePets = Array.isArray((profile as any)?.ownedInteractivePets) ? (profile as any).ownedInteractivePets : [];
  const merged = stored.length > 0 ? stored : profilePets;
  return { success: true, catalog: PET_CATALOG, ownedPets: merged };
}

export function staticAdoptPet(
  profile: UserProfile | null | undefined,
  params: { speciesId: string; petName?: string; currency: 'NGN' | 'CAD' }
) {
  const spec = PET_CATALOG.find((p) => p.id === params.speciesId);
  if (!spec) return { success: false, error: 'Pet breed not found.' };
  const price = params.currency === 'CAD' ? spec.priceCAD : spec.priceNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -price,
    title: `Adopted ${params.petName || spec.name}`,
    category: 'lifestyle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const key = `${STATIC_PETS_KEY_PREFIX}${userKey(profile)}`;
  const pets = staticGetPetsState(profile).ownedPets;
  const pet = {
    id: `pet_${Date.now()}`,
    speciesId: spec.id,
    breedName: spec.name,
    petName: (params.petName || spec.name.split(' ')[0]).trim(),
    hunger: 92,
    energy: 95,
    happiness: 94,
    health: 100,
    adoptedAt: new Date().toISOString(),
  };
  const next = [pet, ...pets];
  lsWrite(key, next);
  return { success: true, pet, account: debit.account };
}

export function staticCarePet(
  profile: UserProfile | null | undefined,
  params: { petId: string; action: PetCareActionId; currency: 'NGN' | 'CAD' }
) {
  const shop = PET_CARE_SHOP.find((i) => i.id === params.action);
  if (!shop) return { success: false, error: 'Unknown care supply.' };
  const cost = params.currency === 'CAD' ? shop.costCAD : shop.costNGN;
  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -cost,
    title: `Pet Care: ${shop.label}`,
    category: 'lifestyle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const key = `${STATIC_PETS_KEY_PREFIX}${userKey(profile)}`;
  const pets = staticGetPetsState(profile).ownedPets;
  const pet = pets.find((p: any) => p.id === params.petId);
  if (!pet) return { success: false, error: 'Pet not found.' };

  if (params.action === 'feed') pet.hunger = Math.min(100, (pet.hunger || 70) + 25);
  if (params.action === 'play') {
    pet.happiness = Math.min(100, (pet.happiness || 70) + 22);
    pet.energy = Math.max(20, (pet.energy || 80) - 8);
  }
  if (params.action === 'treat') {
    pet.happiness = Math.min(100, (pet.happiness || 70) + 18);
    pet.hunger = Math.min(100, (pet.hunger || 70) + 10);
  }
  if (params.action === 'groom') {
    pet.happiness = Math.min(100, (pet.happiness || 70) + 15);
    pet.health = Math.min(100, (pet.health || 90) + 8);
  }
  if (params.action === 'vet') pet.health = 100;
  if (params.action === 'bed') pet.energy = 100;

  lsWrite(key, pets);
  return { success: true, pet, account: debit.account };
}

// --- RIDES ---
const STATIC_RIDES_KEY_PREFIX = 'nl_static_v1_rides_';
const RIDE_COMPANY_NAMES: Record<string, { name: string; baseNGN: number; perNGN: number; baseCAD: number; perCAD: number }> = {
  ekogo: { name: 'EkoGo', baseNGN: 40000, perNGN: 1450, baseCAD: 45, perCAD: 2.35 },
  swiftcab: { name: 'SwiftCab', baseNGN: 48500, perNGN: 1850, baseCAD: 58, perCAD: 2.95 },
  mapleride: { name: 'RoyalLux Ride', baseNGN: 68000, perNGN: 2650, baseCAD: 88, perCAD: 4.2 },
};

export function staticGetRidesState(profile?: UserProfile | null) {
  const key = `${STATIC_RIDES_KEY_PREFIX}${userKey(profile)}`;
  return { success: true, history: lsRead<any[]>(key, []) };
}

export function staticBookRide(
  profile: UserProfile | null | undefined,
  params: {
    companyId: string;
    pickup: string;
    destination: string;
    distanceKm: number;
    trafficMultiplier: number;
    country: 'nigeria' | 'canada';
  }
) {
  const co = RIDE_COMPANY_NAMES[params.companyId] || RIDE_COMPANY_NAMES.ekogo;
  const isCad = params.country === 'canada';
  const cur: 'NGN' | 'CAD' = isCad ? 'CAD' : 'NGN';
  const fare = isCad
    ? Math.max(45, Number(((co.baseCAD + params.distanceKm * co.perCAD) * params.trafficMultiplier).toFixed(2)))
    : Math.max(40000, Math.round((co.baseNGN + params.distanceKm * co.perNGN) * params.trafficMultiplier));

  const debit = applyWalletMutationToProfile(profile, {
    currency: cur,
    deltaMajor: -fare,
    title: `${co.name}: ${params.destination}`,
    category: 'travel',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const drivers = ['Ibrahim S.', 'Chinedu O.', 'Tolu A.', 'Liam R.', 'Sadiq M.'];
  const ride = {
    id: `ride_${Date.now()}`,
    companyId: params.companyId,
    companyName: co.name,
    pickup: params.pickup,
    destination: params.destination,
    fareMajor: fare,
    currency: cur,
    driverName: drivers[Math.floor(Math.random() * drivers.length)],
    vehiclePlate: isCad ? 'ON-492X' : 'LAG-814KW',
    status: 'SEARCHING',
    createdAt: Date.now(),
  };

  const key = `${STATIC_RIDES_KEY_PREFIX}${userKey(profile)}`;
  const history = [ride, ...lsRead<any[]>(key, [])].slice(0, 30);
  lsWrite(key, history);
  return { success: true, ride, account: debit.account };
}

export function staticUpdateRideStatus(profile: UserProfile | null | undefined, rideId: string, status: string) {
  const key = `${STATIC_RIDES_KEY_PREFIX}${userKey(profile)}`;
  const history = lsRead<any[]>(key, []);
  const r = history.find((x) => x.id === rideId);
  if (r) {
    r.status = status;
    lsWrite(key, history);
  }
  return { success: true };
}

// --- GOVERNMENT ---
const STATIC_GOV_KEY = 'nl_static_v1_elections';

export function staticGetGovElections(baseList: any[]) {
  const saved = lsRead<any[] | null>(STATIC_GOV_KEY, null);
  if (saved && saved.length > 0) return { success: true, elections: saved };
  lsWrite(STATIC_GOV_KEY, baseList);
  return { success: true, elections: baseList };
}

export function staticGovDeclare(
  profile: UserProfile | null | undefined,
  baseList: any[],
  params: { country: 'nigeria' | 'canada'; jurisdiction: string; party: string; manifesto: string }
) {
  const elections = staticGetGovElections(baseList).elections;
  const race = elections.find(
    (e) => e.country === params.country && e.jurisdiction.toLowerCase() === params.jurisdiction.toLowerCase()
  );
  if (!race) return { success: false, error: 'Election race not found.' };
  const uid = profile?.uid || userKey(profile);
  if (race.candidates.some((c: any) => c.uid === uid)) {
    return { success: false, error: 'You are already registered as a candidate in this race.' };
  }
  const debit = applyWalletMutationToProfile(profile, {
    currency: race.currency,
    deltaMajor: -race.filingFeeMajor,
    title: `Electoral Filing Fee: ${race.officeTitle}`,
    category: 'lifestyle',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  race.candidates.push({
    id: `cand_${Date.now()}`,
    uid,
    username: profile?.username || 'citizen',
    displayName: `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || profile?.username || 'Candidate',
    party: params.party || 'Independent Coalition',
    manifesto: params.manifesto,
    announcements: [],
    votes: 1, // candidate self-vote / momentum
    filedAt: Date.now(),
  });
  lsWrite(STATIC_GOV_KEY, elections);
  return { success: true, elections, account: debit.account };
}

export function staticGovVote(profile: UserProfile | null | undefined, electionId: string, candidateId: string, baseList: any[]) {
  const elections = staticGetGovElections(baseList).elections;
  const race = elections.find((e) => e.id === electionId);
  if (!race) return { success: false, error: 'Election not found.' };
  const uid = profile?.uid || userKey(profile);
  if (race.votersByUid?.[uid]) return { success: false, error: 'You have already cast your ballot in this election.' };
  const cand = race.candidates.find((c: any) => c.id === candidateId);
  if (!cand) return { success: false, error: 'Candidate not found.' };
  cand.votes += 1;
  race.votersByUid = race.votersByUid || {};
  race.votersByUid[uid] = candidateId;
  race.hasVoted = true;
  race.myVoteCandidateId = candidateId;
  lsWrite(STATIC_GOV_KEY, elections);
  return { success: true, elections };
}

export function staticGovAnnounce(profile: UserProfile | null | undefined, electionId: string, text: string, baseList: any[]) {
  const elections = staticGetGovElections(baseList).elections;
  const race = elections.find((e) => e.id === electionId);
  const uid = profile?.uid || userKey(profile);
  const cand = race?.candidates.find((c: any) => c.uid === uid);
  if (!cand) return { success: false, error: 'Candidate profile not found in this race.' };
  cand.announcements.unshift({ id: `ann_${Date.now()}`, text, createdAt: Date.now() });
  lsWrite(STATIC_GOV_KEY, elections);
  return { success: true, elections };
}

export function staticGovConclude(electionId: string, baseList: any[]) {
  const elections = staticGetGovElections(baseList).elections;
  const race = elections.find((e) => e.id === electionId);
  if (!race) return { success: false, error: 'Race not found.' };
  const sorted = [...(race.candidates || [])].sort((a: any, b: any) => b.votes - a.votes);
  race.status = 'CONCLUDED';
  if (sorted[0]) {
    race.winnerUsername = sorted[0].username;
    race.winnerDisplayName = sorted[0].displayName;
  }
  lsWrite(STATIC_GOV_KEY, elections);
  return { success: true, elections };
}

// --- INVEST ---
const STATIC_INVEST_KEY_PREFIX = 'nl_static_v1_invest_';

export function staticGetInvestSnapshot(profile?: UserProfile | null) {
  const snap = buildFallbackMarketSnapshot();
  const key = `${STATIC_INVEST_KEY_PREFIX}${userKey(profile)}`;
  const stored = lsRead<{ holdings: any[]; orders: any[] }>(key, { holdings: [], orders: [] });
  const priceMap: Record<string, number> = {};
  for (const q of snap.quotes) priceMap[q.symbol] = q.currentPrice;

  const holdings = stored.holdings.map((h) => {
    const curPrice = priceMap[h.symbol] ?? h.avgCost;
    const mv = Number((h.quantity * curPrice).toFixed(2));
    const uPnl = Number(((curPrice - h.avgCost) * h.quantity).toFixed(2));
    return { ...h, currentPrice: curPrice, marketValue: mv, unrealizedPnl: uPnl };
  });

  return { success: true, quotes: snap.quotes, holdings, orders: stored.orders };
}

export function staticExecuteInvestTrade(
  profile: UserProfile | null | undefined,
  params: { symbol: string; side: 'buy' | 'sell'; quantity: number }
) {
  const snap = staticGetInvestSnapshot(profile);
  const asset = snap.quotes.find((q) => q.symbol === params.symbol);
  if (!asset) return { success: false, error: 'Asset not found.' };
  const qty = Number(params.quantity);
  if (!Number.isFinite(qty) || qty <= 0) return { success: false, error: 'Invalid quantity.' };

  const totalMajor = Number((qty * asset.currentPrice).toFixed(2));
  const key = `${STATIC_INVEST_KEY_PREFIX}${userKey(profile)}`;
  const stored = lsRead<{ holdings: any[]; orders: any[] }>(key, { holdings: [], orders: [] });
  let existing = stored.holdings.find((h) => h.symbol === asset.symbol);

  if (params.side === 'buy') {
    const debit = applyWalletMutationToProfile(profile, {
      currency: asset.currency,
      deltaMajor: -totalMajor,
      title: `Sim Exchange BUY ${qty} ${asset.symbol}`,
      category: 'investment',
    });
    if (!debit.ok) return { success: false, error: debit.error };

    if (!existing) {
      existing = {
        symbol: asset.symbol,
        currency: asset.currency,
        quantity: qty,
        avgCost: asset.currentPrice,
        realizedPnl: 0,
      };
      stored.holdings.push(existing);
    } else {
      const oldCost = existing.quantity * existing.avgCost;
      existing.quantity = Number((existing.quantity + qty).toFixed(4));
      existing.avgCost = Number(((oldCost + totalMajor) / existing.quantity).toFixed(2));
    }

    stored.orders.unshift({
      id: `ord_${Date.now()}`,
      symbol: asset.symbol,
      side: 'buy',
      quantity: qty,
      unitPrice: asset.currentPrice,
      totalMajor,
      currency: asset.currency,
      timestamp: Date.now(),
    });
    lsWrite(key, stored);
    return { success: true, account: debit.account, snapshot: staticGetInvestSnapshot(profile) };
  }

  // SELL
  if (!existing || existing.quantity < qty) {
    return { success: false, error: `Insufficient ${asset.symbol} units to sell.` };
  }
  const credit = applyWalletMutationToProfile(profile, {
    currency: asset.currency,
    deltaMajor: totalMajor,
    title: `Sim Exchange SELL ${qty} ${asset.symbol}`,
    category: 'business',
  });
  if (!credit.ok) return { success: false, error: credit.error };

  const pnl = Number(((asset.currentPrice - existing.avgCost) * qty).toFixed(2));
  existing.quantity = Number((existing.quantity - qty).toFixed(4));
  existing.realizedPnl = Number(((existing.realizedPnl || 0) + pnl).toFixed(2));

  stored.orders.unshift({
    id: `ord_${Date.now()}`,
    symbol: asset.symbol,
    side: 'sell',
    quantity: qty,
    unitPrice: asset.currentPrice,
    totalMajor,
    currency: asset.currency,
    pnlMajor: pnl,
    timestamp: Date.now(),
  });
  lsWrite(key, stored);
  return { success: true, account: credit.account, snapshot: staticGetInvestSnapshot(profile) };
}

// --- PREDICTIONS ---
const STATIC_PRED_KEY_PREFIX = 'nl_static_v1_preds_';

export function staticSubmitPrediction(
  profile: UserProfile | null | undefined,
  params: { fixtureId: string; pick: 'HOME_WIN' | 'DRAW' | 'AWAY_WIN' }
) {
  const key = `${STATIC_PRED_KEY_PREFIX}${userKey(profile)}`;
  const preds = lsRead<any[]>(key, []);
  if (preds.some((p) => p.fixtureId === params.fixtureId)) {
    return { success: false, error: 'You already locked a prediction for this match.' };
  }
  const entry = {
    id: `prd_${Date.now()}`,
    fixtureId: params.fixtureId,
    pick: params.pick,
    status: 'PENDING',
    pointsAwarded: 0,
    submittedAt: Date.now(),
  };
  const next = [entry, ...preds];
  lsWrite(key, next);
  return { success: true, predictions: next };
}

export function staticGetPredictions(profile?: UserProfile | null) {
  const key = `${STATIC_PRED_KEY_PREFIX}${userKey(profile)}`;
  return lsRead<any[]>(key, []);
}

// --- LAPTOP OS ---
export function staticCompleteCoding(
  profile: UserProfile,
  params: {
    challengeId: string;
    xpGain: number;
    isCyberMission?: boolean;
    currency?: 'NGN' | 'CAD';
    rewardNGN?: number;
    rewardCAD?: number;
  }
) {
  const nextXp = (profile.codingXp || 0) + params.xpGain;
  const nextLevel = Math.min(10, 1 + Math.floor(nextXp / 250));
  const completedChallenges = Array.from(
    new Set([
      ...(profile.completedCodingChallenges || []),
      ...(!params.isCyberMission ? [params.challengeId] : []),
    ])
  );
  const completedCyberMissions = Array.from(
    new Set([
      ...(profile.completedCyberMissions || []),
      ...(params.isCyberMission ? [params.challengeId] : []),
    ])
  );

  let account: any = {
    ngnKobo: profile.ngnKobo,
    cadCents: profile.cadCents,
    bankNaira: profile.bankNaira,
    cashNaira: 0,
    bankCAD: profile.bankCAD,
    receipts: profile.receipts || [],
    codingXp: nextXp,
    codingLevel: nextLevel,
    completedCodingChallenges: completedChallenges,
    completedCyberMissions,
  };

  if (params.isCyberMission) {
    const cur = params.currency || 'NGN';
    const amt = cur === 'CAD' ? params.rewardCAD || 0 : params.rewardNGN || 0;
    const credit = applyWalletMutationToProfile(profile, {
      currency: cur,
      deltaMajor: amt,
      title: `Cyber Defense Bounty: ${params.challengeId}`,
      category: 'career',
    });
    if (credit.ok) {
      account = {
        ...credit.account,
        codingXp: nextXp,
        codingLevel: nextLevel,
        completedCodingChallenges: completedChallenges,
        completedCyberMissions,
      };
    }
  }

  return { success: true, account };
}

export function staticCompleteFreelance(
  profile: UserProfile,
  params: { contractTitle: string; clientName: string; currency: 'NGN' | 'CAD'; rewardMajor: number; xpGain: number }
) {
  const nextXp = (profile.codingXp || 0) + params.xpGain;
  const nextLevel = Math.min(10, 1 + Math.floor(nextXp / 250));
  const credit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: params.rewardMajor,
    title: `Freelance Payout: ${params.contractTitle} (${params.clientName})`,
    category: 'career',
  });
  if (!credit.ok) return { success: false, error: credit.error };
  return {
    success: true,
    account: { ...credit.account, codingXp: nextXp, codingLevel: nextLevel },
  };
}

export function staticRunUndergroundOp(
  profile: UserProfile,
  params: {
    opName: string;
    puzzleCorrect: boolean;
    riskPct: number;
    rewardNGN: number;
    rewardCAD: number;
    penaltyNGN: number;
    penaltyCAD: number;
    currency: 'NGN' | 'CAD';
  }
) {
  const successOdds = params.puzzleCorrect ? Math.max(0.15, (100 - params.riskPct) / 100) : 0.12;
  const won = Math.random() <= successOdds;
  const reward = params.currency === 'CAD' ? params.rewardCAD : params.rewardNGN;
  const penalty = params.currency === 'CAD' ? params.penaltyCAD : params.penaltyNGN;

  if (won) {
    const credit = applyWalletMutationToProfile(profile, {
      currency: params.currency,
      deltaMajor: reward,
      title: `Sandbox Signal Success: ${params.opName}`,
      category: 'business',
    });
    const nextXp = (profile.codingXp || 0) + 140;
    const nextLevel = Math.min(10, 1 + Math.floor(nextXp / 250));
    return {
      success: true,
      outcome: 'SUCCESS',
      message: `Decoded ${params.opName}! +${params.currency === 'CAD' ? `$${reward} CAD` : `₦${reward.toLocaleString()}`} & +140 XP.`,
      account: credit.ok ? { ...credit.account, codingXp: nextXp, codingLevel: nextLevel } : undefined,
      healthDelta: 0,
      happinessDelta: 6,
    };
  }

  const debit = applyWalletMutationToProfile(profile, {
    currency: params.currency,
    deltaMajor: -Math.min(penalty, params.currency === 'CAD' ? (profile.bankCAD || 0) : (profile.bankNaira || 0)),
    title: `Counter-Trace Fine: ${params.opName}`,
    category: 'lifestyle',
  });
  return {
    success: true,
    outcome: 'DETECTED',
    message: `Counter-trace detected on ${params.opName}! Signal reset.`,
    account: debit.ok ? debit.account : undefined,
    healthDelta: -4,
    happinessDelta: -5,
  };
}

// ============================================================================
// 8. NPC HOTELS BOOKING & ROOM LOCKS STATIC FALLBACK
// ============================================================================

const STATIC_HOTELS_STATE_KEY = 'nl_static_v1_hotels';

interface StaticHotelsStore {
  bookings: HotelBooking[];
  locks: HotelRoomLock[];
}

function getStaticHotelsStore(): StaticHotelsStore {
  return lsRead<StaticHotelsStore>(STATIC_HOTELS_STATE_KEY, { bookings: [], locks: [] });
}

export function staticGetHotelsState(profile?: UserProfile | null, hotelId?: string) {
  const store = getStaticHotelsStore();
  const uid = profile?.uid || userKey(profile);
  const activeLocks = store.locks.filter(
    (l) =>
      (l.status === 'UPCOMING' || l.status === 'CHECKED_IN') &&
      (!hotelId || l.hotelId === hotelId)
  );
  const bookings = store.bookings.filter((b) => b.guestUid === uid);
  return {
    success: true,
    todayDate: getGameTodayIsoDate(),
    locks: activeLocks,
    bookings,
  };
}

export function staticBookHotelRoom(
  profile: UserProfile | null | undefined,
  params: {
    hotelId: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
  }
) {
  const hotel = HOTELS_BY_ID[params.hotelId];
  if (!hotel) return { success: false, error: 'Selected hotel not found.' };
  const room = hotel.rooms.find((r) => r.roomId === params.roomId);
  if (!room) return { success: false, error: 'Selected room does not exist.' };
  if (!isValidIsoDate(params.checkInDate) || !isValidIsoDate(params.checkOutDate)) {
    return { success: false, error: 'Invalid check-in or check-out dates.' };
  }
  const today = getGameTodayIsoDate();
  if (params.checkInDate < today) {
    return { success: false, error: 'Check-in date cannot be in the past.' };
  }
  const nights = calculateNights(params.checkInDate, params.checkOutDate);
  if (nights < 1 || nights > 60) {
    return { success: false, error: 'Stay duration must be between 1 and 60 nights.' };
  }

  const store = getStaticHotelsStore();
  const conflict = store.locks.find(
    (l) =>
      l.hotelId === hotel.id &&
      l.roomId === room.roomId &&
      (l.status === 'UPCOMING' || l.status === 'CHECKED_IN') &&
      datesOverlap(params.checkInDate, params.checkOutDate, l.checkInDate, l.checkOutDate)
  );
  if (conflict) {
    return {
      success: false,
      error: `Room ${room.roomNumber} is already booked (${conflict.checkInDate} → ${conflict.checkOutDate}).`,
    };
  }

  const pricePerNight = getRoomNightPrice(room, hotel.currency);
  const totalCost = Math.round(pricePerNight * nights * 100) / 100;

  const debit = applyWalletMutationToProfile(profile, {
    currency: hotel.currency,
    deltaMajor: -totalCost,
    title: `Hotel Stay: ${hotel.shortName} · Rm ${room.roomNumber} (${nights}n)`,
    category: 'hotel',
  });
  if (!debit.ok) return { success: false, error: debit.error };

  const uid = profile?.uid || userKey(profile);
  const nowMs = Date.now();
  const bookingId = `htlbk_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date(nowMs).toISOString();

  const booking: HotelBooking = {
    bookingId,
    guestUid: uid,
    guestUsername: profile?.username || 'Citizen',
    hotelId: hotel.id,
    hotelName: hotel.name,
    regionId: hotel.regionId,
    city: hotel.city,
    country: hotel.country,
    currency: hotel.currency,
    roomId: room.roomId,
    roomNumber: room.roomNumber,
    roomType: room.roomType,
    roomLabel: room.label,
    checkInDate: params.checkInDate,
    checkOutDate: params.checkOutDate,
    nights,
    pricePerNight,
    totalCost,
    cancellationPolicy: hotel.cancellationPolicy,
    refundAmount: 0,
    status: 'UPCOMING',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const lock: HotelRoomLock = {
    lockId: bookingId,
    bookingId,
    guestUid: uid,
    hotelId: hotel.id,
    roomId: room.roomId,
    roomType: room.roomType,
    checkInDate: params.checkInDate,
    checkOutDate: params.checkOutDate,
    status: 'UPCOMING',
    visibility: 'public',
    updatedAt: nowIso,
  };

  store.bookings.unshift(booking);
  store.locks.unshift(lock);
  lsWrite(STATIC_HOTELS_STATE_KEY, store);

  return {
    success: true,
    booking,
    lock,
    account: debit.account,
    receipt: debit.receipt,
  };
}

export function staticCheckInHotelBooking(profile: UserProfile | null | undefined, bookingId: string) {
  const store = getStaticHotelsStore();
  const uid = profile?.uid || userKey(profile);
  const booking = store.bookings.find((b) => b.bookingId === bookingId && b.guestUid === uid);
  if (!booking) return { success: false, error: 'Reservation not found.' };
  if (booking.status === 'CHECKED_IN') {
    return { success: true, booking, lock: store.locks.find((l) => l.bookingId === bookingId) };
  }
  if (booking.status !== 'UPCOMING') {
    return { success: false, error: `Cannot check in (${booking.status}).` };
  }
  const today = getGameTodayIsoDate();
  if (today < booking.checkInDate) {
    return { success: false, error: `Early check-in unavailable. Opens ${booking.checkInDate}.` };
  }
  if (today >= booking.checkOutDate) {
    return { success: false, error: 'Reservation stay window has expired.' };
  }

  const nowIso = new Date().toISOString();
  booking.status = 'CHECKED_IN';
  booking.checkedInAt = nowIso;
  booking.updatedAt = nowIso;
  const lock = store.locks.find((l) => l.bookingId === bookingId);
  if (lock) {
    lock.status = 'CHECKED_IN';
    lock.updatedAt = nowIso;
  }
  lsWrite(STATIC_HOTELS_STATE_KEY, store);
  return { success: true, booking, lock };
}

export function staticCheckOutHotelBooking(profile: UserProfile | null | undefined, bookingId: string) {
  const store = getStaticHotelsStore();
  const uid = profile?.uid || userKey(profile);
  const booking = store.bookings.find((b) => b.bookingId === bookingId && b.guestUid === uid);
  if (!booking) return { success: false, error: 'Reservation not found.' };
  if (booking.status !== 'CHECKED_IN') {
    return { success: false, error: 'Booking is not currently checked in.' };
  }
  const nowIso = new Date().toISOString();
  booking.status = 'COMPLETED';
  booking.checkedOutAt = nowIso;
  booking.updatedAt = nowIso;
  const lock = store.locks.find((l) => l.bookingId === bookingId);
  if (lock) {
    lock.status = 'COMPLETED';
    lock.updatedAt = nowIso;
  }
  lsWrite(STATIC_HOTELS_STATE_KEY, store);
  return { success: true, booking, lock };
}

export function staticCancelHotelBooking(profile: UserProfile | null | undefined, bookingId: string) {
  const store = getStaticHotelsStore();
  const uid = profile?.uid || userKey(profile);
  const booking = store.bookings.find((b) => b.bookingId === bookingId && b.guestUid === uid);
  if (!booking) return { success: false, error: 'Reservation not found.' };

  const evalRes = computeCancellationRefund(booking, getGameTodayIsoDate());
  if (!evalRes.eligible) return { success: false, error: evalRes.reason };

  let account: any = undefined;
  let receipt: any = undefined;
  if (evalRes.refundMajor > 0) {
    const credit = applyWalletMutationToProfile(profile, {
      currency: booking.currency,
      deltaMajor: evalRes.refundMajor,
      title: `Hotel Refund (${evalRes.refundPct}%): ${booking.hotelName}`,
      category: 'hotel',
    });
    if (!credit.ok) return { success: false, error: credit.error };
    account = credit.account;
    receipt = credit.receipt;
  }

  const nowIso = new Date().toISOString();
  booking.status = 'CANCELLED';
  booking.cancelledAt = nowIso;
  booking.updatedAt = nowIso;
  booking.refundAmount = evalRes.refundMajor;
  const lock = store.locks.find((l) => l.bookingId === bookingId);
  if (lock) {
    lock.status = 'CANCELLED';
    lock.updatedAt = nowIso;
  }
  lsWrite(STATIC_HOTELS_STATE_KEY, store);
  return {
    success: true,
    booking,
    lock,
    refundMajor: evalRes.refundMajor,
    refundPct: evalRes.refundPct,
    account,
    receipt,
  };
}
