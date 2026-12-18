/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { addMinorUnits, minorToMajorNumber, parseMinorString, subtractMinorUnits } from '../utils/bigMoney';
import { auth, db, firebaseConfig, handleFirestoreError, OperationType } from '../firebase';
import { InvestmentAsset, PropertyAsset, UserProfile, VehicleAsset } from '../types/game';
import { SavedGameState } from '../types/saveGame';
import {
  isStrictOwnerIdentity,
  mapFirebaseAuthError,
  OWNER_EMAIL,
  OWNER_USERNAME,
  validateBirthdayInput,
  validateEmailInput,
  validatePasswordStrength,
  validateUsernameInput,
} from '../utils/authValidation';

export interface CloudUserAccount {
  uid: string;
  username: string;
  usernameLower: string;
  role: 'citizen' | 'owner';
  accountStatus: 'active' | 'suspended';
  emailVerified: boolean;
  suspensionReason?: string;
  suspendedBy?: string;
  suspendedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastLoginAt?: unknown;
}

export interface CloudPrivateInfo {
  uid: string;
  email: string;
  emailLower: string;
  dateOfBirth: string;
  lastDevice?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastLoginAt?: unknown;
}

export interface CloudGameSaveDoc {
  uid: string;
  version: number;
  clientUpdatedAtMs: number;
  deviceId: string;
  saveData: SavedGameState & {
    ownedProperties?: PropertyAsset[];
    activeHome?: PropertyAsset | null;
    ownedVehicles?: VehicleAsset[];
    activeVehicle?: VehicleAsset | null;
    investments?: InvestmentAsset[];
  };
  updatedAt?: unknown;
}

export interface RegistryCitizenEntry {
  uid: string;
  username: string;
  usernameLower: string;
  email: string;
  role: 'citizen' | 'owner';
  accountStatus: 'active' | 'suspended';
  emailVerified: boolean;
  suspensionReason?: string;
  createdAtIso: string;
  lastLoginIso: string;
  stateOfOrigin?: string;
  socialClass?: string;
  phoneModel?: string;
  bankNaira?: number;
  bankCAD?: number;
  gender?: string;
}

export interface OwnerAuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetUid?: string;
  targetUsername?: string;
  details: string;
  createdAtIso: string;
}

const DEVICE_ID_KEY = 'naija_life_device_id_v1';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function getDeviceSummary(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/i.test(ua)) return 'iOS Mobile';
  if (/Android/i.test(ua)) return 'Android Mobile';
  if (/Mac/i.test(ua)) return 'macOS Desktop';
  if (/Windows/i.test(ua)) return 'Windows Desktop';
  if (/Linux/i.test(ua)) return 'Linux Desktop';
  return 'Web Browser';
}

export function timestampToIso(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'string') return ts;
  if (typeof ts === 'number') return new Date(ts).toISOString();
  if (typeof ts === 'object' && ts !== null) {
    const rec = ts as { toDate?: () => Date; seconds?: number };
    if (typeof rec.toDate === 'function') return rec.toDate().toISOString();
    if (typeof rec.seconds === 'number') return new Date(rec.seconds * 1000).toISOString();
  }
  return '';
}

const ALLOWED_PROFILE_CLOUD_KEYS = new Set([
  'uid',
  'username',
  'usernameLower',
  'citizenName',
  'firstName',
  'lastName',
  'walletAccountNumber',
  'spawnStateId',
  'lastLocationStateId',
  'currentCountry',
  'migratedToNigeriaOriginalStateV1',
  'immigrationStatus',
  'travelHistory',
  'socialClass',
  'phoneModel',
  'cashNaira',
  'bankNaira',
  'ngnKobo',
  'loanBalanceNGN',
  'savingsBalanceNGN',
  'savingsNgnKobo',
  'cashUSD',
  'cashGBP',
  'cashEUR',
  'bankCAD',
  'cadCents',
  'savingsCAD',
  'savingsCadCents',
  'energy',
  'hunger',
  'thirst',
  'health',
  'happiness',
  'fatherRentSubsidyPct',
  'avatar',
  'inventory',
  'ownedClothing',
  'ownedHairstyles',
  'houseLayouts',
  'storedItems',
  'completedCourses',
  'furnitureBought',
  'receipts',
  'alerts',
  'ownedBusinesses',
  'ownedDocuments',
  'phoneWallpaper',
  'savedNotes',
  'academyProgress',
  'activeJobId',
  'jobTitle',
  'jobLevel',
  'jobRank',
  'jobShiftsWorked',
  'jobWeeklySalaryNGN',
  'jobAutoAttend',
  'snapUsername',
  'isSnapPlus',
  'snapPlusExpiresAt',
  'naijaChatPlusAutoRenew',
  'naijaChatPlusCancelled',
  'naijaChatPlusNextBillingAt',
  'ownedLaptops',
  'activeLaptopId',
  'codingXp',
  'codingLevel',
  'completedCodingChallenges',
  'completedCyberMissions',
  'predictionPoints',
  'familyId',
  'electricityState',
]);

/**
 * Strips sensitive PII (email, gmail, dateOfBirth, password) and owner privilege flags
 * before persisting game profile fields to /profiles/{uid}.
 */
export function buildFirestoreProfilePayload(
  profile: Partial<UserProfile>,
  uid: string,
  includeCreatedAt = false
): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    uid,
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    clean.createdAt = serverTimestamp();
  }

  for (const [k, v] of Object.entries(profile)) {
    if (!ALLOWED_PROFILE_CLOUD_KEYS.has(k) || v === undefined || v === null) continue;
    if (k === 'uid') continue;
    try {
      clean[k] = typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
    } catch {
      clean[k] = v;
    }
  }

  const uname = String(profile.username || '').trim();
  if (uname) {
    clean.username = uname.slice(0, 24);
    clean.usernameLower = uname.toLowerCase().slice(0, 24);
  }

  const clampStr = (key: string, maxLen: number) => {
    if (key in clean) {
      if (typeof clean[key] !== 'string') delete clean[key];
      else clean[key] = (clean[key] as string).slice(0, maxLen);
    }
  };
  clampStr('firstName', 64);
  clampStr('lastName', 64);
  clampStr('citizenName', 80);
  clampStr('walletAccountNumber', 24);
  clampStr('spawnStateId', 32);
  clampStr('lastLocationStateId', 32);
  clampStr('currentCountry', 32);
  clampStr('immigrationStatus', 48);
  clampStr('phoneWallpaper', 80);
  clampStr('activeJobId', 64);
  clampStr('jobTitle', 80);
  clampStr('jobRank', 64);
  clampStr('snapUsername', 32);
  clampStr('activeLaptopId', 64);
  clampStr('familyId', 64);
  clampStr('phoneModel', 48);

  if ('socialClass' in clean) {
    const sc = String(clean.socialClass).toLowerCase();
    clean.socialClass = sc === 'lapo' || sc === 'mapo' || sc === 'nepo' ? sc : 'mapo';
  }

  for (const k of ['ngnKobo', 'savingsNgnKobo', 'cadCents', 'savingsCadCents']) {
    if (k in clean) {
      const s = String(clean[k] ?? '').trim();
      clean[k] = /^[0-9]{1,64}$/.test(s) ? s : '0';
    }
  }

  if ('codingXp' in clean) clean.codingXp = Math.max(0, Number(clean.codingXp) || 0);
  if ('codingLevel' in clean) clean.codingLevel = Math.max(1, Number(clean.codingLevel) || 1);
  if ('predictionPoints' in clean) clean.predictionPoints = Math.max(0, Number(clean.predictionPoints) || 0);
  if ('snapPlusExpiresAt' in clean) clean.snapPlusExpiresAt = Math.max(0, Number(clean.snapPlusExpiresAt) || 0);
  if ('naijaChatPlusNextBillingAt' in clean) clean.naijaChatPlusNextBillingAt = Math.max(0, Number(clean.naijaChatPlusNextBillingAt) || 0);

  if (Array.isArray(clean.inventory)) clean.inventory = clean.inventory.slice(0, 200);
  if (Array.isArray(clean.ownedClothing)) clean.ownedClothing = clean.ownedClothing.slice(0, 200);
  if (Array.isArray(clean.ownedHairstyles)) clean.ownedHairstyles = clean.ownedHairstyles.slice(0, 100);
  if (Array.isArray(clean.storedItems)) clean.storedItems = clean.storedItems.slice(0, 200);
  if (Array.isArray(clean.travelHistory)) clean.travelHistory = clean.travelHistory.slice(0, 200);
  if (Array.isArray(clean.completedCourses)) clean.completedCourses = clean.completedCourses.slice(0, 200);
  if (Array.isArray(clean.furnitureBought)) clean.furnitureBought = clean.furnitureBought.slice(0, 200);
  if (Array.isArray(clean.receipts)) clean.receipts = clean.receipts.slice(0, 500);
  if (Array.isArray(clean.alerts)) clean.alerts = clean.alerts.slice(0, 200);
  if (Array.isArray(clean.ownedBusinesses)) clean.ownedBusinesses = clean.ownedBusinesses.slice(0, 100);
  if (Array.isArray(clean.ownedDocuments)) clean.ownedDocuments = clean.ownedDocuments.slice(0, 100);
  if (Array.isArray(clean.savedNotes)) clean.savedNotes = clean.savedNotes.slice(0, 200);
  if (Array.isArray(clean.ownedLaptops)) {
    clean.ownedLaptops = clean.ownedLaptops.filter((x): x is string => typeof x === 'string').slice(0, 100);
  }
  if (Array.isArray(clean.completedCodingChallenges)) {
    clean.completedCodingChallenges = clean.completedCodingChallenges.filter((x): x is string => typeof x === 'string').slice(0, 200);
  }
  if (Array.isArray(clean.completedCyberMissions)) {
    clean.completedCyberMissions = clean.completedCyberMissions.filter((x): x is string => typeof x === 'string').slice(0, 200);
  }

  return clean;
}

