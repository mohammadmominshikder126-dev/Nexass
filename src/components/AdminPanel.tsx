import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Image as ImageIcon,
  Lock,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  isExpressBackendActive,
  syncExpressAdminAdjustBalance,
  syncExpressAdminApproveWithdraw,
  syncExpressAdminConfirmDeposit,
  syncExpressAdminOverview,
  syncExpressAdminPaymentNumbers,
  syncExpressAdminPlans,
  syncExpressAdminRejectDeposit,
  syncExpressAdminRejectWithdraw,
  syncExpressAdminSettings,
} from '../api';
import {
  createDefaultPublicConfig,
  DEFAULT_HERO_BANNERS,
  VIP_PLANS,
} from '../data/plans';
import {
  addAdminRoleInFirestore,
  adminAdjustBalanceInFirestore,
  adminSaveAppConfigInFirestore,
  adminUpdateDepositStatusInFirestore,
  adminUpdateWithdrawStatusInFirestore,
  BOOTSTRAP_ADMIN_EMAIL,
  checkIsAdminUser,
  fetchAdminOverviewFromFirestore,
  fetchAdminRolesFromFirestore,
  isBootstrapAdminUser,
  removeAdminRoleInFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  subscribeToAdminLiveUpdates,
} from '../firebase';
import type {
  AdminOverviewData,
  HeroBanner,
  PaymentNumberEntry,
  PublicAppConfig,
  VipPlan,
} from '../types';

const PRESET_CAR_IMAGES = [
  { label: 'Coupe GT', url: '/src/assets/images/vip_coupe_gt_1794938615406.jpg' },
  { label: 'Track GT-R', url: '/src/assets/images/vip_gtr_track_1794938615162.jpg' },
  { label: 'Formula Pro', url: '/src/assets/images/vip_formula_pro_1794938615229.jpg' },
  { label: 'Hypercar Elite', url: '/src/assets/images/vip_hypercar_elite_1794938615919.jpg' },
  { label: 'Hero F1 Banner', url: '/src/assets/images/hero_f1_monochrome_1794938614516.jpg' },
];

type AdminTab =
  | 'deposits'
  | 'users'
  | 'withdrawals'
  | 'plans'
  | 'branding'
  | 'payments'
  | 'settings';

