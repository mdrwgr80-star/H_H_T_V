import React from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { InputState } from '../engine/DrivingEngine';

interface TouchControlsProps {
  visible: boolean;
  isManual: boolean;
  onInput: (partial: Partial<InputState>) => void;
  onShiftGear: (delta: 1 | -1) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  isManual,
  onInput,
  onShiftGear,
}) => {
  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-14 z-20 pointer-events-none px-4 flex items-end justify-between">
      {/* Right side in RTL = Steering Right/Left Pads */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          onPointerDown={() => onInput({ steer: -1 })}
          onPointerUp={() => onInput({ steer: 0 })}
          onPointerLeave={() => onInput({ steer: 0 })}
          onPointerCancel={() => onInput({ steer: 0 })}
          className="w-16 h-16 rounded-2xl bg-[#0d1118]/85 active:bg-amber-500 active:text-slate-950 border border-white/20 text-white flex items-center justify-center"
          aria-label="فرمان راست"
        >
          <ArrowRight className="w-7 h-7" />
        </button>
        <button
          onPointerDown={() => onInput({ steer: 1 })}
          onPointerUp={() => onInput({ steer: 0 })}
          onPointerLeave={() => onInput({ steer: 0 })}
          onPointerCancel={() => onInput({ steer: 0 })}
          className="w-16 h-16 rounded-2xl bg-[#0d1118]/85 active:bg-amber-500 active:text-slate-950 border border-white/20 text-white flex items-center justify-center"
          aria-label="فرمان چپ"
        >
          <ArrowLeft className="w-7 h-7" />
        </button>
      </div>

      {/* Left side in RTL = Gas, Brake, Handbrake, Manual Shift */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        {isManual && (
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => onShiftGear(1)}
              className="w-11 h-10 rounded-xl bg-[#0d1118]/90 border border-white/20 text-amber-400 flex items-center justify-center"
              title="دنده بالا"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <button
              onClick={() => onShiftGear(-1)}
              className="w-11 h-10 rounded-xl bg-[#0d1118]/90 border border-white/20 text-slate-200 flex items-center justify-center"
              title="دنده پایین"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        )}

        <button
          onPointerDown={() => onInput({ handbrake: true })}
          onPointerUp={() => onInput({ handbrake: false })}
          onPointerLeave={() => onInput({ handbrake: false })}
          onPointerCancel={() => onInput({ handbrake: false })}
          className="w-14 h-14 rounded-2xl bg-[#0d1118]/85 active:bg-amber-500 active:text-slate-950 border border-amber-400/40 text-amber-300 text-xs font-extrabold"
        >
          دستی
        </button>

        <button
          onPointerDown={() => onInput({ brake: 1 })}
          onPointerUp={() => onInput({ brake: 0 })}
          onPointerLeave={() => onInput({ brake: 0 })}
          onPointerCancel={() => onInput({ brake: 0 })}
          className="w-16 h-20 rounded-2xl bg-rose-600/80 active:bg-rose-500 border border-rose-300/40 text-white text-xs font-extrabold"
        >
          ترمز
        </button>

        <button
          onPointerDown={() => onInput({ throttle: 1 })}
          onPointerUp={() => onInput({ throttle: 0 })}
          onPointerLeave={() => onInput({ throttle: 0 })}
          onPointerCancel={() => onInput({ throttle: 0 })}
          className="w-16 h-24 rounded-2xl bg-emerald-500/85 active:bg-emerald-400 border border-emerald-200/40 text-slate-950 text-sm font-extrabold"
        >
          گاز
        </button>
      </div>
    </div>
  );
};