export function hydrateUserProfile(
  uid: string,
  account: CloudUserAccount,
  privateInfo: CloudPrivateInfo | null,
  cloudProfile: Record<string, unknown> | null,
  ownerVerified: boolean
): UserProfile {
  const email = privateInfo?.email || auth.currentUser?.email || '';
  const SEXTILLION_999 = 9.99e23;
  const OWNER_NGN_KOBO = '99900000000000000000000000';
  const OWNER_CAD_CENTS = '99900000000000000000000000';

  const cloudNgnKobo =
    typeof cloudProfile?.ngnKobo === 'string' &&
    /^\d+$/.test(cloudProfile.ngnKobo) &&
    (!ownerVerified || BigInt(cloudProfile.ngnKobo) > 0n)
      ? cloudProfile.ngnKobo
      : undefined;
  const cloudCadCents =
    typeof cloudProfile?.cadCents === 'string' &&
    /^\d+$/.test(cloudProfile.cadCents) &&
    (!ownerVerified || BigInt(cloudProfile.cadCents) > 0n)
      ? cloudProfile.cadCents
      : undefined;
  const cloudSavNgnKobo =
    typeof cloudProfile?.savingsNgnKobo === 'string' && /^\d+$/.test(cloudProfile.savingsNgnKobo)
      ? cloudProfile.savingsNgnKobo
      : undefined;
  const cloudSavCadCents =
    typeof cloudProfile?.savingsCadCents === 'string' && /^\d+$/.test(cloudProfile.savingsCadCents)
      ? cloudProfile.savingsCadCents
      : undefined;

  const resolvedNgnKobo =
    cloudNgnKobo ??
    (ownerVerified
      ? OWNER_NGN_KOBO
      : undefined);
  const resolvedCadCents =
    cloudCadCents ??
    (ownerVerified
      ? OWNER_CAD_CENTS
      : undefined);

  const minorToMajor = (s?: string, fallback = 0): number => {
    if (!s || !/^\d+$/.test(s)) return fallback;
    const bi = BigInt(s);
    return Number(bi / 100n) + Number(bi % 100n) / 100;
  };

  const baseProfile: UserProfile = {
    uid,
    username: account.username,
    citizenName: String(cloudProfile?.citizenName || account.username),
    walletAccountNumber: cloudProfile?.walletAccountNumber ? String(cloudProfile.walletAccountNumber) : undefined,
    firstName: String(cloudProfile?.firstName || account.username),
    lastName: String(cloudProfile?.lastName || 'Citizen'),
    email,
    gmail: email,
    dateOfBirth: privateInfo?.dateOfBirth || '',
    createdAt: timestampToIso(account.createdAt) || new Date().toISOString(),
    role: ownerVerified ? 'owner' : 'citizen',
    accountStatus: account.accountStatus || 'active',
    isOwner: ownerVerified,
    isOwnerAccount: ownerVerified,
    isVerified: account.emailVerified,
    avatar: (cloudProfile?.avatar as UserProfile['avatar']) || {
      gender: 'male',
      skinTone: '#8d5524',
      hairstyle: 'fade',
      hairColor: '#18181b',
      outfit: 'streetwear',
      pants: 'jeans',
      shoes: 'sneakers',
      accessory: 'none',
    },
    spawnStateId: String(cloudProfile?.spawnStateId || 'lagos'),
    lastLocationStateId: String(cloudProfile?.lastLocationStateId || cloudProfile?.spawnStateId || 'lagos'),
    currentCountry: (cloudProfile?.currentCountry as 'nigeria' | 'canada') || 'nigeria',
    migratedToNigeriaOriginalStateV1: Boolean(cloudProfile?.migratedToNigeriaOriginalStateV1),
    immigrationStatus: (cloudProfile?.immigrationStatus as UserProfile['immigrationStatus']) || 'NIGERIA_RESIDENT',
    travelHistory: Array.isArray(cloudProfile?.travelHistory) ? (cloudProfile.travelHistory as string[]) : [],
    socialClass: ownerVerified ? 'nepo' : ((cloudProfile?.socialClass as UserProfile['socialClass']) || 'mapo'),
    phoneModel: ownerVerified ? 'iphone_18_pm' : String(cloudProfile?.phoneModel || 'samsung_s24_base'),
    cashNaira: resolvedNgnKobo ? 0 : (ownerVerified ? SEXTILLION_999 : Number(cloudProfile?.cashNaira ?? 50000)),
    bankNaira: resolvedNgnKobo
      ? minorToMajor(resolvedNgnKobo, ownerVerified ? SEXTILLION_999 : 100000)
      : (ownerVerified ? SEXTILLION_999 : Number(cloudProfile?.bankNaira ?? 100000)),
    ngnKobo: resolvedNgnKobo,
    loanBalanceNGN: ownerVerified ? 0 : Number(cloudProfile?.loanBalanceNGN ?? 0),
    savingsBalanceNGN: cloudSavNgnKobo ? minorToMajor(cloudSavNgnKobo, 0) : Number(cloudProfile?.savingsBalanceNGN ?? 0),
    savingsNgnKobo: cloudSavNgnKobo,
    cashUSD: ownerVerified ? 1000000000 : Number(cloudProfile?.cashUSD ?? 0),
    cashGBP: ownerVerified ? 1000000000 : Number(cloudProfile?.cashGBP ?? 0),
    cashEUR: ownerVerified ? 1000000000 : Number(cloudProfile?.cashEUR ?? 0),
    bankCAD: resolvedCadCents
      ? minorToMajor(resolvedCadCents, ownerVerified ? SEXTILLION_999 : 0)
      : (ownerVerified ? SEXTILLION_999 : Number(cloudProfile?.bankCAD ?? 0)),
    cadCents: resolvedCadCents,
    savingsCAD: cloudSavCadCents ? minorToMajor(cloudSavCadCents, 0) : Number(cloudProfile?.savingsCAD ?? 0),
    savingsCadCents: cloudSavCadCents,
    energy: Number(cloudProfile?.energy ?? 100),
    hunger: Number(cloudProfile?.hunger ?? 95),
    thirst: Number(cloudProfile?.thirst ?? 95),
    health: Number(cloudProfile?.health ?? 100),
    happiness: Number(cloudProfile?.happiness ?? 90),
    inventory: Array.isArray(cloudProfile?.inventory) ? (cloudProfile.inventory as string[]) : [],
    ownedClothing: Array.isArray(cloudProfile?.ownedClothing) ? (cloudProfile.ownedClothing as string[]) : undefined,
    ownedHairstyles: Array.isArray(cloudProfile?.ownedHairstyles) ? (cloudProfile.ownedHairstyles as string[]) : undefined,
    houseLayouts: (cloudProfile?.houseLayouts as UserProfile['houseLayouts']) || undefined,
    storedItems: Array.isArray(cloudProfile?.storedItems) ? (cloudProfile.storedItems as string[]) : [],
    fatherRentSubsidyPct: ownerVerified ? 100 : Number(cloudProfile?.fatherRentSubsidyPct ?? 35),
    completedCourses: Array.isArray(cloudProfile?.completedCourses) ? (cloudProfile.completedCourses as string[]) : [],
    academyProgress: (cloudProfile?.academyProgress as Record<string, unknown>) || undefined,
    activeJobId: cloudProfile?.activeJobId ? String(cloudProfile.activeJobId) : undefined,
    jobTitle: cloudProfile?.jobTitle ? String(cloudProfile.jobTitle) : undefined,
    jobLevel: cloudProfile?.jobLevel !== undefined ? Number(cloudProfile.jobLevel) : undefined,
    jobRank: cloudProfile?.jobRank ? String(cloudProfile.jobRank) : undefined,
    jobShiftsWorked: cloudProfile?.jobShiftsWorked !== undefined ? Number(cloudProfile.jobShiftsWorked) : undefined,
    jobWeeklySalaryNGN: cloudProfile?.jobWeeklySalaryNGN !== undefined ? Number(cloudProfile.jobWeeklySalaryNGN) : undefined,
    jobAutoAttend: cloudProfile?.jobAutoAttend !== undefined ? Boolean(cloudProfile.jobAutoAttend) : undefined,
    furnitureBought: Array.isArray(cloudProfile?.furnitureBought) ? (cloudProfile.furnitureBought as string[]) : [],
    receipts: Array.isArray(cloudProfile?.receipts) ? (cloudProfile.receipts as UserProfile['receipts']) : [],
    alerts: Array.isArray(cloudProfile?.alerts) ? (cloudProfile.alerts as UserProfile['alerts']) : [],
    savedNotes: Array.isArray(cloudProfile?.savedNotes) ? (cloudProfile.savedNotes as string[]) : undefined,
    phoneWallpaper: cloudProfile?.phoneWallpaper ? String(cloudProfile.phoneWallpaper) : undefined,
    ownedBusinesses: Array.isArray(cloudProfile?.ownedBusinesses) ? (cloudProfile.ownedBusinesses as UserProfile['ownedBusinesses']) : [],
    ownedDocuments: Array.isArray(cloudProfile?.ownedDocuments) ? (cloudProfile.ownedDocuments as UserProfile['ownedDocuments']) : [],
    snapUsername: cloudProfile?.snapUsername ? String(cloudProfile.snapUsername) : undefined,
    isSnapPlus: ownerVerified || Boolean(cloudProfile?.isSnapPlus),
    snapPlusExpiresAt: cloudProfile?.snapPlusExpiresAt !== undefined ? Number(cloudProfile.snapPlusExpiresAt) : undefined,
    naijaChatPlusAutoRenew:
      cloudProfile?.naijaChatPlusAutoRenew !== undefined ? Boolean(cloudProfile.naijaChatPlusAutoRenew) : undefined,
    naijaChatPlusCancelled:
      cloudProfile?.naijaChatPlusCancelled !== undefined ? Boolean(cloudProfile.naijaChatPlusCancelled) : undefined,
    naijaChatPlusNextBillingAt:
      cloudProfile?.naijaChatPlusNextBillingAt !== undefined ? Number(cloudProfile.naijaChatPlusNextBillingAt) : undefined,
    ownedLaptops: Array.isArray(cloudProfile?.ownedLaptops) ? (cloudProfile.ownedLaptops as string[]) : [],
    activeLaptopId: cloudProfile?.activeLaptopId ? String(cloudProfile.activeLaptopId) : undefined,
    codingXp: cloudProfile?.codingXp !== undefined ? Number(cloudProfile.codingXp) : 0,
    codingLevel: cloudProfile?.codingLevel !== undefined ? Number(cloudProfile.codingLevel) : 1,
    completedCodingChallenges: Array.isArray(cloudProfile?.completedCodingChallenges) ? (cloudProfile.completedCodingChallenges as string[]) : [],
    completedCyberMissions: Array.isArray(cloudProfile?.completedCyberMissions) ? (cloudProfile.completedCyberMissions as string[]) : [],
    predictionPoints: cloudProfile?.predictionPoints !== undefined ? Number(cloudProfile.predictionPoints) : 0,
    familyId: cloudProfile?.familyId ? String(cloudProfile.familyId) : undefined,
    electricityState: (cloudProfile?.electricityState as UserProfile['electricityState']) || undefined,
  };

  return baseProfile;
}

/**
 * Checks whether a username is available on the online Firestore registry.
 */
