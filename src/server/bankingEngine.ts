import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CAD_TO_NGN_RATE,
  EconomyEngine,
  majorToMinor,
  minorToMajorNumber,
  parseMinor,
} from './economyEngine';

const BANK_DATA_DIR = path.resolve(process.cwd(), 'server_data');
const BANK_DATA_FILE = path.join(BANK_DATA_DIR, 'banking_state.json');

export interface BankCatalogItem {
  id: 'apex_ng' | 'unity_ng' | 'crown_ng' | 'maple_ca' | 'northern_ca';
  name: string;
  shortCode: string;
  country: 'Nigeria' | 'Canada';
  currency: 'NGN' | 'CAD';
  routingPrefix: string;
  accentColor: string;
  tagline: string;
}

export const BANK_CATALOG: BankCatalogItem[] = [
  {
    id: 'apex_ng',
    name: 'Apex Bank Nigeria',
    shortCode: 'APX',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '011',
    accentColor: '#10b981',
    tagline: 'Primary National Naira Settlement & Corporate Clearing',
  },
  {
    id: 'unity_ng',
    name: 'Unity Trust Bank',
    shortCode: 'UTB',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '033',
    accentColor: '#059669',
    tagline: 'Fast Consumer Transfers & Merchant Treasury Vaults',
  },
  {
    id: 'crown_ng',
    name: 'Crown National Bank',
    shortCode: 'CNB',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '058',
    accentColor: '#0d9488',
    tagline: 'Private Wealth, Diaspora Remittance & Business Banking',
  },
  {
    id: 'maple_ca',
    name: 'Maple Trust Bank',
    shortCode: 'MTB',
    country: 'Canada',
    currency: 'CAD',
    routingPrefix: '804',
    accentColor: '#dc2626',
    tagline: 'Primary Canadian Dollar Chequing, Interac & TFSA Hub',
  },
  {
    id: 'northern_ca',
    name: 'Northern Capital Bank',
    shortCode: 'NCB',
    country: 'Canada',
    currency: 'CAD',
    routingPrefix: '815',
    accentColor: '#e11d48',
    tagline: 'Cross-Border North American FX & Commercial Reserves',
  },
];

export interface BankTxRecord {
  id: string;
  referenceNo: string;
  type: 'debit' | 'credit';
  title: string;
  currency: 'NGN' | 'CAD';
  amountMajor: number;
  counterpartyAccountNumber: string;
  counterpartyBankName: string;
  counterpartyLabel: string;
  fxConvertedFromCurrency?: 'NGN' | 'CAD';
  fxRateApplied?: number;
  note?: string;
  createdAt: string;
}

interface InternalBankAccount {
  accountId: string;
  uid: string;
  ownerUsername: string;
  bankId: BankCatalogItem['id'];
  bankName: string;
  holderName: string;
  accountNumber: string;
  currency: 'NGN' | 'CAD';
  isPrimary: boolean;
  balanceMinor: string; // authoritative for secondary accounts; primary mirrors economyEngine
  status: 'ACTIVE' | 'NEEDS_SETUP' | 'LOCKED';
  credentialsConfigured: boolean;
  passwordHash: string;
  passwordSalt: string;
  pinHash: string;
  pinSalt: string;
  failedAttempts: number;
  lockedUntilMs: number;
  transactions: BankTxRecord[];
  createdAt: string;
}

export interface SanitizedBankAccount {
  accountId: string;
  uid: string;
  ownerUsername: string;
  bankId: BankCatalogItem['id'];
  bankName: string;
  holderName: string;
  accountNumber: string;
  currency: 'NGN' | 'CAD';
  isPrimary: boolean;
  balanceMinor: string;
  balanceMajor: number;
  status: 'ACTIVE' | 'NEEDS_SETUP' | 'LOCKED';
  credentialsConfigured: boolean;
  transactions: BankTxRecord[];
  createdAt: string;
}

interface BankSessionRecord {
  token: string;
  uid: string;
  accountId: string;
  bankId: string;
  expiresAt: number;
}

interface BankingStoreShape {
  accounts: InternalBankAccount[];
  processedTransfers: Record<string, any>;
}

const FX_SPREAD = 0.992;

function hashSecret(plain: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { hash, salt };
}

