import type { HeroBanner, PublicAppConfig, RankTier, VipPlan } from '../types';

export const BESTBUY_LOGO_IMAGE = '/assets/aistudio/images__6__d7d4f81a.png';
export const HERO_BANNER_IMAGE = '/assets/aistudio/Best-Buy-Marketplace-coming-summer-2025_45f35859.jpg';
export const AUTH_GRILLE_IMAGE = '/assets/aistudio/IMG_2434_cb148610.webp';

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'banner-1',
    title: 'Bestbuy.com\nMarketplace Hub',
    subtitle: 'Transfer from Main Wallet to Bot Wallet for 24h Automated Returns',
    imageUrl: '/assets/aistudio/Best-Buy-Marketplace-coming-summer-2025_45f35859.jpg',
  },
  {
    id: 'banner-2',
    title: 'Deposit Today\nDouble in 24 Hours',
    subtitle: 'Smart Bestbuy.com 24h Automated Bot Wallet',
    imageUrl: '/assets/aistudio/this-photo-illustration-best-buy-logo-seen-440nw-12189961e_f063cee2.jpg',
  },
  {
    id: 'banner-3',
    title: 'Fast Deposits &\nInstant Withdrawals',
    subtitle: 'bKash and Nagad Supported 24/7',
    imageUrl: '/assets/aistudio/IMG_2434_cb148610.webp',
  },
  {
    id: 'banner-4',
    title: 'Mobile Smart\nEarning Portal',
    subtitle: 'Track Live Bot Profits & Withdraw Anytime',
    imageUrl: '/assets/aistudio/360_F_2103297098_EGiZp3I31gUIzW5w9aW7ahNv6NSaYKbl_1997720f.jpg',
  },
  {
    id: 'banner-5',
    title: '3-Level Team\nReferral Rewards',
    subtitle: 'Earn 10% Level 1 · 5% Level 2 · 2% Level 3 Commissions',
    imageUrl: '/assets/aistudio/images__1___9__af99abce.jpeg',
  },
];

export const RANK_REWARD_TIERS: RankTier[] = [
  { id: 'basic', name: 'Basic', directRequired: 5, teamRequired: 25, bonus: 50 },
  { id: 'standard', name: 'Standard', directRequired: 10, teamRequired: 50, bonus: 150 },
  { id: 'premium', name: 'Premium', directRequired: 15, teamRequired: 65, bonus: 200 },
  { id: 'silver', name: 'Silver', directRequired: 20, teamRequired: 80, bonus: 500, salary: 100, teamBusiness: 5000 },
  { id: 'silver-pro', name: 'Silver Pro', directRequired: 30, teamRequired: 110, bonus: 750 },
  { id: 'gold', name: 'Gold', directRequired: 50, teamRequired: 220, bonus: 1100, salary: 300, teamBusiness: 15000 },
  { id: 'gold-pro', name: 'Gold Pro', directRequired: 100, teamRequired: 450, bonus: 2300 },
  { id: 'diamond', name: 'Diamond', directRequired: 250, teamRequired: 1000, bonus: 5000, salary: 1000, teamBusiness: 50000 },
  { id: 'diamond-pro', name: 'Diamond Pro', directRequired: 500, teamRequired: 2000, bonus: 12000 },
  { id: 'leader', name: 'Leader', directRequired: 1000, teamRequired: 5000, bonus: 25000, salary: 5000, teamBusiness: 250000 },
  { id: 'top-leader', name: 'Top Leader', directRequired: 5000, teamRequired: 30000, bonus: 150000, salary: 15000, teamBusiness: 1000000 },
];

export const VIP_PLANS: VipPlan[] = [
  {
    id: 'vip-1',
    tier: 'VIP 1',
    modelName: 'Obsidian Coupe GT',
    price: 300,
    dailyIncome: 80,
    totalIncome: 2400,
    validityDays: 30,
    image: '/src/assets/images/vip_coupe_gt_1794938615406.jpg',
    category: 'Starter',
  },
];

export function createDefaultPublicConfig(): PublicAppConfig {
  return {
    siteName: 'Bestbuy.com',
    logoUrl: BESTBUY_LOGO_IMAGE,
    heroBanners: DEFAULT_HERO_BANNERS.map((b) => ({ ...b })),
    telegramGroupUrl: 'https://t.me/nexasworld_official',
    supportUrl: 'https://t.me/nexasworld_support',
    welcomeNotice:
      'Deposit to your Main Wallet and transfer to Bot Wallet to double your balance automatically in 24 hours.',
    registrationBonus: 150,
    paymentNumbers: [
      {
        id: 'pn_bk_1',
        method: 'bKash',
        channelLabel: 'GOPAY-BK',
        number: '01964115795',
        typeLabel: 'Personal (Send Money)',
      },
      {
        id: 'pn_ng_1',
        method: 'Nagad',
        channelLabel: 'GOPAY-NG',
        number: '01964115795',
        typeLabel: 'Personal (Send Money)',
      },
    ],
    vipPlans: VIP_PLANS.map((p) => ({ ...p })),
  };
}

export const RECHARGE_PRESETS = [300, 500, 1500, 3500, 5500, 11000, 25000, 50000];

export const GIFT_CODE_CATALOG: Record<string, { amount: number; label: string }> = {
  NEXAS100: { amount: 100, label: 'Starter Bonus' },
  WELCOME500: { amount: 500, label: 'Launch Credit' },
  MONOCHROME250: { amount: 250, label: 'Member Reward' },
};
