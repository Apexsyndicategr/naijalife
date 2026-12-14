/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SimAssetQuote {
  symbol: string;
  name: string;
  market: 'NGX' | 'TSX' | 'GLOBAL' | 'FX';
  currency: 'NGN' | 'CAD';
  basePrice: number;
  volatility: number;
  sector: string;
  desc: string;
}

export interface AcademyLesson {
  id: string;
  title: string;
  category: 'Stocks' | 'Forex' | 'Risk' | 'NGX & TSX';
  duration: string;
  summary: string;
  bullets: string[];
  quizQuestion: string;
  quizOptions: string[];
  correctIndex: number;
}

export const SIM_MARKET_ASSETS: SimAssetQuote[] = [
  // NGX Simulated Equities
  { symbol: 'DANGCEM', name: 'Dangote Cement PLC', market: 'NGX', currency: 'NGN', basePrice: 485.0, volatility: 0.032, sector: 'Industrials', desc: 'Simulated NGX industrial cement manufacturing leader.' },
  { symbol: 'MTNN', name: 'MTN Nigeria Telecom', market: 'NGX', currency: 'NGN', basePrice: 238.5, volatility: 0.038, sector: 'Telecoms', desc: 'Simulated NGX mobile & fintech infrastructure stock.' },
  { symbol: 'GTCO', name: 'Guaranty Trust HoldCo', market: 'NGX', currency: 'NGN', basePrice: 61.2, volatility: 0.042, sector: 'Banking', desc: 'Simulated NGX tier-1 banking group.' },
  { symbol: 'SEPLAT', name: 'Seplat Energy PLC', market: 'NGX', currency: 'NGN', basePrice: 3920.0, volatility: 0.045, sector: 'Energy', desc: 'Simulated NGX upstream oil & gas producer.' },
  { symbol: 'ZENITH', name: 'Zenith Bank PLC', market: 'NGX', currency: 'NGN', basePrice: 46.8, volatility: 0.036, sector: 'Banking', desc: 'Simulated NGX corporate & retail bank.' },
  { symbol: 'AIRTELAFRI', name: 'Airtel Africa PLC', market: 'NGX', currency: 'NGN', basePrice: 2150.0, volatility: 0.034, sector: 'Telecoms', desc: 'Simulated pan-African telecom & mobile money operator.' },
  { symbol: 'NESTLE', name: 'Nestle Nigeria PLC', market: 'NGX', currency: 'NGN', basePrice: 910.0, volatility: 0.029, sector: 'Consumer Goods', desc: 'Simulated NGX FMCG consumer staple.' },

  // TSX Simulated Canadian Equities
  { symbol: 'RY.TO', name: 'Royal Bank of Canada', market: 'TSX', currency: 'CAD', basePrice: 174.5, volatility: 0.024, sector: 'Banking', desc: 'Simulated TSX flagship chartered bank.' },
  { symbol: 'SHOP.TO', name: 'Shopify Canada Inc.', market: 'TSX', currency: 'CAD', basePrice: 142.8, volatility: 0.055, sector: 'Technology', desc: 'Simulated TSX global commerce software equity.' },
  { symbol: 'ENB.TO', name: 'Enbridge Pipelines', market: 'TSX', currency: 'CAD', basePrice: 59.4, volatility: 0.022, sector: 'Energy', desc: 'Simulated TSX North American energy pipeline network.' },
  { symbol: 'XIU.TO', name: 'S&P/TSX 60 Index ETF', market: 'TSX', currency: 'CAD', basePrice: 38.9, volatility: 0.018, sector: 'Index ETF', desc: 'Simulated broad Canadian 60-company ETF.' },
  { symbol: 'TD.TO', name: 'Toronto-Dominion Bank', market: 'TSX', currency: 'CAD', basePrice: 84.2, volatility: 0.026, sector: 'Banking', desc: 'Simulated TSX North American retail bank.' },

  // Global Simulated Equities / ETFs
  { symbol: 'GLB.TECH', name: 'Global Tech Innovation ETF', market: 'GLOBAL', currency: 'CAD', basePrice: 218.4, volatility: 0.044, sector: 'Global ETF', desc: 'Simulated global semiconductor & cloud technology basket.' },
  { symbol: 'AFRO.ETF', name: 'West Africa Growth Basket', market: 'GLOBAL', currency: 'NGN', basePrice: 1245.0, volatility: 0.031, sector: 'Regional ETF', desc: 'Simulated diversified West African blue-chip index.' },

  // Simulated Forex Trading Desk
  { symbol: 'USD/NGN', name: 'FX Simulator: USD/NGN', market: 'FX', currency: 'NGN', basePrice: 1485.0, volatility: 0.028, sector: 'Currency Pair', desc: 'Simulated US Dollar vs Nigerian Naira spot practice pair.' },
  { symbol: 'CAD/NGN', name: 'FX Simulator: CAD/NGN', market: 'FX', currency: 'NGN', basePrice: 1076.0, volatility: 0.027, sector: 'Currency Pair', desc: 'Simulated Canadian Dollar vs Nigerian Naira spot practice pair.' },
  { symbol: 'GBP/NGN', name: 'FX Simulator: GBP/NGN', market: 'FX', currency: 'NGN', basePrice: 1890.0, volatility: 0.03, sector: 'Currency Pair', desc: 'Simulated British Pound vs Nigerian Naira spot practice pair.' },
  { symbol: 'EUR/NGN', name: 'FX Simulator: EUR/NGN', market: 'FX', currency: 'NGN', basePrice: 1605.0, volatility: 0.026, sector: 'Currency Pair', desc: 'Simulated Euro vs Nigerian Naira spot practice pair.' },
  { symbol: 'USD/CAD', name: 'FX Simulator: USD/CAD', market: 'FX', currency: 'CAD', basePrice: 1.38, volatility: 0.015, sector: 'Currency Pair', desc: 'Simulated US Dollar vs Canadian Dollar spot practice pair.' },
];

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'acad_1',
    title: 'Equities & Market Capitalization (NGX vs TSX)',
    category: 'NGX & TSX',
    duration: '3 min read',
    summary: 'Learn how simulated stock prices move with demand, earnings outlook, and index ETF diversification.',
    bullets: [
      'A stock represents partial ownership in a listed company on the Nigerian Exchange (NGX) or Toronto Stock Exchange (TSX).',
      'Index ETFs like XIU.TO or AFRO.ETF bundle multiple companies together to reduce single-company concentration risk.',
      'Always compare unrealized gains (paper value) against realized gains (locked profit after selling).',
    ],
    quizQuestion: 'What is the primary advantage of buying a broad Index ETF instead of a single stock?',
    quizOptions: [
      'Instant diversification across multiple companies',
      'Guaranteed zero price fluctuations',
      'Bypassing currency conversion fees permanently',
    ],
    correctIndex: 0,
  },
  {
    id: 'acad_2',
    title: 'Understanding Simulated Forex Currency Pairs',
    category: 'Forex',
    duration: '4 min read',
    summary: 'How quote currencies work in pairs like USD/NGN, CAD/NGN, and USD/CAD.',
    bullets: [
      'The first currency is the Base currency (e.g., USD in USD/NGN); the second is the Quote currency (NGN).',
      'If USD/NGN rises from 1,485 to 1,520, it takes more Naira to buy 1 US Dollar.',
      'This desk uses simulated virtual prices and your in-game balance strictly for risk-free practice.',
    ],
    quizQuestion: 'In the pair CAD/NGN = 1,076, which currency is the Base currency?',
    quizOptions: ['NGN (Nigerian Naira)', 'CAD (Canadian Dollar)', 'USD (US Dollar)'],
    correctIndex: 1,
  },
  {
    id: 'acad_3',
    title: 'Position Sizing & Risk Management',
    category: 'Risk',
    duration: '3 min read',
    summary: 'Protect your bank balance by sizing trades prudently and using your watchlist before buying.',
    bullets: [
      'Never commit 100% of your liquid cash into a single high-volatility ticker.',
      'Track volatility ratings before placing larger orders in high-beta tech or FX pairs.',
      'Dollar-cost averaging spreads entries over time instead of guessing the exact bottom.',
    ],
    quizQuestion: 'What does higher volatility in a simulated asset imply?',
    quizOptions: [
      'Wider price swings over short intervals',
      'Fixed daily dividends paid in gold',
      'The asset cannot be sold once purchased',
    ],
    correctIndex: 0,
  },
  {
    id: 'acad_4',
    title: 'Reading Price Charts & Trend Signals',
    category: 'Stocks',
    duration: '3 min read',
    summary: 'Spot momentum, support ranges, and percentage change across recent intervals.',
    bullets: [
      'Green upward slopes indicate short-term positive momentum relative to the window start.',
      'Checking average cost vs live quote helps decide whether to take partial profit or hold.',
      'Use Watchlists to monitor target entry prices without rushing into an order.',
    ],
    quizQuestion: 'If Live Price is above your Average Cost, what is your position status?',
    quizOptions: [
      'Positive unrealized P&L',
      'Automatic order cancellation',
      'Negative realized loss',
    ],
    correctIndex: 0,
  },
];

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getSimulatedQuotePrice(
  asset: SimAssetQuote,
  bucketMs: number = Math.floor(Date.now() / 60000)
): number {
  let factor = 1;
  for (let i = 4; i >= 0; i--) {
    const h = deterministicHash(`${asset.symbol}_${bucketMs - i}`);
    const pct = ((h % 1000) / 1000 - 0.495) * 2 * asset.volatility * 0.45;
    factor *= 1 + pct;
  }
  const price = asset.basePrice * factor;
  return asset.symbol === 'USD/CAD' ? Number(price.toFixed(4)) : Number(price.toFixed(2));
}

export function getSimulatedPriceSeries(
  asset: SimAssetQuote,
  points = 16
): Array<{ t: string; price: number }> {
  const nowBucket = Math.floor(Date.now() / 60000);
  const out: Array<{ t: string; price: number }> = [];
  for (let i = points - 1; i >= 0; i--) {
    const b = nowBucket - i;
    out.push({
      t: i === 0 ? 'Now' : `-${i}m`,
      price: getSimulatedQuotePrice(asset, b),
    });
  }
  return out;
}

export function buildFallbackMarketSnapshot() {
  const quotes = SIM_MARKET_ASSETS.map((a) => ({
    ...a,
    currentPrice: getSimulatedQuotePrice(a),
    series: getSimulatedPriceSeries(a, 16),
  }));
  return {
    disclaimer: 'Simulated Virtual Market & Forex Simulator — Educational Practice & In-Game Virtual Economy Only.',
    quotes,
  };
}
