/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  TrendingUp,
  RefreshCw,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Star,
  BookOpen,
  CheckCircle2,
  Search,
  BarChart3,
} from 'lucide-react';
import { UserProfile } from '../types/game';
import { formatNaira, formatCAD } from '../utils/formatNaira';
import { getAuthBearerHeaders } from '../services/economyService';
import {
  ACADEMY_LESSONS,
  buildFallbackMarketSnapshot,
} from '../data/simMarketCatalog';
import {
  safeFetchApiJson,
  staticExecuteInvestTrade,
  staticGetInvestSnapshot,
} from '../utils/staticApiFallback';

export interface InvestAppProps {
  userProfile?: UserProfile;
  currentStateId?: string;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

interface MarketAsset {
  symbol: string;
  name: string;
  market: 'NGX' | 'TSX' | 'GLOBAL' | 'FX';
  currency: 'NGN' | 'CAD';
  basePrice: number;
  currentPrice: number;
  sector?: string;
  desc: string;
  series: Array<{ t: string; price: number }>;
}

interface Holding {
  symbol: string;
  currency: 'NGN' | 'CAD';
  quantity: number;
  avgCost: number;
  realizedPnl: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnl: number;
}

interface MarketOrder {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  unitPrice: number;
  totalMajor: number;
  currency: 'NGN' | 'CAD';
  pnlMajor?: number;
  timestamp: number;
}

function InteractiveAreaChart({
  series,
  positive,
  currency,
}: {
  series: Array<{ t: string; price: number }>;
  positive: boolean;
  currency: 'NGN' | 'CAD';
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!series || series.length < 2) return null;

  const points = series.map((s) => s.price);
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 260;
  const h = 76;

  const coordsList = series.map((s, i) => {
    const x = (i / (series.length - 1)) * w;
    const y = h - 10 - ((s.price - min) / span) * (h - 20);
    return { x, y, price: s.price, t: s.t };
  });

  const polylineStr = coordsList.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaStr = `0,${h} ${polylineStr} ${w},${h}`;
  const stroke = positive ? '#34d399' : '#fb7185';
  const fill = positive ? 'rgba(52, 211, 153, 0.14)' : 'rgba(251, 113, 133, 0.14)';
  const activePt = hoverIdx !== null ? coordsList[hoverIdx] : coordsList[coordsList.length - 1];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400">
        <span>
          Low: <strong className="text-zinc-200">{currency === 'CAD' ? formatCAD(min) : formatNaira(min)}</strong>
        </span>
        <span>
          {activePt.t}:{' '}
          <strong className="text-cyan-300">{currency === 'CAD' ? formatCAD(activePt.price) : formatNaira(activePt.price)}</strong>
        </span>
        <span>
          High: <strong className="text-zinc-200">{currency === 'CAD' ? formatCAD(max) : formatNaira(max)}</strong>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-20 overflow-visible select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <polygon points={areaStr} fill={fill} />
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylineStr}
        />
        {coordsList.map((pt, idx) => (
          <g key={pt.t + idx}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoverIdx === idx ? 4.2 : 2.2}
              fill={hoverIdx === idx ? '#ffffff' : stroke}
              stroke={stroke}
              strokeWidth="1.2"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(idx)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

function getChangePct(asset: MarketAsset): number {
  const first = asset.series?.[0]?.price || asset.basePrice || asset.currentPrice;
  if (!first) return 0;
  return Number((((asset.currentPrice - first) / first) * 100).toFixed(2));
}

export const InvestApp: React.FC<InvestAppProps> = ({
  userProfile,
  onUpdateProfile,
  onShowToast,
  triggerSound,
}) => {
  const fallback = useMemo(() => buildFallbackMarketSnapshot(), []);
  const storageUid = userProfile?.uid || 'guest';

  const [tab, setTab] = useState<'markets' | 'portfolio' | 'watchlist' | 'orders' | 'academy'>('markets');
  const [marketFilter, setMarketFilter] = useState<'ALL' | 'NGX' | 'TSX' | 'GLOBAL' | 'FX'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [assets, setAssets] = useState<MarketAsset[]>(fallback.quotes);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [orders, setOrders] = useState<MarketOrder[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('MTNN');
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [qtyInput, setQtyInput] = useState<number>(10);
  const [syncing, setSyncing] = useState(true);
  const [busy, setBusy] = useState(false);

  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`naija_invest_watch_${storageUid}`);
      const parsed = raw ? JSON.parse(raw) : ['MTNN', 'USD/NGN', 'SHOP.TO'];
      return Array.isArray(parsed) ? parsed : ['MTNN', 'USD/NGN'];
    } catch {
      return ['MTNN', 'USD/NGN'];
    }
  });

  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`naija_invest_acad_${storageUid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [activeLessonId, setActiveLessonId] = useState<string>(ACADEMY_LESSONS[0].id);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);

  const toggleWatchlist = (symbol: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol];
      try {
        localStorage.setItem(`naija_invest_watch_${storageUid}`, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const loadMarket = useCallback(async () => {
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/invest/snapshot', { headers });
      const data = res.apiAvailable ? res.data : staticGetInvestSnapshot(userProfile);
      if (data?.success) {
        if (Array.isArray(data.quotes) && data.quotes.length > 0) {
          setAssets(data.quotes);
        }
        setHoldings(Array.isArray(data.holdings) ? data.holdings : []);
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      }
    } catch {
      const snap = staticGetInvestSnapshot(userProfile);
      setAssets(snap.quotes);
      setHoldings(snap.holdings);
      setOrders(snap.orders);
    } finally {
      setSyncing(false);
    }
  }, [userProfile]);

  useEffect(() => {
    loadMarket();
    const timer = window.setInterval(loadMarket, 20000);
    return () => window.clearInterval(timer);
  }, [loadMarket]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.symbol === selectedSymbol) || assets[0] || null,
    [assets, selectedSymbol]
  );

  const holdingsBySymbol = useMemo(() => {
    const map: Record<string, Holding> = {};
    for (const h of holdings) map[h.symbol] = h;
    return map;
  }, [holdings]);

  const portfolioTotals = useMemo(() => {
    let valNGN = 0;
    let valCAD = 0;
    let unrealizedNGN = 0;
    let unrealizedCAD = 0;
    let realizedNGN = 0;
    let realizedCAD = 0;
    for (const h of holdings) {
      if (h.currency === 'CAD') {
        valCAD += h.marketValue;
        unrealizedCAD += h.unrealizedPnl;
        realizedCAD += h.realizedPnl;
      } else {
        valNGN += h.marketValue;
        unrealizedNGN += h.unrealizedPnl;
        realizedNGN += h.realizedPnl;
      }
    }
    return { valNGN, valCAD, unrealizedNGN, unrealizedCAD, realizedNGN, realizedCAD };
  }, [holdings]);

  const handleOrder = async () => {
    if (!selectedAsset) return;
    if (!Number.isFinite(qtyInput) || qtyInput <= 0) {
      onShowToast?.('Enter a positive unit/share quantity.');
      return;
    }
    setBusy(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/invest/trade', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          symbol: selectedAsset.symbol,
          side: orderSide,
          quantity: qtyInput,
          requestId: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      const data = res.apiAvailable
        ? res.data
        : staticExecuteInvestTrade(userProfile, {
            symbol: selectedAsset.symbol,
            side: orderSide,
            quantity: qtyInput,
          });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Simulated order rejected.');
        triggerSound?.('alert');
        return;
      }
      if (data.account && userProfile && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          receipts: data.account.receipts,
        });
      }
      if (data.snapshot) {
        if (Array.isArray(data.snapshot.quotes) && data.snapshot.quotes.length > 0) {
          setAssets(data.snapshot.quotes);
        }
        setHoldings(data.snapshot.holdings || []);
        setOrders(data.snapshot.orders || []);
      }
      onShowToast?.(
        `Simulated ${orderSide.toUpperCase()} executed: ${qtyInput} ${selectedAsset.symbol} @ ${
          selectedAsset.currency === 'CAD' ? formatCAD(selectedAsset.currentPrice) : formatNaira(selectedAsset.currentPrice)
        }`
      );
      triggerSound?.('coin');
    } catch {
      onShowToast?.('Market trade server unavailable. Check connection.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      const matchMarket = marketFilter === 'ALL' || a.market === marketFilter;
      const matchSearch =
        !q ||
        a.symbol.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.sector || '').toLowerCase().includes(q);
      return matchMarket && matchSearch;
    });
  }, [assets, marketFilter, searchQuery]);

  const holdingsList = holdings.filter((h) => h.quantity > 0 || h.realizedPnl !== 0);
  const watchlistAssets = assets.filter((a) => watchlist.includes(a.symbol));

  return (
    <div className="space-y-3">
      {/* Simulated Educational Trading Disclosure */}
      <div className="p-3 rounded-2xl bg-gradient-to-r from-cyan-950/90 via-zinc-950 to-black border border-cyan-500/40 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-cyan-200 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <span>Naija &amp; Global Sim Exchange</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[9px] font-mono font-black">
            SIMULATED GAME MARKET
          </span>
        </div>
        <p className="text-[10px] text-zinc-300 flex items-start gap-1.5 leading-snug">
          <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
          <span>
            All equities, index ETFs, and Forex pairs use <strong>simulated virtual market prices</strong> and your in-game currency for financial education &amp; strategy practice.
          </span>
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="grid grid-cols-5 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-[9px] font-bold">
        {[
          { id: 'markets', label: 'Markets' },
          { id: 'portfolio', label: `Portfolio (${holdingsList.length})` },
          { id: 'watchlist', label: `Watch (${watchlistAssets.length})` },
          { id: 'orders', label: 'Orders' },
          { id: 'academy', label: 'Academy' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`py-1.5 rounded-lg cursor-pointer truncate px-1 ${
              tab === t.id ? 'bg-cyan-500 text-black font-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {syncing && (
        <div className="text-[10px] text-cyan-300 font-mono flex items-center justify-end gap-1">
          <RefreshCw className="w-3 h-3 animate-spin" /> Syncing live portfolio...
        </div>
      )}

      {/* TAB 1: MARKETS & FOREX DESK */}
      {tab === 'markets' && (
        <div className="space-y-3">
          {selectedAsset && (() => {
            const changePct = getChangePct(selectedAsset);
            const isWatched = watchlist.includes(selectedAsset.symbol);
            return (
              <div className="p-3.5 rounded-2xl bg-zinc-950 border border-cyan-500/30 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <span>{selectedAsset.symbol}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-cyan-300 font-mono">
                        {selectedAsset.market}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleWatchlist(selectedAsset.symbol)}
                        title={isWatched ? 'Remove from watchlist' : 'Add to watchlist'}
                        className="cursor-pointer"
                      >
                        <Star className={`w-3.5 h-3.5 ${isWatched ? 'text-amber-400 fill-amber-400' : 'text-zinc-500'}`} />
                      </button>
                    </div>
                    <div className="text-[10px] text-zinc-400">{selectedAsset.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono font-black text-white">
                      {selectedAsset.currency === 'CAD'
                        ? formatCAD(selectedAsset.currentPrice)
                        : formatNaira(selectedAsset.currentPrice)}
                    </div>
                    <div
                      className={`text-[10px] font-mono font-bold flex items-center justify-end ${
                        changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {changePct >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                      {changePct >= 0 ? '+' : ''}
                      {changePct}%
                    </div>
                  </div>
                </div>

                <InteractiveAreaChart
                  series={selectedAsset.series}
                  positive={changePct >= 0}
                  currency={selectedAsset.currency}
                />

                <p className="text-[10px] text-zinc-400">{selectedAsset.desc}</p>

                <div className="grid grid-cols-2 gap-1 bg-zinc-900 p-1 rounded-xl text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setOrderSide('buy')}
                    className={`py-1.5 rounded-lg cursor-pointer ${
                      orderSide === 'buy' ? 'bg-emerald-500 text-black font-black' : 'text-zinc-400'
                    }`}
                  >
                    BUY {selectedAsset.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderSide('sell')}
                    className={`py-1.5 rounded-lg cursor-pointer ${
                      orderSide === 'sell' ? 'bg-rose-500 text-white font-black' : 'text-zinc-400'
                    }`}
                  >
                    SELL ({holdingsBySymbol[selectedAsset.symbol]?.quantity || 0} owned)
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(Math.max(0, Number(e.target.value)))}
                    className="w-24 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOrder}
                    className={`flex-1 py-2 rounded-xl font-black text-xs cursor-pointer ${
                      orderSide === 'buy' ? 'bg-emerald-500 text-black' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {busy ? 'Executing...' : orderSide === 'buy' ? 'Simulate Buy' : 'Simulate Sell'}{' '}
                    {selectedAsset.currency === 'CAD'
                      ? formatCAD(qtyInput * selectedAsset.currentPrice)
                      : formatNaira(qtyInput * selectedAsset.currentPrice)}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Search & Exchange Filters */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search NGX, TSX, ETFs, or Forex pairs..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500"
            />
          </div>

          <div className="flex gap-1 flex-wrap">
            {(['ALL', 'NGX', 'TSX', 'GLOBAL', 'FX'] as const).map((mf) => (
              <button
                key={mf}
                type="button"
                onClick={() => setMarketFilter(mf)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  marketFilter === mf ? 'bg-cyan-500 text-black font-black' : 'bg-zinc-900 text-zinc-400'
                }`}
              >
                {mf === 'FX' ? 'FOREX DESK' : mf}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {filteredAssets.map((a) => {
              const changePct = getChangePct(a);
              const isWatched = watchlist.includes(a.symbol);
              return (
                <div
                  key={a.symbol}
                  onClick={() => setSelectedSymbol(a.symbol)}
                  className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer ${
                    selectedAsset?.symbol === a.symbol
                      ? 'bg-cyan-950/30 border-cyan-400/60'
                      : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div>
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <span>{a.symbol}</span>
                      <span className="text-[9px] text-zinc-400 font-mono">({a.market})</span>
                      {isWatched && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                    </div>
                    <div className="text-[10px] text-zinc-400">{a.name}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-bold text-white">
                      {a.currency === 'CAD' ? formatCAD(a.currentPrice) : formatNaira(a.currentPrice)}
                    </div>
                    <div className={`text-[10px] ${changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {changePct >= 0 ? '+' : ''}
                      {changePct}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PORTFOLIO & P&L */}
      {tab === 'portfolio' && (
        <div className="space-y-2.5">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-cyan-500/30 grid grid-cols-2 gap-2 text-[10px] font-mono">
            <div>
              <div className="text-zinc-400">NGN Portfolio Value</div>
              <div className="text-xs font-black text-white">{formatNaira(portfolioTotals.valNGN)}</div>
              <div className={portfolioTotals.unrealizedNGN >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                Unrealized: {portfolioTotals.unrealizedNGN >= 0 ? '+' : ''}
                {formatNaira(portfolioTotals.unrealizedNGN)}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">CAD Portfolio Value</div>
              <div className="text-xs font-black text-white">{formatCAD(portfolioTotals.valCAD)}</div>
              <div className={portfolioTotals.unrealizedCAD >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                Unrealized: {portfolioTotals.unrealizedCAD >= 0 ? '+' : ''}
                {formatCAD(portfolioTotals.unrealizedCAD)}
              </div>
            </div>
          </div>

          {holdingsList.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
              <BarChart3 className="w-7 h-7 text-cyan-500/60 mx-auto" />
              <p>No active positions yet. Practice with simulated NGX, TSX, or Forex pairs in Markets.</p>
            </div>
          ) : (
            holdingsList.map((h) => {
              const fmt = (n: number) => (h.currency === 'CAD' ? formatCAD(n) : formatNaira(n));
              return (
                <div key={h.symbol} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black text-white">
                      {h.symbol} · {h.quantity} units
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(h.symbol);
                        setOrderSide('sell');
                        setQtyInput(Math.max(1, h.quantity));
                        setTab('markets');
                      }}
                      className="px-2.5 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold cursor-pointer"
                    >
                      Trade
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-zinc-400">
                    <span>Avg: {fmt(h.avgCost)}</span>
                    <span className={h.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      Unreal: {h.unrealizedPnl >= 0 ? '+' : ''}
                      {fmt(h.unrealizedPnl)}
                    </span>
                    <span className={h.realizedPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      Realized: {fmt(h.realizedPnl)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: WATCHLIST */}
      {tab === 'watchlist' && (
        <div className="space-y-2">
          {watchlistAssets.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800">
              Tap the star icon on any asset to pin it to your Watchlist.
            </div>
          ) : (
            watchlistAssets.map((a) => {
              const changePct = getChangePct(a);
              return (
                <div key={a.symbol} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-black text-white">{a.symbol} · {a.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {a.currency === 'CAD' ? formatCAD(a.currentPrice) : formatNaira(a.currentPrice)} ({changePct >= 0 ? '+' : ''}{changePct}%)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(a.symbol);
                        setTab('markets');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500 text-black font-black text-[10px] cursor-pointer"
                    >
                      Open Chart
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWatchlist(a.symbol)}
                      className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-700 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: ORDER HISTORY */}
      {tab === 'orders' && (
        <div className="space-y-1.5">
          {orders.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800">
              No simulated market orders executed yet.
            </div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex justify-between items-center text-xs">
                <div>
                  <div className="font-bold text-white uppercase">
                    {o.side} {o.quantity} {o.symbol}
                  </div>
                  <div className="text-[10px] text-zinc-500 font-mono">
                    {new Date(o.timestamp).toLocaleString()}
                  </div>
                </div>
                <span className="font-mono font-bold text-cyan-300">
                  {o.currency === 'CAD' ? formatCAD(o.totalMajor) : formatNaira(o.totalMajor)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: FINANCIAL & TRADING ACADEMY */}
      {tab === 'academy' && (
        <div className="space-y-2.5">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-emerald-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-black text-white">Market &amp; Forex Academy</span>
            </div>
            <span className="text-[10px] font-mono text-emerald-300">
              {completedLessons.length}/{ACADEMY_LESSONS.length} Passed
            </span>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {ACADEMY_LESSONS.map((l, idx) => {
              const done = completedLessons.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setActiveLessonId(l.id);
                    setQuizChoice(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 cursor-pointer border ${
                    activeLessonId === l.id
                      ? 'bg-emerald-500 text-black border-emerald-400 font-black'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                  }`}
                >
                  {done ? '✓ ' : ''}Lesson {idx + 1}: {l.category}
                </button>
              );
            })}
          </div>

          {(() => {
            const lesson = ACADEMY_LESSONS.find((l) => l.id === activeLessonId) || ACADEMY_LESSONS[0];
            const isCompleted = completedLessons.includes(lesson.id);
            return (
              <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white">{lesson.title}</span>
                  <span className="text-[9px] font-mono text-cyan-300">{lesson.duration}</span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">{lesson.summary}</p>
                <ul className="space-y-1.5 text-[10px] text-zinc-300 list-disc pl-4">
                  {lesson.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-zinc-800 space-y-2">
                  <div className="text-[10px] font-black text-amber-300">Quick Knowledge Check:</div>
                  <p className="text-[11px] text-white font-semibold">{lesson.quizQuestion}</p>
                  <div className="space-y-1.5">
                    {lesson.quizOptions.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQuizChoice(idx)}
                        className={`w-full text-left px-3 py-2 rounded-xl text-[10px] border cursor-pointer ${
                          quizChoice === idx
                            ? 'bg-cyan-950/60 border-cyan-400 text-white font-bold'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={quizChoice === null}
                    onClick={() => {
                      if (quizChoice === lesson.correctIndex) {
                        if (!completedLessons.includes(lesson.id)) {
                          const next = [...completedLessons, lesson.id];
                          setCompletedLessons(next);
                          try {
                            localStorage.setItem(`naija_invest_acad_${storageUid}`, JSON.stringify(next));
                          } catch {
                            // ignore
                          }
                        }
                        onShowToast?.('Correct! Academy module marked complete.');
                        triggerSound?.('success');
                      } else {
                        onShowToast?.('Not quite — review the bullet points above and try again.');
                        triggerSound?.('alert');
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-black text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {isCompleted ? 'Completed (Re-check Answer)' : 'Submit Answer'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
