/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export function isRealCitizenEntity(entity: any): boolean {
  if (!entity || typeof entity !== 'object') return false;
  const id = String(entity.id || '');
  const ownerUid = String(entity.ownerUid || '');
  const ownerUsername = String(entity.ownerUsername || '').toLowerCase();
  if (!id || !ownerUid) return false;
  if (id.startsWith('sch_seed_') || id.startsWith('dlr_seed_')) return false;
  if (ownerUid.startsWith('npc_') || ownerUid === 'guest') return false;
  if (['lagos_dean', 'ontario_provost', 'vi_autos', 'maple_motors'].includes(ownerUsername)) return false;
  return true;
}

export function mergeRealWorldEntities<T extends { id: string; updatedAt?: any; startedAt?: number }>(
  lists: Array<T[] | null | undefined>
): T[] {
  const byId = new Map<string, T>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!isRealCitizenEntity(item)) continue;
      const existing = byId.get(item.id);
      if (!existing) {
        byId.set(item.id, item);
      } else {
        const existingTs = typeof (existing as any).updatedAtMs === 'number' ? (existing as any).updatedAtMs : 0;
        const itemTs = typeof (item as any).updatedAtMs === 'number' ? (item as any).updatedAtMs : 0;
        if (itemTs >= existingTs) {
          byId.set(item.id, item);
        }
      }
    }
  }
  return Array.from(byId.values());
}

function sanitizeSchoolPayload(raw: any) {
  const now = Date.now();
  const status = raw.status === 'UNDER_CONSTRUCTION' && Number(raw.completesAt || 0) > now
    ? 'UNDER_CONSTRUCTION'
    : 'COMPLETED';
  return {
    id: String(raw.id || `sch_${now}`).slice(0, 128),
    ownerUid: String(raw.ownerUid || auth.currentUser?.uid || '').slice(0, 128),
    ownerUsername: String(raw.ownerUsername || 'founder').slice(0, 32),
    name: String(raw.name || 'Citizen Academy').slice(0, 80),
    motto: String(raw.motto || 'Knowledge, Character & Impact').slice(0, 160),
    brandColor: String(raw.brandColor || '#059669').slice(0, 32),
    schoolTypeId: String(raw.schoolTypeId || 'private_academy').slice(0, 48),
    schoolTypeName: String(raw.schoolTypeName || raw.typeLabel || 'Private Academy').slice(0, 64),
    poiType: String(raw.poiType || 'school').slice(0, 32),
    floorsCount: Math.max(1, Math.min(20, Number(raw.floorsCount || 1))),
    stateId: String(raw.stateId || 'lagos').slice(0, 32),
    x: Number(raw.x ?? 42),
    y: Number(raw.y ?? 38),
    currency: raw.currency === 'CAD' ? 'CAD' : 'NGN',
    status,
    startedAt: Number(raw.startedAt || now),
    completesAt: Number(raw.completesAt || now),
    facilityLevel: Math.max(1, Number(raw.facilityLevel || 1)),
    maxStudents: Math.max(1, Number(raw.maxStudents || 50)),
    admissionRules:
      raw.admissionRules && typeof raw.admissionRules === 'object'
        ? raw.admissionRules
        : { openEnrollment: true, minCodingLevel: 1, admissionNote: 'Open admissions for verified citizens.' },
    courses: Array.isArray(raw.courses) ? raw.courses.slice(0, 40) : [],
    enrollments: Array.isArray(raw.enrollments) ? raw.enrollments.slice(0, 300) : [],
    ledger: Array.isArray(raw.ledger) ? raw.ledger.slice(0, 300) : [],
    totalRevenueNGN: Math.max(0, Number(raw.totalRevenueNGN || 0)),
    totalRevenueCAD: Math.max(0, Number(raw.totalRevenueCAD || 0)),
    totalExpensesNGN: Math.max(0, Number(raw.totalExpensesNGN || 0)),
    totalExpensesCAD: Math.max(0, Number(raw.totalExpensesCAD || 0)),
    visibility: 'public' as const,
  };
}

