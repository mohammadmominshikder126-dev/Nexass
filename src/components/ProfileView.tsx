import {
  BarChart3,
  ChevronRight,
  CreditCard,
  FileText,
  Gift,
  Headphones,
  LogOut,
  Star,
  TrendingUp,
} from 'lucide-react';
import type { SubPage, TeamMember, UserProfile } from '../types';

interface ProfileViewProps {
  user: UserProfile;
  team: TeamMember[];
  onOpenSubPage: (page: SubPage) => void;
  onOpenEarning: () => void;
  onSignOut: () => void;
}

export function ProfileView({
  user,
  team,
  onOpenSubPage,
  onOpenEarning,
  onSignOut,
}: ProfileViewProps) {
  const levelStats = ([1, 2, 3] as const).map((lvl) => {
    const members = team.filter((m) => m.level === lvl);
    const validCount = members.filter((m) => m.validVip).length;
    const earnings = members.reduce((sum, m) => sum + m.commissionEarned, 0);
    const rate = lvl === 1 ? '10%' : lvl === 2 ? '5%' : '2%';
    return { level: lvl, rate, validCount, earnings };
  });

  const validUsers = team.filter((m) => m.validVip).length;

  const menuRows: { key: SubPage; label: string; icon: typeof Star; iconColor: string }[] = [
    { key: 'salary', label: 'Daily Salary Plan', icon: Star, iconColor: 'text-amber-400' },
    { key: 'gift', label: 'Gift Code', icon: Gift, iconColor: 'text-rose-500' },
    { key: 'bank-card', label: 'Bank Card Setup', icon: CreditCard, iconColor: 'text-emerald-400' },
    { key: 'account', label: 'Account Details', icon: BarChart3, iconColor: 'text-slate-300' },
    { key: 'records', label: 'Transaction History', icon: FileText, iconColor: 'text-sky-400' },
    { key: 'support', label: 'Customer Service', icon: Headphones, iconColor: 'text-cyan-400' },
  ];

  const botActive = Number(user.botBalance || 0) > 0;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Top Phone Header + Circular Earning Button */}
      <div className="flex items-center justify-between gap-4 pt-1">
        <div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white tracking-tight">
            {user.phone}
          </p>
          <p className="text-xs text-slate-400">Account ID / Mobile</p>
        </div>

        <button
          type="button"
          onClick={onOpenEarning}
          aria-label="Earning & Bot Wallet"
          className="w-11 h-11 rounded-full bg-[#111A2E] border border-slate-700 text-sky-400 flex items-center justify-center hover:bg-slate-800 transition-colors shrink-0"
        >
          <TrendingUp className="w-5 h-5" />
        </button>
      </div>

      {/* White Dual Wallet Card: Main Wallet & Bot Wallet */}
      <section className="bg-white text-slate-900 rounded-2xl grid grid-cols-2 divide-x divide-slate-200">
        <div className="p-4 sm:p-5 text-center">
          <p className="font-mono text-lg sm:text-xl font-bold text-slate-950 tabular-nums">
            BDT {user.rechargeBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Main Wallet</p>
          {user.lastBotProfit > 0 && (
            <p className="text-[10px] font-mono font-semibold text-emerald-600 mt-1">
              +BDT {user.lastBotProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })} last profit
            </p>
          )}
        </div>
        <div className="p-4 sm:p-5 text-center">
          <p className="font-mono text-lg sm:text-xl font-bold text-slate-950 tabular-nums">
            BDT {Number(user.botBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Bot Wallet</p>
          <p className="text-[10px] font-medium text-blue-600 mt-1">
            {botActive ? '24h Cycle Running (2x)' : 'Ready for Transfer'}
          </p>
        </div>
      </section>

      {/* Dual Pill Buttons: Recharge & Withdraw */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenSubPage('recharge')}
          className="min-h-[44px] py-2.5 px-4 rounded-full bg-[#111A2E] border border-slate-700 text-white font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all"
        >
          Recharge
        </button>
        <button
          type="button"
          onClick={() => onOpenSubPage('withdraw')}
          className="min-h-[44px] py-2.5 px-4 rounded-full bg-[#111A2E] border border-slate-700 text-white font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all"
        >
          Withdraw
        </button>
      </div>

      {/* Commission Rate Table Card */}
      <section className="rounded-2xl bg-[#101A30] border border-slate-800 overflow-hidden">
        <div className="grid grid-cols-3 px-4 py-3 border-b border-slate-800 text-xs font-medium text-slate-400">
          <span>Commission Rate</span>
          <span className="text-center">Valid Users</span>
          <span className="text-right">Earnings</span>
        </div>
        <div className="divide-y divide-slate-800/70">
          {levelStats.map((row) => (
            <div key={row.level} className="grid grid-cols-3 items-center px-4 py-3 text-xs sm:text-sm">
              <span className="text-slate-200 font-medium">
                Level {row.level} Team ({row.rate})
              </span>
              <span className="text-center font-mono text-slate-200 tabular-nums">
                {row.validCount}
              </span>
              <span className="text-right font-mono font-semibold text-white tabular-nums">
                {row.earnings.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Valid Users & Invited Earnings Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 text-center">
          <p className="font-mono text-xl font-bold text-white tabular-nums">{validUsers}</p>
          <p className="text-xs text-slate-400 mt-0.5">Valid Users</p>
        </div>
        <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 text-center">
          <p className="font-mono text-xl font-bold text-white tabular-nums">
            BDT {user.invitedEarnings.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Referral Earnings</p>
        </div>
      </div>

      {/* Action Menu Card */}
      <section className="rounded-2xl bg-[#101A30] border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
        {menuRows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.key}
              type="button"
              onClick={() => onOpenSubPage(row.key)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-800/60 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 shrink-0 ${row.iconColor}`} />
                <span className="text-sm font-medium text-white">{row.label}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-800/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <LogOut className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-sm font-medium text-slate-300">Sign Out / Switch Account</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
        </button>
      </section>
    </div>
  );
}
