import { create } from 'zustand';
import {
  AudioSettings,
  CarCustomization,
  GameMode,
  GraphicsSettings,
  MapId,
  RaceResultEntry,
  RoomState,
} from '@shared/types';
import { CAR_MAP, getDefaultCustomization } from '@shared/cars';
import {
  PlayerBundle,
  apiSaveCustomization,
  apiSubmitRaceResult,
  apiUnlockCar,
  apiUpdateProfile,
  buildEmptyBundle,
  fetchPlayerBundle,
} from '@/lib/api';
import { ChatMsg } from '@/lib/multiplayer';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

interface GameStoreState {
  token: string | null;
  isGuest: boolean;
  bundle: PlayerBundle | null;
  loadingAuth: boolean;

  selectedCarId: string;
  selectedMapId: MapId;
  selectedMode: GameMode;
  selectedLaps: number;
  damageEnabled: boolean;
  aiCount: number;

  activeRoom: RoomState | null;
  roomChat: ChatMsg[];
  lastRaceResults: {
    results: RaceResultEntry[];
    xpEarned: number;
    creditsEarned: number;
    distanceKm: number;
    topSpeedKmh: number;
  } | null;

  graphics: GraphicsSettings;
  audio: AudioSettings;

  hydrateAuth: () => Promise<void>;
  initAuthListener: () => () => void;
  setSession: (token: string, bundle: PlayerBundle) => void;
  enterGuestMode: (username?: string) => void;
  logout: () => Promise<void>;

  setSelectedCarId: (carId: string) => void;
  setSelectedMapId: (mapId: MapId) => void;
  setSelectedMode: (mode: GameMode) => void;
  setSelectedLaps: (laps: number) => void;
  setDamageEnabled: (enabled: boolean) => void;
  setAiCount: (count: number) => void;

  getCarCustomization: (carId: string) => CarCustomization;
  saveCustomization: (custom: CarCustomization) => Promise<void>;
  unlockCar: (carId: string) => Promise<void>;
  updateProfile: (patch: { username?: string; avatarUrl?: string; favoriteCarId?: string }) => Promise<void>;
  submitRaceOutcome: (payload: {
    mapId: MapId;
    mode: GameMode;
    carId: string;
    results: RaceResultEntry[];
    lapsCompleted: number;
    distanceKm: number;
    topSpeedKmh: number;
    damage: number;
  }) => Promise<void>;

  setActiveRoom: (room: RoomState | null) => void;
  pushChatMessage: (msg: ChatMsg) => void;
  clearChat: () => void;
  setLastRaceResults: (data: GameStoreState['lastRaceResults']) => void;
  updateGraphics: (patch: Partial<GraphicsSettings>) => void;
  updateAudio: (patch: Partial<AudioSettings>) => void;
}

