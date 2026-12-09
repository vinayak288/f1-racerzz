import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiCreateRoom } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';
import { MAPS } from '@shared/maps';
import { MapId, MultiplayerRaceType } from '@shared/types';

export function CreateRoomPage() {
  const navigate = useNavigate();
  const {
    token,
    bundle,
    selectedCarId,
    selectedMapId,
    getCarCustomization,
    setActiveRoom,
    clearChat,
  } = useGameStore();

  const [name, setName] = useState(`${bundle?.profile.username || 'Apex'}'s Grand Prix`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [mapId, setMapId] = useState<MapId>(selectedMapId);
  const [raceType, setRaceType] = useState<MultiplayerRaceType>('circuit');
  const [laps, setLaps] = useState(3);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [damageEnabled, setDamageEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      navigate('/login');
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const room = await apiCreateRoom(token, {
        name,
        isPrivate,
        password: password || undefined,
        mapId,
        raceType,
        laps,
        maxPlayers,
        damageEnabled,
        carId: selectedCarId,
        customization: getCarCustomization(selectedCarId),
      });
      clearChat();
      setActiveRoom(room);
      navigate('/multiplayer');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <Link to="/multiplayer" className="text-xs font-bold text-slate-400 hover:text-white">
          ← Back to Multiplayer Lobby
        </Link>

        <div className="hud-panel mt-4 rounded-2xl p-6">
          <h1 className="font-display text-2xl font-black text-white">CREATE MULTIPLAYER ROOM</h1>
          <p className="mt-1 text-xs text-slate-400">
            Configure track rules, privacy, and invite code for your online race
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                Room Name
              </label>
              <input
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                  Circuit Map
                </label>
                <select
                  value={mapId}
                  onChange={(e) => setMapId(e.target.value as MapId)}
                  className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white"
                >
                  {MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                  Race Mode
                </label>
                <select
                  value={raceType}
                  onChange={(e) => setRaceType(e.target.value as MultiplayerRaceType)}
                  className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white"
                >
                  <option value="circuit">Circuit Race</option>
                  <option value="time_attack">Time Attack</option>
                  <option value="free_roam">Free Roam Cruise</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                  Laps ({laps})
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={laps}
                  onChange={(e) => setLaps(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                  Max Drivers ({maxPlayers})
                </label>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-bold">
                <span>Private Room (Invite Code Only)</span>
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#ff2a3c]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-bold">
                <span>Collision Damage</span>
                <input
                  type="checkbox"
                  checked={damageEnabled}
                  onChange={(e) => setDamageEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#00d2ff]"
                />
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                Room Password (Optional)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank for open entry"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3.5 font-display text-sm font-black text-white shadow-lg"
            >
              <PlusCircle className="h-4 w-4" />
              {creating ? 'GENERATING ROOM CODE...' : 'CREATE ONLINE ROOM'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
