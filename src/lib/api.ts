import {
  CarCustomization,
  GameMode,
  LeaderboardEntry,
  MapId,
  MultiplayerRaceType,
  PlayerAchievement,
  PlayerProfile,
  PlayerStats,
  RoomState,
} from '@shared/types';
import { CAR_MAP, getDefaultCustomization } from '@shared/cars';
import { MAP_CONFIG_BY_ID } from '@shared/maps';
import { ACHIEVEMENTS, calculateRaceReward, getLevelProgress } from '@shared/progression';
import { isSupabaseConfigured, supabase } from './supabase';

export interface PlayerBundle {
  profile: PlayerProfile;
  stats: PlayerStats;
  unlockedCars: string[];
  customizations: Record<string, CarCustomization>;
  achievements: PlayerAchievement[];
  friendIds: string[];
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:4000';
  }
  return '';
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const base = getApiBaseUrl();
  if (!base) {
    throw new Error('Backend API URL is not configured.');
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function signUpAccount(params: {
  email: string;
  username: string;
  password: string;
}): Promise<{ token: string; bundle: PlayerBundle; needsEmailVerify?: boolean }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: { data: { username: params.username.trim() } },
    });
    if (error) throw new Error(error.message);
    if (!data.session) {
      return {
        token: '',
        needsEmailVerify: true,
        bundle: buildEmptyBundle(data.user?.id || 'pending', params.username),
      };
    }
    const token = data.session.access_token;
    const bundle = await fetchPlayerBundle(token, params.username);
    return { token, bundle };
  }

  const res = await apiFetch<{ token: string } & PlayerBundle>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    token: res.token,
    bundle: {
      profile: res.profile,
      stats: res.stats,
      unlockedCars: res.unlockedCars,
      customizations: res.customizations,
      achievements: res.achievements,
      friendIds: res.friendIds,
    },
  };
}

export async function loginAccount(params: {
  identifier: string;
  password: string;
}): Promise<{ token: string; bundle: PlayerBundle }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: params.identifier.trim(),
      password: params.password,
    });
    if (error) throw new Error(error.message);
    const token = data.session.access_token;
    const bundle = await fetchPlayerBundle(token);
    return { token, bundle };
  }

  const res = await apiFetch<{ token: string } & PlayerBundle>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    token: res.token,
    bundle: {
      profile: res.profile,
      stats: res.stats,
      unlockedCars: res.unlockedCars,
      customizations: res.customizations,
      achievements: res.achievements,
      friendIds: res.friendIds,
    },
  };
}

