import { Award, CheckCircle2, Lock, Trophy } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useGameStore } from '@/store/useGameStore';
import { ACHIEVEMENTS, getDailyChallenges } from '@shared/progression';

export function AchievementsPage() {
  const { bundle } = useGameStore();
  const stats = bundle?.stats ?? {
    totalRaces: 0,
    wins: 0,
    losses: 0,
    podiums: 0,
    bestLapMsByMap: {},
    topSpeedKmh: 0,
    totalDrifts: 0,
    totalCrashes: 0,
    userId: '',
  };

  const daily = getDailyChallenges(stats);

  const getMetricValue = (metric: string): number => {
    if (metric === 'races') return stats.totalRaces;
    if (metric === 'wins') return stats.wins;
    if (metric === 'top_speed') return stats.topSpeedKmh;
    if (metric === 'distance_km') return Math.floor(bundle?.profile.totalDistanceKm ?? 0);
    if (metric === 'cars_unlocked') return bundle?.unlockedCars.length ?? 3;
    return 0;
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-2xl font-black text-white">
            ACHIEVEMENTS &amp; DAILY CHALLENGES
          </h1>
          <p className="text-xs text-slate-400">
            Earn bonus XP and Credits to unlock hypercars and Formula machinery
          </p>
        </div>

        {/* Daily Challenges */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-black uppercase tracking-wider text-amber-400">
            <Trophy className="h-4 w-4" /> DAILY CHALLENGES
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {daily.map((d) => (
              <div key={d.id} className="hud-panel rounded-2xl p-5">
                <div className="flex items-start justify-between">
                  <h3 className="font-display text-base font-bold text-white">{d.title}</h3>
                  {d.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <span className="font-mono-tech text-xs text-amber-300">
                      {d.progress}/{d.target}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{d.description}</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                    style={{ width: `${Math.min(100, (d.progress / d.target) * 100)}%` }}
                  />
                </div>
                <div className="mt-3 flex gap-3 text-[11px] font-bold">
                  <span className="text-[#00d2ff]">+{d.xpReward} XP</span>
                  <span className="text-amber-300">+{d.creditReward} CR</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Career Achievements */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-black uppercase tracking-wider text-[#00d2ff]">
            <Award className="h-4 w-4" /> CAREER MILESTONES
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ACHIEVEMENTS.map((ach) => {
              const saved = bundle?.achievements.find((a) => a.achievementId === ach.id);
              const val = Math.max(saved?.progress ?? 0, getMetricValue(ach.metric));
              const unlocked = Boolean(saved?.unlockedAt) || val >= ach.targetValue;
              const pct = Math.min(100, Math.round((val / ach.targetValue) * 100));

              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl border p-5 ${
                    unlocked
                      ? 'border-emerald-400/50 bg-emerald-500/10'
                      : 'border-white/10 bg-[#0d1320]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-white/10 p-2 text-amber-400">
                      {unlocked ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <Lock className="h-5 w-5 text-slate-500" />}
                    </span>
                    <span className="font-mono-tech text-xs text-slate-400">
                      {Math.min(val, ach.targetValue)} / {ach.targetValue}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-sm font-bold text-white">{ach.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">{ach.description}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${unlocked ? 'bg-emerald-400' : 'bg-[#ff2a3c]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-3 flex gap-2 text-[10px] font-bold">
                    <span className="text-[#00d2ff]">+{ach.xpReward} XP</span>
                    <span className="text-amber-300">+{ach.creditReward} CR</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
