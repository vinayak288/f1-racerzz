import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Play, RotateCcw, Save } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CarPreviewCanvas } from '@/components/CarPreviewCanvas';
import { useGameStore } from '@/store/useGameStore';
import { CAR_MAP, CARS, getDefaultCustomization } from '@shared/cars';
import {
  BodyKitType,
  CarCustomization,
  MetallicFinish,
  SpoilerType,
  WheelDesign,
  WindowTintType,
} from '@shared/types';

const PAINT_SWATCHES = [
  '#ff2a3c',
  '#ff6b00',
  '#facc15',
  '#84cc16',
  '#10b981',
  '#00d2ff',
  '#1d4ed8',
  '#7c3aed',
  '#ec4899',
  '#f8fafc',
  '#64748b',
  '#0f172a',
];

const FINISHES: { id: MetallicFinish; label: string }[] = [
  { id: 'gloss', label: 'Gloss' },
  { id: 'metallic', label: 'Metallic' },
  { id: 'satin', label: 'Satin' },
  { id: 'matte', label: 'Matte' },
  { id: 'chrome', label: 'Chrome' },
];

const WHEELS: { id: WheelDesign; label: string }[] = [
  { id: 'spoke5', label: '5-Spoke' },
  { id: 'forged', label: 'Forged Multi' },
  { id: 'turbofan', label: 'Turbofan' },
  { id: 'aero', label: 'Aero Blade' },
];

const SPOILERS: { id: SpoilerType; label: string }[] = [
  { id: 'none', label: 'Clean Deck' },
  { id: 'ducktail', label: 'Ducktail' },
  { id: 'gt_wing', label: 'Carbon GT Wing' },
  { id: 'drs_wing', label: 'DRS Swan-Neck' },
];

const BODY_KITS: { id: BodyKitType; label: string }[] = [
  { id: 'stock', label: 'Stock' },
  { id: 'street', label: 'Street Splitter' },
  { id: 'widebody', label: 'Widebody GT' },
  { id: 'track_carbon', label: 'Track Carbon' },
];

const NEONS = [
  { id: 'none', label: 'Off', color: '#334155' },
  { id: '#00d2ff', label: 'Electric Blue', color: '#00d2ff' },
  { id: '#ff2a3c', label: 'Crimson', color: '#ff2a3c' },
  { id: '#ff6b00', label: 'Solar Orange', color: '#ff6b00' },
  { id: '#22c55e', label: 'Acid Green', color: '#22c55e' },
  { id: '#a855f7', label: 'Cyber Violet', color: '#a855f7' },
];

const TINTS: { id: WindowTintType; label: string }[] = [
  { id: 'clear', label: 'Clear' },
  { id: 'smoke', label: 'Smoke' },
  { id: 'limo', label: 'Limo Black' },
  { id: 'blue_mirror', label: 'Mirror Blue' },
];

