import { useEffect, useState } from 'react';
import { Globe, Timer, Trophy, Users } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { formatRaceTime } from '@/components/RacingHUD';
import { apiFetchLeaderboard } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { CAR_MAP } from '@shared/cars';
import { MAPS } from '@shared/maps';
import { LeaderboardEntry, MapId } from '@shared/types';

export function LeaderboardPage() {
  const { bundle } = useGameStore();
  const [tab, setTab] = useState<'global' | 'friends' | 'laps'>('global');
  const [mapId, setMapId] = useState<MapId>('circuit');
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const friendIds =
          tab === 'friends' && bundle
            ? [bundle.profile.userId, ...bundle.friendIds]
            : undefined;
        const data = await apiFetchLeaderboard(tab === 'laps' ? mapId : undefined, friendIds);
        if (tab === 'laps') {
          data.sort((a, b) => (a.bestLapMs ?? 9e9) - (b.bestLapMs ?? 9e9));
        }
        setRows(data);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [tab, mapId, bundle]);

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-black text-white">CHAMPIONSHIP STANDINGS</h1>
            <p className="text-xs text-slate-400">
              Global ranks, friends rivalries, and verified circuit lap records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTab('global')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === 'global'
                  ? 'bg-[#ff2a3c] text-white'
                  : 'border border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <Globe className="h-3.5 w-3.5" /> Global XP &amp; Wins
            </button>
            <button
              onClick={() => setTab('friends')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === 'friends'
                  ? 'bg-[#00d2ff] text-slate-950'
                  : 'border border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Friends
            </button>
            <button
              onClick={() => setTab('laps')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === 'laps'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <Timer className="h-3.5 w-3.5" /> Best Lap Times
            </button>

            {tab === 'laps' && (
              <select
                value={mapId}
                onChange={(e) => setMapId(e.target.value as MapId)}
                className="rounded-xl border border-white/15 bg-[#0d1320] px-3 py-2 text-xs font-bold text-white"
              >
                {MAPS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="hud-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">XP</th>
                  <th className="px-4 py-3">Wins</th>
                  <th className="px-4 py-3">Win %</th>
                  <th className="px-4 py-3">Favorite Car</th>
                  {tab === 'laps' && <th className="px-4 py-3">Best Lap</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loading && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      Loading standings...
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      <Trophy className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                      No leaderboard entries recorded yet. Complete races while signed in to climb the board!
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((r, i) => (
                    <tr
                      key={r.userId}
                      className={
                        r.userId === bundle?.profile.userId ? 'bg-[#00d2ff]/10' : 'hover:bg-white/5'
                      }
                    >
                      <td className="px-4 py-3 font-display font-black text-amber-300">
                        #{i + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={r.avatarUrl}
                            alt={r.username}
                            className="h-7 w-7 rounded-full bg-slate-800"
                          />
                          <div>
                            <div className="font-bold text-white">{r.username}</div>
                            <div className="font-mono-tech text-[10px] text-slate-500">
                              {r.playerTag}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-tech font-bold text-[#00d2ff]">
                        LVL {r.level}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-slate-200">
                        {r.xp.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-emerald-400">{r.wins}</td>
                      <td className="px-4 py-3 font-mono-tech text-slate-300">{r.winRate}%</td>
                      <td className="px-4 py-3 text-slate-300">
                        {CAR_MAP[r.favoriteCarId]?.name ?? r.favoriteCarId}
                      </td>
                      {tab === 'laps' && (
                        <td className="px-4 py-3 font-mono-tech font-bold text-emerald-400">
                          {formatRaceTime(r.bestLapMs)}
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
