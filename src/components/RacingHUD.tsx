import { Camera, Pause, RotateCcw, ShieldAlert, Zap } from 'lucide-react';
import { GameMode, HudTelemetry } from '@shared/types';
import { TrackSplineData } from '@shared/trackMath';
import { Minimap } from './Minimap';

interface RacingHUDProps {
  hud: HudTelemetry | null;
  mode: GameMode;
  spline: TrackSplineData | null;
  motionBlurEnabled: boolean;
  onCycleCamera: () => void;
  onResetCar: () => void;
  onPause: () => void;
}

export function formatRaceTime(ms: number | null): string {
  if (ms === null || ms < 0) return '--:--.---';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const millis = Math.floor(ms % 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function RacingHUD({
  hud,
  mode,
  spline,
  motionBlurEnabled,
  onCycleCamera,
  onResetCar,
  onPause,
}: RacingHUDProps) {
  if (!hud) return null;

  const rpmRatio = Math.min(1, hud.rpm / Math.max(1000, hud.redlineRpm));
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const speedIntensity = Math.max(0, Math.min(1, (hud.speedKmh - 190) / 170));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Motion blur / radial speed lines overlay at high velocity or Nitro */}
      {motionBlurEnabled && (speedIntensity > 0.05 || hud.nitroActive) && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: hud.nitroActive ? 0.55 : speedIntensity * 0.45,
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(0, 210, 255, 0.14) 85%, rgba(255, 42, 60, 0.28) 100%)',
          }}
        />
      )}

      {/* Countdown Lights Banner */}
      {hud.countdownText && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="rounded-2xl border border-white/20 bg-black/75 px-12 py-6 text-center backdrop-blur-lg shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.3em] text-slate-400">
              FORMATION START
            </div>
            <div
              className={`mt-1 font-display text-7xl font-black tracking-tight ${
                hud.countdownText === 'GO!' ? 'text-emerald-400' : 'text-[#ff2a3c]'
              }`}
            >
              {hud.countdownText}
            </div>
          </div>
        </div>
      )}

      {/* Top Bar: Position, Lap, Timers, Damage, Controls */}
      <div className="flex items-start justify-between gap-2 p-2 sm:gap-3 sm:p-5">
        {/* Left: Position & Lap & Standings */}
        <div className="min-w-0 space-y-2">
          <div className="hud-panel flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 sm:gap-4 sm:px-4 sm:py-2.5">
            {mode !== 'free_roam' && (
              <div className="border-r border-white/10 pr-2.5 sm:pr-4">
                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400 sm:text-[10px]">
                  POS
                </div>
                <div className="font-display text-lg font-black text-white sm:text-2xl">
                  P{hud.position}
                  <span className="text-xs font-medium text-slate-400 sm:text-sm">/{hud.totalRacers}</span>
                </div>
              </div>
            )}
            <div className="border-r border-white/10 pr-2.5 sm:pr-4">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400 sm:text-[10px]">
                {mode === 'free_roam' ? 'MODE' : 'LAP'}
              </div>
              <div className="font-display text-lg font-black text-[#00d2ff] sm:text-2xl">
                {mode === 'free_roam'
                  ? 'ROAM'
                  : mode === 'time_trial'
                    ? `${hud.lap}`
                    : `${hud.lap}/${hud.totalLaps}`}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400 sm:text-[10px]">
                TIME
              </div>
              <div className="font-mono-tech text-sm font-bold text-white sm:text-lg">
                {formatRaceTime(hud.raceTimeMs)}
              </div>
              <div className="hidden items-center gap-2 text-[11px] font-mono-tech text-slate-400 sm:flex">
                <span>LAP {formatRaceTime(hud.currentLapMs)}</span>
                {hud.bestLapMs && (
                  <span className="text-emerald-400">BEST {formatRaceTime(hud.bestLapMs)}</span>
                )}
              </div>
            </div>
          </div>

          {/* Live Standings Mini-Tower */}
          {hud.standings.length > 1 && (
            <div className="hud-panel hidden w-56 rounded-xl p-2.5 sm:block">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                LIVE RACE ORDER
              </div>
              <div className="space-y-1">
                {hud.standings.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded px-2 py-0.5 text-[11px] ${
                      s.isLocal
                        ? 'bg-[#00d2ff]/20 font-bold text-[#00d2ff]'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="truncate">
                      {s.position}. {s.name}
                    </span>
                    <span className="font-mono-tech text-[10px] text-slate-400">
                      {s.position === 1 ? 'LDR' : `+${(s.gapMs / 1000).toFixed(1)}s`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center Drift / Delta Banner */}
        <div className="flex flex-col items-center gap-1.5">
          {hud.drifting && (
            <div className="rounded-full border border-[#ff6b00]/60 bg-[#ff6b00]/20 px-4 py-1 text-xs font-black uppercase tracking-widest text-amber-300 animate-pulse">
              DRIFTING • {hud.driftScore} PTS
            </div>
          )}
          {hud.lastLapDeltaMs !== null && (
            <div
              className={`rounded-lg px-3 py-1 font-mono-tech text-xs font-bold ${
                hud.lastLapDeltaMs <= 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}
            >
              {hud.lastLapDeltaMs <= 0 ? '' : '+'}
              {(hud.lastLapDeltaMs / 1000).toFixed(2)}s vs TARGET
            </div>
          )}
        </div>

        {/* Right: Quick Action Buttons & Minimap */}
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={onCycleCamera}
              className="hud-panel flex items-center gap-1 rounded-lg p-2 text-[11px] font-bold uppercase text-slate-200 hover:border-[#00d2ff] sm:px-2.5 sm:py-1.5"
              title="Change Camera (C)"
            >
              <Camera className="h-3.5 w-3.5 text-[#00d2ff]" />
              <span className="hidden sm:inline">{hud.cameraMode}</span>
            </button>
            <button
              onClick={onResetCar}
              className="hud-panel flex items-center gap-1 rounded-lg p-2 text-[11px] font-bold text-slate-200 hover:border-amber-400 sm:px-2.5 sm:py-1.5"
              title="Reset to Track (R)"
            >
              <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">R</span>
            </button>
            <button
              onClick={onPause}
              className="hud-panel flex items-center gap-1 rounded-lg p-2 text-[11px] font-bold text-white hover:border-[#ff2a3c] sm:px-2.5 sm:py-1.5"
              title="Pause (Esc)"
            >
              <Pause className="h-3.5 w-3.5 text-[#ff2a3c]" />
              <span className="hidden sm:inline">ESC</span>
            </button>
          </div>
          <div className="hidden sm:block">
            <Minimap spline={spline} racers={hud.minimapRacers} />
          </div>
        </div>
      </div>

      {/* Bottom Right Telemetry Cluster: Speedometer, RPM Gauge, Gear, Nitro, Damage */}
      <div className="absolute bottom-4 right-4 hidden items-end gap-3 sm:flex">
        {/* Damage & Nitro Bars */}
        <div className="hud-panel flex w-44 flex-col gap-2.5 rounded-xl p-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1 text-[#00d2ff]">
                <Zap className="h-3 w-3" /> NITRO
              </span>
              <span className="font-mono-tech text-slate-300">{hud.nitro}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.nitroActive
                    ? 'bg-gradient-to-r from-[#00d2ff] to-white'
                    : 'bg-gradient-to-r from-[#0284c7] to-[#00d2ff]'
                }`}
                style={{ width: `${hud.nitro}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
              <span
                className={`flex items-center gap-1 ${
                  hud.damage > 55 ? 'text-[#ff2a3c] animate-pulse' : 'text-slate-300'
                }`}
              >
                <ShieldAlert className="h-3 w-3" /> DAMAGE
              </span>
              <span className="font-mono-tech text-slate-300">{hud.damage}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-150 ${
                  hud.damage > 60
                    ? 'bg-[#ff2a3c]'
                    : hud.damage > 25
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${hud.damage}%` }}
              />
            </div>
          </div>

          <div className="text-[10px] text-slate-400">
            WASD Drive • SPACE Drift • SHIFT Nitro
          </div>
        </div>

        {/* Speed + RPM Arc Gauge */}
        <div className="hud-panel relative flex h-44 w-52 flex-col items-center justify-center rounded-2xl p-3">
          <svg viewBox="0 0 180 120" className="h-28 w-44">
            <path
              d="M 20 102 A 70 70 0 1 1 160 102"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 20 102 A 70 70 0 1 1 160 102"
              fill="none"
              stroke={rpmRatio > 0.88 ? '#ff2a3c' : '#00d2ff'}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray="285"
              strokeDashoffset={285 - rpmRatio * 285}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
            <div className="font-display text-4xl font-black tracking-tight text-white">
              {hud.speedKmh}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
              KM/H
            </div>
          </div>
          <div className="mt-1 flex w-full items-center justify-between px-3 text-xs">
            <span className="font-mono-tech text-slate-400">
              {hud.rpm.toLocaleString()} RPM
            </span>
            <span className="rounded bg-[#ff2a3c] px-2 py-0.5 font-display text-xs font-black text-white">
              {gearLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Mobile Telemetry Bar (shown only below sm) */}
      <div className="absolute bottom-36 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/15 bg-black/75 px-4 py-1.5 backdrop-blur sm:hidden">
        <span className="font-display text-xl font-black text-white">{hud.speedKmh}</span>
        <span className="text-[10px] text-slate-400">KM/H</span>
        <span className="rounded bg-[#ff2a3c] px-2 py-0.5 font-display text-xs font-black text-white">
          {gearLabel}
        </span>
        <span className="font-mono-tech text-xs text-[#00d2ff]">N2O {hud.nitro}%</span>
      </div>
    </div>
  );
}
