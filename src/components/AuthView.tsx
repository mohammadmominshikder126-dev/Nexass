import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Phone, Tag, User } from 'lucide-react';
import { AUTH_GRILLE_IMAGE, BESTBUY_LOGO_IMAGE } from '../data/plans';
import { BrandMark } from './BrandMark';

interface AuthViewProps {
  siteName?: string;
  logoUrl?: string;
  registrationBonus?: number;
  onLogin: (phone: string, password: string) => Promise<void>;
  onRegister: (payload: {
    phone: string;
    password: string;
    fullName?: string;
    referralCode?: string;
  }) => Promise<void>;
  onCancel?: () => void;
  initialReferralCode?: string;
  initialMode?: 'login' | 'register';
}

export function AuthView({
  siteName = 'Bestbuy.com',
  logoUrl,
  registrationBonus = 150,
  onLogin,
  onRegister,
  onCancel,
  initialReferralCode = '',
  initialMode = 'register',
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(
    initialReferralCode ? 'register' : initialMode
  );
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const isBestBuy =
    !siteName ||
    siteName.trim().toLowerCase() === 'bestbuy.com' ||
    siteName.trim().toLowerCase() === 'nexasworld';
  const resolvedLogo = logoUrl && logoUrl.trim() ? logoUrl.trim() : BESTBUY_LOGO_IMAGE;

  useEffect(() => {
    if (initialReferralCode) {
      setReferralCode(initialReferralCode);
      setMode('register');
    } else {
      setMode(initialMode);
    }
  }, [initialReferralCode, initialMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await onLogin(phone, password);
      } else {
        await onRegister({ phone, password, fullName, referralCode });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-white">
      {/* Full-Width Top Bestbuy.com Store Banner */}
      <div className="relative w-full h-48 sm:h-56 bg-[#002D72] flex flex-col justify-between p-5 shrink-0">
        {!imgError && (
          <img
            src={AUTH_GRILLE_IMAGE}
            alt="Bestbuy.com showcase banner"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#002D72]/70 via-[#0046BE]/35 to-[#001A4D]/90" />
        <div className="relative z-10 w-full max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-white">
            <BrandMark className="w-11 h-8" logoUrl={resolvedLogo} siteName={siteName} />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight drop-shadow">
              {isBestBuy ? (
                <>
                  Bestbuy<span className="text-[#FFF200]">.com</span>
                </>
              ) : (
                siteName
              )}
            </span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-xs font-semibold text-white bg-black/50 px-3.5 py-1.5 rounded-full"
            >
              Back
            </button>
          )}
        </div>
      </div>

      {/* Full-Screen Overlapping White Auth Sheet */}
      <div className="relative flex-1 w-full -mt-7 bg-white text-slate-900 rounded-t-[28px] px-5 sm:px-8 pt-6 pb-6 flex flex-col justify-between">
        <div className="w-full max-w-md mx-auto space-y-4">
          {/* Bestbuy.com Centered Logo Display on Login & Registration */}
          <div className="flex flex-col items-center justify-center gap-1.5 pb-1">
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#0046BE]/5 border border-[#0046BE]/15 shadow-xs">
              <img
                src={resolvedLogo}
                alt={`${siteName} logo`}
                className="h-9 sm:h-10 w-auto object-contain"
              />
              <span className="font-display text-xl sm:text-2xl font-extrabold text-[#002D72] tracking-tight">
                {isBestBuy ? (
                  <>
                    Bestbuy<span className="text-[#0046BE]">.com</span>
                  </>
                ) : (
                  siteName
                )}
              </span>
            </div>
          </div>

          {/* Full-Screen Mode Switcher (Registration / Login) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('register');
              }}
              className={`min-h-[40px] rounded-full text-xs sm:text-sm font-bold transition-all ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-[#0046BE] to-[#002D85] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Registration
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('login');
              }}
              className={`min-h-[40px] rounded-full text-xs sm:text-sm font-bold transition-all ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-[#0046BE] to-[#002D85] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Login
            </button>
          </div>

          {mode === 'register' && (
            <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE047] text-[#002D72] text-xs font-bold text-center">
              Get {registrationBonus} BDT free bonus when you register a new account!
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-[48px] pl-11 pr-4 rounded-full border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0046BE]"
                />
              </div>
            )}

            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
              <input
                type="text"
                autoComplete="username"
                required
                minLength={4}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Account or mobile number (e.g. 017XXXXXXXX)"
                className="w-full min-h-[48px] pl-11 pr-4 rounded-full border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0046BE]"
              />
            </div>

            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 4 characters)"
                className="w-full min-h-[48px] pl-11 pr-11 rounded-full border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0046BE]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {mode === 'register' && (
              <div className="relative flex items-center">
                <Tag className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Invitation code (optional)"
                  className="w-full min-h-[48px] pl-11 pr-4 rounded-full border border-slate-300 bg-white font-mono text-xs sm:text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0046BE]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] mt-1 rounded-full bg-gradient-to-r from-[#0046BE] to-[#002D85] text-white font-bold text-sm shadow-lg shadow-[#0046BE]/30 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Login'
                : `Register (${registrationBonus} BDT Bonus)`}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600 pt-1">
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className="font-bold text-[#0046BE] underline underline-offset-4"
                >
                  Register now
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                  className="font-bold text-[#0046BE] underline underline-offset-4"
                >
                  Login here
                </button>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Bottom Full-Width Best Buy Royal Blue Wave Footer */}
      <div className="w-full h-14 bg-[#002366] relative overflow-hidden shrink-0">
        <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="w-full h-full" aria-hidden="true">
          <path d="M0,25 C120,55 240,5 400,30 L400,60 L0,60 Z" fill="#0046BE" fillOpacity="0.65" />
        </svg>
      </div>
    </div>
  );
}
