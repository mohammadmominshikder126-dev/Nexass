import { createDefaultPublicConfig, GIFT_CODE_CATALOG, RANK_REWARD_TIERS, VIP_PLANS } from './data/plans';
import type {
  AdminDepositRequest,
  AdminOverviewData,
  AdminWithdrawRequest,
  HeroBanner,
  LiveFeedItem,
  PaymentNumberEntry,
  PayoutMethod,
  PublicAppConfig,
  TeamMember,
  TransactionRecord,
  UserAccountBundle,
  UserProduct,
  UserProfile,
  VipPlan,
} from './types';

const DEMO_DB_KEY = 'nexas_demo_db_v1';
const DEMO_CHANNEL_NAME = 'nexas_demo_sync';

interface StoredDemoUser extends UserProfile {
  password: string;
  withdrawPolicyV2?: boolean;
}

interface DemoDb {
  users: Record<string, StoredDemoUser>;
  sessions: Record<string, string>;
  products: Record<string, UserProduct[]>;
  transactions: Record<string, TransactionRecord[]>;
  team: Record<string, TeamMember[]>;
  deposits: AdminDepositRequest[];
  withdrawals: AdminWithdrawRequest[];
  config: PublicAppConfig;
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeAccountId(input: string): string {
  const raw = input.trim();
  const compact = raw.replace(/[\s\-()]/g, '');
  if (/^\+8801\d{9}$/.test(compact)) return compact;
  if (/^8801\d{9}$/.test(compact)) return '+' + compact;
  if (/^01\d{9}$/.test(compact)) return '+88' + compact;
  if (/^1\d{9}$/.test(compact)) return '+880' + compact;
  return compact.toLowerCase();
}

function maskPhone(phone: string): string {
  if (phone.length < 8) return phone;
  return `${phone.slice(0, 6)}****${phone.slice(-3)}`;
}

function createInitialDemoDb(): DemoDb {
  return {
    users: {},
    sessions: {},
    products: {},
    transactions: {},
    team: {},
    deposits: [],
    withdrawals: [],
    config: createDefaultPublicConfig(),
  };
}

function loadDemoDb(): DemoDb {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (!raw) {
      const seeded = createInitialDemoDb();
      localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<DemoDb>;
    const defaults = createDefaultPublicConfig();
    const rawCfg = (parsed.config || {}) as Partial<PublicAppConfig>;
    const isLegacyBrand = !rawCfg.siteName?.trim() || rawCfg.siteName.trim().toLowerCase() === 'nexasworld';
    const hasLegacyBanners =
      !Array.isArray(rawCfg.heroBanners) ||
      rawCfg.heroBanners.length === 0 ||
      rawCfg.heroBanners.some((b) => typeof b.imageUrl === 'string' && b.imageUrl.includes('/src/assets/images/'));
    const cfg: PublicAppConfig = {
      ...defaults,
      ...rawCfg,
      siteName: isLegacyBrand ? defaults.siteName : rawCfg.siteName!.trim(),
      logoUrl:
        typeof rawCfg.logoUrl === 'string' && rawCfg.logoUrl.trim()
          ? rawCfg.logoUrl
          : defaults.logoUrl,
      heroBanners: hasLegacyBanners ? defaults.heroBanners : rawCfg.heroBanners!,
      paymentNumbers:
        Array.isArray(rawCfg.paymentNumbers) &&
        rawCfg.paymentNumbers.filter((p) => String(p.method) !== 'USDT').length > 0
          ? rawCfg.paymentNumbers.filter((p) => String(p.method) !== 'USDT')
          : defaults.paymentNumbers,
      vipPlans:
        Array.isArray(rawCfg.vipPlans) && rawCfg.vipPlans.length > 0
          ? rawCfg.vipPlans
          : VIP_PLANS.map((p) => ({ ...p })),
    };

    const migratedUsers: Record<string, StoredDemoUser> = {};
    for (const [id, u] of Object.entries(parsed.users || {})) {
      const legacyUnfolded = u.botBalance === undefined && (u.withdrawalBalance || 0) > 0;
      const mainBal = legacyUnfolded
        ? Number(((u.rechargeBalance || 0) + (u.withdrawalBalance || 0)).toFixed(2))
        : Number((u.rechargeBalance || 0).toFixed(2));
      const totalBotProfit = Number((u.totalBotProfit ?? 0).toFixed(2));
      const migratedWithdrawBal = u.withdrawPolicyV2
        ? Number(Math.max(0, Math.min(mainBal, u.withdrawalBalance ?? 0)).toFixed(2))
        : Number(Math.min(mainBal, totalBotProfit).toFixed(2));
      migratedUsers[id] = {
        ...u,
        rechargeBalance: mainBal,
        withdrawalBalance: migratedWithdrawBal,
        withdrawPolicyV2: true,
        botBalance: Number((u.botBalance ?? 0).toFixed(2)),
        botCycleStartedAt: u.botCycleStartedAt ?? null,
        botCycleEndsAt: u.botCycleEndsAt ?? null,
        lastBotProfit: Number((u.lastBotProfit ?? 0).toFixed(2)),
        totalBotProfit,
        claimedRanks: Array.isArray(u.claimedRanks) ? u.claimedRanks : [],
      };
    }

    return {
      users: migratedUsers,
      sessions: parsed.sessions || {},
      products: parsed.products || {},
      transactions: parsed.transactions || {},
      team: parsed.team || {},
      deposits: Array.isArray(parsed.deposits) ? parsed.deposits : [],
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
      config: cfg,
    };
  } catch {
    return createInitialDemoDb();
  }
}

function broadcastDemoChange(reason: string): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
      ch.postMessage({ reason, ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  window.dispatchEvent(new CustomEvent('nexas-demo-sync', { detail: { reason } }));
}

function saveDemoDb(db: DemoDb, reason = 'update'): void {
  try {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues
  }
  broadcastDemoChange(reason);
}

export function subscribeDemoSync(callback: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEMO_DB_KEY) callback();
  };
  const onLocalEvent = () => callback();

