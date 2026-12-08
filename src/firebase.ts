import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  createDefaultPublicConfig,
  DEFAULT_HERO_BANNERS,
  GIFT_CODE_CATALOG,
  VIP_PLANS,
} from './data/plans';
import type {
  AdminDepositRequest,
  AdminOverviewData,
  AdminWithdrawRequest,
  HeroBanner,
  PayoutMethod,
  PublicAppConfig,
  TeamMember,
  TransactionRecord,
  UserAccountBundle,
  UserProduct,
  UserProfile,
  VipPlan,
} from './types';

export const BOOTSTRAP_ADMIN_EMAIL = 'nexasworld5@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function isVerifiedFirebaseUser(user: User | null): user is User {
  return Boolean(user && user.emailVerified);
}

export function isBootstrapAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!isVerifiedFirebaseUser(user)) return false;
  if (isBootstrapAdminUser(user)) return true;
  const safeUid = sanitizeDocId(user.uid, 'adm');
  const path = `admins/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', safeUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Google Sign-In is not authorized on this custom domain. Please add the domain in Firebase Console or use mobile login.'
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Browser blocked the sign-in popup. Please allow popups and try again.');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google Sign-In was cancelled.');
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

// =========================================================================
// Sanitization helpers matching firebase-blueprint.json & firestore.rules
// =========================================================================
const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const VALID_REFERRAL_REGEX = /^[A-Z0-9_\-]+$/;
const VALID_PAYOUT_METHODS: PayoutMethod[] = [
  'bKash',
  'Nagad',
  'Bank',
];

function sanitizeDocId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  if (cleaned.length >= 1 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}`;
}

function sanitizePhoneField(raw: string | null | undefined, uid: string): string {
  const fallback = `usr_${uid.slice(0, 12)}`;
  const val = (raw || fallback).trim().slice(0, 32);
  return val.length >= 5 ? val : fallback;
}

function sanitizeFullName(raw: string | null | undefined): string {
  const val = (raw || 'Nexas Member').trim().slice(0, 100);
  return val.length >= 1 ? val : 'Nexas Member';
}

function generateReferralCode(uid: string): string {
  const base = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
  const code = `NXW${base}`.slice(0, 24);
  return VALID_REFERRAL_REGEX.test(code) && code.length >= 4
    ? code
    : `NXW${Date.now()}`.slice(0, 12);
}

function sanitizePayoutMethod(method: string | undefined): PayoutMethod {
  if (method && VALID_PAYOUT_METHODS.includes(method as PayoutMethod)) {
    return method as PayoutMethod;
  }
  return 'bKash';
}