export async function loginWithGoogle(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Google OAuth requires Supabase credentials configured.');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/dashboard` },
  });
  if (error) throw new Error(error.message);
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Password reset email requires Supabase Auth configuration.');
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/settings`,
  });
  if (error) throw new Error(error.message);
}

export async function fetchPlayerBundle(
  token: string,
  usernameHint?: string
): Promise<PlayerBundle> {
  if (getApiBaseUrl()) {
    const q = usernameHint ? `?username=${encodeURIComponent(usernameHint)}` : '';
    return apiFetch<PlayerBundle>(`/api/player/me${q}`, {}, token);
  }

  // Direct Supabase client fallback when external Express server URL isn't set
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser(token);
    const uid = userData.user?.id;
    if (!uid) throw new Error('Invalid session');

    const [profRes, statsRes, carsRes, custRes, achRes, friendRes] = await Promise.all([
      supabase
        .from('player_profiles')
        .select('id, user_id, username, player_tag, avatar_url, level, xp, credits, total_distance_km, favorite_car_id, created_at')
        .eq('user_id', uid)
        .single(),
      supabase
        .from('player_statistics')
        .select('total_races, wins, losses, podiums, best_lap_ms_by_map, top_speed_kmh, total_drifts, total_crashes')
        .eq('user_id', uid)
        .single(),
      supabase.from('unlocked_cars').select('car_id').eq('user_id', uid),
      supabase
        .from('car_customizations')
        .select('car_id, paint_color, metallic_finish, wheel_id, wheel_color, spoiler_id, body_kit_id, neon_color, window_tint, plate_text')
        .eq('user_id', uid),
      supabase
        .from('player_achievements')
        .select('achievement_id, progress, unlocked_at')
        .eq('user_id', uid),
      supabase.from('friendships').select('friend_user_id').eq('user_id', uid),
    ]);

    if (profRes.error) throw new Error(profRes.error.message);
    const p = profRes.data;
    const s = (statsRes.data ?? {}) as {
      total_races?: number;
      wins?: number;
      losses?: number;
      podiums?: number;
      best_lap_ms_by_map?: Partial<Record<MapId, number>>;
      top_speed_kmh?: number;
      total_drifts?: number;
      total_crashes?: number;
    };
    const customizations: Record<string, CarCustomization> = {};
    for (const c of custRes.data ?? []) {
      customizations[c.car_id] = {
        carId: c.car_id,
        paintColor: c.paint_color,
        metallicFinish: c.metallic_finish,
        wheelId: c.wheel_id,
        wheelColor: c.wheel_color,
        spoilerId: c.spoiler_id,
        bodyKitId: c.body_kit_id,
        neonColor: c.neon_color,
        windowTint: c.window_tint,
        plateText: c.plate_text,
      };
    }

    return {
      profile: {
        id: p.id,
        userId: p.user_id,
        username: p.username,
        playerTag: p.player_tag,
        avatarUrl: p.avatar_url,
        level: p.level,
        xp: p.xp,
        credits: p.credits,
        totalDistanceKm: Number(p.total_distance_km || 0),
        favoriteCarId: p.favorite_car_id,
        createdAt: p.created_at,
      },
      stats: {
        userId: uid,
        totalRaces: s.total_races ?? 0,
        wins: s.wins ?? 0,
        losses: s.losses ?? 0,
        podiums: s.podiums ?? 0,
        bestLapMsByMap: s.best_lap_ms_by_map ?? {},
        topSpeedKmh: s.top_speed_kmh ?? 0,
        totalDrifts: s.total_drifts ?? 0,
        totalCrashes: s.total_crashes ?? 0,
      },
      unlockedCars: (carsRes.data ?? []).map((x) => x.car_id),
      customizations,
      achievements: (achRes.data ?? []).map((a) => ({
        achievementId: a.achievement_id,
        progress: a.progress,
        unlockedAt: a.unlocked_at,
      })),
      friendIds: (friendRes.data ?? []).map((f) => f.friend_user_id),
    };
  }

  throw new Error('No backend configured');
}

export async function apiUnlockCar(token: string, carId: string): Promise<PlayerBundle> {
  if (getApiBaseUrl()) {
    return apiFetch<PlayerBundle>(
      '/api/player/unlock-car',
      { method: 'POST', body: JSON.stringify({ carId }) },
      token
    );
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    const spec = CAR_MAP[carId];
    if (!spec) throw new Error('Invalid car');
    if (bundle.profile.credits < spec.priceCredits) throw new Error('Not enough credits');
    await supabase
      .from('player_profiles')
      .update({ credits: bundle.profile.credits - spec.priceCredits })
      .eq('user_id', bundle.profile.userId);
    await supabase
      .from('unlocked_cars')
      .insert({ user_id: bundle.profile.userId, car_id: carId });
    return fetchPlayerBundle(token);
  }
  throw new Error('Backend required');
}

export async function apiSaveCustomization(
  token: string,
  custom: CarCustomization
): Promise<PlayerBundle> {
  if (getApiBaseUrl()) {
    return apiFetch<PlayerBundle>(
      '/api/player/customize',
      { method: 'POST', body: JSON.stringify(custom) },
      token
    );
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    await supabase.from('car_customizations').upsert(
      {
        user_id: bundle.profile.userId,
        car_id: custom.carId,
        paint_color: custom.paintColor,
        metallic_finish: custom.metallicFinish,
        wheel_id: custom.wheelId,
        wheel_color: custom.wheelColor,
        spoiler_id: custom.spoilerId,
        body_kit_id: custom.bodyKitId,
        neon_color: custom.neonColor,
        window_tint: custom.windowTint,
        plate_text: custom.plateText,
      },
      { onConflict: 'user_id,car_id' }
    );
    return fetchPlayerBundle(token);
  }
  throw new Error('Backend required');
}

export async function apiUpdateProfile(
  token: string,
  patch: { username?: string; avatarUrl?: string; favoriteCarId?: string }
): Promise<PlayerBundle> {
  if (getApiBaseUrl()) {
    return apiFetch<PlayerBundle>(
      '/api/player/profile',
      { method: 'PATCH', body: JSON.stringify(patch) },
      token
    );
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    await supabase
      .from('player_profiles')
      .update({
        ...(patch.username ? { username: patch.username } : {}),
        ...(patch.avatarUrl ? { avatar_url: patch.avatarUrl } : {}),
        ...(patch.favoriteCarId ? { favorite_car_id: patch.favoriteCarId } : {}),
      })
      .eq('user_id', bundle.profile.userId);
    return fetchPlayerBundle(token);
  }
  throw new Error('Backend required');
}

export async function apiSubmitRaceResult(
  token: string,
  payload: {
    mapId: MapId;
    mode: GameMode;
    carId: string;
    position: number;
    totalRacers: number;
    lapsCompleted: number;
    totalTimeMs: number;
    bestLapMs: number | null;
    distanceKm: number;
    topSpeedKmh: number;
    damage: number;
  }
): Promise<{ reward: { xp: number; credits: number }; bundle: PlayerBundle }> {
  if (getApiBaseUrl()) {
    return apiFetch('/api/races/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, token);
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    const mapCfg = MAP_CONFIG_BY_ID[payload.mapId];
    const reward = calculateRaceReward({
      mode: payload.mode,
      position: payload.position,
      totalRacers: payload.totalRacers,
      lapsCompleted: payload.lapsCompleted,
      bestLapMs: payload.bestLapMs,
      parLapMs: mapCfg.parLapMs,
      damage: payload.damage,
    });
    const newXp = bundle.profile.xp + reward.xp;
    const { level } = getLevelProgress(newXp);
    const bestMap = { ...bundle.stats.bestLapMsByMap };
    if (payload.bestLapMs && (!bestMap[payload.mapId] || payload.bestLapMs < bestMap[payload.mapId]!)) {
      bestMap[payload.mapId] = payload.bestLapMs;
    }
    await supabase
      .from('player_profiles')
      .update({
        xp: newXp,
        level,
        credits: bundle.profile.credits + reward.credits,
        total_distance_km: bundle.profile.totalDistanceKm + payload.distanceKm,
      })
      .eq('user_id', bundle.profile.userId);
    await supabase
      .from('player_statistics')
      .update({
        total_races: bundle.stats.totalRaces + (payload.mode === 'free_roam' ? 0 : 1),
        wins: bundle.stats.wins + (payload.position === 1 && payload.totalRacers > 1 ? 1 : 0),
        losses: bundle.stats.losses + (payload.position > 1 && payload.totalRacers > 1 ? 1 : 0),
        podiums: bundle.stats.podiums + (payload.position <= 3 ? 1 : 0),
        best_lap_ms_by_map: bestMap,
        top_speed_kmh: Math.max(bundle.stats.topSpeedKmh, payload.topSpeedKmh),
      })
      .eq('user_id', bundle.profile.userId);
    await supabase.from('race_results').insert({
      user_id: bundle.profile.userId,
      map_id: payload.mapId,
      game_mode: payload.mode,
      car_id: payload.carId,
      position: payload.position,
      total_time_ms: payload.totalTimeMs,
      best_lap_ms: payload.bestLapMs,
      xp_earned: reward.xp,
      credits_earned: reward.credits,
    });
    const nextBundle = await fetchPlayerBundle(token);
    return { reward, bundle: nextBundle };
  }
  throw new Error('Backend required');
}

export async function apiAddFriend(token: string, playerTag: string): Promise<PlayerBundle> {
  if (getApiBaseUrl()) {
    return apiFetch<PlayerBundle>(
      '/api/player/friends',
      { method: 'POST', body: JSON.stringify({ playerTag }) },
      token
    );
  }
  throw new Error('Backend API URL required to look up friends');
}

export async function apiFetchLeaderboard(
  mapId?: MapId,
  friendIds?: string[]
): Promise<LeaderboardEntry[]> {
  if (getApiBaseUrl()) {
    const params = new URLSearchParams();
    if (mapId) params.set('mapId', mapId);
    if (friendIds && friendIds.length > 0) params.set('friendIds', friendIds.join(','));
    return apiFetch<LeaderboardEntry[]>(`/api/leaderboard?${params.toString()}`);
  }
  if (isSupabaseConfigured && supabase) {
    // Prefer single-query SQL RPC (uses covering indexes + single round-trip)
    const rpcRes = await supabase.rpc('get_leaderboard', {
      p_map_id: mapId ?? null,
      p_friend_ids: friendIds && friendIds.length > 0 ? friendIds : null,
      p_limit: 50,
    });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return rpcRes.data.map((r: Record<string, unknown>) => ({
        rank: Number(r.rank),
        userId: String(r.user_id),
        username: String(r.username),
        playerTag: String(r.player_tag),
        avatarUrl: String(r.avatar_url),
        level: Number(r.level),
        xp: Number(r.xp),
        wins: Number(r.wins),
        totalRaces: Number(r.total_races),
        winRate: Number(r.win_rate),
        bestLapMs: r.best_lap_ms === null ? null : Number(r.best_lap_ms),
        favoriteCarId: String(r.favorite_car_id),
      }));
    }

    let q = supabase
      .from('player_profiles')
      .select('user_id, username, player_tag, avatar_url, level, xp, favorite_car_id')
      .order('xp', { ascending: false })
      .limit(50);
    if (friendIds && friendIds.length > 0) q = q.in('user_id', friendIds);
    const { data: profs } = await q;
    const uids = (profs ?? []).map((p) => p.user_id);
    const { data: stats } = uids.length
      ? await supabase
          .from('player_statistics')
          .select('user_id, total_races, wins, best_lap_ms_by_map')
          .in('user_id', uids)
      : { data: [] };
    const sMap = new Map((stats ?? []).map((s) => [s.user_id, s]));
    return (profs ?? []).map((p, idx) => {
      const s = sMap.get(p.user_id);
      const tot = s?.total_races ?? 0;
      const wins = s?.wins ?? 0;
      const bm = (s?.best_lap_ms_by_map ?? {}) as Partial<Record<MapId, number>>;
      return {
        rank: idx + 1,
        userId: p.user_id,
        username: p.username,
        playerTag: p.player_tag,
        avatarUrl: p.avatar_url,
        level: p.level,
        xp: p.xp,
        wins,
        totalRaces: tot,
        winRate: tot > 0 ? Math.round((wins / tot) * 100) : 0,
        bestLapMs: mapId ? bm[mapId] ?? null : null,
        favoriteCarId: p.favorite_car_id,
      };
    });
  }
  return [];
}

export async function apiListRooms(): Promise<RoomState[]> {
  if (getApiBaseUrl()) {
    return apiFetch<RoomState[]>('/api/rooms');
  }
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('multiplayer_rooms')
      .select(
        'id, room_code, name, host_user_id, is_private, password_hash, map_id, race_type, laps, max_players, damage_enabled, status, created_at, room_players(user_id, car_id, customization, is_ready, is_connected, slot_index)'
      )
      .eq('is_private', false)
      .neq('status', 'finished')
      .order('created_at', { ascending: false })
      .limit(25);

    const playerIds = Array.from(
      new Set(
        (data ?? []).flatMap((r) =>
          (r.room_players ?? []).map((rp: Record<string, unknown>) => String(rp.user_id))
        )
      )
    );
    const { data: profs } =
      playerIds.length > 0
        ? await supabase
            .from('player_profiles')
            .select('user_id, username, avatar_url, level')
            .in('user_id', playerIds)
        : { data: [] };
    const profMap = new Map((profs ?? []).map((p) => [p.user_id, p]));

    return (data ?? []).map((r) => ({
      id: r.id,
      roomCode: r.room_code,
      name: r.name,
      hostUserId: r.host_user_id,
      isPrivate: r.is_private,
      hasPassword: Boolean(r.password_hash),
      mapId: r.map_id,
      raceType: r.race_type,
      laps: r.laps,
      maxPlayers: r.max_players,
      damageEnabled: r.damage_enabled,
      status: r.status,
      players: (r.room_players ?? []).map((rp: Record<string, unknown>) => {
        const uid = String(rp.user_id);
        const prof = profMap.get(uid);
        return {
          userId: uid,
          username: prof?.username ?? 'Racer',
          avatarUrl:
            prof?.avatar_url ??
            `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${uid}`,
          level: prof?.level ?? 1,
          carId: String(rp.car_id),
          customization:
            (rp.customization as CarCustomization) || getDefaultCustomization(String(rp.car_id)),
          isReady: Boolean(rp.is_ready),
          isHost: uid === r.host_user_id,
          isConnected: Boolean(rp.is_connected),
          slotIndex: Number(rp.slot_index || 0),
        };
      }),
      createdAt: r.created_at,
    }));
  }
  return [];
}

export async function apiCreateRoom(
  token: string,
  params: {
    name: string;
    isPrivate: boolean;
    password?: string;
    mapId: MapId;
    raceType: MultiplayerRaceType;
    laps: number;
    maxPlayers: number;
    damageEnabled: boolean;
    carId: string;
    customization: CarCustomization;
  }
): Promise<RoomState> {
  if (getApiBaseUrl()) {
    return apiFetch<RoomState>(
      '/api/rooms',
      { method: 'POST', body: JSON.stringify(params) },
      token
    );
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const { data: roomRow, error } = await supabase
      .from('multiplayer_rooms')
      .insert({
        room_code: code,
        name: params.name,
        host_user_id: bundle.profile.userId,
        is_private: params.isPrivate,
        map_id: params.mapId,
        race_type: params.raceType,
        laps: params.laps,
        max_players: params.maxPlayers,
        damage_enabled: params.damageEnabled,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await supabase.from('room_players').insert({
      room_id: roomRow.id,
      user_id: bundle.profile.userId,
      car_id: params.carId,
      customization: params.customization,
      is_ready: true,
      slot_index: 0,
    });
    return {
      id: roomRow.id,
      roomCode: code,
      name: roomRow.name,
      hostUserId: bundle.profile.userId,
      isPrivate: roomRow.is_private,
      hasPassword: false,
      mapId: roomRow.map_id,
      raceType: roomRow.race_type,
      laps: roomRow.laps,
      maxPlayers: roomRow.max_players,
      damageEnabled: roomRow.damage_enabled,
      status: 'waiting',
      players: [
        {
          userId: bundle.profile.userId,
          username: bundle.profile.username,
          avatarUrl: bundle.profile.avatarUrl,
          level: bundle.profile.level,
          carId: params.carId,
          customization: params.customization,
          isReady: true,
          isHost: true,
          isConnected: true,
          slotIndex: 0,
        },
      ],
      createdAt: roomRow.created_at,
    };
  }
  throw new Error('Multiplayer server or Supabase is required to create rooms.');
}

export async function apiJoinRoom(
  token: string,
  params: {
    roomCode: string;
    password?: string;
    carId: string;
    customization: CarCustomization;
  }
): Promise<RoomState> {
  if (getApiBaseUrl()) {
    return apiFetch<RoomState>(
      '/api/rooms/join',
      { method: 'POST', body: JSON.stringify(params) },
      token
    );
  }
  if (isSupabaseConfigured && supabase) {
    const bundle = await fetchPlayerBundle(token);
    const { data: r, error } = await supabase
      .from('multiplayer_rooms')
      .select('*, room_players(*)')
      .eq('room_code', params.roomCode.trim().toUpperCase())
      .single();
    if (error || !r) throw new Error('Room not found');
    const slot = (r.room_players ?? []).length;
    await supabase.from('room_players').upsert({
      room_id: r.id,
      user_id: bundle.profile.userId,
      car_id: params.carId,
      customization: params.customization,
      is_ready: false,
      slot_index: slot,
    });
    const list = await apiListRooms();
    const matched = list.find((x) => x.roomCode === r.room_code);
    if (matched) return matched;
  }
  throw new Error('Multiplayer server or Supabase is required to join rooms.');
}

export async function apiLeaveRoom(token: string, roomCode: string): Promise<void> {
  if (getApiBaseUrl()) {
    await apiFetch(`/api/rooms/${encodeURIComponent(roomCode)}/leave`, { method: 'POST' }, token);
  }
}

export function buildEmptyBundle(userId: string, username: string): PlayerBundle {
  return {
    profile: {
      id: userId,
      userId,
      username,
      playerTag: `APX-${userId.slice(0, 5).toUpperCase() || 'GUEST'}`,
      avatarUrl: `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${encodeURIComponent(username)}`,
      level: 1,
      xp: 0,
      credits: 1500,
      totalDistanceKm: 0,
      favoriteCarId: 'aichi-supra-mk5',
      createdAt: new Date().toISOString(),
    },
    stats: {
      userId,
      totalRaces: 0,
      wins: 0,
      losses: 0,
      podiums: 0,
      bestLapMsByMap: {},
      topSpeedKmh: 0,
      totalDrifts: 0,
      totalCrashes: 0,
    },
    unlockedCars: ['aichi-supra-mk5', 'bavaria-mgt4', 'yokohama-r35'],
    customizations: {},
    achievements: ACHIEVEMENTS.map((a) => ({
      achievementId: a.id,
      progress: 0,
      unlockedAt: null,
    })),
    friendIds: [],
  };
}
