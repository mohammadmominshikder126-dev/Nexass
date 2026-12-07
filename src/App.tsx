import { useCallback, useEffect, useState } from 'react';
import {
  buyVipPlan,
  claimDailyProductIncome,
  claimDailySalary,
  clearStoredToken,
  fetchAppConfig,
  fetchSession,
  getStoredToken,
  isExpressBackendActive,
  loginAccount,
  redeemGiftCode,
  registerAccount,
  saveBankCard,
  submitRecharge,
  submitWithdraw,
  updateAccountDetails,
} from './api';
import { createDefaultPublicConfig, VIP_PLANS } from './data/plans';
import { subscribeDemoSync } from './demoFallback';
import {
  AccountDetailsView,
  BankCardView,
  CustomerServiceModal,
  DailySalaryModal,
  GiftCodeModal,
  NotificationsDrawer,
  PaymentRecordView,
  PlanConfirmModal,
  SideMenuDrawer,
  TelegramJoinModal,
} from './components/AccountModals';
import { AdminPanel } from './components/AdminPanel';
import { AuthView } from './components/AuthView';
import { HomeView } from './components/HomeView';
import { BottomTabBar, TopHeader } from './components/Navigation';
import { RechargeView, WithdrawView } from './components/PaymentSubPages';
import { ProductsView } from './components/ProductsView';
import { ProfileView } from './components/ProfileView';
import { TeamView } from './components/TeamView';
import type {
  PayoutMethod,
  PublicAppConfig,
  SubPage,
  TabKey,
  UserAccountBundle,
  VipPlan,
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
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [productsSubTab, setProductsSubTab] = useState<'catalog' | 'active'>('catalog');
  const [subPage, setSubPage] = useState<SubPage>(null);
  const [selectedPlan, setSelectedPlan] = useState<VipPlan | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showTelegramPopup, setShowTelegramPopup] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('register');

  const searchParams = new URLSearchParams(window.location.search);
  const urlRefCode = (searchParams.get('ref') || '').trim();
  const isRegisterUrl =
    Boolean(urlRefCode) ||
    window.location.pathname === '/register' ||
    window.location.hash.startsWith('#/register') ||
    searchParams.get('mode') === 'register';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3500);
  };

  // Sync browser page title dynamically with admin siteName setting
  useEffect(() => {
    if (appConfig.siteName) {
      document.title = `${appConfig.siteName} — VIP Investment Platform`;
    }
  }, [appConfig.siteName]);

  const refreshLiveData = useCallback(async () => {
    try {
      const cfg = await fetchAppConfig();
      setAppConfig(cfg);
    } catch {
      // Keep current config on transient errors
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

  // Initial load: fetch config & restore account session cleanly
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cfg = await fetchAppConfig().catch(() => DEFAULT_PUBLIC_CONFIG);
        if (!active) return;
        setAppConfig(cfg);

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
      `Registration successful! ${appConfig.registrationBonus} BDT bonus added to your account.`
    );
  };

  const handleSelectPlan = (plan: VipPlan) => {
    if (!bundle) {
      setSubPage('auth');
      return;
    }
    setSelectedPlan(plan);
  };

  const handleConfirmPlan = async (planId: string) => {
    const catalog =
      Array.isArray(appConfig.vipPlans) && appConfig.vipPlans.length > 0
        ? appConfig.vipPlans
        : VIP_PLANS;
    const matchedPlan = catalog.find((p) => p.id === planId);
    if (!matchedPlan) {
      throw new Error('Selected VIP plan was not found.');
    }

    const next = await buyVipPlan(planId);
    setBundle(next);
    setSelectedPlan(null);
    setProductsSubTab('active');
    setActiveTab('products');
    setSubPage(null);
    showToast('VIP plan activated! Check your 24-hour reminder in My Products.');
  };

  const handleClaimIncome = async (productId: string) => {
    setClaimingId(productId);
    try {
      const next = await claimDailyProductIncome(productId);
      setBundle(next);
      showToast('Daily income added to your withdrawal balance.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not claim daily income.');
    } finally {
      setClaimingId(null);
    }
  };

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
    showToast('Deposit request submitted. Balance will update after admin confirmation.');
  };

  const handleWithdrawSubmit = async (payload: { amount: number; password: string }) => {
    const next = await submitWithdraw(payload);
    setBundle(next);
    setSubPage('records');
    showToast(`Withdrawal request for BDT ${payload.amount.toLocaleString('en-US')} submitted.`);
  };

  const handleSaveBankCard = async (payload: {
    bankHolderName: string;
    bankName: PayoutMethod;
    bankAccountNumber: string;
  }) => {
    const next = await saveBankCard(payload);
    setBundle(next);
    showToast('Bank card saved successfully.');
  };

  const handleClaimSalary = async () => {
    const next = await claimDailySalary();
    setBundle(next);
    showToast('Daily salary bonus added to your withdrawal balance.');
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
      <div className="min-h-screen bg-[#081123] text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-slate-700 border-t-sky-400 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Loading {appConfig.siteName}...</p>
        </div>
      </div>
    );
  }

  if (!bundle || !bundle.user || subPage === 'auth') {
    return (
      <div className="min-h-screen bg-[#081123] text-slate-50">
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
  const safeProducts = Array.isArray(bundle.products) ? bundle.products : [];
  const safeTeam = Array.isArray(bundle.team) ? bundle.team : [];
  const safeRedeemedCodes = Array.isArray(bundle.user.redeemedCodes)
    ? bundle.user.redeemedCodes
    : [];

  return (
    <div className="min-h-screen bg-[#081123] text-slate-50 pb-24 md:pb-12">
      <TopHeader
        siteName={appConfig.siteName}
        logoUrl={appConfig.logoUrl}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenMenu={() => setMenuOpen(true)}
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
            products={safeProducts}
            requirePassword={true}
            onBack={() => setSubPage(null)}
            onGoToPlans={() => {
              setSubPage(null);
              setActiveTab('home');
            }}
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
        ) : activeTab === 'home' ? (
          <HomeView
            plans={appConfig.vipPlans}
            banners={appConfig.heroBanners}
            onSelectPlan={handleSelectPlan}
            onOpenRecharge={() => setSubPage('recharge')}
            onOpenWithdraw={() => setSubPage('withdraw')}
            onOpenSupport={() => setSubPage('support')}
          />
        ) : activeTab === 'products' ? (
          <ProductsView
            plans={appConfig.vipPlans}
            products={safeProducts}
            onClaimIncome={handleClaimIncome}
            onSelectPlan={handleSelectPlan}
            claimingId={claimingId}
            defaultTab={productsSubTab}
          />
        ) : activeTab === 'team' ? (
          <TeamView user={bundle.user} team={safeTeam} />
        ) : (
          <ProfileView
            user={bundle.user}
            team={safeTeam}
            onOpenSubPage={(page) => setSubPage(page)}
            onOpenProducts={() => {
              setProductsSubTab('active');
              handleSelectTab('products');
            }}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <BottomTabBar activeTab={activeTab} onSelectTab={handleSelectTab} />

      {menuOpen && (
        <SideMenuDrawer
          siteName={appConfig.siteName}
          user={bundle.user}
          onClose={() => setMenuOpen(false)}
          onNavigateTab={handleSelectTab}
          onOpenSubPage={(page) => setSubPage(page)}
          onSignOut={handleSignOut}
        />
      )}

      {notificationsOpen && (
        <NotificationsDrawer
          transactions={safeTransactions}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {selectedPlan && (
        <PlanConfirmModal
          plan={selectedPlan}
          rechargeBalance={bundle.user.rechargeBalance}
          onClose={() => setSelectedPlan(null)}
          onConfirm={handleConfirmPlan}
          onGoToRecharge={() => {
            setSelectedPlan(null);
            setSubPage('recharge');
          }}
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

      {subPage === 'support' && (
        <CustomerServiceModal
          telegramGroupUrl={appConfig.telegramGroupUrl}
          supportUrl={appConfig.supportUrl}
          onClose={() => setSubPage(null)}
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
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-white text-black text-xs sm:text-sm font-semibold shadow-2xl border border-zinc-200 max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
