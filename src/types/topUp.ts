/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared types for the Naija Life Real-Money Top Up system.
 * Strictly separates real Nigerian Naira (₦) purchase pricing from fictional
 * in-game virtual cash rewards.
 */

export type TopUpPaymentMethod = 'card' | 'bank_transfer';

export type TopUpProvider = 'paystack' | 'flutterwave';

export type TopUpStatus =
  | 'pending'
  | 'successful'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export type TopUpGatewayMode = 'sandbox' | 'live' | 'unconfigured';

export interface TopUpPackage {
  id: string;
  label: string;
  realPriceNGN: number; // Real-money charge in Nigerian Naira (₦)
  virtualCashNGN: number; // Base in-game virtual cash credited
  bonusCashNGN: number; // Bonus in-game virtual cash (part of totalVirtualCashNGN)
  totalVirtualCashNGN: number; // Exact total in-game cash credited (virtualCashNGN + bonusCashNGN)
  badge?: string;
  enabled: boolean;
  sortOrder: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface TopUpVirtualAccountInfo {
  bankName: string;
  accountNumber: string;
  accountName: string;
  transferReference: string;
  expiresAt?: string;
  note?: string;
}

export interface TopUpTransaction {
  id: string;
  reference: string;
  uid: string;
  username: string;
  usernameLower: string;
  email?: string;
  packageId: string;
  packageLabel: string;
  realPriceNGN: number; // Real Nigerian Naira (₦) charged
  virtualCashNGN: number; // Base game cash for this package
  bonusCashNGN: number; // Bonus game cash for this package
  totalVirtualCashNGN: number; // Total game cash credited upon verification
  currency: 'NGN';
  paymentMethod: TopUpPaymentMethod;
  provider: TopUpProvider;
  providerTransactionId?: string;
  providerStatus?: string;
  gatewayMode: 'sandbox' | 'live';
  status: TopUpStatus;
  checkoutUrl?: string;
  virtualAccount?: TopUpVirtualAccountInfo;
  guardianConfirmed: boolean;
  credited: boolean;
  creditedAt?: string;
  creditReceiptId?: string;
  creditedAmountMinor?: string;
  refundedAmountNGN?: number;
  refundDebitedVirtualNGN?: number;
  refundShortfallVirtualNGN?: number;
  refundReason?: string;
  refundedAt?: string;
  refundedBy?: string;
  failureReason?: string;
  reconciliationError?: string;
  webhookEvents: Array<{
    eventId: string;
    eventType: string;
    receivedAt: string;
    verified: boolean;
    outcome: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface TopUpReconciliationError {
  id: string;
  reference: string;
  provider: TopUpProvider;
  reason: string;
  expectedAmountNGN?: number;
  receivedAmountNGN?: number;
  expectedCurrency?: string;
  receivedCurrency?: string;
  createdAt: string;
}

export interface TopUpAuditEntry {
  id: string;
  actorUid: string;
  actorUsername: string;
  actorEmail: string;
  action:
    | 'UPDATE_PACKAGE'
    | 'TOGGLE_TOPUP'
    | 'UPDATE_SETTLEMENT'
    | 'MANUAL_CREDIT'
    | 'REFUND_TRANSACTION'
    | 'RECONCILE_TRANSACTION';
  targetReference?: string;
  targetUsername?: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface TopUpSettlementConfig {
  bankName: string;
  accountNumber: string;
  accountName: string;
  ownershipVerified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface TopUpPublicConfig {
  topUpEnabled: boolean;
  provider: TopUpProvider;
  gatewayConfigured: boolean;
  gatewayMode: TopUpGatewayMode;
  livePaymentsAllowed: boolean;
  sandboxNotice: string;
  supportedMethods: TopUpPaymentMethod[];
  paystackPublicKey?: string;
  packages: TopUpPackage[];
  settlementSummary: {
    bankName: string;
    accountNumberMasked: string;
    ownershipVerified: boolean;
  };
  supportNote: string;
}

export interface TopUpAdminOverview {
  config: {
    topUpEnabled: boolean;
    provider: TopUpProvider;
    gatewayConfigured: boolean;
    gatewayMode: TopUpGatewayMode;
    livePaymentsAllowed: boolean;
    settlement: TopUpSettlementConfig;
    packages: TopUpPackage[];
  };
  metrics: {
    totalTransactions: number;
    successfulCount: number;
    pendingCount: number;
    failedCount: number;
    cancelledCount: number;
    refundedCount: number;
    totalRealRevenueNGN: number;
    totalVirtualCashIssuedNGN: number;
    totalRefundedRealNGN: number;
    reconciliationErrorsCount: number;
  };
  transactions: TopUpTransaction[];
  reconciliationErrors: TopUpReconciliationError[];
  auditLogs: TopUpAuditEntry[];
}
