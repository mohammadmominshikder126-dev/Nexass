import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createDefaultPublicConfig, GIFT_CODE_CATALOG, RANK_REWARD_TIERS, VIP_PLANS } from './src/data/plans.ts';
import type {
  AdminDepositRequest,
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
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'nexasworld-db.json');
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'admin123';

interface StoredUser extends UserProfile {
  passwordHash: string;
  withdrawPolicyV2?: boolean;
}

interface DatabaseSchema {
  users: Record<string, StoredUser>;
  sessions: Record<string, string>; // token -> userId
  products: Record<string, UserProduct[]>; // userId -> products
  transactions: Record<string, TransactionRecord[]>; // userId -> transactions
  team: Record<string, TeamMember[]>; // userId -> team members
  deposits: AdminDepositRequest[];
  withdrawals: AdminWithdrawRequest[];
  config: PublicAppConfig;
}

function hashPassword(pw: string): string {
  return crypto.createHash('sha256').update(pw).digest('hex');
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizePhone(input: string): string {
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

function createSeedDatabase(): DatabaseSchema {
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

function loadDatabase(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const seeded = createSeedDatabase();
      const users: Record<string, StoredUser> = {};
      for (const [id, u] of Object.entries(parsed.users || seeded.users)) {
        if (id === 'usr_demo_83100') continue;
        const legacyUnfolded = u.botBalance === undefined && (u.withdrawalBalance || 0) > 0;
        const mainBal = legacyUnfolded
          ? Number(((u.rechargeBalance || 0) + (u.withdrawalBalance || 0)).toFixed(2))
          : Number((u.rechargeBalance || 0).toFixed(2));
        const totalBotProfit = Number((u.totalBotProfit ?? 0).toFixed(2));
        const migratedWithdrawBal = u.withdrawPolicyV2
          ? Number(Math.max(0, Math.min(mainBal, u.withdrawalBalance ?? 0)).toFixed(2))
          : Number(Math.min(mainBal, totalBotProfit).toFixed(2));
        users[id] = {
          ...u,
          fullName: u.fullName === 'Nexas সদস্য' ? 'Nexas Member' : u.fullName,
          rechargeBalance: mainBal,
          withdrawalBalance: migratedWithdrawBal,
          withdrawPolicyV2: true,
          botBalance: Number((u.botBalance ?? 0).toFixed(2)),
          botCycleStartedAt: u.botCycleStartedAt ?? null,
          botCycleEndsAt: u.botCycleEndsAt ?? null,
          lastBotProfit: Number((u.lastBotProfit ?? 0).toFixed(2)),
          totalBotProfit,
          claimedRanks: Array.isArray(u.claimedRanks) ? u.claimedRanks : [],
          bankHolderName: u.bankHolderName ?? u.fullName ?? '',
          bankName: u.bankName ?? u.payoutMethod ?? 'bKash',
          bankAccountNumber: u.bankAccountNumber ?? u.payoutAccount ?? '',
          bankCardVerified: u.bankCardVerified ?? Boolean(u.payoutAccount),
        };
      }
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
        welcomeNotice:
          !rawCfg.welcomeNotice || /[\u0980-\u09FF]/.test(rawCfg.welcomeNotice)
            ? defaults.welcomeNotice
            : rawCfg.welcomeNotice,
      };
      if (Array.isArray(cfg.paymentNumbers)) {
        cfg.paymentNumbers = cfg.paymentNumbers
          .filter((pn) => String(pn.method) !== 'USDT')
          .map((pn) => {
            const cleanType = /[\u0980-\u09FF]/.test(pn.typeLabel || '')
              ? 'Personal (Send Money)'
              : pn.typeLabel;
            if (
              (pn.id === 'pn_bk_1' && pn.number === '01580607823') ||
              (pn.id === 'pn_ng_1' && pn.number === '01844201938')
            ) {
              return { ...pn, number: '01964115795', typeLabel: cleanType };
            }
            return { ...pn, typeLabel: cleanType };
          });
      }
      if (!Array.isArray(cfg.vipPlans) || cfg.vipPlans.length === 0) {
        cfg.vipPlans = VIP_PLANS.map((p) => ({ ...p }));
      } else {
        cfg.vipPlans = cfg.vipPlans.map((p) =>
          p.id === 'vip-1' && p.price === 500 && p.dailyIncome === 10
            ? { ...p, price: 300, dailyIncome: 80, totalIncome: 2400 }
            : p
        );
      }
      const sessions = { ...(parsed.sessions || seeded.sessions) };
      const products = { ...(parsed.products || seeded.products) };
      const transactions = { ...(parsed.transactions || seeded.transactions) };
      const team = { ...(parsed.team || seeded.team) };
      delete sessions['demo_session_token'];
      delete products['usr_demo_83100'];
      delete transactions['usr_demo_83100'];
      delete team['usr_demo_83100'];
      return {
        users,
        sessions,
        products,
        transactions,
        team,
        deposits: parsed.deposits || [],
        withdrawals: parsed.withdrawals || [],
        config: cfg,
      };
    }
  } catch (err) {
    console.error('Failed to read DB file, resetting seed:', err);
  }
  const seeded = createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

function saveDatabase(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

const db = loadDatabase();

const sseClients = new Set<express.Response>();

function broadcastSync(reason: string): void {
  const payload = JSON.stringify({ reason, ts: Date.now() });
  for (const res of sseClients) {
    try {
      res.write(`event: sync\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function toPublicUser(user: StoredUser): UserProfile {
  const { passwordHash: _, withdrawPolicyV2: __, ...rest } = user;
  return rest;
}

function settleBotIfDue(userId: string): boolean {
  const user = db.users[userId];
  if (!user) return false;
  if (!user.botBalance || user.botBalance <= 0 || !user.botCycleEndsAt) {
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
    id: 'txn_bot_' + crypto.randomBytes(5).toString('hex'),
    type: 'Bot Profit',
    amount: payout,
    status: 'Completed',
    note: `24h Bot cycle completed: BDT ${principal.toLocaleString('en-US')} doubled to BDT ${payout.toLocaleString('en-US')} (+BDT ${profit.toLocaleString('en-US')} profit added to Withdraw Balance)`,
    createdAt: new Date().toISOString(),
  });
  return true;
}

function buildBundle(userId: string, token: string): UserAccountBundle {
  const settled = settleBotIfDue(userId);
  if (settled) {
    saveDatabase(db);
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

function getAuthenticatedUserId(req: express.Request): { userId: string; token: string } | null {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return null;
  }
  const userId = db.sessions[token];
  if (!userId || !db.users[userId]) {
    return null;
  }
  return { userId, token };
}

function verifyAdminRequest(req: express.Request): boolean {
  const key = req.headers['x-admin-key'];
  return typeof key === 'string' && key === ADMIN_PASSCODE;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/config', (_req, res) => {
    res.json(db.config);
  });

  app.get('/api/public/live-feed', (_req, res) => {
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

    const combined = [...feed.slice(0, 24), ...baselineFeed].slice(0, 24);
    res.json({ items: combined });
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/me', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/auth/login', (req, res) => {
    const { phone, password } = req.body as { phone?: string; password?: string };
    if (!phone?.trim() || !password) {
      res.status(400).json({ error: 'Please enter your account number and password.' });
      return;
    }
    const normalized = normalizePhone(phone);
    const matched = Object.values(db.users).find((u) => u.phone === normalized);
    if (!matched || matched.passwordHash !== hashPassword(password)) {
      res.status(401).json({ error: 'Invalid account number or password.' });
      return;
    }
    const token = 'tok_' + crypto.randomBytes(16).toString('hex');
    db.sessions[token] = matched.id;
    saveDatabase(db);
    res.json(buildBundle(matched.id, token));
  });

  app.post('/api/auth/register', (req, res) => {
    const { phone, password, fullName, referralCode } = req.body as {
      phone?: string;
      password?: string;
      fullName?: string;
      referralCode?: string;
    };
    if (!phone?.trim() || phone.trim().length < 4 || !password || password.length < 4) {
      res.status(400).json({ error: 'Please enter an account number (min 4 chars) and password (min 4 chars).' });
      return;
    }
    const normalized = normalizePhone(phone);
    const existing = Object.values(db.users).find((u) => u.phone === normalized);
    if (existing) {
      res.status(409).json({ error: 'This account number is already registered. Please login.' });
      return;
    }

    const userId = 'usr_' + crypto.randomBytes(6).toString('hex');
    const newCode = 'NXW' + Math.floor(10000 + Math.random() * 89999);
    const referrer = referralCode
      ? Object.values(db.users).find(
          (u) => u.referralCode.toUpperCase() === referralCode.trim().toUpperCase()
        )
      : undefined;

    const regBonus = db.config.registrationBonus || 150;

    const newUser: StoredUser = {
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
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    db.users[userId] = newUser;
    db.products[userId] = [];
    db.transactions[userId] = [
      {
        id: 'txn_reg_' + crypto.randomBytes(4).toString('hex'),
        type: 'Registration Bonus',
        amount: regBonus,
        status: 'Completed',
        note: `Registration bonus ${regBonus} BDT`,
        createdAt: newUser.createdAt,
      },
    ];
    db.team[userId] = [];

    if (referrer) {
      db.team[referrer.id] = db.team[referrer.id] || [];
      db.team[referrer.id].unshift({
        id: 'tm_' + userId,
        phone: normalized,
        level: 1,
        joinedAt: newUser.createdAt,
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
          joinedAt: newUser.createdAt,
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
            joinedAt: newUser.createdAt,
            validVip: false,
            totalInvested: 0,
            commissionEarned: 0,
          });
        }
      }
    }

    const token = 'tok_' + crypto.randomBytes(16).toString('hex');
    db.sessions[token] = userId;
    saveDatabase(db);
    broadcastSync('register');
    res.json(buildBundle(userId, token));
  });

  app.post('/api/auth/google', (req, res) => {
    const { uid, email, displayName, referralCode } = req.body as {
      uid?: string;
      email?: string;
      displayName?: string;
      referralCode?: string;
    };
    const cleanUid = uid?.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
    if (!cleanUid || cleanUid.length < 4) {
      res.status(400).json({ error: 'Valid Google account information was not found.' });
      return;
    }

    let existingUser = db.users[cleanUid];
    if (!existingUser) {
      const regBonus = db.config.registrationBonus || 150;
      const newCode = 'NXW' + cleanUid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
      const referrer = referralCode
        ? Object.values(db.users).find(
            (u) => u.referralCode.toUpperCase() === referralCode.trim().toUpperCase()
          )
        : undefined;
      const safePhone = (email || `usr_${cleanUid.slice(0, 10)}`).trim().slice(0, 32);

      existingUser = {
        id: cleanUid,
        phone: safePhone,
        fullName: displayName?.trim().slice(0, 100) || email?.split('@')[0] || 'Nexas Member',
        referralCode:
          newCode.length >= 4 ? newCode : `NXW${Math.floor(10000 + Math.random() * 89999)}`,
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
        createdAt: new Date().toISOString(),
        passwordHash: hashPassword('123456'),
      };

      db.users[cleanUid] = existingUser;
      db.products[cleanUid] = [];
      db.transactions[cleanUid] = [
        {
          id: 'txn_reg_' + crypto.randomBytes(4).toString('hex'),
          type: 'Registration Bonus',
          amount: regBonus,
          status: 'Completed',
          note: `Google registration bonus ${regBonus} BDT`,
          createdAt: existingUser.createdAt,
        },
      ];
      db.team[cleanUid] = [];

      if (referrer) {
        db.team[referrer.id] = db.team[referrer.id] || [];
        db.team[referrer.id].unshift({
          id: 'tm_' + cleanUid,
          phone: safePhone,
          level: 1,
          joinedAt: existingUser.createdAt,
          validVip: false,
          totalInvested: 0,
          commissionEarned: 0,
        });
      }
    }

    const token = 'tok_' + crypto.randomBytes(16).toString('hex');
    db.sessions[token] = existingUser.id;
    saveDatabase(db);
    broadcastSync('google_auth');
    res.json(buildBundle(existingUser.id, token));
  });

  app.post('/api/recharge', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { amount, method, channel, txId, bonusPct } = req.body as {
      amount?: number;
      method?: string;
      channel?: string;
      txId?: string;
      bonusPct?: number;
    };
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 300) {
      res.status(400).json({ error: 'Minimum recharge amount is 300 BDT.' });
      return;
    }
    const cleanTxId = txId?.trim();
    if (!cleanTxId || cleanTxId.length < 4) {
      res.status(400).json({ error: 'Transaction ID (TrxID) is required.' });
      return;
    }

    const bonus = bonusPct && bonusPct > 0 ? Number(((numericAmount * bonusPct) / 100).toFixed(2)) : 0;
    const user = db.users[auth.userId];
    const depId = 'dep_' + crypto.randomBytes(6).toString('hex');

    const depositReq: AdminDepositRequest = {
      id: depId,
      userId: user.id,
      userPhone: user.phone,
      userName: user.fullName,
      amount: numericAmount,
      bonusAmount: bonus,
      method: method || 'bKash',
      channel: channel || 'GOPAY-BK',
      txId: cleanTxId,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    db.deposits.unshift(depositReq);

    const txn: TransactionRecord = {
      id: depId,
      type: 'Recharge',
      amount: numericAmount + bonus,
      method: depositReq.method,
      channel: depositReq.channel,
      txId: cleanTxId,
      status: 'Processing',
      note: `${depositReq.method} (${depositReq.channel}) Send Money · TrxID ${cleanTxId} (Pending Admin Review)`,
      createdAt: depositReq.createdAt,
    };
    db.transactions[auth.userId].unshift(txn);
    saveDatabase(db);
    broadcastSync('new_deposit');
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/withdraw', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    settleBotIfDue(auth.userId);
    const user = db.users[auth.userId];

    if (!user.bankCardVerified || !user.bankAccountNumber?.trim()) {
      res.status(400).json({
        error: 'Please complete your bank card setup before withdrawing.',
      });
      return;
    }

    const { amount, password, method } = req.body as {
      amount?: number;
      password?: string;
      method?: 'bKash' | 'Nagad';
    };
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 200) {
      res.status(400).json({ error: 'Minimum withdrawal amount is 200 BDT.' });
      return;
    }
    const availableWithdraw = Number(user.withdrawalBalance || 0);
    if (numericAmount > availableWithdraw) {
      res.status(400).json({
        error:
          'Insufficient Withdraw Balance. Deposit balance cannot be withdrawn — only 24h Bot profit is added to Withdraw Balance.',
      });
      return;
    }
    if (!password || user.passwordHash !== hashPassword(password)) {
      res.status(403).json({ error: 'Incorrect account password.' });
      return;
    }

    const chosenMethod: PayoutMethod =
      method === 'bKash' || method === 'Nagad' ? method : user.payoutMethod || 'bKash';

    user.withdrawalBalance = Number((availableWithdraw - numericAmount).toFixed(2));
    user.rechargeBalance = Math.max(0, Number((user.rechargeBalance - numericAmount).toFixed(2)));
    const wdId = 'wd_' + crypto.randomBytes(6).toString('hex');
    const createdAt = new Date().toISOString();

    const withdrawReq: AdminWithdrawRequest = {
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
    };
    db.withdrawals.unshift(withdrawReq);

    const txn: TransactionRecord = {
      id: wdId,
      type: 'Withdraw',
      amount: numericAmount,
      method: chosenMethod,
      accountRef: user.bankAccountNumber,
      status: 'Processing',
      note: `Withdrawal request to ${chosenMethod} (${user.bankAccountNumber})`,
      createdAt,
    };
    db.transactions[auth.userId].unshift(txn);
    saveDatabase(db);
    broadcastSync('new_withdraw');
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/bot/transfer', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    settleBotIfDue(auth.userId);
    const user = db.users[auth.userId];
    if (user.botBalance > 0 && user.botCycleEndsAt && Date.now() < new Date(user.botCycleEndsAt).getTime()) {
      res.status(400).json({
        error: 'A 24-hour Bot cycle is already active. Wait until it completes.',
      });
      return;
    }

    const { amount } = req.body as { amount?: number };
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 1) {
      res.status(400).json({ error: 'Please enter a valid transfer amount (minimum 1 BDT).' });
      return;
    }
    if (numericAmount > user.rechargeBalance) {
      res.status(400).json({ error: 'Insufficient Main Wallet balance.' });
      return;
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

    db.transactions[auth.userId] = db.transactions[auth.userId] || [];
    db.transactions[auth.userId].unshift({
      id: 'txn_bot_tr_' + crypto.randomBytes(5).toString('hex'),
      type: 'Bot Transfer',
      amount: cleanAmount,
      status: 'Completed',
      note: `Transferred BDT ${cleanAmount.toLocaleString('en-US')} from Main Wallet to Bot Wallet (24h 2x cycle started)`,
      createdAt: user.botCycleStartedAt,
    });

    saveDatabase(db);
    broadcastSync('bot_transfer');
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/bot/settle', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const settled = settleBotIfDue(auth.userId);
    if (settled) {
      saveDatabase(db);
      broadcastSync('bot_settled');
    }
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/ranks/claim', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { rankId } = req.body as { rankId?: string };
    const rank = RANK_REWARD_TIERS.find((r) => r.id === rankId);
    if (!rank) {
      res.status(404).json({ error: 'Rank tier not found.' });
      return;
    }
    const user = db.users[auth.userId];
    user.claimedRanks = Array.isArray(user.claimedRanks) ? user.claimedRanks : [];
    if (user.claimedRanks.includes(rank.id)) {
      res.status(400).json({ error: `${rank.name} rank reward has already been claimed.` });
      return;
    }

    const team = db.team[auth.userId] || [];
    const directCount = team.filter((m) => m.level === 1).length;
    const totalTeamCount = team.length;
    if (directCount < rank.directRequired || totalTeamCount < rank.teamRequired) {
      res.status(400).json({
        error: `${rank.name} requires ${rank.directRequired} direct and ${rank.teamRequired} total team members.`,
      });
      return;
    }

    user.claimedRanks.push(rank.id);
    user.rechargeBalance = Number((user.rechargeBalance + rank.bonus).toFixed(2));
    db.transactions[auth.userId] = db.transactions[auth.userId] || [];
    db.transactions[auth.userId].unshift({
      id: 'txn_rnk_' + crypto.randomBytes(5).toString('hex'),
      type: 'Rank Reward',
      amount: rank.bonus,
      status: 'Completed',
      note: `Rank ${rank.name} bonus claimed (+BDT ${rank.bonus.toLocaleString('en-US')})`,
      createdAt: new Date().toISOString(),
    });

    saveDatabase(db);
    broadcastSync('rank_claimed');
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.put('/api/account/bank-card', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { bankHolderName, bankName, bankAccountNumber } = req.body as {
      bankHolderName?: string;
      bankName?: PayoutMethod;
      bankAccountNumber?: string;
    };
    if (!bankName || !bankAccountNumber?.trim()) {
      res.status(400).json({ error: 'Please select bKash or Nagad and enter your account number.' });
      return;
    }
    const user = db.users[auth.userId];
    user.bankHolderName = bankHolderName?.trim() || user.fullName || 'Nexas Member';
    user.bankName = bankName;
    user.payoutMethod = bankName;
    user.bankAccountNumber = bankAccountNumber.trim();
    user.payoutAccount = bankAccountNumber.trim();
    user.bankCardVerified = true;
    saveDatabase(db);
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/products/buy', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { planId } = req.body as { planId?: string };
    const catalog =
      Array.isArray(db.config.vipPlans) && db.config.vipPlans.length > 0
        ? db.config.vipPlans
        : VIP_PLANS;
    const plan = catalog.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'VIP plan not found.' });
      return;
    }
    const user = db.users[auth.userId];
    if (user.rechargeBalance < plan.price) {
      res.status(400).json({
        error: `Insufficient recharge balance. Required: ${plan.price.toLocaleString('en-US')} BDT.`,
      });
      return;
    }

    user.rechargeBalance = Number((user.rechargeBalance - plan.price).toFixed(2));
    const nowIso = new Date().toISOString();
    const purchased: UserProduct = {
      id: 'prd_' + crypto.randomBytes(6).toString('hex'),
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
    };
    db.products[auth.userId].unshift(purchased);

    db.transactions[auth.userId].unshift({
      id: 'txn_' + crypto.randomBytes(6).toString('hex'),
      type: 'Investment',
      amount: plan.price,
      status: 'Completed',
      note: `${plan.tier} activated — ${plan.modelName}`,
      createdAt: nowIso,
    });

    // Referral commissions: 10%, 5%, 2%
    const rates = [0.10, 0.05, 0.02];
    let currentRefId = user.referredBy;
    for (let lvl = 0; lvl < 3 && currentRefId; lvl++) {
      const upline = db.users[currentRefId];
      if (!upline) break;
      const commission = Number((plan.price * rates[lvl]).toFixed(2));
      upline.rechargeBalance = Number((upline.rechargeBalance + commission).toFixed(2));
      upline.invitedEarnings = Number((upline.invitedEarnings + commission).toFixed(2));
      const teamList = db.team[upline.id] || [];
      const memberEntry = teamList.find((m) => m.phone === user.phone);
      if (memberEntry) {
        memberEntry.validVip = true;
        memberEntry.totalInvested += plan.price;
        memberEntry.commissionEarned = Number((memberEntry.commissionEarned + commission).toFixed(2));
      }
      db.transactions[upline.id] = db.transactions[upline.id] || [];
      db.transactions[upline.id].unshift({
        id: 'txn_' + crypto.randomBytes(6).toString('hex'),
        type: 'Referral Bonus',
        amount: commission,
        status: 'Completed',
        note: `Level ${lvl + 1} commission (${rates[lvl] * 100}%) · ${maskPhone(user.phone)}`,
        createdAt: nowIso,
      });
      currentRefId = upline.referredBy;
    }

    saveDatabase(db);
    broadcastSync('buy_plan');
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/products/claim', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { productId } = req.body as { productId?: string };
    const products = db.products[auth.userId] || [];
    const product = products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (product.status === 'Completed' || product.daysClaimed >= product.validityDays) {
      res.status(400).json({ error: `This plan's ${product.validityDays}-day validity has completed.` });
      return;
    }

    const nowMs = Date.now();
    if (product.lastClaimedAt) {
      const lastMs = new Date(product.lastClaimedAt).getTime();
      const diffMs = nowMs - lastMs;
      if (Number.isFinite(lastMs) && diffMs < 24 * 3600 * 1000) {
        const remHours = Math.ceil((24 * 3600 * 1000 - diffMs) / 3600000);
        res.status(400).json({
          error: `24-hour cycle not completed. Please wait approximately ${remHours} hour(s).`,
        });
        return;
      }
    }

    product.daysClaimed += 1;
    product.lastClaimedAt = new Date(nowMs).toISOString();
    if (product.daysClaimed >= product.validityDays) {
      product.status = 'Completed';
    }

    const user = db.users[auth.userId];
    user.rechargeBalance = Number((user.rechargeBalance + product.dailyIncome).toFixed(2));

    db.transactions[auth.userId].unshift({
      id: 'txn_' + crypto.randomBytes(6).toString('hex'),
      type: 'Daily Income',
      amount: product.dailyIncome,
      status: 'Completed',
      note: `${product.tier} Daily Income (Day ${product.daysClaimed}/${product.validityDays})`,
      createdAt: product.lastClaimedAt,
    });

    saveDatabase(db);
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/salary/claim', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const user = db.users[auth.userId];
    const today = todayIsoDate();
    if (user.lastSalaryClaimDate === today) {
      res.status(400).json({ error: 'Today’s daily salary has already been claimed.' });
      return;
    }
    const validTeamCount = (db.team[auth.userId] || []).filter((m) => m.validVip).length;
    const bonus = validTeamCount >= 10 ? 150 : validTeamCount >= 3 ? 50 : 15;
    user.lastSalaryClaimDate = today;
    user.rechargeBalance = Number((user.rechargeBalance + bonus).toFixed(2));
    db.transactions[auth.userId].unshift({
      id: 'txn_' + crypto.randomBytes(6).toString('hex'),
      type: 'Daily Salary',
      amount: bonus,
      status: 'Completed',
      note: `Daily salary bonus (${validTeamCount} valid referrals)`,
      createdAt: new Date().toISOString(),
    });
    saveDatabase(db);
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.post('/api/gift/redeem', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { code } = req.body as { code?: string };
    const normalized = code?.trim().toUpperCase() || '';
    const gift = GIFT_CODE_CATALOG[normalized];
    if (!gift) {
      res.status(404).json({ error: 'Invalid or expired gift code.' });
      return;
    }
    const user = db.users[auth.userId];
    if (user.redeemedCodes.includes(normalized)) {
      res.status(400).json({ error: 'You have already redeemed this gift code.' });
      return;
    }
    user.redeemedCodes.push(normalized);
    user.rechargeBalance = Number((user.rechargeBalance + gift.amount).toFixed(2));
    db.transactions[auth.userId].unshift({
      id: 'txn_' + crypto.randomBytes(6).toString('hex'),
      type: 'Gift Code',
      amount: gift.amount,
      status: 'Completed',
      note: `Gift code ${normalized} redeemed`,
      createdAt: new Date().toISOString(),
    });
    saveDatabase(db);
    res.json(buildBundle(auth.userId, auth.token));
  });

  app.put('/api/account/details', (req, res) => {
    const auth = getAuthenticatedUserId(req);
    if (!auth) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { fullName, payoutMethod, payoutAccount, newPassword } = req.body as {
      fullName?: string;
      payoutMethod?: PayoutMethod;
      payoutAccount?: string;
      newPassword?: string;
    };
    const user = db.users[auth.userId];
    if (fullName?.trim()) user.fullName = fullName.trim();
    if (payoutMethod) {
      user.payoutMethod = payoutMethod;
      user.bankName = payoutMethod;
    }
    if (payoutAccount?.trim()) {
      user.payoutAccount = payoutAccount.trim();
      user.bankAccountNumber = payoutAccount.trim();
      user.bankHolderName = user.bankHolderName || user.fullName;
      user.bankCardVerified = true;
    }
    if (newPassword && newPassword.trim().length >= 4) {
      user.passwordHash = hashPassword(newPassword.trim());
    }
    saveDatabase(db);
    res.json(buildBundle(auth.userId, auth.token));
  });

  // =========================================================================
  // ADMIN PANEL API ROUTES
  // =========================================================================
  app.post('/api/admin/login', (req, res) => {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || passcode !== ADMIN_PASSCODE) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    let settledAny = false;
    for (const uid of Object.keys(db.users)) {
      if (settleBotIfDue(uid)) settledAny = true;
    }
    if (settledAny) saveDatabase(db);

    const allUsers = Object.values(db.users).map((u) => ({
      ...toPublicUser(u),
      productCount: u.botBalance > 0 ? 1 : 0,
    }));
    const totalActiveInvestors = allUsers.filter((u) => u.botBalance > 0).length;
    const totalConfirmedDeposits = db.deposits
      .filter((d) => d.status === 'Confirmed')
      .reduce((sum, d) => sum + d.amount + d.bonusAmount, 0);

    res.json({
      totalUsers: allUsers.length,
      totalActiveInvestors,
      totalConfirmedDeposits,
      pendingDepositCount: db.deposits.filter((d) => d.status === 'Pending').length,
      pendingWithdrawCount: db.withdrawals.filter((w) => w.status === 'Processing').length,
      users: allUsers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      deposits: db.deposits,
      withdrawals: db.withdrawals,
      config: db.config,
    });
  });

  app.post('/api/admin/users/balance', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const { userId, walletType, action, amount, reason } = req.body as {
      userId?: string;
      walletType?: 'main' | 'bot' | 'recharge' | 'withdrawal';
      action?: 'add' | 'deduct';
      amount?: number;
      reason?: string;
    };
    const user = userId ? db.users[userId] : undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      res.status(400).json({ error: 'Please enter a valid amount.' });
      return;
    }

    if (walletType === 'bot') {
      if (action === 'deduct') {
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
    } else if (walletType === 'withdrawal') {
      if (action === 'deduct') {
        user.withdrawalBalance = Math.max(0, Number(((user.withdrawalBalance || 0) - num).toFixed(2)));
        user.rechargeBalance = Math.max(0, Number((user.rechargeBalance - num).toFixed(2)));
      } else {
        user.withdrawalBalance = Number(((user.withdrawalBalance || 0) + num).toFixed(2));
        user.rechargeBalance = Number((user.rechargeBalance + num).toFixed(2));
      }
    } else {
      if (action === 'deduct') {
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
      id: 'txn_adm_' + crypto.randomBytes(5).toString('hex'),
      type: action === 'deduct' ? 'Withdraw' : 'Recharge',
      amount: num,
      status: 'Completed',
      note:
        reason?.trim() ||
        `Admin ${action === 'deduct' ? 'deducted' : 'added'} ${
          walletType === 'bot'
            ? 'Bot Wallet'
            : walletType === 'withdrawal'
            ? 'Withdraw Balance'
            : 'Main Wallet'
        } balance`,
      createdAt: new Date().toISOString(),
    });

    saveDatabase(db);
    broadcastSync('admin_balance_update');
    res.json({ ok: true });
  });

  app.post('/api/admin/deposits/:id/confirm', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const dep = db.deposits.find((d) => d.id === req.params.id);
    if (!dep) {
      res.status(404).json({ error: 'Deposit not found.' });
      return;
    }
    if (dep.status !== 'Pending') {
      res.status(400).json({ error: 'Deposit already processed.' });
      return;
    }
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

      // 3-Level Referral Commissions on Confirmed Deposit: 10%, 5%, 2%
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
          id: 'txn_ref_' + crypto.randomBytes(5).toString('hex'),
          type: 'Referral Bonus',
          amount: commission,
          status: 'Completed',
          note: `Level ${lvl + 1} commission (${rates[lvl] * 100}%) · ${maskPhone(user.phone)}`,
          createdAt: nowIso,
        });
        currentRefId = upline.referredBy;
      }
    }
    saveDatabase(db);
    broadcastSync('deposit_confirmed');
    res.json({ ok: true });
  });

  app.post('/api/admin/deposits/:id/reject', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const dep = db.deposits.find((d) => d.id === req.params.id);
    if (!dep) {
      res.status(404).json({ error: 'Deposit not found.' });
      return;
    }
    if (dep.status !== 'Pending') {
      res.status(400).json({ error: 'Deposit already processed.' });
      return;
    }
    dep.status = 'Rejected';
    const txn = (db.transactions[dep.userId] || []).find((t) => t.id === dep.id);
    if (txn) {
      txn.status = 'Rejected';
      txn.note = `Rejected ${dep.method} (${dep.channel}) · TrxID ${dep.txId}`;
    }
    saveDatabase(db);
    broadcastSync('deposit_rejected');
    res.json({ ok: true });
  });

  app.post('/api/admin/withdrawals/:id/approve', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const wd = db.withdrawals.find((w) => w.id === req.params.id);
    if (!wd) {
      res.status(404).json({ error: 'Withdrawal not found.' });
      return;
    }
    wd.status = 'Approved';
    const txn = (db.transactions[wd.userId] || []).find((t) => t.id === wd.id);
    if (txn) {
      txn.status = 'Completed';
    }
    saveDatabase(db);
    broadcastSync('withdraw_approved');
    res.json({ ok: true });
  });

  app.post('/api/admin/withdrawals/:id/reject', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const wd = db.withdrawals.find((w) => w.id === req.params.id);
    if (!wd) {
      res.status(404).json({ error: 'Withdrawal not found.' });
      return;
    }
    if (wd.status !== 'Processing') {
      res.status(400).json({ error: 'Already processed.' });
      return;
    }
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
    saveDatabase(db);
    broadcastSync('withdraw_rejected');
    res.json({ ok: true });
  });

  app.post('/api/admin/payment-numbers', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const { method, channelLabel, number, typeLabel } = req.body as Partial<PaymentNumberEntry>;
    if (!method || !channelLabel?.trim() || !number?.trim()) {
      res.status(400).json({ error: 'Method, channel label, and number are required.' });
      return;
    }
    const entry: PaymentNumberEntry = {
      id: 'pn_' + crypto.randomBytes(4).toString('hex'),
      method,
      channelLabel: channelLabel.trim(),
      number: number.trim(),
      typeLabel: typeLabel?.trim() || 'Personal (Send Money)',
    };
    db.config.paymentNumbers.unshift(entry);
    saveDatabase(db);
    broadcastSync('payment_numbers_updated');
    res.json(db.config);
  });

  app.delete('/api/admin/payment-numbers/:id', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    db.config.paymentNumbers = db.config.paymentNumbers.filter((p) => p.id !== req.params.id);
    saveDatabase(db);
    broadcastSync('payment_numbers_updated');
    res.json(db.config);
  });

  app.put('/api/admin/settings', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const {
      siteName,
      logoUrl,
      heroBanners,
      telegramGroupUrl,
      supportUrl,
      welcomeNotice,
      registrationBonus,
      paymentNumbers,
    } = req.body as Partial<PublicAppConfig>;

    if (typeof siteName === 'string' && siteName.trim()) {
      db.config.siteName = siteName.trim().slice(0, 60);
    }
    if (typeof logoUrl === 'string') {
      db.config.logoUrl = logoUrl.trim().slice(0, 500);
    }
    if (Array.isArray(heroBanners)) {
      db.config.heroBanners = heroBanners.slice(0, 10).map((b: HeroBanner, i: number) => ({
        id: String(b.id || `banner_${i + 1}`).slice(0, 64),
        title: String(b.title || '').slice(0, 160),
        subtitle: String(b.subtitle || '').slice(0, 200),
        imageUrl: String(b.imageUrl || '').slice(0, 500),
      }));
    }
    if (typeof telegramGroupUrl === 'string' && telegramGroupUrl.trim()) {
      db.config.telegramGroupUrl = telegramGroupUrl.trim();
    }
    if (typeof supportUrl === 'string' && supportUrl.trim()) {
      db.config.supportUrl = supportUrl.trim();
    }
    if (typeof welcomeNotice === 'string') {
      db.config.welcomeNotice = welcomeNotice.trim();
    }
    if (typeof registrationBonus === 'number' && registrationBonus >= 0) {
      db.config.registrationBonus = registrationBonus;
    }
    if (Array.isArray(paymentNumbers)) {
      db.config.paymentNumbers = paymentNumbers.slice(0, 20) as PaymentNumberEntry[];
    }
    saveDatabase(db);
    broadcastSync('settings_updated');
    res.json(db.config);
  });

  app.put('/api/admin/plans', (req, res) => {
    if (!verifyAdminRequest(req)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const { vipPlans } = req.body as { vipPlans?: VipPlan[] };
    if (!Array.isArray(vipPlans) || vipPlans.length === 0) {
      res.status(400).json({ error: 'Please provide valid plan data.' });
      return;
    }

    const sanitized: VipPlan[] = [];
    for (const p of vipPlans) {
      const price = Number(p.price);
      const dailyIncome = Number(p.dailyIncome);
      const validityDays = Math.round(Number(p.validityDays));
      const totalIncome = Number(p.totalIncome);
      if (!Number.isFinite(price) || price < 1) {
        res.status(400).json({ error: `${p.tier} price must be at least 1 BDT.` });
        return;
      }
      if (!Number.isFinite(dailyIncome) || dailyIncome < 1) {
        res.status(400).json({ error: `${p.tier} daily income must be at least 1 BDT.` });
        return;
      }
      if (!Number.isFinite(validityDays) || validityDays < 1 || validityDays > 365) {
        res.status(400).json({ error: `${p.tier} validity must be between 1 and 365 days.` });
        return;
      }
      sanitized.push({
        ...p,
        price: Number(price.toFixed(2)),
        dailyIncome: Number(dailyIncome.toFixed(2)),
        validityDays,
        totalIncome:
          Number.isFinite(totalIncome) && totalIncome >= 1
            ? Number(totalIncome.toFixed(2))
            : Number((dailyIncome * validityDays).toFixed(2)),
      });
    }

    db.config.vipPlans = sanitized;
    saveDatabase(db);
    broadcastSync('plans_updated');
    res.json(db.config);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NexasWorld server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
