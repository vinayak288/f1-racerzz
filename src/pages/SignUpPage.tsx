import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { loginWithGoogle, signUpAccount } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useGameStore } from '@/store/useGameStore';

export function SignUpPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSession } = useGameStore();
  const rawRedirect = searchParams.get('redirect') || '/dashboard';
  const redirectTarget = rawRedirect.startsWith('/') ? rawRedirect : '/dashboard';
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (username.trim().length < 2) {
      setError('Username must be at least 2 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await signUpAccount({ email, username, password });
      if (res.needsEmailVerify) {
        setNotice('Account created! Please check your email to confirm your account, then log in.');
      } else {
        setSession(res.token, res.bundle);
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError((err as Error).message);
    }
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
            <h1 className="font-display text-2xl font-black text-white">CREATE DRIVER ACCOUNT</h1>
            <p className="text-xs text-slate-400">Save garage progress, XP, and race online</p>
          </div>
        </div>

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

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
              Driver Username
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="MaxVelocity"
              className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="driver@apexracerzz.com"
              className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-white/15 bg-[#090d16] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00d2ff]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff2a3c] to-[#ff6b00] py-3 font-display text-sm font-bold text-white shadow-lg disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {loading ? 'CREATING PROFILE...' : 'JOIN THE GRID'}
          </button>
        </form>

        {isSupabaseConfigured && (
          <button
            type="button"
            onClick={handleGoogle}
            className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            Continue with Google
          </button>
        )}

        <p className="mt-5 text-center text-xs text-slate-400">
          Already licensed?{' '}
          <Link
            to={searchParams.get('redirect') ? `/login?redirect=${encodeURIComponent(redirectTarget)}` : '/login'}
            className="font-bold text-[#00d2ff] hover:underline"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