function mergeOverviewData(
  cloud: AdminOverviewData,
  express: AdminOverviewData | null
): AdminOverviewData {
  if (!express) return cloud;

  const userMap = new Map(cloud.users.map((u) => [u.id, u]));
  for (const eu of express.users) {
    if (!userMap.has(eu.id)) {
      userMap.set(eu.id, eu);
    }
  }

  const depMap = new Map(cloud.deposits.map((d) => [d.id, d]));
  for (const ed of express.deposits) {
    if (!depMap.has(ed.id)) {
      depMap.set(ed.id, ed);
    }
  }

  const wdMap = new Map(cloud.withdrawals.map((w) => [w.id, w]));
  for (const ew of express.withdrawals) {
    if (!wdMap.has(ew.id)) {
      wdMap.set(ew.id, ew);
    }
  }

  const mergedUsers = Array.from(userMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const mergedDeposits = Array.from(depMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const mergedWithdrawals = Array.from(wdMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  return {
    totalUsers: mergedUsers.length,
    totalActiveInvestors: mergedUsers.filter((u) => u.productCount > 0).length,
    totalConfirmedDeposits: mergedDeposits
      .filter((d) => d.status === 'Confirmed')
      .reduce((sum, d) => sum + d.amount + d.bonusAmount, 0),
    pendingDepositCount: mergedDeposits.filter((d) => d.status === 'Pending').length,
    pendingWithdrawCount: mergedWithdrawals.filter((w) => w.status === 'Processing').length,
    users: mergedUsers,
    deposits: mergedDeposits,
    withdrawals: mergedWithdrawals,
    config: cloud.config,
  };
}

export function AdminPanel({ onExitToApp }: { onExitToApp: () => void }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<AdminTab>('deposits');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // User Balance Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<{
    userId: string;
    phone: string;
    name: string;
    action: 'add' | 'deduct';
  } | null>(null);
  const [adjustWallet, setAdjustWallet] = useState<'recharge' | 'withdrawal'>('recharge');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);

  // Payment Numbers Form
  const [newMethod, setNewMethod] = useState<'bKash' | 'Nagad' | 'USDT'>('bKash');
  const [newChannel, setNewChannel] = useState('GOPAY-BK');
  const [newNumber, setNewNumber] = useState('');
  const [newTypeLabel, setNewTypeLabel] = useState('Personal (Send Money)');
  const [savingPayments, setSavingPayments] = useState(false);

  // Settings & Branding State
  const [siteName, setSiteName] = useState('NexasWorld');
  const [logoUrl, setLogoUrl] = useState('');
  const [heroBanners, setHeroBanners] = useState<HeroBanner[]>(() =>
    DEFAULT_HERO_BANNERS.map((b) => ({ ...b }))
  );
  const [savingBranding, setSavingBranding] = useState(false);

  const [tgUrl, setTgUrl] = useState('');
  const [supUrl, setSupUrl] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [regBonus, setRegBonus] = useState(150);
  const [savingSettings, setSavingSettings] = useState(false);

  // VIP Plans State + Add New Plan Form
  const [editablePlans, setEditablePlans] = useState<VipPlan[]>(() =>
    VIP_PLANS.map((p) => ({ ...p }))
  );
  const [savingPlans, setSavingPlans] = useState(false);
  const [showAddPlan, setShowAddPlan] = useState(false);
  const [newPlanTier, setNewPlanTier] = useState('');
  const [newPlanModel, setNewPlanModel] = useState('');
  const [newPlanPrice, setNewPlanPrice] = useState('1000');
  const [newPlanDaily, setNewPlanDaily] = useState('200');
  const [newPlanDays, setNewPlanDays] = useState('30');
  const [newPlanCategory, setNewPlanCategory] = useState<VipPlan['category']>('Starter');
  const [newPlanImage, setNewPlanImage] = useState(PRESET_CAR_IMAGES[0].url);

  // Admin Team Roles (Bootstrap Admin only)
  const [adminRoles, setAdminRoles] = useState<
    { uid: string; email: string; createdAt: string }[]
  >([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3500);
  };

  // Monitor Firebase Auth + verify Admin RBAC
  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdmin(false);
        setCheckingRole(false);
        return;
      }
      setCheckingRole(true);
      void checkIsAdminUser(user)
        .then((allowed) => {
          setIsAdmin(allowed);
        })
        .catch(() => {
          setIsAdmin(false);
        })
        .finally(() => {
          setCheckingRole(false);
        });
    });
    return () => unsub();
  }, []);

  const syncFormStateFromConfig = useCallback((cfg: PublicAppConfig) => {
    setSiteName(cfg.siteName || 'NexasWorld');
    setLogoUrl(cfg.logoUrl || '');
    setHeroBanners(
      Array.isArray(cfg.heroBanners) && cfg.heroBanners.length > 0
        ? cfg.heroBanners.map((b) => ({ ...b }))
        : DEFAULT_HERO_BANNERS.map((b) => ({ ...b }))
    );
    setTgUrl(cfg.telegramGroupUrl);
    setSupUrl(cfg.supportUrl);
    setNoticeText(cfg.welcomeNotice);
    setRegBonus(cfg.registrationBonus);
    if (Array.isArray(cfg.vipPlans) && cfg.vipPlans.length > 0) {
      setEditablePlans(cfg.vipPlans.map((p) => ({ ...p })));
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [cloudOverview, expressOverview] = await Promise.all([
        fetchAdminOverviewFromFirestore(),
        syncExpressAdminOverview(),
      ]);
      const merged = mergeOverviewData(cloudOverview, expressOverview);
      setData(merged);
      syncFormStateFromConfig(merged.config);

      if (isBootstrapAdminUser(firebaseUser)) {
        try {
          const roles = await fetchAdminRolesFromFirestore();
          setAdminRoles(roles);
        } catch {
          // Ignore non-fatal role read errors
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load cloud admin data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, syncFormStateFromConfig]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadOverview();

    const unsubCloud = subscribeToAdminLiveUpdates(() => {
      void loadOverview();
    });

    let es: EventSource | null = null;
    let cancelled = false;
    void isExpressBackendActive().then((active) => {
      if (cancelled || !active) return;
      es = new EventSource('/api/events');
      es.addEventListener('sync', () => {
        void loadOverview();
      });
    });

    return () => {
      cancelled = true;
      unsubCloud();
      if (es) es.close();
    };
  }, [isAdmin, loadOverview]);

  const handleGoogleAdminSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const user = await signInWithGoogle();
      const allowed = await checkIsAdminUser(user);
      setIsAdmin(allowed);
      if (!allowed) {
        setAuthError(
          `Signed in as ${user.email || 'this account'}, which does not have administrator privileges.`
        );
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleAdminSignOut = async () => {
    await signOutFirebase();
    setData(null);
    setIsAdmin(false);
    setAuthError(null);
  };

  const buildCurrentConfig = (overrides: Partial<PublicAppConfig> = {}): PublicAppConfig => {
    const base = data?.config || createDefaultPublicConfig();
    return {
      ...base,
      ...overrides,
    };
  };

  const handleAdjustSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const numAmount = Number(adjustAmount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      showToast('Please enter a valid positive amount.');
      return;
    }
    setAdjustSaving(true);
    try {
      await Promise.all([
        adminAdjustBalanceInFirestore(
          adjustTarget.userId,
          adjustWallet,
          adjustTarget.action,
          numAmount,
          adjustReason
        ),
        syncExpressAdminAdjustBalance({
          userId: adjustTarget.userId,
          walletType: adjustWallet,
          action: adjustTarget.action,
          amount: numAmount,
          reason: adjustReason,
        }),
      ]);
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustReason('');
      await loadOverview();
      showToast('User balance updated and synced to cloud database.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust balance.');
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleAddPaymentNumber = async (e: FormEvent) => {
    e.preventDefault();
    if (!newNumber.trim() || !newChannel.trim()) {
      showToast('Channel label and account/wallet number are required.');
      return;
    }
    setSavingPayments(true);
    try {
      const existing = data?.config.paymentNumbers || [];
      const newEntry: PaymentNumberEntry = {
        id: `pn_${Date.now()}`,
        method: newMethod,
        channelLabel: newChannel.trim(),
        number: newNumber.trim(),
        typeLabel: newTypeLabel.trim() || 'Personal (Send Money)',
      };
      const updatedPaymentNumbers = [newEntry, ...existing].slice(0, 20);
      const nextConfig = buildCurrentConfig({ paymentNumbers: updatedPaymentNumbers });

      await adminSaveAppConfigInFirestore(nextConfig);
      await syncExpressAdminPaymentNumbers(updatedPaymentNumbers);
      setNewNumber('');
      await loadOverview();
      showToast('Payment number saved and synced across all users.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add payment number.');
    } finally {
      setSavingPayments(false);
    }
  };

  const handleDeletePaymentNumber = async (id: string) => {
    setSavingPayments(true);
    try {
      const existing = data?.config.paymentNumbers || [];
      const updatedPaymentNumbers = existing.filter((p) => p.id !== id);
      const nextConfig = buildCurrentConfig({ paymentNumbers: updatedPaymentNumbers });

      await adminSaveAppConfigInFirestore(nextConfig);
      await syncExpressAdminPaymentNumbers(updatedPaymentNumbers);
      await loadOverview();
      showToast('Payment number removed and synced to cloud.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove payment number.');
    } finally {
      setSavingPayments(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const patch = {
        telegramGroupUrl: tgUrl.trim(),
        supportUrl: supUrl.trim(),
        welcomeNotice: noticeText.trim(),
        registrationBonus: Math.min(Math.max(Number(regBonus) || 0, 0), 10000),
      };
      const nextConfig = buildCurrentConfig(patch);
      await adminSaveAppConfigInFirestore(nextConfig);
      await syncExpressAdminSettings(patch);
      await loadOverview();
      showToast('Settings saved and synced live for all users.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveBranding = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setSavingBranding(true);
    try {
      const cleanedSiteName = siteName.trim() || 'NexasWorld';
      const cleanedLogo = logoUrl.trim();
      const cleanedBanners = heroBanners
        .filter((b) => b.title.trim() || b.imageUrl.trim())
        .slice(0, 10)
        .map((b, idx) => ({
          id: b.id || `banner_${idx + 1}`,
          title: b.title.trim() || `Banner ${idx + 1}`,
          subtitle: b.subtitle.trim(),
          imageUrl: b.imageUrl.trim() || DEFAULT_HERO_BANNERS[0].imageUrl,
        }));

      const patch = {
        siteName: cleanedSiteName,
        logoUrl: cleanedLogo,
        heroBanners:
          cleanedBanners.length > 0
            ? cleanedBanners
            : DEFAULT_HERO_BANNERS.map((b) => ({ ...b })),
      };
      const nextConfig = buildCurrentConfig(patch);
      await adminSaveAppConfigInFirestore(nextConfig);
      await syncExpressAdminSettings(patch);
      await loadOverview();
      showToast('Website name, logo & hero banners published live to all devices!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save branding & banners.');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleAddBanner = () => {
    if (heroBanners.length >= 10) {
      showToast('Maximum of 10 hero banners allowed.');
      return;
    }
    setHeroBanners((prev) => [
      ...prev,
      {
        id: `banner_${Date.now()}`,
        title: 'New VIP Campaign\nStart Earning Daily',
        subtitle: 'Instant automated payouts across bKash, Nagad & USDT',
        imageUrl: PRESET_CAR_IMAGES[prev.length % PRESET_CAR_IMAGES.length].url,
      },
    ]);
  };

  const updateBannerField = (
    id: string,
    field: 'title' | 'subtitle' | 'imageUrl',
    value: string
  ) => {
    setHeroBanners((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const removeBanner = (id: string) => {
    if (heroBanners.length <= 1) {
      showToast('At least 1 hero banner is required.');
      return;
    }
    setHeroBanners((prev) => prev.filter((b) => b.id !== id));
  };

  const updatePlanTextField = (
    planId: string,
    field: 'tier' | 'modelName' | 'image' | 'category',
    value: string
  ) => {
    setEditablePlans((prev) =>
      prev.map((p) => {
        if (p.id !== planId) return p;
        if (field === 'category') {
          return { ...p, category: value as VipPlan['category'] };
        }
        return { ...p, [field]: value };
      })
    );
  };

  const updatePlanNumericField = (
    planId: string,
    field: 'price' | 'dailyIncome' | 'validityDays' | 'totalIncome',
    rawValue: number
  ) => {
    setEditablePlans((prev) =>
      prev.map((p) => {
        if (p.id !== planId) return p;
        const val = Number.isFinite(rawValue) ? rawValue : 0;
        if (field === 'price') {
          return { ...p, price: Math.max(1, val) };
        }
        if (field === 'dailyIncome') {
          const nextDaily = Math.max(1, val);
          return {
            ...p,
            dailyIncome: nextDaily,
            totalIncome: Number((nextDaily * p.validityDays).toFixed(2)),
          };
        }
        if (field === 'validityDays') {
          const nextDays = Math.min(365, Math.max(1, Math.round(val)));
          return {
            ...p,
            validityDays: nextDays,
            totalIncome: Number((p.dailyIncome * nextDays).toFixed(2)),
          };
        }
        return { ...p, totalIncome: Math.max(1, val) };
      })
    );
  };

  const handleSavePlans = async (plansToSave: VipPlan[] = editablePlans) => {
    setSavingPlans(true);
    try {
      const nextConfig = buildCurrentConfig({ vipPlans: plansToSave });
      await adminSaveAppConfigInFirestore(nextConfig);
      await syncExpressAdminPlans(plansToSave);
      await loadOverview();
      showToast('VIP plans, prices, income & validity published live to all users!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save VIP plans.');
    } finally {
      setSavingPlans(false);
    }
  };

  const handleAddNewPlan = async (e: FormEvent) => {
    e.preventDefault();
    const price = Math.max(1, Number(newPlanPrice) || 0);
    const dailyIncome = Math.max(1, Number(newPlanDaily) || 0);
    const validityDays = Math.min(365, Math.max(1, Math.round(Number(newPlanDays) || 30)));
    const tier = newPlanTier.trim() || `VIP ${editablePlans.length + 1}`;
    const modelName = newPlanModel.trim() || 'Executive Edition';
    const image = newPlanImage.trim() || PRESET_CAR_IMAGES[0].url;

    const created: VipPlan = {
      id: `vip-${Date.now()}`,
      tier,
      modelName,
      price,
      dailyIncome,
      totalIncome: Number((dailyIncome * validityDays).toFixed(2)),
      validityDays,
      image,
      category: newPlanCategory,
    };

    const nextPlans = [...editablePlans, created];
    setEditablePlans(nextPlans);
    setShowAddPlan(false);
    setNewPlanTier('');
    setNewPlanModel('');
    await handleSavePlans(nextPlans);
  };

  const handleDeletePlan = async (planId: string) => {
    if (editablePlans.length <= 1) {
      showToast('At least 1 VIP plan must remain active.');
      return;
    }
    const nextPlans = editablePlans.filter((p) => p.id !== planId);
    setEditablePlans(nextPlans);
    await handleSavePlans(nextPlans);
  };

  const handleAddAdminRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim()) {
      showToast('Both Firebase UID and verified Gmail address are required.');
      return;
    }
    setSavingRole(true);
    try {
      await addAdminRoleInFirestore(newAdminUid.trim(), newAdminEmail.trim());
      setNewAdminUid('');
      setNewAdminEmail('');
      const updated = await fetchAdminRolesFromFirestore();
      setAdminRoles(updated);
      showToast('Admin access granted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add admin role.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleRemoveAdminRole = async (uid: string) => {
    setSavingRole(true);
    try {
      await removeAdminRoleInFirestore(uid);
      const updated = await fetchAdminRolesFromFirestore();
      setAdminRoles(updated);
      showToast('Admin access revoked.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not revoke admin role.');
    } finally {
      setSavingRole(false);
    }
  };

  // =========================================================================
  // AUTH GATE & ROLE CHECK
  // =========================================================================
  if (!authReady || checkingRole) {
    return (
      <div className="min-h-screen bg-[#081123] text-white flex items-center justify-center p-4">
        <div className="text-center space-y-2.5">
          <div className="w-8 h-8 rounded-full border-2 border-slate-700 border-t-sky-400 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Verifying administrator credentials...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-[#081123] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white text-slate-900 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#0B1221] text-white flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </span>
              <div>
                <h1 className="font-display text-lg font-bold">Admin Control Panel</h1>
                <p className="text-xs text-slate-500">Cloud-Synced Management</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitToApp}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              User App
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            Sign in with your verified administrator Google account to manage plans, banners,
            branding, deposits, withdrawals, and live site settings across all devices.
          </div>

          {authError && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleAdminSignIn}
            className="w-full min-h-[48px] rounded-xl bg-[#0B1221] text-white font-semibold text-sm hover:bg-slate-800 inline-flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Sign in with Admin Google Account'}
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#081123] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white text-slate-900 rounded-3xl p-6 space-y-5 shadow-2xl text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-slate-950">Access Denied</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              The account <strong className="font-mono">{firebaseUser.email}</strong> does not have
              administrator permission to access this panel.
            </p>
            <p className="text-[11px] text-slate-500">
              Your UID: <span className="font-mono select-all">{firebaseUser.uid}</span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleAdminSignOut}
              className="min-h-[44px] rounded-xl border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
            >
              Switch Account
            </button>
            <button
              type="button"
              onClick={onExitToApp}
              className="min-h-[44px] rounded-xl bg-[#0B1221] text-white text-xs font-semibold hover:bg-slate-800"
            >
              Back to App
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredUsers = (data?.users || []).filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.phone.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      u.referralCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#081123] text-slate-100 pb-16">
      <header className="sticky top-0 z-30 bg-[#0B1325]/95 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitToApp}
              className="min-h-[38px] px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-800 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              User App
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-lg font-bold text-white truncate">
                Admin Panel · <span className="text-sky-400">{siteName}</span>
              </h1>
              <p className="text-[11px] text-emerald-400 hidden sm:flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Cloud Sync Active ({firebaseUser.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              aria-label="Refresh"
              className="min-h-[38px] min-w-[38px] rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center hover:bg-slate-800"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleAdminSignOut}
              className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4">
            <p className="text-xs text-slate-400">Total Users</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {data?.totalUsers ?? 0}
            </p>
            <p className="text-[11px] text-sky-400 mt-0.5">
              Active Investors: {data?.totalActiveInvestors ?? 0}
            </p>
          </div>

          <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4">
            <p className="text-xs text-slate-400">Pending Deposits</p>
            <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums mt-1">
              {data?.pendingDepositCount ?? 0}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Awaiting confirmation</p>
          </div>

          <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4">
            <p className="text-xs text-slate-400">Pending Withdrawals</p>
            <p className="font-mono text-2xl font-bold text-rose-400 tabular-nums mt-1">
              {data?.pendingWithdrawCount ?? 0}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Awaiting payout</p>
          </div>

          <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4">
            <p className="text-xs text-slate-400">Confirmed Deposits</p>
            <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums mt-1">
              BDT {(data?.totalConfirmedDeposits ?? 0).toLocaleString('en-US')}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Total approved volume</p>
          </div>
        </section>

        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#101A30] border border-slate-800 overflow-x-auto">
          {(
            [
              { key: 'deposits', label: `Deposits (${data?.pendingDepositCount ?? 0})` },
              { key: 'users', label: `Users & Balances (${data?.totalUsers ?? 0})` },
              { key: 'withdrawals', label: `Withdrawals (${data?.pendingWithdrawCount ?? 0})` },
              { key: 'plans', label: `VIP Plans (${editablePlans.length})` },
              { key: 'branding', label: `Banners & Branding` },
              { key: 'payments', label: 'Payment Numbers' },
              { key: 'settings', label: 'Settings & Access' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`px-4 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                tab === item.key
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: DEPOSIT CONFIRMATIONS */}
        {tab === 'deposits' && (
          <section className="rounded-2xl bg-[#101A30] border border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="font-display text-base font-bold text-white">Deposit Requests</h2>
            </div>
            {(data?.deposits || []).length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No deposit requests yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {data?.deposits.map((dep) => (
                  <div
                    key={dep.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono text-sm font-bold text-white">
                          {dep.userPhone}
                        </span>
                        <span className="text-xs text-slate-400">({dep.userName})</span>
                        <span
                          className={`text-xs font-semibold ${
                            dep.status === 'Confirmed'
                              ? 'text-emerald-400'
                              : dep.status === 'Rejected'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                          }`}
                        >
                          · {dep.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 font-mono">
                        {dep.method} ({dep.channel}) · TrxID:{' '}
                        <strong className="text-white">{dep.txId}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(dep.createdAt).toLocaleString('en-GB')}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          BDT {dep.amount.toLocaleString('en-US')}
                        </p>
                        {dep.bonusAmount > 0 && (
                          <p className="text-[11px] font-mono text-emerald-400">
                            +BDT {dep.bonusAmount} bonus
                          </p>
                        )}
                      </div>

                      {dep.status === 'Pending' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminUpdateDepositStatusInFirestore(dep.id, 'Confirmed');
                                await syncExpressAdminConfirmDeposit(dep.id);
                                await loadOverview();
                                showToast('Deposit confirmed and credited.');
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Failed to confirm deposit.'
                                );
                              }
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminUpdateDepositStatusInFirestore(dep.id, 'Rejected');
                                await syncExpressAdminRejectDeposit(dep.id);
                                await loadOverview();
                                showToast('Deposit rejected.');
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Failed to reject deposit.'
                                );
                              }
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: USERS SEARCH & BALANCE CONTROL */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by phone/email, full name, or referral code..."
                className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-[#101A30] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="rounded-2xl bg-[#101A30] border border-slate-800 divide-y divide-slate-800">
              {filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  <Users className="w-7 h-7 mx-auto mb-2 text-slate-500" />
                  No matching user accounts found.
                </div>
              ) : (
                filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-white">{u.phone}</span>
                        <span className="text-xs text-slate-400">· {u.fullName}</span>
                        <span className="text-xs font-mono text-sky-400">· {u.referralCode}</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Recharge:{' '}
                        <strong className="text-white font-mono">
                          BDT {u.rechargeBalance.toLocaleString('en-US')}
                        </strong>{' '}
                        · Withdrawal:{' '}
                        <strong className="text-white font-mono">
                          BDT {u.withdrawalBalance.toLocaleString('en-US')}
                        </strong>{' '}
                        · Plans: <strong className="text-white font-mono">{u.productCount}</strong> ·
                        Bank:{' '}
                        {u.bankCardVerified
                          ? `${u.bankName} (${u.bankAccountNumber})`
                          : 'Not configured'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setAdjustTarget({
                            userId: u.id,
                            phone: u.phone,
                            name: u.fullName,
                            action: 'add',
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Balance
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAdjustTarget({
                            userId: u.id,
                            phone: u.phone,
                            name: u.fullName,
                            action: 'deduct',
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/30 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Minus className="w-3.5 h-3.5" />
                        Deduct Balance
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 3: WITHDRAWAL REQUESTS */}
        {tab === 'withdrawals' && (
          <section className="rounded-2xl bg-[#101A30] border border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="font-display text-base font-bold text-white">Withdrawal Requests</h2>
            </div>
            {(data?.withdrawals || []).length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No withdrawal requests yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {data?.withdrawals.map((wd) => (
                  <div
                    key={wd.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-white">{wd.userPhone}</span>
                        <span className="text-xs text-slate-400">({wd.bankHolderName})</span>
                        <span
                          className={`text-xs font-semibold ${
                            wd.status === 'Approved'
                              ? 'text-emerald-400'
                              : wd.status === 'Rejected'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                          }`}
                        >
                          · {wd.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 font-mono">
                        {wd.bankName} · {wd.accountNumber}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(wd.createdAt).toLocaleString('en-GB')}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-base font-bold text-white tabular-nums">
                        BDT {wd.amount.toLocaleString('en-US')}
                      </span>
                      {wd.status === 'Processing' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminUpdateWithdrawStatusInFirestore(wd.id, 'Approved');
                                await syncExpressAdminApproveWithdraw(wd.id);
                                await loadOverview();
                                showToast('Withdrawal approved.');
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Failed to approve withdrawal.'
                                );
                              }
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminUpdateWithdrawStatusInFirestore(wd.id, 'Rejected');
                                await syncExpressAdminRejectWithdraw(wd.id);
                                await loadOverview();
                                showToast('Withdrawal rejected and refunded to user.');
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Failed to reject withdrawal.'
                                );
                              }
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-semibold"
                          >
                            Reject & Refund
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: VIP PLANS ADD / EDIT / DELETE / IMAGE CONTROLS */}
        {tab === 'plans' && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  VIP Investment Plans Control
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Add, edit, or delete VIP plans, prices, daily income, validity days, and images.
                  Saved changes sync immediately across all users and browsers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddPlan((v) => !v)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add New Plan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const defaults = VIP_PLANS.map((p) => ({ ...p }));
                    setEditablePlans(defaults);
                    showToast('Default plans loaded — click Save All Plans to publish.');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-semibold hover:bg-slate-800"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  disabled={savingPlans}
                  onClick={() => void handleSavePlans()}
                  className="min-h-[40px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                >
                  {savingPlans ? 'Saving...' : 'Save All Plans'}
                </button>
              </div>
            </div>

            {showAddPlan && (
              <form
                onSubmit={handleAddNewPlan}
                className="rounded-2xl bg-[#101A30] border border-sky-500/40 p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm sm:text-base font-bold text-white">
                    Create New VIP Plan
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddPlan(false)}
                    className="w-8 h-8 rounded-lg bg-slate-900 text-slate-400 hover:text-white flex items-center justify-center"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Tier Title</label>
                    <input
                      type="text"
                      required
                      value={newPlanTier}
                      onChange={(e) => setNewPlanTier(e.target.value)}
                      placeholder="e.g. VIP 7"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Model Name</label>
                    <input
                      type="text"
                      required
                      value={newPlanModel}
                      onChange={(e) => setNewPlanModel(e.target.value)}
                      placeholder="e.g. Bugatti Tourbillon"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Category</label>
                    <select
                      value={newPlanCategory}
                      onChange={(e) => setNewPlanCategory(e.target.value as VipPlan['category'])}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                      <option value="Starter">Starter</option>
                      <option value="Performance">Performance</option>
                      <option value="Prototype">Prototype</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Price (BDT)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newPlanPrice}
                      onChange={(e) => setNewPlanPrice(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Daily Income (BDT)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newPlanDaily}
                      onChange={(e) => setNewPlanDaily(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Validity (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      required
                      value={newPlanDays}
                      onChange={(e) => setNewPlanDays(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-slate-400">Plan Image URL</label>
                  <input
                    type="text"
                    required
                    value={newPlanImage}
                    onChange={(e) => setNewPlanImage(e.target.value)}
                    placeholder="https://... or /src/assets/images/..."
                    className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_CAR_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setNewPlanImage(preset.url)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-sky-500"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPlans}
                  className="min-h-[44px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                >
                  {savingPlans ? 'Publishing...' : 'Add & Publish Plan'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {editablePlans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl bg-[#101A30] border border-slate-800 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={plan.image}
                        alt={plan.modelName}
                        className="w-16 h-11 rounded-lg object-cover border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <input
                          type="text"
                          value={plan.tier}
                          onChange={(e) => updatePlanTextField(plan.id, 'tier', e.target.value)}
                          aria-label="Tier name"
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 font-display text-xs sm:text-sm font-bold text-white"
                        />
                        <input
                          type="text"
                          value={plan.modelName}
                          onChange={(e) =>
                            updatePlanTextField(plan.id, 'modelName', e.target.value)
                          }
                          aria-label="Model name"
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-[11px] text-slate-300"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={savingPlans}
                        onClick={() => void handleSavePlans()}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        disabled={savingPlans}
                        onClick={() => void handleDeletePlan(plan.id)}
                        aria-label={`Delete ${plan.tier}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/30 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Plan Image URL
                    </label>
                    <input
                      type="text"
                      value={plan.image}
                      onChange={(e) => updatePlanTextField(plan.id, 'image', e.target.value)}
                      placeholder="https://... or /src/assets/images/..."
                      className="w-full min-h-[36px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-200"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Plan Price (BDT)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${plan.tier} price`}
                          onClick={() => updatePlanNumericField(plan.id, 'price', plan.price - 100)}
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={plan.price}
                          onChange={(e) =>
                            updatePlanNumericField(plan.id, 'price', Number(e.target.value))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm font-bold text-white text-center"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${plan.tier} price`}
                          onClick={() => updatePlanNumericField(plan.id, 'price', plan.price + 100)}
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Daily Income (BDT)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${plan.tier} daily income`}
                          onClick={() =>
                            updatePlanNumericField(plan.id, 'dailyIncome', plan.dailyIncome - 10)
                          }
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={plan.dailyIncome}
                          onChange={(e) =>
                            updatePlanNumericField(plan.id, 'dailyIncome', Number(e.target.value))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm font-bold text-emerald-400 text-center"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${plan.tier} daily income`}
                          onClick={() =>
                            updatePlanNumericField(plan.id, 'dailyIncome', plan.dailyIncome + 10)
                          }
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Validity (Days)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${plan.tier} validity`}
                          onClick={() =>
                            updatePlanNumericField(plan.id, 'validityDays', plan.validityDays - 1)
                          }
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={plan.validityDays}
                          onChange={(e) =>
                            updatePlanNumericField(plan.id, 'validityDays', Number(e.target.value))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm font-bold text-sky-400 text-center"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${plan.tier} validity`}
                          onClick={() =>
                            updatePlanNumericField(plan.id, 'validityDays', plan.validityDays + 1)
                          }
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Total Income (BDT)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={plan.totalIncome}
                        onChange={(e) =>
                          updatePlanNumericField(plan.id, 'totalIncome', Number(e.target.value))
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm font-bold text-amber-400 text-center"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 5: BANNERS, WEBSITE NAME & LOGO */}
        {tab === 'branding' && (
          <section className="space-y-5">
            <form
              onSubmit={handleSaveBranding}
              className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Website Branding & Logo
                  </h2>
                  <p className="text-xs text-slate-400">
                    Update website name, header/auth logo URL, and home carousel banners for all visitors.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingBranding}
                  className="min-h-[40px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold disabled:opacity-60 shrink-0"
                >
                  {savingBranding ? 'Publishing...' : 'Publish Branding & Banners'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Website Name</label>
                  <input
                    type="text"
                    required
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    placeholder="NexasWorld"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Custom Logo Image URL (Optional — leave blank for default SVG mark)
                  </label>
                  <div className="flex items-center gap-3">
                    {logoUrl.trim() && (
                      <img
                        src={logoUrl.trim()}
                        alt="Logo preview"
                        className="w-10 h-10 rounded-lg object-contain bg-slate-900 border border-slate-700 shrink-0"
                      />
                    )}
                    <input
                      type="text"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            </form>

            <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Hero Carousel Banners ({heroBanners.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Customize banner headlines, subtitles, and slide images on the Home page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddBanner}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Banner
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {heroBanners.map((banner, idx) => (
                  <div
                    key={banner.id}
                    className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-400 inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Banner #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeBanner(banner.id)}
                        aria-label={`Remove banner ${idx + 1}`}
                        className="min-h-[30px] min-w-[30px] rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="h-24 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 relative">
                      {banner.imageUrl ? (
                        <img
                          src={banner.imageUrl}
                          alt={banner.title}
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Banner Image URL</label>
                      <input
                        type="text"
                        value={banner.imageUrl}
                        onChange={(e) => updateBannerField(banner.id, 'imageUrl', e.target.value)}
                        placeholder="https://... or /src/assets/images/..."
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Headline</label>
                      <textarea
                        rows={2}
                        value={banner.title}
                        onChange={(e) => updateBannerField(banner.id, 'title', e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={banner.subtitle}
                        onChange={(e) => updateBannerField(banner.id, 'subtitle', e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={savingBranding}
                  onClick={() => void handleSaveBranding()}
                  className="min-h-[44px] px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingBranding ? 'Publishing...' : 'Save & Publish All Banners'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: PAYMENT NUMBERS MANAGEMENT */}
        {tab === 'payments' && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form
              onSubmit={handleAddPaymentNumber}
              className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-white">Add Payment Number</h2>

              <div className="grid grid-cols-3 gap-2">
                {(['bKash', 'Nagad', 'USDT'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setNewMethod(m);
                      setNewChannel(
                        m === 'bKash' ? 'GOPAY-BK' : m === 'Nagad' ? 'GOPAY-NG' : 'USDT-TRC20'
                      );
                    }}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                      newMethod === m
                        ? 'bg-sky-500 text-white border-sky-500'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Channel Label</label>
                <input
                  type="text"
                  required
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value)}
                  placeholder="e.g. GOPAY-BK"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Account Number / Wallet Address
                </label>
                <input
                  type="text"
                  required
                  value={newNumber}
                  onChange={(e) => setNewNumber(e.target.value)}
                  placeholder="01XXXXXXXXX or wallet address"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Account Type Label</label>
                <input
                  type="text"
                  value={newTypeLabel}
                  onChange={(e) => setNewTypeLabel(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={savingPayments}
                className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold disabled:opacity-60"
              >
                {savingPayments ? 'Saving...' : 'Save Payment Number'}
              </button>
            </form>

            <div className="rounded-2xl bg-[#101A30] border border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800">
                <h2 className="font-display text-base font-bold text-white">
                  Active Payment Numbers
                </h2>
              </div>
              <div className="divide-y divide-slate-800">
                {(data?.config.paymentNumbers || []).map((pn) => (
                  <div key={pn.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-sky-400">
                        {pn.method} · {pn.channelLabel}
                      </p>
                      <p className="font-mono text-sm font-semibold text-white">{pn.number}</p>
                      <p className="text-[11px] text-slate-400">{pn.typeLabel}</p>
                    </div>
                    <button
                      type="button"
                      disabled={savingPayments}
                      onClick={() => void handleDeletePaymentNumber(pn.id)}
                      aria-label="Delete payment number"
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 7: TELEGRAM, BONUS, WELCOME NOTICE & ADMIN ACCESS */}
        {tab === 'settings' && (
          <div className="space-y-5 max-w-2xl">
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-white">
                Telegram, Registration Bonus & Notice Settings
              </h2>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Official Telegram Group Link
                </label>
                <input
                  type="url"
                  required
                  value={tgUrl}
                  onChange={(e) => setTgUrl(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Telegram Customer Service Link
                </label>
                <input
                  type="url"
                  required
                  value={supUrl}
                  onChange={(e) => setSupUrl(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  New User Registration Bonus (BDT)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={regBonus}
                  onChange={(e) => setRegBonus(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Dashboard Welcome Notice
                </label>
                <textarea
                  rows={3}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full min-h-[46px] rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold disabled:opacity-60"
              >
                {savingSettings ? 'Saving Settings...' : 'Save Settings to Cloud'}
              </button>
            </form>

            {isBootstrapAdminUser(firebaseUser) && (
              <div className="rounded-2xl bg-[#101A30] border border-slate-800 p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Admin Team Permissions
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Primary owner: <span className="font-mono text-sky-400">{BOOTSTRAP_ADMIN_EMAIL}</span>.
                    You can grant or revoke cloud Admin access for additional verified Google UIDs.
                  </p>
                </div>

                <form onSubmit={handleAddAdminRole} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="Firebase User UID"
                    className="min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-white"
                  />
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="min-h-[40px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingRole}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    {savingRole ? 'Adding...' : 'Grant Admin'}
                  </button>
                </form>

                {adminRoles.length > 0 && (
                  <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/50">
                    {adminRoles.map((role) => (
                      <div key={role.uid} className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{role.email}</p>
                          <p className="font-mono text-[11px] text-slate-400 truncate">{role.uid}</p>
                        </div>
                        <button
                          type="button"
                          disabled={savingRole}
                          onClick={() => void handleRemoveAdminRole(role.uid)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-semibold shrink-0"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add/Deduct Balance Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-slate-900 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {adjustTarget.action === 'add' ? 'Add Balance' : 'Deduct Balance'}
                </h3>
                <p className="text-xs text-slate-500">
                  {adjustTarget.phone} · {adjustTarget.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'recharge', label: 'Recharge Wallet' },
                    { id: 'withdrawal', label: 'Withdrawal Wallet' },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setAdjustWallet(w.id)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                      adjustWallet === w.id
                        ? 'bg-[#0B1221] text-white border-[#0B1221]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              <input
                type="number"
                min={1}
                step="any"
                required
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder="Amount (BDT)"
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 font-mono text-sm"
              />

              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason / admin note (optional)"
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm"
              />

              <button
                type="submit"
                disabled={adjustSaving}
                className={`w-full min-h-[46px] rounded-xl text-white font-semibold text-sm disabled:opacity-60 ${
                  adjustTarget.action === 'add' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {adjustSaving
                  ? 'Updating...'
                  : adjustTarget.action === 'add'
                  ? 'Confirm Add Balance'
                  : 'Confirm Deduct Balance'}
              </button>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-white text-slate-950 text-xs sm:text-sm font-semibold shadow-2xl max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
