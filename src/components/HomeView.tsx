import { useEffect, useState } from 'react';
import { Banknote, Headphones, TrendingUp, Wallet } from 'lucide-react';
import { BESTBUY_LOGO_IMAGE, DEFAULT_HERO_BANNERS, HERO_BANNER_IMAGE } from '../data/plans';
import type { HeroBanner, LiveFeedItem } from '../types';

interface HomeViewProps {
  banners?: HeroBanner[];
  siteName?: string;
  logoUrl?: string;
  liveFeed?: LiveFeedItem[];
  mainBalance?: number;
  onOpenRecharge: () => void;
  onOpenWithdraw: () => void;
  onOpenEarning: () => void;
  onOpenTeam: () => void;
  onOpenSupport: () => void;
}

interface MarketAsset {
  symbol: string;
  price: number;
  decimals: number;
  delta: number;
  pct: number;
  bg: string;
  glyph: string;
}

const INITIAL_TICKER: MarketAsset[] = [
  { symbol: 'ETH', price: 2939.07, decimals: 2, delta: 8.72, pct: 0.30, bg: 'bg-[#627EEA]', glyph: '◆' },
  { symbol: 'SOL', price: 124.46, decimals: 2, delta: 0.22, pct: 0.18, bg: 'bg-[#14F195] text-slate-950', glyph: 'S' },
  { symbol: 'XRP', price: 1.9088, decimals: 4, delta: 0.01, pct: 0.25, bg: 'bg-white text-slate-950', glyph: 'X' },
];

const INITIAL_MARKET_LIST: {
  symbol: string;
  price: number;
  decimals: number;
  badgeBg: string;
  glyph: string;
}[] = [
  { symbol: 'LTC', price: 69.57, decimals: 2, badgeBg: 'bg-slate-400 text-slate-950', glyph: 'Ł' },
  { symbol: 'ADA', price: 0.35, decimals: 2, badgeBg: 'bg-[#0033AD] text-white', glyph: 'A' },
  { symbol: 'XRP', price: 1.91, decimals: 2, badgeBg: 'bg-white text-slate-950', glyph: 'X' },
  { symbol: 'LINK', price: 11.90, decimals: 2, badgeBg: 'bg-[#2A5ADA] text-white', glyph: '⬡' },
  { symbol: 'BTC', price: 88420.00, decimals: 2, badgeBg: 'bg-[#F7931A] text-white', glyph: '₿' },
];

