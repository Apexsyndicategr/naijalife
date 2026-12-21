/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (typeof window !== 'undefined') {
    try {
      // Force WebChannel long-polling in browsers so streaming responses are not
      // stalled/buffered by preview iframe proxies, firewalls, or VPNs (which
      // triggers the 10-second "Could not reach Cloud Firestore backend" timeout).
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 15 },
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }
  return getFirestore(app, databaseId);
}

export const db = createFirestoreClient();
export const auth = getAuth(app);
export { firebaseConfig };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isOfflineError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return (
    code === 'unavailable' ||
    error.message.includes('the client is offline') ||
    error.message.includes('Could not reach Cloud Firestore backend')
  );
}

async function isDatabaseReachableViaRest(): Promise<boolean> {
  try {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${dbId}/documents/test/connection?key=${firebaseConfig.apiKey}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (res.ok || res.status === 403) return true;
    if (res.status === 404) {
      const body = await res.text();
      return body.includes('Document') && body.includes('not found');
    }
    return false;
  } catch {
    return false;
  }
}

let connectionTestStarted = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTestStarted) return;
  connectionTestStarted = true;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (typeof window !== 'undefined') {
      window.addEventListener(
        'online',
        () => {
          enableNetwork(db).catch(() => {});
        },
        { once: true }
      );
    }
    return;
  }

  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));

  try {
    await probe();
  } catch (error) {
    if (!isOfflineError(error)) return;

    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      await enableNetwork(db).catch(() => {});
      await probe();
      return;
    } catch (retryError) {
      if (!isOfflineError(retryError)) return;
    }

    const reachable = await isDatabaseReachableViaRest();
    if (reachable) {
      console.warn(
        'Firestore WebChannel connection timed out, though the database is reachable. Running with automatic reconnect.'
      );
    } else {
      console.error('Firestore client is offline. Please verify your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testFirestoreConnection();
}
