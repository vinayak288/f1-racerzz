import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Car,
  Compass,
  Flag,
  MapPin,
  Paintbrush,
  Play,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CarPreviewCanvas } from '@/components/CarPreviewCanvas';
import { apiJoinRoom, apiListRooms } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { CAR_MAP, CARS } from '@shared/cars';
import { MAP_CONFIG_BY_ID } from '@shared/maps';
import { getDailyChallenges, getLevelProgress } from '@shared/progression';
import { GameMode } from '@shared/types';

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    token,
    bundle,
    selectedCarId,
    selectedMapId,
    setSelectedMode,
    setActiveRoom,
    getCarCustomization,
  } = useGameStore();

  const car = CAR_MAP[selectedCarId] ?? CARS[0];
  const map = MAP_CONFIG_BY_ID[selectedMapId];
  const cust = getCarCustomization(car.id);
  const lvl = getLevelProgress(bundle?.profile.xp ?? 0);
  const daily = getDailyChallenges(
    bundle?.stats ?? { totalRaces: 0, wins: 0, topSpeedKmh: 0, bestLapMsByMap: {} }
  );

  const launchMode = (mode: GameMode) => {
    setSelectedMode(mode);
    navigate('/race');
  };

  const handleQuickRace = async () => {
    if (token) {
      try {
        const rooms = await apiListRooms();
        const open = rooms.find(
          (r) => r.status === 'waiting' && !r.hasPassword && r.players.length < r.maxPlayers
        );
        if (open) {
          const joined = await apiJoinRoom(token, {
            roomCode: open.roomCode,
            carId: selectedCarId,
            customization: getCarCustomization(selectedCarId),
          });
          setActiveRoom(joined);
          navigate('/multiplayer');
          return;
        }
      } catch {
        // Fallback to instant AI grid race
      }
    }
    launchMode('quick_race');
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top Hero: Active Car Showroom + Driver Rank Card */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0b101b] lg:col-span-8">
            <CarPreviewCanvas car={car} customization={cust} className="h-[320px] sm:h-[380px]" />
            <div className="pointer-events-none absolute left-4 top-4 rounded-xl border border-white/15 bg-black/70 px-4 py-2 backdrop-blur">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#00d2ff]">
                EQUIPPED MACHINE • {car.category}
              </div>
              <div className="font-display text-xl font-black text-white">{car.name}</div>
            </div>
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-black/75 p-3.5 backdrop-blur">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  SELECTED CIRCUIT
                </div>
                <div className="font-display text-sm font-bold text-white">
                  {map.name} <span className="text-xs text-[#ff6b00]">• {map.difficulty}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/customize"
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
                >
                  <Paintbrush className="h-3.5 w-3.5 text-[#00d2ff]" /> Customize
                </Link>
                <button
                  onClick={() => launchMode('solo_ai')}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-5 py-2 font-display text-xs font-black text-white shadow-lg"
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> RACE NOW
                </button>
              </div>
            </div>
          </div>

          {/* Driver Progression Card */}
          <div className="hud-panel flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={bundle?.profile.avatarUrl}
                    alt="Driver avatar"
                    className="h-12 w-12 rounded-xl border border-[#00d2ff]/40 bg-slate-900"
                  />
                  <div>
                    <div className="font-display text-lg font-black text-white">
                      {bundle?.profile.username ?? 'Racer'}
                    </div>
                    <div className="font-mono-tech text-xs text-slate-400">
                      {bundle?.profile.playerTag ?? 'APX-GUEST'}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[#ff2a3c]/40 bg-[#ff2a3c]/15 px-3 py-1.5 text-center">
                  <div className="text-[10px] font-bold text-[#ff2a3c]">LEVEL</div>
                  <div className="font-display text-xl font-black text-white">{lvl.level}</div>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-bold text-slate-300">XP PROGRESS</span>
                  <span className="font-mono-tech text-[#00d2ff]">
                    {lvl.currentLevelXp} / {lvl.nextLevelXp} XP
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#ff2a3c] to-[#00d2ff]"
                    style={{ width: `${lvl.progressPct}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="font-display text-lg font-black text-white">
                    {bundle?.stats.wins ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-400">WINS</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="font-display text-lg font-black text-[#00d2ff]">
                    {bundle?.unlockedCars.length ?? 3}/17
                  </div>
                  <div className="text-[10px] text-slate-400">CARS</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="font-display text-lg font-black text-amber-400">
                    {bundle?.stats.topSpeedKmh ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-400">TOP KM/H</div>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-400" /> DAILY CHALLENGES
                </span>
                <Link to="/achievements" className="text-[#00d2ff] hover:underline">
                  View All
                </Link>
              </div>
              {daily.slice(0, 2).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{d.title}</div>
                    <div className="text-[10px] text-slate-400">{d.description}</div>
                  </div>
                  <span
                    className={`font-mono-tech text-[11px] font-bold ${
                      d.completed ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {d.completed ? 'DONE' : `+${d.xpReward} XP`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Game Modes Hub */}
        <div>
          <h2 className="mb-3 font-display text-sm font-black uppercase tracking-[0.2em] text-slate-400">
            SELECT RACE MODE
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <button
              onClick={() => launchMode('solo_ai')}
              className="group rounded-2xl border border-[#ff2a3c]/40 bg-gradient-to-br from-[#ff2a3c]/20 to-[#0d1320] p-5 text-left transition hover:border-[#ff2a3c]"
            >
              <Flag className="mb-3 h-6 w-6 text-[#ff2a3c]" />
              <div className="font-display text-base font-black text-white">SOLO VS AI</div>
              <p className="mt-1 text-xs text-slate-400">
                Race up to 7 smart AI rivals for XP, Credits, and podium glory.
              </p>
            </button>

            <button
              onClick={() => navigate('/multiplayer')}
              className="group rounded-2xl border border-[#00d2ff]/40 bg-gradient-to-br from-[#00d2ff]/20 to-[#0d1320] p-5 text-left transition hover:border-[#00d2ff]"
            >
              <Users className="mb-3 h-6 w-6 text-[#00d2ff]" />
              <div className="font-display text-base font-black text-white">MULTIPLAYER</div>
              <p className="mt-1 text-xs text-slate-400">
                Create private rooms, invite friends with a code &amp; battle live.
              </p>
            </button>

            <button
              onClick={() => void handleQuickRace()}
              className="group rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/15 to-[#0d1320] p-5 text-left transition hover:border-amber-400"
            >
              <Zap className="mb-3 h-6 w-6 text-amber-400" />
              <div className="font-display text-base font-black text-white">QUICK RACE</div>
              <p className="mt-1 text-xs text-slate-400">
                Instant grid start on your active map against competitive opponents.
              </p>
            </button>

            <button
              onClick={() => launchMode('time_trial')}
              className="group rounded-2xl border border-white/15 bg-[#0d1320] p-5 text-left transition hover:border-emerald-400/60"
            >
              <Timer className="mb-3 h-6 w-6 text-emerald-400" />
              <div className="font-display text-base font-black text-white">TIME TRIAL</div>
              <p className="mt-1 text-xs text-slate-400">
                Hot-lap against sector deltas to set leaderboard lap records.
              </p>
            </button>

            <button
              onClick={() => launchMode('free_roam')}
              className="group rounded-2xl border border-white/15 bg-[#0d1320] p-5 text-left transition hover:border-purple-400/60"
            >
              <Compass className="mb-3 h-6 w-6 text-purple-400" />
              <div className="font-display text-base font-black text-white">FREE ROAM</div>
              <p className="mt-1 text-xs text-slate-400">
                Test top speed, drifting, and explore any 3D map with zero timers.
              </p>
            </button>
          </div>
        </div>

        {/* Quick Shortcuts */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            to="/garage"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0d1320] p-4 hover:border-white/25"
          >
            <div className="flex items-center gap-3">
              <Car className="h-5 w-5 text-[#ff6b00]" />
              <div>
                <div className="font-display text-sm font-bold text-white">Car Garage (17 Cars)</div>
                <div className="text-xs text-slate-400">Unlock &amp; inspect supercar specs</div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#00d2ff]">OPEN →</span>
          </Link>

          <Link
            to="/maps"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0d1320] p-4 hover:border-white/25"
          >
            <div className="flex items-center gap-3">
              <MapPin className="h-5 w-5 text-emerald-400" />
              <div>
                <div className="font-display text-sm font-bold text-white">6 Racing Maps</div>
                <div className="text-xs text-slate-400">Configure laps, AI &amp; track</div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#00d2ff]">OPEN →</span>
          </Link>

          <Link
            to="/leaderboard"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0d1320] p-4 hover:border-white/25"
          >
            <div className="flex items-center gap-3">
              <Trophy className="h-5 w-5 text-amber-400" />
              <div>
                <div className="font-display text-sm font-bold text-white">Global Leaderboard</div>
                <div className="text-xs text-slate-400">Compare wins, XP &amp; lap times</div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#00d2ff]">OPEN →</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