export function HomeView({
  banners,
  siteName = 'Bestbuy.com',
  logoUrl,
  liveFeed = [],
  mainBalance = 0,
  onOpenRecharge,
  onOpenWithdraw,
  onOpenEarning,
  onOpenTeam,
  onOpenSupport,
}: HomeViewProps) {
  const activeBanners = banners && banners.length > 0 ? banners : DEFAULT_HERO_BANNERS;
  const [slideIndex, setSlideIndex] = useState(0);
  const [bannerError, setBannerError] = useState(false);
  const [ticker, setTicker] = useState<MarketAsset[]>(INITIAL_TICKER);
  const [marketList, setMarketList] = useState(INITIAL_MARKET_LIST);

  const safeIndex = slideIndex % activeBanners.length;
  const currentSlide = activeBanners[safeIndex] || DEFAULT_HERO_BANNERS[0];

  useEffect(() => {
    setSlideIndex(0);
  }, [activeBanners.length]);

  useEffect(() => {
    setBannerError(false);
  }, [currentSlide.imageUrl]);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeBanners.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [activeBanners.length]);

  // Subtle live numeric tick for market tickers
  useEffect(() => {
    const interval = setInterval(() => {
      setTicker((prev) =>
        prev.map((item) => {
          const jitter = (Math.random() - 0.45) * (item.price * 0.0008);
          const nextPrice = Math.max(0.01, Number((item.price + jitter).toFixed(item.decimals)));
          return {
            ...item,
            price: nextPrice,
          };
        })
      );
      setMarketList((prev) =>
        prev.map((row) => {
          const jitter = (Math.random() - 0.45) * (row.price * 0.0006);
          return {
            ...row,
            price: Math.max(0.01, Number((row.price + jitter).toFixed(row.decimals))),
          };
        })
      );
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  const feedRows = liveFeed.length > 0 ? [...liveFeed, ...liveFeed] : [];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Hero Carousel Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#0046BE]/70 bg-[#002366] h-[185px] sm:h-[240px] flex items-end sm:items-center shadow-xl shadow-[#00143D]/60">
        {!bannerError ? (
          <img
            src={currentSlide.imageUrl || HERO_BANNER_IMAGE}
            alt={currentSlide.title}
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0046BE] via-[#002D72] to-[#001742]" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#00184D]/90 via-[#002E7D]/55 to-[#0046BE]/25"
          aria-hidden="true"
        />

        {/* Bestbuy.com Logo Badge in Banner Top-Left */}
        <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-2 rounded-xl bg-white/95 backdrop-blur-md border border-[#FFF200] px-2.5 py-1 shadow-md">
          <img
            src={logoUrl && logoUrl.trim() ? logoUrl.trim() : BESTBUY_LOGO_IMAGE}
            alt={`${siteName} logo`}
            className="h-5 sm:h-6 w-auto object-contain"
          />
          <span className="font-display text-xs sm:text-sm font-extrabold text-[#002D72] tracking-tight pr-0.5">
            {siteName}
          </span>
        </div>

        {/* Main Wallet Balance in Banner Top-Right */}
        <div className="absolute top-3 right-3 z-20 rounded-xl bg-[#001A4D]/85 backdrop-blur-md border border-[#FFF200]/40 px-3 py-1.5 text-right shadow-md">
          <p className="text-[10px] font-semibold text-[#FFF200] leading-none">Main Wallet</p>
          <p className="font-mono text-xs sm:text-sm font-extrabold text-white tabular-nums mt-1 leading-none">
            BDT {Number(mainBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="relative z-10 px-4 sm:px-8 max-w-md pr-28 sm:pr-8 pb-7 sm:pb-0 pt-10 sm:pt-4">
          <h1 className="font-display text-lg sm:text-3xl font-extrabold text-white leading-tight whitespace-pre-line [text-wrap:balance] drop-shadow">
            {currentSlide.title}
          </h1>
          <p className="text-[11px] sm:text-sm text-[#FFF200] font-medium mt-1 drop-shadow">
            {currentSlide.subtitle}
          </p>
        </div>

        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
          {activeBanners.map((b, idx) => (
            <button
              key={b.id || idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setSlideIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                safeIndex === idx ? 'w-5 bg-[#FFF200]' : 'w-1.5 bg-white/55'
              }`}
            />
          ))}
        </div>
      </section>

      {/* Quick Action Tiles: Distinct Shapes & Colors */}
      <section aria-label="Quick actions" className="grid grid-cols-4 gap-2 sm:gap-4">
        <button
          type="button"
          onClick={onOpenRecharge}
          className="group min-h-[84px] sm:min-h-[98px] rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] hover:border-emerald-400/60 active:scale-[0.98] transition-all p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2"
        >
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-950/60 border border-emerald-300/30 group-hover:scale-105 transition-transform">
            <Wallet className="w-5 h-5" />
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-emerald-200 whitespace-nowrap">
            Recharge
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenWithdraw}
          className="group min-h-[84px] sm:min-h-[98px] rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] hover:border-amber-400/60 active:scale-[0.98] transition-all p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2"
        >
          <span className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-950/60 border border-amber-300/30 group-hover:scale-105 transition-transform">
            <Banknote className="w-5 h-5" />
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-amber-200 whitespace-nowrap">
            Withdraw
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenEarning}
          className="group min-h-[84px] sm:min-h-[98px] rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] hover:border-violet-400/60 active:scale-[0.98] transition-all p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2"
        >
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-950/60 border border-violet-300/30 group-hover:scale-105 transition-transform">
            <TrendingUp className="w-5 h-5" />
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-violet-200 whitespace-nowrap">
            Earning Bot
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSupport}
          className="group min-h-[84px] sm:min-h-[98px] rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] hover:border-rose-400/60 active:scale-[0.98] transition-all p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2"
        >
          <span className="w-11 h-11 rounded-2xl rounded-tr-md bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shadow-lg shadow-rose-950/60 border border-rose-300/30 group-hover:scale-105 transition-transform">
            <Headphones className="w-5 h-5" />
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-rose-200 text-center leading-tight">
            Support
          </span>
        </button>
      </section>

      {/* Market Ticker Strip (ETH / SOL / XRP) */}
      <section
        aria-label="Live Market Ticker"
        className="rounded-2xl bg-[#091940] border border-[#1B3B82] px-3 sm:px-5 py-3 grid grid-cols-3 divide-x divide-[#1B3B82]"
      >
        {ticker.map((item) => (
          <div key={item.symbol} className="px-2 sm:px-4 first:pl-0 last:pr-0 min-w-0">
            <div className="flex items-center gap-1.5 mb-1">
              <span
                className={`w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${item.bg}`}
              >
                {item.glyph}
              </span>
              <span className="text-xs font-semibold text-slate-300">{item.symbol}</span>
            </div>
            <p className="font-mono text-sm sm:text-base font-bold text-white tabular-nums truncate">
              {item.price.toLocaleString('en-US', {
                minimumFractionDigits: item.decimals,
                maximumFractionDigits: item.decimals,
              })}
            </p>
            <p className="font-mono text-[10px] sm:text-[11px] font-medium text-emerald-400 tabular-nums truncate">
              +{item.delta.toFixed(2)} (+{item.pct.toFixed(2)}%)
            </p>
          </div>
        ))}
      </section>

      {/* Invite Friends & Get VIP Promo Card */}
      <button
        type="button"
        onClick={onOpenTeam}
        className="w-full text-left rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] hover:border-[#FFF200]/50 p-5 sm:p-6 flex items-center justify-between gap-4 transition-colors"
      >
        <div className="space-y-1.5 max-w-[62%]">
          <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug">
            Invite 5 friends and get
          </h2>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums">
            6 USDT
          </p>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed pt-1">
            Share your invitation link and earn 10%, 5% &amp; 2% commissions directly in your Main Wallet.
          </p>
        </div>

        {/* Custom Gold VIP Crown on Cyan Holographic Pedestal */}
        <div className="shrink-0 w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center" aria-hidden="true">
          <svg viewBox="0 0 120 120" className="w-full h-full">
            <defs>
              <radialGradient id="pedestalGlow" cx="50%" cy="65%" r="48%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="goldCrown" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="55%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#CA8A04" />
              </linearGradient>
              <linearGradient id="cyanBase" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#67E8F9" />
                <stop offset="100%" stopColor="#0891B2" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="66" r="50" fill="url(#pedestalGlow)" />
            {/* Cyan Ring & Base */}
            <ellipse cx="60" cy="94" rx="30" ry="8" fill="#0E7490" />
            <rect x="30" y="84" width="60" height="10" rx="4" fill="url(#cyanBase)" />
            <ellipse cx="60" cy="84" rx="30" ry="7" fill="#A5F3FC" />
            <ellipse cx="60" cy="68" rx="38" ry="11" fill="none" stroke="#22D3EE" strokeWidth="2.5" opacity="0.8" />
            <ellipse cx="60" cy="73" rx="32" ry="8" fill="none" stroke="#67E8F9" strokeWidth="1.5" opacity="0.6" />
            {/* Gold VIP Crown */}
            <path
              d="M34 58 L30 34 L48 45 L60 28 L72 45 L90 34 L86 58 Z"
              fill="url(#goldCrown)"
              stroke="#FEF08A"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="30" cy="33" r="3.5" fill="#FDE047" />
            <circle cx="60" cy="26" r="4" fill="#FDE047" />
            <circle cx="90" cy="33" r="3.5" fill="#FDE047" />
            <rect x="34" y="57" width="52" height="6" rx="3" fill="#EAB308" />
            <text
              x="60"
              y="54"
              textAnchor="middle"
              fill="#713F12"
              fontSize="11"
              fontWeight="800"
              fontFamily="Outfit, sans-serif"
            >
              VIP
            </text>
          </svg>
        </div>
      </button>

      {/* Crypto Market List Card (LTC / ADA / XRP / LINK / BTC) */}
      <section
        aria-label="Market Rates"
        className="rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] divide-y divide-[#1B3B82]/80 overflow-hidden"
      >
        {marketList.map((coin) => (
          <div
            key={coin.symbol}
            className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-extrabold shrink-0 ${coin.badgeBg}`}
              >
                {coin.glyph}
              </span>
              <span className="font-display text-sm sm:text-base font-semibold text-white tracking-wide">
                {coin.symbol}
              </span>
            </div>
            <span className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
              ${coin.price.toLocaleString('en-US', {
                minimumFractionDigits: coin.decimals,
                maximumFractionDigits: coin.decimals,
              })}
            </span>
          </div>
        ))}
      </section>

      {/* Live Sliding Feed: User Deposits, Commissions, Profits & Withdrawals */}
      <section
        aria-label="Live Platform Activity"
        className="rounded-2xl bg-[#0B1E4C] border border-[#1B3B82] overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#1B3B82] flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-white">
              Live User Activity
            </h2>
            <p className="text-[11px] text-slate-400">
              Real-time deposits, referral commissions, bot profits &amp; withdrawals
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold text-emerald-400">
            LIVE FEED
          </span>
        </div>

        {liveFeed.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Loading live user transactions...
          </div>
        ) : (
          <div className="h-64 overflow-hidden relative">
            <div className="animate-live-feed-up divide-y divide-slate-800/70">
              {feedRows.map((item, idx) => {
                const amountColor =
                  item.type === 'Withdraw'
                    ? 'text-amber-400'
                    : item.type === 'Commission'
                    ? 'text-sky-400'
                    : 'text-emerald-400';

                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs sm:text-sm">
                        <span className="font-mono font-semibold text-white">
                          {item.userMasked}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 font-medium">{item.type}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${amountColor}`}>
                        {item.type === 'Withdraw' ? '-' : '+'}BDT{' '}
                        {item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                        {new Date(item.createdAt).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
