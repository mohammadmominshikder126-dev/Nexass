import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Crown,
  Gift,
  Layers,
  TrendingUp,
  Users,
} from 'lucide-react';
import { RANK_REWARD_TIERS } from '../data/plans';
import type { TeamMember, UserProfile } from '../types';

type BonusChartPage = 'level1' | 'level2' | 'level3' | 'salary' | 'rank' | null;

interface BonusViewProps {
  user: UserProfile;
  team: TeamMember[];
  onClaimRank: (rankId: string) => Promise<void>;
  onClaimSalary: () => Promise<void>;
  onOpenTeam: () => void;
}

const LEVEL_1_CHART = [
  { rate: '10%', recharge: '10$', bonus: '1$' },
  { rate: '10%', recharge: '20$', bonus: '2$' },
  { rate: '10%', recharge: '30$', bonus: '3$' },
  { rate: '10%', recharge: '40$', bonus: '4$' },
  { rate: '10%', recharge: '50$', bonus: '5$' },
  { rate: '10%', recharge: '60$', bonus: '6$' },
  { rate: '10%', recharge: '70$', bonus: '7$' },
  { rate: '10%', recharge: '80$', bonus: '8$' },
  { rate: '10%', recharge: '90$', bonus: '9$' },
  { rate: '10%', recharge: '100$ - 100000$', bonus: '10% $' },
];

const LEVEL_2_CHART = [
  { rate: '5%', recharge: '20$', bonus: '1$' },
  { rate: '5%', recharge: '40$', bonus: '2$' },
  { rate: '5%', recharge: '60$', bonus: '3$' },
  { rate: '5%', recharge: '80$', bonus: '4$' },
  { rate: '5%', recharge: '100$', bonus: '5$' },
  { rate: '5%', recharge: '120$', bonus: '6$' },
  { rate: '5%', recharge: '140$', bonus: '7$' },
  { rate: '5%', recharge: '160$', bonus: '8$' },
  { rate: '5%', recharge: '180$', bonus: '9$' },
  { rate: '5%', recharge: '200$ - 100000$', bonus: '5% $' },
];

const LEVEL_3_CHART = [
  { rate: '2%', recharge: '50$', bonus: '1$' },
  { rate: '2%', recharge: '100$', bonus: '2$' },
  { rate: '2%', recharge: '150$', bonus: '3$' },
  { rate: '2%', recharge: '200$', bonus: '4$' },
  { rate: '2%', recharge: '250$', bonus: '5$' },
  { rate: '2%', recharge: '300$', bonus: '6$' },
  { rate: '2%', recharge: '350$', bonus: '7$' },
  { rate: '2%', recharge: '400$', bonus: '8$' },
  { rate: '2%', recharge: '450$', bonus: '9$' },
  { rate: '2%', recharge: '500$ - 100000$', bonus: '2% $' },
];

const DAILY_SALARY_CHART = [
  { active: '2', recharge: '20$', salary: '3$' },
  { active: '3', recharge: '50$', salary: '10$' },
  { active: '5', recharge: '80$', salary: '15$' },
  { active: '8', recharge: '130$', salary: '25$' },
  { active: '11', recharge: '200$', salary: '45$' },
  { active: '15', recharge: '350$', salary: '70$' },
  { active: '20', recharge: '500$', salary: '150$' },
  { active: '25', recharge: '1,000$', salary: '250$' },
  { active: '32', recharge: '2,000$', salary: '600$' },
  { active: '40', recharge: '4,000$', salary: '1,200$' },
  { active: '60', recharge: '10,000$', salary: '4,000$' },
];