  window.addEventListener('storage', onStorage);
  window.addEventListener('nexas-demo-sync', onLocalEvent);

  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
      ch.onmessage = () => callback();
    }
  } catch {
    ch = null;
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('nexas-demo-sync', onLocalEvent);
    if (ch) ch.close();
  };
}

function toPublicUser(u: StoredDemoUser): UserProfile {
  const { password: _, withdrawPolicyV2: __, ...rest } = u;
  return rest;
}

function settleDemoBotIfDue(db: DemoDb, userId: string): boolean {
  const user = db.users[userId];
  if (!user || !user.botBalance || user.botBalance <= 0 || !user.botCycleEndsAt) {
    return false;
  }
  const endMs = new Date(user.botCycleEndsAt).getTime();
  if (!Number.isFinite(endMs) || Date.now() < endMs) {
    return false;
  }

  const principal = Number(user.botBalance.toFixed(2));
  const profit = principal;
  const payout = Number((principal * 2).toFixed(2));

  user.rechargeBalance = Number((user.rechargeBalance + payout).toFixed(2));
  user.withdrawalBalance = Number(((user.withdrawalBalance || 0) + profit).toFixed(2));
  user.botBalance = 0;
  user.botCycleStartedAt = null;
  user.botCycleEndsAt = null;
  user.lastBotProfit = profit;
  user.totalBotProfit = Number(((user.totalBotProfit || 0) + profit).toFixed(2));

  db.transactions[userId] = db.transactions[userId] || [];
  db.transactions[userId].unshift({
    id: randomId('txn_bot'),
    type: 'Bot Profit',
    amount: payout,
    status: 'Completed',
    note: `24h Bot cycle completed: BDT ${principal.toLocaleString('en-US')} doubled to BDT ${payout.toLocaleString('en-US')} (+BDT ${profit.toLocaleString('en-US')} profit added to Withdraw Balance)`,
    createdAt: new Date().toISOString(),
  });
  return true;
}

function buildDemoBundle(db: DemoDb, userId: string, token: string): UserAccountBundle {
  if (settleDemoBotIfDue(db, userId)) {
    saveDemoDb(db, 'bot_settled');
  }
  const user = db.users[userId];
  return {
    token,
    user: toPublicUser(user),
    products: db.products[userId] || [],
    transactions: db.transactions[userId] || [],
    team: (db.team[userId] || []).map((m) => ({
      ...m,
      phone: maskPhone(m.phone),
    })),
  };
}

function requireDemoUser(token: string | null): { db: DemoDb; userId: string; token: string } {
  if (!token) {
    throw new Error('Please sign in first.');
  }
  const db = loadDemoDb();
  const userId = db.sessions[token];
  if (!userId || !db.users[userId]) {
    throw new Error('Session expired. Please login again.');
  }
  return { db, userId, token };
}

export function demoFetchAppConfig(): PublicAppConfig {
  return loadDemoDb().config;
}

export function demoFetchSession(token: string | null): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  return buildDemoBundle(db, userId, validToken);
}

export function demoLogin(phone: string, password: string): UserAccountBundle {
  if (!phone.trim() || !password) {
    throw new Error('Please enter your account number and password.');
  }
  const db = loadDemoDb();
  const normalized = normalizeAccountId(phone);
  const matched = Object.values(db.users).find((u) => u.phone === normalized);
  if (!matched || matched.password !== password) {
    throw new Error('Invalid account number or password.');
  }
  const token = randomId('demo_tok');
  db.sessions[token] = matched.id;
  saveDemoDb(db, 'login');
  return buildDemoBundle(db, matched.id, token);
}

