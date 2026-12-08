import { useCallback, useEffect, useState } from 'react';
import {
  claimDailySalary,
  clearStoredToken,
  fetchAppConfig,
  fetchLiveActivityFeed,
  fetchSession,
  getStoredToken,
  isExpressBackendActive,
  loginAccount,
  redeemGiftCode,
  registerAccount,
  saveBankCard,
  settleBotWallet,
  submitRecharge,
  submitWithdraw,
  transferToBotWallet,
  updateAccountDetails,
} from './api';
import { createDefaultPublicConfig } from './data/plans';
import { subscribeDemoSync } from './demoFallback';
import {
  AccountDetailsView,
  BankCardView,
  DailySalaryModal,
  GiftCodeModal,
  NotificationsDrawer,
  PaymentRecordView,
  TelegramJoinModal,
} from './components/AccountModals';
import { AdminPanel } from './components/AdminPanel';
import { AuthView } from './components/AuthView';
import { BonusView } from './components/BonusView';
import { EarningView } from './components/EarningView';
import { HomeView } from './components/HomeView';
import { LiveChatView } from './components/LiveChatView';
import { BottomTabBar, TopHeader } from './components/Navigation';
import { RechargeView, WithdrawView } from './components/PaymentSubPages';
import { ProfileView } from './components/ProfileView';
import { TeamView } from './components/TeamView';
import type {
  LiveFeedItem,
  PayoutMethod,
  PublicAppConfig,
  SubPage,
  TabKey,
  UserAccountBundle,
} from './types';

const DEFAULT_PUBLIC_CONFIG: PublicAppConfig = createDefaultPublicConfig();

