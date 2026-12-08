import { Bell, Gift, Home, TrendingUp, User } from 'lucide-react';
import type { TabKey } from '../types';
import { BrandMark } from './BrandMark';

interface NavigationProps {
  siteName?: string;
  logoUrl?: string;
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onOpenNotifications: () => void;
  unreadCount?: number;
}

const NAV_ITEMS: { key: TabKey; label: string; icon: typeof Home }[] = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'earning', label: 'Earning', icon: TrendingUp },
  { key: 'bonus', label: 'Bonus', icon: Gift },
  { key: 'profile', label: 'Profile', icon: User },
];

export function TopHeader({
  siteName = 'Bestbuy.com',
  logoUrl,
  activeTab,
  onSelectTab,
  onOpenNotifications,
  unreadCount = 0,
}: NavigationProps) {
  const isBestBuy = !siteName || siteName.trim().toLowerCase() === 'bestbuy.com' || siteName.trim().toLowerCase() === 'nexasworld';

  return (
    <header className="sticky top-0 z-30 h-14 md:h-16 bg-[#002D72]/95 backdrop-blur-md border-b border-[#0046BE]/70 shadow-lg shadow-[#00143D]/40">
      <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <BrandMark className="w-11 h-8" logoUrl={logoUrl} siteName={siteName} />
          <span className="font-display text-lg font-extrabold tracking-tight">
            {isBestBuy ? (
              <>
                <span className="text-white">Bestbuy</span>
                <span className="text-[#FFF200] border-b-2 border-[#FFF200]/75 pb-0.5">.com</span>
              </>
            ) : (
              <span className="text-white">{siteName}</span>
            )}
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#FFF200] border-b-2 border-[#FFF200]'
                    : 'text-blue-100 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          className="relative w-10 h-10 rounded-full bg-[#003E9E] border border-[#2563EB]/60 text-white flex items-center justify-center hover:bg-[#0046BE] active:scale-95 transition-all shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#FFF200]" />
          )}
        </button>
      </div>
    </header>
  );
}

export function BottomTabBar({
  activeTab,
  onSelectTab,
}: {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}) {
  return (
    <nav
      aria-label="Bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#002360]/95 backdrop-blur-md border-t border-[#0046BE]/70 pb-safe"
    >
      <div className="grid grid-cols-4 h-16 items-center">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive ? 'text-[#FFF200]' : 'text-blue-200/75 hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
              <span className="text-[11px] font-semibold tracking-tight leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