export function demoRegister(payload: {
  phone: string;
  password: string;
  fullName?: string;
  referralCode?: string;
}): UserAccountBundle {
  const { phone, password, fullName, referralCode } = payload;
  if (!phone.trim() || phone.trim().length < 4 || !password || password.length < 4) {
    throw new Error('Please enter an account number (min 4 chars) and password (min 4 chars).');
  }

  const db = loadDemoDb();
  const normalized = normalizeAccountId(phone);
  const existing = Object.values(db.users).find((u) => u.phone === normalized);
  if (existing) {
    throw new Error('This account number is already registered. Please login.');
  }

  const userId = randomId('usr');
  const newCode = 'NXW' + Math.floor(10000 + Math.random() * 89999);
  const referrer = referralCode
    ? Object.values(db.users).find(
        (u) => u.referralCode.toUpperCase() === referralCode.trim().toUpperCase()
      )
    : undefined;

  const regBonus = db.config.registrationBonus || 150;
  const nowIso = new Date().toISOString();

  const newUser: StoredDemoUser = {
    id: userId,
    phone: normalized,
    fullName: fullName?.trim() || 'Nexas Member',
    referralCode: newCode,
    referredBy: referrer?.id,
    rechargeBalance: regBonus,
    withdrawalBalance: 0,
    withdrawPolicyV2: true,
    botBalance: 0,
    botCycleStartedAt: null,
    botCycleEndsAt: null,
    lastBotProfit: 0,
    totalBotProfit: 0,
    claimedRanks: [],
    invitedEarnings: 0,
    payoutMethod: 'bKash',
    payoutAccount: '',
    bankHolderName: '',
    bankName: 'bKash',
    bankAccountNumber: '',
    bankCardVerified: false,
    lastSalaryClaimDate: null,
    redeemedCodes: [],
    createdAt: nowIso,
    password,
  };

  db.users[userId] = newUser;
  db.products[userId] = [];
  db.transactions[userId] = [
    {
      id: randomId('txn_reg'),
      type: 'Registration Bonus',
      amount: regBonus,
      status: 'Completed',
      note: `Registration bonus ${regBonus} BDT (Main Wallet)`,
      createdAt: nowIso,
    },
  ];
  db.team[userId] = [];

  if (referrer) {
    db.team[referrer.id] = db.team[referrer.id] || [];
    db.team[referrer.id].unshift({
      id: 'tm_' + userId,
      phone: normalized,
      level: 1,
      joinedAt: nowIso,
      validVip: false,
      totalInvested: 0,
      commissionEarned: 0,
    });

    if (referrer.referredBy && db.users[referrer.referredBy]) {
      const l2Id = referrer.referredBy;
      db.team[l2Id] = db.team[l2Id] || [];
      db.team[l2Id].unshift({
        id: 'tm_l2_' + userId,
        phone: normalized,
        level: 2,
        joinedAt: nowIso,
        validVip: false,
        totalInvested: 0,
        commissionEarned: 0,
      });

      const l2User = db.users[l2Id];
      if (l2User.referredBy && db.users[l2User.referredBy]) {
        const l3Id = l2User.referredBy;
        db.team[l3Id] = db.team[l3Id] || [];
        db.team[l3Id].unshift({
          id: 'tm_l3_' + userId,
          phone: normalized,
          level: 3,
          joinedAt: nowIso,
          validVip: false,
          totalInvested: 0,
          commissionEarned: 0,
        });
      }
    }
  }

  const token = randomId('demo_tok');
  db.sessions[token] = userId;
  saveDemoDb(db, 'register');
  return buildDemoBundle(db, userId, token);
}

export function demoSubmitRecharge(
  token: string | null,
  payload: { amount: number; method: string; channel?: string; txId?: string; bonusPct?: number }
): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const numericAmount = Number(payload.amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 300) {
    throw new Error('Minimum recharge amount is 300 BDT.');
  }
  const cleanTxId = payload.txId?.trim();
  if (!cleanTxId || cleanTxId.length < 4) {
    throw new Error('Transaction ID (TrxID) is required.');
  }

  const bonus =
    payload.bonusPct && payload.bonusPct > 0
      ? Number(((numericAmount * payload.bonusPct) / 100).toFixed(2))
      : 0;
  const user = db.users[userId];
  const depId = randomId('dep');
  const createdAt = new Date().toISOString();

  db.deposits.unshift({
    id: depId,
    userId: user.id,
    userPhone: user.phone,
    userName: user.fullName,
    amount: numericAmount,
    bonusAmount: bonus,
    method: payload.method || 'bKash',
    channel: payload.channel || 'GOPAY-BK',
    txId: cleanTxId,
    status: 'Pending',
    createdAt,
  });

  db.transactions[userId].unshift({
    id: depId,
    type: 'Recharge',
    amount: numericAmount + bonus,
    method: payload.method || 'bKash',
    channel: payload.channel || 'GOPAY-BK',
    txId: cleanTxId,
    status: 'Processing',
    note: `${payload.method || 'bKash'} (${payload.channel || 'GOPAY-BK'}) Send Money · TrxID ${cleanTxId} (Pending Admin Review)`,
    createdAt,
  });

  saveDemoDb(db, 'new_deposit');
  return buildDemoBundle(db, userId, validToken);
}

