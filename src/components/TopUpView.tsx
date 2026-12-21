/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Real-Money Top Up Interface for Naija Life.
 * Mounted inside BOTH:
 *   1. Phone -> Top Up app
 *   2. Main HUD "+" button beside the player's money balance (via TopUpModal)
 *
 * Both entry points share identical server APIs, verification logic, and history.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  HelpCircle,
  History,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { UserProfile } from '../types/game';
import type {
  TopUpPackage,
  TopUpPaymentMethod,
  TopUpPublicConfig,
  TopUpStatus,
  TopUpTransaction,
} from '../types/topUp';
import {
  cancelTopUpTransaction,
  fetchTopUpConfig,
  fetchTopUpHistory,
  initiateTopUpCheckout,
  verifyTopUpTransaction,
} from '../services/topUpService';
import { formatNairaFromKobo, formatNaira } from '../utils/formatNaira';
import { minorToMajorNumber, parseMinorString } from '../utils/bigMoney';

interface TopUpViewProps {
  userProfile?: UserProfile;
  moneyNGN: number;
  compact?: boolean;
  initialVerifyRef?: string | null;
  onClearInitialVerifyRef?: () => void;
  onAccountUpdated?: (account: any) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'success' | 'alert' | 'generator' | 'stamp') => void;
}

type ActiveTab = 'store' | 'history' | 'help';

// Set to false once payment gateway keys are ready to enable live/sandbox checkout.
const TOP_UP_COMING_SOON = true;

const STATUS_META: Record<
  TopUpStatus,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  successful: {
    label: 'Successful',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
  },
  pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: <Clock className="w-3.5 h-3.5 text-amber-400" />,
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    icon: <XCircle className="w-3.5 h-3.5 text-rose-400" />,
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/40',
    icon: <XCircle className="w-3.5 h-3.5 text-zinc-400" />,
  },
  refunded: {
    label: 'Refunded',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    icon: <RefreshCw className="w-3.5 h-3.5 text-sky-400" />,
  },
};

