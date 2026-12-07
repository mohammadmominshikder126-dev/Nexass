import type { HeroBanner, PublicAppConfig, VipPlan } from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_f1_monochrome_1794938614516.jpg';
export const AUTH_GRILLE_IMAGE = '/src/assets/images/auth_grille_emblem_1794938616589.jpg';

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'banner-1',
    title: 'Invest Today\nEarn Tomorrow',
    subtitle: 'Daily Automated VIP Returns',
    imageUrl: '/src/assets/images/hero_f1_monochrome_1794938614516.jpg',
  },
  {
    id: 'banner-2',
    title: 'Fast Deposits &\nInstant Withdrawals',
    subtitle: 'bKash, Nagad and USDT Supported',
    imageUrl: '/src/assets/images/vip_hypercar_elite_1794938615919.jpg',
  },
  {
    id: 'banner-3',
    title: '3-Level Team\nReferral Rewards',
    subtitle: 'Earn up to 25% Commission on Level 1',
    imageUrl: '/src/assets/images/vip_formula_pro_1794938615229.jpg',
  },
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
  {
    id: 'vip-2',
    tier: 'VIP 2',
    modelName: 'Track GT-R Spec',
    price: 1500,
    dailyIncome: 600,
    totalIncome: 18000,
    validityDays: 30,
    image: '/src/assets/images/vip_gtr_track_1794938615162.jpg',
    category: 'Starter',
  },
  {
    id: 'vip-3',
    tier: 'VIP 3',
    modelName: 'Apex Formula Pro',
    price: 3500,
    dailyIncome: 900,
    totalIncome: 27000,
    validityDays: 30,
    image: '/src/assets/images/vip_formula_pro_1794938615229.jpg',
    category: 'Performance',
  },
  {
    id: 'vip-4',
    tier: 'VIP 4',
    modelName: 'Le Mans Carbon LMP1',
    price: 5500,
    dailyIncome: 1200,
    totalIncome: 36000,
    validityDays: 30,
    image: '/src/assets/images/vip_hypercar_elite_1794938615919.jpg',
    category: 'Performance',
  },
  {
    id: 'vip-5',
    tier: 'VIP 5',
    modelName: 'Monolith V12 GT',
    price: 11000,
    dailyIncome: 2400,
    totalIncome: 72000,
    validityDays: 30,
    image: '/src/assets/images/vip_coupe_gt_1794938615406.jpg',
    category: 'Prototype',
  },
  {
    id: 'vip-6',
    tier: 'VIP 6',
    modelName: 'Formula Flagship One',
    price: 25000,
    dailyIncome: 5500,
    totalIncome: 165000,
    validityDays: 30,
    image: '/src/assets/images/vip_formula_pro_1794938615229.jpg',
    category: 'Prototype',
  },
];

export function createDefaultPublicConfig(): PublicAppConfig {
  return {
    siteName: 'NexasWorld',
    logoUrl: '',
    heroBanners: DEFAULT_HERO_BANNERS.map((b) => ({ ...b })),
    telegramGroupUrl: 'https://t.me/nexasworld_official',
    supportUrl: 'https://t.me/nexasworld_support',
    welcomeNotice:
      'Join our official Telegram group and contact support anytime for deposit or withdrawal assistance.',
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
      {
        id: 'pn_usdt_1',
        method: 'USDT',
        channelLabel: 'USDT-TRC20',
        number: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
        typeLabel: 'TRC20 Wallet',
      },
      {
        id: 'pn_usdt_2',
        method: 'USDT',
        channelLabel: 'USDT-BEP20',
        number: '0x94F2bA8c0149E72d18c48A3091B622F911a084E2',
        typeLabel: 'BEP20 Wallet',
      },
    ],
    vipPlans: VIP_PLANS.map((p) => ({ ...p })),
  };
}

export const RECHARGE_PRESETS = [300, 500, 1500, 3500, 5500, 11000, 25000, 50000];

export const GIFT_CODE_CATALOG: Record<string, { amount: number; label: string }> = {
  NEXAS100: { amount: 100, label: 'Starter Bonus' },
  WELCOME500: { amount: 500, label: 'VIP Launch Credit' },
  MONOCHROME250: { amount: 250, label: 'Member Reward' },
};
