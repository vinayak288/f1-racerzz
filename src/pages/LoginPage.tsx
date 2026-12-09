import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, LogIn, ShieldAlert, Zap } from 'lucide-react';
import { loginAccount, loginWithGoogle, sendPasswordReset } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useGameStore } from '@/store/useGameStore';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSession, enterGuestMode } = useGameStore();
  const rawRedirect = searchParams.get('redirect') || '/dashboard';
  const redirectTarget = rawRedirect.startsWith('/') ? rawRedirect : '/dashboard';
  const reason = searchParams.get('reason');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginAccount({ identifier, password });
      setSession(res.token, res.bundle);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await sendPasswordReset(resetEmail);
      setNotice('Password reset link sent to your email.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    enterGuestMode('GuestRacer');
    navigate(reason === 'account_required' ? '/dashboard' : redirectTarget, { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#06080d] px-4 py-12 carbon-grid">
      <div className="hud-panel w-full max-w-md rounded-2xl p-7">
        <Link to="/" className="mb-5 inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white">
          ← Back to Home
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ff2a3c] font-display font-black text-white">
            F1
          </div>
          <div>
            <h1 className="font-display text-2xl font-black text-white">
              {forgotMode ? 'RECOVER ACCOUNT' : 'DRIVER SIGN IN'}
            </h1>
            <p className="text-xs text-slate-400">
              {forgotMode
                ? 'Receive a secure reset link'
                : 'Access your garage, rank, and online lobbies'}
            </p>
          </div>
        </div>

        {reason === 'account_required' && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            Sign in or create an account to access Online Multiplayer &amp; Cloud Profiles.
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        {!forgotMode ? (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
                Email or Username
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="driver@apexracerzz.com"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotMode(true)}
                  className="text-xs font-semibold text-[#00d2ff] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3 font-display text-sm font-bold text-white shadow-lg disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? 'SIGNING IN...' : 'ENTER PADDOCK'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgot} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
                Account Email
              </label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="driver@apexracerzz.com"
                className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00d2ff] py-3 font-display text-sm font-bold text-slate-950"
            >
              <KeyRound className="h-4 w-4" />
              SEND RESET LINK
            </button>
            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full text-center text-xs text-slate-400 hover:text-white"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {isSupabaseConfigured && !forgotMode && (
          <button
            type="button"
            onClick={() => void loginWithGoogle().catch((e) => setError((e as Error).message))}
            className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            Sign in with Google
          </button>
        )}

        <div className="mt-5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={handleGuest}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#00d2ff]/35 bg-[#00d2ff]/10 py-2.5 text-xs font-bold text-[#00d2ff] hover:bg-[#00d2ff]/20"
          >
            <Zap className="h-4 w-4" />
            Practice Offline as Guest (Solo / Free Roam)
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          Need an account?{' '}
          <Link
            to={searchParams.get('redirect') ? `/signup?redirect=${encodeURIComponent(redirectTarget)}` : '/signup'}
            className="font-bold text-[#ff2a3c] hover:underline"
          >
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
}
