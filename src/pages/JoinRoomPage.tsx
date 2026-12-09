import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiJoinRoom } from '@/lib/api';
import { useGameStore } from '@/store/useGameStore';

export function JoinRoomPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { token, selectedCarId, getCarCustomization, setActiveRoom, clearChat } = useGameStore();

  const [roomCode, setRoomCode] = useState((params.get('code') || '').toUpperCase());
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      navigate('/login');
      return;
    }
    setError(null);
    setJoining(true);
    try {
      const room = await apiJoinRoom(token, {
        roomCode: roomCode.trim().toUpperCase(),
        password: password || undefined,
        carId: selectedCarId,
        customization: getCarCustomization(selectedCarId),
      });
      clearChat();
      setActiveRoom(room);
      navigate('/multiplayer');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        <Link to="/multiplayer" className="text-xs font-bold text-slate-400 hover:text-white">
          ← Back to Multiplayer Lobby
        </Link>

        <div className="hud-panel mt-4 rounded-2xl p-6">
          <h1 className="font-display text-2xl font-black text-white">JOIN ROOM BY CODE</h1>
          <p className="mt-1 text-xs text-slate-400">
            Enter your friend&apos;s 6-character room code to join their grid
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleJoin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                Room Code
              </label>
              <input
                type="text"
                required
                maxLength={8}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="E.G. X7K9P2"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-4 py-3 text-center font-mono-tech text-xl font-black tracking-[0.25em] text-[#00d2ff] uppercase outline-none focus:border-[#00d2ff]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-300">
                Room Password (If Required)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>

            <button
              type="submit"
              disabled={joining}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3.5 font-display text-sm font-black text-white shadow-lg"
            >
              <KeyRound className="h-4 w-4" />
              {joining ? 'CONNECTING...' : 'JOIN ONLINE ROOM'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
