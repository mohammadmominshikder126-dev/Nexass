import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeftRight, ArrowRight, BellRing, Bot, Clock, Sparkles, Wallet } from 'lucide-react';
import type { TransactionRecord, UserProfile } from '../types';

interface EarningViewProps {
  user: UserProfile;
  transactions: TransactionRecord[];
  onTransferToBot: (amount: number) => Promise<void>;
  onAutoSettleBot: () => Promise<void>;
}

const BOT_SPIN_IMAGE = '/assets/aistudio/IMG_20261208_022205_291_574270b1.jpg';
const CYCLE_TOTAL_MS = 24 * 60 * 60 * 1000;
const REMINDER_ANCHOR_KEY = 'nexas_earning_reminder_end_ms';

function getOrInitStandbyEndMs(): number {
  try {
    const raw = localStorage.getItem(REMINDER_ANCHOR_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (Number.isFinite(parsed) && parsed > Date.now() + 1000) {
      return parsed;
    }
    const next = Date.now() + CYCLE_TOTAL_MS;
    localStorage.setItem(REMINDER_ANCHOR_KEY, String(next));
    return next;
  } catch {
    return Date.now() + CYCLE_TOTAL_MS;
  }
}

function formatRemainingParts(ms: number): { hrs: string; mins: string; secs: string; formatted: string } {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return { hrs, mins, secs, formatted: `${hrs}:${mins}:${secs}` };
}

export function EarningView({
  user,
  transactions,
  onTransferToBot,
  onAutoSettleBot,
}: EarningViewProps) {
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [standbyEndMs, setStandbyEndMs] = useState<number>(() => getOrInitStandbyEndMs());
  const [imgError, setImgError] = useState(false);
  const autoSettledForCycleRef = useRef<string | null>(null);

  const botBalance = Number(user.botBalance || 0);
  const mainBalance = Number(user.rechargeBalance || 0);
  const endMs = user.botCycleEndsAt ? new Date(user.botCycleEndsAt).getTime() : 0;
  const isCycleActive = botBalance > 0 && endMs > 0;
  const remainingMs = isCycleActive ? Math.max(0, endMs - nowMs) : 0;
  const standbyRemainingMs = Math.max(0, standbyEndMs - nowMs);
  const displayMs = isCycleActive ? remainingMs : standbyRemainingMs;
  const clockParts = formatRemainingParts(displayMs);
  const progressPct = isCycleActive
    ? Math.min(100, Math.max(2, ((CYCLE_TOTAL_MS - remainingMs) / CYCLE_TOTAL_MS) * 100))
    : Math.min(100, Math.max(2, ((CYCLE_TOTAL_MS - standbyRemainingMs) / CYCLE_TOTAL_MS) * 100));

  // Keep the 24-hour reminder clock continuously ticking every second
  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (!isCycleActive && current >= standbyEndMs) {
        const renewed = current + CYCLE_TOTAL_MS;
        try {
          localStorage.setItem(REMINDER_ANCHOR_KEY, String(renewed));
        } catch {
          // Ignore storage error
        }
        setStandbyEndMs(renewed);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isCycleActive, standbyEndMs]);

  // Automatically settle 24h cycle when active countdown reaches 00:00:00
  useEffect(() => {
    if (!isCycleActive || !user.botCycleEndsAt) return;
    if (remainingMs > 0) return;
    if (autoSettledForCycleRef.current === user.botCycleEndsAt) return;

    autoSettledForCycleRef.current = user.botCycleEndsAt;
    void onAutoSettleBot();
  }, [isCycleActive, remainingMs, user.botCycleEndsAt, onAutoSettleBot]);

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 1) {
      setError('Enter a valid amount of at least 1 BDT.');
      return;
    }
    if (numAmount > mainBalance) {
      setError('Insufficient Main Wallet balance. Please add funds to your Main Wallet first.');
      return;
    }
    if (isCycleActive) {
      setError('A 24-hour Bot cycle is already running. Wait for completion before starting a new transfer.');
      return;
    }

    setSubmitting(true);
    try {
      await onTransferToBot(numAmount);
      setAmount('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const botHistory = transactions
    .filter((t) => t.type === 'Bot Transfer' || t.type === 'Bot Profit')
    .slice(0, 10);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
          Earning &amp; Automated Bot Wallet
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Transfer from Main Wallet to Bot Wallet to double your balance automatically in 24 hours.
        </p>
      </div>

      {/* Side-by-Side Main Wallet & Bot Wallet Balances */}
      <section className="grid grid-cols-2 gap-3 sm:gap-3.5">
        {/* Main Wallet */}
        <div className="rounded-2xl bg-white text-slate-900 p-3.5 sm:p-5 border border-slate-200 flex flex-col justify-between space-y-2.5 min-w-0">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0B1221] text-white flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <span className="text-xs font-semibold text-slate-700 truncate">Main Wallet</span>
            </div>

            <p className="font-mono text-lg sm:text-2xl font-extrabold text-slate-950 tabular-nums pt-0.5 truncate">
              BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>

            {user.lastBotProfit > 0 && (
              <p className="text-[11px] font-mono font-semibold text-emerald-700 truncate inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 shrink-0" />
                +BDT {user.lastBotProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            )}
          </div>

          <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 truncate">
            Profit: BDT {Number(user.totalBotProfit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>

        {/* Bot Wallet */}
        <div className="rounded-2xl bg-gradient-to-br from-[#101A30] to-[#172546] text-white p-3.5 sm:p-5 border border-sky-500/30 flex flex-col justify-between space-y-2.5 min-w-0">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-sky-300 truncate">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </span>
                <span className="truncate">Bot Wallet</span>
              </span>
            </div>

            <p className="font-mono text-lg sm:text-2xl font-extrabold text-white tabular-nums pt-0.5 truncate">
              BDT {botBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>

            <p className="text-[11px] text-sky-300 font-medium truncate">
              {isCycleActive
                ? `2x Return: BDT ${(botBalance * 2).toLocaleString('en-US')}`
                : 'Ready (0.00)'}
            </p>
          </div>

          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/80 truncate">
            Rate: <span className="font-mono font-bold text-emerald-400">200% / 24h</span>
          </div>
        </div>
      </section>

      {/* Spinning Circular Bot Emblem + Status Copy + 24-Hour Reminder Below */}
      <section className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 sm:p-6 flex flex-col items-center text-center space-y-5">
        {/* Continuous Rotating Circular Emblem */}
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center select-none">
          <div
            className={`w-full h-full rounded-full overflow-hidden border-2 border-sky-400/50 shadow-[0_0_28px_rgba(14,165,233,0.35)] ${
              isCycleActive ? 'animate-mining-orbit-fast' : 'animate-mining-orbit'
            }`}
          >
            {!imgError ? (
              <img
                src={BOT_SPIN_IMAGE}
                alt="Bot Mining Emblem"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover rounded-full"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] flex items-center justify-center text-white">
                <Bot className="w-16 h-16" />
              </div>
            )}
          </div>
        </div>

        {/* Exact Copy Directly Under Spinning Emblem */}
        <div className="space-y-1 max-w-md">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
            Bot mining running
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            24hours complet and autometic add profit to your Main wallet
          </p>
        </div>

        {/* Big 24-Hour Reminder Directly Below Text */}
        <div className="w-full max-w-lg rounded-2xl bg-[#0B1325] border border-slate-800 p-4 sm:p-5 space-y-3 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
              <BellRing className="w-4 h-4 text-emerald-400" />
              <span>24-Hour Reminder ON</span>
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-400">
              {isCycleActive ? 'Cycle Active' : 'Running'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-[#101A30] border border-slate-800 py-3 px-2">
              <p className="font-mono text-3xl sm:text-4xl font-extrabold text-white tabular-nums leading-none">
                {clockParts.hrs}
              </p>
              <p className="text-[11px] font-medium text-slate-400 mt-1.5">Hours</p>
            </div>
            <div className="rounded-xl bg-[#101A30] border border-slate-800 py-3 px-2">
              <p className="font-mono text-3xl sm:text-4xl font-extrabold text-sky-400 tabular-nums leading-none">
                {clockParts.mins}
              </p>
              <p className="text-[11px] font-medium text-slate-400 mt-1.5">Minutes</p>
            </div>
            <div className="rounded-xl bg-[#101A30] border border-slate-800 py-3 px-2">
              <p className="font-mono text-3xl sm:text-4xl font-extrabold text-emerald-400 tabular-nums leading-none">
                {clockParts.secs}
              </p>
              <p className="text-[11px] font-medium text-slate-400 mt-1.5">Seconds</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {isCycleActive
                  ? remainingMs > 0
                    ? 'Auto-transfers 2x profit to Main Wallet at 00:00:00'
                    : 'Settling 2x profit into Main Wallet...'
                  : '24-hour reminder running · Transfer funds below to activate 2x'}
              </span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0 ml-2">
                {isCycleActive
                  ? `BDT ${(botBalance * 2).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
                  : '24h = 2x'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Balance Transfer to Bot Account Form */}
      <section className="rounded-2xl bg-[#101A30] border border-emerald-500/25 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-600 text-white flex items-center justify-center shadow-lg shadow-emerald-950/60 ring-2 ring-emerald-300/35 shrink-0">
              <ArrowLeftRight className="w-5 h-5 stroke-[2.25]" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Balance transfer to Bot account
              </h2>
              <p className="text-xs text-slate-400">
                Available in Main Wallet:{' '}
                <strong className="font-mono text-emerald-300">
                  BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </strong>
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleTransferSubmit} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '25%', pct: 0.25 },
              { label: '50%', pct: 0.5 },
              { label: 'Max', pct: 1 },
            ].map((preset) => {
              const presetVal = Math.floor(mainBalance * preset.pct);
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isCycleActive || mainBalance < 1}
                  onClick={() => {
                    setAmount(presetVal > 0 ? String(presetVal) : '');
                    setError(null);
                  }}
                  className="min-h-[44px] rounded-xl bg-[#0B1325] border border-slate-700 hover:border-sky-500 text-xs font-semibold text-slate-200 disabled:opacity-40 transition-colors"
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex items-center">
            <span className="absolute left-4 font-mono text-xs font-bold text-slate-400">BDT</span>
            <input
              type="number"
              min={1}
              step="any"
              required
              disabled={isCycleActive}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              placeholder="Enter amount to transfer to Bot Wallet"
              className="w-full min-h-[48px] pl-14 pr-4 rounded-xl bg-[#0B1325] border border-slate-700 font-mono text-sm font-bold text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500 disabled:opacity-50"
            />
          </div>

          {Number(amount) > 0 && !isCycleActive && (
            <div className="rounded-xl bg-[#0B1325] border border-slate-800 px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-400">Expected Main Wallet Return After 24h</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                BDT {(Number(amount) * 2).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || isCycleActive || mainBalance < 1}
            className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isCycleActive ? (
              <>
                <Clock className="w-4 h-4" />
                Bot Mining Running · {clockParts.formatted} Remaining
              </>
            ) : submitting ? (
              'Transferring to Bot Account...'
            ) : (
              <>
                <span>Balance Transfer to Bot Account</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </section>

      {/* Bot Wallet Activity History */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-white">Bot Wallet Activity</h2>
        {botHistory.length === 0 ? (
          <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-6 text-center text-xs sm:text-sm text-slate-400">
            No Bot Wallet transfers yet. Transfer from your Main Wallet to launch your first 24-hour cycle.
          </div>
        ) : (
          <div className="rounded-2xl bg-[#101A30] border border-slate-800 divide-y divide-slate-800">
            {botHistory.map((txn) => {
              const isProfit = txn.type === 'Bot Profit';
              return (
                <div key={txn.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-white truncate">{txn.note}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {txn.type} · {new Date(txn.createdAt).toLocaleString('en-US')}
                    </p>
                  </div>
                  <p
                    className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                      isProfit ? 'text-emerald-400' : 'text-sky-400'
                    }`}
                  >
                    {isProfit ? '+' : ''}BDT{' '}
                    {txn.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
