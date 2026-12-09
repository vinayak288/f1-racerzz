import { useNavigate } from 'react-router-dom';
import { Keyboard, LogOut, Monitor, Volume2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useGameStore } from '@/store/useGameStore';
import { GraphicsQuality } from '@shared/types';

export function SettingsPage() {
  const navigate = useNavigate();
  const { bundle, graphics, audio, updateGraphics, updateAudio, logout } = useGameStore();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-2xl font-black text-white">GAME &amp; ACCOUNT SETTINGS</h1>
          <p className="text-xs text-slate-400">
            Tune WebGL graphics performance, procedural audio mixer &amp; driving controls
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Graphics Settings */}
          <div className="hud-panel space-y-4 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 font-display text-sm font-black text-[#00d2ff]">
              <Monitor className="h-4 w-4" /> GRAPHICS &amp; PERFORMANCE
            </h2>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">
                Quality Preset
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => updateGraphics({ quality: q })}
                    className={`rounded-xl py-2 text-xs font-bold uppercase ${
                      graphics.quality === q
                        ? 'bg-[#00d2ff] text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {[
              ['shadows', 'Real-Time Shadows'],
              ['particles', 'Tire Smoke, Dust & Collision Sparks'],
              ['motionBlur', 'High-Speed Radial Motion Effect'],
              ['dynamicFov', 'Dynamic Speed FOV Scaling'],
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(graphics[key as keyof typeof graphics])}
                  onChange={(e) => updateGraphics({ [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#00d2ff]"
                />
              </label>
            ))}
          </div>

          {/* Audio Settings */}
          <div className="hud-panel space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-sm font-black text-[#ff6b00]">
                <Volume2 className="h-4 w-4" /> AUDIO MIXER
              </h2>
              <button
                onClick={() => updateAudio({ muted: !audio.muted })}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  audio.muted ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {audio.muted ? 'MUTED' : 'SOUND ON'}
              </button>
            </div>

            {[
              ['masterVolume', 'Master Volume'],
              ['engineVolume', 'Engine & Exhaust Note'],
              ['sfxVolume', 'Tire Screech, Collisions & Nitro'],
              ['musicVolume', 'Synthwave Race Beat'],
            ].map(([key, label]) => (
              <div key={key}>
                <div className="mb-1 flex justify-between text-xs text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono-tech">
                    {Math.round(Number(audio[key as keyof typeof audio]) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={Number(audio[key as keyof typeof audio])}
                  onChange={(e) => updateAudio({ [key]: Number(e.target.value) })}
                  className="w-full accent-[#ff6b00]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Keyboard Controls Reference */}
        <div className="hud-panel rounded-2xl p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-black text-white">
            <Keyboard className="h-4 w-4 text-[#ff2a3c]" /> PC KEYBOARD &amp; MOBILE CONTROLS
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['W / ↑', 'Accelerate'],
              ['S / ↓', 'Brake / Reverse'],
              ['A / D or ← / →', 'Steer Left / Right'],
              ['SPACE', 'Handbrake / Drift'],
              ['SHIFT', 'Nitro Boost'],
              ['C', 'Switch Camera (4 Views)'],
              ['R', 'Reset Car to Track'],
              ['ESC', 'Pause Menu'],
              ['Touchscreen', 'On-screen Steering & Pedals'],
            ].map(([k, desc]) => (
              <div key={k} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
                <div className="font-mono-tech font-bold text-[#00d2ff]">{k}</div>
                <div className="mt-0.5 text-slate-300">{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {bundle && (
          <div className="hud-panel flex items-center justify-between rounded-2xl p-5">
            <div>
              <div className="text-xs font-bold text-slate-400">ACTIVE SESSION</div>
              <div className="font-display text-base font-black text-white">
                {bundle.profile.username} ({bundle.profile.playerTag})
              </div>
            </div>
            <button
              onClick={() => void handleLogout()}
              className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" /> SIGN OUT
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