const CHART_CARDS: {
  id: Exclude<BonusChartPage, null>;
  title: string;
  subtitle: string;
  highlight: string;
  accent: string;
  icon: typeof Gift;
}[] = [
  {
    id: 'level1',
    title: 'Recharge Bonus Level 1',
    subtitle: 'Direct 1st level deposit reward table',
    highlight: '10% Bonus',
    accent: 'from-pink-500/20 to-amber-500/10 border-pink-500/30 text-pink-300',
    icon: TrendingUp,
  },
  {
    id: 'level2',
    title: 'Recharge Bonus Level 2',
    subtitle: '2nd level team recharge bonus chart',
    highlight: '5% Bonus',
    accent: 'from-amber-500/20 to-emerald-500/10 border-amber-500/30 text-amber-300',
    icon: Layers,
  },
  {
    id: 'level3',
    title: 'Recharge Bonus Level 3',
    subtitle: '3rd level network recharge reward table',
    highlight: '2% Bonus',
    accent: 'from-emerald-500/20 to-sky-500/10 border-emerald-500/30 text-emerald-300',
    icon: Gift,
  },
  {
    id: 'salary',
    title: 'Daily Salary Chart',
    subtitle: 'Active 1-3 team recharge & daily salary tiers',
    highlight: 'Up to 4,000$',
    accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30 text-sky-300',
    icon: CalendarCheck,
  },
  {
    id: 'rank',
    title: 'Rank & Reward Chart',
    subtitle: 'Rank claim tiers, salary & team business targets',
    highlight: '11 Rank Tiers',
    accent: 'from-violet-500/20 to-indigo-500/10 border-violet-500/30 text-violet-300',
    icon: Crown,
  },
];

