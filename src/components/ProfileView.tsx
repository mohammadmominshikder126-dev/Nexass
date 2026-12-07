import { useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Gem,
  Headphones,
  LogOut,
  Package,
  Upload,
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

export function ProfileView({
  user,
  team,
  transactions,
  onOpenSubPage,
  onOpenEarning,
  onOpenTeam,
  onSignOut,
}: ProfileViewProps) {
  const [copied, setCopied] = useState(false);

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

  // Real Withdraw, Today Profit & Total Profit from transactions & profile
  const todayKey = new Date().toISOString().slice(0, 10);
  const profitTypes = new Set(['Bot Profit', 'Referral Bonus', 'Daily Salary', 'Gift Code', 'Rank Reward']);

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

  const inviteUrl = `${window.location.origin}/?ref=${encodeURIComponent(user.referralCode)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const quickActions = [
    { label: 'My Orders', icon: Package, onClick: onOpenEarning },
    { label: 'My Bill', icon: Wallet, onClick: () => onOpenSubPage('records') },
    { label: 'My Team', icon: Users, onClick: onOpenTeam },
    { label: 'Info', icon: CreditCard, onClick: () => onOpenSubPage('account') },
  ];

  const validTeamCount = team.filter((m) => m.validVip).length;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Top-Left User Name & Registration Number Last Digits */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              {displayName}
            </h1>
            <span className="font-mono text-xs sm:text-sm font-semibold text-sky-400 tabular-nums">
              **** {lastDigits}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Registered Account · {validTeamCount} Valid Team Members
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[38px] px-3 rounded-xl bg-[#101A30] border border-slate-800 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* VIP LEVEL Progress Card */}
      <section className="rounded-2xl bg-gradient-to-br from-[#131B2E] via-[#101829] to-[#0B111F] border border-slate-800 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-wide text-amber-300">
                <Gem className="w-4 h-4 text-amber-400" />
                <span>VIP LEVEL</span>
              </span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs font-bold text-slate-200">
                VIP {vipLevel}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-500"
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

          {/* Golden VIP Emblem */}
          <div className="shrink-0 w-16 h-16 flex items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-[0_6px_14px_rgba(245,158,11,0.35)]">
              <defs>
                <linearGradient id="vipGoldFace" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FDE68A" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
              </defs>
              <ellipse cx="40" cy="68" rx="18" ry="4" fill="#0F172A" opacity="0.8" />
              <polygon points="40,12 64,26 60,54 36,64 18,48 22,22" fill="url(#vipGoldFace)" stroke="#FEF3C7" strokeWidth="1.5" />
              <polyline points="33,31 33,45 47,45" fill="none" stroke="#FFFBEB" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Recharge & Withdrawal Dual Action Bar */}
      <section className="rounded-2xl bg-[#111829] border border-slate-800 grid grid-cols-2 divide-x divide-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenSubPage('recharge')}
          className="min-h-[54px] px-4 py-3 flex items-center justify-center gap-2.5 hover:bg-slate-800/60 active:scale-[0.99] transition-all"
        >
          <span className="w-8 h-8 rounded-full bg-white text-amber-500 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </span>
          <span className="text-sm font-semibold text-amber-300">Recharge</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSubPage('withdraw')}
          className="min-h-[54px] px-4 py-3 flex items-center justify-center gap-2.5 hover:bg-slate-800/60 active:scale-[0.99] transition-all"
        >
          <span className="w-8 h-8 rounded-full bg-white text-blue-600 flex items-center justify-center shrink-0">
            <Upload className="w-4 h-4" />
          </span>
          <span className="text-sm font-semibold text-amber-300">Withdrawal</span>
        </button>
      </section>

      {/* Invite / Account Address Copy Bar */}
      <section className="rounded-xl bg-[#101828] border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <p className="text-xs text-indigo-300 font-mono truncate">
          {user.payoutAccount
            ? `${user.payoutMethod}: ${user.payoutAccount} · Ref ${user.referralCode}`
            : `Invite ID: ${user.referralCode} · ${inviteUrl}`}
        </p>
        <button
          type="button"
          onClick={handleCopyInvite}
          className="min-h-[34px] px-3.5 rounded-lg bg-[#2A2D1E] border border-amber-400/30 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#3A3E28] shrink-0 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </section>

      {/* Dual Wallet Cards: MAIN & BOT WALLET */}
      <section className="grid grid-cols-2 gap-3">
        {/* MAIN Wallet Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#171C28] to-[#0E131E] border border-slate-800 p-4 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-slate-300">MAIN</span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">**** {lastDigits}</span>
          </div>

          <div className="my-3">
            <p className="text-[10px] font-medium tracking-wider text-slate-500">BALANCE</p>
            <p className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5">
              BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Main Wallet</span>
            <Gem className="w-4 h-4 text-slate-300" />
          </div>
        </div>

        {/* BOT WALLET / TRADING Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#142038] to-[#0E1629] border border-sky-500/25 p-4 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-sky-300">TRADING BOT</span>
            <span className="font-mono text-[10px] font-semibold text-emerald-400">
              {botActive ? '24H ON' : 'READY'}
            </span>
          </div>

          <div className="my-3">
            <p className="text-[10px] font-medium tracking-wider text-slate-400">BOT BALANCE</p>
            <p className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5">
              BDT {botBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Cycle 24h · 2x</span>
            <button
              type="button"
              onClick={onOpenEarning}
              className="text-sky-400 font-semibold hover:underline"
            >
              Open Bot
            </button>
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

      {/* Bottom 4 Circular/Squircle Icons: My Orders, My Bill, My Team, Info */}
      <section className="rounded-2xl bg-[#0F172A]/80 border border-slate-800/90 p-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex flex-col items-center gap-2 py-1 group min-h-[44px]"
              >
                <span className="w-12 h-12 rounded-2xl bg-[#1B2234] border border-slate-700/80 text-white flex items-center justify-center group-hover:border-sky-400/60 group-hover:bg-[#232D45] group-active:scale-95 transition-all">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200 leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Secondary Utilities (Bank Card & Live Support) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenSubPage('bank-card')}
          className="min-h-[44px] rounded-xl bg-[#101829] border border-slate-800 px-3.5 flex items-center justify-center gap-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
        >
          <CreditCard className="w-4 h-4 text-emerald-400" />
          <span>Bank Card Setup</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSubPage('support')}
          className="min-h-[44px] rounded-xl bg-[#101829] border border-slate-800 px-3.5 flex items-center justify-center gap-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
        >
          <Headphones className="w-4 h-4 text-sky-400" />
          <span>Live Support</span>
        </button>
      </div>
    </div>
  );
}
