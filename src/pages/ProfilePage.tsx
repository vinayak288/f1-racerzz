import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, Save, UserPlus } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { formatRaceTime } from '@/components/RacingHUD';
import { apiAddFriend } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { CAR_MAP } from '@shared/cars';
import { MAPS } from '@shared/maps';
import { getLevelProgress } from '@shared/progression';

const AVATAR_SEEDS = ['apex', 'turbo', 'drift', 'monza', 'nitro', 'formula'];

export function ProfilePage() {
  const { token, bundle, isGuest, updateProfile, hydrateAuth } = useGameStore();
  const [username, setUsername] = useState(bundle?.profile.username ?? '');
  const [avatarUrl, setAvatarUrl] = useState(bundle?.profile.avatarUrl ?? '');
  const [friendTag, setFriendTag] = useState('');
  const [copiedTag, setCopiedTag] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (bundle) {
      setUsername(bundle.profile.username);
      setAvatarUrl(bundle.profile.avatarUrl);
    }
  }, [bundle]);

  if (!bundle) {
    return (
      <div className="min-h-screen bg-[#06080d] text-slate-100">
        <Navbar />
        <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-slate-400">
          Please log in to view your driver profile.
        </div>
      </div>
    );
  }

  const lvl = getLevelProgress(bundle.profile.xp);
  const winPct =
    bundle.stats.totalRaces > 0
      ? Math.round((bundle.stats.wins / bundle.stats.totalRaces) * 100)
      : 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    await updateProfile({ username, avatarUrl });
    setMsg('Profile updated!');
  };

  const handleAddFriend = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || isGuest) {
      setMsg('Log in with a registered account to add friends.');
      return;
    }
    try {
      await apiAddFriend(token, friendTag);
      await hydrateAuth();
      setFriendTag('');
      setMsg('Friend added to your rivals list!');
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="hud-panel flex flex-wrap items-center justify-between gap-5 rounded-2xl p-6">
          <div className="flex items-center gap-4">
            <img
              src={avatarUrl || bundle.profile.avatarUrl}
              alt={bundle.profile.username}
              className="h-20 w-20 rounded-2xl border-2 border-[#00d2ff]/50 bg-slate-900"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-2xl font-black text-white">
                  {bundle.profile.username}
                </h1>
                <span className="rounded-lg bg-[#ff2a3c] px-2.5 py-0.5 font-display text-xs font-black text-white">
                  LVL {lvl.level}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 font-mono-tech text-xs text-slate-400">
                <span>ID: {bundle.profile.playerTag}</span>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(bundle.profile.playerTag);
                    setCopiedTag(true);
                    setTimeout(() => setCopiedTag(false), 1800);
                  }}
                  className="text-[#00d2ff] hover:underline"
                >
                  {copiedTag ? <Check className="inline h-3.5 w-3.5" /> : <Copy className="inline h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="mt-2 w-60">
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#ff2a3c] to-[#00d2ff]"
                    style={{ width: `${lvl.progressPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-400">
                  {bundle.profile.xp.toLocaleString()} Total XP • {bundle.profile.credits.toLocaleString()} CR
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center sm:grid-cols-6">
            {[
              ['RACES', bundle.stats.totalRaces],
              ['WINS', bundle.stats.wins],
              ['LOSSES', bundle.stats.losses],
              ['WIN %', `${winPct}%`],
              ['KM DRIVEN', bundle.profile.totalDistanceKm],
              ['TOP KM/H', bundle.stats.topSpeedKmh],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <div className="font-display text-lg font-black text-white">{val}</div>
                <div className="text-[10px] text-slate-400">{label}</div>
              </div>
            ))}
          </div>
        </div>

        {msg && (
          <div className="rounded-xl border border-[#00d2ff]/40 bg-[#00d2ff]/10 px-4 py-2.5 text-xs text-[#00d2ff]">
            {msg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Edit Profile & Avatar */}
          <form onSubmit={handleSave} className="hud-panel space-y-4 rounded-2xl p-5 lg:col-span-5">
            <h2 className="font-display text-sm font-black uppercase text-white">
              CUSTOMIZE DRIVER PROFILE
            </h2>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-400">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-400">
                Choose Avatar
              </label>
              <div className="flex flex-wrap gap-2">
                {AVATAR_SEEDS.map((seed) => {
                  const url = `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${seed}`;
                  return (
                    <button
                      type="button"
                      key={seed}
                      onClick={() => setAvatarUrl(url)}
                      className={`overflow-hidden rounded-xl border p-1 ${
                        avatarUrl === url ? 'border-[#00d2ff] bg-[#00d2ff]/15' : 'border-white/10'
                      }`}
                    >
                      <img src={url} alt={seed} className="h-10 w-10 rounded-lg" />
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff2a3c] py-2.5 font-display text-xs font-bold text-white"
            >
              <Save className="h-4 w-4" /> SAVE PROFILE
            </button>

            <div className="border-t border-white/10 pt-4">
              <label className="mb-1.5 block text-xs font-bold text-slate-400">
                Add Friend by Player ID Tag
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={friendTag}
                  onChange={(e) => setFriendTag(e.target.value.toUpperCase())}
                  placeholder="APX-1A2B3"
                  className="flex-1 rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 font-mono-tech text-xs text-white"
                />
                <button
                  type="button"
                  onClick={(e) => void handleAddFriend(e)}
                  className="flex items-center gap-1 rounded-xl bg-[#00d2ff] px-3 py-2 text-xs font-bold text-slate-950"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>
          </form>

          {/* Best Lap Records & Unlocked Cars */}
          <div className="space-y-5 lg:col-span-7">
            <div className="hud-panel rounded-2xl p-5">
              <h2 className="mb-3 font-display text-sm font-black uppercase text-[#00d2ff]">
                PERSONAL BEST LAP RECORDS
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MAPS.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-white">{m.name}</span>
                    <span className="font-mono-tech font-bold text-emerald-400">
                      {formatRaceTime(bundle.stats.bestLapMsByMap[m.id] ?? null)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="hud-panel rounded-2xl p-5">
              <h2 className="mb-3 font-display text-sm font-black uppercase text-amber-400">
                UNLOCKED GARAGE ({bundle.unlockedCars.length}/17)
              </h2>
              <div className="flex flex-wrap gap-2">
                {bundle.unlockedCars.map((cid) => (
                  <span
                    key={cid}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200"
                  >
                    {CAR_MAP[cid]?.name ?? cid}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
