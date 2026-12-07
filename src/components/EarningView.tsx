import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Banknote, Bot, Clock, Sparkles, TrendingUp, Wallet } from 'lucide-react';
import type { TransactionRecord, UserProfile } from '../types';

interface EarningViewProps {
  user: UserProfile;
  transactions: TransactionRecord[];
  onTransferToBot: (amount: number) => Promise<void>;
  onAutoSettleBot: () => Promise<void>;
  onOpenRecharge: () => void;
  onOpenWithdraw: () => void;
}

function formatRemainingTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EarningView({
  user,
  transactions,
  onTransferToBot,
  onAutoSettleBot,
  onOpenRecharge,
  onOpenWithdraw,
}: EarningViewProps) {
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoSettledForCycleRef = useRef<string | null>(null);

  const botBalance = Number(user.botBalance || 0);
  const mainBalance = Number(user.rechargeBalance || 0);
  const endMs = user.botCycleEndsAt ? new Date(user.botCycleEndsAt).getTime() : 0;
  const isCycleActive = botBalance > 0 && endMs > 0;
  const remainingMs = isCycleActive ? Math.max(0, endMs - nowMs) : 0;

  useEffect(() => {
    if (!isCycleActive) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [isCycleActive, user.botCycleEndsAt]);

  // Automatically settle 24h cycle when countdown reaches 00:00:00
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
      setError('Insufficient Main Wallet balance. Please deposit first.');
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
          Transfer from Main Wallet to Bot Wallet to start a 24-hour cycle. When 24 hours finish, your Bot Wallet balance automatically doubles into your Main Wallet.
        </p>
      </div>

      {/* Dual Wallets: Main Wallet & Bot Wallet */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Main Wallet */}
        <div className="rounded-2xl bg-white text-slate-900 p-5 border border-slate-200 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="w-8 h-8 rounded-lg bg-[#0B1221] text-white flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </span>
                Main Wallet
              </span>
              <span className="text-[11px] font-medium text-slate-500">Deposits &amp; Payouts</span>
            </div>

            <p className="font-mono text-2xl sm:text-3xl font-extrabold text-slate-950 tabular-nums pt-1">
              BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>

            {user.lastBotProfit > 0 && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-emerald-800 font-medium inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  Last Bot Profit Added
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  +BDT {user.lastBotProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}

            {user.totalBotProfit > 0 && (
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                Total Bot Profit Earned: BDT{' '}
                {user.totalBotProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenRecharge}
              className="min-h-[42px] rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white text-xs font-semibold hover:opacity-95 active:scale-[0.98] transition-all"
            >
              Deposit
            </button>
            <button
              type="button"
              onClick={onOpenWithdraw}
              className="min-h-[42px] rounded-full bg-[#0B1221] text-white text-xs font-semibold hover:bg-slate-800 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5"
            >
              <Banknote className="w-3.5 h-3.5" />
              Withdraw
            </button>
          </div>
        </div>

        {/* Bot Wallet */}
        <div className="rounded-2xl bg-gradient-to-br from-[#101A30] to-[#172546] text-white p-5 border border-sky-500/30 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
                <span className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </span>
                Bot Wallet
              </span>
              <span className="text-[11px] font-semibold text-sky-300">
                {isCycleActive ? '24h Cycle Running' : 'Ready (0.00)'}
              </span>
            </div>

            <p className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums pt-1">
              BDT {botBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>

            {isCycleActive ? (
              <div className="rounded-xl bg-[#0B1325] border border-sky-500/30 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                    24h Reminder Countdown
                  </span>
                  <span className="font-mono font-bold text-sky-400 tabular-nums text-sm">
                    {remainingMs > 0 ? formatRemainingTime(remainingMs) : 'Settling 2x...'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Auto-Transfer to Main Wallet (2x)</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    BDT {(botBalance * 2).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#0B1325]/80 border border-slate-800 p-3 text-xs text-slate-300 leading-relaxed">
                Bot Wallet is currently <strong className="text-white font-mono">BDT 0.00</strong>.
                Transfer funds from Main Wallet below to activate a 24-hour 2x cycle.
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
            <span>Return Rate</span>
            <span className="font-mono font-bold text-emerald-400">200% (2x) / 24 Hours</span>
          </div>
        </div>
      </section>

      {/* Main Wallet -> Bot Wallet Transfer Form */}
      <section className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Transfer Main Wallet to Bot Wallet
              </h2>
              <p className="text-xs text-slate-400">
                Available in Main Wallet:{' '}
                <strong className="font-mono text-white">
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
                  className="min-h-[38px] rounded-xl bg-[#0B1325] border border-slate-700 hover:border-sky-500 text-xs font-semibold text-slate-200 disabled:opacity-40 transition-colors"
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
            className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isCycleActive ? (
              <>
                <Clock className="w-4 h-4" />
                24h Bot Active · {formatRemainingTime(remainingMs)} Remaining
              </>
            ) : submitting ? (
              'Starting 24h Bot...'
            ) : (
              <>
                <span>Start 24h Bot (Transfer to Bot Wallet)</span>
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
            No Bot Wallet transfers yet. Deposit to your Main Wallet and transfer to start your first 24-hour cycle.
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
                      {txn.type} · {new Date(txn.createdAt).toLocaleString('en-GB')}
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
