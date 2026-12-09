import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useGameStore } from '@/store/useGameStore';
import { ProtectedRoute, PublicAuthRoute } from '@/components/ProtectedRoute';
import { LandingPage } from '@/pages/LandingPage';
import { SignUpPage } from '@/pages/SignUpPage';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { GaragePage } from '@/pages/GaragePage';
import { CustomizePage } from '@/pages/CustomizePage';
import { MapsPage } from '@/pages/MapsPage';
import { RacePage } from '@/pages/RacePage';
import { MultiplayerLobbyPage } from '@/pages/MultiplayerLobbyPage';
import { CreateRoomPage } from '@/pages/CreateRoomPage';
import { JoinRoomPage } from '@/pages/JoinRoomPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { AchievementsPage } from '@/pages/AchievementsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  const hydrateAuth = useGameStore((s) => s.hydrateAuth);
  const initAuthListener = useGameStore((s) => s.initAuthListener);

  useEffect(() => {
    void hydrateAuth();
    return initAuthListener();
  }, [hydrateAuth, initAuthListener]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route
          path="/signup"
          element={
            <PublicAuthRoute>
              <SignUpPage />
            </PublicAuthRoute>
          }
        />
        <Route
          path="/login"
          element={
            <PublicAuthRoute>
              <LoginPage />
            </PublicAuthRoute>
          }
        />

        {/* Protected routes (accessible to signed-in users and explicit guest sessions) */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/garage"
          element={
            <ProtectedRoute>
              <GaragePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customize"
          element={
            <ProtectedRoute>
              <CustomizePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/maps"
          element={
            <ProtectedRoute>
              <MapsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/race"
          element={
            <ProtectedRoute>
              <RacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/solo"
          element={
            <ProtectedRoute>
              <RacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/achievements"
          element={
            <ProtectedRoute>
              <AchievementsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />

        {/* Account-only protected routes (Supabase / registered account required) */}
        <Route
          path="/multiplayer"
          element={
            <ProtectedRoute requireAccount>
              <MultiplayerLobbyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/multiplayer/create"
          element={
            <ProtectedRoute requireAccount>
              <CreateRoomPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/multiplayer/join"
          element={
            <ProtectedRoute requireAccount>
              <JoinRoomPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute requireAccount>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