export function demoSubmitWithdraw(
  token: string | null,
  payload: { amount: number; password: string; method?: 'bKash' | 'Nagad' }
): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  settleDemoBotIfDue(db, userId);
  const user = db.users[userId];

  if (!user.bankCardVerified || !user.bankAccountNumber?.trim()) {
    throw new Error('Please complete your bank card setup before withdrawing.');
  }

  const numericAmount = Number(payload.amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 200) {
    throw new Error('Minimum withdrawal amount is 200 BDT.');
  }
  const availableWithdraw = Number(user.withdrawalBalance || 0);
  if (numericAmount > availableWithdraw) {
    throw new Error(
      'Insufficient Withdraw Balance. Deposit balance cannot be withdrawn — only 24h Bot profit is added to Withdraw Balance.'
    );
  }
  if (!payload.password || user.password !== payload.password) {
    throw new Error('Incorrect account password.');
  }

  const chosenMethod: PayoutMethod =
    payload.method === 'bKash' || payload.method === 'Nagad'
      ? payload.method
      : user.payoutMethod || 'bKash';

  user.withdrawalBalance = Number((availableWithdraw - numericAmount).toFixed(2));
  user.rechargeBalance = Math.max(0, Number((user.rechargeBalance - numericAmount).toFixed(2)));
  const wdId = randomId('wd');
  const createdAt = new Date().toISOString();

  db.withdrawals.unshift({
    id: wdId,
    userId: user.id,
    userPhone: user.phone,
    userName: user.fullName,
    amount: numericAmount,
    method: chosenMethod,
    accountNumber: user.bankAccountNumber,
    bankHolderName: user.bankHolderName || user.fullName,
    bankName: chosenMethod,
    status: 'Processing',
    createdAt,
  });

  db.transactions[userId].unshift({
    id: wdId,
    type: 'Withdraw',
    amount: numericAmount,
    method: chosenMethod,
    accountRef: user.bankAccountNumber,
    status: 'Processing',
    note: `Withdrawal request to ${chosenMethod} (${user.bankAccountNumber})`,
    createdAt,
  });

  saveDemoDb(db, 'new_withdraw');
  return buildDemoBundle(db, userId, validToken);
}

export function demoTransferToBot(token: string | null, amount: number): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  settleDemoBotIfDue(db, userId);
  const user = db.users[userId];

  if (user.botBalance > 0 && user.botCycleEndsAt && Date.now() < new Date(user.botCycleEndsAt).getTime()) {
    throw new Error('A 24-hour Bot cycle is already active. Wait until it completes.');
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 1) {
    throw new Error('Please enter a valid transfer amount (minimum 1 BDT).');
  }
  if (numericAmount > user.rechargeBalance) {
    throw new Error('Insufficient Main Wallet balance.');
  }

  const cleanAmount = Number(numericAmount.toFixed(2));
  const startedMs = Date.now();
  const endsMs = startedMs + 24 * 3600 * 1000;

  user.rechargeBalance = Number((user.rechargeBalance - cleanAmount).toFixed(2));
  user.withdrawalBalance = Number(
    Math.min(Number(user.withdrawalBalance || 0), user.rechargeBalance).toFixed(2)
  );
  user.botBalance = cleanAmount;
  user.botCycleStartedAt = new Date(startedMs).toISOString();
  user.botCycleEndsAt = new Date(endsMs).toISOString();

  db.transactions[userId] = db.transactions[userId] || [];
  db.transactions[userId].unshift({
    id: randomId('txn_bot_tr'),
    type: 'Bot Transfer',
    amount: cleanAmount,
    status: 'Completed',
    note: `Transferred BDT ${cleanAmount.toLocaleString('en-US')} from Main Wallet to Bot Wallet (24h 2x cycle started)`,
    createdAt: user.botCycleStartedAt,
  });

  saveDemoDb(db, 'bot_transfer');
  return buildDemoBundle(db, userId, validToken);
}

export function demoSettleBotWallet(token: string | null): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const settled = settleDemoBotIfDue(db, userId);
  if (settled) {
    saveDemoDb(db, 'bot_settled');
  }
  return buildDemoBundle(db, userId, validToken);
}

export function demoClaimRankReward(token: string | null, rankId: string): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const rank = RANK_REWARD_TIERS.find((r) => r.id === rankId);
  if (!rank) {
    throw new Error('Rank tier not found.');
  }
  const user = db.users[userId];
  user.claimedRanks = Array.isArray(user.claimedRanks) ? user.claimedRanks : [];
  if (user.claimedRanks.includes(rank.id)) {
    throw new Error(`${rank.name} rank reward has already been claimed.`);
  }

  const team = db.team[userId] || [];
  const directCount = team.filter((m) => m.level === 1).length;
  const totalTeamCount = team.length;
  if (directCount < rank.directRequired || totalTeamCount < rank.teamRequired) {
    throw new Error(
      `${rank.name} requires ${rank.directRequired} direct and ${rank.teamRequired} total team members.`
    );
  }

  user.claimedRanks.push(rank.id);
  user.rechargeBalance = Number((user.rechargeBalance + rank.bonus).toFixed(2));
  db.transactions[userId] = db.transactions[userId] || [];
  db.transactions[userId].unshift({
    id: randomId('txn_rnk'),
    type: 'Rank Reward',
    amount: rank.bonus,
    status: 'Completed',
    note: `Rank ${rank.name} bonus claimed (+BDT ${rank.bonus.toLocaleString('en-US')})`,
    createdAt: new Date().toISOString(),
  });

  saveDemoDb(db, 'rank_claimed');
  return buildDemoBundle(db, userId, validToken);
}

export function demoSaveBankCard(
  token: string | null,
  payload: { bankHolderName: string; bankName: PayoutMethod; bankAccountNumber: string }
): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  if (!payload.bankName || !payload.bankAccountNumber?.trim()) {
    throw new Error('Please select bKash or Nagad and enter your account number.');
  }
  const user = db.users[userId];
  user.bankHolderName = payload.bankHolderName?.trim() || user.fullName || 'Nexas Member';
  user.bankName = payload.bankName;
  user.payoutMethod = payload.bankName;
  user.bankAccountNumber = payload.bankAccountNumber.trim();
  user.payoutAccount = payload.bankAccountNumber.trim();
  user.bankCardVerified = true;

  saveDemoDb(db, 'bank_card');
  return buildDemoBundle(db, userId, validToken);
}

