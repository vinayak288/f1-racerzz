import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Lock, Paintbrush, Play, Unlock } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CarPreviewCanvas } from '@/components/CarPreviewCanvas';
import { useGameStore } from '@/store/useGameStore';
import { CARS, CAR_MAP } from '@shared/cars';
import { CarCategory } from '@shared/types';

const CATEGORIES: ('All' | CarCategory)[] = [
  'All',
  'Formula',
  'Hypercar',
  'Supercar',
  'Track GT',
  'Muscle',
  'JDM Tuner',
];

export function GaragePage() {
  const navigate = useNavigate();
  const {
    bundle,
    selectedCarId,
    setSelectedCarId,
    getCarCustomization,
    unlockCar,
  } = useGameStore();

  const [category, setCategory] = useState<'All' | CarCategory>('All');
  const [inspectId, setInspectId] = useState(selectedCarId);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const unlockedSet = new Set(
    bundle?.unlockedCars ?? ['aichi-supra-mk5', 'bavaria-mgt4', 'yokohama-r35']
  );

  const filtered = CARS.filter((c) => category === 'All' || c.category === category);
  const car = CAR_MAP[inspectId] ?? CARS[0];
  const isUnlocked = unlockedSet.has(car.id);
  const isEquipped = selectedCarId === car.id;
  const cust = getCarCustomization(car.id);

  const handleSelectOrUnlock = async () => {
    setStatusMsg(null);
    if (isUnlocked) {
      setSelectedCarId(car.id);
      setStatusMsg(`${car.name} equipped as your active race car!`);
      return;
    }
    setUnlocking(true);
    try {
      await unlockCar(car.id);
      setSelectedCarId(car.id);
      setStatusMsg(`Unlocked & equipped ${car.name}!`);
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-black text-white">SUPERCAR GARAGE</h1>
            <p className="text-xs text-slate-400">
              17 performance machines with distinct physics, sound profiles &amp; aero
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  category === cat
                    ? 'bg-[#ff2a3c] text-white'
                    : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Interactive 3D Preview & Specs */}
          <div className="space-y-4 lg:col-span-7">
            <CarPreviewCanvas car={car} customization={cust} className="h-[340px] sm:h-[400px]" />

            <div className="hud-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded bg-[#00d2ff]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#00d2ff]">
                    {car.category} • Inspired by {car.inspiredBy}
                  </span>
                  <h2 className="mt-1.5 font-display text-2xl font-black text-white">
                    {car.name}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{car.description}</p>
                </div>
                <div className="text-right font-mono-tech text-xs text-slate-300">
                  <div>{car.physics.maxSpeedKmh} KM/H MAX</div>
                  <div>{car.physics.massKg} KG</div>
                  <div className="text-[#00d2ff]">
                    {car.physics.awdBias > 0 ? 'AWD' : 'RWD'} • {car.physics.redlineRpm} RPM
                  </div>
                </div>
              </div>

              {/* Performance Stat Bars */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {Object.entries(car.stats).map(([k, val]) => (
                  <div key={k}>
                    <div className="mb-1 flex justify-between text-[11px] font-bold uppercase text-slate-300">
                      <span>{k}</span>
                      <span className="font-mono-tech text-white">{val}/100</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-[#ff2a3c] to-[#00d2ff]"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {statusMsg && (
                <div className="mt-4 rounded-xl border border-[#00d2ff]/40 bg-[#00d2ff]/10 px-3.5 py-2 text-xs text-[#00d2ff]">
                  {statusMsg}
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={handleSelectOrUnlock}
                  disabled={unlocking}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-display text-xs font-black tracking-wider ${
                    isUnlocked
                      ? isEquipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                        : 'bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] text-white'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {isUnlocked ? (
                    isEquipped ? (
                      <>
                        <Check className="h-4 w-4" /> CURRENTLY EQUIPPED
                      </>
                    ) : (
                      'SELECT THIS CAR'
                    )
                  ) : (
                    <>
                      <Unlock className="h-4 w-4" /> UNLOCK FOR {car.priceCredits.toLocaleString()} CR
                    </>
                  )}
                </button>

                {isUnlocked && (
                  <>
                    <button
                      onClick={() => {
                        setSelectedCarId(car.id);
                        navigate('/customize');
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white hover:bg-white/10"
                    >
                      <Paintbrush className="h-4 w-4 text-[#00d2ff]" /> Customize
                    </button>
                    <button
                      onClick={() => {
                        setSelectedCarId(car.id);
                        navigate('/race');
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-[#ff2a3c]/40 bg-[#ff2a3c]/15 px-4 py-3 text-xs font-bold text-[#ff2a3c] hover:bg-[#ff2a3c]/25"
                    >
                      <Play className="h-4 w-4" /> Drive
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Car Roster List */}
          <div className="space-y-2.5 lg:col-span-5 lg:max-h-[720px] lg:overflow-y-auto lg:pr-1">
            {filtered.map((item) => {
              const unlocked = unlockedSet.has(item.id);
              const selected = item.id === car.id;
              const equipped = item.id === selectedCarId;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setInspectId(item.id);
                    setStatusMsg(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-[#00d2ff] bg-[#00d2ff]/10'
                      : 'border-white/10 bg-[#0d1320] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-3 rounded-full"
                      style={{ backgroundColor: item.defaultColor }}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-white">
                          {item.name}
                        </span>
                        {equipped && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.category} • {item.inspiredBy} • {item.physics.maxSpeedKmh} km/h
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    {unlocked ? (
                      <span className="text-[11px] font-bold text-emerald-400">OWNED</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 font-mono-tech text-[11px] font-bold text-amber-300">
                        <Lock className="h-3 w-3" /> {item.priceCredits} CR
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
