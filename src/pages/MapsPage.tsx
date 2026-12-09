import { useNavigate } from 'react-router-dom';
import { Award, CheckCircle2, Flag, Play, ShieldAlert, Timer } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { formatRaceTime } from '@/components/RacingHUD';
import { useGameStore } from '@/store/useGameStore';
import { MAPS } from '@shared/maps';
import { buildTrackSpline } from '@shared/trackMath';
import { GameMode, MapConfig } from '@shared/types';

function TrackSilhouettePreview({ map }: { map: MapConfig }) {
  const spline = buildTrackSpline(map.controlPoints, 120);
  const { minX, maxX, minZ, maxZ } = spline.bounds;
  const pad = 30;
  const w = Math.max(1, maxX - minX + pad * 2);
  const h = Math.max(1, maxZ - minZ + pad * 2);
  const scale = Math.min(180 / w, 110 / h);

  const d =
    spline.samples
      .filter((_, idx) => idx % 2 === 0)
      .map((s, idx) => {
        const px = (s.point.x - minX + pad) * scale + (180 - w * scale) * 0.5;
        const py = (s.point.z - minZ + pad) * scale + (110 - h * scale) * 0.5;
        return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  return (
    <svg viewBox="0 0 180 110" className="h-28 w-full rounded-xl bg-black/40 p-2">
      <path d={d} fill="none" stroke={map.theme.curbPrimary} strokeWidth="5" strokeLinejoin="round" opacity="0.45" />
      <path d={d} fill="none" stroke="#f8fafc" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

const MODES: { id: GameMode; label: string }[] = [
  { id: 'solo_ai', label: 'Solo vs AI' },
  { id: 'time_trial', label: 'Time Trial' },
  { id: 'challenge', label: 'Map Challenge' },
  { id: 'free_roam', label: 'Free Roam' },
];

export function MapsPage() {
  const navigate = useNavigate();
  const {
    bundle,
    selectedMapId,
    setSelectedMapId,
    selectedMode,
    setSelectedMode,
    selectedLaps,
    setSelectedLaps,
    aiCount,
    setAiCount,
    damageEnabled,
    setDamageEnabled,
  } = useGameStore();

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-black text-white">CIRCUITS &amp; ENVIRONMENTS</h1>
            <p className="text-xs text-slate-400">
              Choose your map, mode, laps &amp; AI grid settings before hitting the tarmac
            </p>
          </div>
          <button
            onClick={() => navigate('/race')}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-7 py-3 font-display text-xs font-black tracking-wider text-white shadow-lg"
          >
            <Play className="h-4 w-4 fill-white" /> START RACE
          </button>
        </div>

        {/* Race Session Configuration Bar */}
        <div className="hud-panel mb-6 grid gap-4 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase text-slate-400">
              Game Mode
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedMode(m.id)}
                  className={`rounded-lg py-1.5 text-[11px] font-bold ${
                    selectedMode === m.id
                      ? 'bg-[#ff2a3c] text-white'
                      : 'border border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase text-slate-400">
              Laps ({selectedLaps})
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={selectedLaps}
              onChange={(e) => setSelectedLaps(Number(e.target.value))}
              className="w-full accent-[#00d2ff]"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>1 Lap</span>
              <span>5 Laps</span>
              <span>10 Laps</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase text-slate-400">
              AI Opponents ({aiCount})
            </label>
            <input
              type="range"
              min={1}
              max={7}
              value={aiCount}
              onChange={(e) => setAiCount(Number(e.target.value))}
              className="w-full accent-[#ff6b00]"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>1v1 Duel</span>
              <span>Full 8-Car Grid</span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <ShieldAlert className="h-4 w-4 text-amber-400" /> Vehicle Damage
              </div>
              <div className="text-[10px] text-slate-400">
                Crash deformation &amp; speed loss
              </div>
            </div>
            <button
              onClick={() => setDamageEnabled(!damageEnabled)}
              className={`rounded-lg px-3 py-1.5 text-xs font-black ${
                damageEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-300'
              }`}
            >
              {damageEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* 6 Maps Grid */}
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {MAPS.map((m) => {
            const selected = m.id === selectedMapId;
            const pb = bundle?.stats.bestLapMsByMap[m.id] ?? null;
            return (
              <div
                key={m.id}
                onClick={() => {
                  setSelectedMapId(m.id);
                  setSelectedLaps(m.defaultLaps);
                }}
                className={`cursor-pointer rounded-2xl border p-5 transition ${
                  selected
                    ? 'border-[#00d2ff] bg-[#00d2ff]/10 shadow-xl shadow-[#00d2ff]/10'
                    : 'border-white/10 bg-[#0d1320] hover:border-white/25'
                }`}
              >
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      {m.difficulty} • {m.lengthKm} KM
                    </span>
                    <h3 className="mt-1.5 font-display text-lg font-black text-white">{m.name}</h3>
                    <div className="text-[11px] text-[#00d2ff]">{m.subtitle}</div>
                  </div>
                  {selected && <CheckCircle2 className="h-5 w-5 text-[#00d2ff]" />}
                </div>

                <TrackSilhouettePreview map={m} />

                <p className="mt-3 text-xs leading-relaxed text-slate-300">{m.description}</p>

                <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-bold uppercase">
                  {m.hasTraffic && (
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">
                      Live Traffic
                    </span>
                  )}
                  {m.hasPitLane && (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                      Pit Lane Repair
                    </span>
                  )}
                  {m.hasTunnel && (
                    <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-cyan-300">
                      Mountain Tunnel
                    </span>
                  )}
                  {m.isNight && (
                    <span className="rounded bg-purple-500/20 px-2 py-0.5 text-purple-300">
                      Headlights + Neon
                    </span>
                  )}
                  {m.hasDust && (
                    <span className="rounded bg-orange-500/15 px-2 py-0.5 text-orange-300">
                      Desert Sand Dust
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                  <span className="flex items-center gap-1 text-slate-400">
                    <Timer className="h-3.5 w-3.5 text-emerald-400" />
                    PB: <strong className="font-mono-tech text-white">{formatRaceTime(pb)}</strong>
                  </span>
                  <span className="flex items-center gap-1 text-amber-300">
                    <Award className="h-3.5 w-3.5" /> {m.challengeTitle}
                  </span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMapId(m.id);
                    navigate('/race');
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-[#ff2a3c]"
                >
                  <Flag className="h-3.5 w-3.5" /> Race {m.name}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
