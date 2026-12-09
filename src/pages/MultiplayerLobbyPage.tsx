import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Crown,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiJoinRoom, apiLeaveRoom, apiListRooms } from '@/lib/api';
import { MultiplayerClient } from '@/lib/multiplayer';
import { useGameStore } from '@/store/useGameStore';
import { CAR_MAP } from '@shared/cars';
import { MAP_CONFIG_BY_ID, MAPS } from '@shared/maps';
import { MultiplayerRaceType, RoomState } from '@shared/types';

export function MultiplayerLobbyPage() {
  const navigate = useNavigate();
  const {
    token,
    bundle,
    isGuest,
    selectedCarId,
    getCarCustomization,
    activeRoom,
    setActiveRoom,
    setSelectedMode,
    roomChat,
    pushChatMessage,
    clearChat,
  } = useGameStore();

  const mpRef = useRef<MultiplayerClient | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomState[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');

  const refreshPublicRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await apiListRooms();
      setPublicRooms(list);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (!activeRoom) {
      void refreshPublicRooms();
    }
  }, [activeRoom]);

  // Attach real-time Socket.IO / Supabase Realtime client whenever activeRoom is set
  useEffect(() => {
    if (!activeRoom || !token) return;

    const client = new MultiplayerClient({
      onRoomState: (room) => setActiveRoom(room),
      onRaceStart: (room) => {
        setActiveRoom(room);
        setSelectedMode('multiplayer');
        navigate('/race');
      },
      onVehicleState: () => {},
      onRaceFinished: () => {},
      onChat: (msg) => pushChatMessage(msg),
      onError: (message) => setError(message),
    });

    client.connect(token, activeRoom.roomCode);
    mpRef.current = client;

    return () => {
      client.disconnect();
      mpRef.current = null;
    };
  }, [activeRoom?.roomCode, token, navigate, pushChatMessage, setActiveRoom, setSelectedMode]);

  const handleQuickJoinRoom = async (room: RoomState) => {
    if (!token) {
      navigate('/login');
      return;
    }
    setError(null);
    if (room.hasPassword) {
      navigate(`/multiplayer/join?code=${room.roomCode}`);
      return;
    }
    try {
      const joined = await apiJoinRoom(token, {
        roomCode: room.roomCode,
        carId: selectedCarId,
        customization: getCarCustomization(selectedCarId),
      });
      clearChat();
      setActiveRoom(joined);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleLeaveRoom = async () => {
    if (activeRoom && token) {
      await apiLeaveRoom(token, activeRoom.roomCode).catch(() => {});
    }
    mpRef.current?.disconnect();
    setActiveRoom(null);
    clearChat();
  };

  const handleCopyInvite = () => {
    if (!activeRoom) return;
    const url = `${window.location.origin}/multiplayer/join?code=${activeRoom.roomCode}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    mpRef.current?.sendChat(chatText.trim());
    setChatText('');
  };

  const myUserId = bundle?.profile.userId;
  const localPlayer = activeRoom?.players.find((p) => p.userId === myUserId);
  const isHost = activeRoom?.hostUserId === myUserId;

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {(isGuest || !token) && (
          <div className="mb-5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
            Online multiplayer rooms require a registered driver account.{' '}
            <Link to="/login" className="font-bold underline">
              Sign in or Create Account
            </Link>{' '}
            to create &amp; join rooms with friends.
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {!activeRoom ? (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-black text-white">
                  ONLINE MULTIPLAYER PADDOCK
                </h1>
                <p className="text-xs text-slate-400">
                  Real-time 2–8 player rooms • Synchronized positions, collisions &amp; liveries
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => void refreshPublicRooms()}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <Link
                  to="/multiplayer/join"
                  className="flex items-center gap-1.5 rounded-xl border border-[#00d2ff]/50 bg-[#00d2ff]/15 px-4 py-2.5 text-xs font-bold text-[#00d2ff]"
                >
                  <KeyRound className="h-4 w-4" /> Join by Code
                </Link>
                <Link
                  to="/multiplayer/create"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-5 py-2.5 font-display text-xs font-black text-white shadow-lg"
                >
                  <Plus className="h-4 w-4" /> CREATE ROOM
                </Link>
              </div>
            </div>

            {publicRooms.length === 0 ? (
              <div className="hud-panel rounded-2xl p-12 text-center">
                <Users className="mx-auto mb-3 h-10 w-10 text-slate-500" />
                <h2 className="font-display text-lg font-bold text-white">
                  No Public Lobbies Open Yet
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Create a room and share the 6-character code with your friends to start racing!
                </p>
                <Link
                  to="/multiplayer/create"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#ff2a3c] px-6 py-3 font-display text-xs font-black text-white"
                >
                  <Plus className="h-4 w-4" /> CREATE FIRST ROOM
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {publicRooms.map((r) => {
                  const m = MAP_CONFIG_BY_ID[r.mapId];
                  return (
                    <div
                      key={r.id}
                      className="hud-panel flex flex-col justify-between rounded-2xl p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="rounded bg-[#00d2ff]/15 px-2 py-0.5 font-mono-tech text-xs font-bold text-[#00d2ff]">
                            {r.roomCode}
                          </span>
                          <span className="flex items-center gap-1 text-xs font-bold text-slate-300">
                            {r.hasPassword && <Lock className="h-3.5 w-3.5 text-amber-400" />}
                            {r.players.length}/{r.maxPlayers} Drivers
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-black text-white">
                          {r.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400">
                          {m?.name ?? r.mapId} • {r.laps} Laps • {r.raceType.toUpperCase()}
                        </p>
                      </div>
                      <button
                        onClick={() => void handleQuickJoinRoom(r)}
                        disabled={r.status !== 'waiting'}
                        className="mt-4 w-full rounded-xl bg-[#ff2a3c] py-2.5 font-display text-xs font-bold text-white disabled:opacity-50"
                      >
                        {r.status === 'waiting' ? 'JOIN LOBBY' : 'RACE IN PROGRESS'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Active Waiting Lobby UI */
          <div className="space-y-6">
            <div className="hud-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-[#ff2a3c] px-3 py-1 font-mono-tech text-sm font-black text-white">
                    CODE: {activeRoom.roomCode}
                  </span>
                  <button
                    onClick={handleCopyInvite}
                    className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-[#00d2ff] hover:bg-white/10"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Invite Link Copied!' : 'Invite Friends'}
                  </button>
                </div>
                <h1 className="mt-2 font-display text-2xl font-black text-white">
                  {activeRoom.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() =>
                    mpRef.current?.updateCar(selectedCarId, getCarCustomization(selectedCarId))
                  }
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
                >
                  Sync Equipped Car ({CAR_MAP[selectedCarId]?.name})
                </button>
                {!isHost && (
                  <button
                    onClick={() => mpRef.current?.setReady(!localPlayer?.isReady)}
                    className={`rounded-xl px-5 py-2.5 font-display text-xs font-black ${
                      localPlayer?.isReady
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {localPlayer?.isReady ? 'READY ✓' : 'CLICK TO READY'}
                  </button>
                )}
                {isHost && (
                  <button
                    onClick={() => mpRef.current?.startRace()}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-6 py-2.5 font-display text-xs font-black text-white shadow-lg"
                  >
                    <Play className="h-4 w-4 fill-white" /> START RACE
                  </button>
                )}
                <button
                  onClick={() => void handleLeaveRoom()}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-300"
                >
                  <LogOut className="h-4 w-4" /> Leave
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Driver Grid */}
              <div className="space-y-3 lg:col-span-7">
                <h2 className="font-display text-xs font-black uppercase tracking-[0.2em] text-slate-400">
                  DRIVERS IN LOBBY ({activeRoom.players.length}/{activeRoom.maxPlayers})
                </h2>
                {activeRoom.players.map((p) => {
                  const pCar = CAR_MAP[p.carId];
                  return (
                    <div
                      key={p.userId}
                      className="hud-panel flex items-center justify-between rounded-xl px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={p.avatarUrl}
                          alt={p.username}
                          className="h-10 w-10 rounded-xl bg-slate-900"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-sm font-bold text-white">
                              {p.username}
                            </span>
                            {p.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                            <span
                              className={`h-2 w-2 rounded-full ${
                                p.isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                            />
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: p.customization.paintColor }}
                            />
                            {pCar?.name ?? p.carId} • LVL {p.level}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          p.isReady
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.isHost ? 'HOST' : p.isReady ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Room Settings & Chat */}
              <div className="space-y-5 lg:col-span-5">
                <div className="hud-panel space-y-3 rounded-2xl p-5">
                  <h2 className="font-display text-xs font-black uppercase tracking-[0.2em] text-[#00d2ff]">
                    RACE SETTINGS
                  </h2>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-400">
                      Circuit Map
                    </label>
                    <select
                      disabled={!isHost}
                      value={activeRoom.mapId}
                      onChange={(e) =>
                        mpRef.current?.updateSettings({ mapId: e.target.value as RoomState['mapId'] })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 text-xs font-bold text-white disabled:opacity-70"
                    >
                      {MAPS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-400">
                        Race Type
                      </label>
                      <select
                        disabled={!isHost}
                        value={activeRoom.raceType}
                        onChange={(e) =>
                          mpRef.current?.updateSettings({
                            raceType: e.target.value as MultiplayerRaceType,
                          })
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 text-xs font-bold text-white disabled:opacity-70"
                      >
                        <option value="circuit">Circuit Race</option>
                        <option value="time_attack">Time Attack</option>
                        <option value="free_roam">Free Roam</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-400">
                        Laps
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        disabled={!isHost}
                        value={activeRoom.laps}
                        onChange={(e) =>
                          mpRef.current?.updateSettings({ laps: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 text-xs font-bold text-white disabled:opacity-70"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Lobby Chat */}
                <div className="hud-panel flex h-64 flex-col rounded-2xl p-4">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    PADDOCK CHAT
                  </div>
                  <div className="flex-1 space-y-1.5 overflow-y-auto text-xs">
                    {roomChat.length === 0 && (
                      <div className="text-slate-500">Say hello to drivers in the lobby...</div>
                    )}
                    {roomChat.map((m) => (
                      <div key={m.id}>
                        <span className="font-bold text-[#00d2ff]">{m.username}: </span>
                        <span className="text-slate-200">{m.text}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Message room..."
                      className="flex-1 rounded-xl border border-white/15 bg-[#090d16] px-3 py-2 text-xs text-white outline-none focus:border-[#00d2ff]"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#00d2ff] px-3 text-slate-950"
                      aria-label="Send chat message"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
