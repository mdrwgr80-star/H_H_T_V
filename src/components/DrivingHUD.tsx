import React from 'react';
import {
  Camera,
  DoorOpen,
  Droplets,
  Flame,
  Fuel,
  Home,
  Lightbulb,
  MapPin,
  Pause,
  RotateCcw,
  Volume2,
  Wrench,
} from 'lucide-react';
import { formatToman, getCarById } from '../data/cars';
import { GameSettings, LiveTelemetry } from '../types/game';

interface DrivingHUDProps {
  telemetry: LiveTelemetry;
  carId: string;
  settings: GameSettings;
  paused: boolean;
  toastMsg: string | null;
  onTogglePause: () => void;
  onReturnLobby: () => void;
  onCycleCamera: () => void;
  onToggleHeadlights: () => void;
  onToggleDoors: () => void;
  onToggleHood: () => void;
  onHonk: () => void;
  onResetPos: () => void;
  onRestartMode: () => void;
  onChangeWeather: (w: GameSettings['weather']) => void;
  onChangeTime: (t: GameSettings['timeOfDay']) => void;
}

const CAMERA_LABELS: Record<LiveTelemetry['cameraMode'], string> = {
  chase: 'تعقیب',
  far: 'نمای دور',
  hood: 'کاپوت',
  cockpit: 'داخل کابین',
};

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  telemetry,
  carId,
  settings,
  paused,
  toastMsg,
  onTogglePause,
  onReturnLobby,
  onCycleCamera,
  onToggleHeadlights,
  onToggleDoors,
  onToggleHood,
  onHonk,
  onResetPos,
  onRestartMode,
  onChangeWeather,
  onChangeTime,
}) => {
  const car = getCarById(carId);
  const rpmPct = Math.min(100, Math.max(8, (telemetry.rpm / 8500) * 100));
  const gearLabel = telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  // Minimap coordinate conversion (-450..450 -> 0..112)
  const mapCoord = (v: number) => 56 + (v / 450) * 52;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Objective + Zone (Right in RTL) & Minimap + Pause (Left in RTL) */}
      <div className="flex items-start justify-between gap-3">
        {/* Zone & Mode Status */}
        <div className="flex flex-col gap-2 max-w-sm">
          <div className="pointer-events-auto bg-[#0b0f16]/88 border border-white/12 rounded-xl px-3.5 py-2 flex items-center gap-3">
            <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs font-bold text-white">{telemetry.zoneName}</div>
              <div className="text-[11px] text-slate-400">{car.nameFa}</div>
            </div>
          </div>

          {telemetry.modeStatus.active && (
            <div className="bg-[#0b0f16]/90 border border-amber-400/35 rounded-xl px-3.5 py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-bold text-amber-400">{telemetry.modeStatus.title}</span>
                <span className="text-xs font-mono-num text-white">
                  {telemetry.modeStatus.timerSec}s
                </span>
              </div>
              <div className="text-[11px] text-slate-200">{telemetry.modeStatus.objective}</div>
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{
                    width: `${Math.min(100, (telemetry.modeStatus.progress / Math.max(1, telemetry.modeStatus.target)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {telemetry.nearbyFacility && (
            <div className="bg-emerald-500/90 text-slate-950 rounded-xl px-3 py-1.5 text-xs font-bold">
              {telemetry.nearbyFacility === 'gas' && 'توقف کنید: سوخت‌گیری رایگان در پمپ بنزین'}
              {telemetry.nearbyFacility === 'wash' && 'توقف کنید: شست‌وشوی خودرو در کارواش'}
              {telemetry.nearbyFacility === 'repair' && 'توقف کنید: تعمیر کامل در تعمیرگاه'}
              {telemetry.nearbyFacility === 'showroom' && 'نمایشگاه خودرو — برای تغییر ماشین به لابی برگردید'}
            </div>
          )}
        </div>

        {/* Center Drift Live Banner */}
        {telemetry.currentDriftCombo > 20 && (
          <div className="bg-[#0b0f16]/90 border border-amber-400/50 rounded-xl px-4 py-2 text-center">
            <div className="text-[11px] text-amber-300 font-bold flex items-center justify-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              <span>دریفت فعال</span>
            </div>
            <div className="text-xl font-extrabold font-mono-num text-white">
              +{telemetry.currentDriftCombo.toLocaleString('fa-IR')}
            </div>
          </div>
        )}

        {/* Minimap Radar & Pause */}
        <div className="flex items-start gap-2">
          <div className="hidden sm:block bg-[#0b0f16]/90 border border-white/15 rounded-xl p-1.5">
            <svg width="112" height="112" viewBox="0 0 112 112" className="rounded-lg bg-[#121822]">
              {/* City road lines */}
              <line x1="56" y1="4" x2="56" y2="108" stroke="#334155" strokeWidth="3" />
              <line x1="4" y1="56" x2="108" y2="56" stroke="#334155" strokeWidth="3" />
              <line x1="40" y1="10" x2="40" y2="102" stroke="#1e293b" strokeWidth="2" />
              <line x1="72" y1="10" x2="72" y2="102" stroke="#1e293b" strokeWidth="2" />
              <line x1="10" y1="32" x2="102" y2="32" stroke="#475569" strokeWidth="3.5" />
              <line x1="10" y1="72" x2="102" y2="72" stroke="#1e293b" strokeWidth="2" />
              {/* Facility Dots: Gas(green), Wash(blue), Track(amber) */}
              <circle cx={mapCoord(-82)} cy={mapCoord(68)} r="2.8" fill="#10b981" />
              <circle cx={mapCoord(78)} cy={mapCoord(-68)} r="2.8" fill="#38bdf8" />
              <circle cx={mapCoord(300)} cy={mapCoord(-320)} r="4" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
              {/* Player marker */}
              <circle
                cx={Math.max(6, Math.min(106, mapCoord(telemetry.posX)))}
                cy={Math.max(6, Math.min(106, mapCoord(telemetry.posZ)))}
                r="3.6"
                fill="#f59e0b"
              />
            </svg>
          </div>

          <button
            onClick={onTogglePause}
            className="pointer-events-auto bg-[#0b0f16]/90 border border-white/15 hover:border-amber-400 text-white p-2.5 rounded-xl transition-colors"
            title="توقف / منو"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Transient Toast */}
      {toastMsg && (
        <div className="mx-auto bg-[#0b0f16]/95 border border-emerald-400/50 text-emerald-300 px-4 py-2 rounded-xl text-xs font-bold">
          {toastMsg}
        </div>
      )}

      {/* Bottom Row: Quick Action Dock + Digital Speedometer Cluster */}
      <div className="flex items-end justify-between gap-3">
        {/* Quick Controls Dock (non-blocking at bottom edge) */}
        <div className="pointer-events-auto bg-[#0b0f16]/88 border border-white/12 rounded-xl p-1.5 flex flex-wrap items-center gap-1">
          <button
            onClick={onCycleCamera}
            className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-white flex items-center gap-1.5"
            title="تغییر دوربین (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span>{CAMERA_LABELS[telemetry.cameraMode]}</span>
          </button>
          <button
            onClick={onToggleHeadlights}
            className={`px-2 py-1.5 rounded-lg text-xs flex items-center gap-1 ${
              telemetry.headlightsOn ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/8 text-slate-200'
            }`}
            title="چراغ‌ها (L)"
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onHonk}
            className="px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-slate-200"
            title="بوق (H)"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleDoors}
            className={`px-2 py-1.5 rounded-lg text-xs ${
              telemetry.doorsOpen ? 'bg-amber-500 text-slate-950' : 'bg-white/8 text-slate-200'
            }`}
            title="درب‌ها (O)"
          >
            <DoorOpen className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleHood}
            className={`px-2 py-1.5 rounded-lg text-xs ${
              telemetry.hoodOpen ? 'bg-amber-500 text-slate-950' : 'bg-white/8 text-slate-200'
            }`}
            title="کاپوت (U)"
          >
            <Wrench className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onResetPos}
            className="px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-slate-200"
            title="بازگشت به میدان آزادی (R)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onReturnLobby}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-xs text-amber-300 flex items-center gap-1"
            title="بازگشت به گاراژ"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">گاراژ</span>
          </button>
        </div>

        {/* Speedometer & Telemetry Cluster */}
        <div
          className={`bg-[#0b0f16]/90 border border-white/12 rounded-2xl px-4 py-2.5 flex items-center gap-4 ${
            settings.touchControlsVisible ? 'mb-36 sm:mb-40' : ''
          }`}
        >
          {/* Fuel, Health, Dirt micro bars */}
          <div className="hidden sm:flex flex-col gap-1.5 text-[10px] text-slate-300 w-24">
            <div className="flex items-center justify-between gap-1">
              <Fuel className="w-3 h-3 text-emerald-400" />
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-400" style={{ width: `${telemetry.fuel}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <Wrench className="w-3 h-3 text-amber-400" />
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${telemetry.health}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <Droplets className="w-3 h-3 text-sky-400" />
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-sky-400" style={{ width: `${100 - telemetry.dirt}%` }} />
              </div>
            </div>
          </div>

          {/* Gear Box */}
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex flex-col items-center justify-center">
            <span className="text-[9px] text-amber-300">دنده</span>
            <span className="text-lg font-extrabold font-display text-amber-400 leading-none">
              {gearLabel}
            </span>
          </div>

          {/* Digital Speed + RPM */}
          <div className="min-w-[88px] text-left">
            <div className="flex items-baseline justify-end gap-1">
              <span className="text-3xl font-extrabold font-mono-num text-white leading-none">
                {telemetry.speedKmh}
              </span>
              <span className="text-[10px] text-slate-400">km/h</span>
            </div>
            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-1.5">
              <div
                className={`h-full transition-all duration-75 ${
                  rpmPct > 85 ? 'bg-rose-500' : rpmPct > 65 ? 'bg-amber-400' : 'bg-sky-400'
                }`}
                style={{ width: `${rpmPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono-num">
              <span>{telemetry.absActive ? 'ABS' : ''}</span>
              <span>{telemetry.rpm} RPM</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Finished Modal */}
      {telemetry.modeStatus.finished && (
        <div className="fixed inset-0 z-30 pointer-events-auto bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0e131b] border border-amber-400/40 rounded-2xl p-6 max-w-md w-full text-center space-y-4">
            <h2 className="text-xl font-extrabold text-amber-400">{telemetry.modeStatus.title}</h2>
            <p className="text-sm text-slate-200">{telemetry.modeStatus.objective}</p>
            {telemetry.modeStatus.rewardEarned > 0 && (
              <div className="bg-emerald-500/15 border border-emerald-400/30 rounded-xl py-3 text-emerald-300 font-bold font-mono-num">
                جایزه دریافتی: {formatToman(telemetry.modeStatus.rewardEarned)}
              </div>
            )}
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={onRestartMode}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 rounded-xl text-sm"
              >
                تکرار مرحله
              </button>
              <button
                onClick={onReturnLobby}
                className="flex-1 bg-white/10 hover:bg-white/20 text-white font-bold py-2.5 rounded-xl text-sm"
              >
                بازگشت به گاراژ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && !telemetry.modeStatus.finished && (
        <div className="fixed inset-0 z-30 pointer-events-auto bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0e131b] border border-white/15 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <h2 className="text-lg font-extrabold text-white text-center">توقف بازی</h2>

            <div className="space-y-2 text-xs">
              <div className="text-slate-400">زمان شبانه‌روز</div>
              <div className="flex gap-1.5">
                {(['day', 'sunset', 'night'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => onChangeTime(t)}
                    className={`flex-1 py-1.5 rounded-lg ${
                      settings.timeOfDay === t ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/8 text-slate-300'
                    }`}
                  >
                    {t === 'day' ? 'روز' : t === 'sunset' ? 'غروب' : 'شب'}
                  </button>
                ))}
              </div>

              <div className="text-slate-400 pt-1">آب‌وهوا</div>
              <div className="flex gap-1.5">
                {(['clear', 'rain', 'snow'] as const).map((w) => (
                  <button
                    key={w}
                    onClick={() => onChangeWeather(w)}
                    className={`flex-1 py-1.5 rounded-lg ${
                      settings.weather === w ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-white/8 text-slate-300'
                    }`}
                  >
                    {w === 'clear' ? 'آفتابی' : w === 'rain' ? 'بارانی' : 'برفی'}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-[11px] text-slate-400 bg-white/5 rounded-xl p-3 space-y-1">
              <div>حرکت: W A S D یا کلیدهای جهت</div>
              <div>ترمز دستی: Space · دوربین: C · چراغ: L</div>
              <div>بوق: H · درب/کاپوت: O / U · دنده دستی: E / Q</div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={onTogglePause}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 rounded-xl text-sm"
              >
                ادامه رانندگی
              </button>
              <button
                onClick={onReturnLobby}
                className="w-full bg-white/10 hover:bg-white/20 text-white font-bold py-2.5 rounded-xl text-sm"
              >
                بازگشت به گاراژ و لابی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