export function BonusView({
  user,
  team,
  onClaimRank,
  onClaimSalary,
  onOpenTeam,
}: BonusViewProps) {
  const [activeChart, setActiveChart] = useState<BonusChartPage>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const directMembers = team.filter((m) => m.level === 1).length;
  const totalTeamMembers = team.length;
  const rankSalaryRows = RANK_REWARD_TIERS.filter((r) => typeof r.salary === 'number');

  const handleRankClaim = async (rankId: string) => {
    setBusyId(rankId);
    setFeedback(null);
    try {
      await onClaimRank(rankId);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to claim rank bonus.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSalaryClaim = async () => {
    setBusyId('salary');
    setFeedback(null);
    try {
      await onClaimSalary();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to claim daily salary.');
    } finally {
      setBusyId(null);
    }
  };

  if (activeChart === 'level1' || activeChart === 'level2' || activeChart === 'level3') {
    const isL1 = activeChart === 'level1';
    const isL2 = activeChart === 'level2';
    const rows = isL1 ? LEVEL_1_CHART : isL2 ? LEVEL_2_CHART : LEVEL_3_CHART;
    const title = isL1
      ? 'RECHARGE BONUS LEVEL 1'
      : isL2
        ? 'RECHARGE BONUS LEVEL 2'
        : 'RECHARGE BONUS LEVEL 3';
    const levelLabel = isL1 ? 'LEVEL 1 / 10%' : isL2 ? 'LEVEL 2 / 5%' : 'LEVEL 3 / 2%';
    const note = isL1
      ? '10% will be given based on 1st level recharge balance.'
      : isL2
        ? '5% will be given based on 2nd level recharge balance.'
        : '2% will be given based on 3rd level recharge balance.';

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setActiveChart(null)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#101A30] border border-slate-800 text-xs font-semibold text-slate-200 hover:border-sky-500 inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bonus Charts</span>
        </button>

        <section className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 sm:p-6 space-y-4">
          <div className="text-center space-y-1">
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-wide">
              {title}
            </h1>
            <p className="text-xs text-slate-400">{note}</p>
          </div>

          <div className="rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-yellow-300 text-slate-950 grid grid-cols-3 text-center py-2.5 px-3 text-xs sm:text-sm font-extrabold">
            <span>{levelLabel}</span>
            <span>RECHARGE</span>
            <span>BONUS</span>
          </div>

          <div className="space-y-2.5">
            {rows.map((row) => (
              <div key={row.recharge} className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-full bg-[#0B1325] border border-slate-700 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-slate-100 tabular-nums">
                  {row.rate}
                </div>
                <div className="rounded-full bg-[#0B1325] border border-slate-700 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-sky-300 tabular-nums">
                  {row.recharge}
                </div>
                <div className="rounded-full bg-[#0B1325] border border-emerald-500/30 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-emerald-400 tabular-nums">
                  {row.bonus}
                </div>
              </div>
            ))}
          </div>

          <p className="text-center text-xs text-slate-400 pt-1">{note}</p>
        </section>
      </div>
    );
  }

  if (activeChart === 'salary') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setActiveChart(null)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#101A30] border border-slate-800 text-xs font-semibold text-slate-200 hover:border-sky-500 inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bonus Charts</span>
        </button>

        <section className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-wide">
                ACTIVE 1 - 3 DAILY SALARY CHART
              </h1>
              <p className="text-xs text-slate-400">
                Current Active Team: <strong className="font-mono text-sky-400">{totalTeamMembers}</strong> members
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === 'salary'}
              onClick={handleSalaryClaim}
              className="min-h-[42px] px-4 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 shrink-0"
            >
              {busyId === 'salary' ? 'Claiming...' : 'Claim Daily Salary'}
            </button>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
              {feedback}
            </div>
          )}

          <div className="rounded-full bg-gradient-to-r from-violet-500 via-sky-500 to-cyan-400 text-slate-950 grid grid-cols-3 text-center py-2.5 px-3 text-xs sm:text-sm font-extrabold">
            <span>ACTIVE 1 - 3</span>
            <span>RECHARGE</span>
            <span>SALARY</span>
          </div>

          <div className="space-y-2.5">
            {DAILY_SALARY_CHART.map((row) => (
              <div key={row.active} className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-full bg-[#0B1325] border border-slate-700 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-slate-100 tabular-nums">
                  {row.active}
                </div>
                <div className="rounded-full bg-[#0B1325] border border-slate-700 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-sky-300 tabular-nums">
                  {row.recharge}
                </div>
                <div className="rounded-full bg-[#0B1325] border border-emerald-500/30 py-2.5 px-2 font-mono text-xs sm:text-sm font-bold text-emerald-400 tabular-nums">
                  {row.salary}
                </div>
              </div>
            ))}
          </div>

          <p className="text-center text-xs text-slate-400 pt-1">
            According to this chart, to receive the daily salary, you need to have a 40% deposit at level 1 and a 60% deposit at level 2 and 3.
          </p>
        </section>
      </div>
    );
  }

  if (activeChart === 'rank') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setActiveChart(null)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#101A30] border border-slate-800 text-xs font-semibold text-slate-200 hover:border-sky-500 inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bonus Charts</span>
        </button>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Rank &amp; Reward Chart
              </h1>
              <p className="text-xs text-slate-400">
                Direct: <strong className="font-mono text-white">{directMembers}</strong> · Total Team:{' '}
                <strong className="font-mono text-sky-400">{totalTeamMembers}</strong>
              </p>
            </div>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
              {feedback}
            </div>
          )}

          {/* 11 Rank Tiers Grid Matching Screenshot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {RANK_REWARD_TIERS.map((rank) => {
              const claimed = (user.claimedRanks || []).includes(rank.id);
              const eligible = directMembers >= rank.directRequired && totalTeamMembers >= rank.teamRequired;
              return (
                <div
                  key={rank.id}
                  className="rounded-xl bg-gradient-to-br from-[#5B3DF5] to-[#4328D9] p-3.5 text-white flex items-center justify-between gap-3 shadow-md"
                >
                  <div className="text-xs space-y-0.5 min-w-0">
                    <p className="font-bold text-sm truncate">Rank: {rank.name}</p>
                    <p className="text-indigo-100 tabular-nums">Direct: {rank.directRequired}</p>
                    <p className="text-indigo-100 tabular-nums">
                      Total Team: {rank.teamRequired.toLocaleString('en-US')}
                    </p>
                    <p className="font-mono font-bold text-amber-200 tabular-nums">
                      Bonus: {rank.bonus.toLocaleString('en-US', { minimumFractionDigits: 2 })} $
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={claimed || busyId === rank.id}
                    onClick={() => handleRankClaim(rank.id)}
                    className={`min-h-[38px] px-4 rounded-lg text-xs font-bold shrink-0 transition-all ${
                      claimed
                        ? 'bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 cursor-default'
                        : eligible
                          ? 'bg-white text-slate-950 hover:bg-slate-100 active:scale-95'
                          : 'bg-white/90 text-slate-900 hover:bg-white'
                    }`}
                  >
                    {claimed ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Claimed
                      </span>
                    ) : busyId === rank.id ? (
                      '...'
                    ) : (
                      'Claim'
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Rank Salary & Team Business Table */}
          <div className="rounded-2xl overflow-hidden border border-slate-800 bg-[#101A30]">
            <div className="bg-gradient-to-r from-[#5B3DF5] to-[#4328D9] grid grid-cols-4 px-3 sm:px-4 py-3 text-xs font-bold text-white text-center">
              <span className="text-left">Rank Name</span>
              <span>Reward</span>
              <span>Salary</span>
              <span className="text-right">Team Business</span>
            </div>
            <div className="divide-y divide-slate-800">
              {rankSalaryRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-4 items-center px-3 sm:px-4 py-3 text-xs sm:text-sm bg-white text-slate-900"
                >
                  <span className="font-bold uppercase tracking-wide">{row.name}</span>
                  <span className="text-center font-mono font-semibold tabular-nums">
                    ${row.bonus.toLocaleString('en-US')}
                  </span>
                  <span className="text-center font-mono font-semibold text-emerald-700 tabular-nums">
                    ${(row.salary || 0).toLocaleString('en-US')}
                  </span>
                  <span className="text-right font-mono font-semibold tabular-nums">
                    ${(row.teamBusiness || 0).toLocaleString('en-US')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Main Bonus Charts Selector Hub
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
          Bonus &amp; Reward Charts
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Open any bonus chart below to view its dedicated reward tier list and claim rank rewards.
        </p>
      </div>

      {/* Invite & Team Quick Access Card */}
      <button
        type="button"
        onClick={onOpenTeam}
        className="w-full rounded-2xl bg-[#101A30] border border-slate-800 hover:border-sky-500/50 p-4 flex items-center justify-between gap-4 text-left transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">Invite Friends &amp; My Team</p>
            <p className="text-xs text-slate-400 truncate">
              Code: <span className="font-mono text-sky-400">{user.referralCode}</span> · {totalTeamMembers} Team Members
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {/* Separate Clickable Bonus Chart Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {CHART_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setFeedback(null);
                setActiveChart(card.id);
              }}
              className={`rounded-2xl bg-gradient-to-br ${card.accent} border p-4 sm:p-5 text-left flex items-center justify-between gap-4 hover:scale-[1.01] active:scale-[0.99] transition-all`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#0B1325]/80 border border-white/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider opacity-90">
                    {card.highlight}
                  </p>
                  <h2 className="font-display text-base font-bold text-white leading-snug">
                    {card.title}
                  </h2>
                  <p className="text-xs text-slate-300 line-clamp-2">{card.subtitle}</p>
                </div>
              </div>
              <span className="w-9 h-9 rounded-full bg-[#0B1325]/70 text-white flex items-center justify-center shrink-0">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          );
        })}
      </section>

      <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 flex items-center gap-3 text-xs text-slate-300">
        <Award className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          Tap any chart above to open its separate full-page reward list (Level 1 10%, Level 2 5%, Level 3 2%, Daily Salary, and Rank &amp; Reward).
        </span>
      </div>
    </div>
  );
}