export function CustomizePage() {
  const navigate = useNavigate();
  const { selectedCarId, getCarCustomization, saveCustomization } = useGameStore();

  const car = CAR_MAP[selectedCarId] ?? CARS[0];
  const [draft, setDraft] = useState<CarCustomization>(() => getCarCustomization(car.id));
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDraft(getCarCustomization(car.id));
  }, [car.id, getCarCustomization]);

  const update = (patch: Partial<CarCustomization>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveCustomization(draft);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2400);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-black text-white">CUSTOMIZATION STUDIO</h1>
            <p className="text-xs text-slate-400">
              Drag 3D viewport to inspect • Changes sync live into races &amp; multiplayer lobbies
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDraft(getDefaultCustomization(car.id))}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-5 py-2.5 font-display text-xs font-bold text-white shadow-lg"
            >
              {savedToast ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {savedToast ? 'SAVED!' : saving ? 'SAVING...' : 'SAVE BUILD'}
            </button>
            <button
              onClick={async () => {
                await handleSave();
                navigate('/race');
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[#00d2ff]/50 bg-[#00d2ff]/15 px-4 py-2.5 text-xs font-bold text-[#00d2ff]"
            >
              <Play className="h-3.5 w-3.5" /> Drive Build
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CarPreviewCanvas car={car} customization={draft} className="h-[360px] sm:h-[490px]" />
            <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#0d1320] px-4 py-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#00d2ff]">{car.category}</div>
                <div className="font-display text-lg font-black text-white">{car.name}</div>
              </div>
              <div className="font-mono-tech text-xs text-slate-300">
                PLATE: <span className="font-bold text-white">{draft.plateText || 'APEX-01'}</span>
              </div>
            </div>
          </div>

          <div className="hud-panel space-y-5 rounded-2xl p-5 lg:col-span-5 lg:max-h-[600px] lg:overflow-y-auto">
            {/* Paint Color */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase text-slate-300">
                <span>Body Paint Color</span>
                <input
                  type="color"
                  value={draft.paintColor}
                  onChange={(e) => update({ paintColor: e.target.value })}
                  className="h-6 w-10 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-6 gap-2">
                {PAINT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => update({ paintColor: hex })}
                    className={`h-8 rounded-lg border transition ${
                      draft.paintColor.toLowerCase() === hex
                        ? 'scale-105 border-white ring-2 ring-[#00d2ff]'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Paint ${hex}`}
                  />
                ))}
              </div>
            </div>

            {/* Finish */}
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-slate-300">Paint Finish</div>
              <div className="grid grid-cols-5 gap-1.5">
                {FINISHES.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => update({ metallicFinish: f.id })}
                    className={`rounded-lg py-2 text-[11px] font-bold ${
                      draft.metallicFinish === f.id
                        ? 'bg-[#ff2a3c] text-white'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Wheels + Wheel Color */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase text-slate-300">
                <span>Wheel Design &amp; Rim Tint</span>
                <input
                  type="color"
                  value={draft.wheelColor}
                  onChange={(e) => update({ wheelColor: e.target.value })}
                  className="h-6 w-10 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WHEELS.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => update({ wheelId: w.id })}
                    className={`rounded-lg py-2 text-xs font-bold ${
                      draft.wheelId === w.id
                        ? 'bg-[#00d2ff] text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spoiler */}
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-slate-300">Rear Wing / Spoiler</div>
              <div className="grid grid-cols-2 gap-2">
                {SPOILERS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => update({ spoilerId: s.id })}
                    className={`rounded-lg py-2 text-xs font-bold ${
                      draft.spoilerId === s.id
                        ? 'bg-[#ff2a3c] text-white'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Body Kit */}
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-slate-300">Aero Body Kit</div>
              <div className="grid grid-cols-2 gap-2">
                {BODY_KITS.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => update({ bodyKitId: k.id })}
                    className={`rounded-lg py-2 text-xs font-bold ${
                      draft.bodyKitId === k.id
                        ? 'bg-[#00d2ff] text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Neon Underglow */}
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-slate-300">Neon Underglow</div>
              <div className="grid grid-cols-3 gap-2">
                {NEONS.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => update({ neonColor: n.id })}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-bold ${
                      draft.neonColor === n.id
                        ? 'border-2 border-white bg-white/15 text-white'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: n.color }}
                    />
                    {n.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Window Tint */}
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-slate-300">Window Tint</div>
              <div className="grid grid-cols-4 gap-1.5">
                {TINTS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => update({ windowTint: t.id })}
                    className={`rounded-lg py-2 text-[11px] font-bold ${
                      draft.windowTint === t.id
                        ? 'bg-[#ff2a3c] text-white'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Plate */}
            <div>
              <div className="mb-1.5 text-xs font-bold uppercase text-slate-300">
                License Plate Text (Max 8 chars)
              </div>
              <input
                type="text"
                maxLength={8}
                value={draft.plateText}
                onChange={(e) => update({ plateText: e.target.value.toUpperCase() })}
                placeholder="APEX-01"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2 font-mono-tech text-sm font-bold uppercase text-white outline-none focus:border-[#00d2ff]"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
