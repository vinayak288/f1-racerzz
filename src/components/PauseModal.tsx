import { Camera, Home, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface PauseModalProps {
  open: boolean;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onQuit: () => void;
}

export function PauseModal({
  open,
  muted,
  onResume,
  onRestart,
  onCycleCamera,
  onToggleMute,
  onQuit,
}: PauseModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="hud-panel w-full max-w-md rounded-2xl p-6">
        <div className="mb-1 text-xs font-bold uppercase tracking-[0.25em] text-[#ff2a3c]">
          RACE PAUSED
        </div>
        <h2 className="font-display text-2xl font-black text-white">PIT WALL MENU</h2>

        <div className="mt-5 space-y-2.5">
          <button
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3 font-display text-sm font-bold text-white shadow-lg"
          >
            <Play className="h-4 w-4" /> RESUME RACE
          </button>

          <button
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10"
          >
            <RotateCcw className="h-4 w-4 text-amber-400" /> Restart Session
          </button>

          <button
            onClick={onCycleCamera}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10"
          >
            <Camera className="h-4 w-4 text-[#00d2ff]" /> Switch Camera Angle
          </button>

          <button
            onClick={onToggleMute}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10"
          >
            {muted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" /> Unmute Audio
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-emerald-400" /> Mute Audio
              </>
            )}
          </button>

          <button
            onClick={onQuit}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            <Home className="h-4 w-4" /> Exit to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
