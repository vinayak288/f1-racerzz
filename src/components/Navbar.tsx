import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Car,
  Compass,
  Gauge,
  LogOut,
  Map,
  Menu,
  Paintbrush,
  Settings,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { getLevelProgress } from '@shared/progression';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: Gauge },
  { to: '/garage', label: 'Garage', icon: Car },
  { to: '/customize', label: 'Customize', icon: Paintbrush },
  { to: '/maps', label: 'Maps', icon: Map },
  { to: '/multiplayer', label: 'Multiplayer', icon: Users },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/achievements', label: 'Challenges', icon: Award },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { bundle, isGuest, logout } = useGameStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const lvl = bundle ? getLevelProgress(bundle.profile.xp) : null;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#06080d]/90 backdrop-blur-xl">
      <div className="h-[2px] w-full racing-stripe" />
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#ff2a3c] to-[#ff6b00] font-display text-sm font-black text-white shadow-lg shadow-[#ff2a3c]/30">
            F1
          </div>
          <div>
            <div className="font-display text-sm font-extrabold tracking-wider text-white">
              APEX <span className="text-[#ff2a3c]">RACERZZ</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
              Horizon GP Edition
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || (to !== '/dashboard' && pathname.startsWith(to));
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#ff2a3c]/15 text-[#ff2a3c] ring-1 ring-[#ff2a3c]/40'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {bundle ? (
            <div className="hidden items-center gap-3 sm:flex">
              <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-bold text-amber-300 font-mono-tech">
                {bundle.profile.credits.toLocaleString()} CR
              </div>
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 hover:border-[#00d2ff]/50"
              >
                <img
                  src={bundle.profile.avatarUrl}
                  alt={bundle.profile.username}
                  className="h-6 w-6 rounded-full bg-slate-800"
                />
                <div className="text-left">
                  <div className="text-xs font-bold text-white leading-none">
                    {bundle.profile.username}
                    {isGuest && (
                      <span className="ml-1 text-[10px] text-amber-400">(Guest)</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#00d2ff] font-mono-tech leading-none">
                    LVL {lvl?.level ?? 1}
                  </div>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-[#ff2a3c]/50 hover:text-[#ff2a3c]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-[#ff2a3c] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e11d48]"
              >
                Sign Up
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg border border-white/10 p-2 text-slate-300 lg:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#080b12] px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                <Icon className="h-4 w-4 text-[#ff2a3c]" />
                {label}
              </Link>
            ))}
            <Link
              to="/race"
              onClick={() => setMobileOpen(false)}
              className="col-span-2 flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] px-3 py-2.5 text-xs font-bold text-white"
            >
              <Compass className="h-4 w-4" /> LAUNCH QUICK RACE
            </Link>
            {bundle && (
              <button
                onClick={() => {
                  setMobileOpen(false);
                  void handleLogout();
                }}
                className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
