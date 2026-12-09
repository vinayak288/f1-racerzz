import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Car, Flame, Globe, Play, Shield, Trophy, Users, Zap } from 'lucide-react';
import { CARS, getDefaultCustomization } from '@shared/cars';
import { CarPreviewCanvas } from '@/components/CarPreviewCanvas';
import { useGameStore } from '@/store/useGameStore';

const HERO_CARS = ['apex-gp26-f1', 'scuderia-rossa-v12', 'veyronix-w16', 'toro-svj'];

export function LandingPage() {
  const navigate = useNavigate();
  const { bundle, enterGuestMode } = useGameStore();
  const [heroIdx, setHeroIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % HERO_CARS.length);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  const heroCar = CARS.find((c) => c.id === HERO_CARS[heroIdx]) ?? CARS[0];
  const heroCustom = getDefaultCustomization(heroCar.id);

  const handlePlayNow = () => {
    if (bundle) {
      navigate('/dashboard');
    } else {
      navigate('/login');
    }
  };

  const handleQuickGuest = () => {
    enterGuestMode('ApexDriver');
    navigate('/dashboard');
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#06080d] text-slate-100">
      {/* Top Hero Nav */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2a3c] to-[#ff6b00] font-display text-base font-black text-white shadow-lg shadow-[#ff2a3c]/40">
            F1
          </div>
          <div>
            <span className="font-display text-lg font-black tracking-wider text-white">
              APEX <span className="text-[#ff2a3c]">RACERZZ</span>
            </span>
            <p className="text-[10px] uppercase tracking-[0.25em] text-slate-400">
              Next-Gen Browser Motorsport
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {bundle ? (
            <Link
              to="/dashboard"
              className="rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-5 py-2.5 font-display text-xs font-bold tracking-wider text-white shadow-lg shadow-[#ff2a3c]/30"
            >
              OPEN DASHBOARD
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/5"
              >
                LOGIN
              </Link>
              <Link
                to="/signup"
                className="rounded-xl bg-[#ff2a3c] px-4 py-2 text-xs font-bold text-white hover:bg-[#e11d48]"
              >
                SIGN UP
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero Split Section with Live 3D Supercar Showroom */}
      <main className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-6 pb-20 pt-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00d2ff]/40 bg-[#00d2ff]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#00d2ff]">
            <Flame className="h-3.5 w-3.5 text-[#ff6b00]" />
            Rapier 3D Physics • Real-Time Online Multiplayer
          </div>

          <h1 className="font-display text-4xl font-black leading-[1.06] tracking-tight text-white sm:text-6xl">
            RACE SUPERCAR <br />
            <span className="bg-gradient-to-r from-[#ff2a3c] via-[#ff6b00] to-[#00d2ff] bg-clip-text text-transparent">
              LEGENDS ONLINE
            </span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Experience 17 custom-built hypercars &amp; open-wheel Formula racers across 6
            cinematic circuits. True suspension dynamics, drifting, weight transfer, full body
            customization, and live 2–8 player online rooms directly in your browser.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={handlePlayNow}
              className="group flex items-center gap-3 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-8 py-4 font-display text-sm font-black tracking-wider text-white shadow-xl shadow-[#ff2a3c]/35 transition hover:scale-[1.02]"
            >
              <Play className="h-5 w-5 fill-white" />
              PLAY NOW
            </button>
            {!bundle && (
              <button
                onClick={handleQuickGuest}
                className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-4 font-display text-xs font-bold tracking-wider text-slate-100 hover:border-[#00d2ff]/60 hover:bg-[#00d2ff]/10"
              >
                <Zap className="h-4 w-4 text-[#00d2ff]" />
                QUICK TEST DRIVE (GUEST)
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
            <div>
              <div className="font-display text-2xl font-black text-white">17</div>
              <div className="text-xs text-slate-400">Supercars &amp; F1</div>
            </div>
            <div>
              <div className="font-display text-2xl font-black text-[#00d2ff]">6</div>
              <div className="text-xs text-slate-400">3D Environments</div>
            </div>
            <div>
              <div className="font-display text-2xl font-black text-[#ff6b00]">2–8P</div>
              <div className="text-xs text-slate-400">Online Rooms</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative">
            <CarPreviewCanvas
              car={heroCar}
              customization={heroCustom}
              className="h-[360px] w-full sm:h-[440px]"
            />
            <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-end justify-between rounded-xl border border-white/10 bg-black/70 px-4 py-3 backdrop-blur-md">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#00d2ff]">
                  {heroCar.category} • {heroCar.inspiredBy} Inspired
                </div>
                <div className="font-display text-lg font-black text-white">
                  {heroCar.name}
                </div>
              </div>
              <div className="text-right font-mono-tech text-xs text-slate-300">
                <div>TOP {heroCar.physics.maxSpeedKmh} KM/H</div>
                <div className="text-amber-400">{heroCar.physics.redlineRpm} RPM</div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex justify-center gap-2">
            {HERO_CARS.map((id, idx) => (
              <button
                key={id}
                onClick={() => setHeroIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === heroIdx ? 'w-10 bg-[#ff2a3c]' : 'w-4 bg-white/20'
                }`}
                aria-label={`Showcase car ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </main>

      {/* Feature Cards */}
      <section className="border-t border-white/10 bg-[#080c14] py-16">
        <div className="mx-auto grid max-w-7xl gap-6 px-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Car,
              title: 'True Vehicle Physics',
              desc: 'Raycast suspension, weight transfer, speed-sensitive steering, drifting, handbrake & collisions.',
            },
            {
              icon: Users,
              title: 'Private & Public Rooms',
              desc: 'Create password-protected rooms, invite friends by room code, ready up, and race live.',
            },
            {
              icon: Globe,
              title: '6 Iconic Circuits',
              desc: 'City traffic, Alpine hairpins, Sahara desert dust, F1 circuit pit lane, Ocean tunnels & Night Neon.',
            },
            {
              icon: Trophy,
              title: 'XP, Garage & Leaderboards',
              desc: 'Unlock hypercars, paint, spoilers, body kits, neon underglow & climb global rankings.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-[#0d1320] p-6 transition hover:border-[#ff2a3c]/50"
            >
              <Icon className="mb-4 h-7 w-7 text-[#ff2a3c]" />
              <h3 className="font-display text-sm font-bold text-white">{title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-slate-500">
        <div className="flex items-center justify-center gap-2">
          <Shield className="h-3.5 w-3.5 text-[#00d2ff]" />
          APEX HORIZON // F1 Racerzz — Original fictionalized supercars &amp; Formula chassis
        </div>
      </footer>
    </div>
  );
}
