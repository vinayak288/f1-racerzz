import { ArrowLeft, ArrowRight, Flame, Hand, Octagon } from 'lucide-react';
import { VehicleInput } from '@/engine/VehiclePhysics';

interface TouchControlsProps {
  onChange: (patch: Partial<VehicleInput>) => void;
}

export function TouchControls({ onChange }: TouchControlsProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-4 sm:hidden">
      {/* Left: Steering Pads */}
      <div className="pointer-events-auto flex gap-3">
        <button
          onPointerDown={() => onChange({ steer: 1 })}
          onPointerUp={() => onChange({ steer: 0 })}
          onPointerLeave={() => onChange({ steer: 0 })}
          onPointerCancel={() => onChange({ steer: 0 })}
          className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-black/65 text-white active:bg-[#00d2ff]/40"
          aria-label="Steer Left"
        >
          <ArrowLeft className="h-7 w-7" />
        </button>
        <button
          onPointerDown={() => onChange({ steer: -1 })}
          onPointerUp={() => onChange({ steer: 0 })}
          onPointerLeave={() => onChange({ steer: 0 })}
          onPointerCancel={() => onChange({ steer: 0 })}
          className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-black/65 text-white active:bg-[#00d2ff]/40"
          aria-label="Steer Right"
        >
          <ArrowRight className="h-7 w-7" />
        </button>
      </div>

      {/* Right: Nitro, Handbrake, Brake, Gas */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <div className="flex flex-col gap-2">
          <button
            onPointerDown={() => onChange({ nitro: true })}
            onPointerUp={() => onChange({ nitro: false })}
            onPointerLeave={() => onChange({ nitro: false })}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#00d2ff]/50 bg-[#00d2ff]/20 text-[#00d2ff] active:bg-[#00d2ff] active:text-black"
            aria-label="Nitro"
          >
            <Flame className="h-5 w-5" />
          </button>
          <button
            onPointerDown={() => onChange({ handbrake: true })}
            onPointerUp={() => onChange({ handbrake: false })}
            onPointerLeave={() => onChange({ handbrake: false })}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300 active:bg-amber-400 active:text-black"
            aria-label="Handbrake"
          >
            <Hand className="h-5 w-5" />
          </button>
        </div>

        <button
          onPointerDown={() => onChange({ brake: 1 })}
          onPointerUp={() => onChange({ brake: 0 })}
          onPointerLeave={() => onChange({ brake: 0 })}
          className="flex h-16 w-14 flex-col items-center justify-center rounded-2xl border border-rose-500/50 bg-rose-600/25 text-rose-200 active:bg-rose-500"
          aria-label="Brake or Reverse"
        >
          <Octagon className="h-5 w-5" />
          <span className="mt-0.5 text-[9px] font-bold">BRK</span>
        </button>

        <button
          onPointerDown={() => onChange({ throttle: 1 })}
          onPointerUp={() => onChange({ throttle: 0 })}
          onPointerLeave={() => onChange({ throttle: 0 })}
          className="flex h-20 w-16 flex-col items-center justify-center rounded-2xl border border-emerald-400/50 bg-emerald-500/30 font-display text-xs font-black text-white active:bg-emerald-500"
          aria-label="Accelerate"
        >
          GAS
        </button>
      </div>
    </div>
  );
}
