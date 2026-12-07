import { createDefaultPublicConfig, VIP_PLANS } from './data/plans';
import {
  demoAdminAddPaymentNumber,
  demoAdminAdjustBalance,
  demoAdminApproveWithdraw,
  demoAdminConfirmDeposit,
  demoAdminDeletePaymentNumber,
  demoAdminLogin,
  demoAdminRejectDeposit,
  demoAdminRejectWithdraw,
  demoAdminSavePlans,
  demoAdminSaveSettings,
  demoBuyVipPlan,
  demoClaimDailySalary,
  demoClaimProductIncome,
  demoClaimRankReward,
  demoFetchAdminOverview,
  demoFetchAppConfig,
  demoFetchLiveFeed,
  demoFetchSession,
  demoLogin,
  demoRedeemGiftCode,
  demoRegister,
  demoSaveBankCard,
  demoSettleBotWallet,
  demoSubmitRecharge,
  demoSubmitWithdraw,
  demoTransferToBot,
  demoUpdateAccountDetails,
} from './demoFallback';
import type {
  AdminOverviewData,
  LiveFeedItem,
  PayoutMethod,
  PublicAppConfig,
  UserAccountBundle,
  VipPlan,
} from './types';

const TOKEN_KEY = 'nexas_auth_token';
const LOGOUT_FLAG = 'nexas_logged_out';
const ADMIN_KEY_STORAGE = 'nexas_admin_key';

export class BackendUnavailableError extends Error {}

function safeStorageGet(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore strict private mode errors
  }
}

function safeStorageRemove(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function getStoredToken(): string | null {
  if (safeStorageGet(localStorage, LOGOUT_FLAG) === 'true') {
    return null;
  }
  return safeStorageGet(localStorage, TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  safeStorageRemove(localStorage, LOGOUT_FLAG);
  safeStorageSet(localStorage, TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  safeStorageRemove(localStorage, TOKEN_KEY);
  safeStorageSet(localStorage, LOGOUT_FLAG, 'true');
}

export function getStoredAdminKey(): string | null {
  return safeStorageGet(sessionStorage, ADMIN_KEY_STORAGE) || safeStorageGet(localStorage, ADMIN_KEY_STORAGE);
}

export function setStoredAdminKey(passcode: string): void {
  safeStorageSet(sessionStorage, ADMIN_KEY_STORAGE, passcode);
  safeStorageSet(localStorage, ADMIN_KEY_STORAGE, passcode);
}

export function clearStoredAdminKey(): void {
  safeStorageRemove(sessionStorage, ADMIN_KEY_STORAGE);
  safeStorageRemove(localStorage, ADMIN_KEY_STORAGE);
}

export async function isExpressBackendActive(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data && data.ok);
  } catch {
    return false;
  }
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new BackendUnavailableError('Network error');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new BackendUnavailableError('Server API is unavailable in static mode.');
  }

  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object') {
    throw new BackendUnavailableError('Invalid JSON response from server.');
  }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Request could not be completed.');
  }
  return data as T;
}

async function adminRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const adminKey = getStoredAdminKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (adminKey) {
    headers['x-admin-key'] = adminKey;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new BackendUnavailableError('Network error');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new BackendUnavailableError('Server API is unavailable.');
  }

  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object') {
    throw new BackendUnavailableError('Invalid JSON response');
  }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Admin request failed.');
  }
  return data as T;
}

function isValidBundle(data: unknown): data is UserAccountBundle {
  if (!data || typeof data !== 'object') return false;
  const b = data as Partial<UserAccountBundle>;
  return Boolean(
    b.user &&
      typeof b.user.id === 'string' &&
      Array.isArray(b.products) &&
      Array.isArray(b.transactions) &&
      Array.isArray(b.team)
  );
}

export async function fetchAppConfig(): Promise<PublicAppConfig> {
  try {
    const data = await apiRequest<PublicAppConfig>('/api/config');
    const defaults = createDefaultPublicConfig();
    if (data && Array.isArray(data.paymentNumbers)) {
      const filteredNumbers = data.paymentNumbers.filter((p) => String(p.method) !== 'USDT');
      return {
        ...defaults,
        ...data,
        paymentNumbers: filteredNumbers.length > 0 ? filteredNumbers : defaults.paymentNumbers,
        vipPlans:
          Array.isArray(data.vipPlans) && data.vipPlans.length > 0
            ? data.vipPlans
            : VIP_PLANS,
      };
    }
  } catch {
    // Fall back cleanly to local demo config when running statically
  }
  return demoFetchAppConfig();
}

export async function fetchLiveActivityFeed(): Promise<LiveFeedItem[]> {
  try {
    const data = await apiRequest<{ items?: LiveFeedItem[] }>('/api/public/live-feed');
    if (data && Array.isArray(data.items)) {
      return data.items;
    }
  } catch {
    // Fall back cleanly to local demo feed
  }
  return demoFetchLiveFeed();
}

export async function fetchSession(): Promise<UserAccountBundle> {
  const token = getStoredToken();
  try {
    const data = await apiRequest<UserAccountBundle>('/api/me');
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed session payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoFetchSession(token);
    }
    throw err;
  }
}

export async function loginAccount(phone: string, password: string): Promise<UserAccountBundle> {
  try {
    const bundle = await apiRequest<UserAccountBundle>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    });
    if (!isValidBundle(bundle)) throw new BackendUnavailableError('Malformed login payload');
    setStoredToken(bundle.token);
    return bundle;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      const bundle = demoLogin(phone, password);
      setStoredToken(bundle.token);
      return bundle;
    }
    throw err;
  }
}