export function demoBuyVipPlan(token: string | null, planId: string): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const catalog =
    Array.isArray(db.config.vipPlans) && db.config.vipPlans.length > 0
      ? db.config.vipPlans
      : VIP_PLANS;
  const plan = catalog.find((p) => p.id === planId);
  if (!plan) {
    throw new Error('VIP plan not found.');
  }
  const user = db.users[userId];
  if (user.rechargeBalance < plan.price) {
    throw new Error(`Insufficient Main Wallet balance. Required: ${plan.price.toLocaleString('en-US')} BDT.`);
  }

  user.rechargeBalance = Number((user.rechargeBalance - plan.price).toFixed(2));
  const nowIso = new Date().toISOString();

  db.products[userId].unshift({
    id: randomId('prd'),
    planId: plan.id,
    tier: plan.tier,
    modelName: plan.modelName,
    price: plan.price,
    dailyIncome: plan.dailyIncome,
    totalIncome: plan.totalIncome,
    validityDays: plan.validityDays,
    daysClaimed: 0,
    lastClaimedAt: nowIso,
    purchasedAt: nowIso,
    image: plan.image,
    status: 'Active',
  });

  db.transactions[userId].unshift({
    id: randomId('txn'),
    type: 'Investment',
    amount: plan.price,
    status: 'Completed',
    note: `${plan.tier} activated — ${plan.modelName}`,
    createdAt: nowIso,
  });

  saveDemoDb(db, 'buy_plan');
  return buildDemoBundle(db, userId, validToken);
}

export function demoClaimProductIncome(token: string | null, productId: string): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const products = db.products[userId] || [];
  const product = products.find((p) => p.id === productId);
  if (!product) {
    throw new Error('Product not found.');
  }
  if (product.status === 'Completed' || product.daysClaimed >= product.validityDays) {
    throw new Error(`This plan's ${product.validityDays}-day validity has completed.`);
  }

  const nowMs = Date.now();
  if (product.lastClaimedAt) {
    const lastMs = new Date(product.lastClaimedAt).getTime();
    const diffMs = nowMs - lastMs;
    if (Number.isFinite(lastMs) && diffMs < 24 * 3600 * 1000) {
      const remHours = Math.ceil((24 * 3600 * 1000 - diffMs) / 3600000);
      throw new Error(`24-hour cycle not completed. Please wait approximately ${remHours} hour(s).`);
    }
  }

  product.daysClaimed += 1;
  product.lastClaimedAt = new Date(nowMs).toISOString();
  if (product.daysClaimed >= product.validityDays) {
    product.status = 'Completed';
  }

  const user = db.users[userId];
  user.rechargeBalance = Number((user.rechargeBalance + product.dailyIncome).toFixed(2));

  db.transactions[userId].unshift({
    id: randomId('txn'),
    type: 'Daily Income',
    amount: product.dailyIncome,
    status: 'Completed',
    note: `${product.tier} Daily Income (Day ${product.daysClaimed}/${product.validityDays})`,
    createdAt: product.lastClaimedAt,
  });

  saveDemoDb(db, 'claim_income');
  return buildDemoBundle(db, userId, validToken);
}

export function demoClaimDailySalary(token: string | null): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const user = db.users[userId];
  const today = todayIsoDate();
  if (user.lastSalaryClaimDate === today) {
    throw new Error('Today’s daily salary has already been claimed.');
  }
  const validTeamCount = (db.team[userId] || []).filter((m) => m.validVip).length;
  const bonus = validTeamCount >= 10 ? 150 : validTeamCount >= 3 ? 50 : 15;
  user.lastSalaryClaimDate = today;
  user.rechargeBalance = Number((user.rechargeBalance + bonus).toFixed(2));

  db.transactions[userId].unshift({
    id: randomId('txn'),
    type: 'Daily Salary',
    amount: bonus,
    status: 'Completed',
    note: `Daily salary bonus (${validTeamCount} valid referrals)`,
    createdAt: new Date().toISOString(),
  });

  saveDemoDb(db, 'claim_salary');
  return buildDemoBundle(db, userId, validToken);
}

export function demoRedeemGiftCode(token: string | null, code: string): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const normalized = code.trim().toUpperCase();
  const gift = GIFT_CODE_CATALOG[normalized];
  if (!gift) {
    throw new Error('Invalid or expired gift code.');
  }
  const user = db.users[userId];
  if (user.redeemedCodes.includes(normalized)) {
    throw new Error('You have already redeemed this gift code.');
  }
  user.redeemedCodes.push(normalized);
  user.rechargeBalance = Number((user.rechargeBalance + gift.amount).toFixed(2));
  db.transactions[userId].unshift({
    id: randomId('txn'),
    type: 'Gift Code',
    amount: gift.amount,
    status: 'Completed',
    note: `Gift code ${normalized} redeemed`,
    createdAt: new Date().toISOString(),
  });

  saveDemoDb(db, 'redeem_gift');
  return buildDemoBundle(db, userId, validToken);
}