export async function checkUsernameAvailable(username: string): Promise<{
  available: boolean;
  normalized: string;
  error?: string;
}> {
  const validation = validateUsernameInput(username);
  if (!validation.valid) {
    return { available: false, normalized: validation.normalized, error: validation.error };
  }
  const path = `usernames/${validation.normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', validation.normalized));
    if (snap.exists()) {
      return {
        available: false,
        normalized: validation.normalized,
        error: `Username "${validation.trimmed}" is already taken. Please choose another.`,
      };
    }
    return { available: true, normalized: validation.normalized };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Calls server-side owner verification & provisioning endpoint, with Firestore
 * cryptographic security-rule provisioning fallback (so published builds never
 * lose Owner privileges if an API route hiccups).
 * Strictly requires Firebase Auth where verified email === kchiboy50@gmail.com AND username === chiboy_52.
 */
export async function verifyAndProvisionOwnerServerSide(user: User, username: string): Promise<boolean> {
  const emailLower = String(user.email || '').trim().toLowerCase();
  const unameLower = String(username || '').trim().toLowerCase();

  if (!user.emailVerified || emailLower !== OWNER_EMAIL || unameLower !== OWNER_USERNAME) {
    return false;
  }

  let idToken = '';
  try {
    idToken = await user.getIdToken(true);
  } catch {
    return false;
  }

  let backendOwnerOk = false;
  // Ask Express backend to confirm cryptographic token claims if available
  try {
    const res = await fetch('/api/auth/verify-owner', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ username: unameLower }),
    });

    if (res.ok) {
      const okBody = await res.json().catch(() => null);
      if (okBody?.isOwner === true) backendOwnerOk = true;
    } else if (res.status === 401 || res.status === 403) {
      const errBody = await res.json().catch(() => null);
      // Only abort immediately if backend returned a structured explicit denial from verifyStrictOwnerToken
      if (errBody && typeof errBody.error === 'string' && errBody.isOwner === false) {
        // Still allow Firestore rule verification below in case REST fetchFirestoreUserFields lagged
        // right after registration/username repair.
        console.warn('Backend verify-owner notice:', errBody.error);
      }
    }
  } catch {
    // Backend route unreachable on static/CDN layer — Firestore Security Rules enforce isOwnerIdentity() server-side.
  }

  try {
    const ownerRoleRef = doc(db, 'owner_roles', user.uid);
    const ownerRoleSnap = await getDoc(ownerRoleRef);
    if (!ownerRoleSnap.exists()) {
      await setDoc(ownerRoleRef, {
        uid: user.uid,
        email: OWNER_EMAIL,
        usernameLower: OWNER_USERNAME,
        role: 'owner',
        grantedBy: 'apex-syndicate-server',
        grantedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'users', user.uid), {
      role: 'owner',
      emailVerified: true,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    // Ensure Owner initial wealth (999 Sextillion NGN & CAD) exists on /profiles/{uid}; heal if missing or corrupted to 0.
    const profileRef = doc(db, 'profiles', user.uid);
    const existingProfSnap = await getDoc(profileRef).catch(() => null);
    const existingData = existingProfSnap?.exists() ? existingProfSnap.data() : null;
    const ownerUpdatePayload: Record<string, unknown> = {
      socialClass: 'nepo',
      phoneModel: 'iphone_18_pm',
      isSnapPlus: true,
      updatedAt: serverTimestamp(),
    };
    const needsNgnHeal = !existingData?.ngnKobo || String(existingData.ngnKobo) === '0';
    const needsCadHeal = !existingData?.cadCents || String(existingData.cadCents) === '0';
    if (needsNgnHeal || needsCadHeal) {
      const SEXTILLION_999 = 9.99e23;
      if (needsNgnHeal) {
        ownerUpdatePayload.cashNaira = 0;
        ownerUpdatePayload.bankNaira = SEXTILLION_999;
        ownerUpdatePayload.ngnKobo = '99900000000000000000000000';
      }
      if (needsCadHeal) {
        ownerUpdatePayload.bankCAD = SEXTILLION_999;
        ownerUpdatePayload.cadCents = '99900000000000000000000000';
      }
      ownerUpdatePayload.savingsCAD = existingData?.savingsCAD ?? 0;
      ownerUpdatePayload.savingsCadCents = existingData?.savingsCadCents ?? '0';
      ownerUpdatePayload.savingsNgnKobo = existingData?.savingsNgnKobo ?? '0';
      ownerUpdatePayload.cashUSD = existingData?.cashUSD ?? 1000000000;
      ownerUpdatePayload.cashGBP = existingData?.cashGBP ?? 1000000000;
      ownerUpdatePayload.cashEUR = existingData?.cashEUR ?? 1000000000;
    }
    await updateDoc(profileRef, ownerUpdatePayload).catch(() => {});

    const logId = `audit_prov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'owner_audit_logs', logId), {
      id: logId,
      actorUid: user.uid,
      actorEmail: OWNER_EMAIL,
      action: 'PROVISION_OWNER',
      targetUid: user.uid,
      targetUsername: OWNER_USERNAME,
      details: 'Verified Apex Syndicate owner identity provisioned.',
      createdAt: serverTimestamp(),
    }).catch(() => {});

    return true;
  } catch {
    return backendOwnerOk;
  }
}

export async function registerCitizenAccount(params: {
  email: string;
  username: string;
  dateOfBirth: string;
  password: string;
  confirmPassword: string;
  starterProfile: UserProfile;
}): Promise<{ user: User; account: CloudUserAccount; privateInfo: CloudPrivateInfo }> {
  const emailCheck = validateEmailInput(params.email);
  if (!emailCheck.valid) throw new Error(emailCheck.error);

  const usernameCheck = validateUsernameInput(params.username);
  if (!usernameCheck.valid) throw new Error(usernameCheck.error);

  const dobCheck = validateBirthdayInput(params.dateOfBirth);
  if (!dobCheck.valid) throw new Error(dobCheck.error);

  const pwdCheck = validatePasswordStrength(params.password);
  if (!pwdCheck.valid) throw new Error(pwdCheck.error);

  if (params.password !== params.confirmPassword) {
    throw new Error('Passwords do not match.');
  }

  if (usernameCheck.normalized === OWNER_USERNAME && emailCheck.normalized !== OWNER_EMAIL) {
    throw new Error(`Username "${OWNER_USERNAME}" is reserved exclusively for the verified Apex Syndicate Owner.`);
  }

  // Backend pre-validation (enforces identical validation rules on server when Express is running)
  try {
    const valRes = await fetch('/api/auth/validate-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailCheck.normalized,
        username: usernameCheck.trimmed,
        dateOfBirth: params.dateOfBirth,
        password: params.password,
      }),
    });
    const rawText = await valRes.text();
    const isJson = !rawText.trim().startsWith('<');
    if (!valRes.ok && isJson) {
      const errBody = (() => {
        try {
          return JSON.parse(rawText);
        } catch {
          return {};
        }
      })();
      if (errBody?.error) throw new Error(errBody.error);
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // Pre-check username availability before creating Firebase Auth account
  const availability = await checkUsernameAvailable(usernameCheck.trimmed);
  if (!availability.available) {
    throw new Error(availability.error || 'Username is already taken.');
  }

  let createdUser: User | null = null;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(auth, emailCheck.normalized, params.password);
    createdUser = cred.user;

    // Send real Firebase email verification immediately
    await sendEmailVerification(createdUser);

    const uid = createdUser.uid;
    const usernameRef = doc(db, 'usernames', usernameCheck.normalized);
    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users_private', uid);
    const profileRef = doc(db, 'profiles', uid);

    const accountDoc: CloudUserAccount = {
      uid,
      username: usernameCheck.trimmed,
      usernameLower: usernameCheck.normalized,
      role: 'citizen', // Never assign owner at registration!
      accountStatus: 'active',
      emailVerified: false,
    };

    const privateDoc: CloudPrivateInfo = {
      uid,
      email: emailCheck.normalized,
      emailLower: emailCheck.normalized,
      dateOfBirth: params.dateOfBirth,
      lastDevice: getDeviceSummary(),
    };

    const profilePayload = buildFirestoreProfilePayload(
      {
        ...params.starterProfile,
        username: usernameCheck.trimmed,
        isOwner: false,
        isOwnerAccount: false,
        isVerified: false,
      },
      uid,
      true
    );

    await runTransaction(db, async (tx) => {
      const existingUname = await tx.get(usernameRef);
      if (existingUname.exists()) {
        throw new Error(`USERNAME_TAKEN:${usernameCheck.trimmed}`);
      }

      tx.set(usernameRef, {
        uid,
        username: usernameCheck.trimmed,
        usernameLower: usernameCheck.normalized,
        createdAt: serverTimestamp(),
      });

      tx.set(userRef, {
        ...accountDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });

      tx.set(privateRef, {
        ...privateDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });

      tx.set(profileRef, profilePayload);
    });

    return { user: createdUser, account: accountDoc, privateInfo: privateDoc };
  } catch (err) {
    // Roll back orphan Firebase Auth user if username was claimed concurrently
    if (createdUser && err instanceof Error && err.message.startsWith('USERNAME_TAKEN:')) {
      try {
        await deleteUser(createdUser);
      } catch {}
      throw new Error(`Username "${usernameCheck.trimmed}" is already taken! Please choose another.`);
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export type LoginResult =
  | { status: 'NEEDS_VERIFICATION'; user: User; email: string }
  | { status: 'NEEDS_PROFILE_COMPLETION'; user: User; email: string }
  | { status: 'SUSPENDED'; user: User; reason: string }
  | {
      status: 'AUTHENTICATED';
      user: User;
      account: CloudUserAccount;
      privateInfo: CloudPrivateInfo | null;
      profile: UserProfile;
      cloudSave: CloudGameSaveDoc | null;
      isOwner: boolean;
    };

export async function checkEmailPasswordProviderEnabled(): Promise<boolean> {
  if (!firebaseConfig.apiKey) return true;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'provider-check@invalid.local',
          password: 'CheckOnly123!',
          returnSecureToken: false,
        }),
      }
    );
    const data = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
    const msg = String(data?.error?.message || '');
    if (msg.includes('PASSWORD_LOGIN_DISABLED') || msg.includes('OPERATION_NOT_ALLOWED')) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export async function applyAuthPersistence(rememberMe: boolean): Promise<void> {
  try {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  } catch {}
}

export class FirebaseAuthUiError extends Error {
  code: string;
  constructor(message: string, code = '') {
    super(message);
    this.name = 'FirebaseAuthUiError';
    this.code = code;
  }
}

function extractFirebaseAuthCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

function buildGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function signInWithGooglePopup(): Promise<LoginResult> {
  const provider = buildGoogleProvider();
  try {
    // Call signInWithPopup immediately on click gesture without any preceding await
    const cred = await signInWithPopup(auth, provider);
    await cred.user.reload();
    return await loadAuthenticatedCitizenSession(cred.user);
  } catch (err) {
    throw new FirebaseAuthUiError(mapFirebaseAuthError(err), extractFirebaseAuthCode(err));
  }
}

export async function signInWithGoogleRedirect(): Promise<void> {
  const provider = buildGoogleProvider();
  try {
    await signInWithRedirect(auth, provider);
  } catch (err) {
    throw new FirebaseAuthUiError(mapFirebaseAuthError(err), extractFirebaseAuthCode(err));
  }
}