function sanitizeDealershipPayload(raw: any) {
  return {
    id: String(raw.id || `dlr_${Date.now()}`).slice(0, 128),
    ownerUid: String(raw.ownerUid || auth.currentUser?.uid || '').slice(0, 128),
    ownerUsername: String(raw.ownerUsername || 'dealer').slice(0, 32),
    name: String(raw.name || 'Citizen Motors').slice(0, 80),
    tagline: String(raw.tagline || 'Certified Clean Title Motors').slice(0, 160),
    brandColor: String(raw.brandColor || '#0284c7').slice(0, 32),
    tierId: String(raw.tierId || 'boutique_lot').slice(0, 48),
    tierName: String(raw.tierName || raw.tierLabel || 'Boutique Auto Lot').slice(0, 64),
    floorsCount: Math.max(1, Math.min(20, Number(raw.floorsCount || 1))),
    stateId: String(raw.stateId || 'lagos').slice(0, 32),
    x: Number(raw.x ?? 64),
    y: Number(raw.y ?? 44),
    currency: raw.currency === 'CAD' ? 'CAD' : 'NGN',
    showroomLevel: Math.max(1, Number(raw.showroomLevel || 1)),
    maxSlots: Math.max(1, Number(raw.maxSlots || 10)),
    totalRevenueNGN: Math.max(0, Number(raw.totalRevenueNGN || 0)),
    totalRevenueCAD: Math.max(0, Number(raw.totalRevenueCAD || 0)),
    totalSoldCount: Math.max(0, Number(raw.totalSoldCount || 0)),
    inventory: Array.isArray(raw.inventory) ? raw.inventory.slice(0, 120) : [],
    visibility: 'public' as const,
  };
}

export async function fetchWorldSchoolsFromFirestore(): Promise<any[]> {
  if (!auth.currentUser) return [];
  const path = 'world_schools';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    const results: any[] = [];
    const now = Date.now();
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!isRealCitizenEntity(data)) return;
      const computedStatus =
        data.status === 'UNDER_CONSTRUCTION' && Number(data.completesAt || 0) <= now
          ? 'COMPLETED'
          : data.status;
      results.push({
        ...data,
        status: computedStatus,
        enrollmentsCount: Array.isArray(data.enrollments) ? data.enrollments.length : 0,
      });
    });
    return results;
  } catch (err: any) {
    const code = String(err?.code || err?.message || '').toLowerCase();
    if (code.includes('quota') || code.includes('offline') || code.includes('unavailable')) {
      return [];
    }
    if (code.includes('permission')) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        return [];
      }
    }
    return [];
  }
}

export async function syncWorldSchoolToFirestore(rawSchool: any): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!isRealCitizenEntity(rawSchool)) return;

  const payload = sanitizeSchoolPayload(rawSchool);
  const ref = doc(db, 'world_schools', payload.id);
  const path = `world_schools/${payload.id}`;

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      if (payload.ownerUid !== user.uid) return;
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = existingSnap.data();
    if (existing.ownerUid === user.uid) {
      await updateDoc(ref, {
        motto: payload.motto,
        brandColor: payload.brandColor,
        status: payload.status,
        completesAt: payload.completesAt,
        facilityLevel: payload.facilityLevel,
        maxStudents: payload.maxStudents,
        admissionRules: payload.admissionRules,
        courses: payload.courses,
        ledger: payload.ledger,
        totalExpensesNGN: payload.totalExpensesNGN,
        totalExpensesCAD: payload.totalExpensesCAD,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        enrollments: payload.enrollments,
        ledger: payload.ledger,
        totalRevenueNGN: payload.totalRevenueNGN,
        totalRevenueCAD: payload.totalRevenueCAD,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err: any) {
    const code = String(err?.code || err?.message || '').toLowerCase();
    if (code.includes('permission')) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch {
        // surfaced cleanly in console
      }
    }
  }
}

export async function fetchWorldDealershipsFromFirestore(): Promise<any[]> {
  if (!auth.currentUser) return [];
  const path = 'world_dealerships';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    const results: any[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!isRealCitizenEntity(data)) return;
      results.push(data);
    });
    return results;
  } catch (err: any) {
    const code = String(err?.code || err?.message || '').toLowerCase();
    if (code.includes('quota') || code.includes('offline') || code.includes('unavailable')) {
      return [];
    }
    if (code.includes('permission')) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        return [];
      }
    }
    return [];
  }
}

export async function syncWorldDealershipToFirestore(rawDealership: any): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!isRealCitizenEntity(rawDealership)) return;

  const payload = sanitizeDealershipPayload(rawDealership);
  const ref = doc(db, 'world_dealerships', payload.id);
  const path = `world_dealerships/${payload.id}`;

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      if (payload.ownerUid !== user.uid) return;
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = existingSnap.data();
    if (existing.ownerUid === user.uid) {
      await updateDoc(ref, {
        tagline: payload.tagline,
        brandColor: payload.brandColor,
        tierId: payload.tierId,
        tierName: payload.tierName,
        floorsCount: payload.floorsCount,
        showroomLevel: payload.showroomLevel,
        maxSlots: payload.maxSlots,
        inventory: payload.inventory,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        inventory: payload.inventory,
        totalRevenueNGN: payload.totalRevenueNGN,
        totalRevenueCAD: payload.totalRevenueCAD,
        totalSoldCount: payload.totalSoldCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err: any) {
    const code = String(err?.code || err?.message || '').toLowerCase();
    if (code.includes('permission')) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch {
        // surfaced cleanly in console
      }
    }
  }
}