const TOKEN_KEY = 'f1racerzz_token';
const GUEST_KEY = 'f1racerzz_guest';
const GRAPHICS_KEY = 'f1racerzz_graphics';
const AUDIO_KEY = 'f1racerzz_audio';
const CAR_KEY = 'f1racerzz_car';
const MAP_KEY = 'f1racerzz_map';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  token: localStorage.getItem(TOKEN_KEY),
  isGuest: false,
  bundle: null,
  loadingAuth: true,

  selectedCarId: localStorage.getItem(CAR_KEY) || 'aichi-supra-mk5',
  selectedMapId: (localStorage.getItem(MAP_KEY) as MapId) || 'circuit',
  selectedMode: 'solo_ai',
  selectedLaps: 3,
  damageEnabled: true,
  aiCount: 5,

  activeRoom: null,
  roomChat: [],
  lastRaceResults: null,

  graphics: loadJson<GraphicsSettings>(GRAPHICS_KEY, {
    quality: 'high',
    shadows: true,
    particles: true,
    motionBlur: true,
    dynamicFov: true,
  }),
  audio: loadJson<AudioSettings>(AUDIO_KEY, {
    masterVolume: 0.75,
    engineVolume: 0.75,
    sfxVolume: 0.8,
    musicVolume: 0.35,
    muted: false,
  }),

  hydrateAuth: async () => {
    set({ loadingAuth: true });
    try {
      if (isSupabaseConfigured && supabase) {
        const [{ data: sessionData }, { data: userData, error: userErr }] = await Promise.all([
          supabase.auth.getSession(),
          supabase.auth.getUser(),
        ]);
        const supaToken = sessionData.session?.access_token;
        if (supaToken && !userErr && userData.user) {
          const bundle = await fetchPlayerBundle(
            supaToken,
            (userData.user.user_metadata?.username as string | undefined) || undefined
          );
          localStorage.setItem(TOKEN_KEY, supaToken);
          localStorage.removeItem(GUEST_KEY);
          set({ token: supaToken, bundle, isGuest: false, loadingAuth: false });
          return;
        }
      }

      const savedToken = localStorage.getItem(TOKEN_KEY);
      if (savedToken) {
        const bundle = await fetchPlayerBundle(savedToken);
        localStorage.removeItem(GUEST_KEY);
        set({ token: savedToken, bundle, isGuest: false, loadingAuth: false });
        return;
      }

      const guestName = localStorage.getItem(GUEST_KEY);
      if (guestName) {
        set({
          token: null,
          isGuest: true,
          bundle: buildEmptyBundle('guest-local', guestName),
          loadingAuth: false,
        });
        return;
      }
    } catch {
      localStorage.removeItem(TOKEN_KEY);
    }
    set({ token: null, bundle: null, isGuest: false, loadingAuth: false });
  },

  initAuthListener: () => {
    if (!isSupabaseConfigured || !supabase) return () => {};
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(GUEST_KEY);
        set({ token: null, isGuest: false, bundle: null, activeRoom: null, loadingAuth: false });
      } else if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        session?.access_token
      ) {
        try {
          const bundle = await fetchPlayerBundle(
            session.access_token,
            (session.user.user_metadata?.username as string | undefined) || undefined
          );
          localStorage.setItem(TOKEN_KEY, session.access_token);
          localStorage.removeItem(GUEST_KEY);
          set({ token: session.access_token, bundle, isGuest: false, loadingAuth: false });
        } catch {
          // Keep current state until next explicit refresh
        }
      }
    });
    return () => subscription.unsubscribe();
  },

  setSession: (token, bundle) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem(GUEST_KEY);
    const savedLocalCar = localStorage.getItem(CAR_KEY);
    const fav =
      savedLocalCar && bundle.unlockedCars.includes(savedLocalCar)
        ? savedLocalCar
        : CAR_MAP[bundle.profile.favoriteCarId]
          ? bundle.profile.favoriteCarId
          : bundle.unlockedCars[0] || 'aichi-supra-mk5';
    localStorage.setItem(CAR_KEY, fav);
    set({
      token,
      bundle,
      isGuest: false,
      selectedCarId: fav,
      loadingAuth: false,
    });
  },

  enterGuestMode: (username = 'GuestDriver') => {
    localStorage.setItem(GUEST_KEY, username);
    const guestBundle = buildEmptyBundle('guest-local', username);
    set({
      token: null,
      isGuest: true,
      bundle: guestBundle,
      loadingAuth: false,
    });
  },

  logout: async () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(GUEST_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    set({ token: null, isGuest: false, bundle: null, activeRoom: null });
  },

  setSelectedCarId: (carId) => {
    localStorage.setItem(CAR_KEY, carId);
    const { token, bundle, isGuest } = get();
    set({
      selectedCarId: carId,
      bundle: bundle
        ? { ...bundle, profile: { ...bundle.profile, favoriteCarId: carId } }
        : null,
    });
    if (token && !isGuest) {
      void apiUpdateProfile(token, { favoriteCarId: carId }).catch(() => {});
    }
  },
  setSelectedMapId: (mapId) => {
    localStorage.setItem(MAP_KEY, mapId);
    set({ selectedMapId: mapId });
  },
  setSelectedMode: (mode) => set({ selectedMode: mode }),
  setSelectedLaps: (laps) => set({ selectedLaps: laps }),
  setDamageEnabled: (enabled) => set({ damageEnabled: enabled }),
  setAiCount: (count) => set({ aiCount: count }),

  getCarCustomization: (carId) => {
    const bundle = get().bundle;
    return bundle?.customizations[carId] ?? getDefaultCustomization(carId);
  },

  saveCustomization: async (custom) => {
    const { token, bundle, isGuest } = get();
    if (!bundle) return;
    if (isGuest || !token) {
      set({
        bundle: {
          ...bundle,
          customizations: { ...bundle.customizations, [custom.carId]: custom },
        },
      });
      return;
    }
    const updated = await apiSaveCustomization(token, custom);
    set({ bundle: updated });
  },

  unlockCar: async (carId) => {
    const { token, bundle, isGuest } = get();
    if (!bundle) return;
    const spec = CAR_MAP[carId];
    if (!spec) throw new Error('Invalid vehicle');

    if (isGuest || !token) {
      if (bundle.profile.credits < spec.priceCredits) {
        throw new Error(`Need ${spec.priceCredits} CR to unlock this car.`);
      }
      set({
        bundle: {
          ...bundle,
          profile: { ...bundle.profile, credits: bundle.profile.credits - spec.priceCredits },
          unlockedCars: [...bundle.unlockedCars, carId],
        },
      });
      return;
    }
    const updated = await apiUnlockCar(token, carId);
    set({ bundle: updated });
  },

  updateProfile: async (patch) => {
    const { token, bundle, isGuest } = get();
    if (!bundle) return;
    if (isGuest || !token) {
      set({
        bundle: {
          ...bundle,
          profile: { ...bundle.profile, ...patch },
        },
      });
      return;
    }
    const updated = await apiUpdateProfile(token, patch);
    set({ bundle: updated });
  },

  submitRaceOutcome: async (payload) => {
    const { token, bundle, isGuest } = get();
    const localEntry = payload.results.find((r) => !r.isAI) ?? payload.results[0];

    if (!bundle || isGuest || !token) {
      const xpEarned = 180;
      const creditsEarned = 420;
      if (bundle) {
        set({
          bundle: {
            ...bundle,
            profile: {
              ...bundle.profile,
              xp: bundle.profile.xp + xpEarned,
              credits: bundle.profile.credits + creditsEarned,
              totalDistanceKm: Number((bundle.profile.totalDistanceKm + payload.distanceKm).toFixed(2)),
            },
            stats: {
              ...bundle.stats,
              totalRaces: bundle.stats.totalRaces + 1,
              wins: bundle.stats.wins + (localEntry?.position === 1 ? 1 : 0),
              topSpeedKmh: Math.max(bundle.stats.topSpeedKmh, payload.topSpeedKmh),
            },
          },
          lastRaceResults: {
            results: payload.results,
            xpEarned,
            creditsEarned,
            distanceKm: payload.distanceKm,
            topSpeedKmh: payload.topSpeedKmh,
          },
        });
      }
      return;
    }

    const res = await apiSubmitRaceResult(token, {
      mapId: payload.mapId,
      mode: payload.mode,
      carId: payload.carId,
      position: localEntry?.position ?? 1,
      totalRacers: payload.results.length,
      lapsCompleted: payload.lapsCompleted,
      totalTimeMs: localEntry?.totalTimeMs ?? 0,
      bestLapMs: localEntry?.bestLapMs ?? null,
      distanceKm: payload.distanceKm,
      topSpeedKmh: payload.topSpeedKmh,
      damage: payload.damage,
    });
    set({
      bundle: res.bundle,
      lastRaceResults: {
        results: payload.results,
        xpEarned: res.reward.xp,
        creditsEarned: res.reward.credits,
        distanceKm: payload.distanceKm,
        topSpeedKmh: payload.topSpeedKmh,
      },
    });
  },

  setActiveRoom: (room) => set({ activeRoom: room }),
  pushChatMessage: (msg) =>
    set((s) => ({ roomChat: [...s.roomChat.slice(-40), msg] })),
  clearChat: () => set({ roomChat: [] }),
  setLastRaceResults: (data) => set({ lastRaceResults: data }),

  updateGraphics: (patch) =>
    set((s) => {
      const next = { ...s.graphics, ...patch };
      localStorage.setItem(GRAPHICS_KEY, JSON.stringify(next));
      return { graphics: next };
    }),

  updateAudio: (patch) =>
    set((s) => {
      const next = { ...s.audio, ...patch };
      localStorage.setItem(AUDIO_KEY, JSON.stringify(next));
      return { audio: next };
    }),
}));
