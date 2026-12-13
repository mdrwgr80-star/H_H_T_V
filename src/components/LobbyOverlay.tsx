import React, { useState } from 'react';
import {
  Car,
  ChevronDown,
  ChevronUp,
  Coins,
  DoorOpen,
  Droplets,
  Flag,
  Gauge,
  Lightbulb,
  Play,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  CAR_CATALOG,
  formatToman,
  getCarById,
  PAINT_SWATCHES,
  RIM_COLORS,
} from '../data/cars';
import {
  CarCustomization,
  GameMode,
  GameSettings,
  PlayerSaveData,
  RimStyle,
} from '../types/game';

interface LobbyOverlayProps {
  save: PlayerSaveData;
  doorsOpen: boolean;
  hoodOpen: boolean;
  headlightsOn: boolean;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onSellCar: (carId: string) => void;
  onUpdateCustomization: (carId: string, next: Partial<CarCustomization>) => void;
  onUpgradePart: (carId: string, part: 'engineLevel' | 'brakeLevel' | 'turboLevel') => void;
  onWashCar: (carId: string) => void;
  onRepairCar: (carId: string) => void;
  onUpdateSettings: (next: Partial<GameSettings>) => void;
  onUpdatePlayerName: (name: string) => void;
  onToggleDoors: () => void;
  onToggleHood: () => void;
  onToggleHeadlights: () => void;
  onStartDrive: (mode: GameMode) => void;
}

type LobbyTab = 'play' | 'cars' | 'garage' | 'shop' | 'races' | 'profile' | 'settings';