function maskContact(contact: string): string {
  if (contact.includes('@')) {
    const [local, domain] = contact.split('@');
    const prefix = local.slice(0, 2);
    return `${prefix}***@${domain}`;
  }
  if (contact.length < 8) return contact;
  return `${contact.slice(0, 6)}****${contact.slice(-3)}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

function toNullableIsoString(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return null;
}

function parseAppConfigDoc(data: Record<string, unknown>): PublicAppConfig {
  const defaults = createDefaultPublicConfig();
  const rawSiteName = typeof data.siteName === 'string' ? data.siteName.trim().slice(0, 60) : '';
  const isLegacyBrand = !rawSiteName || rawSiteName.toLowerCase() === 'nexasworld';
  const rawBanners = Array.isArray(data.heroBanners) ? (data.heroBanners as HeroBanner[]) : [];
  const hasLegacyBanners =
    rawBanners.length === 0 ||
    rawBanners.some((b) => typeof b.imageUrl === 'string' && b.imageUrl.includes('/src/assets/images/'));

  return {
    siteName: isLegacyBrand ? defaults.siteName : rawSiteName,
    logoUrl:
      typeof data.logoUrl === 'string' && data.logoUrl.trim()
        ? data.logoUrl.trim().slice(0, 500)
        : defaults.logoUrl,
    heroBanners: hasLegacyBanners ? DEFAULT_HERO_BANNERS.map((b) => ({ ...b })) : rawBanners,
    telegramGroupUrl:
      typeof data.telegramGroupUrl === 'string' && data.telegramGroupUrl.trim()
        ? data.telegramGroupUrl
        : defaults.telegramGroupUrl,
    supportUrl:
      typeof data.supportUrl === 'string' && data.supportUrl.trim()
        ? data.supportUrl
        : defaults.supportUrl,
    welcomeNotice:
      typeof data.welcomeNotice === 'string' ? data.welcomeNotice : defaults.welcomeNotice,
    registrationBonus:
      typeof data.registrationBonus === 'number'
        ? data.registrationBonus
        : defaults.registrationBonus,
    paymentNumbers: Array.isArray(data.paymentNumbers)
      ? data.paymentNumbers
      : defaults.paymentNumbers,
    vipPlans:
      Array.isArray(data.vipPlans) && data.vipPlans.length > 0
        ? (data.vipPlans as VipPlan[])
        : VIP_PLANS.map((p) => ({ ...p })),
  };
}

function mapDocToUserProfile(uid: string, d: Record<string, unknown>): UserProfile {
  return {
    id: uid,
    phone: typeof d.phone === 'string' ? d.phone : `usr_${uid.slice(0, 10)}`,
    fullName: typeof d.fullName === 'string' ? d.fullName : 'Nexas Member',
    referralCode: typeof d.referralCode === 'string' ? d.referralCode : generateReferralCode(uid),
    referredBy: typeof d.referredBy === 'string' ? d.referredBy : undefined,
    rechargeBalance: typeof d.rechargeBalance === 'number' ? d.rechargeBalance : 0,
    withdrawalBalance: typeof d.withdrawalBalance === 'number' ? d.withdrawalBalance : 0,
    botBalance: typeof d.botBalance === 'number' ? d.botBalance : 0,
    botCycleStartedAt: toNullableIsoString(d.botCycleStartedAt),
    botCycleEndsAt: toNullableIsoString(d.botCycleEndsAt),
    lastBotProfit: typeof d.lastBotProfit === 'number' ? d.lastBotProfit : 0,
    totalBotProfit: typeof d.totalBotProfit === 'number' ? d.totalBotProfit : 0,
    claimedRanks: Array.isArray(d.claimedRanks)
      ? d.claimedRanks.filter((c): c is string => typeof c === 'string')
      : [],
    invitedEarnings: typeof d.invitedEarnings === 'number' ? d.invitedEarnings : 0,
    payoutMethod: sanitizePayoutMethod(typeof d.payoutMethod === 'string' ? d.payoutMethod : undefined),
    payoutAccount: typeof d.payoutAccount === 'string' ? d.payoutAccount : '',
    bankHolderName: typeof d.bankHolderName === 'string' ? d.bankHolderName : '',
    bankName: typeof d.bankName === 'string' ? d.bankName : 'bKash',
    bankAccountNumber: typeof d.bankAccountNumber === 'string' ? d.bankAccountNumber : '',
    bankCardVerified: Boolean(d.bankCardVerified),
    lastSalaryClaimDate:
      typeof d.lastSalaryClaimDate === 'string' ? d.lastSalaryClaimDate : null,
    redeemedCodes: Array.isArray(d.redeemedCodes)
      ? d.redeemedCodes.filter((c): c is string => typeof c === 'string')
      : [],
    createdAt: toIsoString(d.createdAt),
  };
}

function mapDocToUserProduct(id: string, d: Record<string, unknown>): UserProduct {
  return {
    id,
    planId: String(d.planId || ''),
    tier: String(d.tier || 'VIP'),
    modelName: String(d.modelName || ''),
    price: Number(d.price || 0),
    dailyIncome: Number(d.dailyIncome || 0),
    totalIncome: Number(d.totalIncome || 0),
    validityDays: Number(d.validityDays || 30),
    daysClaimed: Number(d.daysClaimed || 0),
    lastClaimedAt: toNullableIsoString(d.lastClaimedAt),
    purchasedAt: toIsoString(d.purchasedAt),
    image: String(d.image || ''),
    status: d.status === 'Completed' ? 'Completed' : 'Active',
  };
}

function mapDocToTransaction(id: string, d: Record<string, unknown>): TransactionRecord {
  return {
    id,
    type: (d.type as TransactionRecord['type']) || 'Recharge',
    amount: Number(d.amount || 0),
    method: typeof d.method === 'string' ? d.method : undefined,
    channel: typeof d.channel === 'string' ? d.channel : undefined,
    accountRef: typeof d.accountRef === 'string' ? d.accountRef : undefined,
    txId: typeof d.txId === 'string' ? d.txId : undefined,
    status: (d.status as TransactionRecord['status']) || 'Completed',
    note: String(d.note || ''),
    createdAt: toIsoString(d.createdAt),
  };
}

// =========================================================================
// Global App Config Sync (Live for ALL visitors across all browsers/devices)
// =========================================================================
export function subscribeToAppConfig(
  onUpdate: (config: PublicAppConfig) => void
): Unsubscribe {
  const path = 'config/app';
  return onSnapshot(
    doc(db, 'config', 'app'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(parseAppConfigDoc(snap.data() as Record<string, unknown>));
      } else {
        onUpdate(createDefaultPublicConfig());
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function fetchAppConfigFromFirestore(): Promise<PublicAppConfig> {
  const path = 'config/app';
  try {
    const snap = await getDocFromServer(doc(db, 'config', 'app'));
    if (snap.exists()) {
      return parseAppConfigDoc(snap.data() as Record<string, unknown>);
    }
    return createDefaultPublicConfig();
  } catch (error) {
    try {
      const cached = await getDoc(doc(db, 'config', 'app'));
      if (cached.exists()) {
        return parseAppConfigDoc(cached.data() as Record<string, unknown>);
      }
    } catch {
      // Fall through to structured error handler if permissions failed
    }
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    return createDefaultPublicConfig();
  }
}

// =========================================================================
// User Profile, Wallet, Products, Transactions & Team (Cloud Sync)
// =========================================================================
export async function ensureFirebaseUserProfile(
  user: User,
  referredByCode?: string
): Promise<void> {
  if (!isVerifiedFirebaseUser(user)) return;
  const uid = sanitizeDocId(user.uid, 'usr');
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return;
    }

    let regBonus = 150;
    try {
      const cfgSnap = await getDoc(doc(db, 'config', 'app'));
      if (cfgSnap.exists() && typeof cfgSnap.data()?.registrationBonus === 'number') {
        regBonus = Math.min(Math.max(cfgSnap.data().registrationBonus, 0), 10000);
      }
    } catch {
      // Default to 150
    }

    let referredByUid: string | undefined;
    const cleanRefInput = referredByCode?.trim().toUpperCase().slice(0, 24);
    if (cleanRefInput && cleanRefInput.length >= 4 && VALID_REFERRAL_REGEX.test(cleanRefInput)) {
      try {
        const refSnap = await getDoc(doc(db, 'referrals', cleanRefInput));
        if (refSnap.exists()) {
          const ownerId = refSnap.data()?.ownerId;
          if (typeof ownerId === 'string' && ownerId !== uid) {
            referredByUid = ownerId.slice(0, 128);
          }
        }
      } catch {
        // Non-fatal if referral code lookup fails
      }
    }

    const referralCode = generateReferralCode(uid);
    const contactPhone = sanitizePhoneField(user.phoneNumber || user.email, uid);
    const profilePayload: Record<string, unknown> = {
      uid,
      phone: contactPhone,
      fullName: sanitizeFullName(user.displayName || user.email?.split('@')[0]),
      referralCode,
      rechargeBalance: regBonus,
      withdrawalBalance: 0,
      invitedEarnings: 0,
      payoutMethod: 'bKash',
      payoutAccount: '',
      bankHolderName: '',
      bankName: 'bKash',
      bankAccountNumber: '',
      bankCardVerified: false,
      lastSalaryClaimDate: null,
      redeemedCodes: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (referredByUid) {
      profilePayload.referredBy = referredByUid;
    }

    await setDoc(userRef, profilePayload);

    const refIndexPath = `referrals/${referralCode}`;
    try {
      await setDoc(doc(db, 'referrals', referralCode), {
        ownerId: uid,
        referralCode,
        createdAt: serverTimestamp(),
      });
    } catch (refErr) {
      handleFirestoreError(refErr, OperationType.CREATE, refIndexPath);
    }

    if (referredByUid) {
      const tmId = sanitizeDocId(`tm_${referredByUid}_${uid}`, 'tm');
      const tmPath = `team_members/${tmId}`;
      try {
        await setDoc(doc(db, 'team_members', tmId), {
          id: tmId,
          ownerId: sanitizeDocId(referredByUid, 'usr'),
          memberUid: uid,
          maskedPhone: maskContact(contactPhone),
          level: 1,
          validVip: false,
          totalInvested: 0,
          commissionEarned: 0,
          joinedAt: serverTimestamp(),
        });
      } catch (tmErr) {
        console.warn('Could not register team referral entry:', tmErr, tmPath);
      }
    }

    const txId = sanitizeDocId(`tx_reg_${Date.now()}`, 'tx');
    const txPath = `users/${uid}/transactions/${txId}`;
    try {
      await setDoc(doc(db, 'users', uid, 'transactions', txId), {
        id: txId,
        userId: uid,
        type: 'Registration Bonus',
        amount: regBonus,
        status: 'Completed',
        note: `Registration welcome bonus ${regBonus} BDT`,
        createdAt: serverTimestamp(),
      });
    } catch (txErr) {
      handleFirestoreError(txErr, OperationType.CREATE, txPath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchUserBundleFromFirestore(uid: string): Promise<UserAccountBundle | null> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return null;
  const safeUid = sanitizeDocId(uid, 'usr');
  const userPath = `users/${safeUid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', safeUid));
    if (!userSnap.exists()) return null;

    const user = mapDocToUserProfile(safeUid, userSnap.data() as Record<string, unknown>);

    const [prodSnap, txSnap, teamSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users', safeUid, 'products'),
          orderBy('purchasedAt', 'desc'),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', safeUid, 'transactions'),
          orderBy('createdAt', 'desc'),
          limit(100)
        )
      ),
      getDocs(
        query(collection(db, 'team_members'), where('ownerId', '==', safeUid), limit(100))
      ),
    ]);

    const products = prodSnap.docs.map((d) =>
      mapDocToUserProduct(d.id, d.data() as Record<string, unknown>)
    );
    const transactions = txSnap.docs.map((d) =>
      mapDocToTransaction(d.id, d.data() as Record<string, unknown>)
    );
    const team: TeamMember[] = teamSnap.docs.map((d) => {
      const m = d.data();
      return {
        id: d.id,
        phone: String(m.maskedPhone || 'Member'),
        level: (Number(m.level) === 2 ? 2 : Number(m.level) === 3 ? 3 : 1) as 1 | 2 | 3,
        joinedAt: toIsoString(m.joinedAt),
        validVip: Boolean(m.validVip),
        totalInvested: Number(m.totalInvested || 0),
        commissionEarned: Number(m.commissionEarned || 0),
      };
    });

    return {
      token: `firebase_${safeUid}`,
      user,
      products,
      transactions,
      team,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onUpdate: (profile: UserProfile) => void
): Unsubscribe {
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}`;
  return onSnapshot(
    doc(db, 'users', safeUid),
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(mapDocToUserProfile(safeUid, snap.data() as Record<string, unknown>));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeToUserProducts(
  uid: string,
  onUpdate: (products: UserProduct[]) => void
): Unsubscribe {
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}/products`;
  const q = query(collection(db, 'users', safeUid, 'products'), orderBy('purchasedAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => mapDocToUserProduct(d.id, d.data() as Record<string, unknown>))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToUserTransactions(
  uid: string,
  onUpdate: (transactions: TransactionRecord[]) => void
): Unsubscribe {
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}/transactions`;
  const q = query(
    collection(db, 'users', safeUid, 'transactions'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => mapDocToTransaction(d.id, d.data() as Record<string, unknown>))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToUserTeam(
  uid: string,
  onUpdate: (team: TeamMember[]) => void
): Unsubscribe {
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = 'team_members';
  const q = query(collection(db, 'team_members'), where('ownerId', '==', safeUid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const m = d.data();
          return {
            id: d.id,
            phone: String(m.maskedPhone || 'Member'),
            level: (Number(m.level) === 2 ? 2 : Number(m.level) === 3 ? 3 : 1) as 1 | 2 | 3,
            joinedAt: toIsoString(m.joinedAt),
            validVip: Boolean(m.validVip),
            totalInvested: Number(m.totalInvested || 0),
            commissionEarned: Number(m.commissionEarned || 0),
          };
        })
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function syncBankCardToFirestore(
  uid: string,
  payload: {
    bankHolderName: string;
    bankName: PayoutMethod;
    bankAccountNumber: string;
  }
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      bankHolderName: payload.bankHolderName.trim().slice(0, 100),
      bankName: sanitizePayoutMethod(payload.bankName),
      payoutMethod: sanitizePayoutMethod(payload.bankName),
      bankAccountNumber: payload.bankAccountNumber.trim().slice(0, 128),
      payoutAccount: payload.bankAccountNumber.trim().slice(0, 128),
      bankCardVerified: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAccountDetailsToFirestore(
  uid: string,
  payload: {
    fullName?: string;
    payoutMethod?: PayoutMethod;
    payoutAccount?: string;
  }
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (payload.fullName?.trim()) {
    patch.fullName = payload.fullName.trim().slice(0, 100);
  }
  if (payload.payoutMethod) {
    const safeMethod = sanitizePayoutMethod(payload.payoutMethod);
    patch.payoutMethod = safeMethod;
    patch.bankName = safeMethod;
  }
  if (payload.payoutAccount !== undefined) {
    const cleanAcc = payload.payoutAccount.trim().slice(0, 128);
    patch.payoutAccount = cleanAcc;
    patch.bankAccountNumber = cleanAcc;
    if (cleanAcc) {
      patch.bankCardVerified = true;
    }
  }
  try {
    await updateDoc(doc(db, 'users', safeUid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createDepositInFirestore(
  uid: string,
  userPhone: string,
  userName: string,
  payload: {
    id?: string;
    amount: number;
    bonusAmount?: number;
    method: string;
    channel?: string;
    txId?: string;
  }
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const amount = Number(payload.amount);
  const cleanTxId = (payload.txId || '').trim().slice(0, 128);
  if (!Number.isFinite(amount) || amount < 300 || amount > 1000000 || cleanTxId.length < 4) {
    throw new Error('Minimum deposit is 300 BDT and TrxID must be at least 4 characters.');
  }
  const safeUid = sanitizeDocId(uid, 'usr');
  const depId = sanitizeDocId(payload.id || `dep_${Date.now()}`, 'dep');
  const depPath = `deposits/${depId}`;
  const bonusAmount = Math.min(Math.max(Number(payload.bonusAmount || 0), 0), 50000);

  try {
    await setDoc(doc(db, 'deposits', depId), {
      id: depId,
      userId: safeUid,
      userPhone: sanitizePhoneField(userPhone, safeUid),
      userName: sanitizeFullName(userName),
      amount,
      bonusAmount,
      method: (payload.method || 'bKash').trim().slice(0, 40),
      channel: (payload.channel || payload.method || 'GOPAY-BK').trim().slice(0, 64),
      txId: cleanTxId,
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, depPath);
  }

  const txPath = `users/${safeUid}/transactions/${depId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'transactions', depId), {
      id: depId,
      userId: safeUid,
      type: 'Recharge',
      amount: amount + bonusAmount,
      method: (payload.method || 'bKash').trim().slice(0, 40),
      channel: (payload.channel || payload.method || 'GOPAY-BK').trim().slice(0, 64),
      txId: cleanTxId,
      status: 'Processing',
      note: `${payload.method} Send Money · TrxID ${cleanTxId} (Pending Admin Review)`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, txPath);
  }
}