export async function consumeGoogleRedirectResult(): Promise<LoginResult | null> {
  try {
    const cred = await getRedirectResult(auth);
    if (!cred?.user) return null;
    await cred.user.reload();
    return await loadAuthenticatedCitizenSession(cred.user);
  } catch (err) {
    throw new FirebaseAuthUiError(mapFirebaseAuthError(err), extractFirebaseAuthCode(err));
  }
}

export async function signInWithGoogleIdToken(idToken: string): Promise<LoginResult> {
  try {
    const credential = GoogleAuthProvider.credential(idToken);
    const cred = await signInWithCredential(auth, credential);
    await cred.user.reload();
    return await loadAuthenticatedCitizenSession(cred.user);
  } catch (err) {
    throw new FirebaseAuthUiError(mapFirebaseAuthError(err), extractFirebaseAuthCode(err));
  }
}

export async function completeGoogleCitizenRegistration(params: {
  user: User;
  username: string;
  dateOfBirth: string;
  starterProfile: UserProfile;
}): Promise<LoginResult> {
  const { user } = params;
  const emailCheck = validateEmailInput(user.email || '');
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error || 'Your Google account did not provide a valid email address.');
  }

  const usernameCheck = validateUsernameInput(params.username);
  if (!usernameCheck.valid) throw new Error(usernameCheck.error);

  const dobCheck = validateBirthdayInput(params.dateOfBirth);
  if (!dobCheck.valid) throw new Error(dobCheck.error);

  if (usernameCheck.normalized === OWNER_USERNAME && emailCheck.normalized !== OWNER_EMAIL) {
    throw new Error(`Username "${OWNER_USERNAME}" is reserved exclusively for the verified Apex Syndicate Owner.`);
  }

  const uid = user.uid;
  const usernameRef = doc(db, 'usernames', usernameCheck.normalized);
  const verifiedNow = user.emailVerified === true;

  const availability = await checkUsernameAvailable(usernameCheck.trimmed);
  if (!availability.available) {
    if (verifiedNow && emailCheck.normalized === OWNER_EMAIL && usernameCheck.normalized === OWNER_USERNAME) {
      await deleteDoc(usernameRef).catch(() => {});
    } else {
      throw new Error(availability.error || 'Username is already taken.');
    }
  }

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users_private', uid);
  const profileRef = doc(db, 'profiles', uid);

  const accountDoc: CloudUserAccount = {
    uid,
    username: usernameCheck.trimmed,
    usernameLower: usernameCheck.normalized,
    role: 'citizen', // Owner role is ONLY granted server-side via verifyAndProvisionOwnerServerSide
    accountStatus: 'active',
    emailVerified: verifiedNow,
  };

  const privateDoc: CloudPrivateInfo = {
    uid,
    email: emailCheck.normalized,
    emailLower: emailCheck.normalized,
    dateOfBirth: params.dateOfBirth,
    lastDevice: getDeviceSummary(),
  };

  const profilePayload = buildFirestoreProfilePayload(
    {
      ...params.starterProfile,
      username: usernameCheck.trimmed,
      isOwner: false,
      isOwnerAccount: false,
      isVerified: verifiedNow,
    },
    uid,
    true
  );

  try {
    await runTransaction(db, async (tx) => {
      const existingUname = await tx.get(usernameRef);
      if (existingUname.exists()) {
        throw new Error(`USERNAME_TAKEN:${usernameCheck.trimmed}`);
      }

      tx.set(usernameRef, {
        uid,
        username: usernameCheck.trimmed,
        usernameLower: usernameCheck.normalized,
        createdAt: serverTimestamp(),
      });

      tx.set(userRef, {
        ...accountDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });

      tx.set(privateRef, {
        ...privateDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });

      tx.set(profileRef, profilePayload);
    });

    return await loadAuthenticatedCitizenSession(user);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('USERNAME_TAKEN:')) {
      throw new Error(`Username "${usernameCheck.trimmed}" is already taken! Please choose another.`);
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function loginCitizenAccount(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<LoginResult> {
  const emailCheck = validateEmailInput(params.email);
  if (!emailCheck.valid) throw new Error(emailCheck.error);
  if (!params.password) throw new Error('Password is required.');

  try {
    await setPersistence(auth, params.rememberMe ? browserLocalPersistence : browserSessionPersistence);
    const cred = await signInWithEmailAndPassword(auth, emailCheck.normalized, params.password);
    await cred.user.reload();

    if (!cred.user.emailVerified) {
      return {
        status: 'NEEDS_VERIFICATION',
        user: cred.user,
        email: cred.user.email || emailCheck.normalized,
      };
    }

    return await loadAuthenticatedCitizenSession(cred.user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function loadAuthenticatedCitizenSession(user: User): Promise<LoginResult> {
  await user.reload();
  if (!user.emailVerified) {
    return {
      status: 'NEEDS_VERIFICATION',
      user,
      email: user.email || '',
    };
  }

  const uid = user.uid;
  const userDocRef = doc(db, 'users', uid);
  const privateDocRef = doc(db, 'users_private', uid);
  const profileDocRef = doc(db, 'profiles', uid);
  const saveDocRef = doc(db, 'game_saves', uid);

  let accountSnap: any;
  let readQuotaHit = false;
  try {
    accountSnap = await getDoc(userDocRef);
  } catch (err) {
    if (isQuotaOrPermissionError(err)) {
      readQuotaHit = true;
    } else {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  }

  if (readQuotaHit) {
    const cached = loadCloudSessionCache(uid, user.email || '');
    if (cached) {
      return {
        status: 'AUTHENTICATED',
        user,
        account: cached.account,
        privateInfo: cached.privateInfo,
        profile: cached.profile,
        cloudSave: null,
        isOwner: cached.ownerVerified,
      };
    }
    try {
      const idToken = await user.getIdToken();
      const syncResp = await fetch('/api/economy/sync-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ profile: {} }),
      });
      if (syncResp.ok) {
        const syncData = await syncResp.json().catch(() => null);
        const srv = syncData?.account;
        if (srv?.username) {
          const ownerVerified =
            Boolean(srv.isOwner) &&
            isStrictOwnerIdentity({
              email: user.email,
              emailVerified: user.emailVerified,
              username: srv.username,
            });
          const fallbackAcct: CloudUserAccount = {
            uid,
            username: srv.username,
            usernameLower: String(srv.usernameLower || srv.username).toLowerCase(),
            role: ownerVerified ? 'owner' : 'citizen',
            accountStatus: 'active',
            emailVerified: true,
          };
          const hydrated = hydrateUserProfile(uid, fallbackAcct, null, srv, ownerVerified);
          saveCloudSessionCache(uid, {
            account: fallbackAcct,
            privateInfo: null,
            profile: hydrated,
            ownerVerified,
          });
          return {
            status: 'AUTHENTICATED',
            user,
            account: fallbackAcct,
            privateInfo: null,
            profile: hydrated,
            cloudSave: null,
            isOwner: ownerVerified,
          };
        }
      }
    } catch {}
    throw new Error('Cloud database daily read quota reached. Please try again after quota resets or upgrade your Firebase plan.');
  }

  if (!accountSnap.exists()) {
    return {
      status: 'NEEDS_PROFILE_COMPLETION',
      user,
      email: user.email || '',
    };
  }

  let account = accountSnap.data() as CloudUserAccount;

  // Enforce suspension block immediately
  if (account.accountStatus === 'suspended') {
    return {
      status: 'SUSPENDED',
      user,
      reason: account.suspensionReason || 'Your account has been suspended by Naija Life administration.',
    };
  }

  // Sync emailVerified and lastLoginAt (and keep email synced in users_private if updated)
  const currentEmail = String(user.email || '').trim();
  const currentEmailLower = currentEmail.toLowerCase();

  try {
    await updateDoc(userDocRef, {
      emailVerified: true,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {}

  let privateInfo: CloudPrivateInfo | null = null;
  try {
    const privSnap = await getDoc(privateDocRef);
    if (privSnap.exists()) {
      privateInfo = privSnap.data() as CloudPrivateInfo;
      await updateDoc(privateDocRef, {
        email: currentEmail,
        emailLower: currentEmailLower,
        lastDevice: getDeviceSummary(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      privateInfo = { ...privateInfo, email: currentEmail, emailLower: currentEmailLower };
    }
  } catch {}

  // Ensure account reflects verified email
  if (!account.emailVerified) {
    account = { ...account, emailVerified: true };
  }

  // Server-side & Firestore cryptographic owner role provisioning
  let ownerVerified = false;
  if (
    isStrictOwnerIdentity({
      email: user.email,
      emailVerified: user.emailVerified,
      username: account.usernameLower,
    })
  ) {
    ownerVerified = await verifyAndProvisionOwnerServerSide(user, account.usernameLower);
    if (ownerVerified) {
      try {
        const refreshed = await getDoc(userDocRef);
        if (refreshed.exists()) account = refreshed.data() as CloudUserAccount;
      } catch {}
      account = { ...account, role: 'owner', emailVerified: true };
    }
  }

  let cloudProfileData: Record<string, unknown> | null = null;
  try {
    const profSnap = await getDoc(profileDocRef);
    if (profSnap.exists()) {
      cloudProfileData = profSnap.data() as Record<string, unknown>;
    }
  } catch (err) {
    if (isQuotaOrPermissionError(err)) {
      const cached = loadCloudSessionCache(uid, user.email || '');
      if (cached?.profile) {
        return {
          status: 'AUTHENTICATED',
          user,
          account,
          privateInfo,
          profile: cached.profile,
          cloudSave: null,
          isOwner: ownerVerified || cached.ownerVerified,
        };
      }
    } else {
      handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
    }
  }

  let cloudSave: CloudGameSaveDoc | null = null;
  try {
    const saveSnap = await getDoc(saveDocRef);
    if (saveSnap.exists()) {
      cloudSave = saveSnap.data() as CloudGameSaveDoc;
    }
  } catch {}

  const hydratedProfile = hydrateUserProfile(uid, account, privateInfo, cloudProfileData, ownerVerified);
  saveCloudSessionCache(uid, { account, privateInfo, profile: hydratedProfile, ownerVerified });

  return {
    status: 'AUTHENTICATED',
    user,
    account,
    privateInfo,
    profile: hydratedProfile,
    cloudSave,
    isOwner: ownerVerified,
  };
}

export async function resendCurrentUserVerification(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('No active user session to send verification email.');
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function checkEmailVerificationStatus(): Promise<{ verified: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Session expired. Please log in again.');
  await user.reload();
  if (user.emailVerified) {
    await user.getIdToken(true);
    return { verified: true };
  }
  return { verified: false };
}

export async function sendPasswordReset(email: string): Promise<void> {
  const check = validateEmailInput(email);
  if (!check.valid) throw new Error(check.error);
  try {
    await sendPasswordResetEmail(auth, check.normalized);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function changeCitizenUsername(params: {
  oldUsername: string;
  newUsername: string;
}): Promise<{ newUsername: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('You must have a verified session to change your username.');
  }

  const check = validateUsernameInput(params.newUsername);
  if (!check.valid) throw new Error(check.error);

  const oldLower = params.oldUsername.trim().toLowerCase();
  const newLower = check.normalized;
  if (oldLower === newLower) {
    throw new Error('Please enter a different username.');
  }

  // Prevent non-owner from claiming reserved owner username or owner accidentally losing chiboy_52
  const currentUserEmailLower = String(user.email || '').trim().toLowerCase();
  if (oldLower === OWNER_USERNAME && currentUserEmailLower === OWNER_EMAIL) {
    throw new Error('The Apex Syndicate Owner account must keep username "chiboy_52".');
  }
  if (newLower === OWNER_USERNAME && currentUserEmailLower !== OWNER_EMAIL) {
    throw new Error(`Username "${OWNER_USERNAME}" is reserved for the verified Apex Syndicate Owner.`);
  }

  const uid = user.uid;
  const oldRef = doc(db, 'usernames', oldLower);
  const newRef = doc(db, 'usernames', newLower);
  const userRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'profiles', uid);

  try {
    // Allow verified Owner email to reclaim /usernames/chiboy_52 if an old/abandoned UID held it
    if (newLower === OWNER_USERNAME && currentUserEmailLower === OWNER_EMAIL) {
      const existingOwnerUname = await getDoc(newRef);
      if (existingOwnerUname.exists() && existingOwnerUname.data()?.uid !== uid) {
        await deleteDoc(newRef);
      }
    }

    await runTransaction(db, async (tx) => {
      const existingNew = await tx.get(newRef);
      if (existingNew.exists() && existingNew.data()?.uid !== uid) {
        throw new Error(`Username "${check.trimmed}" is already taken.`);
      }

      const oldSnap = await tx.get(oldRef);
      tx.set(newRef, {
        uid,
        username: check.trimmed,
        usernameLower: newLower,
        createdAt: serverTimestamp(),
      });

      if (oldSnap.exists() && oldSnap.data().uid === uid && oldLower !== newLower) {
        tx.delete(oldRef);
      }

      tx.update(userRef, {
        username: check.trimmed,
        usernameLower: newLower,
        updatedAt: serverTimestamp(),
      });

      tx.update(profileRef, {
        username: check.trimmed,
        usernameLower: newLower,
        updatedAt: serverTimestamp(),
      });
    });

    return { newUsername: check.trimmed };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already taken')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `usernames/${newLower}`);
  }
}

export async function updateCitizenPassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No active authenticated user.');

  const pwdCheck = validatePasswordStrength(newPassword);
  if (!pwdCheck.valid) throw new Error(pwdCheck.error);
  if (newPassword !== confirmPassword) throw new Error('New passwords do not match.');

  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function linkPasswordToGoogleAccount(newPassword: string, confirmPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No active authenticated user.');

  const pwdCheck = validatePasswordStrength(newPassword);
  if (!pwdCheck.valid) throw new Error(pwdCheck.error);
  if (newPassword !== confirmPassword) throw new Error('Passwords do not match.');

  try {
    const cred = EmailAuthProvider.credential(user.email, newPassword);
    await linkWithCredential(user, cred);
    await user.reload();
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function requestCitizenEmailUpdate(currentPassword: string, newEmail: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No active authenticated user.');

  const check = validateEmailInput(newEmail);
  if (!check.valid) throw new Error(check.error);
  if (check.normalized === user.email.toLowerCase()) {
    throw new Error('Please enter a different email address.');
  }

  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await verifyBeforeUpdateEmail(user, check.normalized);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function logoutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

function isQuotaOrPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('Quota exceeded') ||
    msg.includes('quota metric') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function saveCloudSessionCache(
  uid: string,
  data: {
    account: CloudUserAccount;
    privateInfo: CloudPrivateInfo | null;
    profile: UserProfile;
    ownerVerified: boolean;
  }
): void {
  try {
    localStorage.setItem(`naija_life_cloud_cache_v1_${uid}`, JSON.stringify(data));
  } catch {}
}

function loadCloudSessionCache(
  uid: string,
  email: string
): {
  account: CloudUserAccount;
  privateInfo: CloudPrivateInfo | null;
  profile: UserProfile;
  ownerVerified: boolean;
} | null {
  const repairCached = (entry: {
    account: CloudUserAccount;
    privateInfo: CloudPrivateInfo | null;
    profile: UserProfile;
    ownerVerified: boolean;
  }) => {
    const ownerOk = isStrictOwnerIdentity({
      email: email || entry.profile.email || entry.profile.gmail,
      emailVerified: true,
      username: entry.account.username || entry.profile.username,
    });
    if (ownerOk) {
      const hasNgn = typeof entry.profile.ngnKobo === 'string' && /^\d+$/.test(entry.profile.ngnKobo) && BigInt(entry.profile.ngnKobo) > 0n;
      const hasCad = typeof entry.profile.cadCents === 'string' && /^\d+$/.test(entry.profile.cadCents) && BigInt(entry.profile.cadCents) > 0n;
      entry.ownerVerified = true;
      entry.account = { ...entry.account, role: 'owner', emailVerified: true };
      entry.profile = {
        ...entry.profile,
        email: email || entry.profile.email || OWNER_EMAIL,
        gmail: email || entry.profile.gmail || OWNER_EMAIL,
        role: 'owner',
        isOwner: true,
        isOwnerAccount: true,
        isVerified: true,
        socialClass: 'nepo',
        ngnKobo: hasNgn ? entry.profile.ngnKobo : '99900000000000000000000000',
        cadCents: hasCad ? entry.profile.cadCents : '99900000000000000000000000',
        bankNaira: hasNgn ? entry.profile.bankNaira : 9.99e23,
        bankCAD: hasCad ? entry.profile.bankCAD : 9.99e23,
        cashNaira: 0,
      };
    }
    return entry;
  };

  try {
    const raw = localStorage.getItem(`naija_life_cloud_cache_v1_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.profile && parsed?.account) {
        return repairCached(parsed);
      }
    }
    const sessRaw = localStorage.getItem('naija_life_active_citizen_v20_clean');
    if (sessRaw) {
      const prof = JSON.parse(sessRaw) as UserProfile;
      if (prof && prof.uid === uid && prof.username) {
        const ownerVerified = isStrictOwnerIdentity({
          email,
          emailVerified: true,
          username: prof.username,
        });
        return repairCached({
          account: {
            uid,
            username: prof.username,
            usernameLower: prof.username.toLowerCase(),
            role: ownerVerified ? 'owner' : 'citizen',
            accountStatus: 'active',
            emailVerified: true,
          },
          privateInfo: null,
          profile: prof,
          ownerVerified,
        });
      }
    }
  } catch {}
  return null;
}

export async function syncProfileToCloud(uid: string, profile: Partial<UserProfile>): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `profiles/${uid}`;
  try {
    const payload = buildFirestoreProfilePayload(profile, uid, false);
    await updateDoc(doc(db, 'profiles', uid), payload);
  } catch (err) {
    if (isQuotaOrPermissionError(err)) {
      console.warn('Firestore sync skipped due to quota or permission constraint.');
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncGameSaveToCloud(params: {
  uid: string;
  saveState: CloudGameSaveDoc['saveData'];
  knownVersion: number;
  clientUpdatedAtMs: number;
}): Promise<{
  status: 'SYNCED' | 'CONFLICT_CLOUD_NEWER' | 'OFFLINE_ERROR';
  version: number;
  newerCloudSave?: CloudGameSaveDoc;
  error?: string;
}> {
  const { uid, saveState, knownVersion, clientUpdatedAtMs } = params;
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return { status: 'OFFLINE_ERROR', version: knownVersion, error: 'Verified session required.' };
  }

  const saveRef = doc(db, 'game_saves', uid);
  try {
    const existingSnap = await getDoc(saveRef);
    const deviceId = getOrCreateDeviceId();

    if (existingSnap.exists()) {
      const remote = existingSnap.data() as CloudGameSaveDoc;
      if (
        remote.version > knownVersion &&
        remote.clientUpdatedAtMs > clientUpdatedAtMs &&
        remote.deviceId !== deviceId
      ) {
        return {
          status: 'CONFLICT_CLOUD_NEWER',
          version: remote.version,
          newerCloudSave: remote,
        };
      }
      const nextVersion = Math.max(knownVersion, remote.version || 0) + 1;
      await setDoc(saveRef, {
        uid,
        version: nextVersion,
        clientUpdatedAtMs,
        deviceId,
        saveData: JSON.parse(JSON.stringify(saveState)),
        updatedAt: serverTimestamp(),
      });
      return { status: 'SYNCED', version: nextVersion };
    } else {
      const nextVersion = Math.max(1, knownVersion + 1);
      await setDoc(saveRef, {
        uid,
        version: nextVersion,
        clientUpdatedAtMs,
        deviceId,
        saveData: JSON.parse(JSON.stringify(saveState)),
        updatedAt: serverTimestamp(),
      });
      return { status: 'SYNCED', version: nextVersion };
    }
  } catch (err) {
    return {
      status: 'OFFLINE_ERROR',
      version: knownVersion,
      error: err instanceof Error ? err.message : 'Network error syncing save',
    };
  }
}

// =========================================================================
// OWNER REGISTRY, ACCOUNT MANAGEMENT & AUDIT LOGS (STRICTLY VERIFIED OWNER)
// =========================================================================

async function verifyOwnerBackendGate(
  endpoint: string,
  idToken: string,
  payload: Record<string, unknown>
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || String(user.email || '').trim().toLowerCase() !== OWNER_EMAIL) {
    throw new Error('Unauthorized: Verified Apex Syndicate Owner account required.');
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) return;

    const body = await res.json().catch(() => null);
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      if (body && typeof body.error === 'string') {
        throw new Error(body.error);
      }
    }
    // For 404/5xx when backend proxy is unavailable on static publish, fall through to Firestore Security Rules isOwner() check.
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Unauthorized') || err.message.includes('Cannot'))) {
      throw err;
    }
  }

  const roleSnap = await getDoc(doc(db, 'owner_roles', user.uid));
  if (!roleSnap.exists()) {
    throw new Error('Owner role not yet provisioned in Firestore. Click Repair Owner Status first.');
  }
}

/**
 * Self-service Owner repair for verified kchiboy50@gmail.com if their published account
 * was created with a non-owner username or before owner_roles/{uid} was provisioned.
 */
export async function repairAndActivateOwnerAccount(): Promise<LoginResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  await user.reload();

  const emailLower = String(user.email || '').trim().toLowerCase();
  if (!user.emailVerified || emailLower !== OWNER_EMAIL) {
    throw new Error(`Only verified ${OWNER_EMAIL} can activate Apex Syndicate Owner status.`);
  }

  const userRef = doc(db, 'users', user.uid);
  const accSnap = await getDoc(userRef);
  if (!accSnap.exists()) {
    throw new Error('Account profile does not exist yet. Complete signup using username chiboy_52.');
  }

  const acc = accSnap.data() as CloudUserAccount;
  if (acc.usernameLower !== OWNER_USERNAME) {
    await changeCitizenUsername({
      oldUsername: acc.username,
      newUsername: OWNER_USERNAME,
    });
  }

  const provisioned = await verifyAndProvisionOwnerServerSide(user, OWNER_USERNAME);
  if (!provisioned) {
    throw new Error('Firestore security rules could not provision Owner role. Verify your email and try again.');
  }

  await user.getIdToken(true);
  return await loadAuthenticatedCitizenSession(user);
}

export async function fetchOwnerCitizenRegistry(): Promise<{
  citizens: RegistryCitizenEntry[];
  metrics: {
    total: number;
    verified: number;
    unverified: number;
    recent: number;
    suspended: number;
    active: number;
  };
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const idToken = await user.getIdToken(true);

  await verifyOwnerBackendGate('/api/owner/verify-access', idToken, { action: 'VIEW_REGISTRY' });

  const [usersSnap, privSnap, profilesSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'users_private')),
    getDocs(collection(db, 'profiles')),
  ]);

  const privMap = new Map<string, CloudPrivateInfo>();
  privSnap.forEach((d) => privMap.set(d.id, d.data() as CloudPrivateInfo));

  const profMap = new Map<string, Record<string, unknown>>();
  profilesSnap.forEach((d) => profMap.set(d.id, d.data() as Record<string, unknown>));

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const citizens: RegistryCitizenEntry[] = [];
  usersSnap.forEach((d) => {
    const acc = d.data() as CloudUserAccount;
    const priv = privMap.get(d.id);
    const prof = profMap.get(d.id);
    const createdIso = timestampToIso(acc.createdAt);
    const lastLoginIso = timestampToIso(acc.lastLoginAt);

    citizens.push({
      uid: acc.uid || d.id,
      username: acc.username,
      usernameLower: acc.usernameLower,
      email: priv?.email || '(private)',
      role: acc.role || 'citizen',
      accountStatus: acc.accountStatus || 'active',
      emailVerified: Boolean(acc.emailVerified),
      suspensionReason: acc.suspensionReason,
      createdAtIso: createdIso,
      lastLoginIso,
      stateOfOrigin: prof?.spawnStateId ? String(prof.spawnStateId) : 'lagos',
      socialClass: prof?.socialClass ? String(prof.socialClass) : 'mapo',
      phoneModel: prof?.phoneModel ? String(prof.phoneModel) : 'samsung_s24_base',
      bankNaira: prof?.bankNaira !== undefined ? Number(prof.bankNaira) : 0,
      bankCAD: prof?.bankCAD !== undefined ? Number(prof.bankCAD) : 0,
      gender: (prof?.avatar as { gender?: string } | undefined)?.gender || 'male',
    });
  });

  const metrics = {
    total: citizens.length,
    verified: citizens.filter((c) => c.emailVerified).length,
    unverified: citizens.filter((c) => !c.emailVerified).length,
    recent: citizens.filter((c) => c.createdAtIso && nowMs - new Date(c.createdAtIso).getTime() <= sevenDaysMs).length,
    suspended: citizens.filter((c) => c.accountStatus === 'suspended').length,
    active: citizens.filter((c) => c.accountStatus === 'active').length,
  };

  // Record audited owner inspection
  const logId = `audit_view_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: 'VIEW_REGISTRY',
    details: `Inspected Citizen Account Registry (${metrics.total} accounts).`,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  return { citizens, metrics };
}

export async function setCitizenSuspensionStatus(params: {
  targetUid: string;
  targetUsername: string;
  suspend: boolean;
  reason?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  if (params.targetUid === user.uid) {
    throw new Error('Owner cannot suspend their own master account.');
  }

  const idToken = await user.getIdToken(true);
  await verifyOwnerBackendGate(
    params.suspend ? '/api/owner/suspend-check' : '/api/owner/restore-check',
    idToken,
    { targetUid: params.targetUid, targetUsername: params.targetUsername }
  );

  const targetRef = doc(db, 'users', params.targetUid);
  await updateDoc(targetRef, {
    accountStatus: params.suspend ? 'suspended' : 'active',
    suspensionReason: params.suspend
      ? String(params.reason || 'Suspended by Owner Administration').slice(0, 300)
      : deleteField(),
    suspendedBy: params.suspend ? user.uid : deleteField(),
    suspendedAt: params.suspend ? serverTimestamp() : deleteField(),
    updatedAt: serverTimestamp(),
  });

  const logId = `audit_${params.suspend ? 'susp' : 'rest'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: params.suspend ? 'SUSPEND_ACCOUNT' : 'RESTORE_ACCOUNT',
    targetUid: params.targetUid,
    targetUsername: params.targetUsername,
    details: params.suspend
      ? `Suspended @${params.targetUsername}: ${params.reason || 'Administrative review'}`
      : `Restored @${params.targetUsername} to active status.`,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCitizenAccountAsOwner(params: {
  targetUid: string;
  targetUsername: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  if (params.targetUid === user.uid || params.targetUsername.toLowerCase() === OWNER_USERNAME) {
    throw new Error('Cannot delete the active Apex Syndicate Owner master account.');
  }

  const idToken = await user.getIdToken(true);
  await verifyOwnerBackendGate('/api/owner/delete-check', idToken, {
    mode: 'single',
    targetUid: params.targetUid,
  });

  const unameLower = String(params.targetUsername || '').trim().toLowerCase();
  await Promise.all([
    deleteDoc(doc(db, 'users', params.targetUid)).catch(() => {}),
    deleteDoc(doc(db, 'users_private', params.targetUid)).catch(() => {}),
    deleteDoc(doc(db, 'profiles', params.targetUid)).catch(() => {}),
    deleteDoc(doc(db, 'game_saves', params.targetUid)).catch(() => {}),
    unameLower ? deleteDoc(doc(db, 'usernames', unameLower)).catch(() => {}) : Promise.resolve(),
  ]);

  const logId = `audit_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: 'DELETE_ACCOUNT',
    targetUid: params.targetUid,
    targetUsername: params.targetUsername,
    details: `Deleted Firestore citizen record & freed username @${params.targetUsername}.`,
    createdAt: serverTimestamp(),
  }).catch(() => {});
}

export async function purgeNonOwnerCitizenAccountsAsOwner(): Promise<{ deletedCount: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');

  const idToken = await user.getIdToken(true);
  await verifyOwnerBackendGate('/api/owner/delete-check', idToken, { mode: 'purge-non-owner' });

  const [usersSnap, privSnap, profSnap, savesSnap, unamesSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'users_private')),
    getDocs(collection(db, 'profiles')),
    getDocs(collection(db, 'game_saves')),
    getDocs(collection(db, 'usernames')),
  ]);

  const ownerUids = new Set<string>([user.uid]);
  usersSnap.docs.forEach((d) => {
    const data = d.data() as CloudUserAccount;
    const unameLower = String(data.usernameLower || data.username || '').toLowerCase().trim();
    if (data.role === 'owner' && unameLower === OWNER_USERNAME) {
      ownerUids.add(d.id);
    }
  });

  const citizenUidsToDelete = new Set<string>();
  const collectCitizenUid = (id: string) => {
    if (!ownerUids.has(id)) citizenUidsToDelete.add(id);
  };
  usersSnap.docs.forEach((d) => collectCitizenUid(d.id));
  privSnap.docs.forEach((d) => collectCitizenUid(d.id));
  profSnap.docs.forEach((d) => collectCitizenUid(d.id));
  savesSnap.docs.forEach((d) => collectCitizenUid(d.id));

  let deletedCount = 0;
  for (const uid of citizenUidsToDelete) {
    await Promise.all([
      deleteDoc(doc(db, 'users', uid)).catch(() => {}),
      deleteDoc(doc(db, 'users_private', uid)).catch(() => {}),
      deleteDoc(doc(db, 'profiles', uid)).catch(() => {}),
      deleteDoc(doc(db, 'game_saves', uid)).catch(() => {}),
    ]);
    deletedCount++;
  }

  for (const uDoc of unamesSnap.docs) {
    const uData = uDoc.data() as { uid?: string; usernameLower?: string };
    const uLower = String(uData.usernameLower || uDoc.id).toLowerCase().trim();
    if (uLower === OWNER_USERNAME && ownerUids.has(String(uData.uid || ''))) {
      continue;
    }
    if (!ownerUids.has(String(uData.uid || '')) || uLower !== OWNER_USERNAME) {
      await deleteDoc(doc(db, 'usernames', uDoc.id)).catch(() => {});
    }
  }

  // Also clear local legacy server file if any records remained
  await fetch('/api/auth/reset-all-accounts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  }).catch(() => {});

  const logId = `audit_purge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: 'PURGE_CITIZENS',
    details: `Purged ${deletedCount} non-owner citizen record(s) from Firestore while preserving Owner @${OWNER_USERNAME}.`,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  return { deletedCount };
}

/**
 * Deletes ALL citizen accounts and ALL saved game progress across the entire app
 * (including Owner's own game_saves & accumulated game inventory/businesses/documents),
 * while strictly leaving kchiboy50@gmail.com (@chiboy_52) and its password intact at Day 1 with 999 Sextillion NGN & CAD.
 */
export async function wipeAllAccountProgressAsOwner(): Promise<{
  deletedAccountsCount: number;
  freshOwnerProfile: UserProfile;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');

  const idToken = await user.getIdToken(true);
  await verifyOwnerBackendGate('/api/owner/delete-check', idToken, { mode: 'wipe-all-progress' });

  // First purge every non-owner citizen account & orphan docs
  const { deletedCount } = await purgeNonOwnerCitizenAccountsAsOwner();

  // Delete Owner's own cloud save progress so game starts cleanly at Day 1
  await deleteDoc(doc(db, 'game_saves', user.uid)).catch(() => {});

  // Reset Owner's Firestore profile back to pristine Day 1 Owner defaults
  const SEXTILLION_999 = 9.99e23;
  const freshDay1Fields = {
    uid: user.uid,
    username: OWNER_USERNAME,
    usernameLower: OWNER_USERNAME,
    citizenName: 'Chiboy',
    firstName: 'Chiboy',
    lastName: 'Syndicate',
    spawnStateId: 'lagos',
    lastLocationStateId: 'lagos',
    currentCountry: 'nigeria' as const,
    socialClass: 'nepo' as const,
    phoneModel: 'iphone_18_pm',
    cashNaira: 0,
    bankNaira: SEXTILLION_999,
    ngnKobo: '99900000000000000000000000',
    loanBalanceNGN: 0,
    savingsBalanceNGN: 0,
    savingsNgnKobo: '0',
    cashUSD: 1000000000,
    cashGBP: 1000000000,
    cashEUR: 1000000000,
    bankCAD: SEXTILLION_999,
    cadCents: '99900000000000000000000000',
    savingsCAD: 0,
    savingsCadCents: '0',
    energy: 100,
    hunger: 95,
    health: 100,
    happiness: 95,
    fatherRentSubsidyPct: 100,
    inventory: [],
    completedCourses: [],
    furnitureBought: [],
    receipts: [],
    alerts: [],
    ownedBusinesses: [],
    ownedDocuments: [],
    savedNotes: [],
    activeJobId: '',
    jobTitle: '',
    jobLevel: 1,
    jobRank: 'Apprentice',
    jobShiftsWorked: 0,
    jobWeeklySalaryNGN: 0,
    jobAutoAttend: false,
    snapUsername: '',
    isSnapPlus: true,
    updatedAt: serverTimestamp(),
  };

  await updateDoc(doc(db, 'profiles', user.uid), freshDay1Fields).catch(async () => {
    const existingAvatar = {
      gender: 'male' as const,
      skinTone: '#8d5524',
      hairstyle: 'fade',
      hairColor: '#18181b',
      outfit: 'streetwear',
      pants: 'jeans',
      shoes: 'sneakers',
      accessory: 'designer_shades',
    };
    await setDoc(doc(db, 'profiles', user.uid), {
      ...freshDay1Fields,
      avatar: existingAvatar,
      createdAt: serverTimestamp(),
    });
  });

  // Ensure owner_roles & users/{uid} remain Owner intact
  await verifyAndProvisionOwnerServerSide(user, OWNER_USERNAME);

  // Trigger backend reset & global refresh
  await fetch('/api/auth/reset-all-accounts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  }).catch(() => {});

  const logId = `audit_wipe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: 'PURGE_CITIZENS',
    details: `Wiped ALL account progress (${deletedCount} citizen record(s) deleted + Owner Day 1 reset). Preserved ${OWNER_EMAIL} (@${OWNER_USERNAME}).`,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  const freshSession = await loadAuthenticatedCitizenSession(user);
  if (freshSession.status === 'AUTHENTICATED') {
    return { deletedAccountsCount: deletedCount, freshOwnerProfile: freshSession.profile };
  }

  throw new Error('Wipe completed, please refresh to reload clean Owner session.');
}

export async function fetchOwnerAuditLogs(): Promise<OwnerAuditLogEntry[]> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const q = query(collection(db, 'owner_audit_logs'), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  const logs: OwnerAuditLogEntry[] = [];
  snap.forEach((d) => {
    const data = d.data();
    logs.push({
      id: String(data.id || d.id),
      actorUid: String(data.actorUid || ''),
      actorEmail: String(data.actorEmail || ''),
      action: String(data.action || ''),
      targetUid: data.targetUid ? String(data.targetUid) : undefined,
      targetUsername: data.targetUsername ? String(data.targetUsername) : undefined,
      details: String(data.details || ''),
      createdAtIso: timestampToIso(data.createdAt),
    });
  });
  return logs;
}

// =========================================================================
// CROSS-SERVER OWNER MP3 BROADCAST UPLOAD, SYNC & STREAM RECONSTRUCTION
// =========================================================================

export interface GlobalBroadcastMeta {
  trackId: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  totalChunks: number;
  uploadedBy: string;
  active: boolean;
}

const BROADCAST_CHUNK_BYTES = 450 * 1024; // ~600KB base64 per chunk (<1MiB Firestore & gateway safe)
const MAX_BROADCAST_FILE_BYTES = 25 * 1024 * 1024; // 25MB max

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const sliceSize = 0x8000;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, i + sliceSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function uploadOwnerBroadcastTrack(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  trackId: string;
  title: string;
  sizeBytes: number;
  localBlobUrl: string;
  serverStreamUrl?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || String(user.email || '').trim().toLowerCase() !== OWNER_EMAIL) {
    throw new Error('Only the verified Apex Syndicate Owner (kchiboy50@gmail.com) can broadcast music.');
  }

  if (file.size <= 0) {
    throw new Error('The selected MP3 file is empty.');
  }
  if (file.size > MAX_BROADCAST_FILE_BYTES) {
    throw new Error('MP3 file must be 25 MB or smaller for fast cross-server streaming.');
  }

  onProgress?.(5);
  const idToken = await user.getIdToken(true);
  const arrayBuf = await file.arrayBuffer();
  const fullBytes = new Uint8Array(arrayBuf);
  const totalChunks = Math.max(1, Math.ceil(fullBytes.length / BROADCAST_CHUNK_BYTES));
  const trackId = `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanTitle = file.name.replace(/\.mp3$/i, '').trim().slice(0, 140) || 'Owner Custom Soundtrack';
  const mimeType = file.type && file.type.includes('audio') ? file.type : 'audio/mpeg';

  const base64Chunks: string[] = [];
  for (let i = 0; i < totalChunks; i++) {
    const start = i * BROADCAST_CHUNK_BYTES;
    const end = Math.min(start + BROADCAST_CHUNK_BYTES, fullBytes.length);
    base64Chunks.push(uint8ToBase64(fullBytes.subarray(start, end)));
  }
  onProgress?.(15);

  // Check/clean old chunks in Firestore before uploading new track
  let oldChunkDocs: string[] = [];
  try {
    const existingChunksSnap = await getDocs(collection(db, 'broadcast_chunks'));
    existingChunksSnap.forEach((d) => {
      oldChunkDocs.push(d.id);
    });
  } catch {}

  // Try Express chunked upload in parallel with Firestore chunk writes
  let expressInitOk = false;
  try {
    const initRes = await fetch('/api/broadcast/music/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        trackId,
        title: cleanTitle,
        mimeType,
        sizeBytes: fullBytes.length,
        totalChunks,
      }),
    });
    expressInitOk = initRes.ok;
  } catch {}

  // Upload chunks in small batches of 3 so neither network nor browser stalls
  let uploadedCount = 0;
  const BATCH_SIZE = 3;
  for (let startIdx = 0; startIdx < totalChunks; startIdx += BATCH_SIZE) {
    const batchIndices: number[] = [];
    for (let j = startIdx; j < Math.min(startIdx + BATCH_SIZE, totalChunks); j++) {
      batchIndices.push(j);
    }

    await Promise.all(
      batchIndices.map(async (idx) => {
        const chunkData = base64Chunks[idx];
        const chunkDocId = `${trackId}_${idx}`;

        // 1. Write chunk to Firestore /broadcast_chunks (ensures cross-device & multi-instance availability)
        await setDoc(doc(db, 'broadcast_chunks', chunkDocId), {
          trackId,
          chunkIndex: idx,
          chunkData,
          createdAt: serverTimestamp(),
        });

        // 2. Also send chunk to Express server if init succeeded
        if (expressInitOk) {
          try {
            const chunkRes = await fetch('/api/broadcast/music/chunk', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                trackId,
                index: idx,
                chunkBase64: chunkData,
              }),
            });
            if (!chunkRes.ok) expressInitOk = false;
          } catch {
            expressInitOk = false;
          }
        }

        uploadedCount++;
        const pct = 15 + Math.round((uploadedCount / totalChunks) * 75);
        onProgress?.(Math.min(90, pct));
      })
    );
  }

  let serverStreamUrl: string | undefined;
  if (expressInitOk) {
    try {
      const completeRes = await fetch('/api/broadcast/music/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ trackId }),
      });
      if (completeRes.ok) {
        const compJson = await completeRes.json().catch(() => null);
        if (compJson?.streamUrl) serverStreamUrl = compJson.streamUrl;
      }
    } catch {}
  }

  onProgress?.(94);

  // Atomically publish active broadcast metadata to /global_state/broadcast (triggers real-time onSnapshot on ALL devices)
  await setDoc(doc(db, 'global_state', 'broadcast'), {
    trackId,
    title: cleanTitle,
    mimeType,
    sizeBytes: fullBytes.length,
    totalChunks,
    uploadedBy: OWNER_USERNAME,
    active: true,
    updatedAt: serverTimestamp(),
  });

  // Delete previous track's chunks cleanly in background
  if (oldChunkDocs.length > 0) {
    Promise.all(
      oldChunkDocs
        .filter((id) => !id.startsWith(`${trackId}_`))
        .map((id) => deleteDoc(doc(db, 'broadcast_chunks', id)).catch(() => {}))
    ).catch(() => {});
  }

  const logId = `audit_audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'owner_audit_logs', logId), {
    id: logId,
    actorUid: user.uid,
    actorEmail: OWNER_EMAIL,
    action: 'BROADCAST_AUDIO',
    details: `Uploaded server radio broadcast "${cleanTitle}" (${(fullBytes.length / (1024 * 1024)).toFixed(2)} MB, ${totalChunks} chunks).`,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  onProgress?.(100);
  const localBlobUrl = URL.createObjectURL(new Blob([fullBytes], { type: mimeType }));

  return {
    trackId,
    title: cleanTitle,
    sizeBytes: fullBytes.length,
    localBlobUrl,
    serverStreamUrl,
  };
}

export async function fetchGlobalBroadcastBlobUrl(meta: GlobalBroadcastMeta): Promise<string | null> {
  if (!meta.active || !meta.trackId || meta.totalChunks <= 0) return null;

  // Prefer Express stream if this server instance already holds the exact trackId
  try {
    const res = await fetch('/api/broadcast/music', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.active && data?.trackId === meta.trackId && data?.streamUrl) {
        return String(data.streamUrl);
      }
    }
  } catch {}

  // Otherwise download & reassemble all chunks directly from Firestore (works across ALL devices/instances)
  const chunkPromises: Promise<Uint8Array | null>[] = [];
  for (let i = 0; i < meta.totalChunks; i++) {
    chunkPromises.push(
      getDoc(doc(db, 'broadcast_chunks', `${meta.trackId}_${i}`)).then((snap) => {
        if (!snap.exists()) return null;
        const raw = String(snap.data()?.chunkData || '');
        if (!raw) return null;
        return base64ToUint8(raw);
      })
    );
  }

  const decodedParts = await Promise.all(chunkPromises);
  if (decodedParts.some((p) => p === null)) {
    return null;
  }

  const validParts = decodedParts as Uint8Array[];
  const blobParts: BlobPart[] = validParts.map((u) => {
    const copy = new Uint8Array(u.byteLength);
    copy.set(u);
    return copy.buffer;
  });
  const blob = new Blob(blobParts, { type: meta.mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

export async function removeOwnerBroadcastTrack(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || String(user.email || '').trim().toLowerCase() !== OWNER_EMAIL) {
    throw new Error('Unauthorized: Only the verified game owner can remove broadcast.');
  }

  const idToken = await user.getIdToken(true);
  await fetch('/api/broadcast/music', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  }).catch(() => {});

  await setDoc(doc(db, 'global_state', 'broadcast'), {
    trackId: '',
    title: '',
    mimeType: 'audio/mpeg',
    sizeBytes: 0,
    totalChunks: 0,
    uploadedBy: OWNER_USERNAME,
    active: false,
    updatedAt: serverTimestamp(),
  });

  try {
    const chunksSnap = await getDocs(collection(db, 'broadcast_chunks'));
    await Promise.all(chunksSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {}
}

// =========================================================================
// BILATERAL FIRESTORE TRANSFER INBOX (ATOMIC SENDER DEBIT + RECIPIENT CLAIM)
// =========================================================================

export async function resolveFirestoreRecipientByUsername(usernameInput: string): Promise<{
  uid: string;
  username: string;
  usernameLower: string;
} | null> {
  const cleanLower = String(usernameInput || '').replace(/^@/, '').trim().toLowerCase();
  if (!cleanLower || !/^[a-z0-9_.-]{3,24}$/.test(cleanLower)) return null;
  try {
    const snap = await getDoc(doc(db, 'usernames', cleanLower));
    if (!snap.exists()) return null;
    const d = snap.data() as { uid?: string; username?: string; usernameLower?: string };
    if (!d.uid) return null;
    return {
      uid: String(d.uid),
      username: String(d.username || cleanLower),
      usernameLower: String(d.usernameLower || cleanLower),
    };
  } catch {
    return null;
  }
}

export async function sendTransferViaFirestoreInbox(params: {
  txId: string;
  senderUid: string;
  senderUsername: string;
  toUid: string;
  toUsername: string;
  currency: 'NGN' | 'CAD';
  amountMajor: number;
  amountMinor: string;
  note?: string;
}): Promise<{
  success: boolean;
  nextNgnKobo?: string;
  nextCadCents?: string;
  receipt?: import('../types/game').BankReceipt;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.senderUid) {
    return { success: false, error: 'Verified authentication required to transfer funds.' };
  }
  if (!params.toUid || params.toUid === params.senderUid) {
    return { success: false, error: 'Cannot transfer to your own account.' };
  }
  const amtMinorBi = parseMinorString(params.amountMinor, 0);
  if (amtMinorBi <= 0n) {
    return { success: false, error: 'Transfer amount must be positive.' };
  }

  const nowStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const debitReceipt: import('../types/game').BankReceipt = {
    id: params.txId,
    title: `Transfer to @${params.toUsername}`,
    category: 'transfer',
    amount: minorToMajorNumber(amtMinorBi),
    date: nowStr,
    type: 'debit',
    currency: params.currency,
    recipientOrSender: `@${params.toUsername}`,
    referenceNo: params.txId,
  };

  try {
    const res = await runTransaction(db, async (tx) => {
      const profileRef = doc(db, 'profiles', params.senderUid);
      const inboxRef = doc(db, 'transfer_inbox', params.txId);
      const profSnap = await tx.get(profileRef);
      if (!profSnap.exists()) {
        throw new Error('Sender profile not found on cloud ledger.');
      }
      const pData = profSnap.data() as Record<string, any>;
      const existingReceipts = Array.isArray(pData.receipts) ? pData.receipts : [];
      const alreadyRecorded = existingReceipts.some((r: any) => r?.referenceNo === params.txId || r?.id === params.txId);

      let nextNgnKobo = typeof pData.ngnKobo === 'string' && /^\d+$/.test(pData.ngnKobo)
        ? pData.ngnKobo
        : (BigInt(Math.round((Number(pData.bankNaira || 0) + Number(pData.cashNaira || 0)) * 100))).toString();
      let nextCadCents = typeof pData.cadCents === 'string' && /^\d+$/.test(pData.cadCents)
        ? pData.cadCents
        : (BigInt(Math.round(Number(pData.bankCAD || 0) * 100))).toString();

      if (!alreadyRecorded) {
        if (params.currency === 'CAD') {
          const cur = parseMinorString(nextCadCents, 0);
          if (cur < amtMinorBi) throw new Error('Insufficient CAD funds in your Canadian balance.');
          nextCadCents = subtractMinorUnits(cur, amtMinorBi);
        } else {
          const cur = parseMinorString(nextNgnKobo, 0);
          if (cur < amtMinorBi) throw new Error('Insufficient NGN funds in your Nigerian balance.');
          nextNgnKobo = subtractMinorUnits(cur, amtMinorBi);
        }
      }

      const nextReceipts = alreadyRecorded
        ? existingReceipts.slice(0, 500)
        : [debitReceipt, ...existingReceipts].slice(0, 500);

      tx.update(profileRef, {
        ngnKobo: nextNgnKobo,
        cadCents: nextCadCents,
        bankNaira: minorToMajorNumber(nextNgnKobo),
        cashNaira: 0,
        bankCAD: minorToMajorNumber(nextCadCents),
        receipts: nextReceipts,
        updatedAt: serverTimestamp(),
      });

      tx.set(inboxRef, {
        txId: params.txId,
        fromUid: params.senderUid,
        fromUsername: params.senderUsername.slice(0, 32),
        toUid: params.toUid,
        toUsernameLower: params.toUsername.toLowerCase().slice(0, 32),
        currency: params.currency,
        amountMinor: amtMinorBi.toString(),
        amountMajor: minorToMajorNumber(amtMinorBi),
        note: String(params.note || 'Naija Pay Instant Transfer').slice(0, 160),
        referenceNo: params.txId,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      return { nextNgnKobo, nextCadCents };
    });

    return {
      success: true,
      nextNgnKobo: res.nextNgnKobo,
      nextCadCents: res.nextCadCents,
      receipt: debitReceipt,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Cloud transfer failed safely; no funds deducted.',
    };
  }
}

export async function claimPendingTransferInboxCredits(uid: string): Promise<{
  claimedCount: number;
  creditedItems: Array<{
    txId: string;
    fromUsername: string;
    currency: 'NGN' | 'CAD';
    amountMajor: number;
    amountMinor: string;
  }>;
  updatedProfileFields?: Partial<UserProfile>;
}> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return { claimedCount: 0, creditedItems: [] };
  }

  try {
    const q = query(
      collection(db, 'transfer_inbox'),
      where('toUid', '==', uid),
      where('status', '==', 'pending'),
      limit(25)
    );
    const snap = await getDocs(q);
    if (snap.empty) return { claimedCount: 0, creditedItems: [] };

    const creditedItems: Array<{
      txId: string;
      fromUsername: string;
      currency: 'NGN' | 'CAD';
      amountMajor: number;
      amountMinor: string;
    }> = [];
    let latestFields: Partial<UserProfile> | undefined;

    for (const d of snap.docs) {
      try {
        const result = await runTransaction(db, async (tx) => {
          const inboxSnap = await tx.get(d.ref);
          if (!inboxSnap.exists()) return null;
          const inbox = inboxSnap.data() as Record<string, any>;
          if (inbox.status !== 'pending' || inbox.toUid !== uid) return null;

          const profRef = doc(db, 'profiles', uid);
          const profSnap = await tx.get(profRef);
          if (!profSnap.exists()) return null;
          const pData = profSnap.data() as Record<string, any>;

          const txId = String(inbox.txId || d.id);
          const currency: 'NGN' | 'CAD' = inbox.currency === 'CAD' ? 'CAD' : 'NGN';
          const amtMinorBi = parseMinorString(String(inbox.amountMinor || '0'), 0);
          const fromUsername = String(inbox.fromUsername || 'citizen');
          const existingReceipts = Array.isArray(pData.receipts) ? pData.receipts : [];
          const existingAlerts = Array.isArray(pData.alerts) ? pData.alerts : [];

          const alreadyCredited = existingReceipts.some(
            (r: any) => r?.referenceNo === txId || (r?.id === `RX_${txId}` && r?.type === 'credit')
          );

          let nextNgnKobo = typeof pData.ngnKobo === 'string' && /^\d+$/.test(pData.ngnKobo)
            ? pData.ngnKobo
            : (BigInt(Math.round((Number(pData.bankNaira || 0) + Number(pData.cashNaira || 0)) * 100))).toString();
          let nextCadCents = typeof pData.cadCents === 'string' && /^\d+$/.test(pData.cadCents)
            ? pData.cadCents
            : (BigInt(Math.round(Number(pData.bankCAD || 0) * 100))).toString();

          const nowStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
          const majorVal = minorToMajorNumber(amtMinorBi);
          let nextReceipts = existingReceipts;
          let nextAlerts = existingAlerts;

          if (!alreadyCredited && amtMinorBi > 0n) {
            if (currency === 'CAD') {
              nextCadCents = addMinorUnits(nextCadCents, amtMinorBi);
            } else {
              nextNgnKobo = addMinorUnits(nextNgnKobo, amtMinorBi);
            }
            const creditReceipt = {
              id: `RX_${txId}`,
              title: `Transfer from @${fromUsername} (${String(inbox.note || 'Naija Pay')})`,
              category: 'transfer',
              amount: majorVal,
              date: nowStr,
              type: 'credit',
              currency,
              recipientOrSender: `@${fromUsername}`,
              referenceNo: txId,
            };
            const formattedAmt = currency === 'CAD' ? `$${majorVal.toLocaleString()} CAD` : `₦${majorVal.toLocaleString()}`;
            const creditAlert = {
              id: `ALT_${txId}`,
              text: `CREDIT ALERT: Received ${formattedAmt} from @${fromUsername}. Ref: ${txId}`,
              amount: majorVal,
              date: nowStr,
              type: 'credit',
              senderOrRecipient: fromUsername,
            };
            nextReceipts = [creditReceipt, ...existingReceipts].slice(0, 500);
            nextAlerts = [creditAlert, ...existingAlerts].slice(0, 200);
          }

          tx.update(profRef, {
            ngnKobo: nextNgnKobo,
            cadCents: nextCadCents,
            bankNaira: minorToMajorNumber(nextNgnKobo),
            cashNaira: 0,
            bankCAD: minorToMajorNumber(nextCadCents),
            receipts: nextReceipts,
            alerts: nextAlerts,
            updatedAt: serverTimestamp(),
          });

          tx.update(d.ref, {
            status: 'claimed',
            claimedAt: serverTimestamp(),
          });

          return {
            txId,
            fromUsername,
            currency,
            amountMajor: majorVal,
            amountMinor: amtMinorBi.toString(),
            alreadyCredited,
            fields: {
              ngnKobo: nextNgnKobo,
              cadCents: nextCadCents,
              bankNaira: minorToMajorNumber(nextNgnKobo),
              cashNaira: 0,
              bankCAD: minorToMajorNumber(nextCadCents),
              receipts: nextReceipts,
              alerts: nextAlerts,
            } as Partial<UserProfile>,
          };
        });

        if (result) {
          latestFields = result.fields;
          if (!result.alreadyCredited) {
            creditedItems.push({
              txId: result.txId,
              fromUsername: result.fromUsername,
              currency: result.currency,
              amountMajor: result.amountMajor,
              amountMinor: result.amountMinor,
            });
          }
        }
      } catch {}
    }

    return {
      claimedCount: creditedItems.length,
      creditedItems,
      updatedProfileFields: latestFields,
    };
  } catch {
    return { claimedCount: 0, creditedItems: [] };
  }
}