const GAME_MODES: Array<{ id: GameMode; title: string; desc: string; reward: string }> = [
  { id: 'free_roam', title: 'رانندگی آزاد (Free Roam)', desc: 'گشت‌وگذار آزاد در شهر، اتوبان، کوهستان و کویر', reward: 'امتیاز دریفت' },
  { id: 'street_race', title: 'مسابقه خیابانی', desc: 'عبور از ۱۰ چک‌پوینت خیابان‌های مرکزی تهران', reward: '۲۵,۰۰۰,۰۰۰ تومان' },
  { id: 'drift', title: 'مسابقه دریفت', desc: 'کسب ۵۰۰۰ امتیاز دریفت در پیست طی ۹۰ ثانیه', reward: '۲۰,۰۰۰,۰۰۰ تومان' },
  { id: 'drag', title: 'مسابقه شتاب (درگ)', desc: '۴۰۰ متر شتاب خالص در اتوبان بزرگ', reward: '۱۵,۰۰۰,۰۰۰ تومان' },
  { id: 'parking', title: 'حالت پارک حرفه‌ای', desc: 'پارک دقیق خودرو در محل مشخص پارکینگ', reward: '۱۰,۰۰۰,۰۰۰ تومان' },
  { id: 'time_trial', title: 'مسابقه با زمان', desc: 'یک دور کامل پیست اتومبیل‌رانی زیر ۶۰ ثانیه', reward: '۲۲,۰۰۰,۰۰۰ تومان' },
  { id: 'career', title: 'مراحل حرفه‌ای (Career)', desc: 'مأموریت‌های حمل بار و مسافر VIP در شهر', reward: 'تا ۲۲,۰۰۰,۰۰۰ تومان' },
];

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  save,
  doorsOpen,
  hoodOpen,
  headlightsOn,
  onSelectCar,
  onBuyCar,
  onSellCar,
  onUpdateCustomization,
  onUpgradePart,
  onWashCar,
  onRepairCar,
  onUpdateSettings,
  onUpdatePlayerName,
  onToggleDoors,
  onToggleHood,
  onToggleHeadlights,
  onStartDrive,
}) => {
  const [activeTab, setActiveTab] = useState<LobbyTab>('play');
  const [selectedMode, setSelectedMode] = useState<GameMode>('free_roam');
  const [originFilter, setOriginFilter] = useState<'all' | 'iranian' | 'foreign'>('all');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const currentCar = getCarById(save.selectedCarId);
  const currentCust = save.customizations[currentCar.id];

  const filteredCars = CAR_CATALOG.filter((c) =>
    originFilter === 'all' ? true : c.origin === originFilter
  );

  const tabs: Array<{ id: LobbyTab; label: string; icon: React.ReactNode }> = [
    { id: 'play', label: 'شروع بازی', icon: <Play className="w-4 h-4" /> },
    { id: 'cars', label: 'انتخاب ماشین', icon: <Car className="w-4 h-4" /> },
    { id: 'garage', label: 'گاراژ و تیونینگ', icon: <Wrench className="w-4 h-4" /> },
    { id: 'shop', label: 'نمایشگاه', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'races', label: 'مسابقات', icon: <Trophy className="w-4 h-4" /> },
    { id: 'profile', label: 'پروفایل', icon: <User className="w-4 h-4" /> },
    { id: 'settings', label: 'تنظیمات', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Header Strip — leaves center 3D car completely clear */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        {/* Brand & Selected Car Spec */}
        <div className="pointer-events-auto bg-[#0d1118]/90 border border-white/10 rounded-xl px-4 py-2.5 flex items-center gap-4">
          <div>
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-amber-400">
              تهران درایو ۳D
            </h1>
            <p className="text-xs text-slate-300 flex items-center gap-2">
              <span>{currentCar.nameFa}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono-num text-amber-300">{currentCar.maxSpeedKmh} km/h</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 border-r border-white/10 pr-2 sm:pr-3">
            <button
              onClick={onToggleDoors}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                doorsOpen ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="باز و بسته کردن درب‌ها"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>درب‌ها</span>
            </button>
            <button
              onClick={onToggleHood}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                hoodOpen ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="باز و بسته کردن کاپوت"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>کاپوت</span>
            </button>
            <button
              onClick={onToggleHeadlights}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                headlightsOn ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="روشن و خاموش کردن چراغ‌ها"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>چراغ</span>
            </button>
          </div>
        </div>

        {/* Wallet & Quick Sound Toggle */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="bg-[#0d1118]/90 border border-white/10 rounded-xl px-3.5 py-2 flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-amber-400">
              <Coins className="w-4 h-4" />
              <span className="font-mono-num text-sm font-bold text-white">
                {save.money.toLocaleString('fa-IR')}
              </span>
              <span className="text-xs text-slate-400">تومان</span>
            </div>
            <span className="text-slate-600">|</span>
            <span className="text-xs text-emerald-400 font-semibold font-mono-num">
              سطح {save.level}
            </span>
          </div>

          <button
            onClick={() => onUpdateSettings({ soundEnabled: !save.settings.soundEnabled })}
            className="bg-[#0d1118]/90 border border-white/10 rounded-xl p-2.5 text-slate-200 hover:text-amber-400 transition-colors"
            title="صدا"
          >
            {save.settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Bottom Dock — Collapsible so player can inspect full 3D car */}
      <div className="w-full max-w-5xl mx-auto flex flex-col items-center">
        {/* Collapse Toggle Handle */}
        <button
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 bg-[#0d1118]/90 border border-white/15 text-slate-300 hover:text-white px-4 py-1 rounded-t-lg text-xs flex items-center gap-1.5 transition-colors"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>نمایش منوی گاراژ</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>مخفی کردن منو (نمای آزاد سه‌بعدی)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full bg-[#0c1017]/94 border border-white/12 rounded-2xl overflow-hidden shadow-2xl">
            {/* Tab Bar */}
            <div className="flex items-center justify-between border-b border-white/10 px-2 sm:px-4 py-2 gap-2 overflow-x-auto">
              <div className="flex items-center gap-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      activeTab === tab.id
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => onStartDrive(selectedMode)}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-5 py-2 rounded-xl text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>شروع رانندگی</span>
              </button>
            </div>

            {/* Active Tab Body */}
            <div className="p-3 sm:p-4 max-h-[36vh] overflow-y-auto">
              {/* TAB 1: PLAY / MODE QUICK LAUNCH */}
              {activeTab === 'play' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                  <div className="md:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-white">{currentCar.nameFa} — {currentCar.brandFa}</h2>
                      <span className="text-xs text-slate-400">{currentCar.origin === 'iranian' ? 'خودروی ایرانی' : 'خودروی خارجی'}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{currentCar.descriptionFa}</p>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="bg-white/5 rounded-lg p-2">
                        <div className="text-[11px] text-slate-400">حداکثر سرعت</div>
                        <div className="text-sm font-bold font-mono-num text-amber-400">
                          {Math.round(currentCar.maxSpeedKmh * (1 + (currentCust.engineLevel - 1) * 0.16))} km/h
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg p-2">
                        <div className="text-[11px] text-slate-400">شتاب و توربو</div>
                        <div className="text-sm font-bold font-mono-num text-sky-400">
                          {(currentCar.acceleration + currentCust.turboLevel * 1.1).toFixed(1)} m/s²
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg p-2">
                        <div className="text-[11px] text-slate-400">فرمان‌پذیری</div>
                        <div className="text-sm font-bold font-mono-num text-emerald-400">
                          {currentCar.handling}/10
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-xl p-3 flex flex-col gap-2">
                    <label className="text-xs text-slate-400">حالت بازی فعال</label>
                    <select
                      value={selectedMode}
                      onChange={(e) => setSelectedMode(e.target.value as GameMode)}
                      className="bg-[#0a0d13] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      {GAME_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => onStartDrive(selectedMode)}
                      className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Flag className="w-4 h-4" />
                      <span>ورود به شهر و رانندگی</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2 & 4: CAR SELECTION / DEALERSHIP */}
              {(activeTab === 'cars' || activeTab === 'shop') && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg">
                      {[
                        { id: 'all', label: `همه (${CAR_CATALOG.length})` },
                        { id: 'iranian', label: 'ماشین‌های ایرانی' },
                        { id: 'foreign', label: 'سوپراسپرت خارجی' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setOriginFilter(f.id as 'all' | 'iranian' | 'foreign')}
                          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                            originFilter === f.id
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-slate-400">
                      برای چرخاندن نمای سه‌بعدی خودرو، روی صفحه بکشید
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredCars.map((car) => {
                      const owned = save.ownedCars.includes(car.id);
                      const isSelected = save.selectedCarId === car.id;
                      const canAfford = save.money >= car.price;
                      return (
                        <div
                          key={car.id}
                          className={`rounded-xl p-3 border transition-colors flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'bg-amber-500/12 border-amber-400'
                              : 'bg-white/5 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-white">{car.nameFa}</div>
                              <div className="text-[11px] text-slate-400">
                                {car.brandFa} · {car.maxSpeedKmh} km/h
                              </div>
                            </div>
                            <span
                              className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                              style={{ backgroundColor: save.customizations[car.id]?.paintColor || car.defaultColor }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            {owned ? (
                              <>
                                <button
                                  onClick={() => onSelectCar(car.id)}
                                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    isSelected
                                      ? 'bg-amber-500 text-slate-950'
                                      : 'bg-white/10 text-white hover:bg-white/20'
                                  }`}
                                >
                                  {isSelected ? 'انتخاب شده' : 'انتخاب خودرو'}
                                </button>
                                {car.price > 0 && !isSelected && (
                                  <button
                                    onClick={() => onSellCar(car.id)}
                                    className="px-2.5 py-1.5 rounded-lg text-xs bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                                    title="فروش با ۷۰٪ قیمت"
                                  >
                                    فروش
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                onClick={() => onBuyCar(car.id)}
                                disabled={!canAfford}
                                className={`w-full py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                  canAfford
                                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                    : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                خرید ({formatToman(car.price)})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: GARAGE & TUNING */}
              {activeTab === 'garage' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Paint & Rim */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-300">رنگ بدنه</div>
                    <div className="flex flex-wrap gap-1.5">
                      {PAINT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          onClick={() => onUpdateCustomization(currentCar.id, { paintColor: sw.hex })}
                          title={sw.name}
                          className={`w-7 h-7 rounded-lg border-2 transition-transform ${
                            currentCust.paintColor === sw.hex
                              ? 'border-amber-400 scale-110'
                              : 'border-white/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>

                    <div className="text-xs font-bold text-slate-300 pt-1">مدل و رنگ رینگ</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'stock', label: 'فابریک' },
                          { id: 'sport5', label: '۵ پر اسپرت' },
                          { id: 'mesh', label: 'مش مسابقه‌ای' },
                          { id: 'deepDish', label: 'لبه پهن' },
                        ] as Array<{ id: RimStyle; label: string }>
                      ).map((r) => (
                        <button
                          key={r.id}
                          onClick={() => onUpdateCustomization(currentCar.id, { rimStyle: r.id })}
                          className={`px-2.5 py-1 rounded-lg text-xs ${
                            currentCust.rimStyle === r.id
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      {RIM_COLORS.map((rc) => (
                        <button
                          key={rc.hex}
                          onClick={() => onUpdateCustomization(currentCar.id, { rimColor: rc.hex })}
                          title={rc.name}
                          className={`w-6 h-6 rounded-full border-2 ${
                            currentCust.rimColor === rc.hex ? 'border-amber-400' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: rc.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Performance Upgrades */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-300">ارتقای فنی (تیونینگ)</div>
                    {(
                      [
                        { key: 'engineLevel', label: 'موتور و ECU', cost: 15_000_000 },
                        { key: 'turboLevel', label: 'توربوشارژر', cost: 18_000_000 },
                        { key: 'brakeLevel', label: 'سیستم ترمز سرامیکی', cost: 10_000_000 },
                      ] as const
                    ).map((u) => {
                      const lvl = currentCust[u.key];
                      const isMax = lvl >= 3;
                      const price = u.cost * lvl;
                      return (
                        <div key={u.key} className="bg-white/5 rounded-lg p-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">{u.label}</div>
                            <div className="text-[11px] text-amber-400 font-mono-num">سطح {lvl} از ۳</div>
                          </div>
                          <button
                            disabled={isMax || save.money < price}
                            onClick={() => onUpgradePart(currentCar.id, u.key)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                              isMax
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : save.money >= price
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  : 'bg-white/5 text-slate-500'
                            }`}
                          >
                            {isMax ? 'حداکثر' : `ارتقا (${(price / 1_000_000).toFixed(0)}M)`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Car Wash, Repair & Doors/Hood */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-300">سرویس و نمایش قطعات</div>
                    <div className="bg-white/5 rounded-lg p-2.5 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">کثیفی بدنه</span>
                        <span className="font-mono-num text-sky-400">{Math.round(currentCust.dirtLevel * 100)}%</span>
                      </div>
                      <button
                        onClick={() => onWashCar(currentCar.id)}
                        className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Droplets className="w-4 h-4" />
                        <span>شست‌وشوی خودرو (کارواش)</span>
                      </button>
                    </div>

                    <div className="bg-white/5 rounded-lg p-2.5 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">آسیب بدنه</span>
                        <span className="font-mono-num text-amber-400">{Math.round(currentCust.damageLevel * 100)}%</span>
                      </div>
                      <button
                        onClick={() => onRepairCar(currentCar.id)}
                        className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        <span>تعمیر کامل بدنه</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: RACES & MODES */}
              {activeTab === 'races' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {GAME_MODES.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white/5 border border-white/10 rounded-xl p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{m.title}</div>
                        <p className="text-xs text-slate-400 mt-1">{m.desc}</p>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-amber-400 font-semibold">{m.reward}</span>
                        <button
                          onClick={() => {
                            setSelectedMode(m.id);
                            onStartDrive(m.id);
                          }}
                          className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-bold"
                        >
                          شروع
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 6: PLAYER PROFILE */}
              {activeTab === 'profile' && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="bg-white/5 rounded-xl p-3 space-y-2">
                    <label className="text-xs text-slate-400">نام راننده</label>
                    <input
                      type="text"
                      value={save.playerName}
                      onChange={(e) => onUpdatePlayerName(e.target.value)}
                      className="w-full bg-[#0a0d13] border border-white/15 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                    <div className="text-xs text-emerald-400 font-mono-num">
                      سطح {save.level} · {save.xp} XP
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3 flex flex-col justify-center">
                    <div className="text-xs text-slate-400">مسافت پیموده‌شده</div>
                    <div className="text-xl font-bold font-mono-num text-white mt-1">
                      {save.stats.totalDistanceKm.toFixed(1)} km
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3 flex flex-col justify-center">
                    <div className="text-xs text-slate-400">بهترین رکورد دریفت</div>
                    <div className="text-xl font-bold font-mono-num text-amber-400 mt-1">
                      {save.stats.bestDriftScore.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3 flex flex-col justify-center">
                    <div className="text-xs text-slate-400">مسابقات و مأموریت‌ها</div>
                    <div className="text-xl font-bold font-mono-num text-emerald-400 mt-1">
                      {save.stats.racesWon + save.stats.missionsCompleted} پیروزی
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: SETTINGS */}
              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="bg-white/5 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-amber-400" />
                      <span>کیفیت گرافیک و فریم‌ریت</span>
                    </div>
                    <div className="flex gap-1.5">
                      {(['low', 'medium', 'high'] as const).map((q) => (
                        <button
                          key={q}
                          onClick={() => onUpdateSettings({ graphicsQuality: q })}
                          className={`flex-1 py-1.5 rounded-lg ${
                            save.settings.graphicsQuality === q
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {q === 'low' ? 'پایین' : q === 'medium' ? 'متوسط' : 'بالا'}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      {([30, 60] as const).map((fps) => (
                        <button
                          key={fps}
                          onClick={() => onUpdateSettings({ targetFps: fps })}
                          className={`flex-1 py-1.5 rounded-lg font-mono-num ${
                            save.settings.targetFps === fps
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {fps} FPS
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-slate-200">زمان و آب‌وهوا</div>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'day', label: 'روز' },
                          { id: 'sunset', label: 'غروب' },
                          { id: 'night', label: 'شب' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          onClick={() => onUpdateSettings({ timeOfDay: t.id })}
                          className={`flex-1 py-1.5 rounded-lg ${
                            save.settings.timeOfDay === t.id
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'clear', label: 'آفتابی' },
                          { id: 'rain', label: 'بارانی' },
                          { id: 'snow', label: 'برفی' },
                        ] as const
                      ).map((w) => (
                        <button
                          key={w.id}
                          onClick={() => onUpdateSettings({ weather: w.id })}
                          className={`flex-1 py-1.5 rounded-lg ${
                            save.settings.weather === w.id
                              ? 'bg-sky-500 text-slate-950 font-bold'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-slate-200">سیستم‌های کمکی و کنترل</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => onUpdateSettings({ abs: !save.settings.abs })}
                        className={`py-1.5 rounded-lg font-bold ${
                          save.settings.abs ? 'bg-emerald-500 text-slate-950' : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        ABS: {save.settings.abs ? 'روشن' : 'خاموش'}
                      </button>
                      <button
                        onClick={() =>
                          onUpdateSettings({ tractionControl: !save.settings.tractionControl })
                        }
                        className={`py-1.5 rounded-lg font-bold ${
                          save.settings.tractionControl
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        کنترل کشش: {save.settings.tractionControl ? 'روشن' : 'خاموش'}
                      </button>
                      <button
                        onClick={() =>
                          onUpdateSettings({
                            transmission: save.settings.transmission === 'auto' ? 'manual' : 'auto',
                          })
                        }
                        className="py-1.5 rounded-lg bg-white/10 text-white font-bold"
                      >
                        دنده: {save.settings.transmission === 'auto' ? 'اتوماتیک' : 'دستی'}
                      </button>
                      <button
                        onClick={() =>
                          onUpdateSettings({
                            touchControlsVisible: !save.settings.touchControlsVisible,
                          })
                        }
                        className={`py-1.5 rounded-lg font-bold ${
                          save.settings.touchControlsVisible
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        فرمان لمسی: {save.settings.touchControlsVisible ? 'فعال' : 'مخفی'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
