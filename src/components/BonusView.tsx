import { useState } from 'react';
import { ArrowLeft, CalendarCheck, ChevronRight, Gift, Layers, TrendingUp } from 'lucide-react';

type BonusImagePageId = 'level1' | 'level2' | 'level3' | 'salary';

interface BonusChartItem {
  id: BonusImagePageId;
  title: string;
  subtitle: string;
  imageUrl: string;
  accent: string;
  icon: typeof Gift;
}

const BONUS_PAGES: BonusChartItem[] = [
  {
    id: 'level1',
    title: 'Recharge Bonus Level 1 (10%)',
    subtitle: 'Open full Level 1 recharge bonus chart',
    imageUrl: '/assets/aistudio/IMG_20261208_022908_942_fb4aea25.jpg',
    accent: 'from-pink-500/20 to-amber-500/10 border-pink-500/35 text-pink-300',
    icon: TrendingUp,
  },
  {
    id: 'level2',
    title: 'Recharge Bonus Level 2 (5%)',
    subtitle: 'Open full Level 2 recharge bonus chart',
    imageUrl: '/assets/aistudio/IMG_20261208_022908_563_7fb5f4c3.jpg',
    accent: 'from-amber-500/20 to-emerald-500/10 border-amber-500/35 text-amber-300',
    icon: Layers,
  },
  {
    id: 'level3',
    title: 'Recharge Bonus Level 3 (2%)',
    subtitle: 'Open full Level 3 recharge bonus chart',
    imageUrl: '/assets/aistudio/IMG_20261208_022908_411_1a8abff1.jpg',
    accent: 'from-emerald-500/20 to-sky-500/10 border-emerald-500/35 text-emerald-300',
    icon: Gift,
  },
  {
    id: 'salary',
    title: 'Daily Salary Chart (Active 1 - 3)',
    subtitle: 'Open full active team daily salary chart',
    imageUrl: '/assets/aistudio/IMG_20261208_022908_420_c9ec3ed6.jpg',
    accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/35 text-sky-300',
    icon: CalendarCheck,
  },
];

export function BonusView() {
  const [activePageId, setActivePageId] = useState<BonusImagePageId | null>(null);
  const [imgError, setImgError] = useState(false);

  const selectedPage = BONUS_PAGES.find((p) => p.id === activePageId) || null;

  if (selectedPage) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActivePageId(null);
              setImgError(false);
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#101A30] border border-slate-800 text-xs sm:text-sm font-semibold text-slate-200 hover:border-sky-500 inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
            {selectedPage.title}
          </h1>
        </div>

        <section className="rounded-2xl overflow-hidden bg-[#101A30] border border-slate-800 p-2 sm:p-3">
          {!imgError ? (
            <img
              src={selectedPage.imageUrl}
              alt={selectedPage.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-auto rounded-xl object-contain"
            />
          ) : (
            <div className="py-16 text-center text-sm text-slate-400">
              {selectedPage.title}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
          Bonus Charts
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Select a bonus chart below to view it on its own page.
        </p>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {BONUS_PAGES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setImgError(false);
                setActivePageId(item.id);
              }}
              className={`rounded-2xl bg-gradient-to-br ${item.accent} border p-4 sm:p-5 text-left flex items-center justify-between gap-4 hover:scale-[1.01] active:scale-[0.99] transition-all`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#0B1325]/80 border border-white/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-white leading-snug">
                    {item.title}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">{item.subtitle}</p>
                </div>
              </div>
              <span className="w-9 h-9 rounded-full bg-[#0B1325]/70 text-white flex items-center justify-center shrink-0">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