function verifySecret(plain: string, expectedHash: string, salt: string): boolean {
  if (!plain || !expectedHash || !salt) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function previewBankFxConversion(fromCurrency: 'NGN' | 'CAD', toCurrency: 'NGN' | 'CAD', amountMajor: number) {
  if (fromCurrency === toCurrency) {
    return {
      sourceMajor: amountMajor,
      targetMajor: amountMajor,
      effectiveRate: 1,
      rateLabel: `1 ${fromCurrency} = 1 ${toCurrency}`,
    };
  }
  if (fromCurrency === 'CAD' && toCurrency === 'NGN') {
    const rate = Number((CAD_TO_NGN_RATE * FX_SPREAD).toFixed(2));
    const targetMajor = Math.round(amountMajor * rate * 100) / 100;
    return {
      sourceMajor: amountMajor,
      targetMajor,
      effectiveRate: rate,
      rateLabel: `1 CAD = ₦${rate.toLocaleString()} NGN`,
    };
  }
  const inverseRate = Number(((1 / CAD_TO_NGN_RATE) * FX_SPREAD).toFixed(6));
  const targetMajor = Math.round(amountMajor * inverseRate * 100) / 100;
  return {
    sourceMajor: amountMajor,
    targetMajor,
    effectiveRate: inverseRate,
    rateLabel: `₦${CAD_TO_NGN_RATE.toLocaleString()} NGN ≈ $1 CAD`,
  };
}

export class BankingEngine {
  private store: BankingStoreShape;
  private sessions = new Map<string, BankSessionRecord>();
  private inFlightTransferRefs = new Set<string>();

  constructor() {
    this.store = this.loadFromDisk();
  }

  private loadFromDisk(): BankingStoreShape {
    try {
      if (!fs.existsSync(BANK_DATA_DIR)) {
        fs.mkdirSync(BANK_DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(BANK_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(BANK_DATA_FILE, 'utf8'));
        return {
          accounts: Array.isArray(parsed?.accounts) ? parsed.accounts : [],
          processedTransfers:
            parsed?.processedTransfers && typeof parsed.processedTransfers === 'object'
              ? parsed.processedTransfers
              : {},
        };
      }
    } catch (err) {
      console.error('Failed loading banking store:', err);
    }
    return { accounts: [], processedTransfers: {} };
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(BANK_DATA_DIR)) {
        fs.mkdirSync(BANK_DATA_DIR, { recursive: true });
      }
      const reqKeys = Object.keys(this.store.processedTransfers);
      if (reqKeys.length > 1500) {
        reqKeys.slice(0, reqKeys.length - 1000).forEach((k) => delete this.store.processedTransfers[k]);
      }
      const tmp = `${BANK_DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
      fs.renameSync(tmp, BANK_DATA_FILE);
    } catch (err) {
      console.error('Failed saving banking store:', err);
    }
  }

  private generateUniqueAccountNumber(bankId: BankCatalogItem['id']): string {
    const bank = BANK_CATALOG.find((b) => b.id === bankId) || BANK_CATALOG[0];
    for (let i = 0; i < 20; i++) {
      const rand7 = String(Math.floor(1_000_000 + Math.random() * 8_999_999));
      const candidate = `${bank.routingPrefix}${rand7}`;
      if (!this.store.accounts.some((a) => a.accountNumber === candidate)) {
        return candidate;
      }
    }
    return `${bank.routingPrefix}${String(Date.now()).slice(-7)}`;
  }

  private sanitizeAccount(acc: InternalBankAccount, economy: EconomyEngine): SanitizedBankAccount {
    let liveBalanceMinor = acc.balanceMinor || '0';
    if (acc.isPrimary) {
      const econAcc = economy.getAccount(acc.uid);
      if (econAcc) {
        liveBalanceMinor = acc.currency === 'CAD' ? econAcc.cadCents : econAcc.ngnKobo;
      }
    }
    return {
      accountId: acc.accountId,
      uid: acc.uid,
      ownerUsername: acc.ownerUsername,
      bankId: acc.bankId,
      bankName: acc.bankName,
      holderName: acc.holderName,
      accountNumber: acc.accountNumber,
      currency: acc.currency,
      isPrimary: acc.isPrimary,
      balanceMinor: liveBalanceMinor,
      balanceMajor: minorToMajorNumber(liveBalanceMinor),
      status: acc.status,
      credentialsConfigured: Boolean(acc.credentialsConfigured),
      transactions: acc.transactions.slice(0, 60),
      createdAt: acc.createdAt,
    };
  }

  public ensurePrimaryAccounts(params: {
    uid: string;
    username: string;
    holderName?: string;
    preferredWalletNumber?: string;
    economy: EconomyEngine;
  }): SanitizedBankAccount[] {
    const econAcc = params.economy.getAccount(params.uid);
    const uname = (econAcc?.username || params.username || 'citizen').toLowerCase().trim();
    const holder = String(params.holderName || uname).trim() || uname;
    let changed = false;

    const existingNgn = this.store.accounts.find((a) => a.uid === params.uid && a.isPrimary && a.currency === 'NGN');
    if (!existingNgn) {
      const candidateNum =
        params.preferredWalletNumber &&
        /^\d{10}$/.test(params.preferredWalletNumber) &&
        !this.store.accounts.some((a) => a.accountNumber === params.preferredWalletNumber)
          ? params.preferredWalletNumber
          : this.generateUniqueAccountNumber('apex_ng');

      this.store.accounts.push({
        accountId: `bnk_ngn_${params.uid}`,
        uid: params.uid,
        ownerUsername: uname,
        bankId: 'apex_ng',
        bankName: 'Apex Bank Nigeria',
        holderName: holder,
        accountNumber: candidateNum,
        currency: 'NGN',
        isPrimary: true,
        balanceMinor: econAcc?.ngnKobo || '0',
        status: 'NEEDS_SETUP',
        credentialsConfigured: false,
        passwordHash: '',
        passwordSalt: '',
        pinHash: '',
        pinSalt: '',
        failedAttempts: 0,
        lockedUntilMs: 0,
        transactions: [],
        createdAt: new Date().toISOString(),
      });
      changed = true;
    } else if (existingNgn.ownerUsername !== uname) {
      existingNgn.ownerUsername = uname;
      changed = true;
    }

    const existingCad = this.store.accounts.find((a) => a.uid === params.uid && a.isPrimary && a.currency === 'CAD');
    if (!existingCad) {
      this.store.accounts.push({
        accountId: `bnk_cad_${params.uid}`,
        uid: params.uid,
        ownerUsername: uname,
        bankId: 'maple_ca',
        bankName: 'Maple Trust Bank',
        holderName: holder,
        accountNumber: this.generateUniqueAccountNumber('maple_ca'),
        currency: 'CAD',
        isPrimary: true,
        balanceMinor: econAcc?.cadCents || '0',
        status: 'NEEDS_SETUP',
        credentialsConfigured: false,
        passwordHash: '',
        passwordSalt: '',
        pinHash: '',
        pinSalt: '',
        failedAttempts: 0,
        lockedUntilMs: 0,
        transactions: [],
        createdAt: new Date().toISOString(),
      });
      changed = true;
    } else if (existingCad.ownerUsername !== uname) {
      existingCad.ownerUsername = uname;
      changed = true;
    }

    if (changed) this.saveToDisk();
    return this.getPlayerAccounts(params.uid, params.economy);
  }

  public getPlayerAccounts(uid: string, economy: EconomyEngine): SanitizedBankAccount[] {
    return this.store.accounts
      .filter((a) => a.uid === uid)
      .map((a) => this.sanitizeAccount(a, economy));
  }

  public setupPrimaryCredentials(params: {
    uid: string;
    accountId: string;
    holderName?: string;
    bankPassword: string;
    pin4: string;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: SanitizedBankAccount; bankToken?: string } {
    const acc = this.store.accounts.find((a) => a.accountId === params.accountId && a.uid === params.uid);
    if (!acc) return { ok: false, error: 'Bank account not found.' };
    if (acc.credentialsConfigured) {
      return { ok: false, error: 'Credentials already configured. Please sign in with your bank password.' };
    }
    const pwd = String(params.bankPassword || '');
    const pin = String(params.pin4 || '');
    if (pwd.length < 6) {
      return { ok: false, error: 'Bank password must be at least 6 characters and independent of your game password.' };
    }
    if (!/^\d{4}$/.test(pin)) {
      return { ok: false, error: 'Transfer PIN must be exactly 4 numeric digits.' };
    }

    const pwdHashed = hashSecret(pwd);
    const pinHashed = hashSecret(pin);
    if (params.holderName && params.holderName.trim()) {
      acc.holderName = params.holderName.trim().slice(0, 64);
    }
    acc.passwordHash = pwdHashed.hash;
    acc.passwordSalt = pwdHashed.salt;
    acc.pinHash = pinHashed.hash;
    acc.pinSalt = pinHashed.salt;
    acc.credentialsConfigured = true;
    acc.status = 'ACTIVE';
    this.saveToDisk();

    const bankToken = this.issueSession(acc);
    return { ok: true, account: this.sanitizeAccount(acc, params.economy), bankToken };
  }

  public createBankAccount(params: {
    uid: string;
    username: string;
    bankId: BankCatalogItem['id'];
    holderName: string;
    bankPassword: string;
    pin4: string;
    initialDepositMajor?: number;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: SanitizedBankAccount; bankToken?: string; economyAccount?: any } {
    const bank = BANK_CATALOG.find((b) => b.id === params.bankId);
    if (!bank) return { ok: false, error: 'Selected bank not found.' };

    const holder = String(params.holderName || '').trim();
    if (holder.length < 2) return { ok: false, error: 'Enter full account holder name.' };

    const pwd = String(params.bankPassword || '');
    const pin = String(params.pin4 || '');
    if (pwd.length < 6) return { ok: false, error: 'Bank password must be at least 6 characters.' };
    if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'Transaction PIN must be exactly 4 digits.' };

    const depositMajor = Math.max(0, Number(params.initialDepositMajor || 0));
    const depositMinor = majorToMinor(depositMajor);

    if (depositMinor > 0n) {
      const debitRes = params.economy.debit({
        uid: params.uid,
        currency: bank.currency,
        amountMinor: depositMinor,
        title: `Initial Opening Deposit — ${bank.name}`,
        category: 'transfer',
        counterparty: bank.name,
      });
      if (!debitRes.ok) {
        return { ok: false, error: debitRes.error || 'Insufficient primary wallet balance for initial deposit.' };
      }
    }

    const pwdHashed = hashSecret(pwd);
    const pinHashed = hashSecret(pin);
    const now = Date.now();
    const accountNumber = this.generateUniqueAccountNumber(bank.id);
    const acc: InternalBankAccount = {
      accountId: `bnk_${bank.id}_${now}_${Math.random().toString(36).slice(2, 6)}`,
      uid: params.uid,
      ownerUsername: params.username.toLowerCase().trim(),
      bankId: bank.id,
      bankName: bank.name,
      holderName: holder.slice(0, 64),
      accountNumber,
      currency: bank.currency,
      isPrimary: false,
      balanceMinor: depositMinor.toString(),
      status: 'ACTIVE',
      credentialsConfigured: true,
      passwordHash: pwdHashed.hash,
      passwordSalt: pwdHashed.salt,
      pinHash: pinHashed.hash,
      pinSalt: pinHashed.salt,
      failedAttempts: 0,
      lockedUntilMs: 0,
      transactions:
        depositMajor > 0
          ? [
              {
                id: `btx_open_${now}`,
                referenceNo: `OPEN-${now.toString().slice(-6)}`,
                type: 'credit',
                title: 'Opening Deposit from Primary Wallet',
                currency: bank.currency,
                amountMajor: depositMajor,
                counterpartyAccountNumber: 'PRIMARY',
                counterpartyBankName: 'Primary Wallet',
                counterpartyLabel: `@${params.username}`,
                createdAt: new Date(now).toISOString(),
              },
            ]
          : [],
      createdAt: new Date(now).toISOString(),
    };

    this.store.accounts.push(acc);
    this.saveToDisk();
    const bankToken = this.issueSession(acc);

    return {
      ok: true,
      account: this.sanitizeAccount(acc, params.economy),
      bankToken,
      economyAccount: params.economy.getAccount(params.uid),
    };
  }

  private issueSession(acc: InternalBankAccount): string {
    const token = `btok_${crypto.randomBytes(24).toString('hex')}`;
    this.sessions.set(token, {
      token,
      uid: acc.uid,
      accountId: acc.accountId,
      bankId: acc.bankId,
      expiresAt: Date.now() + 2 * 60 * 60 * 1000,
    });
    return token;
  }

  public validateBankToken(bankToken: string, uid: string, accountId?: string): BankSessionRecord | null {
    if (!bankToken) return null;
    const sess = this.sessions.get(bankToken);
    if (!sess) return null;
    if (Date.now() > sess.expiresAt || sess.uid !== uid) {
      this.sessions.delete(bankToken);
      return null;
    }
    if (accountId && sess.accountId !== accountId) return null;
    return sess;
  }

  public loginBankAccount(params: {
    uid: string;
    bankId?: string;
    accountNumberOrId: string;
    bankPassword: string;
    economy: EconomyEngine;
  }): { ok: boolean; error?: string; account?: SanitizedBankAccount; bankToken?: string } {
    const needle = String(params.accountNumberOrId || '').trim();
    const acc = this.store.accounts.find(
      (a) =>
        a.uid === params.uid &&
        (a.accountId === needle || a.accountNumber === needle) &&
        (!params.bankId || a.bankId === params.bankId)
    );
    if (!acc) return { ok: false, error: 'Bank account not found for this citizen.' };
    if (!acc.credentialsConfigured) {
      return { ok: false, error: 'Please complete initial password & 4-digit PIN setup for this account first.' };
    }
    const now = Date.now();
    if (acc.lockedUntilMs && now < acc.lockedUntilMs) {
      const secs = Math.ceil((acc.lockedUntilMs - now) / 1000);
      return { ok: false, error: `Bank security lock active for ${secs}s due to repeated wrong attempts.` };
    }

    if (!verifySecret(String(params.bankPassword || ''), acc.passwordHash, acc.passwordSalt)) {
      acc.failedAttempts = (acc.failedAttempts || 0) + 1;
      if (acc.failedAttempts >= 5) {
        acc.lockedUntilMs = now + 60_000;
        acc.failedAttempts = 0;
      }
      this.saveToDisk();
      return { ok: false, error: 'Incorrect bank password.' };
    }

    acc.failedAttempts = 0;
    acc.lockedUntilMs = 0;
    this.saveToDisk();
    const bankToken = this.issueSession(acc);
    return { ok: true, account: this.sanitizeAccount(acc, params.economy), bankToken };
  }

  public logoutBankSession(bankToken: string): void {
    if (bankToken) this.sessions.delete(bankToken);
  }

  public changeBankPin(params: {
    uid: string;
    accountId: string;
    bankPassword: string;
    oldPin4?: string;
    newPin4: string;
  }): { ok: boolean; error?: string } {
    const acc = this.store.accounts.find((a) => a.accountId === params.accountId && a.uid === params.uid);
    if (!acc || !acc.credentialsConfigured) return { ok: false, error: 'Account not found.' };
    if (!verifySecret(String(params.bankPassword || ''), acc.passwordHash, acc.passwordSalt)) {
      return { ok: false, error: 'Bank password verification failed.' };
    }
    if (params.oldPin4 && !verifySecret(String(params.oldPin4), acc.pinHash, acc.pinSalt)) {
      return { ok: false, error: 'Current 4-digit PIN is incorrect.' };
    }
    if (!/^\d{4}$/.test(String(params.newPin4 || ''))) {
      return { ok: false, error: 'New PIN must be exactly 4 digits.' };
    }
    const nextPin = hashSecret(String(params.newPin4));
    acc.pinHash = nextPin.hash;
    acc.pinSalt = nextPin.salt;
    this.saveToDisk();
    return { ok: true };
  }

  public executeTransfer(params: {
    uid: string;
    bankToken: string;
    fromAccountId: string;
    toIdentifier: string;
    toBankId?: string;
    amountMajor: number;
    pin4: string;
    note?: string;
    requestId?: string;
    economy: EconomyEngine;
  }): {
    ok: boolean;
    status?: number;
    error?: string;
    sourceAccount?: SanitizedBankAccount;
    destinationAccountNumber?: string;
    destinationBankName?: string;
    creditedAmountMajor?: number;
    creditedCurrency?: 'NGN' | 'CAD';
    referenceNo?: string;
    economyAccount?: any;
  } {
    const sess = this.validateBankToken(params.bankToken, params.uid, params.fromAccountId);
    if (!sess) {
      return { ok: false, status: 401, error: 'Bank session expired or unauthorized. Please sign into your bank account again.' };
    }

    const fromAcc = this.store.accounts.find((a) => a.accountId === params.fromAccountId && a.uid === params.uid);
    if (!fromAcc || !fromAcc.credentialsConfigured) {
      return { ok: false, status: 404, error: 'Source bank account not found or not activated.' };
    }

    const now = Date.now();
    if (fromAcc.lockedUntilMs && now < fromAcc.lockedUntilMs) {
      return { ok: false, status: 429, error: 'Too many invalid PIN attempts. Please wait 60 seconds.' };
    }

    if (!/^\d{4}$/.test(String(params.pin4 || '')) || !verifySecret(String(params.pin4), fromAcc.pinHash, fromAcc.pinSalt)) {
      fromAcc.failedAttempts = (fromAcc.failedAttempts || 0) + 1;
      if (fromAcc.failedAttempts >= 5) {
        fromAcc.lockedUntilMs = now + 60_000;
        fromAcc.failedAttempts = 0;
      }
      this.saveToDisk();
      return { ok: false, status: 403, error: 'Invalid 4-digit bank PIN. No money was transferred.' };
    }
    fromAcc.failedAttempts = 0;

    const amountMajor = Number(params.amountMajor);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      return { ok: false, status: 400, error: 'Transfer amount must be positive.' };
    }

    if (params.requestId && this.store.processedTransfers[params.requestId]) {
      const prev = this.store.processedTransfers[params.requestId];
      return {
        ...prev,
        sourceAccount: this.sanitizeAccount(fromAcc, params.economy),
        economyAccount: params.economy.getAccount(params.uid),
      };
    }

    const lockKey = params.requestId || `blk_${fromAcc.accountId}_${now}`;
    if (this.inFlightTransferRefs.has(lockKey)) {
      return { ok: false, status: 409, error: 'Transfer already processing.' };
    }

    this.inFlightTransferRefs.add(lockKey);
    try {
      const cleanNeedle = String(params.toIdentifier || '').trim().replace(/^@/, '');
      if (!cleanNeedle) {
        return { ok: false, status: 400, error: 'Enter recipient account number or @username.' };
      }

      // 1. Exact account number match across ALL banks (same bank, cross-bank, cross-currency)
      let destAcc = this.store.accounts.find((a) => a.accountNumber === cleanNeedle);
      // 2. Or username + selected bankId (or primary account matching source currency)
      if (!destAcc) {
        const lowerU = cleanNeedle.toLowerCase();
        if (params.toBankId) {
          destAcc = this.store.accounts.find(
            (a) => a.ownerUsername === lowerU && a.bankId === params.toBankId
          );
        }
        if (!destAcc) {
          // Ensure recipient exists in economyEngine and hydrate primary bank accounts if needed
          const econTarget = params.economy.findAccountByUsernameOrWallet(cleanNeedle);
          if (econTarget) {
            this.ensurePrimaryAccounts({
              uid: econTarget.uid,
              username: econTarget.username,
              preferredWalletNumber: econTarget.walletAccountNumber,
              economy: params.economy,
            });
            destAcc =
              this.store.accounts.find(
                (a) =>
                  a.uid === econTarget.uid &&
                  (params.toBankId ? a.bankId === params.toBankId : a.isPrimary && a.currency === fromAcc.currency)
              ) ||
              this.store.accounts.find((a) => a.uid === econTarget.uid && a.isPrimary);
          }
        }
      }

      if (!destAcc) {
        return { ok: false, status: 404, error: `Recipient "${cleanNeedle}" not found on Naija Life Banking Network.` };
      }
      if (destAcc.accountId === fromAcc.accountId) {
        return { ok: false, status: 400, error: 'Cannot transfer from an account into the same account.' };
      }

      const debitMinor = majorToMinor(amountMajor);
      const fx = previewBankFxConversion(fromAcc.currency, destAcc.currency, amountMajor);
      const creditMinor = majorToMinor(fx.targetMajor);
      const txRef = `BNK-${now.toString().slice(-6)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      // Check & debit source atomically
      if (fromAcc.isPrimary) {
        const debitRes = params.economy.debit({
          uid: fromAcc.uid,
          currency: fromAcc.currency,
          amountMinor: debitMinor,
          title: `${fromAcc.bankName} Transfer to ${destAcc.bankName} (${destAcc.accountNumber})`,
          category: 'transfer',
          counterparty: `@${destAcc.ownerUsername}`,
          requestId: `${txRef}_src`,
        });
        if (!debitRes.ok) {
          return { ok: false, status: 400, error: debitRes.error || 'Insufficient account balance.' };
        }
      } else {
        const curMinor = parseMinor(fromAcc.balanceMinor);
        if (curMinor < debitMinor) {
          return { ok: false, status: 400, error: `Insufficient balance in ${fromAcc.bankName} (${fromAcc.accountNumber}).` };
        }
        fromAcc.balanceMinor = (curMinor - debitMinor).toString();
      }

      // Credit destination atomically (rollback source on failure)
      if (destAcc.isPrimary) {
        params.economy.ensureAccount({ uid: destAcc.uid, username: destAcc.ownerUsername });
        const creditRes = params.economy.credit({
          uid: destAcc.uid,
          currency: destAcc.currency,
          amountMinor: creditMinor,
          title: `Credit from ${fromAcc.bankName} (@${fromAcc.ownerUsername})`,
          category: 'transfer',
          counterparty: `@${fromAcc.ownerUsername}`,
          requestId: `${txRef}_dst`,
        });
        if (!creditRes.ok) {
          if (fromAcc.isPrimary) {
            params.economy.credit({
              uid: fromAcc.uid,
              currency: fromAcc.currency,
              amountMinor: debitMinor,
              title: `Rollback Refund (${txRef})`,
              category: 'refund',
              requestId: `${txRef}_rb`,
            });
          } else {
            fromAcc.balanceMinor = (parseMinor(fromAcc.balanceMinor) + debitMinor).toString();
          }
          return { ok: false, status: 500, error: 'Destination credit failed. Transfer reversed cleanly.' };
        }
      } else {
        destAcc.balanceMinor = (parseMinor(destAcc.balanceMinor) + creditMinor).toString();
      }

      const iso = new Date(now).toISOString();
      fromAcc.transactions.unshift({
        id: `tx_d_${now}`,
        referenceNo: txRef,
        type: 'debit',
        title: `Transfer to @${destAcc.ownerUsername} (${destAcc.bankName})`,
        currency: fromAcc.currency,
        amountMajor,
        counterpartyAccountNumber: destAcc.accountNumber,
        counterpartyBankName: destAcc.bankName,
        counterpartyLabel: `@${destAcc.ownerUsername}`,
        fxConvertedFromCurrency: fromAcc.currency !== destAcc.currency ? fromAcc.currency : undefined,
        fxRateApplied: fromAcc.currency !== destAcc.currency ? fx.effectiveRate : undefined,
        note: params.note,
        createdAt: iso,
      });

      destAcc.transactions.unshift({
        id: `tx_c_${now}`,
        referenceNo: txRef,
        type: 'credit',
        title: `Transfer from @${fromAcc.ownerUsername} (${fromAcc.bankName})`,
        currency: destAcc.currency,
        amountMajor: fx.targetMajor,
        counterpartyAccountNumber: fromAcc.accountNumber,
        counterpartyBankName: fromAcc.bankName,
        counterpartyLabel: `@${fromAcc.ownerUsername}`,
        fxConvertedFromCurrency: fromAcc.currency !== destAcc.currency ? fromAcc.currency : undefined,
        fxRateApplied: fromAcc.currency !== destAcc.currency ? fx.effectiveRate : undefined,
        note: params.note,
        createdAt: iso,
      });

      const outcome = {
        ok: true,
        destinationAccountNumber: destAcc.accountNumber,
        destinationBankName: destAcc.bankName,
        creditedAmountMajor: fx.targetMajor,
        creditedCurrency: destAcc.currency,
        referenceNo: txRef,
      };
      if (params.requestId) {
        this.store.processedTransfers[params.requestId] = outcome;
      }
      this.saveToDisk();

      return {
        ...outcome,
        sourceAccount: this.sanitizeAccount(fromAcc, params.economy),
        economyAccount: params.economy.getAccount(params.uid),
      };
    } finally {
      this.inFlightTransferRefs.delete(lockKey);
    }
  }
}

export const bankingEngine = new BankingEngine();
