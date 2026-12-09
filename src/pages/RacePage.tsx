import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Award, Flag, RotateCcw, Trophy } from 'lucide-react';
import { CAR_MAP, CARS } from '@shared/cars';
import { MAP_CONFIG_BY_ID } from '@shared/maps';
import { GameMode, HudTelemetry, MapId, NetVehicleState, RaceResultEntry } from '@shared/types';
import { RaceEngine, RacerSetup, buildAISetupList } from '@/engine/RaceEngine';
import { RacingHUD, formatRaceTime } from '@/components/RacingHUD';
import { TouchControls } from '@/components/TouchControls';
import { PauseModal } from '@/components/PauseModal';
import { LoadingScreen } from '@/components/LoadingScreen';
import { MultiplayerClient } from '@/lib/multiplayer';
import { useGameStore } from '@/store/useGameStore';

export function RacePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const {
    token,
    bundle,
    selectedCarId,
    selectedMapId,
    selectedMode,
    selectedLaps,
    damageEnabled,
    aiCount,
    activeRoom,
    graphics,
    audio,
    getCarCustomization,
    submitRaceOutcome,
    updateAudio,
    setActiveRoom,
  } = useGameStore();

  const urlModeParam = searchParams.get('mode');
  const resolvedMode: GameMode =
    urlModeParam === 'free' || urlModeParam === 'free_roam'
      ? 'free_roam'
      : urlModeParam === 'time_trial'
        ? 'time_trial'
        : urlModeParam === 'solo' || urlModeParam === 'solo_ai'
          ? 'solo_ai'
          : selectedMode;

  const urlMapParam = searchParams.get('map') as MapId | null;
  const isMultiplayer = resolvedMode === 'multiplayer' && Boolean(activeRoom);
  const map =
    (isMultiplayer && activeRoom ? MAP_CONFIG_BY_ID[activeRoom.mapId] : null) ??
    (urlMapParam && MAP_CONFIG_BY_ID[urlMapParam] ? MAP_CONFIG_BY_ID[urlMapParam] : null) ??
    MAP_CONFIG_BY_ID[selectedMapId];
  const totalLaps = isMultiplayer && activeRoom ? activeRoom.laps : selectedLaps;
  const raceDamage = isMultiplayer && activeRoom ? activeRoom.damageEnabled : damageEnabled;

  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudTelemetry | null>(null);
  const [finishData, setFinishData] = useState<{
    results: RaceResultEntry[];
    distanceKm: number;
    topSpeedKmh: number;
  } | null>(null);
  const [restartKey, setRestartKey] = useState(0);

  const startEngine = useCallback(async () => {
    if (!containerRef.current) return;
    setLoading(true);
    setFinishData(null);
    setPaused(false);

    const localId = bundle?.profile.userId || 'guest-local';
    const localName = bundle?.profile.username || 'Player 1';
    const localCar = CAR_MAP[selectedCarId] ?? CARS[0];
    const localCust = getCarCustomization(localCar.id);

    let racers: RacerSetup[] = [];
    if (isMultiplayer && activeRoom) {
      racers = activeRoom.players.map((p) => {
        const carSpec = CAR_MAP[p.carId] ?? CARS[0];
        const isLocal = p.userId === localId;
        return {
          id: p.userId,
          name: p.username,
          carSpec,
          customization: p.customization,
          isLocal,
          isAI: false,
          slotIndex: p.slotIndex,
        };
      });
      if (!racers.some((r) => r.isLocal)) {
        racers.unshift({
          id: localId,
          name: localName,
          carSpec: localCar,
          customization: localCust,
          isLocal: true,
          isAI: false,
          slotIndex: 0,
        });
      }
    } else {
      racers.push({
        id: localId,
        name: localName,
        carSpec: localCar,
        customization: localCust,
        isLocal: true,
        isAI: false,
        slotIndex: 0,
      });

      if (resolvedMode === 'solo_ai' || resolvedMode === 'quick_race' || resolvedMode === 'challenge') {
        racers.push(...buildAISetupList(map, localCar.id, aiCount));
      }
    }

    // Connect multiplayer relay during active online race
    if (isMultiplayer && activeRoom && token) {
      const mp = new MultiplayerClient({
        onRoomState: (room) => setActiveRoom(room),
        onRaceStart: () => {},
        onVehicleState: (st: NetVehicleState) => engineRef.current?.applyRemoteState(st),
        onRaceFinished: (results) => {
          setFinishData({
            results,
            distanceKm: Number((map.lengthKm * totalLaps).toFixed(2)),
            topSpeedKmh: 0,
          });
        },
        onChat: () => {},
        onError: () => {},
      });
      mp.connect(token, activeRoom.roomCode);
      mpRef.current = mp;
    }

    const engine = new RaceEngine({
      container: containerRef.current,
      map,
      mode: resolvedMode,
      totalLaps,
      damageEnabled: raceDamage,
      racers,
      graphics,
      audio,
      personalBestLapMs: bundle?.stats.bestLapMsByMap[map.id] ?? null,
      onTelemetry: (t) => setHud(t),
      onPauseToggle: () => {
        setPaused((prev) => {
          const next = !prev;
          engineRef.current?.setPaused(next);
          return next;
        });
      },
      onSendNetState: (state) => {
        mpRef.current?.sendVehicleState(state);
      },
      onRaceFinish: async ({ results, distanceKm, topSpeedKmh, localDamage }) => {
        setFinishData({ results, distanceKm, topSpeedKmh });
        if (!isMultiplayer) {
          await submitRaceOutcome({
            mapId: map.id,
            mode: resolvedMode,
            carId: localCar.id,
            results,
            lapsCompleted: totalLaps,
            distanceKm,
            topSpeedKmh,
            damage: localDamage,
          });
        }
      },
    });

    engineRef.current = engine;
    await engine.init();
    setLoading(false);
  }, [
    activeRoom,
    aiCount,
    audio,
    bundle,
    getCarCustomization,
    graphics,
    isMultiplayer,
    map,
    raceDamage,
    selectedCarId,
    resolvedMode,
    setActiveRoom,
    submitRaceOutcome,
    token,
    totalLaps,
  ]);

  useEffect(() => {
    void startEngine();
    return () => {
      mpRef.current?.disconnect();
      mpRef.current = null;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [startEngine, restartKey]);

  const handleExit = async () => {
    if (resolvedMode === 'free_roam' || resolvedMode === 'time_trial') {
      await submitRaceOutcome({
        mapId: map.id,
        mode: resolvedMode,
        carId: selectedCarId,
        results: [
          {
            userId: bundle?.profile.userId || 'guest',
            username: bundle?.profile.username || 'Driver',
            carId: selectedCarId,
            carName: CAR_MAP[selectedCarId]?.name || selectedCarId,
            position: 1,
            totalTimeMs: hud?.raceTimeMs ?? 0,
            bestLapMs: hud?.bestLapMs ?? null,
            xpEarned: 0,
            creditsEarned: 0,
          },
        ],
        lapsCompleted: hud?.lap ?? 1,
        distanceKm: Number(((hud?.raceTimeMs ?? 0) * 0.00003).toFixed(2)),
        topSpeedKmh: hud?.speedKmh ?? 0,
        damage: hud?.damage ?? 0,
      }).catch(() => {});
    }
    navigate(isMultiplayer ? '/multiplayer' : '/dashboard');
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#06080d]">
      {loading && (
        <LoadingScreen
          title={map.name.toUpperCase()}
          subtitle={`${map.subtitle} • Initializing 3D Track & Physics`}
        />
      )}

      <div ref={containerRef} className="h-full w-full" />

      {!loading && (
        <>
          <RacingHUD
            hud={hud}
            mode={resolvedMode}
            spline={engineRef.current?.getSpline() ?? null}
            motionBlurEnabled={graphics.motionBlur}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onResetCar={() => engineRef.current?.resetLocalVehicle()}
            onPause={() => {
              setPaused(true);
              engineRef.current?.setPaused(true);
            }}
          />

          <TouchControls
            onChange={(patch) => engineRef.current?.setTouchInput(patch)}
          />

          <PauseModal
            open={paused && !finishData}
            muted={audio.muted}
            onResume={() => {
              setPaused(false);
              engineRef.current?.setPaused(false);
            }}
            onRestart={() => setRestartKey((k) => k + 1)}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onToggleMute={() => {
              const next = { ...audio, muted: !audio.muted };
              updateAudio({ muted: next.muted });
              engineRef.current?.updateAudioSettings(next);
            }}
            onQuit={() => void handleExit()}
          />
        </>
      )}

      {/* Post-Race Results & Podium Overlay */}
      {finishData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="hud-panel w-full max-w-2xl rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#00d2ff]">
                  <Flag className="h-4 w-4 text-[#ff2a3c]" /> CHECKERED FLAG
                </div>
                <h2 className="mt-1 font-display text-3xl font-black text-white">
                  {finishData.results[0]?.userId === (bundle?.profile.userId || 'guest-local')
                    ? 'VICTORY — P1 FINISH!'
                    : 'RACE COMPLETE'}
                </h2>
              </div>
              <Trophy className="h-10 w-10 text-amber-400" />
            </div>

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
              {finishData.results.map((r) => {
                const isYou = r.userId === (bundle?.profile.userId || 'guest-local');
                return (
                  <div
                    key={r.userId}
                    className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
                      isYou
                        ? 'border-[#00d2ff]/60 bg-[#00d2ff]/15 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-display text-base font-black text-amber-300">
                        P{r.position}
                      </span>
                      <div>
                        <div className="font-bold">
                          {r.username} {isYou && '(YOU)'}
                        </div>
                        <div className="text-[11px] text-slate-400">{r.carName}</div>
                      </div>
                    </div>
                    <div className="text-right font-mono-tech">
                      <div>{formatRaceTime(r.totalTimeMs)}</div>
                      {r.bestLapMs && (
                        <div className="text-[10px] text-emerald-400">
                          BEST {formatRaceTime(r.bestLapMs)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-center">
              <div>
                <div className="text-[10px] font-bold text-slate-400">TOP SPEED</div>
                <div className="font-display text-lg font-black text-white">
                  {finishData.topSpeedKmh || hud?.speedKmh || 0} KM/H
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400">DISTANCE</div>
                <div className="font-display text-lg font-black text-[#00d2ff]">
                  {finishData.distanceKm} KM
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400">REWARDS</div>
                <div className="flex items-center justify-center gap-1 font-display text-sm font-black text-amber-300">
                  <Award className="h-4 w-4" /> XP &amp; CR SAVED
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              {!isMultiplayer && (
                <button
                  onClick={() => setRestartKey((k) => k + 1)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3 font-display text-xs font-black text-white"
                >
                  <RotateCcw className="h-4 w-4" /> RACE AGAIN
                </button>
              )}
              <button
                onClick={() => navigate(isMultiplayer ? '/multiplayer' : '/dashboard')}
                className="flex-1 rounded-xl border border-white/20 bg-white/10 py-3 font-display text-xs font-bold text-white hover:bg-white/20"
              >
                {isMultiplayer ? 'RETURN TO ROOM LOBBY' : 'BACK TO DASHBOARD'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
