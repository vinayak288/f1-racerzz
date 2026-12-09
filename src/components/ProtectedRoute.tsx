import { ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useGameStore } from '@/store/useGameStore';
import { LoadingScreen } from '@/components/LoadingScreen';

interface ProtectedRouteProps {
  children: ReactNode;
  /** Require a signed-in registered account (rejects unauthenticated & guest sessions) */
  requireAccount?: boolean;
}

/**
 * Guards authenticated and account-only routes in F1 Racerzz.
 * Waits for session hydration before deciding whether to render or redirect.
 */
export function ProtectedRoute({ children, requireAccount = false }: ProtectedRouteProps) {
  const location = useLocation();
  const { bundle, token, isGuest, loadingAuth } = useGameStore();

  if (loadingAuth) {
    return (
      <LoadingScreen
        title="VERIFYING DRIVER SESSION..."
        subtitle="Checking authentication & paddock credentials"
      />
    );
  }

  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);

  if (!bundle) {
    return <Navigate to={`/login?redirect=${returnTo}`} replace />;
  }

  if (requireAccount && (isGuest || !token)) {
    return (
      <Navigate
        to={`/login?reason=account_required&redirect=${returnTo}`}
        replace
      />
    );
  }

  return <>{children}</>;
}

/**
 * Prevents already signed-in registered users from getting stuck on /login or /signup.
 */
export function PublicAuthRoute({ children }: { children: ReactNode }) {
  const [searchParams] = useSearchParams();
  const { bundle, token, isGuest, loadingAuth } = useGameStore();
  const rawRedirect = searchParams.get('redirect') || '/dashboard';
  const redirectTarget = rawRedirect.startsWith('/') ? rawRedirect : '/dashboard';

  if (loadingAuth) {
    return (
      <LoadingScreen
        title="LOADING PADDOCK..."
        subtitle="Restoring active driver session"
      />
    );
  }

  if (bundle && token && !isGuest) {
    return <Navigate to={redirectTarget} replace />;
  }

  return <>{children}</>;
}