export function demoUpdateAccountDetails(
  token: string | null,
  payload: { fullName?: string; payoutMethod?: PayoutMethod; payoutAccount?: string; newPassword?: string }
): UserAccountBundle {
  const { db, userId, token: validToken } = requireDemoUser(token);
  const user = db.users[userId];
  if (payload.fullName?.trim()) user.fullName = payload.fullName.trim();
  if (payload.payoutMethod) {
    user.payoutMethod = payload.payoutMethod;
    user.bankName = payload.payoutMethod;
  }
  if (payload.payoutAccount?.trim()) {
    user.payoutAccount = payload.payoutAccount.trim();
    user.bankAccountNumber = payload.payoutAccount.trim();
    user.bankHolderName = user.bankHolderName || user.fullName;
    user.bankCardVerified = true;
  }
  if (payload.newPassword && payload.newPassword.trim().length >= 4) {
    user.password = payload.newPassword.trim();
  }

  saveDemoDb(db, 'account_details');
  return buildDemoBundle(db, userId, validToken);
}

export function demoAdminLogin(passcode: string): boolean {
  const clean = passcode.trim();
  if (clean === 'admin123' || clean.toUpperCase() === 'DEMO') {
    return true;
  }
  throw new Error('Invalid admin passcode.');
}

export function demoFetchAdminOverview(): AdminOverviewData {
  const db = loadDemoDb();
  let settledAny = false;
  for (const uid of Object.keys(db.users)) {
    if (settleDemoBotIfDue(db, uid)) settledAny = true;
  }
  if (settledAny) saveDemoDb(db, 'bot_settled');

  const allUsers = Object.values(db.users).map((u) => ({
    ...toPublicUser(u),
    productCount: u.botBalance > 0 ? 1 : 0,
  }));
  const totalActiveInvestors = allUsers.filter((u) => u.botBalance > 0).length;
  const totalConfirmedDeposits = db.deposits
    .filter((d) => d.status === 'Confirmed')
    .reduce((sum, d) => sum + d.amount + d.bonusAmount, 0);

  return {
    totalUsers: allUsers.length,
    totalActiveInvestors,
    totalConfirmedDeposits,
    pendingDepositCount: db.deposits.filter((d) => d.status === 'Pending').length,
    pendingWithdrawCount: db.withdrawals.filter((w) => w.status === 'Processing').length,
    users: allUsers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    deposits: db.deposits,
    withdrawals: db.withdrawals,
    config: db.config,
  };
}

export function demoAdminAdjustBalance(payload: {
  userId: string;
  walletType: 'main' | 'bot' | 'recharge' | 'withdrawal';
  action: 'add' | 'deduct';
  amount: number;
  reason?: string;
}): void {
  const db = loadDemoDb();
  const user = db.users[payload.userId];
  if (!user) throw new Error('User not found.');
  const num = Number(payload.amount);
  if (!Number.isFinite(num) || num <= 0) throw new Error('Please enter a valid amount.');

  if (payload.walletType === 'bot') {
    if (payload.action === 'deduct') {
      user.botBalance = Math.max(0, Number((user.botBalance - num).toFixed(2)));
      if (user.botBalance === 0) {
        user.botCycleStartedAt = null;
        user.botCycleEndsAt = null;
      }
    } else {
      user.botBalance = Number((user.botBalance + num).toFixed(2));
      if (!user.botCycleEndsAt) {
        const nowMs = Date.now();
        user.botCycleStartedAt = new Date(nowMs).toISOString();
        user.botCycleEndsAt = new Date(nowMs + 24 * 3600 * 1000).toISOString();
      }
    }
  } else if (payload.walletType === 'withdrawal') {
    if (payload.action === 'deduct') {
      user.withdrawalBalance = Math.max(0, Number(((user.withdrawalBalance || 0) - num).toFixed(2)));
      user.rechargeBalance = Math.max(0, Number((user.rechargeBalance - num).toFixed(2)));
    } else {
      user.withdrawalBalance = Number(((user.withdrawalBalance || 0) + num).toFixed(2));
      user.rechargeBalance = Number((user.rechargeBalance + num).toFixed(2));
    }
  } else {
    if (payload.action === 'deduct') {
      user.rechargeBalance = Math.max(0, Number((user.rechargeBalance - num).toFixed(2)));
      user.withdrawalBalance = Number(
        Math.min(Number(user.withdrawalBalance || 0), user.rechargeBalance).toFixed(2)
      );
    } else {
      user.rechargeBalance = Number((user.rechargeBalance + num).toFixed(2));
    }
  }

  db.transactions[user.id] = db.transactions[user.id] || [];
  db.transactions[user.id].unshift({
    id: randomId('txn_adm'),
    type: payload.action === 'deduct' ? 'Withdraw' : 'Recharge',
    amount: num,
    status: 'Completed',
    note:
      payload.reason?.trim() ||
      `Admin ${payload.action === 'deduct' ? 'deducted' : 'added'} ${
        payload.walletType === 'bot'
          ? 'Bot Wallet'
          : payload.walletType === 'withdrawal'
          ? 'Withdraw Balance'
          : 'Main Wallet'
      } balance`,
    createdAt: new Date().toISOString(),
  });
  saveDemoDb(db, 'admin_balance');
}

