import { useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Gem,
  Headphones,
  Info,
  LogOut,
  Package,
  Receipt,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type { SubPage, TeamMember, TransactionRecord, UserProfile } from '../types';

interface ProfileViewProps {
  user: UserProfile;
  team: TeamMember[];
  transactions: TransactionRecord[];
  onOpenSubPage: (page: SubPage) => void;
  onOpenEarning: () => void;
  onOpenTeam: () => void;
  onSignOut: () => void;
}

const ANIME_AVATAR_IMAGE = '/src/assets/images/anime_profile_avatar_1796683840235.jpg';
const COVER_BANNER_IMAGE = '/src/assets/images/profile_cover_banner_1796683841368.jpg';

export function ProfileView({
  user,
  team,
  transactions,
  onOpenSubPage,
  onOpenEarning,
  onOpenTeam,
  onSignOut,
}: ProfileViewProps) {
  const [copiedName, setCopiedName] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const mainBalance = Number(user.rechargeBalance || 0);
  const botBalance = Number(user.botBalance || 0);
  const botActive = botBalance > 0;

  const cleanPhone = (user.phone || '').replace(/\D/g, '');
  const lastDigits = cleanPhone.slice(-4) || '0000';
  const displayName = (user.fullName || '').trim() || 'Nexas Member';

  // VIP progress based on combined wallet + total profit
  const totalVolume = mainBalance + botBalance + Number(user.totalBotProfit || 0);
  const vipLevel =
    totalVolume >= 50000 ? 4 : totalVolume >= 15000 ? 3 : totalVolume >= 5000 ? 2 : totalVolume >= 500 ? 1 : 0;
  const vipTarget = vipLevel === 0 ? 500 : vipLevel === 1 ? 5000 : vipLevel === 2 ? 15000 : 50000;
  const vipPct = Math.min(100, Math.max(6, (totalVolume / vipTarget) * 100));

  // Real Deposit, Withdraw, Today Profit & Total Profit from transactions & profile
  const todayKey = new Date().toISOString().slice(0, 10);
  const profitTypes = new Set(['Bot Profit', 'Referral Bonus', 'Daily Salary', 'Gift Code', 'Rank Reward']);

  const totalDepositAmount = transactions
    .filter((t) => t.type === 'Recharge' && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalWithdrawAmount = transactions
    .filter((t) => t.type === 'Withdraw' && t.status !== 'Rejected')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const todayProfitAmount = transactions
    .filter((t) => profitTypes.has(t.type) && t.createdAt.slice(0, 10) === todayKey)
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const txProfitTotal = transactions
    .filter((t) => profitTypes.has(t.type))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalProfitAmount = Math.max(
    txProfitTotal,
    Number(user.totalBotProfit || 0) + Number(user.invitedEarnings || 0)
  );

  const handleCopyUsername = async () => {
    try {
      await navigator.clipboard.writeText(displayName);
    } catch {
      // Ignore clipboard failure
    }
    setCopiedName(true);
    setTimeout(() => setCopiedName(false), 2000);
  };

  const quickActions = [
    {
      label: 'My Orders',
      icon: Package,
      onClick: onOpenEarning,
      boxClass:
        'rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-950/50 border border-amber-300/30',
    },
    {
      label: 'My Bill',
      icon: Receipt,
      onClick: () => onOpenSubPage('records'),
      boxClass:
        'rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-950/50 border border-sky-300/30',
    },
    {
      label: 'My Team',
      icon: Users,
      onClick: onOpenTeam,
      boxClass:
        'rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-lg shadow-violet-950/50 border border-violet-300/30',
    },
    {
      label: 'Info',
      icon: Info,
      onClick: () => onOpenSubPage('account'),
      boxClass:
        'rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-950/50 border border-rose-300/30',
    },
    {
      label: 'Bank Card',
      icon: CreditCard,
      onClick: () => onOpenSubPage('bank-card'),
      boxClass:
        'rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-lg shadow-emerald-950/50 border border-emerald-300/30',
    },
  ];

  const validTeamCount = team.filter((m) => m.validVip).length;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Facebook-style Profile Cover Banner + Anime Avatar + Username + Copy */}
      <section className="rounded-2xl overflow-hidden bg-[#0F172A] border border-slate-800">
        {/* Cover Banner Behind Profile */}
        <div className="relative h-28 sm:h-36 w-full bg-[#090F1D] overflow-hidden">
          {!bannerError ? (
            <img
              src={COVER_BANNER_IMAGE}
              alt="Profile cover banner"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-[#0B1325] via-[#13294B] to-[#064E3B]" />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-transparent to-black/25"
            aria-hidden="true"
          />
        </div>

        {/* Overlapping Anime Avatar + Username + Copy Option Side-by-Side */}
        <div className="px-4 pb-4 -mt-9 sm:-mt-11 relative z-10 flex items-end gap-3.5 sm:gap-4">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full ring-4 ring-[#0F172A] bg-[#101A30] overflow-hidden shrink-0 shadow-xl">
            {!avatarError ? (
              <img
                src={ANIME_AVATAR_IMAGE}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-sky-500 to-blue-700 text-white">
                <User className="w-9 h-9" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 pb-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                {displayName}
              </h1>
              <button
                type="button"
                onClick={handleCopyUsername}
                aria-label="Copy username"
                className="min-h-[28px] px-2.5 rounded-lg bg-[#1B253B] border border-slate-700 hover:border-sky-400 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 transition-colors shrink-0"
              >
                {copiedName ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-sky-400" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs mt-0.5 flex-wrap">
              <span className="font-mono font-semibold text-sky-400 tabular-nums">
                **** {lastDigits}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-400">{validTeamCount} Valid Team Members</span>
            </div>
          </div>
        </div>
      </section>

      {/* VIP LEVEL Progress Card (Green VIP Icon) */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0E1E1A] via-[#101829] to-[#0B111F] border border-emerald-500/25 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-wide text-emerald-400">
                <Gem className="w-4 h-4 text-emerald-400" />
                <span>VIP LEVEL</span>
              </span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 font-mono text-xs font-bold text-emerald-300">
                VIP {vipLevel}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-300 transition-all duration-500"
                style={{ width: `${vipPct}%` }}
              />
            </div>

            <p className="text-xs text-slate-300 tabular-nums">
              Current progress{' '}
              <span className="font-mono font-semibold text-white">
                BDT {totalVolume.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>{' '}
              /{' '}
              <span className="font-mono text-slate-400">
                BDT {vipTarget.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </p>
          </div>

          {/* Green VIP Emblem */}
          <div className="shrink-0 w-16 h-16 flex items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-[0_6px_14px_rgba(16,185,129,0.45)]">
              <defs>
                <linearGradient id="vipGreenFace" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6EE7B7" />
                  <stop offset="50%" stopColor="#10B981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
              </defs>
              <ellipse cx="40" cy="68" rx="18" ry="4" fill="#064E3B" opacity="0.7" />
              <polygon points="40,12 64,26 60,54 36,64 18,48 22,22" fill="url(#vipGreenFace)" stroke="#A7F3D0" strokeWidth="1.5" />
              <polyline points="33,31 33,45 47,45" fill="none" stroke="#ECFDF5" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Dual Wallet Cards: Dark Black Main Wallet & Green Bot Wallet */}
      <section className="grid grid-cols-2 gap-3">
        {/* MAIN Wallet Card — Dark Black */}
        <div className="rounded-2xl bg-gradient-to-br from-[#090B10] to-[#030407] border border-slate-800 p-4 flex flex-col justify-between min-h-[156px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-200">
              <span className="w-6 h-6 rounded-md bg-black border border-slate-700 text-white flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5" />
              </span>
              <span>MAIN</span>
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">**** {lastDigits}</span>
          </div>

          <div className="my-2.5">
            <p className="text-[10px] font-medium tracking-wider text-slate-500">MAIN WALLET</p>
            <p className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5 truncate">
              BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 truncate">Total Deposit</span>
            <span className="font-mono font-semibold text-white tabular-nums shrink-0">
              BDT {totalDepositAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* BOT WALLET Card — Green */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-[#073B2A] to-[#042419] border border-emerald-500/40 p-4 flex flex-col justify-between min-h-[156px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-200">
              <span className="w-6 h-6 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5" />
              </span>
              <span>BOT</span>
            </span>
            <span className="font-mono text-[10px] font-semibold text-emerald-300">
              {botActive ? '24H ON' : 'READY'}
            </span>
          </div>

          <div className="my-2.5">
            <p className="text-[10px] font-medium tracking-wider text-emerald-300/75">BOT BALANCE</p>
            <p className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5 truncate">
              BDT {botBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="pt-2 border-t border-emerald-500/25 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-emerald-200/80 truncate">Total Earning</span>
            <span className="font-mono font-semibold text-emerald-300 tabular-nums shrink-0">
              BDT {totalProfitAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </section>

      {/* Withdraw / Today Profit / Total Profit Strip */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#11192C] border border-slate-800 p-3 flex flex-col justify-between">
          <p className="text-[11px] text-slate-400 truncate">Withdraw</p>
          <p className="font-mono text-sm sm:text-base font-extrabold text-amber-400 tabular-nums mt-2">
            BDT {totalWithdrawAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="rounded-2xl bg-[#11192C] border border-slate-800 p-3 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-300 truncate">Today Profit</p>
            <p className="font-mono text-sm font-extrabold text-amber-400 tabular-nums mt-0.5 truncate">
              BDT {todayProfitAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#11192C] border border-slate-800 p-3 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-300 truncate">Total Profit</p>
            <p className="font-mono text-sm font-extrabold text-amber-400 tabular-nums mt-0.5 truncate">
              BDT {totalProfitAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>
        </div>
      </section>

      {/* 5 Distinctly Styled Icons: My Orders, My Bill, My Team, Info, Bank Card */}
      <section className="rounded-2xl bg-[#0F172A]/85 border border-slate-800/90 p-3.5 sm:p-4">
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 text-center">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex flex-col items-center gap-1.5 py-1 group min-h-[44px]"
              >
                <span
                  className={`w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center group-hover:scale-105 group-active:scale-95 transition-transform ${item.boxClass}`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[10px] sm:text-xs font-medium text-slate-200 leading-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Row: Sign Out (Left) & Customer Support (Right) */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[46px] rounded-xl bg-[#101829] border border-slate-800 px-3.5 flex items-center justify-center gap-2 text-xs font-semibold text-rose-300 hover:text-rose-200 hover:border-rose-500/40 transition-colors"
        >
          <LogOut className="w-4 h-4 text-rose-400" />
          <span>Sign Out</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSubPage('support')}
          className="min-h-[46px] rounded-xl bg-[#101829] border border-slate-800 px-3.5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-200 hover:text-white hover:border-sky-500/40 transition-colors"
        >
          <Headphones className="w-4 h-4 text-sky-400" />
          <span>Customer Support</span>
        </button>
      </div>
    </div>
  );
}
