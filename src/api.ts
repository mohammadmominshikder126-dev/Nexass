import { createDefaultPublicConfig, VIP_PLANS } from './data/plans';
import { fetchAppConfigFromFirestore, getFirebaseIdToken } from './firebase';
import type {
  AdminOverviewData,
  PaymentNumberEntry,
  PayoutMethod,
  PublicAppConfig,
  UserAccountBundle,
  VipPlan,
} from './types';

const TOKEN_KEY = 'nexas_auth_token';
const LOGOUT_FLAG = 'nexas_logged_out';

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
  const fbToken = await getFirebaseIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (fbToken) {
    headers.Authorization = `Bearer ${fbToken}`;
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

export async function fetchSession(): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/me');
  if (isValidBundle(data)) return data;
  throw new BackendUnavailableError('Malformed session payload');
}

export async function fetchAppConfig(): Promise<PublicAppConfig> {
  // Primary shared cloud source: Firestore config/app
  try {
    const cloudConfig = await fetchAppConfigFromFirestore();
    return cloudConfig;
  } catch {
    // Fallback to Express API config if Firestore read failed
    try {
      const data = await apiRequest<PublicAppConfig>('/api/config');
      const defaults = createDefaultPublicConfig();
      if (data && Array.isArray(data.paymentNumbers)) {
        return {
          ...defaults,
          ...data,
          vipPlans:
            Array.isArray(data.vipPlans) && data.vipPlans.length > 0
              ? data.vipPlans
              : VIP_PLANS,
        };
      }
    } catch {
      // Return defaults
    }
    return createDefaultPublicConfig();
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
      throw new Error(
        'Phone/password API is not active on this host. Please use Google Sign-In for cloud synchronization.'
      );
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
      throw new Error(
        'Phone registration API is not active on this host. Please sign in with Google for cloud synchronization.'
      );
    }
    throw err;
  }
}

export async function loginWithGoogleAccount(payload: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  referralCode?: string;
}): Promise<UserAccountBundle | null> {
  try {
    const bundle = await apiRequest<UserAccountBundle>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (isValidBundle(bundle)) {
      setStoredToken(bundle.token);
      return bundle;
    }
  } catch {
    // Expected when hosted without Node Express; Firestore handles Google users directly
  }
  return null;
}

export async function submitRecharge(payload: {
  amount: number;
  method: string;
  channel?: string;
  txId?: string;
  bonusPct?: number;
}): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/recharge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed recharge payload');
  return data;
}

export async function submitWithdraw(payload: {
  amount: number;
  password: string;
}): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/withdraw', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed withdraw payload');
  return data;
}

export async function saveBankCard(payload: {
  bankHolderName: string;
  bankName: PayoutMethod;
  bankAccountNumber: string;
}): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/account/bank-card', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed bank card payload');
  return data;
}

export async function buyVipPlan(planId: string): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/products/buy', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed plan purchase payload');
  return data;
}

export async function claimDailyProductIncome(productId: string): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/products/claim', {
    method: 'POST',
    body: JSON.stringify({ productId }),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed claim payload');
  return data;
}

export async function claimDailySalary(): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/salary/claim', {
    method: 'POST',
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed salary payload');
  return data;
}

export async function redeemGiftCode(code: string): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/gift/redeem', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed gift payload');
  return data;
}

export async function updateAccountDetails(payload: {
  fullName?: string;
  payoutMethod?: PayoutMethod;
  payoutAccount?: string;
  newPassword?: string;
}): Promise<UserAccountBundle> {
  const data = await apiRequest<UserAccountBundle>('/api/account/details', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (!isValidBundle(data)) throw new BackendUnavailableError('Malformed details payload');
  return data;
}

// Express optional sync helpers for Admin (best-effort alongside primary Firestore writes)
export async function syncExpressAdminOverview(): Promise<AdminOverviewData | null> {
  try {
    const data = await adminRequest<AdminOverviewData>('/api/admin/overview');
    if (data && Array.isArray(data.users) && data.config) return data;
    return null;
  } catch {
    return null;
  }
}

export async function syncExpressAdminAdjustBalance(payload: {
  userId: string;
  walletType: 'recharge' | 'withdrawal';
  action: 'add' | 'deduct';
  amount: number;
  reason?: string;
}): Promise<void> {
  try {
    await adminRequest('/api/admin/users/balance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore if user belongs to Firestore only or Express offline
  }
}

export async function syncExpressAdminConfirmDeposit(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/deposits/${id}/confirm`, { method: 'POST' });
  } catch {
    // Ignore if Firestore-only deposit
  }
}

export async function syncExpressAdminRejectDeposit(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/deposits/${id}/reject`, { method: 'POST' });
  } catch {
    // Ignore if Firestore-only deposit
  }
}

export async function syncExpressAdminApproveWithdraw(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/withdrawals/${id}/approve`, { method: 'POST' });
  } catch {
    // Ignore if Firestore-only withdrawal
  }
}

export async function syncExpressAdminRejectWithdraw(id: string): Promise<void> {
  try {
    await adminRequest(`/api/admin/withdrawals/${id}/reject`, { method: 'POST' });
  } catch {
    // Ignore if Firestore-only withdrawal
  }
}

export async function syncExpressAdminSettings(
  payload: Partial<PublicAppConfig>
): Promise<void> {
  try {
    await adminRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch {
    // Express offline or Firestore-primary
  }
}

export async function syncExpressAdminPlans(vipPlans: VipPlan[]): Promise<void> {
  try {
    await adminRequest('/api/admin/plans', {
      method: 'PUT',
      body: JSON.stringify({ vipPlans }),
    });
  } catch {
    // Express offline or Firestore-primary
  }
}

export async function syncExpressAdminPaymentNumbers(
  paymentNumbers: PaymentNumberEntry[]
): Promise<void> {
  try {
    await adminRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ paymentNumbers }),
    });
  } catch {
    // Express offline or Firestore-primary
  }
}