export function demoAdminConfirmDeposit(id: string): void {
  const db = loadDemoDb();
  const dep = db.deposits.find((d) => d.id === id);
  if (!dep) throw new Error('Deposit not found.');
  if (dep.status !== 'Pending') throw new Error('Deposit already processed.');
  dep.status = 'Confirmed';
  const user = db.users[dep.userId];
  if (user) {
    const total = Number((dep.amount + dep.bonusAmount).toFixed(2));
    user.rechargeBalance = Number((user.rechargeBalance + total).toFixed(2));
    const txn = (db.transactions[user.id] || []).find((t) => t.id === dep.id);
    if (txn) {
      txn.status = 'Completed';
      txn.note = `Confirmed ${dep.method} (${dep.channel}) · TrxID ${dep.txId} (Main Wallet)`;
    }

    // Referral Commissions: 10%, 5%, 2%
    const rates = [0.10, 0.05, 0.02];
    const nowIso = new Date().toISOString();
    let currentRefId = user.referredBy;
    for (let lvl = 0; lvl < 3 && currentRefId; lvl++) {
      const upline = db.users[currentRefId];
      if (!upline) break;
      const commission = Number((dep.amount * rates[lvl]).toFixed(2));
      upline.rechargeBalance = Number((upline.rechargeBalance + commission).toFixed(2));
      upline.invitedEarnings = Number((upline.invitedEarnings + commission).toFixed(2));
      const teamList = db.team[upline.id] || [];
      const memberEntry = teamList.find((m) => m.phone === user.phone);
      if (memberEntry) {
        memberEntry.validVip = true;
        memberEntry.totalInvested = Number((memberEntry.totalInvested + dep.amount).toFixed(2));
        memberEntry.commissionEarned = Number((memberEntry.commissionEarned + commission).toFixed(2));
      }
      db.transactions[upline.id] = db.transactions[upline.id] || [];
      db.transactions[upline.id].unshift({
        id: randomId('txn_ref'),
        type: 'Referral Bonus',
        amount: commission,
        status: 'Completed',
        note: `Level ${lvl + 1} commission (${rates[lvl] * 100}%) · ${maskPhone(user.phone)}`,
        createdAt: nowIso,
      });
      currentRefId = upline.referredBy;
    }
  }
  saveDemoDb(db, 'deposit_confirmed');
}

export function demoAdminRejectDeposit(id: string): void {
  const db = loadDemoDb();
  const dep = db.deposits.find((d) => d.id === id);
  if (!dep) throw new Error('Deposit not found.');
  if (dep.status !== 'Pending') throw new Error('Deposit already processed.');
  dep.status = 'Rejected';
  const txn = (db.transactions[dep.userId] || []).find((t) => t.id === dep.id);
  if (txn) {
    txn.status = 'Rejected';
    txn.note = `Rejected ${dep.method} (${dep.channel}) · TrxID ${dep.txId}`;
  }
  saveDemoDb(db, 'deposit_rejected');
}

export function demoAdminApproveWithdraw(id: string): void {
  const db = loadDemoDb();
  const wd = db.withdrawals.find((w) => w.id === id);
  if (!wd) throw new Error('Withdrawal not found.');
  wd.status = 'Approved';
  const txn = (db.transactions[wd.userId] || []).find((t) => t.id === wd.id);
  if (txn) txn.status = 'Completed';
  saveDemoDb(db, 'withdraw_approved');
}

export function demoAdminRejectWithdraw(id: string): void {
  const db = loadDemoDb();
  const wd = db.withdrawals.find((w) => w.id === id);
  if (!wd) throw new Error('Withdrawal not found.');
  if (wd.status !== 'Processing') throw new Error('Already processed.');
  wd.status = 'Rejected';
  const user = db.users[wd.userId];
  if (user) {
    user.withdrawalBalance = Number(((user.withdrawalBalance || 0) + wd.amount).toFixed(2));
    user.rechargeBalance = Number((user.rechargeBalance + wd.amount).toFixed(2));
  }
  const txn = (db.transactions[wd.userId] || []).find((t) => t.id === wd.id);
  if (txn) {
    txn.status = 'Rejected';
    txn.note = `Withdrawal rejected & refunded to Withdraw Balance (${wd.method})`;
  }
  saveDemoDb(db, 'withdraw_rejected');
}

export function demoAdminSavePlans(vipPlans: VipPlan[]): PublicAppConfig {
  const db = loadDemoDb();
  db.config.vipPlans = vipPlans.map((p) => ({
    ...p,
    price: Number(Math.max(1, Number(p.price)).toFixed(2)),
    dailyIncome: Number(Math.max(1, Number(p.dailyIncome)).toFixed(2)),
    validityDays: Math.min(365, Math.max(1, Math.round(Number(p.validityDays)))),
    totalIncome: Number(Math.max(1, Number(p.totalIncome)).toFixed(2)),
  }));
  saveDemoDb(db, 'plans_updated');
  return db.config;
}