function isAdminPath(): boolean {
  return (
    window.location.pathname === '/admin' ||
    window.location.pathname.startsWith('/admin/') ||
    window.location.hash.startsWith('#/admin')
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminPath());
  const [bundle, setBundle] = useState<UserAccountBundle | null>(null);
  const [appConfig, setAppConfig] = useState<PublicAppConfig>(DEFAULT_PUBLIC_CONFIG);
  const [liveFeed, setLiveFeed] = useState<LiveFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [subPage, setSubPage] = useState<SubPage>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showTelegramPopup, setShowTelegramPopup] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone?: 'default' | 'success' } | null>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('register');

  const searchParams = new URLSearchParams(window.location.search);
  const urlRefCode = (searchParams.get('ref') || '').trim();
  const isRegisterUrl =
    Boolean(urlRefCode) ||
    window.location.pathname === '/register' ||
    window.location.hash.startsWith('#/register') ||
    searchParams.get('mode') === 'register';

  const showToast = useCallback((msg: string, tone: 'default' | 'success' = 'default') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((current) => (current?.msg === msg ? null : current));
    }, 3500);
  }, []);

  // Sync browser page title dynamically with admin siteName setting
  useEffect(() => {
    if (appConfig.siteName) {
      document.title = `${appConfig.siteName} — Automated Bot Earning Platform`;
    }
  }, [appConfig.siteName]);

  // Block manual copying of page text/numbers/codes while allowing Copy buttons & inputs
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    const handleBlockCopy = (e: Event) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    document.addEventListener('copy', handleBlockCopy);
    document.addEventListener('cut', handleBlockCopy);
    document.addEventListener('contextmenu', handleBlockCopy);
    return () => {
      document.removeEventListener('copy', handleBlockCopy);
      document.removeEventListener('cut', handleBlockCopy);
      document.removeEventListener('contextmenu', handleBlockCopy);
    };
  }, []);

  const refreshLiveData = useCallback(async () => {
    try {
      const [cfg, feed] = await Promise.all([
        fetchAppConfig().catch(() => null),
        fetchLiveActivityFeed().catch(() => null),
      ]);
      if (cfg) setAppConfig(cfg);
      if (feed) setLiveFeed(feed);
    } catch {
      // Keep current state on transient errors
    }

    if (getStoredToken()) {
      try {
        const session = await fetchSession();
        setBundle(session);
      } catch {
        // Ignore if unauthenticated
      }
    }
  }, []);

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isAdminPath());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  // Initial load: fetch config, live feed & restore account session cleanly
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cfg, feed] = await Promise.all([
          fetchAppConfig().catch(() => DEFAULT_PUBLIC_CONFIG),
          fetchLiveActivityFeed().catch(() => []),
        ]);
        if (!active) return;
        setAppConfig(cfg);
        setLiveFeed(feed);

        if (getStoredToken()) {
          try {
            const loaded = await fetchSession();
            if (!active) return;
            setBundle(loaded);
            if (
              isRegisterUrl &&
              (!urlRefCode ||
                urlRefCode.toUpperCase() !== (loaded.user.referralCode || '').toUpperCase())
            ) {
              setAuthInitialMode('register');
              setSubPage('auth');
            }
          } catch {
            if (!active) return;
            clearStoredToken();
            setBundle(null);
            setAuthInitialMode('register');
          }
        } else {
          setBundle(null);
          setAuthInitialMode('register');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isRegisterUrl, urlRefCode]);

  // Real-time Express SSE + cross-tab Demo sync
  useEffect(() => {
    let events: EventSource | null = null;
    let cancelled = false;
    const handleSync = () => {
      void refreshLiveData();
    };

    const unsubDemo = subscribeDemoSync(handleSync);

    void isExpressBackendActive().then((active) => {
      if (cancelled || !active) return;
      events = new EventSource('/api/events');
      events.addEventListener('sync', handleSync);
    });

    return () => {
      cancelled = true;
      unsubDemo();
      if (events) {
        events.removeEventListener('sync', handleSync);
        events.close();
      }
    };
  }, [refreshLiveData]);

  const handleSelectTab = (tab: TabKey) => {
    setActiveTab(tab);
    setSubPage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = () => {
    clearStoredToken();
    setBundle(null);
    setAuthInitialMode('login');
    setSubPage('auth');
  };

  const clearReferralUrl = () => {
    if (
      window.location.search.includes('ref=') ||
      window.location.search.includes('mode=') ||
      window.location.pathname === '/register' ||
      window.location.hash.startsWith('#/register')
    ) {
      window.history.replaceState(null, '', '/');
    }
  };

  const handleLogin = async (phone: string, password: string) => {
    const next = await loginAccount(phone, password);
    clearReferralUrl();
    setBundle(next);
    setSubPage(null);
    setActiveTab('home');
    setShowTelegramPopup(true);
    showToast(`Signed in as ${next.user.phone}`);
  };

  const handleRegister = async (payload: {
    phone: string;
    password: string;
    fullName?: string;
    referralCode?: string;
  }) => {
    const next = await registerAccount(payload);
    clearReferralUrl();
    setBundle(next);
    setSubPage(null);
    setActiveTab('home');
    setShowTelegramPopup(true);
    showToast(
      `Registration successful! ${appConfig.registrationBonus} BDT bonus added to your Main Wallet.`
    );
  };

  const handleTransferToBot = async (amount: number) => {
    const next = await transferToBotWallet(amount);
    setBundle(next);
    showToast(
      `BDT ${amount.toLocaleString('en-US')} transferred to Bot Wallet. 24-hour reminder started!`
    );
  };

  const handleAutoSettleBot = useCallback(async () => {
    try {
      const next = await settleBotWallet();
      setBundle(next);
      void refreshLiveData();
      showToast('24-hour Bot cycle completed! 2x profit added to your Main Wallet.');
    } catch {
      // Ignore if already settled
    }
  }, [refreshLiveData, showToast]);

  const handleRefreshBalance = async () => {
    const next = await fetchSession();
    setBundle(next);
  };

  const handleRechargeSubmit = async (payload: {
    amount: number;
    method: string;
    channel?: string;
    txId?: string;
    bonusPct?: number;
  }) => {
    const next = await submitRecharge(payload);
    setBundle(next);
    void refreshLiveData();
    showToast('Deposit request submitted. Main Wallet will update after admin confirmation.');
  };

  const handleWithdrawSubmit = async (payload: {
    amount: number;
    password: string;
    method: 'bKash' | 'Nagad';
  }) => {
    const next = await submitWithdraw(payload);
    setBundle(next);
    void refreshLiveData();
    setSubPage('records');
    showToast(
      `Withdrawal request for BDT ${payload.amount.toLocaleString('en-US')} submitted.`,
      'success'
    );
  };

  const handleSaveBankCard = async (payload: {
    bankHolderName: string;
    bankName: PayoutMethod;
    bankAccountNumber: string;
  }) => {
    const next = await saveBankCard(payload);
    setBundle(next);
    showToast('Bank card setup successfully', 'success');
  };

  const handleClaimSalary = async () => {
    const next = await claimDailySalary();
    setBundle(next);
    showToast('Daily salary bonus added to your Main Wallet.');
  };

  const handleRedeemGift = async (code: string) => {
    const next = await redeemGiftCode(code);
    setBundle(next);
    showToast(`Gift code ${code.toUpperCase()} redeemed successfully.`);
  };

  const handleUpdateAccount = async (payload: {
    fullName?: string;
    payoutMethod?: PayoutMethod;
    payoutAccount?: string;
    newPassword?: string;
  }) => {
    const next = await updateAccountDetails(payload);
    setBundle(next);
    showToast('Account settings saved.');
  };

  if (isAdminRoute) {
    return (
      <AdminPanel
        onExitToApp={() => {
          window.history.pushState(null, '', '/');
          setIsAdminRoute(false);
          void refreshLiveData();
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#051436] text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[#1B3B82] border-t-[#FFF200] animate-spin mx-auto" />
          <p className="text-xs text-blue-200">Loading {appConfig.siteName}...</p>
        </div>
      </div>
    );
  }

  if (!bundle || !bundle.user || subPage === 'auth') {
    return (
      <div className="min-h-screen bg-[#051436] text-slate-50">
        <AuthView
          siteName={appConfig.siteName}
          logoUrl={appConfig.logoUrl}
          registrationBonus={appConfig.registrationBonus}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onCancel={bundle?.user ? () => setSubPage(null) : undefined}
          initialReferralCode={urlRefCode}
          initialMode={isRegisterUrl ? 'register' : authInitialMode}
        />
      </div>
    );
  }

  const safeTransactions = Array.isArray(bundle.transactions) ? bundle.transactions : [];
  const safeTeam = Array.isArray(bundle.team) ? bundle.team : [];
  const safeRedeemedCodes = Array.isArray(bundle.user.redeemedCodes)
    ? bundle.user.redeemedCodes
    : [];

  return (
    <div className="min-h-screen bg-[#051436] text-slate-50 pb-24 md:pb-12">
      <TopHeader
        siteName={appConfig.siteName}
        logoUrl={appConfig.logoUrl}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenNotifications={() => setNotificationsOpen(true)}
        unreadCount={safeTransactions.length > 0 ? 1 : 0}
      />

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6">
        {subPage === 'recharge' ? (
          <RechargeView
            user={bundle.user}
            config={appConfig}
            onBack={() => setSubPage(null)}
            onOpenHistory={() => setSubPage('records')}
            onRefreshBalance={handleRefreshBalance}
            onSubmit={handleRechargeSubmit}
          />
        ) : subPage === 'withdraw' ? (
          <WithdrawView
            user={bundle.user}
            requirePassword={true}
            onBack={() => setSubPage(null)}
            onOpenHistory={() => setSubPage('records')}
            onRefreshBalance={handleRefreshBalance}
            onGoToBankCard={() => setSubPage('bank-card')}
            onSubmit={handleWithdrawSubmit}
          />
        ) : subPage === 'bank-card' ? (
          <BankCardView
            user={bundle.user}
            onBack={() => setSubPage(null)}
            onSave={handleSaveBankCard}
          />
        ) : subPage === 'account' ? (
          <AccountDetailsView
            user={bundle.user}
            onBack={() => setSubPage(null)}
            onSave={handleUpdateAccount}
          />
        ) : subPage === 'records' ? (
          <PaymentRecordView transactions={safeTransactions} onBack={() => setSubPage(null)} />
        ) : subPage === 'support' ? (
          <LiveChatView
            user={bundle.user}
            siteName={appConfig.siteName}
            supportUrl={appConfig.supportUrl}
            telegramGroupUrl={appConfig.telegramGroupUrl}
            onBack={() => setSubPage(null)}
          />
        ) : subPage === 'team' ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSubPage(null)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#101A30] border border-slate-800 text-xs font-semibold text-slate-200 hover:border-sky-500 inline-flex items-center gap-2 transition-colors"
            >
              Back
            </button>
            <TeamView user={bundle.user} team={safeTeam} />
          </div>
        ) : activeTab === 'home' ? (
          <HomeView
            banners={appConfig.heroBanners}
            siteName={appConfig.siteName}
            logoUrl={appConfig.logoUrl}
            liveFeed={liveFeed}
            mainBalance={bundle.user.rechargeBalance}
            onOpenRecharge={() => setSubPage('recharge')}
            onOpenWithdraw={() => setSubPage('withdraw')}
            onOpenEarning={() => handleSelectTab('earning')}
            onOpenTeam={() => setSubPage('team')}
            onOpenSupport={() => setSubPage('support')}
          />
        ) : activeTab === 'earning' ? (
          <EarningView
            user={bundle.user}
            transactions={safeTransactions}
            onTransferToBot={handleTransferToBot}
            onAutoSettleBot={handleAutoSettleBot}
          />
        ) : activeTab === 'bonus' ? (
          <BonusView />
        ) : (
          <ProfileView
            user={bundle.user}
            team={safeTeam}
            transactions={safeTransactions}
            onOpenSubPage={(page) => setSubPage(page)}
            onOpenEarning={() => handleSelectTab('earning')}
            onOpenTeam={() => setSubPage('team')}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <BottomTabBar activeTab={activeTab} onSelectTab={handleSelectTab} />

      {notificationsOpen && (
        <NotificationsDrawer
          transactions={safeTransactions}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {subPage === 'salary' && (
        <DailySalaryModal
          user={bundle.user}
          team={safeTeam}
          onClose={() => setSubPage(null)}
          onClaim={handleClaimSalary}
        />
      )}

      {subPage === 'gift' && (
        <GiftCodeModal
          redeemedCodes={safeRedeemedCodes}
          onClose={() => setSubPage(null)}
          onRedeem={handleRedeemGift}
        />
      )}

      {showTelegramPopup && (
        <TelegramJoinModal
          siteName={appConfig.siteName}
          telegramGroupUrl={appConfig.telegramGroupUrl}
          supportUrl={appConfig.supportUrl}
          welcomeNotice={appConfig.welcomeNotice}
          onClose={() => setShowTelegramPopup(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold shadow-2xl border max-w-[90vw] text-center ${
            toast.tone === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-white text-black border-zinc-200'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
