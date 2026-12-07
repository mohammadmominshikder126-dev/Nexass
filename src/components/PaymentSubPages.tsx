import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Banknote,
  Check,
  ChevronLeft,
  Copy,
  CreditCard,
  Heart,
  Lightbulb,
  PiggyBank,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Wallet,
  ZoomIn,
  X,
} from 'lucide-react';
import type { PublicAppConfig, UserProfile } from '../types';

const NAGAD_LOGO = '/assets/aistudio/81e759a7c71b86deaf09d2c121cbb651__1__4d682aaf.jpg';
const BKASH_LOGO = '/assets/aistudio/299572c85fd28ca7b86ccb6e62c19c56_22aa8331.jpg';

interface RechargeViewProps {
  user: UserProfile;
  config: PublicAppConfig;
  onBack: () => void;
  onOpenHistory: () => void;
  onRefreshBalance: () => Promise<void>;
  onSubmit: (payload: {
    amount: number;
    method: string;
    channel?: string;
    txId?: string;
    bonusPct?: number;
  }) => Promise<void>;
}

type GatewayMethodId = 'Nagad' | 'bKash';

interface ChannelOption {
  id: string;
  label: string;
  rangeLabel: string;
  min: number;
  max: number;
  agentNumber: string;
  typeLabel: string;
}

const DEFAULT_CHANNELS: Record<GatewayMethodId, Omit<ChannelOption, 'agentNumber' | 'typeLabel'>[]> = {
  bKash: [
    { id: 'GOPAY-BK', label: 'GOPAY-BK', rangeLabel: 'Limit: 300 - 50K', min: 300, max: 50000 },
    { id: 'PopoPay-PSBK', label: 'PopoPay-PSBK', rangeLabel: 'Limit: 300 - 25K', min: 300, max: 25000 },
    { id: 'GoPayPS-BKASH', label: 'GoPayPS-BKASH', rangeLabel: 'Limit: 300 - 50K', min: 300, max: 50000 },
    { id: 'OPPAY-BK', label: 'OPPAY-BK', rangeLabel: 'Limit: 300 - 30K', min: 300, max: 30000 },
  ],
  Nagad: [
    { id: 'GOPAY-NG', label: 'GOPAY-NG', rangeLabel: 'Limit: 300 - 50K', min: 300, max: 50000 },
    { id: 'PopoPay-PSNG', label: 'PopoPay-PSNG', rangeLabel: 'Limit: 300 - 25K', min: 300, max: 25000 },
    { id: 'OPPAY-NG', label: 'OPPAY-NG', rangeLabel: 'Limit: 300 - 30K', min: 300, max: 30000 },
    { id: 'SHPAY-NG', label: 'SHPAY-NG', rangeLabel: 'Limit: 300 - 50K', min: 300, max: 50000 },
  ],
};

const DEPOSIT_AMOUNTS = [300, 500, 1000, 1500, 3500, 5500, 10000, 25000];