export function demoAdminSaveSettings(patch: Partial<PublicAppConfig>): PublicAppConfig {
  const db = loadDemoDb();
  if (typeof patch.siteName === 'string' && patch.siteName.trim()) {
    db.config.siteName = patch.siteName.trim().slice(0, 60);
  }
  if (typeof patch.logoUrl === 'string') {
    db.config.logoUrl = patch.logoUrl.trim().slice(0, 500);
  }
  if (Array.isArray(patch.heroBanners)) {
    db.config.heroBanners = patch.heroBanners.slice(0, 10).map((b: HeroBanner, i: number) => ({
      id: String(b.id || `banner_${i + 1}`).slice(0, 64),
      title: String(b.title || '').slice(0, 160),
      subtitle: String(b.subtitle || '').slice(0, 200),
      imageUrl: String(b.imageUrl || '').slice(0, 500),
    }));
  }
  if (typeof patch.telegramGroupUrl === 'string' && patch.telegramGroupUrl.trim()) {
    db.config.telegramGroupUrl = patch.telegramGroupUrl.trim();
  }
  if (typeof patch.supportUrl === 'string' && patch.supportUrl.trim()) {
    db.config.supportUrl = patch.supportUrl.trim();
  }
  if (typeof patch.welcomeNotice === 'string') {
    db.config.welcomeNotice = patch.welcomeNotice.trim();
  }
  if (typeof patch.registrationBonus === 'number' && patch.registrationBonus >= 0) {
    db.config.registrationBonus = patch.registrationBonus;
  }
  if (Array.isArray(patch.paymentNumbers)) {
    db.config.paymentNumbers = patch.paymentNumbers.slice(0, 20);
  }
  saveDemoDb(db, 'settings_updated');
  return db.config;
}

export function demoAdminAddPaymentNumber(payload: {
  method: 'bKash' | 'Nagad';
  channelLabel: string;
  number: string;
  typeLabel?: string;
}): PublicAppConfig {
  const db = loadDemoDb();
  const entry: PaymentNumberEntry = {
    id: randomId('pn'),
    method: payload.method,
    channelLabel: payload.channelLabel.trim(),
    number: payload.number.trim(),
    typeLabel: payload.typeLabel?.trim() || 'Personal (Send Money)',
  };
  db.config.paymentNumbers.unshift(entry);
  saveDemoDb(db, 'payment_numbers_updated');
  return db.config;
}

export function demoAdminDeletePaymentNumber(id: string): PublicAppConfig {
  const db = loadDemoDb();
  db.config.paymentNumbers = db.config.paymentNumbers.filter((p) => p.id !== id);
  saveDemoDb(db, 'payment_numbers_updated');
  return db.config;
}

export function demoFetchLiveFeed(): LiveFeedItem[] {
  const db = loadDemoDb();
  const feed: LiveFeedItem[] = [];
  for (const [uid, list] of Object.entries(db.transactions)) {
    const user = db.users[uid];
    const userMasked = maskPhone(user?.phone || '+8801700000000');
    for (const txn of list || []) {
      if (txn.status === 'Rejected') continue;
      if (txn.type === 'Recharge') {
        feed.push({
          id: txn.id,
          userMasked,
          type: 'Deposit',
          amount: txn.amount,
          detail: `${txn.method || 'bKash'} Deposit`,
          createdAt: txn.createdAt,
        });
      } else if (txn.type === 'Withdraw') {
        feed.push({
          id: txn.id,
          userMasked,
          type: 'Withdraw',
          amount: txn.amount,
          detail: `${txn.method || 'Nagad'} Withdraw`,
          createdAt: txn.createdAt,
        });
      } else if (txn.type === 'Referral Bonus') {
        feed.push({
          id: txn.id,
          userMasked,
          type: 'Commission',
          amount: txn.amount,
          detail: 'Referral Commission',
          createdAt: txn.createdAt,
        });
      } else if (txn.type === 'Bot Profit') {
        feed.push({
          id: txn.id,
          userMasked,
          type: 'Bot Profit',
          amount: txn.amount,
          detail: '24h Bot 2x Payout',
          createdAt: txn.createdAt,
        });
      }
    }
  }
  feed.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const baselineFeed: LiveFeedItem[] = [
    { id: 'lf_1', userMasked: '+88017****482', type: 'Bot Profit', amount: 2000, detail: '24h Bot 2x Payout', createdAt: new Date(Date.now() - 2 * 60000).toISOString() },
    { id: 'lf_2', userMasked: '+88019****115', type: 'Deposit', amount: 1500, detail: 'bKash Deposit', createdAt: new Date(Date.now() - 4 * 60000).toISOString() },
    { id: 'lf_3', userMasked: '+88018****903', type: 'Commission', amount: 300, detail: 'Level 1 Commission (10%)', createdAt: new Date(Date.now() - 6 * 60000).toISOString() },
    { id: 'lf_4', userMasked: '+88016****774', type: 'Withdraw', amount: 1200, detail: 'Nagad Withdraw', createdAt: new Date(Date.now() - 9 * 60000).toISOString() },
    { id: 'lf_5', userMasked: '+88013****629', type: 'Deposit', amount: 3500, detail: 'Nagad Deposit', createdAt: new Date(Date.now() - 12 * 60000).toISOString() },
    { id: 'lf_6', userMasked: '+88017****341', type: 'Commission', amount: 175, detail: 'Level 2 Commission (5%)', createdAt: new Date(Date.now() - 15 * 60000).toISOString() },
    { id: 'lf_7', userMasked: '+88019****809', type: 'Withdraw', amount: 2400, detail: 'bKash Withdraw', createdAt: new Date(Date.now() - 18 * 60000).toISOString() },
    { id: 'lf_8', userMasked: '+88018****552', type: 'Bot Profit', amount: 1000, detail: '24h Bot 2x Payout', createdAt: new Date(Date.now() - 22 * 60000).toISOString() },
  ];

  return [...feed.slice(0, 24), ...baselineFeed].slice(0, 24);
}
