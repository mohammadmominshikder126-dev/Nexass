import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, ChevronLeft, CreditCard, Gift, Headphones, ShieldCheck, Star, X } from 'lucide-react';
import { GIFT_CODE_CATALOG } from '../data/plans';
import type { PayoutMethod, TeamMember, TransactionRecord, UserProfile } from '../types';

const NAGAD_LOGO = '/assets/aistudio/81e759a7c71b86deaf09d2c121cbb651__1__4d682aaf.jpg';
const BKASH_LOGO = '/assets/aistudio/299572c85fd28ca7b86ccb6e62c19c56_22aa8331.jpg';

export function AccountDetailsView({
  user,
  onBack,
  onSave,
}: {
  user: UserProfile;
  onBack: () => void;
  onSave: (payload: {
    fullName?: string;
    payoutMethod?: PayoutMethod;
    payoutAccount?: string;
    newPassword?: string;
  }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(user.payoutMethod);
  const [payoutAccount, setPayoutAccount] = useState(user.payoutAccount);
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      await onSave({
        fullName,
        payoutMethod,
        payoutAccount,
        newPassword: newPassword.trim() || undefined,
      });
      setNewPassword('');
      setMessage('Account details updated successfully.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to update account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white text-zinc-950 rounded-3xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-zinc-100"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-bold">Account Details</h1>
          <span className="w-10" />
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {message && (
            <div className="p-3 rounded-xl bg-zinc-950 text-white text-xs font-medium">
              {message}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-zinc-100 text-xs">
            <div>
              <span className="text-zinc-500 block">Registered Account / Mobile</span>
              <span className="font-mono font-semibold text-zinc-950">{user.phone}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Referral Code</span>
              <span className="font-mono font-semibold text-zinc-950">{user.referralCode}</span>
            </div>
          </div>

          <div>
            <label htmlFor="acc-name" className="block text-xs font-medium text-zinc-700 mb-1">
              Full Name
            </label>
            <input
              id="acc-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl border border-zinc-300 bg-white text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Default Payout Method
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['bKash', 'Nagad', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayoutMethod(m)}
                  className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold ${
                    payoutMethod === m
                      ? 'bg-zinc-950 text-white border-zinc-950'
                      : 'bg-white text-zinc-800 border-zinc-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="acc-payout" className="block text-xs font-medium text-zinc-700 mb-1">
              Payout Account / Wallet Address
            </label>
            <input
              id="acc-payout"
              type="text"
              value={payoutAccount}
              onChange={(e) => setPayoutAccount(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl border border-zinc-300 bg-white font-mono text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div>
            <label htmlFor="acc-pw" className="block text-xs font-medium text-zinc-700 mb-1">
              New Password (leave blank to keep current)
            </label>
            <input
              id="acc-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 4 characters"
              className="w-full min-h-[46px] px-4 rounded-xl border border-zinc-300 bg-white text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 text-white font-semibold text-sm hover:bg-zinc-800 transition-colors"
          >
            {loading ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function PaymentRecordView({
  transactions,
  onBack,
}: {
  transactions: TransactionRecord[];
  onBack: () => void;
}) {
  const [filter, setFilter] = useState<'All' | 'Recharge' | 'Withdraw' | 'Bot Wallet' | 'Earnings'>(
    'All'
  );

  const filtered = transactions.filter((t) => {
    if (filter === 'All') return true;
    if (filter === 'Bot Wallet') {
      return t.type === 'Bot Transfer' || t.type === 'Bot Profit';
    }
    if (filter === 'Earnings') {
      return (
        t.type === 'Bot Profit' ||
        t.type === 'Rank Reward' ||
        t.type === 'Referral Bonus' ||
        t.type === 'Registration Bonus' ||
        t.type === 'Gift Code' ||
        t.type === 'Daily Salary' ||
        t.type === 'Daily Income'
      );
    }
    return t.type === filter;
  });

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900 border border-zinc-800 text-white hover:bg-zinc-800"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              Transaction History
            </h1>
            <p className="text-xs text-zinc-400">All deposits, withdrawals, bot cycles &amp; rewards</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800 overflow-x-auto">
        {(['All', 'Recharge', 'Withdraw', 'Bot Wallet', 'Earnings'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              filter === tab ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-8 text-center text-sm text-zinc-400">
          No transactions found in this category.
        </div>
      ) : (
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 divide-y divide-zinc-800/80">
          {filtered.map((txn) => {
            const isOutflow =
              txn.type === 'Withdraw' || txn.type === 'Investment' || txn.type === 'Bot Transfer';
            return (
              <div
                key={txn.id}
                className="px-4 sm:px-5 py-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{txn.note}</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {txn.type} · {new Date(txn.createdAt).toLocaleString('en-GB')} · {txn.status}
                  </p>
                </div>
                <p
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    isOutflow ? 'text-zinc-300' : 'text-emerald-400'
                  }`}
                >
                  {isOutflow ? '-' : '+'}BDT{' '}
                  {txn.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DailySalaryModal({
  user,
  team,
  onClose,
  onClaim,
}: {
  user: UserProfile;
  team: TeamMember[];
  onClose: () => void;
  onClaim: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const claimedToday = user.lastSalaryClaimDate === today;
  const validCount = team.filter((m) => m.validVip).length;
  const currentReward = validCount >= 10 ? 150 : validCount >= 3 ? 50 : 15;

  const handleClaim = async () => {
    setLoading(true);
    setError(null);
    try {
      await onClaim();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim daily salary.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white text-zinc-950 rounded-t-3xl sm:rounded-3xl border border-zinc-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Star className="w-5 h-5 text-zinc-950" />
            <h2 className="font-display text-lg font-bold">Daily Salary Plan</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-zinc-100 divide-y divide-zinc-200 text-xs sm:text-sm">
          <div className="p-3.5 flex justify-between">
            <span>0–2 Valid Referrals</span>
            <span className="font-mono font-bold">15 BDT / day</span>
          </div>
          <div className="p-3.5 flex justify-between">
            <span>3–9 Valid Referrals</span>
            <span className="font-mono font-bold">50 BDT / day</span>
          </div>
          <div className="p-3.5 flex justify-between">
            <span>10+ Valid Referrals</span>
            <span className="font-mono font-bold">150 BDT / day</span>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-zinc-950 text-white text-xs font-medium">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={claimedToday || loading}
          onClick={handleClaim}
          className={`w-full min-h-[48px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 ${
            claimedToday
              ? 'bg-zinc-100 text-zinc-500 border border-zinc-200'
              : 'bg-zinc-950 text-white hover:bg-zinc-800'
          }`}
        >
          {claimedToday ? (
            <>
              <Check className="w-4 h-4" />
              Claimed for Today
            </>
          ) : loading ? (
            'Adding bonus...'
          ) : (
            `Claim Today's Salary · BDT ${currentReward}`
          )}
        </button>
      </div>
    </div>
  );
}

export function GiftCodeModal({
  redeemedCodes,
  onClose,
  onRedeem,
}: {
  redeemedCodes: string[];
  onClose: () => void;
  onRedeem: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await onRedeem(code);
      setSuccess(`Code ${code.toUpperCase()} redeemed and added to your recharge balance.`);
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redemption failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white text-zinc-950 rounded-t-3xl sm:rounded-3xl border border-zinc-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Gift className="w-5 h-5 text-zinc-950" />
            <h2 className="font-display text-lg font-bold">Redeem Gift Code</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter gift code"
            className="w-full min-h-[46px] px-4 rounded-xl border border-zinc-300 bg-white font-mono text-sm uppercase text-zinc-950 focus:outline-none focus:border-zinc-950"
          />

          <div className="flex flex-wrap gap-2">
            {Object.entries(GIFT_CODE_CATALOG).map(([key, info]) => {
              const used = redeemedCodes.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={used}
                  onClick={() => setCode(key)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-mono ${
                    used
                      ? 'bg-zinc-100 text-zinc-400 border-zinc-200 line-through'
                      : 'bg-zinc-50 text-zinc-900 border-zinc-300 hover:border-zinc-950'
                  }`}
                >
                  {key} (+{info.amount})
                </button>
              );
            })}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-zinc-950 text-white text-xs font-medium">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-zinc-100 border border-zinc-300 text-zinc-950 text-xs font-medium">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 text-white font-semibold text-sm hover:bg-zinc-800"
          >
            {loading ? 'Redeeming...' : 'Redeem Code'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function BankCardView({
  user,
  onBack,
  onSave,
}: {
  user: UserProfile;
  onBack: () => void;
  onSave: (payload: {
    bankHolderName: string;
    bankName: PayoutMethod;
    bankAccountNumber: string;
  }) => Promise<void>;
}) {
  const initialMethod: 'bKash' | 'Nagad' = user.bankName === 'Nagad' ? 'Nagad' : 'bKash';
  const [bankHolderName, setBankHolderName] = useState(
    user.bankHolderName || user.fullName || 'Nexas Member'
  );
  const [bankName, setBankName] = useState<'bKash' | 'Nagad'>(initialMethod);
  const [bankAccountNumber, setBankAccountNumber] = useState(user.bankAccountNumber || '');
  const [loading, setLoading] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const themeGradient =
    bankName === 'bKash'
      ? 'from-[#E2136E] to-[#B80D58]'
      : 'from-[#F15A22] to-[#DC2626]';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedSuccess(false);
    const cleanNum = bankAccountNumber.trim();
    if (cleanNum.length < 4) {
      setError(`Please enter a valid ${bankName} account number.`);
      return;
    }
    setLoading(true);
    try {
      await onSave({
        bankHolderName: bankHolderName.trim() || user.fullName || 'Nexas Member',
        bankName,
        bankAccountNumber: cleanNum,
      });
      setSavedSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bank card.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F4F6F9] text-slate-900">
      <div className="max-w-lg mx-auto min-h-full flex flex-col justify-between bg-[#F4F6F9] sm:my-4 sm:min-h-0 sm:rounded-3xl sm:border sm:border-slate-200 overflow-hidden sm:shadow-xl">
        {/* Top Sticky Header */}
        <div className="bg-white px-4 py-3.5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-800"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-base sm:text-lg font-bold text-slate-900">
            Bank Card Setup
          </h1>
          <span className="w-10" />
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 flex-1">
          {/* Active Method Summary Banner */}
          <div
            className={`relative rounded-2xl bg-gradient-to-r ${themeGradient} text-white p-5 overflow-hidden shadow-md`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-white overflow-hidden flex items-center justify-center p-1 shadow-sm shrink-0">
                  {bankName === 'Nagad' ? (
                    <img src={NAGAD_LOGO} alt="Nagad" className="w-full h-full object-contain" />
                  ) : (
                    <img
                      src={BKASH_LOGO}
                      alt="bKash"
                      className="w-full h-full object-cover rounded-xl"
                    />
                  )}
                </span>
                <div>
                  <p className="text-xs font-medium text-white/90">Selected Withdrawal Wallet</p>
                  <p className="font-display text-lg font-extrabold">{bankName} Account</p>
                </div>
              </div>
              <ShieldCheck className="w-6 h-6 text-white/85 shrink-0" />
            </div>

            {user.bankCardVerified && user.bankAccountNumber && (
              <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs">
                <span className="text-white/85">Saved Card ({user.bankName})</span>
                <span className="font-mono font-bold text-white">{user.bankAccountNumber}</span>
              </div>
            )}
          </div>

          {/* Green Success Notification */}
          {savedSuccess && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-600 text-white p-4 flex items-center gap-3 shadow-lg shadow-emerald-600/25"
            >
              <span className="w-8 h-8 rounded-full bg-white text-emerald-600 flex items-center justify-center shrink-0">
                <Check className="w-5 h-5 stroke-[3]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold">Bank card setup successfully</p>
                <p className="text-xs text-emerald-50">
                  {bankName} ({bankAccountNumber.trim()}) is now ready for withdrawals.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
            >
              {error}
            </div>
          )}

          {/* bKash & Nagad Logo Selector Cards */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard
                className={`w-4 h-4 ${bankName === 'Nagad' ? 'text-[#F15A22]' : 'text-[#E2136E]'}`}
              />
              <span>Select Payout Method</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'bKash', title: 'bKash', activeClass: 'from-[#E2136E] to-[#B80D58]' },
                  { id: 'Nagad', title: 'Nagad', activeClass: 'from-[#F15A22] to-[#DC2626]' },
                ] as const
              ).map((item) => {
                const active = bankName === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setBankName(item.id);
                      setSavedSuccess(false);
                      setError(null);
                    }}
                    className={`relative rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 border transition-all min-h-[96px] ${
                      active
                        ? `bg-gradient-to-br ${item.activeClass} text-white border-transparent shadow-md`
                        : 'bg-[#F7F8FA] text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {active && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-xs">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                    <span className="w-12 h-12 rounded-xl overflow-hidden bg-white flex items-center justify-center shadow-xs p-1">
                      {item.id === 'Nagad' ? (
                        <img src={NAGAD_LOGO} alt="Nagad" className="w-full h-full object-contain" />
                      ) : (
                        <img
                          src={BKASH_LOGO}
                          alt="bKash"
                          className="w-full h-full object-cover rounded-lg"
                        />
                      )}
                    </span>
                    <span className="text-xs font-bold whitespace-nowrap">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Number Input Card */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3.5">
            <div>
              <label htmlFor="bc-num" className="block text-xs font-bold text-slate-800 mb-1.5">
                {bankName} Account Number
              </label>
              <input
                id="bc-num"
                type="text"
                required
                value={bankAccountNumber}
                onChange={(e) => {
                  setBankAccountNumber(e.target.value);
                  setSavedSuccess(false);
                }}
                placeholder={`Enter your ${bankName} number (e.g. 01XXXXXXXXX)`}
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-[#F7F8FA] font-mono text-sm font-bold text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="bc-holder" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Account Holder Name (Optional)
              </label>
              <input
                id="bc-holder"
                type="text"
                value={bankHolderName}
                onChange={(e) => setBankHolderName(e.target.value)}
                placeholder="Enter your name"
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-[#F7F8FA] text-sm text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          {/* Sticky Bottom Save Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className={`w-full min-h-[50px] rounded-xl bg-gradient-to-r ${themeGradient} text-white font-bold text-sm shadow-md hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50`}
            >
              {loading ? 'Saving...' : `Save ${bankName} Bank Card`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TelegramJoinModal({
  siteName = 'Bestbuy.com',
  telegramGroupUrl,
  supportUrl,
  welcomeNotice,
  onClose,
}: {
  siteName?: string;
  telegramGroupUrl: string;
  supportUrl: string;
  welcomeNotice: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white text-slate-900 rounded-3xl border border-slate-200 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-950">
              Join Telegram Group &amp; Support
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{siteName} Official Community</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 bg-slate-100 rounded-2xl p-3.5 leading-relaxed">
          {welcomeNotice || 'Join our official Telegram group for instant updates and priority customer support.'}
        </p>

        <div className="space-y-2.5">
          <a
            href={telegramGroupUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95"
          >
            Join Official Telegram Group
          </a>
          <a
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-full bg-[#0B1221] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-800"
          >
            <Headphones className="w-4 h-4" />
            Telegram Support Desk
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-full border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Enter Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

export function SideMenuDrawer({
  siteName = 'Bestbuy.com',
  user,
  onClose,
  onNavigateTab,
  onOpenSubPage,
  onSignOut,
}: {
  siteName?: string;
  user: UserProfile;
  onClose: () => void;
  onNavigateTab: (tab: 'home' | 'earning' | 'team' | 'profile') => void;
  onOpenSubPage: (
    page: 'recharge' | 'withdraw' | 'salary' | 'gift' | 'bank-card' | 'account' | 'records' | 'support'
  ) => void;
  onSignOut: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex">
      <div className="w-72 max-w-[85vw] h-full bg-zinc-950 border-r border-zinc-800 p-5 flex flex-col justify-between">
        <div className="space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
            <div>
              <p className="font-display text-base font-bold text-white">{siteName}</p>
              <p className="font-mono text-xs text-zinc-400">{user.phone}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-800 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1 text-sm">
            {[
              { label: 'Home', action: () => onNavigateTab('home') },
              { label: 'Earning', action: () => onNavigateTab('earning') },
              { label: 'My Team', action: () => onNavigateTab('team') },
              { label: 'Profile', action: () => onNavigateTab('profile') },
              { label: 'Recharge / Deposit', action: () => onOpenSubPage('recharge') },
              { label: 'Withdraw', action: () => onOpenSubPage('withdraw') },
              { label: 'Bank Card Setup', action: () => onOpenSubPage('bank-card') },
              { label: 'Daily Salary Plan', action: () => onOpenSubPage('salary') },
              { label: 'Gift Code', action: () => onOpenSubPage('gift') },
              { label: 'Transaction History', action: () => onOpenSubPage('records') },
              { label: 'Customer Service', action: () => onOpenSubPage('support') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  onClose();
                }}
                className="w-full min-h-[40px] px-3 rounded-xl text-left text-zinc-200 hover:bg-zinc-900 hover:text-white font-medium transition-colors"
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onSignOut();
          }}
          className="w-full min-h-[44px] rounded-full bg-white text-black font-semibold text-xs hover:bg-zinc-200"
        >
          Sign Out
        </button>
      </div>
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
    </div>
  );
}

export function NotificationsDrawer({
  transactions,
  onClose,
}: {
  transactions: TransactionRecord[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white text-black rounded-t-3xl sm:rounded-3xl border border-zinc-200 p-5 space-y-4 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Notifications</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-zinc-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-2.5 pr-1">
          <div className="p-3.5 rounded-2xl bg-zinc-100 text-xs space-y-1">
            <p className="font-bold text-black">24-Hour Automated Bot Wallet</p>
            <p className="text-zinc-600">
              Deposit to your Main Wallet and transfer to Bot Wallet to double your balance automatically after 24 hours.
            </p>
          </div>
          {transactions.slice(0, 5).map((txn) => (
            <div key={txn.id} className="p-3.5 rounded-2xl border border-zinc-200 text-xs space-y-0.5">
              <div className="flex justify-between font-semibold text-black">
                <span>{txn.type}</span>
                <span className="font-mono tabular-nums">BDT {txn.amount.toLocaleString('en-US')}</span>
              </div>
              <p className="text-zinc-500">{txn.note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
