/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Server-Side Real-Money Top Up Engine for Naija Life.
 *
 * Security & Integrity Guarantees:
 * - Zero raw card numbers, CVV codes, or card PINs ever enter or leave this server.
 * - Secret gateway credentials live strictly in server-side process.env.
 * - Frontend cannot supply package prices, rewards, statuses, or fake confirmations.
 * - Webhook payloads are verified cryptographically (HMAC-SHA512 for Paystack,
 *   constant-time verif-hash for Flutterwave) before processing.
 * - Every credit executes idempotently through EconomyEngine using BigInt minor units.
 * - Amount, currency ('NGN'), and reference are strictly matched against server records.
 * - Live payments remain blocked until settlement destination ownership is explicitly
 *   verified and live gateway keys are configured.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  TopUpAuditEntry,
  TopUpGatewayMode,
  TopUpPackage,
  TopUpPaymentMethod,
  TopUpProvider,
  TopUpPublicConfig,
  TopUpReconciliationError,
  TopUpSettlementConfig,
  TopUpStatus,
  TopUpTransaction,
  TopUpVirtualAccountInfo,
} from '../types/topUp.ts';
import { majorToMinor, minorToMajorNumber, parseMinorString } from '../utils/bigMoney.ts';
import type { EconomyEngine } from './economyEngine.ts';
import { realtimeHub } from './realtimeHub.ts';

interface TopUpStoreState {
  topUpEnabled: boolean;
  packages: TopUpPackage[];
  settlement: TopUpSettlementConfig;
  transactionsByRef: Record<string, TopUpTransaction>;
  creditedReferences: Record<string, { receiptId: string; creditedAt: string; uid: string; amountNGN: number }>;
  processedWebhookEventIds: Record<string, string>;
  reconciliationErrors: TopUpReconciliationError[];
  auditLogs: TopUpAuditEntry[];
}

export interface TopUpGatewayEnv {
  providerOverride?: string;
  paystackSecretKey?: string;
  paystackPublicKey?: string;
  flutterwaveSecretKey?: string;
  flutterwaveWebhookHash?: string;
  sandboxModeEnv?: string;
  settlementBank?: string;
  settlementAccountNumber?: string;
  settlementAccountName?: string;
  settlementVerifiedEnv?: string;
  fetchImpl?: typeof fetch;
}