export function RechargeView({
  user,
  config,
  onBack,
  onOpenHistory,
  onRefreshBalance,
  onSubmit,
}: RechargeViewProps) {
  const [step, setStep] = useState<'select' | 'loading' | 'cashier' | 'receipt'>('select');
  const [method, setMethod] = useState<GatewayMethodId>('bKash');
  const [channelId, setChannelId] = useState<string>('GOPAY-BK');
  const [amount, setAmount] = useState<number>(300);
  const [txId, setTxId] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState(false);
  const [zoomGuide, setZoomGuide] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(15 * 60);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptTxId, setReceiptTxId] = useState<string>('');

  const buildChannelsForMethod = (m: GatewayMethodId): ChannelOption[] => {
    const adminNumbers = (config?.paymentNumbers || []).filter((p) => p.method === m);
    const fallbackNumber = adminNumbers[0]?.number || '01964115795';

    const baseChannels: ChannelOption[] = DEFAULT_CHANNELS[m].map((ch) => {
      const matchedAdmin = adminNumbers.find(
        (pn) => pn.channelLabel.toUpperCase() === ch.label.toUpperCase()
      );
      return {
        ...ch,
        agentNumber: matchedAdmin?.number || fallbackNumber,
        typeLabel: matchedAdmin?.typeLabel || 'Personal (Send Money)',
      };
    });

    for (const pn of adminNumbers) {
      if (!baseChannels.some((b) => b.label.toUpperCase() === pn.channelLabel.toUpperCase())) {
        baseChannels.unshift({
          id: pn.id,
          label: pn.channelLabel,
          rangeLabel: 'Limit: 300 - 50K',
          min: 300,
          max: 50000,
          agentNumber: pn.number,
          typeLabel: pn.typeLabel,
        });
      }
    }
    return baseChannels;
  };

  const channels = buildChannelsForMethod(method);
  const selectedChannel = channels.find((c) => c.id === channelId) || channels[0];

  const handleSelectMethod = (nextMethod: GatewayMethodId) => {
    setMethod(nextMethod);
    const nextList = buildChannelsForMethod(nextMethod);
    const first = nextList[0];
    setChannelId(first.id);
    if (amount < first.min) setAmount(first.min);
    setError(null);
  };

  useEffect(() => {
    if (step !== 'loading') return;
    const timer = setTimeout(() => {
      setStep('cashier');
    }, 2000);
    return () => clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (step !== 'cashier') return;
    setCountdownSec(15 * 60);
    const timer = setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshBalance();
    } finally {
      setTimeout(() => setRefreshing(false), 450);
    }
  };

  const handleProceedToCashier = () => {
    setError(null);
    if (!Number.isFinite(amount) || amount < selectedChannel.min || amount > selectedChannel.max) {
      setError(
        `Deposit amount for ${selectedChannel.label} must be between ${selectedChannel.min.toLocaleString('en-US')} and ${selectedChannel.max.toLocaleString('en-US')} BDT.`
      );
      return;
    }
    setStatusMessage(null);
    setStep('loading');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyAgent = async () => {
    try {
      await navigator.clipboard.writeText(selectedChannel.agentNumber);
      setCopiedWallet(true);
      setTimeout(() => setCopiedWallet(false), 1800);
    } catch {
      setCopiedWallet(false);
    }
  };

  const handleCashierStatusRefresh = () => {
    setStatusMessage(`Order status refreshed · ${new Date().toLocaleTimeString('en-US')}`);
  };

  const handleCashierSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedTx = txId.trim();
    if (cleanedTx.length < 4) {
      setError('TrxID is required! Please enter a valid Transaction ID (at least 4 characters).');
      return;
    }
    setLoading(true);
    try {
      await onSubmit({
        amount,
        method,
        channel: selectedChannel.label,
        txId: cleanedTx,
        bonusPct: 0,
      });
      setReceiptTxId(cleanedTx);
      setStep('receipt');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment submission failed.');
    } finally {
      setLoading(false);
    }
  };

  const themeGradient =
    method === 'bKash'
      ? 'from-[#E2136E] to-[#B80D58]'
      : 'from-[#F15A22] to-[#DC2626]';

  // =========================================================================
  // STEP 1.5: 2-SECOND REAL PAYMENT GATEWAY LOADING SCREEN
  // =========================================================================
  if (step === 'loading') {
    return (
      <div className="fixed inset-0 z-50 bg-[#081123] text-white flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm rounded-3xl bg-[#101A30] border border-slate-800 p-7 text-center space-y-5 shadow-2xl">
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-slate-800 border-t-emerald-400 border-r-sky-400 animate-spin" />
            <span className="w-12 h-12 rounded-full bg-white overflow-hidden flex items-center justify-center p-1.5">
              {method === 'bKash' ? (
                <img src={BKASH_LOGO} alt="bKash" className="w-full h-full object-cover rounded-full" />
              ) : (
                <img src={NAGAD_LOGO} alt="Nagad" className="w-full h-full object-contain rounded-full" />
              )}
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="font-display text-sm font-extrabold tracking-wider text-emerald-400">
              GOPAY CASHIER
            </p>
            <h2 className="font-display text-lg font-bold text-white">
              Opening Secure Payment Gateway...
            </h2>
            <p className="text-xs text-slate-400">
              Connecting to {method} ({selectedChannel.label}) · BDT{' '}
              {amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Verified Checkout Session</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAGE 2: FULL-SCREEN GOPAY CASHIER GATEWAY PAGE
  // =========================================================================
  if (step === 'cashier') {
    const cashierHeaderBg = method === 'bKash' ? 'bg-[#E2136E]' : 'bg-[#F15A22]';
    const cashierAccentText = method === 'bKash' ? 'text-[#E2136E]' : 'text-[#F15A22]';
    const cashierButtonBg =
      method === 'bKash'
        ? 'bg-[#E2136E] hover:bg-[#C20E5D]'
        : 'bg-[#F15A22] hover:bg-[#D94A16]';
    const walletMethodTitle = method === 'bKash' ? 'bKash Send Money' : 'Nagad Send Money';
    const walletInstruction =
      method === 'bKash'
        ? 'To send funds to this bKash Personal account, please use '
        : 'To send funds to this Nagad Personal account, please use ';

    const guideItems = [
      { label: 'Send Money', icon: Send, color: 'text-[#E2136E]', highlight: true },
      { label: 'Mobile Recharge', icon: Smartphone, color: 'text-emerald-600', highlight: false },
      { label: 'Cash Out', icon: Banknote, color: 'text-cyan-600', highlight: false },
      { label: 'Payment', icon: ShoppingBag, color: 'text-amber-500', highlight: false },
      { label: 'Add Money', icon: PlusCircle, color: 'text-purple-600', highlight: false },
      { label: 'Pay Bill', icon: Lightbulb, color: 'text-amber-500', highlight: false },
      { label: 'Savings', icon: PiggyBank, color: 'text-pink-500', highlight: false },
      { label: 'Donation', icon: Heart, color: 'text-rose-500', highlight: false },
    ];

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F4F6F9] text-slate-900">
        <div className="max-w-lg mx-auto min-h-full bg-white sm:my-4 sm:min-h-0 sm:rounded-3xl sm:border sm:border-slate-200 overflow-hidden sm:shadow-xl">
          {/* Top Status Refresh Row */}
          <div className="px-4 py-3 bg-[#F4F6F9] border-b border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCashierStatusRefresh}
              className="px-3.5 py-2 min-h-[38px] rounded-md bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition-all shadow-xs"
            >
              Refresh Status
            </button>
            <button
              type="button"
              onClick={() => setStep('select')}
              className="px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-950 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          </div>

          {statusMessage && (
            <div className="px-4 py-2 bg-slate-100 text-slate-800 text-[11px] font-semibold text-center border-b border-slate-200">
              {statusMessage}
            </div>
          )}

          {/* GOPAY CASHIER Colored Header Banner */}
          <div className={`${cashierHeaderBg} text-white px-5 py-4 flex items-center justify-between gap-4`}>
            <div>
              <p className="font-mono text-xl sm:text-2xl font-extrabold tabular-nums">
                BDT {amount.toLocaleString('en-US')}
              </p>
              <p className="text-xs sm:text-sm font-medium text-white/90 mt-0.5">
                Send Money the exact amount only
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="inline-flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded bg-white ${cashierAccentText} font-display text-xs font-extrabold`}>
                  GOPAY
                </span>
                <span className="font-display text-sm font-semibold tracking-wider">CASHIER</span>
              </div>
              <p className="font-mono text-xs text-white/90 tabular-nums mt-1">
                {formatTimer(countdownSec)}
              </p>
            </div>
          </div>

          <form onSubmit={handleCashierSubmit} className="p-4 sm:p-5 space-y-4">
            <p className="text-xs sm:text-sm font-bold text-[#DC2626] leading-snug">
              Warning: If you send an amount different from BDT {amount.toLocaleString('en-US')},
              your deposit will not be credited automatically.
            </p>

            {/* Method Brand Banner */}
            <div className={`${cashierHeaderBg} text-white rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm`}>
              <span className="w-11 h-11 rounded-full bg-white overflow-hidden flex items-center justify-center shrink-0 p-1 shadow-xs">
                {method === 'bKash' ? (
                  <img
                    src={BKASH_LOGO}
                    alt="bKash"
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <img
                    src={NAGAD_LOGO}
                    alt="Nagad"
                    className="w-full h-full object-contain rounded-full"
                  />
                )}
              </span>
              <div>
                <p className="font-display text-sm sm:text-base font-bold">{walletMethodTitle}</p>
                <p className="text-[11px] text-white/90">
                  Channel · {selectedChannel.label} ({selectedChannel.typeLabel})
                </p>
              </div>
            </div>

            {/* Wallet No & Copy Box */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-900">
                Wallet Number <span className="text-purple-600">*</span>
              </p>
              <p className="text-xs sm:text-sm text-slate-800">
                {walletInstruction}
                <strong className="text-[#DC2626]">Send Money</strong> to this wallet:
              </p>

              <div className="rounded-xl bg-[#F4F5F7] border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                <span className="font-mono text-base sm:text-lg font-medium text-slate-900 tracking-wide truncate">
                  {selectedChannel.agentNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyAgent}
                  aria-label="Copy wallet number"
                  className={`min-h-[38px] px-2.5 rounded-lg ${cashierAccentText} hover:bg-slate-200/60 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0`}
                >
                  {copiedWallet ? <Check className="w-4 h-4" /> : <Copy className="w-5 h-5" />}
                  <span>{copiedWallet ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Wallet Send Money Visual Guide */}
            <div className="space-y-1.5">
              <div
                onClick={() => setZoomGuide(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setZoomGuide(true);
                }}
                className="relative rounded-2xl border border-slate-200 bg-white p-3 grid grid-cols-4 gap-2 cursor-pointer hover:border-slate-300 transition-colors"
              >
                {guideItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`rounded-lg p-2 flex flex-col items-center justify-center gap-1 text-center ${
                        item.highlight
                          ? 'border-2 border-[#DC2626] bg-white shadow-xs'
                          : 'bg-white opacity-75'
                      }`}
                    >
                      <Icon className={`w-6 h-6 ${item.color}`} />
                      <span
                        className={`text-[10px] leading-tight ${
                          item.highlight ? 'font-bold text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                  );
                })}
                <span className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-slate-600/80 text-white flex items-center justify-center">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-right text-[11px] text-slate-500">Tap to view step-by-step instructions</p>
            </div>

            {/* Required TrxID Field */}
            <div className="space-y-2 pt-1">
              <label htmlFor="cashier-trxid" className="block text-xs sm:text-sm font-bold text-slate-950">
                Enter Send Money TrxID{' '}
                <span className="text-[#DC2626]">(Required)</span>
              </label>
              <input
                id="cashier-trxid"
                type="text"
                required
                value={txId}
                onChange={(e) => setTxId(e.target.value)}
                placeholder="TrxID is required (e.g. 9G7H6K2L)"
                className="w-full min-h-[48px] px-4 rounded-xl border-2 border-[#DC2626] bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
              />
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full min-h-[50px] rounded-xl ${cashierButtonBg} text-white font-semibold text-sm active:scale-[0.98] transition-all disabled:opacity-50`}
            >
              {loading ? 'Submitting...' : 'Confirm Payment'}
            </button>
          </form>
        </div>

        {/* Zoomed Send Money Guide Modal */}
        {zoomGuide && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white text-slate-900 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">How to Send Money</h3>
                <button
                  type="button"
                  onClick={() => setZoomGuide(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
                <li>Open your {method} app and select <strong>Send Money</strong>.</li>
                <li>Enter Personal Number <strong className="font-mono text-slate-950">{selectedChannel.agentNumber}</strong>.</li>
                <li>Send the exact amount <strong className="font-mono text-slate-950">BDT {amount.toLocaleString('en-US')}</strong> and confirm with your PIN.</li>
                <li>Copy the <strong>TrxID</strong> from the confirmation SMS/receipt, paste it below, and submit.</li>
              </ol>
              <button
                type="button"
                onClick={() => setZoomGuide(false)}
                className={`w-full min-h-[44px] rounded-xl ${cashierButtonBg} text-white text-xs font-semibold`}
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STEP 3: FULL-SCREEN DEPOSIT CONFIRMATION WITH GREEN CHECKMARK LOGO
  // =========================================================================
  if (step === 'receipt') {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-white text-slate-900 flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-6 text-center">
          {/* Large Green Checkmark (Tick Mark) Logo */}
          <div className="w-24 h-24 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/35 ring-8 ring-emerald-100">
            <Check className="w-12 h-12 stroke-[3]" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold text-slate-950">
              Deposit Request Submitted
            </h1>
            <p className="text-sm text-slate-600">
              Your payment details have been received. Main Wallet will update automatically once verified.
            </p>
          </div>

          <dl className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-3 text-sm text-left">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Method &amp; Channel</dt>
              <dd className="font-semibold text-slate-950 text-right">
                {method} · {selectedChannel.label}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Amount</dt>
              <dd className="font-mono font-bold text-emerald-600 tabular-nums">
                BDT {amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">TrxID</dt>
              <dd className="font-mono font-semibold text-slate-950">{receiptTxId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Status</dt>
              <dd className="font-semibold text-emerald-600">Pending Verification</dd>
            </div>
          </dl>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[48px] rounded-xl border border-slate-300 text-slate-900 text-sm font-semibold hover:bg-slate-100"
            >
              Deposit History
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-md shadow-emerald-600/25 transition-colors"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAGE 1: FULL-SCREEN DEPOSIT METHOD & CHANNEL SELECTION
  // =========================================================================
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F4F6F9] text-slate-900">
      <div className="max-w-lg mx-auto min-h-full flex flex-col justify-between bg-[#F4F6F9] sm:my-4 sm:min-h-0 sm:rounded-3xl sm:border sm:border-slate-200 overflow-hidden sm:shadow-xl">
        {/* Top Header */}
        <div className="bg-white px-4 py-3.5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-800"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-base sm:text-lg font-bold text-slate-900">Deposit</h1>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-xs font-medium text-slate-600 hover:text-slate-950 whitespace-nowrap"
          >
            Deposit History
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1">
          {/* Dynamic Color Balance Banner */}
          <div className={`relative rounded-2xl bg-gradient-to-r ${themeGradient} text-white p-5 overflow-hidden shadow-md`}>
            <div className="flex items-center gap-2 text-xs font-medium text-white/95 mb-2">
              <Wallet className="w-4 h-4 text-amber-300" />
              <span>Main Wallet Balance</span>
            </div>
            <div className="flex items-center gap-3">
              <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                BDT {user.rechargeBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="Refresh balance"
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="mt-4 flex justify-end gap-3 font-mono text-xs tracking-widest text-white/75">
              <span>****</span>
              <span>****</span>
            </div>
          </div>

          {/* 2 Method Cards: Nagad & bKash */}
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { id: 'Nagad', title: 'Nagad', activeClass: 'from-[#F15A22] to-[#DC2626]' },
                { id: 'bKash', title: 'bKash', activeClass: 'from-[#E2136E] to-[#B80D58]' },
              ] as const
            ).map((item) => {
              const active = method === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMethod(item.id)}
                  className={`relative rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 border transition-all min-h-[92px] ${
                    active
                      ? `bg-gradient-to-br ${item.activeClass} text-white border-transparent shadow-md`
                      : 'bg-white text-slate-700 border-slate-100 hover:border-slate-300'
                  }`}
                >
                  <span className="w-11 h-11 rounded-xl overflow-hidden bg-white flex items-center justify-center shadow-xs p-1">
                    {item.id === 'Nagad' ? (
                      <img src={NAGAD_LOGO} alt="Nagad" className="w-full h-full object-contain" />
                    ) : (
                      <img src={BKASH_LOGO} alt="bKash" className="w-full h-full object-cover rounded-lg" />
                    )}
                  </span>
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Select Channel White Card */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className={`w-4 h-4 ${method === 'Nagad' ? 'text-[#F15A22]' : 'text-[#E2136E]'}`} />
              <span>Select Channel · Send Money Only</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {channels.map((ch) => {
                const active = selectedChannel.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setChannelId(ch.id);
                      if (amount < ch.min) setAmount(ch.min);
                      setError(null);
                    }}
                    className={`rounded-xl p-3 text-left transition-all ${
                      active
                        ? `bg-gradient-to-r ${themeGradient} text-white shadow-sm`
                        : 'bg-[#F7F8FA] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold truncate">{ch.label}</p>
                    <p
                      className={`text-[11px] font-mono mt-0.5 ${
                        active ? 'text-white/90' : 'text-slate-500'
                      }`}
                    >
                      {ch.rangeLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deposit Amount White Card */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Deposit Amount</span>
              <span className="text-[11px] font-mono text-slate-500">
                BDT {selectedChannel.min.toLocaleString('en-US')} - {selectedChannel.max.toLocaleString('en-US')}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {DEPOSIT_AMOUNTS.map((preset) => {
                const active = amount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(preset);
                      setError(null);
                    }}
                    className={`min-h-[38px] rounded-xl font-mono text-xs font-semibold tabular-nums transition-all ${
                      active
                        ? `bg-gradient-to-r ${themeGradient} text-white`
                        : 'bg-[#F7F8FA] text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset >= 1000 ? `${preset / 1000}K` : preset}
                  </button>
                );
              })}
            </div>

            <div className="relative flex items-center">
              <span className="absolute left-3.5 font-mono text-xs font-bold text-slate-700">BDT</span>
              <input
                type="number"
                min={selectedChannel.min}
                max={selectedChannel.max}
                value={amount || ''}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full min-h-[44px] pl-12 pr-4 rounded-xl border border-slate-200 bg-[#F7F8FA] font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
              />
            </div>

            {error && (
              <div role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Deposit Summary Bar */}
        <div className="bg-white border-t border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3 sticky bottom-0 z-10">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 truncate">Method · {method} (Send Money)</p>
            <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              Channel · {selectedChannel.label}
            </p>
          </div>
          <button
            type="button"
            onClick={handleProceedToCashier}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r ${themeGradient} text-white font-mono text-xs sm:text-sm font-bold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-md`}
          >
            Deposit BDT {Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </button>
        </div>
      </div>
    </div>
  );
}

interface WithdrawViewProps {
  user: UserProfile;
  requirePassword?: boolean;
  onBack: () => void;
  onOpenHistory: () => void;
  onRefreshBalance: () => Promise<void>;
  onGoToBankCard: () => void;
  onSubmit: (payload: {
    amount: number;
    password: string;
    method: 'bKash' | 'Nagad';
  }) => Promise<void>;
}

const WITHDRAW_PRESETS = [200, 500, 1000, 2000, 5000, 10000];

export function WithdrawView({
  user,
  requirePassword = true,
  onBack,
  onOpenHistory,
  onRefreshBalance,
  onGoToBankCard,
  onSubmit,
}: WithdrawViewProps) {
  const savedMethod: GatewayMethodId = user.bankName === 'Nagad' ? 'Nagad' : 'bKash';
  const [selectedMethod, setSelectedMethod] = useState<GatewayMethodId>(savedMethod);
  const [amount, setAmount] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedMethod(user.bankName === 'Nagad' ? 'Nagad' : 'bKash');
  }, [user.bankName]);

  const hasBankCard = Boolean(user.bankCardVerified && user.bankAccountNumber);
  const withdrawBalance = Number(user.withdrawalBalance || 0);
  const mainBalance = Number(user.rechargeBalance || 0);

  const themeGradient =
    selectedMethod === 'bKash'
      ? 'from-[#E2136E] to-[#B80D58]'
      : 'from-[#F15A22] to-[#DC2626]';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshBalance();
    } finally {
      setTimeout(() => setRefreshing(false), 450);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasBankCard) {
      setError('Please complete your bank card setup first.');
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 200) {
      setError('Minimum withdrawal amount is 200 BDT.');
      return;
    }
    if (numAmount > withdrawBalance) {
      setError(
        'Insufficient Withdraw Balance. Deposit balance cannot be withdrawn — only 24h Bot profit is added to Withdraw Balance.'
      );
      return;
    }
    if (requirePassword && !password.trim()) {
      setError('Please enter your account password.');
      return;
    }
    setLoading(true);
    try {
      await onSubmit({
        amount: numAmount,
        password: requirePassword ? password : '',
        method: selectedMethod,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal submission failed.');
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
          <h1 className="font-display text-base sm:text-lg font-bold text-slate-900">Withdraw</h1>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-xs font-medium text-slate-600 hover:text-slate-950 whitespace-nowrap"
          >
            Withdraw History
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 flex-1">
          {/* Dynamic Color Withdraw Balance Banner */}
          <div
            className={`relative rounded-2xl bg-gradient-to-r ${themeGradient} text-white p-5 overflow-hidden shadow-md`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-white/95 mb-2">
              <span className="inline-flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-300" />
                <span>Withdraw Balance (Bot 24h Profit)</span>
              </span>
              {hasBankCard && withdrawBalance >= 200 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(String(Math.floor(withdrawBalance)));
                    setError(null);
                  }}
                  className="px-3 py-1 rounded-full bg-white text-slate-950 text-[11px] font-bold"
                >
                  Max
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                BDT {withdrawBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="Refresh balance"
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-white/20 space-y-1 text-[11px] text-white/90">
              <div className="flex items-center justify-between gap-2">
                <span>Main Wallet (Deposit · Non-withdrawable)</span>
                <span className="font-mono font-bold tabular-nums">
                  BDT {mainBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-white/80">
                Only profit from completed 24h Bot cycles is added to Withdraw Balance.
              </p>
            </div>
          </div>

          {/* Payment Method Logo Cards (bKash & Nagad) */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Select Withdraw Method</span>
              {hasBankCard && (
                <button
                  type="button"
                  onClick={onGoToBankCard}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Setup / Change Card
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'bKash', title: 'bKash', activeClass: 'from-[#E2136E] to-[#B80D58]' },
                  { id: 'Nagad', title: 'Nagad', activeClass: 'from-[#F15A22] to-[#DC2626]' },
                ] as const
              ).map((item) => {
                const active = selectedMethod === item.id;
                const isLinked = hasBankCard && savedMethod === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedMethod(item.id);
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
                    {isLinked && (
                      <span
                        className={`text-[10px] font-mono ${
                          active ? 'text-white/90' : 'text-emerald-600 font-semibold'
                        }`}
                      >
                        Linked Card
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {!hasBankCard ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5 text-center">
                <p className="text-xs font-semibold text-amber-900">
                  Please setup your bKash or Nagad number in Bank Card Setup before withdrawing.
                </p>
                <button
                  type="button"
                  onClick={onGoToBankCard}
                  className={`w-full min-h-[42px] rounded-xl bg-gradient-to-r ${themeGradient} text-white text-xs font-bold`}
                >
                  Go to Bank Card Setup
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center p-1 shrink-0">
                    {selectedMethod === 'Nagad' ? (
                      <img src={NAGAD_LOGO} alt="Nagad" className="w-full h-full object-contain" />
                    ) : (
                      <img
                        src={BKASH_LOGO}
                        alt="bKash"
                        className="w-full h-full object-cover rounded-lg"
                      />
                    )}
                  </span>
                  <div className="min-w-0 text-xs">
                    <p className="text-slate-500 truncate">
                      {selectedMethod} Payout Account · {user.bankHolderName || user.fullName}
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900 truncate">
                      {user.bankAccountNumber}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoToBankCard}
                  className="text-xs font-semibold text-blue-600 hover:underline shrink-0"
                >
                  Change
                </button>
              </div>
            )}
          </div>

          {hasBankCard && (
            <>
              {/* Amount Presets & Input */}
              <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">Withdraw Amount</span>
                  <span className="text-[11px] font-mono text-slate-500">Min: BDT 200</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {WITHDRAW_PRESETS.map((preset) => {
                    const active = Number(amount) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setAmount(String(preset));
                          setError(null);
                        }}
                        className={`min-h-[38px] rounded-xl font-mono text-xs font-semibold tabular-nums transition-all ${
                          active
                            ? `bg-gradient-to-r ${themeGradient} text-white`
                            : 'bg-[#F7F8FA] text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {preset >= 1000 ? `${preset / 1000}K` : preset} BDT
                      </button>
                    );
                  })}
                </div>

                <div className="relative flex items-center">
                  <span className="absolute left-3.5 font-mono text-xs font-bold text-slate-700">
                    BDT
                  </span>
                  <input
                    type="number"
                    min={200}
                    required
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setError(null);
                    }}
                    placeholder="Enter amount (Min 200 BDT)"
                    className="w-full min-h-[46px] pl-12 pr-4 rounded-xl border border-slate-200 bg-[#F7F8FA] font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Account Password Card */}
              {requirePassword && (
                <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-2">
                  <label htmlFor="wd-password" className="block text-sm font-bold text-slate-900">
                    Account Password
                  </label>
                  <input
                    id="wd-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="Enter your account password to confirm"
                    className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 bg-[#F7F8FA] text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}
            </>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
            >
              {error}
            </div>
          )}

          {hasBankCard && (
            <div className="bg-white border-t border-slate-200 -mx-4 px-4 py-3.5 flex items-center justify-between gap-3 sticky bottom-0 z-10">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 truncate">Method · {selectedMethod}</p>
                <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 truncate">
                  {user.bankAccountNumber}
                </p>
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r ${themeGradient} text-white font-semibold text-xs sm:text-sm hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-md disabled:opacity-50`}
              >
                {loading ? 'Submitting...' : 'Confirm Withdrawal'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
