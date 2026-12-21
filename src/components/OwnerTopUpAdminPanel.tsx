/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Owner-only Top Up Administration Panel.
 * Backed strictly by /api/topup/admin/* routes requiring verified Apex Syndicate Owner token.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  Loader2,
  Package,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { TopUpAdminOverview, TopUpPackage } from '../types/topUp';
import {
  adminRefundTopUpTransaction,
  adminVerifyTopUpTransaction,
  fetchTopUpAdminOverview,
  toggleTopUpSystem,
  updateTopUpPackage,
  updateTopUpSettlement,
} from '../services/topUpService';
import { formatNaira } from '../utils/formatNaira';

interface OwnerTopUpAdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast?: (msg: string) => void;
}

type AdminTab = 'overview' | 'packages' | 'settlement' | 'errors' | 'audit';

export const OwnerTopUpAdminPanel: React.FC<OwnerTopUpAdminPanelProps> = ({
  isOpen,
  onClose,
  onShowToast,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<TopUpAdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [refundTargetRef, setRefundTargetRef] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const [editingPkg, setEditingPkg] = useState<TopUpPackage | null>(null);
  const [pkgDraft, setPkgDraft] = useState({
    label: '',
    realPriceNGN: '',
    virtualCashNGN: '',
    bonusCashNGN: '',
    badge: '',
    enabled: true,
  });

  const [settlementDraft, setSettlementDraft] = useState({
    bankName: 'OPay',
    accountNumber: '8082961817',
    accountName: '',
    ownershipVerified: false,
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTopUpAdminOverview({ search, status: statusFilter });
      setOverview(data);
      setSettlementDraft({
        bankName: data.config.settlement.bankName,
        accountNumber: data.config.settlement.accountNumber,
        accountName: data.config.settlement.accountName || '',
        ownershipVerified: Boolean(data.config.settlement.ownershipVerified),
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load Top Up admin data.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    if (isOpen) {
      loadOverview();
    }
  }, [isOpen, loadOverview]);

  if (!isOpen) return null;

  const handleToggleEnabled = async () => {
    if (!overview) return;
    setActionBusy('toggle');
    try {
      await toggleTopUpSystem(!overview.config.topUpEnabled);
      onShowToast?.(
        !overview.config.topUpEnabled
          ? 'Top Up system enabled.'
          : 'Top Up system temporarily disabled.'
      );
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to toggle Top Up.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleSavePackage = async () => {
    if (!editingPkg) return;
    setActionBusy(editingPkg.id);
    try {
      await updateTopUpPackage(editingPkg.id, {
        label: pkgDraft.label,
        realPriceNGN: Number(pkgDraft.realPriceNGN),
        virtualCashNGN: Number(pkgDraft.virtualCashNGN),
        bonusCashNGN: Number(pkgDraft.bonusCashNGN),
        badge: pkgDraft.badge,
        enabled: pkgDraft.enabled,
      });
      onShowToast?.(`Saved package ${pkgDraft.label}.`);
      setEditingPkg(null);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to save package.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveSettlement = async () => {
    setActionBusy('settlement');
    try {
      await updateTopUpSettlement(settlementDraft);
      onShowToast?.('Settlement configuration saved.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to save settlement details.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleVerify = async (reference: string) => {
    setActionBusy(`verify_${reference}`);
    try {
      const res = await adminVerifyTopUpTransaction(reference);
      if (res.ok) {
        onShowToast?.(`Verified ${reference}: ${res.transaction?.status}.`);
      } else {
        setError(res.error || 'Verification failed.');
      }
      await loadOverview();
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefund = async () => {
    if (!refundTargetRef) return;
    setActionBusy(`refund_${refundTargetRef}`);
    try {
      const res = await adminRefundTopUpTransaction(refundTargetRef, refundReason);
      if (!res.ok) {
        setError(res.error || 'Refund failed.');
      } else {
        onShowToast?.(`Refunded ${refundTargetRef} and logged audit entry.`);
        setRefundTargetRef(null);
        setRefundReason('');
      }
      await loadOverview();
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-zinc-950 border border-amber-500/50 shadow-2xl overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-amber-950 via-zinc-950 to-zinc-950 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-sm font-black text-amber-300 uppercase tracking-wide">
                Owner Top Up Administration
              </h2>
              <p className="text-[10px] text-zinc-400 font-mono">
                Gateway: {overview?.config.provider || '—'} · Mode: {overview?.config.gatewayMode || '—'} · Live:{' '}
                {overview?.config.livePaymentsAllowed ? 'ALLOWED' : 'GUARDED'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {overview && (
              <button
                type="button"
                disabled={actionBusy === 'toggle'}
                onClick={handleToggleEnabled}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer border ${
                  overview.config.topUpEnabled
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {overview.config.topUpEnabled ? 'Top Up Active' : 'Top Up Paused'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 px-4 py-2.5 bg-zinc-900/80 border-b border-white/10 shrink-0">
          {[
            { id: 'overview' as const, label: 'Transactions' },
            { id: 'packages' as const, label: 'Packages' },
            { id: 'settlement' as const, label: 'Settlement (OPay)' },
            { id: 'errors' as const, label: `Reconciliation (${overview?.metrics.reconciliationErrorsCount ?? 0})` },
            { id: 'audit' as const, label: 'Audit Logs' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                tab === t.id ? 'bg-amber-500 text-black' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-rose-300 font-bold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {loading && !overview ? (
            <div className="flex items-center justify-center py-16 text-zinc-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
              <span className="text-xs">Loading admin panel...</span>
            </div>
          ) : overview ? (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-zinc-900 border border-white/10">
                  <span className="text-[10px] text-zinc-400 block">Real Revenue (NGN)</span>
                  <span className="text-base font-black font-mono text-amber-300">
                    ₦{overview.metrics.totalRealRevenueNGN.toLocaleString()}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-900 border border-white/10">
                  <span className="text-[10px] text-zinc-400 block">Virtual Cash Issued</span>
                  <span className="text-base font-black font-mono text-emerald-400">
                    {formatNaira(overview.metrics.totalVirtualCashIssuedNGN)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-900 border border-white/10">
                  <span className="text-[10px] text-zinc-400 block">Successful / Pending</span>
                  <span className="text-base font-black font-mono text-white">
                    {overview.metrics.successfulCount} / {overview.metrics.pendingCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-900 border border-white/10">
                  <span className="text-[10px] text-zinc-400 block">Failed / Refunded</span>
                  <span className="text-base font-black font-mono text-rose-300">
                    {overview.metrics.failedCount} / {overview.metrics.refundedCount}
                  </span>
                </div>
              </div>

              {tab === 'overview' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search username or transaction reference..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                    >
                      <option value="all">All Statuses</option>
                      <option value="successful">Successful</option>
                      <option value="pending">Pending</option>
                      <option value="failed">Failed</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="refunded">Refunded</option>
                    </select>
                    <button
                      type="button"
                      onClick={loadOverview}
                      className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh
                    </button>
                  </div>

                  {overview.transactions.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center text-xs text-zinc-400">
                      No matching top-up transactions found.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {overview.transactions.map((tx) => (
                        <div
                          key={tx.reference}
                          className="p-3 rounded-xl bg-zinc-900 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-bold text-white">
                              @{tx.username} · {tx.packageLabel}{' '}
                              <span className="uppercase text-[10px] font-mono text-amber-300">
                                [{tx.status}]
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-zinc-400">{tx.reference}</div>
                            <div className="text-[11px] text-zinc-300">
                              Real: <strong className="text-amber-300">₦{tx.realPriceNGN.toLocaleString()}</strong> ·
                              Virtual: <strong className="text-emerald-400">{formatNaira(tx.totalVirtualCashNGN)}</strong> ·{' '}
                              {tx.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Card'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {tx.status === 'pending' && (
                              <button
                                type="button"
                                disabled={actionBusy === `verify_${tx.reference}`}
                                onClick={() => handleVerify(tx.reference)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {tx.status === 'successful' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundTargetRef(tx.reference);
                                  setRefundReason('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'packages' && (
                <div className="space-y-3">
                  {overview.config.packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="p-3 rounded-xl bg-zinc-900 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{pkg.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              pkg.enabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-zinc-700 text-zinc-300'
                            }`}
                          >
                            {pkg.enabled ? 'ENABLED' : 'DISABLED'}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-300 mt-0.5 font-mono">
                          Real: ₦{pkg.realPriceNGN.toLocaleString()} → Base:{' '}
                          {formatNaira(pkg.virtualCashNGN)} + Bonus: {formatNaira(pkg.bonusCashNGN)} ={' '}
                          <strong className="text-emerald-400">{formatNaira(pkg.totalVirtualCashNGN)}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPkg(pkg);
                          setPkgDraft({
                            label: pkg.label,
                            realPriceNGN: String(pkg.realPriceNGN),
                            virtualCashNGN: String(pkg.virtualCashNGN),
                            bonusCashNGN: String(pkg.bonusCashNGN),
                            badge: pkg.badge || '',
                            enabled: pkg.enabled,
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-black cursor-pointer shrink-0"
                      >
                        Edit Package
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'settlement' && (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-3">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-black">
                    <Building2 className="w-4 h-4" />
                    <span>Settlement Bank Configuration</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Live real-money payments remain paused until this settlement account’s ownership and merchant authorization are confirmed with your payment provider.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-bold">Bank Name</span>
                      <input
                        value={settlementDraft.bankName}
                        onChange={(e) => setSettlementDraft((d) => ({ ...d, bankName: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-bold">Account Number (10 digits)</span>
                      <input
                        value={settlementDraft.accountNumber}
                        onChange={(e) =>
                          setSettlementDraft((d) => ({ ...d, accountNumber: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white font-mono"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-zinc-400 font-bold">Verified Account Holder Name</span>
                      <input
                        value={settlementDraft.accountName}
                        onChange={(e) =>
                          setSettlementDraft((d) => ({ ...d, accountName: e.target.value }))
                        }
                        placeholder="Enter exact registered account name"
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white"
                      />
                    </label>
                  </div>
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer text-xs text-zinc-200">
                    <input
                      type="checkbox"
                      checked={settlementDraft.ownershipVerified}
                      onChange={(e) =>
                        setSettlementDraft((d) => ({ ...d, ownershipVerified: e.target.checked }))
                      }
                      className="mt-0.5 accent-emerald-500 w-4 h-4 shrink-0"
                    />
                    <span>
                      I confirm ownership and authorization of this settlement account and that it has been configured in my Paystack/Flutterwave merchant dashboard.
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={actionBusy === 'settlement'}
                    onClick={handleSaveSettlement}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Save Settlement Settings
                  </button>
                </div>
              )}

              {tab === 'errors' && (
                <div className="space-y-2">
                  {overview.reconciliationErrors.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center text-xs text-emerald-300 flex flex-col items-center gap-1.5">
                      <CheckCircle2 className="w-6 h-6" />
                      <span>No reconciliation errors recorded.</span>
                    </div>
                  ) : (
                    overview.reconciliationErrors.map((err) => (
                      <div
                        key={err.id}
                        className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs space-y-1"
                      >
                        <div className="font-bold text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{err.reference}</span>
                        </div>
                        <p className="text-rose-100">{err.reason}</p>
                        <div className="text-[10px] text-zinc-400 font-mono">
                          {new Date(err.createdAt).toLocaleString()} · {err.provider}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'audit' && (
                <div className="space-y-2">
                  {overview.auditLogs.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center text-xs text-zinc-400">
                      No admin audit actions recorded yet.
                    </div>
                  ) : (
                    overview.auditLogs.map((log) => (
                      <div key={log.id} className="p-3 rounded-xl bg-zinc-900 border border-white/10 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-amber-300">{log.action}</span>
                          <span className="text-[10px] font-mono text-zinc-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-zinc-200">{log.details}</div>
                        <div className="text-[10px] text-zinc-400">
                          By @{log.actorUsername} · Reason: {log.reason}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Edit Package Modal */}
      {editingPkg && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setEditingPkg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-zinc-950 border border-amber-500/40 p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-black text-white">Edit Package: {editingPkg.id}</h3>
            <label className="block space-y-1">
              <span className="text-zinc-400 font-bold">Label</span>
              <input
                value={pkgDraft.label}
                onChange={(e) => setPkgDraft((d) => ({ ...d, label: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-zinc-400 font-bold">Real Price (NGN)</span>
                <input
                  type="number"
                  value={pkgDraft.realPriceNGN}
                  onChange={(e) => setPkgDraft((d) => ({ ...d, realPriceNGN: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-amber-300 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400 font-bold">Badge</span>
                <input
                  value={pkgDraft.badge}
                  onChange={(e) => setPkgDraft((d) => ({ ...d, badge: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400 font-bold">Base Virtual Cash</span>
                <input
                  type="number"
                  value={pkgDraft.virtualCashNGN}
                  onChange={(e) => setPkgDraft((d) => ({ ...d, virtualCashNGN: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-emerald-400 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400 font-bold">Bonus Cash</span>
                <input
                  type="number"
                  value={pkgDraft.bonusCashNGN}
                  onChange={(e) => setPkgDraft((d) => ({ ...d, bonusCashNGN: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-emerald-300 font-mono"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={pkgDraft.enabled}
                onChange={(e) => setPkgDraft((d) => ({ ...d, enabled: e.target.checked }))}
                className="accent-emerald-500"
              />
              <span>Package Enabled</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPkg(null)}
                className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy === editingPkg.id}
                onClick={handleSavePackage}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black cursor-pointer"
              >
                Save Package
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Confirmation Modal */}
      {refundTargetRef && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setRefundTargetRef(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-zinc-950 border border-rose-500/40 p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-black text-rose-300">Refund &amp; Reversal: {refundTargetRef}</h3>
            <p className="text-zinc-400 leading-relaxed">
              This safely reverses the credited virtual cash from the purchasing account only (capping at available balance and recording any shortfall) and creates an audit record.
            </p>
            <textarea
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              rows={3}
              placeholder="Enter refund/reversal reason (required)..."
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTargetRef(null)}
                className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refundReason.trim().length < 4 || actionBusy === `refund_${refundTargetRef}`}
                onClick={handleRefund}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer disabled:opacity-50"
              >
                Confirm Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