export const TopUpView: React.FC<TopUpViewProps> = ({
  userProfile,
  moneyNGN,
  compact = false,
  initialVerifyRef,
  onClearInitialVerifyRef,
  onAccountUpdated,
  onShowToast,
  triggerSound,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [config, setConfig] = useState<TopUpPublicConfig | null>(null);
  const [transactions, setTransactions] = useState<TopUpTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedPkg, setSelectedPkg] = useState<TopUpPackage | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<TopUpPaymentMethod>('card');
  const [guardianConfirmed, setGuardianConfirmed] = useState(false);
  const [isInitiating, setIsInitiating] = useState(false);
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);

  // Active status/checkout view (pending, success, failed, cancelled, refunded)
  const [activeTx, setActiveTx] = useState<TopUpTransaction | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [historyDetailTx, setHistoryDetailTx] = useState<TopUpTransaction | null>(null);

  const effectiveNGN = minorToMajorNumber(parseMinorString(userProfile?.ngnKobo, moneyNGN));

  const onAccountUpdatedRef = useRef(onAccountUpdated);
  const onShowToastRef = useRef(onShowToast);
  const triggerSoundRef = useRef(triggerSound);
  const userNgnKoboRef = useRef(userProfile?.ngnKobo);
  useEffect(() => {
    onAccountUpdatedRef.current = onAccountUpdated;
    onShowToastRef.current = onShowToast;
    triggerSoundRef.current = triggerSound;
    userNgnKoboRef.current = userProfile?.ngnKobo;
  });

  const isSafeCheckoutUrl = (raw?: string): boolean => {
    if (!raw) return false;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const loadAll = useCallback(async () => {
    if (TOP_UP_COMING_SOON) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const cfg = await fetchTopUpConfig();
      setConfig(cfg);
      if (userProfile?.uid) {
        setLoadingHistory(true);
        try {
          const hist = await fetchTopUpHistory();
          setTransactions(hist.transactions);
          if (hist.account && hist.account.ngnKobo && hist.account.ngnKobo !== userNgnKoboRef.current) {
            onAccountUpdatedRef.current?.(hist.account);
          }
        } catch {
          // Guest or offline fallback leaves history empty until authenticated
        } finally {
          setLoadingHistory(false);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load Top Up right now.');
    } finally {
      setLoading(false);
    }
  }, [userProfile?.uid]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyRef = useCallback(
    async (reference: string) => {
      if (!reference) return;
      setIsVerifying(true);
      setErrorMsg(null);
      try {
        const res = await verifyTopUpTransaction(reference);
        if (res.transaction) {
          setActiveTx(res.transaction);
          setTransactions((prev) => {
            const exists = prev.some((t) => t.reference === res.transaction!.reference);
            return exists
              ? prev.map((t) => (t.reference === res.transaction!.reference ? res.transaction! : t))
              : [res.transaction!, ...prev];
          });
        }
        if (res.ok && res.transaction?.status === 'successful') {
          if (res.account) onAccountUpdatedRef.current?.(res.account);
          if (!res.alreadyProcessed) {
            triggerSoundRef.current?.('success');
            onShowToastRef.current?.(
              `Top Up verified! +${formatNaira(res.transaction.totalVirtualCashNGN)} credited to your Naija Life balance.`
            );
          }
        } else if (!res.ok) {
          setErrorMsg(res.error || 'Could not confirm payment yet.');
          triggerSoundRef.current?.('alert');
        } else if (res.transaction?.status === 'pending') {
          onShowToastRef.current?.('Payment is still pending verification. Please try again in a moment.');
        } else if (res.transaction?.status === 'failed') {
          triggerSoundRef.current?.('alert');
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Verification failed.');
      } finally {
        setIsVerifying(false);
      }
    },
    []
  );

  // Auto-verify when returning from hosted payment gateway redirect
  useEffect(() => {
    if (!initialVerifyRef) return;
    handleVerifyRef(initialVerifyRef).finally(() => {
      onClearInitialVerifyRef?.();
    });
  }, [initialVerifyRef, handleVerifyRef, onClearInitialVerifyRef]);

  const refreshHistory = async () => {
    if (!userProfile?.uid) return;
    setLoadingHistory(true);
    try {
      const hist = await fetchTopUpHistory();
      setTransactions(hist.transactions);
      if (hist.account && hist.account.ngnKobo && hist.account.ngnKobo !== userNgnKoboRef.current) {
        onAccountUpdatedRef.current?.(hist.account);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to refresh history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleStartCheckout = async () => {
    if (!selectedPkg) return;
    if (!userProfile?.uid) {
      setErrorMsg('Please sign in to purchase a Top Up package.');
      return;
    }
    if (!guardianConfirmed) {
      setErrorMsg('Please confirm that you are 18+ or have parent/guardian permission.');
      return;
    }
    setIsInitiating(true);
    setErrorMsg(null);
    setGatewayNotice(null);
    try {
      const res = await initiateTopUpCheckout({
        packageId: selectedPkg.id,
        paymentMethod,
        guardianConfirmed: true,
        returnUrl: typeof window !== 'undefined' ? window.location.href : undefined,
      });
      if (!res.ok) {
        if (res.gatewayConfigured === false) {
          setGatewayNotice(res.error || 'Payment gateway is not configured yet.');
        } else {
          setErrorMsg(res.error || 'Checkout could not be started.');
        }
        triggerSoundRef.current?.('alert');
        return;
      }
      if (res.transaction) {
        setActiveTx(res.transaction);
        setSelectedPkg(null);
        setGuardianConfirmed(false);
        setTransactions((prev) => [res.transaction!, ...prev.filter((t) => t.reference !== res.transaction!.reference)]);
        triggerSoundRef.current?.('coin');
      }
      if (isSafeCheckoutUrl(res.checkoutUrl) && typeof window !== 'undefined') {
        // Redirect seamlessly to provider hosted checkout (returns to ?topup_ref=...)
        window.location.assign(res.checkoutUrl!);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not initialize payment.');
      triggerSoundRef.current?.('alert');
    } finally {
      setIsInitiating(false);
    }
  };

  const handleCancelTx = async (reference: string) => {
    setIsCancelling(true);
    try {
      const res = await cancelTopUpTransaction(reference);
      if (res.ok && res.transaction) {
        setActiveTx(res.transaction);
        setTransactions((prev) =>
          prev.map((t) => (t.reference === res.transaction!.reference ? res.transaction! : t))
        );
        onShowToast?.('Pending payment cancelled.');
      } else {
        setErrorMsg(res.error || 'Could not cancel transaction.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not cancel transaction.');
    } finally {
      setIsCancelling(false);
    }
  };

  const renderStatusBadge = (status: TopUpStatus) => {
    const meta = STATUS_META[status] || STATUS_META.pending;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${meta.badgeClass}`}
      >
        {meta.icon}
        <span>{meta.label}</span>
      </span>
    );
  };

  if (TOP_UP_COMING_SOON) {
    return (
      <div className={`space-y-4 text-left ${compact ? 'pb-4' : ''}`}>
        {/* Balance Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-900 via-[#0d3b26] to-zinc-950 border border-emerald-400/30 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-emerald-300 text-[10px] font-bold uppercase tracking-widest">
                <Wallet className="w-3.5 h-3.5" />
                <span>Current Naija Life Balance</span>
              </div>
              <p className="text-xl sm:text-2xl font-black font-mono text-white mt-1">
                {formatNairaFromKobo(userProfile?.ngnKobo, effectiveNGN)}
              </p>
              <p className="text-[11px] text-emerald-200/80 mt-0.5">
                Fictional in-game currency · Linked to your Bank app
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-black uppercase tracking-wider shrink-0">
              Coming Soon
            </span>
          </div>
        </div>

        {/* Coming Soon Card */}
        <div className="rounded-2xl bg-zinc-900/95 border border-emerald-500/30 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/20 to-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto shadow-inner">
            <Sparkles className="w-7 h-7 text-amber-300" />
          </div>

          <div className="space-y-1.5 max-w-sm mx-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-black uppercase tracking-widest">
              <Clock className="w-3 h-3" />
              Coming Soon
            </span>
            <h3 className="text-lg font-black text-white pt-1">
              Top Up Is Launching Soon
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              We are finalizing secure Nigerian payment setup so you can safely buy virtual Naija Life cash with debit cards and bank transfers. Check back soon!
            </p>
          </div>

          <div className={`grid gap-2 pt-2 ${compact ? 'grid-cols-1' : 'grid-cols-2'} max-w-sm mx-auto`}>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center gap-2.5 text-left">
              <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="text-[11px] font-bold text-white">Debit Cards</div>
                <div className="text-[10px] text-zinc-500">Secure hosted checkout</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center gap-2.5 text-left">
              <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-[11px] font-bold text-white">Bank Transfer</div>
                <div className="text-[10px] text-zinc-500">Automatic crediting</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-zinc-400 gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        <span className="text-xs font-medium">Loading Top Up store...</span>
      </div>
    );
  }

  // Transaction detail overlay (from history)
  if (historyDetailTx) {
    return (
      <div className={`space-y-4 text-left ${compact ? 'p-1' : 'p-2'}`}>
        <button
          type="button"
          onClick={() => setHistoryDetailTx(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to History
        </button>

        <div className="rounded-2xl bg-zinc-900/90 border border-white/10 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Purchase Receipt
              </p>
              <h3 className="text-sm font-black text-white">{historyDetailTx.packageLabel}</h3>
            </div>
            {renderStatusBadge(historyDetailTx.status)}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10 text-xs">
            <div>
              <span className="text-[10px] text-zinc-400 block">Real-Money Paid</span>
              <span className="font-mono font-black text-amber-300">
                ₦{historyDetailTx.realPriceNGN.toLocaleString()} NGN
              </span>
            </div>
            <div>
              <span className="text-[10px] text-zinc-400 block">Virtual Game Cash</span>
              <span className="font-mono font-black text-emerald-400">
                {formatNaira(historyDetailTx.totalVirtualCashNGN)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-zinc-400 block">Payment Method</span>
              <span className="font-bold text-zinc-200">
                {historyDetailTx.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Debit Card'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-zinc-400 block">Provider / Mode</span>
              <span className="font-bold text-zinc-200 capitalize">
                {historyDetailTx.provider} ({historyDetailTx.gatewayMode})
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] text-zinc-400 block">Transaction Reference</span>
              <span className="font-mono text-[11px] text-white break-all select-all">
                {historyDetailTx.reference}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] text-zinc-400 block">Date &amp; Time</span>
              <span className="text-[11px] text-zinc-200">
                {new Date(historyDetailTx.createdAt).toLocaleString()}
              </span>
            </div>
            {historyDetailTx.failureReason && (
              <div className="col-span-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
                {historyDetailTx.failureReason}
              </div>
            )}
            {historyDetailTx.refundReason && (
              <div className="col-span-2 p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-[11px] text-sky-200">
                Refund reason: {historyDetailTx.refundReason}
              </div>
            )}
          </div>

          {historyDetailTx.status === 'pending' && (
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={isVerifying}
                onClick={async () => {
                  await handleVerifyRef(historyDetailTx.reference);
                  setHistoryDetailTx(null);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isVerifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Verify Status
              </button>
              {historyDetailTx.checkoutUrl && (
                <a
                  href={historyDetailTx.checkoutUrl}
                  className="py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Continue Checkout
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active post-checkout / verification result screen
  if (activeTx) {
    return (
      <div className={`space-y-4 text-left ${compact ? 'p-1' : 'p-2'}`}>
        <div className="rounded-2xl bg-zinc-900/95 border border-white/10 p-5 text-center space-y-3">
          {activeTx.status === 'successful' ? (
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            </div>
          ) : activeTx.status === 'pending' ? (
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto">
              {isVerifying ? (
                <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
              ) : (
                <Clock className="w-7 h-7 text-amber-400" />
              )}
            </div>
          ) : activeTx.status === 'refunded' ? (
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center mx-auto">
              <RefreshCw className="w-7 h-7 text-sky-400" />
            </div>
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center mx-auto">
              <XCircle className="w-7 h-7 text-rose-400" />
            </div>
          )}

          <div className="space-y-1">
            <h3 className="text-base font-black text-white">
              {activeTx.status === 'successful'
                ? 'Payment Verified & Credited!'
                : activeTx.status === 'pending'
                ? 'Awaiting Payment Verification'
                : activeTx.status === 'cancelled'
                ? 'Payment Cancelled'
                : activeTx.status === 'refunded'
                ? 'Payment Refunded'
                : 'Payment Failed'}
            </h3>
            <p className="text-xs text-zinc-400">
              {activeTx.status === 'successful'
                ? `${formatNaira(activeTx.totalVirtualCashNGN)} virtual game cash has been added to your Naija Life balance.`
                : activeTx.status === 'pending'
                ? 'Complete your payment at the secure checkout. Your balance updates automatically once the provider verifies payment.'
                : activeTx.failureReason || activeTx.refundReason || 'No virtual cash was credited for this attempt.'}
            </p>
          </div>

          <div className="rounded-xl bg-black/50 border border-white/10 p-3 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-zinc-400">Reference</span>
              <span className="font-mono text-white text-[11px]">{activeTx.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Package</span>
              <span className="font-bold text-white">{activeTx.packageLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Real Price</span>
              <span className="font-mono font-bold text-amber-300">
                ₦{activeTx.realPriceNGN.toLocaleString()} NGN
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Virtual Cash</span>
              <span className="font-mono font-bold text-emerald-400">
                {formatNaira(activeTx.totalVirtualCashNGN)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-zinc-400">Status</span>
              {renderStatusBadge(activeTx.status)}
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 text-left">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {activeTx.status === 'pending' && (
              <>
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => handleVerifyRef(activeTx.reference)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isVerifying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Check Status
                </button>
                {activeTx.checkoutUrl && (
                  <a
                    href={activeTx.checkoutUrl}
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Checkout
                  </a>
                )}
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => handleCancelTx(activeTx.reference)}
                  className="py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTx(null);
                setErrorMsg(null);
                setActiveTab(activeTx.status === 'successful' ? 'history' : 'store');
              }}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
            >
              {activeTx.status === 'successful' ? 'View Transaction History' : 'Back to Top Up Store'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-4 text-left ${compact ? 'pb-4' : ''}`}>
      {/* Balance Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-900 via-[#0d3b26] to-zinc-950 border border-emerald-400/30 p-4 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-emerald-300 text-[10px] font-bold uppercase tracking-widest">
              <Wallet className="w-3.5 h-3.5" />
              <span>Current Naija Life Balance</span>
            </div>
            <p className="text-xl sm:text-2xl font-black font-mono text-white mt-1">
              {formatNairaFromKobo(userProfile?.ngnKobo, effectiveNGN)}
            </p>
            <p className="text-[11px] text-emerald-200/80 mt-0.5">
              Fictional in-game currency · Linked to your Bank app
            </p>
          </div>
          <span
            className={`px-2 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border shrink-0 ${
              config?.gatewayMode === 'live' && config.livePaymentsAllowed
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : config?.gatewayMode === 'sandbox'
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                : 'bg-zinc-800 border-zinc-600 text-zinc-300'
            }`}
          >
            {config?.gatewayMode === 'live' && config.livePaymentsAllowed
              ? 'Live Checkout'
              : config?.gatewayMode === 'sandbox'
              ? 'Sandbox Mode'
              : 'Setup Needed'}
          </span>
        </div>

        {/* Clear currency separation & mode notice */}
        {config && (
          <div className="mt-3 pt-2.5 border-t border-white/10 flex items-start gap-2 text-[11px] text-zinc-200/90">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{config.sandboxNotice}</span>
          </div>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-900 border border-white/10">
        {[
          { id: 'store' as const, label: 'Packages', icon: <Sparkles className="w-3.5 h-3.5" /> },
          { id: 'history' as const, label: 'History', icon: <History className="w-3.5 h-3.5" /> },
          { id: 'help' as const, label: 'Support', icon: <HelpCircle className="w-3.5 h-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id === 'history') refreshHistory();
            }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-emerald-600 text-white shadow'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {gatewayNotice && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100 space-y-1">
          <div className="font-black flex items-center gap-1.5 text-amber-300">
            <Lock className="w-3.5 h-3.5" />
            <span>Payment Gateway Setup Required</span>
          </div>
          <p className="text-[11px] leading-relaxed text-amber-100/90">{gatewayNotice}</p>
        </div>
      )}

      {/* ==================== TAB 1: PACKAGES & CHECKOUT ==================== */}
      {activeTab === 'store' && (
        <div className="space-y-4">
          {!config?.topUpEnabled ? (
            <div className="p-6 rounded-2xl bg-zinc-900/90 border border-amber-500/30 text-center space-y-2">
              <AlertTriangle className="w-7 h-7 text-amber-400 mx-auto" />
              <h3 className="text-sm font-black text-white">Top Up Temporarily Paused</h3>
              <p className="text-xs text-zinc-400">
                Top Up purchases are currently paused by the administrator. Please check back later.
              </p>
            </div>
          ) : (
            <>
              {/* Currency Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-zinc-400">
                <span className="font-semibold text-amber-300">
                  Real Money Price: Nigerian Naira (₦)
                </span>
                <span className="font-semibold text-emerald-400">
                  Reward: Fictional In-Game Cash
                </span>
              </div>

              {/* Package Cards Grid */}
              <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {(config?.packages || []).map((pkg) => {
                  const isSelected = selectedPkg?.id === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      onClick={() => {
                        setSelectedPkg(pkg);
                        setErrorMsg(null);
                        setGatewayNotice(null);
                        triggerSound?.('coin');
                      }}
                      className={`relative rounded-2xl p-3.5 border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-950/60 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                          : 'bg-zinc-900/90 border-white/10 hover:border-emerald-400/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-black text-white">{pkg.label}</h4>
                          <p className="text-lg font-black font-mono text-emerald-400 mt-0.5">
                            {formatNaira(pkg.totalVirtualCashNGN)}
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            In-game virtual cash
                            {pkg.bonusCashNGN > 0 && (
                              <span className="text-emerald-300 font-bold">
                                {' '}(+{formatNaira(pkg.bonusCashNGN)} bonus)
                              </span>
                            )}
                          </p>
                        </div>
                        {pkg.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-black uppercase tracking-wide shrink-0">
                            {pkg.badge}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[9px] uppercase tracking-wider text-zinc-400 block">
                            Real Price (NGN)
                          </span>
                          <span className="text-sm font-black font-mono text-amber-300">
                            ₦{pkg.realPriceNGN.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPkg(pkg);
                            setErrorMsg(null);
                            setGatewayNotice(null);
                            triggerSound?.('coin');
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-500 text-black'
                              : 'bg-white/10 hover:bg-emerald-600 text-white'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Buy Now'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Payment Method & Secure Checkout Drawer */}
              {selectedPkg && (
                <div className="rounded-2xl bg-zinc-900 border-2 border-emerald-500/50 p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                        Checkout Summary
                      </span>
                      <h4 className="text-sm font-black text-white">
                        {selectedPkg.label} · {formatNaira(selectedPkg.totalVirtualCashNGN)} Game Cash
                      </h4>
                    </div>
                    <span className="text-sm font-black font-mono text-amber-300">
                      ₦{selectedPkg.realPriceNGN.toLocaleString()}
                    </span>
                  </div>

                  {/* Two payment methods */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                      Select Payment Method
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          paymentMethod === 'card'
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:border-white/25'
                        }`}
                      >
                        <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-xs font-black leading-tight">Debit Card</div>
                          <div className="text-[9px] text-zinc-400">Secure hosted</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          paymentMethod === 'bank_transfer'
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:border-white/25'
                        }`}
                      >
                        <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                          <div className="text-xs font-black leading-tight">Bank Transfer</div>
                          <div className="text-[9px] text-zinc-400">Auto-verified</div>
                        </div>
                      </button>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-relaxed pt-0.5">
                      {paymentMethod === 'card'
                        ? 'You will be redirected to the payment provider’s secure checkout. Naija Life never asks for or stores card numbers, CVVs, or PINs.'
                        : 'You will receive a unique payment reference or virtual transfer account on the provider checkout. Virtual cash credits automatically after bank verification.'}
                    </p>
                  </div>

                  {/* Age & Parent/Guardian Authorization */}
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-black/40 border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={guardianConfirmed}
                      onChange={(e) => setGuardianConfirmed(e.target.checked)}
                      className="mt-0.5 accent-emerald-500 w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <span className="text-[11px] text-zinc-300 leading-snug">
                      I understand this is a real Nigerian Naira (₦{selectedPkg.realPriceNGN.toLocaleString()}) purchase for fictional in-game cash, and I confirm I am 18+ or have parent/guardian authorization.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={isInitiating}
                    onClick={handleStartCheckout}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black font-black text-xs shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-60"
                  >
                    {isInitiating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Starting Secure Checkout...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          Pay ₦{selectedPkg.realPriceNGN.toLocaleString()} NGN via{' '}
                          {paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Debit Card'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: TRANSACTION HISTORY ==================== */}
      {activeTab === 'history' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black text-white">Your Top Up History</span>
            <button
              type="button"
              onClick={refreshHistory}
              disabled={loadingHistory}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${loadingHistory ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {!userProfile?.uid ? (
            <div className="p-6 rounded-2xl bg-zinc-900 border border-white/10 text-center text-xs text-zinc-400">
              Sign in to your Naija Life account to view your purchase history.
            </div>
          ) : transactions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-zinc-900 border border-white/10 text-center space-y-1.5">
              <History className="w-6 h-6 text-zinc-600 mx-auto" />
              <p className="text-xs font-bold text-zinc-300">No Top Up purchases yet</p>
              <p className="text-[11px] text-zinc-500">
                Completed, pending, and failed Top Up transactions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {transactions.map((tx) => (
                <div
                  key={tx.reference}
                  onClick={() => setHistoryDetailTx(tx)}
                  className="p-3 rounded-xl bg-zinc-900/90 border border-white/10 hover:border-emerald-400/40 cursor-pointer transition-colors space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-white">{tx.packageLabel}</div>
                      <div className="text-[10px] font-mono text-zinc-400">{tx.reference}</div>
                    </div>
                    {renderStatusBadge(tx.status)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/5">
                    <span className="font-mono text-amber-300 font-bold">
                      Paid: ₦{tx.realPriceNGN.toLocaleString()}
                    </span>
                    <span className="font-mono text-emerald-400 font-bold">
                      +{formatNaira(tx.totalVirtualCashNGN)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span>
                      {tx.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Debit Card'}
                    </span>
                    <span>{new Date(tx.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: HELP & PAYMENT SUPPORT ==================== */}
      {activeTab === 'help' && (
        <div className="space-y-3 text-xs text-zinc-300">
          <div className="rounded-2xl bg-zinc-900 border border-white/10 p-4 space-y-2">
            <h4 className="font-black text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              How Top Up Verification Works
            </h4>
            <p className="leading-relaxed text-zinc-400 text-[11px]">
              All payments are processed and verified directly by our configured Nigerian payment provider ({config?.provider || 'Paystack / Flutterwave'}). Your Naija Life cash balance is credited automatically only after independent server-side confirmation.
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-900 border border-white/10 p-4 space-y-2">
            <h4 className="font-black text-white">Payment Pending?</h4>
            <p className="leading-relaxed text-zinc-400 text-[11px]">
              Open the <strong className="text-white">History</strong> tab, tap your pending purchase, and press <strong className="text-emerald-400">Verify Status</strong>. We never credit accounts based on screenshots or chat messages—only verified payment-provider records.
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-900 border border-white/10 p-4 space-y-2">
            <h4 className="font-black text-white">Safety &amp; Age Policy</h4>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-zinc-400">
              <li>Never enter card PINs or CVVs inside Naija Life chat or forms.</li>
              <li>Real Nigerian Naira (₦) buys fictional in-game Naija Life cash.</li>
              <li>Players under 18 require parent or guardian authorization before purchasing.</li>
              <li>Refunds and reversals safely adjust only the purchasing account and leave an audit record.</li>
            </ul>
          </div>

          {config && (
            <div className="rounded-2xl bg-zinc-900 border border-white/10 p-4 space-y-1 text-[11px]">
              <div className="font-black text-white">Settlement Verification</div>
              <div className="text-zinc-400">
                Settlement Bank: <strong className="text-zinc-200">{config.settlementSummary.bankName}</strong> ({config.settlementSummary.accountNumberMasked})
              </div>
              <div className="text-zinc-400">
                Status:{' '}
                <strong className={config.settlementSummary.ownershipVerified ? 'text-emerald-400' : 'text-amber-300'}>
                  {config.settlementSummary.ownershipVerified
                    ? 'Verified for Live Payouts'
                    : 'Sandbox Mode (Pending Live Verification)'}
                </strong>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
