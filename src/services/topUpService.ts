/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client API service for the Naija Life Real-Money Top Up system.
 * Uses Firebase Bearer authentication for all player and owner requests.
 * Never handles secret keys, card numbers, CVVs, or PINs.
 */

import { getAuthBearerHeaders } from './economyService';
import type {
  TopUpAdminOverview,
  TopUpPackage,
  TopUpPaymentMethod,
  TopUpPublicConfig,
  TopUpSettlementConfig,
  TopUpTransaction,
} from '../types/topUp';

export async function fetchTopUpConfig(): Promise<TopUpPublicConfig> {
  const res = await fetch('/api/topup/config', { cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.config) {
    throw new Error(data?.error || 'Could not load Top Up packages.');
  }
  return data.config as TopUpPublicConfig;
}

export async function fetchTopUpHistory(): Promise<{
  transactions: TopUpTransaction[];
  account: any | null;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/history', { headers, cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not load Top Up history.');
  }
  return {
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    account: data.account || null,
  };
}

export async function initiateTopUpCheckout(params: {
  packageId: string;
  paymentMethod: TopUpPaymentMethod;
  guardianConfirmed: boolean;
  returnUrl?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  gatewayConfigured?: boolean;
  transaction?: TopUpTransaction;
  checkoutUrl?: string;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/initiate', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    return {
      ok: false,
      error: data?.error || 'Could not start checkout. Please try again.',
      gatewayConfigured: data?.gatewayConfigured,
      transaction: data?.transaction,
    };
  }
  return {
    ok: true,
    transaction: data.transaction,
    checkoutUrl: data.checkoutUrl,
  };
}

export async function verifyTopUpTransaction(reference: string): Promise<{
  ok: boolean;
  alreadyProcessed?: boolean;
  error?: string;
  transaction?: TopUpTransaction;
  account?: any;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ reference }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    return {
      ok: false,
      error: data?.error || 'Payment verification failed.',
      transaction: data?.transaction,
    };
  }
  return {
    ok: true,
    alreadyProcessed: Boolean(data.alreadyProcessed),
    transaction: data.transaction,
    account: data.account,
  };
}

export async function cancelTopUpTransaction(reference: string): Promise<{
  ok: boolean;
  error?: string;
  transaction?: TopUpTransaction;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/cancel', {
    method: 'POST',
    headers,
    body: JSON.stringify({ reference }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.error || 'Could not cancel transaction.' };
  }
  return { ok: true, transaction: data.transaction };
}

// ==================== OWNER-ONLY ADMIN HELPERS ====================

export async function fetchTopUpAdminOverview(params?: {
  search?: string;
  status?: string;
}): Promise<TopUpAdminOverview> {
  const headers = await getAuthBearerHeaders();
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  const res = await fetch(`/api/topup/admin/overview?${qs.toString()}`, {
    headers,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.overview) {
    throw new Error(data?.error || 'Unauthorized or unable to load Top Up admin panel.');
  }
  return data.overview as TopUpAdminOverview;
}

export async function toggleTopUpSystem(enabled: boolean, reason?: string): Promise<boolean> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/admin/toggle', {
    method: 'POST',
    headers,
    body: JSON.stringify({ enabled, reason }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to update Top Up availability.');
  }
  return Boolean(data.topUpEnabled);
}

export async function updateTopUpPackage(
  packageId: string,
  updates: Partial<Pick<TopUpPackage, 'label' | 'realPriceNGN' | 'virtualCashNGN' | 'bonusCashNGN' | 'badge' | 'enabled'>>
): Promise<TopUpPackage> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch(`/api/topup/admin/packages/${encodeURIComponent(packageId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.package) {
    throw new Error(data?.error || 'Failed to save package.');
  }
  return data.package as TopUpPackage;
}

export async function updateTopUpSettlement(
  updates: Partial<Pick<TopUpSettlementConfig, 'bankName' | 'accountNumber' | 'accountName' | 'ownershipVerified'>>
): Promise<TopUpSettlementConfig> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/topup/admin/settlement', {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.settlement) {
    throw new Error(data?.error || 'Failed to update settlement settings.');
  }
  return data.settlement as TopUpSettlementConfig;
}

export async function adminVerifyTopUpTransaction(reference: string): Promise<{
  ok: boolean;
  error?: string;
  transaction?: TopUpTransaction;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch(`/api/topup/admin/transactions/${encodeURIComponent(reference)}/verify`, {
    method: 'POST',
    headers,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.error || 'Verification failed.', transaction: data?.transaction };
  }
  return { ok: true, transaction: data.transaction };
}

export async function adminRefundTopUpTransaction(reference: string, reason: string): Promise<{
  ok: boolean;
  error?: string;
  transaction?: TopUpTransaction;
}> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch(`/api/topup/admin/transactions/${encodeURIComponent(reference)}/refund`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ reason }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.error || 'Refund failed.' };
  }
  return { ok: true, transaction: data.transaction };
}