export async function registerAccount(payload: {
  phone: string;
  password: string;
  fullName?: string;
  referralCode?: string;
}): Promise<UserAccountBundle> {
  try {
    const bundle = await apiRequest<UserAccountBundle>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!isValidBundle(bundle)) throw new BackendUnavailableError('Malformed register payload');
    setStoredToken(bundle.token);
    return bundle;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      const bundle = demoRegister(payload);
      setStoredToken(bundle.token);
      return bundle;
    }
    throw err;
  }
}

export async function submitRecharge(payload: {
  amount: number;
  method: string;
  channel?: string;
  txId?: string;
  bonusPct?: number;
}): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/recharge', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed recharge payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoSubmitRecharge(getStoredToken(), payload);
    }
    throw err;
  }
}

export async function submitWithdraw(payload: {
  amount: number;
  password: string;
  method?: 'bKash' | 'Nagad';
}): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed withdraw payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoSubmitWithdraw(getStoredToken(), payload);
    }
    throw err;
  }
}

export async function saveBankCard(payload: {
  bankHolderName: string;
  bankName: PayoutMethod;
  bankAccountNumber: string;
}): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/account/bank-card', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed bank card payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoSaveBankCard(getStoredToken(), payload);
    }
    throw err;
  }
}

export async function transferToBotWallet(amount: number): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/bot/transfer', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed bot transfer payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoTransferToBot(getStoredToken(), amount);
    }
    throw err;
  }
}

export async function settleBotWallet(): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/bot/settle', {
      method: 'POST',
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed bot settle payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoSettleBotWallet(getStoredToken());
    }
    throw err;
  }
}

export async function claimRankReward(rankId: string): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/ranks/claim', {
      method: 'POST',
      body: JSON.stringify({ rankId }),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed rank claim payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoClaimRankReward(getStoredToken(), rankId);
    }
    throw err;
  }
}

export async function buyVipPlan(planId: string): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/products/buy', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed plan purchase payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoBuyVipPlan(getStoredToken(), planId);
    }
    throw err;
  }
}

export async function claimDailyProductIncome(productId: string): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/products/claim', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed claim payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoClaimProductIncome(getStoredToken(), productId);
    }
    throw err;
  }
}

export async function claimDailySalary(): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/salary/claim', {
      method: 'POST',
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed salary payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoClaimDailySalary(getStoredToken());
    }
    throw err;
  }
}

export async function redeemGiftCode(code: string): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/gift/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed gift payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoRedeemGiftCode(getStoredToken(), code);
    }
    throw err;
  }
}

export async function updateAccountDetails(payload: {
  fullName?: string;
  payoutMethod?: PayoutMethod;
  payoutAccount?: string;
  newPassword?: string;
}): Promise<UserAccountBundle> {
  try {
    const data = await apiRequest<UserAccountBundle>('/api/account/details', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed details payload');
    return data;
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoUpdateAccountDetails(getStoredToken(), payload);
    }
    throw err;
  }
}

// ============================================================================
// ADMIN API FUNCTIONS (Passcode-authenticated Express + Static Demo Fallback)
// ============================================================================
export async function adminLogin(passcode: string): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
    setStoredAdminKey(passcode);
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminLogin(passcode);
      setStoredAdminKey(passcode);
      return;
    }
    throw err;
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewData> {
  try {
    const data = await adminRequest<AdminOverviewData>('/api/admin/overview');
    if (data && Array.isArray(data.users) && data.config) return data;
    throw new BackendUnavailableError('Malformed overview');
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoFetchAdminOverview();
    }
    throw err;
  }
}

export async function adminAdjustBalance(payload: {
  userId: string;
  walletType: 'main' | 'bot' | 'recharge' | 'withdrawal';
  action: 'add' | 'deduct';
  amount: number;
  reason?: string;
}): Promise<void> {
  try {
    await adminRequest('/api/admin/users/balance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminAdjustBalance(payload);
      return;
    }
    throw err;
  }
}

export async function adminConfirmDeposit(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/deposits/${id}/confirm`, { method: 'POST' });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminConfirmDeposit(id);
      return;
    }
    throw err;
  }
}

export async function adminRejectDeposit(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/deposits/${id}/reject`, { method: 'POST' });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminRejectDeposit(id);
      return;
    }
    throw err;
  }
}

export async function adminApproveWithdraw(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/withdrawals/${id}/approve`, { method: 'POST' });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminApproveWithdraw(id);
      return;
    }
    throw err;
  }
}

export async function adminRejectWithdraw(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/withdrawals/${id}/reject`, { method: 'POST' });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      demoAdminRejectWithdraw(id);
      return;
    }
    throw err;
  }
}

export async function adminSaveSettings(
  payload: Partial<PublicAppConfig>
): Promise<PublicAppConfig> {
  try {
    return await adminRequest<PublicAppConfig>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoAdminSaveSettings(payload);
    }
    throw err;
  }
}

export async function adminSavePlans(vipPlans: VipPlan[]): Promise<PublicAppConfig> {
  try {
    return await adminRequest<PublicAppConfig>('/api/admin/plans', {
      method: 'PUT',
      body: JSON.stringify({ vipPlans }),
    });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoAdminSavePlans(vipPlans);
    }
    throw err;
  }
}

export async function adminAddPaymentNumber(payload: {
  method: 'bKash' | 'Nagad';
  channelLabel: string;
  number: string;
  typeLabel?: string;
}): Promise<PublicAppConfig> {
  try {
    return await adminRequest<PublicAppConfig>('/api/admin/payment-numbers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoAdminAddPaymentNumber(payload);
    }
    throw err;
  }
}

export async function adminDeletePaymentNumber(id: string): Promise<PublicAppConfig> {
  try {
    return await adminRequest<PublicAppConfig>(`/api/admin/payment-numbers/${id}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return demoAdminDeletePaymentNumber(id);
    }
    throw err;
  }
}