export async function createWithdrawalInFirestore(
  uid: string,
  user: UserProfile,
  amount: number,
  withdrawId?: string,
  deductBalanceInFirestore = false
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const numAmount = Number(amount);
  const cleanAccount = (user.bankAccountNumber || user.payoutAccount || '').trim().slice(0, 128);
  if (!Number.isFinite(numAmount) || numAmount < 200 || numAmount > 1000000 || cleanAccount.length < 4) {
    throw new Error('Minimum withdrawal is 200 BDT and a verified bank card is required.');
  }
  const safeUid = sanitizeDocId(uid, 'usr');
  const wdId = sanitizeDocId(withdrawId || `wd_${Date.now()}`, 'wd');
  const wdPath = `withdrawals/${wdId}`;
  const method = sanitizePayoutMethod(user.payoutMethod);

  if (deductBalanceInFirestore) {
    const userPath = `users/${safeUid}`;
    try {
      const userSnap = await getDoc(doc(db, 'users', safeUid));
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const curBal = Number(userSnap.data().withdrawalBalance || 0);
      if (numAmount > curBal) {
        throw new Error('Insufficient withdrawal balance.');
      }
      await updateDoc(doc(db, 'users', safeUid), {
        withdrawalBalance: Number((curBal - numAmount).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  try {
    await setDoc(doc(db, 'withdrawals', wdId), {
      id: wdId,
      userId: safeUid,
      userPhone: sanitizePhoneField(user.phone, safeUid),
      userName: sanitizeFullName(user.fullName),
      amount: numAmount,
      method,
      accountNumber: cleanAccount,
      bankHolderName: sanitizeFullName(user.bankHolderName || user.fullName),
      bankName: (user.bankName || method).trim().slice(0, 64),
      status: 'Processing',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, wdPath);
  }

  const txPath = `users/${safeUid}/transactions/${wdId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'transactions', wdId), {
      id: wdId,
      userId: safeUid,
      type: 'Withdraw',
      amount: numAmount,
      method,
      accountRef: cleanAccount,
      status: 'Processing',
      note: `Withdrawal request to ${user.bankName || method} (${cleanAccount})`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, txPath);
  }
}

export async function buyVipPlanInFirestore(
  uid: string,
  plan: VipPlan,
  productId?: string,
  deductBalanceInFirestore = true
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const safeUid = sanitizeDocId(uid, 'usr');
  const prodId = sanitizeDocId(productId || `prd_${Date.now()}`, 'prd');

  if (deductBalanceInFirestore) {
    const userPath = `users/${safeUid}`;
    try {
      const userSnap = await getDoc(doc(db, 'users', safeUid));
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const curBal = Number(userSnap.data().rechargeBalance || 0);
      if (curBal < plan.price) {
        throw new Error(`Insufficient recharge balance. Required: ${plan.price.toLocaleString('en-US')} BDT.`);
      }
      await updateDoc(doc(db, 'users', safeUid), {
        rechargeBalance: Number((curBal - plan.price).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  const prodPath = `users/${safeUid}/products/${prodId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'products', prodId), {
      id: prodId,
      userId: safeUid,
      planId: plan.id.slice(0, 64),
      tier: plan.tier.slice(0, 32),
      modelName: plan.modelName.slice(0, 100),
      price: plan.price,
      dailyIncome: plan.dailyIncome,
      totalIncome: plan.totalIncome,
      validityDays: plan.validityDays,
      daysClaimed: 0,
      lastClaimedAt: serverTimestamp(),
      purchasedAt: serverTimestamp(),
      image: plan.image.slice(0, 500),
      status: 'Active',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, prodPath);
  }

  const txId = sanitizeDocId(`tx_inv_${Date.now()}`, 'tx');
  const txPath = `users/${safeUid}/transactions/${txId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'transactions', txId), {
      id: txId,
      userId: safeUid,
      type: 'Investment',
      amount: plan.price,
      status: 'Completed',
      note: `${plan.tier} activated — ${plan.modelName}`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, txPath);
  }
}

export async function claimUserProductInFirestore(
  uid: string,
  product: UserProduct,
  creditBalanceInFirestore = false
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const safeUid = sanitizeDocId(uid, 'usr');
  const prodId = sanitizeDocId(product.id, 'prd');
  const prodPath = `users/${safeUid}/products/${prodId}`;

  try {
    const prodRef = doc(db, 'users', safeUid, 'products', prodId);
    const snap = await getDoc(prodRef);
    if (!snap.exists()) return;
    const current = snap.data();
    if (current.status === 'Completed' || Number(current.daysClaimed || 0) >= Number(current.validityDays || 30)) {
      throw new Error(`This plan has completed its ${current.validityDays}-day cycle.`);
    }

    if (creditBalanceInFirestore) {
      const lastClaimed = toNullableIsoString(current.lastClaimedAt);
      if (lastClaimed) {
        const diffMs = Date.now() - new Date(lastClaimed).getTime();
        if (diffMs < 24 * 3600 * 1000) {
          const remHours = Math.ceil((24 * 3600 * 1000 - diffMs) / 3600000);
          throw new Error(`24-hour cycle not complete. Please wait approximately ${remHours} hour(s).`);
        }
      }
    }

    const nextDays = Math.min(Number(current.daysClaimed || 0) + 1, Number(current.validityDays || 30));
    const nextStatus = nextDays >= Number(current.validityDays || 30) ? 'Completed' : 'Active';
    await updateDoc(prodRef, {
      daysClaimed: nextDays,
      lastClaimedAt: serverTimestamp(),
      status: nextStatus,
    });

    if (creditBalanceInFirestore) {
      const userRef = doc(db, 'users', safeUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const curBal = Number(userSnap.data().withdrawalBalance || 0);
        const dailyIncome = Number(current.dailyIncome || product.dailyIncome || 0);
        await updateDoc(userRef, {
          withdrawalBalance: Number((curBal + dailyIncome).toFixed(2)),
          lastDailyClaimAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const txId = sanitizeDocId(`tx_inc_${Date.now()}`, 'tx');
        await setDoc(doc(db, 'users', safeUid, 'transactions', txId), {
          id: txId,
          userId: safeUid,
          type: 'Daily Income',
          amount: dailyIncome,
          status: 'Completed',
          note: `${current.tier} Daily Income (Day ${nextDays}/${current.validityDays})`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, prodPath);
  }
}

export async function claimDailySalaryInFirestore(
  uid: string,
  validTeamCount: number
): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}`;
  const today = new Date().toISOString().slice(0, 10);
  const bonus = validTeamCount >= 10 ? 150 : validTeamCount >= 3 ? 50 : 15;
  try {
    const userRef = doc(db, 'users', safeUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    if (snap.data().lastSalaryClaimDate === today) {
      throw new Error('Today’s daily salary has already been claimed.');
    }
    const curBal = Number(snap.data().withdrawalBalance || 0);
    await updateDoc(userRef, {
      withdrawalBalance: Number((curBal + bonus).toFixed(2)),
      lastSalaryClaimDate: today,
      updatedAt: serverTimestamp(),
    });
    const txId = sanitizeDocId(`tx_sal_${Date.now()}`, 'tx');
    await setDoc(doc(db, 'users', safeUid, 'transactions', txId), {
      id: txId,
      userId: safeUid,
      type: 'Daily Salary',
      amount: bonus,
      status: 'Completed',
      note: `Daily salary bonus (${validTeamCount} valid referrals)`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function redeemGiftCodeInFirestore(uid: string, code: string): Promise<void> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return;
  const normalized = code.trim().toUpperCase();
  const gift = GIFT_CODE_CATALOG[normalized];
  if (!gift) {
    throw new Error('Invalid or expired gift code.');
  }
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = `users/${safeUid}`;
  try {
    const userRef = doc(db, 'users', safeUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const redeemed = Array.isArray(snap.data().redeemedCodes)
      ? (snap.data().redeemedCodes as string[])
      : [];
    if (redeemed.includes(normalized)) {
      throw new Error('You have already redeemed this gift code.');
    }
    const curBal = Number(snap.data().rechargeBalance || 0);
    await updateDoc(userRef, {
      rechargeBalance: Number((curBal + gift.amount).toFixed(2)),
      redeemedCodes: [...redeemed, normalized],
      updatedAt: serverTimestamp(),
    });
    const txId = sanitizeDocId(`tx_gft_${Date.now()}`, 'tx');
    await setDoc(doc(db, 'users', safeUid, 'transactions', txId), {
      id: txId,
      userId: safeUid,
      type: 'Gift Code',
      amount: gift.amount,
      status: 'Completed',
      note: `Gift code ${normalized} redeemed`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =========================================================================
// Admin Firestore Controls (Verified Admins Only)
// =========================================================================
export async function fetchAdminOverviewFromFirestore(): Promise<AdminOverviewData> {
  const isAdm = await checkIsAdminUser(auth.currentUser);
  if (!isAdm) {
    throw new Error('Admin authorization required.');
  }

  try {
    const [usersSnap, depositsSnap, withdrawalsSnap, configSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'deposits'), orderBy('createdAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(200))),
      getDoc(doc(db, 'config', 'app')),
    ]);

    const config = configSnap.exists()
      ? parseAppConfigDoc(configSnap.data() as Record<string, unknown>)
      : createDefaultPublicConfig();

    const users = await Promise.all(
      usersSnap.docs.map(async (uDoc) => {
        const profile = mapDocToUserProfile(uDoc.id, uDoc.data() as Record<string, unknown>);
        let productCount = 0;
        try {
          const pSnap = await getDocs(query(collection(db, 'users', uDoc.id, 'products'), limit(50)));
          productCount = pSnap.size;
        } catch {
          productCount = 0;
        }
        return { ...profile, productCount };
      })
    );

    const deposits: AdminDepositRequest[] = depositsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        userPhone: String(data.userPhone || ''),
        userName: String(data.userName || ''),
        amount: Number(data.amount || 0),
        bonusAmount: Number(data.bonusAmount || 0),
        method: String(data.method || 'bKash'),
        channel: String(data.channel || 'GOPAY-BK'),
        txId: String(data.txId || ''),
        status: (data.status as AdminDepositRequest['status']) || 'Pending',
        createdAt: toIsoString(data.createdAt),
      };
    });

    const withdrawals: AdminWithdrawRequest[] = withdrawalsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        userPhone: String(data.userPhone || ''),
        userName: String(data.userName || ''),
        amount: Number(data.amount || 0),
        method: sanitizePayoutMethod(typeof data.method === 'string' ? data.method : undefined),
        accountNumber: String(data.accountNumber || ''),
        bankHolderName: String(data.bankHolderName || ''),
        bankName: String(data.bankName || ''),
        status: (data.status as AdminWithdrawRequest['status']) || 'Processing',
        createdAt: toIsoString(data.createdAt),
      };
    });

    const totalActiveInvestors = users.filter((u) => u.productCount > 0).length;
    const totalConfirmedDeposits = deposits
      .filter((d) => d.status === 'Confirmed')
      .reduce((sum, d) => sum + d.amount + d.bonusAmount, 0);

    return {
      totalUsers: users.length,
      totalActiveInvestors,
      totalConfirmedDeposits,
      pendingDepositCount: deposits.filter((d) => d.status === 'Pending').length,
      pendingWithdrawCount: withdrawals.filter((w) => w.status === 'Processing').length,
      users: users.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      deposits,
      withdrawals,
      config,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_overview');
  }
}

export function subscribeToAdminLiveUpdates(onChange: () => void): Unsubscribe {
  const unsubDep = onSnapshot(
    query(collection(db, 'deposits'), orderBy('createdAt', 'desc'), limit(25)),
    () => onChange(),
    (error) => handleFirestoreError(error, OperationType.LIST, 'deposits')
  );
  const unsubWd = onSnapshot(
    query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(25)),
    () => onChange(),
    (error) => handleFirestoreError(error, OperationType.LIST, 'withdrawals')
  );
  const unsubCfg = onSnapshot(
    doc(db, 'config', 'app'),
    () => onChange(),
    (error) => handleFirestoreError(error, OperationType.GET, 'config/app')
  );
  return () => {
    unsubDep();
    unsubWd();
    unsubCfg();
  };
}

export async function adminSaveAppConfigInFirestore(config: PublicAppConfig): Promise<void> {
  const isAdm = await checkIsAdminUser(auth.currentUser);
  if (!isAdm) {
    throw new Error('Admin authorization required to save cloud settings.');
  }
  const path = 'config/app';
  const safePlans = Array.isArray(config.vipPlans)
    ? config.vipPlans.slice(0, 30).map((p) => ({
        id: String(p.id).slice(0, 64),
        tier: String(p.tier).slice(0, 32),
        modelName: String(p.modelName).slice(0, 100),
        price: Math.max(1, Number(p.price || 0)),
        dailyIncome: Math.max(1, Number(p.dailyIncome || 0)),
        totalIncome: Math.max(1, Number(p.totalIncome || 0)),
        validityDays: Math.min(365, Math.max(1, Math.round(Number(p.validityDays || 30)))),
        image: String(p.image || '').slice(0, 500),
        category: p.category || 'Starter',
      }))
    : [];
  const safeBanners = Array.isArray(config.heroBanners)
    ? config.heroBanners.slice(0, 10).map((b, idx) => ({
        id: String(b.id || `banner_${idx + 1}`).slice(0, 64),
        title: String(b.title || '').slice(0, 160),
        subtitle: String(b.subtitle || '').slice(0, 200),
        imageUrl: String(b.imageUrl || '').slice(0, 500),
      }))
    : DEFAULT_HERO_BANNERS;

  try {
    await setDoc(doc(db, 'config', 'app'), {
      siteName: (config.siteName || 'Bestbuy.com').trim().slice(0, 60) || 'Bestbuy.com',
      logoUrl: (config.logoUrl || '').trim().slice(0, 500),
      heroBanners: safeBanners,
      telegramGroupUrl: (config.telegramGroupUrl || '').slice(0, 300),
      supportUrl: (config.supportUrl || '').slice(0, 300),
      welcomeNotice: (config.welcomeNotice || '').slice(0, 500),
      registrationBonus: Math.min(Math.max(Number(config.registrationBonus || 0), 0), 10000),
      paymentNumbers: (config.paymentNumbers || []).slice(0, 20),
      vipPlans: safePlans,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateDepositStatusInFirestore(
  depositId: string,
  status: 'Confirmed' | 'Rejected'
): Promise<void> {
  const isAdm = await checkIsAdminUser(auth.currentUser);
  if (!isAdm) {
    throw new Error('Admin authorization required.');
  }
  const safeId = sanitizeDocId(depositId, 'dep');
  const path = `deposits/${safeId}`;
  try {
    const depRef = doc(db, 'deposits', safeId);
    const depSnap = await getDoc(depRef);
    if (!depSnap.exists()) return;
    const depData = depSnap.data();
    if (depData.status !== 'Pending') return;

    await updateDoc(depRef, {
      status,
      updatedAt: serverTimestamp(),
    });

    if (typeof depData.userId === 'string') {
      const targetUserId = sanitizeDocId(depData.userId, 'usr');
      if (status === 'Confirmed') {
        const userRef = doc(db, 'users', targetUserId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const cur = Number(userSnap.data().rechargeBalance || 0);
          const addAmt = Number(depData.amount || 0) + Number(depData.bonusAmount || 0);
          await updateDoc(userRef, {
            rechargeBalance: Number((cur + addAmt).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        const txRef = doc(db, 'users', targetUserId, 'transactions', safeId);
        const txSnap = await getDoc(txRef);
        if (txSnap.exists()) {
          await updateDoc(txRef, {
            status: status === 'Confirmed' ? 'Completed' : 'Rejected',
            note: `${status} ${depData.method} (${depData.channel}) · TrxID ${depData.txId}`.slice(0, 300),
          });
        }
      } catch {
        // Non-fatal if legacy transaction doc is absent
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateWithdrawStatusInFirestore(
  withdrawId: string,
  status: 'Approved' | 'Rejected'
): Promise<void> {
  const isAdm = await checkIsAdminUser(auth.currentUser);
  if (!isAdm) {
    throw new Error('Admin authorization required.');
  }
  const safeId = sanitizeDocId(withdrawId, 'wd');
  const path = `withdrawals/${safeId}`;
  try {
    const wdRef = doc(db, 'withdrawals', safeId);
    const wdSnap = await getDoc(wdRef);
    if (!wdSnap.exists()) return;
    const wdData = wdSnap.data();
    if (wdData.status !== 'Processing') return;

    await updateDoc(wdRef, {
      status,
      updatedAt: serverTimestamp(),
    });

    if (typeof wdData.userId === 'string') {
      const targetUserId = sanitizeDocId(wdData.userId, 'usr');
      if (status === 'Rejected') {
        const userRef = doc(db, 'users', targetUserId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const cur = Number(userSnap.data().withdrawalBalance || 0);
          await updateDoc(userRef, {
            withdrawalBalance: Number((cur + Number(wdData.amount || 0)).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        const txRef = doc(db, 'users', targetUserId, 'transactions', safeId);
        const txSnap = await getDoc(txRef);
        if (txSnap.exists()) {
          await updateDoc(txRef, {
            status: status === 'Approved' ? 'Completed' : 'Rejected',
            note:
              status === 'Approved'
                ? `Approved withdrawal to ${wdData.bankName} (${wdData.accountNumber})`.slice(0, 300)
                : `Withdrawal rejected and refunded (${wdData.method})`.slice(0, 300),
          });
        }
      } catch {
        // Non-fatal
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminAdjustBalanceInFirestore(
  userId: string,
  walletType: 'recharge' | 'withdrawal',
  action: 'add' | 'deduct',
  amount: number,
  reason?: string
): Promise<void> {
  const isAdm = await checkIsAdminUser(auth.currentUser);
  if (!isAdm) {
    throw new Error('Admin authorization required.');
  }
  const safeUid = sanitizeDocId(userId, 'usr');
  const path = `users/${safeUid}`;
  try {
    const userRef = doc(db, 'users', safeUid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return;
    const data = userSnap.data();
    const field = walletType === 'withdrawal' ? 'withdrawalBalance' : 'rechargeBalance';
    const current = Number(data[field] || 0);
    const delta = Number(amount || 0);
    const next =
      action === 'deduct'
        ? Math.max(0, Number((current - delta).toFixed(2)))
        : Number((current + delta).toFixed(2));
    await updateDoc(userRef, {
      [field]: next,
      updatedAt: serverTimestamp(),
    });

    const txId = sanitizeDocId(`tx_adm_${Date.now()}`, 'tx');
    await setDoc(doc(db, 'users', safeUid, 'transactions', txId), {
      id: txId,
      userId: safeUid,
      type: action === 'deduct' ? 'Withdraw' : 'Recharge',
      amount: delta,
      status: 'Completed',
      note: (
        reason?.trim() ||
        `Admin ${action === 'deduct' ? 'deducted' : 'added'} ${walletType} balance`
      ).slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminRolesFromFirestore(): Promise<
  { uid: string; email: string; createdAt: string }[]
> {
  if (!isBootstrapAdminUser(auth.currentUser)) return [];
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => ({
      uid: d.id,
      email: String(d.data().email || ''),
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminRoleInFirestore(uid: string, email: string): Promise<void> {
  if (!isBootstrapAdminUser(auth.currentUser)) {
    throw new Error('Only the primary owner admin can grant admin permissions.');
  }
  const safeUid = sanitizeDocId(uid, 'adm');
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      email: email.trim().slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminRoleInFirestore(uid: string): Promise<void> {
  if (!isBootstrapAdminUser(auth.currentUser)) {
    throw new Error('Only the primary owner admin can revoke admin permissions.');
  }
  const safeUid = sanitizeDocId(uid, 'adm');
  const path = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserDepositsFromFirestore(
  uid: string
): Promise<AdminDepositRequest[]> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return [];
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = 'deposits';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || safeUid),
        userPhone: String(data.userPhone || ''),
        userName: String(data.userName || ''),
        amount: Number(data.amount || 0),
        bonusAmount: Number(data.bonusAmount || 0),
        method: String(data.method || 'bKash'),
        channel: String(data.channel || 'GOPAY-BK'),
        txId: String(data.txId || ''),
        status: (data.status as AdminDepositRequest['status']) || 'Pending',
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserWithdrawalsFromFirestore(
  uid: string
): Promise<AdminWithdrawRequest[]> {
  if (!isVerifiedFirebaseUser(auth.currentUser)) return [];
  const safeUid = sanitizeDocId(uid, 'usr');
  const path = 'withdrawals';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || safeUid),
        userPhone: String(data.userPhone || ''),
        userName: String(data.userName || ''),
        amount: Number(data.amount || 0),
        method: sanitizePayoutMethod(typeof data.method === 'string' ? data.method : undefined),
        accountNumber: String(data.accountNumber || ''),
        bankHolderName: String(data.bankHolderName || ''),
        bankName: String(data.bankName || ''),
        status: (data.status as AdminWithdrawRequest['status']) || 'Processing',
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