const DEFAULT_PACKAGES: TopUpPackage[] = [
  {
    id: 'pkg_1000',
    label: 'Starter Bundle',
    realPriceNGN: 1000,
    virtualCashNGN: 100000,
    bonusCashNGN: 0,
    totalVirtualCashNGN: 100000,
    enabled: true,
    sortOrder: 1,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'pkg_2000',
    label: 'Hustler Pack',
    realPriceNGN: 2000,
    virtualCashNGN: 200000,
    bonusCashNGN: 20000,
    totalVirtualCashNGN: 220000,
    badge: '+10% Bonus',
    enabled: true,
    sortOrder: 2,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'pkg_5000',
    label: 'City Builder Pack',
    realPriceNGN: 5000,
    virtualCashNGN: 500000,
    bonusCashNGN: 100000,
    totalVirtualCashNGN: 600000,
    badge: 'Popular · +20%',
    enabled: true,
    sortOrder: 3,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'pkg_10000',
    label: 'Executive Pack',
    realPriceNGN: 10000,
    virtualCashNGN: 1000000,
    bonusCashNGN: 300000,
    totalVirtualCashNGN: 1300000,
    badge: '+30% Bonus',
    enabled: true,
    sortOrder: 4,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'pkg_20000',
    label: 'Tycoon Vault',
    realPriceNGN: 20000,
    virtualCashNGN: 2000000,
    bonusCashNGN: 800000,
    totalVirtualCashNGN: 2800000,
    badge: 'Best Value · +40%',
    enabled: true,
    sortOrder: 5,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'pkg_50000',
    label: 'Chairman Reserve',
    realPriceNGN: 50000,
    virtualCashNGN: 5000000,
    bonusCashNGN: 2500000,
    totalVirtualCashNGN: 7500000,
    badge: '+50% Bonus',
    enabled: true,
    sortOrder: 6,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
];

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function maskAccountNumber(acct: string): string {
  const clean = String(acct || '').replace(/\D/g, '');
  if (clean.length < 4) return '••••';
  return `${'•'.repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

function sanitizeReturnUrl(rawUrl: unknown, fallbackOrigin: string): string {
  const base = fallbackOrigin || 'http://localhost:3000';
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return base;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return base;
    const baseParsed = new URL(base);
    if (parsed.origin !== baseParsed.origin) return base;
    parsed.searchParams.delete('topup_ref');
    parsed.searchParams.delete('reference');
    parsed.searchParams.delete('trxref');
    parsed.searchParams.delete('tx_ref');
    parsed.searchParams.delete('status');
    return parsed.toString();
  } catch {
    return base;
  }
}

export class TopUpEngine {
  private filePath: string;
  private economy: EconomyEngine;
  private env: TopUpGatewayEnv;
  public store: TopUpStoreState;

  constructor(dbDir: string, economy: EconomyEngine, envOverride?: TopUpGatewayEnv) {
    this.filePath = path.resolve(dbDir, 'topup_state.json');
    this.economy = economy;
    this.env = envOverride || {};
    this.store = this.load();
  }

  private stripQuotes(value: string): string {
    const trimmed = value.trim();
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'")))
    ) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  }

  private isValidPaystackSecret(key: string): boolean {
    return (key.startsWith('sk_test_') || key.startsWith('sk_live_')) && key.length >= 16;
  }

  private isValidPaystackPublic(key: string): boolean {
    return (key.startsWith('pk_test_') || key.startsWith('pk_live_')) && key.length >= 16;
  }

  private isValidFlutterwaveSecret(key: string): boolean {
    return (key.startsWith('FLWSECK_TEST') || key.startsWith('FLWSECK-')) && key.length >= 16;
  }

  private getConfigEnv() {
    const providerOverride = this.stripQuotes(this.env.providerOverride ?? process.env.TOPUP_PAYMENT_PROVIDER ?? '').toLowerCase();
    const paystackSecretKey = this.stripQuotes(this.env.paystackSecretKey ?? process.env.PAYSTACK_SECRET_KEY ?? '');
    const paystackPublicKeyRaw = this.stripQuotes(this.env.paystackPublicKey ?? process.env.PAYSTACK_PUBLIC_KEY ?? '');
    const flutterwaveSecretKey = this.stripQuotes(this.env.flutterwaveSecretKey ?? process.env.FLUTTERWAVE_SECRET_KEY ?? '');
    const flutterwaveWebhookHash = this.stripQuotes(this.env.flutterwaveWebhookHash ?? process.env.FLUTTERWAVE_WEBHOOK_HASH ?? '');
    const sandboxModeEnv = this.stripQuotes(this.env.sandboxModeEnv ?? process.env.TOPUP_SANDBOX_MODE ?? '').toLowerCase();
    const fetchImpl = this.env.fetchImpl || globalThis.fetch;

    let provider: TopUpProvider = 'paystack';
    if (providerOverride === 'flutterwave') provider = 'flutterwave';
    else if (providerOverride === 'paystack') provider = 'paystack';
    else if (!paystackSecretKey && flutterwaveSecretKey) provider = 'flutterwave';

    const activeSecret = provider === 'paystack' ? paystackSecretKey : flutterwaveSecretKey;
    const hasSecretValue = activeSecret.length > 0;
    const keyFormatValid =
      provider === 'paystack'
        ? this.isValidPaystackSecret(activeSecret)
        : this.isValidFlutterwaveSecret(activeSecret);

    const keyFormatError =
      hasSecretValue && !keyFormatValid
        ? provider === 'paystack'
          ? 'Invalid PAYSTACK_SECRET_KEY format. Copy your real Secret Key starting with sk_test_... (test mode) or sk_live_... (live mode) from Paystack Dashboard → Settings → API Keys & Webhooks, then save it in Settings → Secrets and restart.'
          : 'Invalid FLUTTERWAVE_SECRET_KEY format. Copy your real Secret Key starting with FLWSECK_TEST-... (test mode) or FLWSECK-... (live mode) from Flutterwave Dashboard → Settings → API Keys, then save it in Settings → Secrets and restart.'
        : undefined;

    const gatewayConfigured = hasSecretValue && keyFormatValid;
    const isTestKey =
      provider === 'paystack'
        ? activeSecret.startsWith('sk_test_')
        : activeSecret.startsWith('FLWSECK_TEST');

    let gatewayMode: TopUpGatewayMode = 'unconfigured';
    if (gatewayConfigured) {
      gatewayMode = sandboxModeEnv === 'true' || isTestKey ? 'sandbox' : 'live';
    }

    const paystackPublicKey = this.isValidPaystackPublic(paystackPublicKeyRaw)
      ? paystackPublicKeyRaw
      : '';

    return {
      provider,
      paystackSecretKey,
      paystackPublicKey,
      flutterwaveSecretKey,
      flutterwaveWebhookHash,
      gatewayConfigured,
      keyFormatError,
      gatewayMode,
      fetchImpl,
    };
  }

  private load(): TopUpStoreState {
    const defaultSettlement: TopUpSettlementConfig = {
      bankName: (this.env.settlementBank ?? process.env.TOPUP_SETTLEMENT_BANK ?? 'OPay').trim() || 'OPay',
      accountNumber:
        (this.env.settlementAccountNumber ?? process.env.TOPUP_SETTLEMENT_ACCOUNT_NUMBER ?? '8082961817').trim() ||
        '8082961817',
      accountName: (this.env.settlementAccountName ?? process.env.TOPUP_SETTLEMENT_ACCOUNT_NAME ?? '').trim(),
      ownershipVerified:
        (this.env.settlementVerifiedEnv ?? process.env.TOPUP_SETTLEMENT_VERIFIED ?? '').trim().toLowerCase() === 'true',
    };

    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        const pkgs: TopUpPackage[] =
          Array.isArray(parsed.packages) && parsed.packages.length > 0
            ? parsed.packages.map((p: TopUpPackage, idx: number) => ({
                ...p,
                realPriceNGN: Math.max(100, Math.round(Number(p.realPriceNGN) || 1000)),
                virtualCashNGN: Math.max(1, Math.round(Number(p.virtualCashNGN) || 1)),
                bonusCashNGN: Math.max(0, Math.round(Number(p.bonusCashNGN) || 0)),
                totalVirtualCashNGN:
                  Math.max(1, Math.round(Number(p.virtualCashNGN) || 1)) +
                  Math.max(0, Math.round(Number(p.bonusCashNGN) || 0)),
                enabled: Boolean(p.enabled),
                sortOrder: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : idx + 1,
              }))
            : DEFAULT_PACKAGES.map((p) => ({ ...p }));

        return {
          topUpEnabled: parsed.topUpEnabled !== false,
          packages: pkgs.sort((a, b) => a.sortOrder - b.sortOrder),
          settlement: {
            bankName: parsed.settlement?.bankName || defaultSettlement.bankName,
            accountNumber: parsed.settlement?.accountNumber || defaultSettlement.accountNumber,
            accountName: parsed.settlement?.accountName ?? defaultSettlement.accountName,
            ownershipVerified: Boolean(parsed.settlement?.ownershipVerified ?? defaultSettlement.ownershipVerified),
            verifiedAt: parsed.settlement?.verifiedAt,
            verifiedBy: parsed.settlement?.verifiedBy,
          },
          transactionsByRef: parsed.transactionsByRef || {},
          creditedReferences: parsed.creditedReferences || {},
          processedWebhookEventIds: parsed.processedWebhookEventIds || {},
          reconciliationErrors: Array.isArray(parsed.reconciliationErrors) ? parsed.reconciliationErrors : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        };
      }
    } catch (err) {
      console.error('Error loading topup_state.json:', err);
    }

    return {
      topUpEnabled: true,
      packages: DEFAULT_PACKAGES.map((p) => ({ ...p })),
      settlement: defaultSettlement,
      transactionsByRef: {},
      creditedReferences: {},
      processedWebhookEventIds: {},
      reconciliationErrors: [],
      auditLogs: [],
    };
  }

  public save(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const webhookKeys = Object.keys(this.store.processedWebhookEventIds);
      if (webhookKeys.length > 5000) {
        for (const k of webhookKeys.slice(0, webhookKeys.length - 3000)) {
          delete this.store.processedWebhookEventIds[k];
        }
      }
      if (this.store.reconciliationErrors.length > 500) {
        this.store.reconciliationErrors = this.store.reconciliationErrors.slice(0, 500);
      }
      if (this.store.auditLogs.length > 1000) {
        this.store.auditLogs = this.store.auditLogs.slice(0, 1000);
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('Error saving topup_state.json:', err);
    }
  }

  public isLivePaymentAllowed(): boolean {
    const cfg = this.getConfigEnv();
    return cfg.gatewayMode === 'live' && this.store.settlement.ownershipVerified === true;
  }

  public getPublicConfig(): TopUpPublicConfig {
    const cfg = this.getConfigEnv();
    const liveAllowed = cfg.gatewayMode === 'live' && this.store.settlement.ownershipVerified;
    return {
      topUpEnabled: this.store.topUpEnabled,
      provider: cfg.provider,
      gatewayConfigured: cfg.gatewayConfigured,
      gatewayMode: cfg.gatewayMode,
      livePaymentsAllowed: liveAllowed,
      sandboxNotice:
        cfg.keyFormatError
          ? cfg.keyFormatError
          : cfg.gatewayMode === 'sandbox'
          ? 'Test/Sandbox Mode Active — no real money is charged.'
          : cfg.gatewayMode === 'unconfigured'
          ? 'Payment gateway is not connected yet. Add a valid Paystack (sk_test_...) or Flutterwave (FLWSECK_TEST-...) secret key in Settings → Secrets to enable checkout.'
          : liveAllowed
          ? 'Live Verified Checkout — real Nigerian Naira (₦) charges apply.'
          : 'Live payments are paused until the settlement destination is verified in Owner Settings.',
      supportedMethods: ['card', 'bank_transfer'],
      paystackPublicKey: cfg.paystackPublicKey || undefined,
      packages: this.store.packages.filter((p) => p.enabled).sort((a, b) => a.sortOrder - b.sortOrder),
      settlementSummary: {
        bankName: this.store.settlement.bankName,
        accountNumberMasked: maskAccountNumber(this.store.settlement.accountNumber),
        ownershipVerified: this.store.settlement.ownershipVerified,
      },
      supportNote:
        'Virtual cash is credited automatically only after payment verification by the payment provider. Never share your card PIN or CVV.',
    };
  }

  public getPlayerTransactions(uid: string): TopUpTransaction[] {
    return Object.values(this.store.transactionsByRef)
      .filter((tx) => tx.uid === uid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  }

  public getTransactionByReference(reference: string): TopUpTransaction | undefined {
    const clean = String(reference || '').trim();
    return clean ? this.store.transactionsByRef[clean] : undefined;
  }

  private generateReference(): string {
    return `NLTP_${Date.now()}_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  }

  private appendReconciliationError(err: Omit<TopUpReconciliationError, 'id' | 'createdAt'>): void {
    this.store.reconciliationErrors.unshift({
      id: `rec_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      ...err,
    });
  }

  private appendAudit(entry: Omit<TopUpAuditEntry, 'id' | 'createdAt'>): void {
    this.store.auditLogs.unshift({
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      ...entry,
    });
  }

  public async initiateCheckout(params: {
    uid: string;
    username: string;
    email?: string;
    packageId: string;
    paymentMethod: TopUpPaymentMethod;
    guardianConfirmed: boolean;
    returnUrl?: string;
    fallbackOrigin: string;
  }): Promise<{
    ok: boolean;
    status?: number;
    error?: string;
    gatewayConfigured?: boolean;
    transaction?: TopUpTransaction;
    checkoutUrl?: string;
  }> {
    if (!this.store.topUpEnabled) {
      return { ok: false, status: 503, error: 'Top Up is temporarily disabled by the administrator.' };
    }

    if (params.guardianConfirmed !== true) {
      return {
        ok: false,
        status: 400,
        error: 'Please confirm that you are 18+ or have parent/guardian permission for real-money purchases.',
      };
    }

    const method: TopUpPaymentMethod = params.paymentMethod === 'bank_transfer' ? 'bank_transfer' : 'card';
    const pkg = this.store.packages.find((p) => p.id === String(params.packageId || '').trim());
    if (!pkg || !pkg.enabled) {
      return { ok: false, status: 404, error: 'Selected top-up package is unavailable.' };
    }

    const cfg = this.getConfigEnv();
    if (!cfg.gatewayConfigured) {
      return {
        ok: false,
        status: 503,
        gatewayConfigured: false,
        error:
          cfg.keyFormatError ||
          'Real-money payment gateway is not yet configured on this server. Add a valid PAYSTACK_SECRET_KEY (sk_test_...) or FLUTTERWAVE_SECRET_KEY (FLWSECK_TEST-...) in Settings → Secrets.',
      };
    }

    if (cfg.gatewayMode === 'live' && !this.store.settlement.ownershipVerified) {
      return {
        ok: false,
        status: 503,
        gatewayConfigured: true,
        error:
          'Live payments are blocked until the configured settlement bank account is verified and authorized in Owner Settings.',
      };
    }

    const playerEmail = (params.email || '').trim();
    if (!playerEmail || !playerEmail.includes('@')) {
      return { ok: false, status: 400, error: 'A verified email address is required for payment receipts.' };
    }

    const reference = this.generateReference();
    const cleanReturnBase = sanitizeReturnUrl(params.returnUrl, params.fallbackOrigin);
    const callbackUrlObj = new URL(cleanReturnBase);
    callbackUrlObj.searchParams.set('topup_ref', reference);
    const callbackUrl = callbackUrlObj.toString();

    const nowIso = new Date().toISOString();
    const tx: TopUpTransaction = {
      id: `tx_${crypto.randomBytes(8).toString('hex')}`,
      reference,
      uid: params.uid,
      username: params.username,
      usernameLower: params.username.toLowerCase(),
      email: playerEmail,
      packageId: pkg.id,
      packageLabel: pkg.label,
      realPriceNGN: pkg.realPriceNGN,
      virtualCashNGN: pkg.virtualCashNGN,
      bonusCashNGN: pkg.bonusCashNGN,
      totalVirtualCashNGN: pkg.totalVirtualCashNGN,
      currency: 'NGN',
      paymentMethod: method,
      provider: cfg.provider,
      gatewayMode: cfg.gatewayMode === 'live' ? 'live' : 'sandbox',
      status: 'pending',
      guardianConfirmed: true,
      credited: false,
      webhookEvents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      if (cfg.provider === 'paystack') {
        const res = await cfg.fetchImpl('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.paystackSecretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: playerEmail,
            amount: Math.round(pkg.realPriceNGN * 100), // Paystack expects kobo
            currency: 'NGN',
            reference,
            callback_url: callbackUrl,
            channels: method === 'card' ? ['card'] : ['bank_transfer'],
            metadata: {
              uid: params.uid,
              username: params.username,
              packageId: pkg.id,
              packageLabel: pkg.label,
              virtualCashNGN: pkg.virtualCashNGN,
              bonusCashNGN: pkg.bonusCashNGN,
              totalVirtualCashNGN: pkg.totalVirtualCashNGN,
              paymentMethod: method,
              app: 'naija_life',
            },
          }),
        });
        const data: any = await res.json().catch(() => null);
        if (!res.ok || !data?.status || !data?.data?.authorization_url) {
          const rawMsg = String(data?.message || `Paystack checkout initialization failed (HTTP ${res.status}).`);
          tx.status = 'failed';
          tx.failureReason =
            res.status === 401 || rawMsg.toLowerCase().includes('invalid key')
              ? 'Paystack rejected your API key ("Invalid key"). Copy the active Secret Key (sk_test_... or sk_live_...) from Paystack Dashboard → Settings → API Keys & Webhooks into PAYSTACK_SECRET_KEY in Settings → Secrets.'
              : rawMsg;
          tx.updatedAt = new Date().toISOString();
          this.store.transactionsByRef[reference] = tx;
          this.save();
          return { ok: false, status: 502, error: tx.failureReason, transaction: tx };
        }
        tx.checkoutUrl = String(data.data.authorization_url);
        tx.providerTransactionId = data.data.access_code ? String(data.data.access_code) : undefined;
      } else {
        const res = await cfg.fetchImpl('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.flutterwaveSecretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: reference,
            amount: pkg.realPriceNGN,
            currency: 'NGN',
            redirect_url: callbackUrl,
            payment_options: method === 'card' ? 'card' : 'banktransfer',
            customer: {
              email: playerEmail,
              name: params.username,
            },
            customizations: {
              title: 'Naija Life Top Up',
              description: `${pkg.label} — ₦${pkg.totalVirtualCashNGN.toLocaleString()} virtual game cash`,
            },
            meta: {
              uid: params.uid,
              username: params.username,
              packageId: pkg.id,
              totalVirtualCashNGN: pkg.totalVirtualCashNGN,
              paymentMethod: method,
              app: 'naija_life',
            },
          }),
        });
        const data: any = await res.json().catch(() => null);
        if (!res.ok || data?.status !== 'success' || !data?.data?.link) {
          const rawMsg = String(data?.message || `Flutterwave checkout initialization failed (HTTP ${res.status}).`);
          tx.status = 'failed';
          tx.failureReason =
            res.status === 401 || rawMsg.toLowerCase().includes('invalid')
              ? 'Flutterwave rejected your API key. Copy the active Secret Key (FLWSECK_TEST-... or FLWSECK-...) from Flutterwave Dashboard → Settings → API Keys into FLUTTERWAVE_SECRET_KEY in Settings → Secrets.'
              : rawMsg;
          tx.updatedAt = new Date().toISOString();
          this.store.transactionsByRef[reference] = tx;
          this.save();
          return { ok: false, status: 502, error: tx.failureReason, transaction: tx };
        }
        tx.checkoutUrl = String(data.data.link);
      }
    } catch (err: any) {
      tx.status = 'failed';
      tx.failureReason = err?.message || 'Unable to reach payment gateway.';
      tx.updatedAt = new Date().toISOString();
      this.store.transactionsByRef[reference] = tx;
      this.save();
      return { ok: false, status: 502, error: 'Payment gateway is temporarily unreachable. Please try again.', transaction: tx };
    }

    this.store.transactionsByRef[reference] = tx;
    this.save();

    return {
      ok: true,
      gatewayConfigured: true,
      transaction: tx,
      checkoutUrl: tx.checkoutUrl,
    };
  }

  /**
   * Idempotently credits the exact server-side package reward into EconomyEngine
   * after independent verification confirms reference, currency ('NGN'), and amount.
   */
  public applyVerifiedPayment(params: {
    reference: string;
    provider: TopUpProvider;
    verifiedStatus: TopUpStatus;
    receivedAmountNGN: number;
    receivedCurrency: string;
    providerTransactionId?: string;
    providerRawStatus?: string;
    virtualAccount?: TopUpVirtualAccountInfo;
    failureReason?: string;
    eventId?: string;
    eventType?: string;
  }): {
    ok: boolean;
    alreadyProcessed?: boolean;
    error?: string;
    transaction?: TopUpTransaction;
    account?: any;
  } {
    const cleanRef = String(params.reference || '').trim();
    const tx = this.store.transactionsByRef[cleanRef];
    if (!tx) {
      this.appendReconciliationError({
        reference: cleanRef || 'UNKNOWN',
        provider: params.provider,
        reason: 'Received payment verification for unknown transaction reference.',
        receivedAmountNGN: params.receivedAmountNGN,
        receivedCurrency: params.receivedCurrency,
      });
      this.save();
      return { ok: false, error: 'Transaction reference not found.' };
    }

    if (params.eventId) {
      if (this.store.processedWebhookEventIds[params.eventId]) {
        return { ok: true, alreadyProcessed: true, transaction: tx };
      }
    }

    if (params.providerTransactionId) {
      tx.providerTransactionId = params.providerTransactionId;
    }
    if (params.providerRawStatus) {
      tx.providerStatus = params.providerRawStatus;
    }
    if (params.virtualAccount) {
      tx.virtualAccount = params.virtualAccount;
    }

    // Handle refund/reversal events safely even if already credited
    if (params.verifiedStatus === 'refunded') {
      const refundRes = this.processRefundInternal({
        reference: cleanRef,
        reason: params.failureReason || 'Payment refunded/reversed by payment provider.',
        actorUid: 'system_webhook',
        actorUsername: `${params.provider}_webhook`,
        actorEmail: 'webhook@system',
      });
      if (params.eventId) {
        this.store.processedWebhookEventIds[params.eventId] = new Date().toISOString();
      }
      tx.webhookEvents.unshift({
        eventId: params.eventId || `evt_${Date.now()}`,
        eventType: params.eventType || 'refund',
        receivedAt: new Date().toISOString(),
        verified: true,
        outcome: refundRes.ok ? 'refunded' : refundRes.error || 'refund_failed',
      });
      tx.webhookEvents = tx.webhookEvents.slice(0, 25);
      this.save();
      return refundRes;
    }

    // Already credited — never credit twice!
    if (tx.credited || this.store.creditedReferences[cleanRef]) {
      if (params.eventId) {
        this.store.processedWebhookEventIds[params.eventId] = new Date().toISOString();
        tx.webhookEvents.unshift({
          eventId: params.eventId,
          eventType: params.eventType || 'duplicate_success',
          receivedAt: new Date().toISOString(),
          verified: true,
          outcome: 'duplicate_ignored',
        });
        tx.webhookEvents = tx.webhookEvents.slice(0, 25);
        this.save();
      }
      return { ok: true, alreadyProcessed: true, transaction: tx, account: this.economy.store.accountsByUid[tx.uid] };
    }

    if (params.verifiedStatus === 'failed' || params.verifiedStatus === 'cancelled') {
      // Do not downgrade a refunded or successful transaction
      if (tx.status !== 'successful' && tx.status !== 'refunded') {
        tx.status = params.verifiedStatus;
        tx.failureReason =
          params.failureReason ||
          (params.verifiedStatus === 'cancelled'
            ? 'Checkout was cancelled before payment completed.'
            : 'Payment was declined or failed at checkout.');
        tx.updatedAt = new Date().toISOString();
      }
      if (params.eventId) {
        this.store.processedWebhookEventIds[params.eventId] = new Date().toISOString();
        tx.webhookEvents.unshift({
          eventId: params.eventId,
          eventType: params.eventType || params.verifiedStatus,
          receivedAt: new Date().toISOString(),
          verified: true,
          outcome: tx.status,
        });
        tx.webhookEvents = tx.webhookEvents.slice(0, 25);
      }
      this.save();
      return { ok: true, transaction: tx };
    }

    if (params.verifiedStatus === 'pending') {
      tx.updatedAt = new Date().toISOString();
      if (params.eventId) {
        this.store.processedWebhookEventIds[params.eventId] = new Date().toISOString();
      }
      this.save();
      return { ok: true, transaction: tx };
    }

    // Strict verification for 'successful': currency AND exact amount must match!
    const recvCurrency = String(params.receivedCurrency || '').toUpperCase().trim();
    if (recvCurrency !== 'NGN') {
      const msg = `Currency mismatch: expected NGN, received ${recvCurrency || 'EMPTY'}.`;
      tx.reconciliationError = msg;
      tx.updatedAt = new Date().toISOString();
      this.appendReconciliationError({
        reference: cleanRef,
        provider: params.provider,
        reason: msg,
        expectedCurrency: 'NGN',
        receivedCurrency: recvCurrency,
        expectedAmountNGN: tx.realPriceNGN,
        receivedAmountNGN: params.receivedAmountNGN,
      });
      this.save();
      return { ok: false, error: msg, transaction: tx };
    }

    const expectedAmount = Math.round(tx.realPriceNGN * 100); // kobo comparison
    const receivedAmountKobo = Math.round(Number(params.receivedAmountNGN) * 100);
    if (!Number.isFinite(receivedAmountKobo) || receivedAmountKobo !== expectedAmount) {
      const msg = `Amount mismatch: expected ₦${tx.realPriceNGN.toLocaleString()}, received ₦${Number(params.receivedAmountNGN || 0).toLocaleString()}.`;
      tx.reconciliationError = msg;
      tx.updatedAt = new Date().toISOString();
      this.appendReconciliationError({
        reference: cleanRef,
        provider: params.provider,
        reason: msg,
        expectedCurrency: 'NGN',
        receivedCurrency: recvCurrency,
        expectedAmountNGN: tx.realPriceNGN,
        receivedAmountNGN: params.receivedAmountNGN,
      });
      this.save();
      return { ok: false, error: msg, transaction: tx };
    }

    // Ensure player account exists in EconomyEngine before crediting
    const existingAcc = this.economy.store.accountsByUid[tx.uid];
    if (!existingAcc) {
      const msg = `Player account ${tx.uid} (@${tx.username}) not found in economy ledger during credit.`;
      tx.reconciliationError = msg;
      tx.updatedAt = new Date().toISOString();
      this.appendReconciliationError({
        reference: cleanRef,
        provider: params.provider,
        reason: msg,
        expectedAmountNGN: tx.realPriceNGN,
        receivedAmountNGN: params.receivedAmountNGN,
      });
      this.save();
      return { ok: false, error: msg, transaction: tx };
    }

    const virtualMinor = majorToMinor(tx.totalVirtualCashNGN);
    const creditRes = this.economy.creditMinor({
      uid: tx.uid,
      currency: 'NGN',
      amountMinor: virtualMinor,
      title: `Top Up: ${tx.packageLabel} (Ref: ${tx.reference})`,
      category: 'topup',
      recipientOrSender: `Naija Life Top Up (${tx.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Debit Card'})`,
      requestId: `topup_credit_${tx.reference}`,
      persist: true,
    });

    if (!creditRes.ok) {
      tx.reconciliationError = creditRes.error || 'Failed to credit economy ledger.';
      tx.updatedAt = new Date().toISOString();
      this.appendReconciliationError({
        reference: cleanRef,
        provider: params.provider,
        reason: tx.reconciliationError,
      });
      this.save();
      return { ok: false, error: tx.reconciliationError, transaction: tx };
    }

    const nowIso = new Date().toISOString();
    tx.status = 'successful';
    tx.credited = true;
    tx.creditedAt = nowIso;
    const creditReceiptId = creditRes.receipt?.id || `topup_${tx.reference}`;
    tx.creditReceiptId = creditReceiptId;
    tx.creditedAmountMinor = virtualMinor.toString();
    tx.reconciliationError = undefined;
    tx.failureReason = undefined;
    tx.updatedAt = nowIso;

    this.store.creditedReferences[cleanRef] = {
      receiptId: creditReceiptId,
      creditedAt: nowIso,
      uid: tx.uid,
      amountNGN: tx.totalVirtualCashNGN,
    };

    if (params.eventId) {
      this.store.processedWebhookEventIds[params.eventId] = nowIso;
      tx.webhookEvents.unshift({
        eventId: params.eventId,
        eventType: params.eventType || 'charge.success',
        receivedAt: nowIso,
        verified: true,
        outcome: 'credited',
      });
      tx.webhookEvents = tx.webhookEvents.slice(0, 25);
    }

    // Push live balance + top-up notification to the player's connected session
    if (existingAcc.usernameLower) {
      realtimeHub.sendToUser(existingAcc.usernameLower, {
        type: 'topup:credited',
        reference: tx.reference,
        packageLabel: tx.packageLabel,
        realPriceNGN: tx.realPriceNGN,
        totalVirtualCashNGN: tx.totalVirtualCashNGN,
        ngnKobo: creditRes.account?.ngnKobo,
        cadCents: creditRes.account?.cadCents,
        receipt: creditRes.receipt,
      });
    }

    this.save();
    return {
      ok: true,
      alreadyProcessed: Boolean(creditRes.duplicate),
      transaction: tx,
      account: creditRes.account,
    };
  }

  /**
   * Independently verifies a transaction reference against the active payment gateway.
   */
  public async verifyTransactionWithProvider(reference: string): Promise<{
    ok: boolean;
    error?: string;
    alreadyProcessed?: boolean;
    transaction?: TopUpTransaction;
    account?: any;
  }> {
    const cleanRef = String(reference || '').trim();
    const tx = this.store.transactionsByRef[cleanRef];
    if (!tx) {
      return { ok: false, error: 'Top Up transaction reference not found.' };
    }

    if (tx.credited) {
      return {
        ok: true,
        alreadyProcessed: true,
        transaction: tx,
        account: this.economy.store.accountsByUid[tx.uid],
      };
    }

    const cfg = this.getConfigEnv();
    if (!cfg.gatewayConfigured) {
      return {
        ok: false,
        error: 'Payment gateway credentials are not configured on the server.',
        transaction: tx,
      };
    }

    try {
      if (tx.provider === 'paystack') {
        const res = await cfg.fetchImpl(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${cfg.paystackSecretKey}`,
            },
          }
        );
        const data: any = await res.json().catch(() => null);
        if (!res.ok || !data?.status || !data?.data) {
          return {
            ok: false,
            error: data?.message || `Unable to verify transaction with Paystack (HTTP ${res.status}).`,
            transaction: tx,
          };
        }
        const d = data.data;
        const pStatus = String(d.status || '').toLowerCase();
        const mappedStatus: TopUpStatus =
          pStatus === 'success'
            ? 'successful'
            : pStatus === 'abandoned'
            ? 'cancelled'
            : pStatus === 'failed'
            ? 'failed'
            : pStatus === 'reversed' || pStatus === 'refunded'
            ? 'refunded'
            : 'pending';

        return this.applyVerifiedPayment({
          reference: String(d.reference || cleanRef),
          provider: 'paystack',
          verifiedStatus: mappedStatus,
          receivedAmountNGN: Number(d.amount || 0) / 100, // Paystack returns kobo
          receivedCurrency: String(d.currency || ''),
          providerTransactionId: d.id ? String(d.id) : undefined,
          providerRawStatus: pStatus,
          failureReason: mappedStatus === 'failed' ? d.gateway_response || 'Payment failed.' : undefined,
          eventType: `verify:${pStatus}`,
        });
      } else {
        const res = await cfg.fetchImpl(
          `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(cleanRef)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${cfg.flutterwaveSecretKey}`,
            },
          }
        );
        const data: any = await res.json().catch(() => null);
        if (!res.ok || data?.status !== 'success' || !data?.data) {
          return {
            ok: false,
            error: data?.message || `Unable to verify transaction with Flutterwave (HTTP ${res.status}).`,
            transaction: tx,
          };
        }
        const d = data.data;
        const pStatus = String(d.status || '').toLowerCase();
        const mappedStatus: TopUpStatus =
          pStatus === 'successful'
            ? 'successful'
            : pStatus === 'cancelled'
            ? 'cancelled'
            : pStatus === 'failed'
            ? 'failed'
            : pStatus === 'refunded'
            ? 'refunded'
            : 'pending';

        return this.applyVerifiedPayment({
          reference: String(d.tx_ref || cleanRef),
          provider: 'flutterwave',
          verifiedStatus: mappedStatus,
          receivedAmountNGN: Number(d.amount || 0),
          receivedCurrency: String(d.currency || ''),
          providerTransactionId: d.id ? String(d.id) : undefined,
          providerRawStatus: pStatus,
          failureReason: mappedStatus === 'failed' ? d.processor_response || 'Payment failed.' : undefined,
          eventType: `verify:${pStatus}`,
        });
      }
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Verification request failed due to a network error.',
        transaction: tx,
      };
    }
  }

  public verifyPaystackWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
    const cfg = this.getConfigEnv();
    if (!cfg.paystackSecretKey || !signatureHeader) return false;
    const expected = crypto
      .createHmac('sha512', cfg.paystackSecretKey)
      .update(rawBody)
      .digest('hex');
    return safeTimingEqual(expected, signatureHeader.trim());
  }

  public verifyFlutterwaveWebhookHash(verifHashHeader: string | undefined): boolean {
    const cfg = this.getConfigEnv();
    if (!cfg.flutterwaveWebhookHash || !verifHashHeader) return false;
    return safeTimingEqual(cfg.flutterwaveWebhookHash, verifHashHeader.trim());
  }

  public handlePaystackWebhookPayload(payload: any): {
    ok: boolean;
    ignored?: boolean;
    error?: string;
    transaction?: TopUpTransaction;
  } {
    const event = String(payload?.event || '').toLowerCase();
    const d = payload?.data;
    if (!d) return { ok: true, ignored: true };

    const reference = String(d.reference || d.transaction_reference || '').trim();
    if (!reference) return { ok: true, ignored: true };

    const eventId = `paystack_${event}_${d.id || reference}`;
    if (event === 'charge.success') {
      return this.applyVerifiedPayment({
        reference,
        provider: 'paystack',
        verifiedStatus: 'successful',
        receivedAmountNGN: Number(d.amount || 0) / 100,
        receivedCurrency: String(d.currency || ''),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: String(d.status || 'success'),
        eventId,
        eventType: event,
      });
    }
    if (event === 'charge.failed') {
      return this.applyVerifiedPayment({
        reference,
        provider: 'paystack',
        verifiedStatus: 'failed',
        receivedAmountNGN: Number(d.amount || 0) / 100,
        receivedCurrency: String(d.currency || 'NGN'),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: 'failed',
        failureReason: d.gateway_response || 'Payment failed.',
        eventId,
        eventType: event,
      });
    }
    if (event === 'refund.processed' || event === 'charge.refund' || event === 'charge.dispute.resolve') {
      return this.applyVerifiedPayment({
        reference,
        provider: 'paystack',
        verifiedStatus: 'refunded',
        receivedAmountNGN: Number(d.amount || 0) / 100,
        receivedCurrency: String(d.currency || 'NGN'),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: event,
        failureReason: d.merchant_note || d.customer_note || `Provider event: ${event}`,
        eventId,
        eventType: event,
      });
    }

    return { ok: true, ignored: true };
  }

  public handleFlutterwaveWebhookPayload(payload: any): {
    ok: boolean;
    ignored?: boolean;
    error?: string;
    transaction?: TopUpTransaction;
  } {
    const event = String(payload?.event || '').toLowerCase();
    const d = payload?.data;
    if (!d) return { ok: true, ignored: true };

    const reference = String(d.tx_ref || '').trim();
    if (!reference) return { ok: true, ignored: true };

    const eventId = `flw_${event}_${d.id || reference}`;
    const status = String(d.status || '').toLowerCase();

    if (event === 'charge.completed' && status === 'successful') {
      return this.applyVerifiedPayment({
        reference,
        provider: 'flutterwave',
        verifiedStatus: 'successful',
        receivedAmountNGN: Number(d.amount || 0),
        receivedCurrency: String(d.currency || ''),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: status,
        eventId,
        eventType: event,
      });
    }
    if (event === 'charge.completed' && status === 'failed') {
      return this.applyVerifiedPayment({
        reference,
        provider: 'flutterwave',
        verifiedStatus: 'failed',
        receivedAmountNGN: Number(d.amount || 0),
        receivedCurrency: String(d.currency || 'NGN'),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: status,
        failureReason: d.processor_response || 'Payment failed.',
        eventId,
        eventType: event,
      });
    }
    if (event.includes('refund')) {
      return this.applyVerifiedPayment({
        reference,
        provider: 'flutterwave',
        verifiedStatus: 'refunded',
        receivedAmountNGN: Number(d.amount || 0),
        receivedCurrency: String(d.currency || 'NGN'),
        providerTransactionId: d.id ? String(d.id) : undefined,
        providerRawStatus: event,
        failureReason: `Provider event: ${event}`,
        eventId,
        eventType: event,
      });
    }

    return { ok: true, ignored: true };
  }

  public markCancelledByPlayer(reference: string, uid: string): { ok: boolean; error?: string; transaction?: TopUpTransaction } {
    const cleanRef = String(reference || '').trim();
    const tx = this.store.transactionsByRef[cleanRef];
    if (!tx) return { ok: false, error: 'Transaction not found.' };
    if (tx.uid !== uid) return { ok: false, error: 'Unauthorized.' };
    if (tx.credited || tx.status === 'successful' || tx.status === 'refunded') {
      return { ok: true, transaction: tx };
    }
    tx.status = 'cancelled';
    tx.failureReason = 'Cancelled by player.';
    tx.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, transaction: tx };
  }

  private processRefundInternal(params: {
    reference: string;
    reason: string;
    actorUid: string;
    actorUsername: string;
    actorEmail: string;
  }): { ok: boolean; error?: string; transaction?: TopUpTransaction; account?: any } {
    const tx = this.store.transactionsByRef[params.reference];
    if (!tx) return { ok: false, error: 'Transaction not found.' };
    if (tx.status === 'refunded') return { ok: true, transaction: tx };

    const cleanReason = String(params.reason || '').trim().slice(0, 300) || 'Refund processed';
    const acc = this.economy.store.accountsByUid[tx.uid];
    let debitedVirtualNGN = 0;
    let shortfallVirtualNGN = 0;

    // Safely reverse virtual cash only from the owning account, never touching unrelated accounts
    if (tx.credited && acc) {
      const targetDebitMinor = majorToMinor(tx.totalVirtualCashNGN);
      const currentMinor = parseMinorString(acc.ngnKobo);
      const actualDebitMinor = currentMinor >= targetDebitMinor ? targetDebitMinor : currentMinor;
      if (actualDebitMinor > 0n) {
        this.economy.debitMinor({
          uid: tx.uid,
          currency: 'NGN',
          amountMinor: actualDebitMinor,
          title: `Top Up Refund Reversal (Ref: ${tx.reference})`,
          category: 'topup_refund',
          recipientOrSender: 'Naija Life Refund Desk',
          requestId: `topup_refund_${tx.reference}`,
          persist: true,
        });
        debitedVirtualNGN = minorToMajorNumber(actualDebitMinor);
      }
      if (actualDebitMinor < targetDebitMinor) {
        shortfallVirtualNGN = minorToMajorNumber(targetDebitMinor - actualDebitMinor);
      }
    }

    const nowIso = new Date().toISOString();
    tx.status = 'refunded';
    tx.refundedAmountNGN = tx.realPriceNGN;
    tx.refundDebitedVirtualNGN = debitedVirtualNGN;
    tx.refundShortfallVirtualNGN = shortfallVirtualNGN;
    tx.refundReason = cleanReason;
    tx.refundedAt = nowIso;
    tx.refundedBy = params.actorUsername;
    tx.updatedAt = nowIso;

    this.appendAudit({
      actorUid: params.actorUid,
      actorUsername: params.actorUsername,
      actorEmail: params.actorEmail,
      action: 'REFUND_TRANSACTION',
      targetReference: tx.reference,
      targetUsername: tx.username,
      reason: cleanReason,
      details: `Refunded ₦${tx.realPriceNGN.toLocaleString()} real NGN. Reversed ₦${debitedVirtualNGN.toLocaleString()} virtual cash (shortfall: ₦${shortfallVirtualNGN.toLocaleString()}).`,
    });

    if (acc?.usernameLower) {
      realtimeHub.sendToUser(acc.usernameLower, {
        type: 'topup:refunded',
        reference: tx.reference,
        debitedVirtualNGN,
        shortfallVirtualNGN,
        reason: cleanReason,
        ngnKobo: acc.ngnKobo,
        cadCents: acc.cadCents,
      });
    }

    this.save();
    return { ok: true, transaction: tx, account: acc };
  }

  // ==================== OWNER ADMINISTRATION ====================

  public getAdminOverview(params?: { search?: string; status?: string }) {
    const cfg = this.getConfigEnv();
    const allTxs = Object.values(this.store.transactionsByRef).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const search = String(params?.search || '').trim().toLowerCase();
    const statusFilter = String(params?.status || 'all').trim().toLowerCase();

    const filteredTxs = allTxs.filter((tx) => {
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (search) {
        return (
          tx.usernameLower.includes(search) ||
          tx.reference.toLowerCase().includes(search) ||
          tx.packageLabel.toLowerCase().includes(search)
        );
      }
      return true;
    });

    let successfulCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let cancelledCount = 0;
    let refundedCount = 0;
    let totalRealRevenueNGN = 0;
    let totalVirtualCashIssuedNGN = 0;
    let totalRefundedRealNGN = 0;

    for (const tx of allTxs) {
      if (tx.status === 'successful') {
        successfulCount++;
        totalRealRevenueNGN += tx.realPriceNGN;
        if (tx.credited) totalVirtualCashIssuedNGN += tx.totalVirtualCashNGN;
      } else if (tx.status === 'pending') {
        pendingCount++;
      } else if (tx.status === 'failed') {
        failedCount++;
      } else if (tx.status === 'cancelled') {
        cancelledCount++;
      } else if (tx.status === 'refunded') {
        refundedCount++;
        totalRefundedRealNGN += tx.refundedAmountNGN ?? tx.realPriceNGN;
      }
    }

    return {
      config: {
        topUpEnabled: this.store.topUpEnabled,
        provider: cfg.provider,
        gatewayConfigured: cfg.gatewayConfigured,
        gatewayMode: cfg.gatewayMode,
        livePaymentsAllowed: cfg.gatewayMode === 'live' && this.store.settlement.ownershipVerified,
        settlement: { ...this.store.settlement },
        packages: [...this.store.packages].sort((a, b) => a.sortOrder - b.sortOrder),
      },
      metrics: {
        totalTransactions: allTxs.length,
        successfulCount,
        pendingCount,
        failedCount,
        cancelledCount,
        refundedCount,
        totalRealRevenueNGN,
        totalVirtualCashIssuedNGN,
        totalRefundedRealNGN,
        reconciliationErrorsCount: this.store.reconciliationErrors.length,
      },
      transactions: filteredTxs.slice(0, 250),
      reconciliationErrors: this.store.reconciliationErrors.slice(0, 100),
      auditLogs: this.store.auditLogs.slice(0, 100),
    };
  }

  public updatePackage(params: {
    packageId: string;
    label?: string;
    realPriceNGN?: number;
    virtualCashNGN?: number;
    bonusCashNGN?: number;
    badge?: string;
    enabled?: boolean;
    actorUid: string;
    actorUsername: string;
    actorEmail: string;
  }): { ok: boolean; error?: string; package?: TopUpPackage } {
    const pkg = this.store.packages.find((p) => p.id === params.packageId);
    if (!pkg) return { ok: false, error: 'Package not found.' };

    const before = `${pkg.label} (₦${pkg.realPriceNGN.toLocaleString()} → ₦${pkg.totalVirtualCashNGN.toLocaleString()}, enabled=${pkg.enabled})`;

    if (typeof params.label === 'string' && params.label.trim().length >= 2) {
      pkg.label = params.label.trim().slice(0, 60);
    }
    if (params.realPriceNGN !== undefined) {
      const price = Math.round(Number(params.realPriceNGN));
      if (!Number.isFinite(price) || price < 100 || price > 50_000_000) {
        return { ok: false, error: 'Real price must be between ₦100 and ₦50,000,000.' };
      }
      pkg.realPriceNGN = price;
    }
    if (params.virtualCashNGN !== undefined) {
      const base = Math.round(Number(params.virtualCashNGN));
      if (!Number.isFinite(base) || base < 1000 || base > 50_000_000_000) {
        return { ok: false, error: 'Virtual cash reward must be at least ₦1,000.' };
      }
      pkg.virtualCashNGN = base;
    }
    if (params.bonusCashNGN !== undefined) {
      const bonus = Math.round(Number(params.bonusCashNGN));
      if (!Number.isFinite(bonus) || bonus < 0 || bonus > 50_000_000_000) {
        return { ok: false, error: 'Bonus cash cannot be negative.' };
      }
      pkg.bonusCashNGN = bonus;
    }
    if (typeof params.badge === 'string') {
      pkg.badge = params.badge.trim().slice(0, 32) || undefined;
    }
    if (typeof params.enabled === 'boolean') {
      pkg.enabled = params.enabled;
    }
    pkg.totalVirtualCashNGN = pkg.virtualCashNGN + pkg.bonusCashNGN;
    pkg.updatedAt = new Date().toISOString();
    pkg.updatedBy = params.actorUsername;

    this.appendAudit({
      actorUid: params.actorUid,
      actorUsername: params.actorUsername,
      actorEmail: params.actorEmail,
      action: 'UPDATE_PACKAGE',
      reason: `Owner updated package ${pkg.id}`,
      details: `${before} ⇒ ${pkg.label} (₦${pkg.realPriceNGN.toLocaleString()} → ₦${pkg.totalVirtualCashNGN.toLocaleString()}, enabled=${pkg.enabled})`,
    });

    this.save();
    return { ok: true, package: pkg };
  }

  public setTopUpEnabled(params: {
    enabled: boolean;
    reason?: string;
    actorUid: string;
    actorUsername: string;
    actorEmail: string;
  }): TopUpStoreState['topUpEnabled'] {
    this.store.topUpEnabled = Boolean(params.enabled);
    this.appendAudit({
      actorUid: params.actorUid,
      actorUsername: params.actorUsername,
      actorEmail: params.actorEmail,
      action: 'TOGGLE_TOPUP',
      reason: params.reason || (this.store.topUpEnabled ? 'Top Up enabled' : 'Top Up temporarily disabled'),
      details: `topUpEnabled set to ${this.store.topUpEnabled}`,
    });
    this.save();
    return this.store.topUpEnabled;
  }

  public updateSettlementConfig(params: {
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
    ownershipVerified?: boolean;
    actorUid: string;
    actorUsername: string;
    actorEmail: string;
  }): { ok: boolean; error?: string; settlement?: TopUpSettlementConfig } {
    if (typeof params.bankName === 'string' && params.bankName.trim()) {
      this.store.settlement.bankName = params.bankName.trim().slice(0, 60);
    }
    if (typeof params.accountNumber === 'string' && params.accountNumber.trim()) {
      const digits = params.accountNumber.replace(/\D/g, '');
      if (digits.length !== 10) {
        return { ok: false, error: 'Nigerian bank account number must be 10 digits.' };
      }
      this.store.settlement.accountNumber = digits;
    }
    if (typeof params.accountName === 'string') {
      this.store.settlement.accountName = params.accountName.trim().slice(0, 100);
    }
    if (typeof params.ownershipVerified === 'boolean') {
      this.store.settlement.ownershipVerified = params.ownershipVerified;
      if (params.ownershipVerified) {
        this.store.settlement.verifiedAt = new Date().toISOString();
        this.store.settlement.verifiedBy = params.actorUsername;
      } else {
        this.store.settlement.verifiedAt = undefined;
        this.store.settlement.verifiedBy = undefined;
      }
    }

    this.appendAudit({
      actorUid: params.actorUid,
      actorUsername: params.actorUsername,
      actorEmail: params.actorEmail,
      action: 'UPDATE_SETTLEMENT',
      reason: 'Owner updated settlement configuration',
      details: `${this.store.settlement.bankName} ${maskAccountNumber(this.store.settlement.accountNumber)} · ownershipVerified=${this.store.settlement.ownershipVerified}`,
    });
    this.save();
    return { ok: true, settlement: { ...this.store.settlement } };
  }

  public adminRefundTransaction(params: {
    reference: string;
    reason: string;
    actorUid: string;
    actorUsername: string;
    actorEmail: string;
  }) {
    if (!params.reason || params.reason.trim().length < 4) {
      return { ok: false, error: 'Please enter a refund reason (at least 4 characters).' };
    }
    return this.processRefundInternal(params);
  }
}
