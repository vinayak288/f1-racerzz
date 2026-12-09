import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  CarCustomization,
  LeaderboardEntry,
  MapId,
  PlayerAchievement,
  PlayerProfile,
  PlayerStats,
  RaceResultEntry,
} from '../../shared/types.js';
import { CAR_MAP, getDefaultCustomization } from '../../shared/cars.js';
import { ACHIEVEMENTS, getLevelProgress } from '../../shared/progression.js';

interface LocalUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  profile: PlayerProfile;
  stats: PlayerStats;
  unlockedCars: string[];
  customizations: Record<string, CarCustomization>;
  achievements: PlayerAchievement[];
  friendIds: string[];
  raceHistory: RaceResultEntry[];
}

interface LocalDbFile {
  users: Record<string, LocalUserRecord>;
}

const STARTER_CARS = ['aichi-supra-mk5', 'bavaria-mgt4', 'yokohama-r35'];

export class DataStore {
  private supabase: SupabaseClient | null = null;
  private localDbPath: string;
  private localDb: LocalDbFile = { users: {} };

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key && !url.includes('your-project')) {
      this.supabase = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      console.log('[DataStore] Connected to Supabase PostgreSQL');
    } else {
      console.log('[DataStore] Running with local JSON persistence (server/data/store.json)');
    }

    const dataDir = path.resolve(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    this.localDbPath = path.join(dataDir, 'store.json');
    this.loadLocal();
  }

  public isSupabaseEnabled(): boolean {
    return this.supabase !== null;
  }

  private loadLocal(): void {
    try {
      if (fs.existsSync(this.localDbPath)) {
        const raw = fs.readFileSync(this.localDbPath, 'utf-8');
        this.localDb = JSON.parse(raw) as LocalDbFile;
      }
    } catch {
      this.localDb = { users: {} };
    }
  }

  private saveLocal(): void {
    fs.writeFileSync(this.localDbPath, JSON.stringify(this.localDb, null, 2), 'utf-8');
  }

  public async registerLocalUser(email: string, username: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanUser = username.trim();
    const existing = Object.values(this.localDb.users).find(
      (u) =>
        u.email.toLowerCase() === normalizedEmail ||
        u.profile.username.toLowerCase() === cleanUser.toLowerCase()
    );
    if (existing) {
      throw new Error('Email or username is already registered.');
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();

    const record: LocalUserRecord = {
      id: userId,
      email: normalizedEmail,
      passwordHash,
      profile: {
        id: crypto.randomUUID(),
        userId,
        username: cleanUser,
        playerTag: `APX-${userId.slice(0, 5).toUpperCase()}`,
        avatarUrl: `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${encodeURIComponent(cleanUser)}`,
        level: 1,
        xp: 0,
        credits: 1500,
        totalDistanceKm: 0,
        favoriteCarId: 'aichi-supra-mk5',
        createdAt: now,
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
      unlockedCars: [...STARTER_CARS],
      customizations: {},
      achievements: ACHIEVEMENTS.map((a) => ({
        achievementId: a.id,
        progress: 0,
        unlockedAt: null,
      })),
      friendIds: [],
      raceHistory: [],
    };

    this.localDb.users[userId] = record;
    this.saveLocal();
    return this.toPlayerBundle(record);
  }

  public async loginLocalUser(emailOrUser: string, password: string) {
    const q = emailOrUser.trim().toLowerCase();
    const found = Object.values(this.localDb.users).find(
      (u) => u.email.toLowerCase() === q || u.profile.username.toLowerCase() === q
    );
    if (!found) {
      throw new Error('Invalid email/username or password.');
    }
    const ok = await bcrypt.compare(password, found.passwordHash);
    if (!ok) {
      throw new Error('Invalid email/username or password.');
    }
    return this.toPlayerBundle(found);
  }

  public async getPlayerBundle(userId: string) {
    if (this.supabase) {
      return this.getSupabaseBundle(userId);
    }
    const u = this.localDb.users[userId];
    if (!u) return null;
    return this.toPlayerBundle(u);
  }

  public async ensureSupabaseUser(userId: string, email: string, username?: string) {
    if (!this.supabase) return this.getPlayerBundle(userId);
    const { data: existing } = await this.supabase
      .from('player_profiles')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!existing) {
      const cleanName = (username || email.split('@')[0] || 'Racer').slice(0, 18);
      await this.supabase.from('users').upsert({ id: userId, email });
      await Promise.all([
        this.supabase.from('player_profiles').upsert({
          user_id: userId,
          username: `${cleanName}_${userId.slice(0, 4)}`,
          player_tag: `APX-${userId.slice(0, 5).toUpperCase()}`,
          avatar_url: `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${userId}`,
        }),
        this.supabase.from('player_statistics').upsert({ user_id: userId }),
        this.supabase.from('unlocked_cars').upsert(
          STARTER_CARS.map((carId) => ({ user_id: userId, car_id: carId })),
          { onConflict: 'user_id,car_id' }
        ),
      ]);
    }
    return this.getSupabaseBundle(userId);
  }

  private async getSupabaseBundle(userId: string) {
    if (!this.supabase) return null;
    const [profRes, statsRes, carsRes, custRes, achRes, friendRes] = await Promise.all([
      this.supabase
        .from('player_profiles')
        .select('id, user_id, username, player_tag, avatar_url, level, xp, credits, total_distance_km, favorite_car_id, created_at')
        .eq('user_id', userId)
        .maybeSingle(),
      this.supabase
        .from('player_statistics')
        .select('total_races, wins, losses, podiums, best_lap_ms_by_map, top_speed_kmh, total_drifts, total_crashes')
        .eq('user_id', userId)
        .maybeSingle(),
      this.supabase.from('unlocked_cars').select('car_id').eq('user_id', userId),
      this.supabase
        .from('car_customizations')
        .select('car_id, paint_color, metallic_finish, wheel_id, wheel_color, spoiler_id, body_kit_id, neon_color, window_tint, plate_text')
        .eq('user_id', userId),
      this.supabase
        .from('player_achievements')
        .select('achievement_id, progress, unlocked_at')
        .eq('user_id', userId),
      this.supabase.from('friendships').select('friend_user_id').eq('user_id', userId),
    ]);

    if (!profRes.data) return null;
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
    for (const row of custRes.data ?? []) {
      customizations[row.car_id] = {
        carId: row.car_id,
        paintColor: row.paint_color,
        metallicFinish: row.metallic_finish,
        wheelId: row.wheel_id,
        wheelColor: row.wheel_color,
        spoilerId: row.spoiler_id,
        bodyKitId: row.body_kit_id,
        neonColor: row.neon_color,
        windowTint: row.window_tint,
        plateText: row.plate_text,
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
      } satisfies PlayerProfile,
      stats: {
        userId,
        totalRaces: s.total_races ?? 0,
        wins: s.wins ?? 0,
        losses: s.losses ?? 0,
        podiums: s.podiums ?? 0,
        bestLapMsByMap: s.best_lap_ms_by_map ?? {},
        topSpeedKmh: s.top_speed_kmh ?? 0,
        totalDrifts: s.total_drifts ?? 0,
        totalCrashes: s.total_crashes ?? 0,
      } satisfies PlayerStats,
      unlockedCars: (carsRes.data ?? []).map((r) => r.car_id),
      customizations,
      achievements: (achRes.data ?? []).map((a) => ({
        achievementId: a.achievement_id,
        progress: a.progress,
        unlockedAt: a.unlocked_at,
      })),
      friendIds: (friendRes.data ?? []).map((f) => f.friend_user_id),
    };
  }

  private toPlayerBundle(u: LocalUserRecord) {
    return {
      profile: u.profile,
      stats: u.stats,
      unlockedCars: u.unlockedCars,
      customizations: u.customizations,
      achievements: u.achievements,
      friendIds: u.friendIds,
    };
  }

  public async updateProfile(
    userId: string,
    patch: { username?: string; avatarUrl?: string; favoriteCarId?: string }
  ) {
    if (this.supabase) {
      const updates: Record<string, string> = {};
      if (patch.username) updates.username = patch.username.trim();
      if (patch.avatarUrl) updates.avatar_url = patch.avatarUrl;
      if (patch.favoriteCarId) updates.favorite_car_id = patch.favoriteCarId;
      await this.supabase.from('player_profiles').update(updates).eq('user_id', userId);
      return this.getSupabaseBundle(userId);
    }

    const u = this.localDb.users[userId];
    if (!u) throw new Error('Player not found');
    if (patch.username) u.profile.username = patch.username.trim();
    if (patch.avatarUrl) u.profile.avatarUrl = patch.avatarUrl;
    if (patch.favoriteCarId) u.profile.favoriteCarId = patch.favoriteCarId;
    this.saveLocal();
    return this.toPlayerBundle(u);
  }

  public async unlockCar(userId: string, carId: string) {
    const spec = CAR_MAP[carId];
    if (!spec) throw new Error('Invalid car ID');

    const bundle = await this.getPlayerBundle(userId);
    if (!bundle) throw new Error('Player not found');
    if (bundle.unlockedCars.includes(carId)) return bundle;
    if (bundle.profile.credits < spec.priceCredits) {
      throw new Error(`Need ${spec.priceCredits} Credits (you have ${bundle.profile.credits})`);
    }

    if (this.supabase) {
      await this.supabase
        .from('player_profiles')
        .update({ credits: bundle.profile.credits - spec.priceCredits })
        .eq('user_id', userId);
      await this.supabase.from('unlocked_cars').insert({ user_id: userId, car_id: carId });
      return this.getSupabaseBundle(userId);
    }

    const u = this.localDb.users[userId];
    u.profile.credits -= spec.priceCredits;
    u.unlockedCars.push(carId);
    this.saveLocal();
    return this.toPlayerBundle(u);
  }

  public async saveCustomization(userId: string, custom: CarCustomization) {
    if (this.supabase) {
      await this.supabase.from('car_customizations').upsert(
        {
          user_id: userId,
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
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,car_id' }
      );
      return this.getSupabaseBundle(userId);
    }

    const u = this.localDb.users[userId];
    if (!u) throw new Error('Player not found');
    u.customizations[custom.carId] = custom;
    this.saveLocal();
    return this.toPlayerBundle(u);
  }

  public async recordRaceResult(params: {
    userId: string;
    mapId: MapId;
    gameMode: string;
    carId: string;
    position: number;
    totalRacers: number;
    totalTimeMs: number;
    bestLapMs: number | null;
    distanceKm: number;
    topSpeedKmh: number;
    xpEarned: number;
    creditsEarned: number;
    roomId?: string;
  }) {
    const bundle = await this.getPlayerBundle(params.userId);
    if (!bundle) return null;

    const isOfficialRace = params.gameMode !== 'free_roam';
    const isWin = isOfficialRace && params.totalRacers > 1 && params.position === 1;
    const isLoss = isOfficialRace && params.totalRacers > 1 && params.position > 1;
    const isPodium = isOfficialRace && params.position <= 3;

    const newXp = bundle.profile.xp + params.xpEarned;
    const { level: newLevel } = getLevelProgress(newXp);
    const newCredits = bundle.profile.credits + params.creditsEarned;
    const newDist = Number((bundle.profile.totalDistanceKm + params.distanceKm).toFixed(2));
    const newTopSpeed = Math.max(bundle.stats.topSpeedKmh, Math.round(params.topSpeedKmh));

    const bestMapLaps = { ...bundle.stats.bestLapMsByMap };
    if (
      params.bestLapMs &&
      (!bestMapLaps[params.mapId] || params.bestLapMs < bestMapLaps[params.mapId]!)
    ) {
      bestMapLaps[params.mapId] = params.bestLapMs;
    }

    if (this.supabase) {
      await Promise.all([
        this.supabase
          .from('player_profiles')
          .update({
            xp: newXp,
            level: newLevel,
            credits: newCredits,
            total_distance_km: newDist,
            favorite_car_id: params.carId,
          })
          .eq('user_id', params.userId),
        this.supabase
          .from('player_statistics')
          .update({
            total_races: bundle.stats.totalRaces + (isOfficialRace ? 1 : 0),
            wins: bundle.stats.wins + (isWin ? 1 : 0),
            losses: bundle.stats.losses + (isLoss ? 1 : 0),
            podiums: bundle.stats.podiums + (isPodium ? 1 : 0),
            best_lap_ms_by_map: bestMapLaps,
            top_speed_kmh: newTopSpeed,
          })
          .eq('user_id', params.userId),
        this.supabase.from('race_results').insert({
          room_id: params.roomId ?? null,
          user_id: params.userId,
          map_id: params.mapId,
          game_mode: params.gameMode,
          car_id: params.carId,
          position: params.position,
          total_time_ms: params.totalTimeMs,
          best_lap_ms: params.bestLapMs,
          xp_earned: params.xpEarned,
          credits_earned: params.creditsEarned,
        }),
      ]);

      return this.getSupabaseBundle(params.userId);
    }

    const u = this.localDb.users[params.userId];
    u.profile.xp = newXp;
    u.profile.level = newLevel;
    u.profile.credits = newCredits;
    u.profile.totalDistanceKm = newDist;
    u.profile.favoriteCarId = params.carId;
    if (isOfficialRace) u.stats.totalRaces += 1;
    if (isWin) u.stats.wins += 1;
    if (isLoss) u.stats.losses += 1;
    if (isPodium) u.stats.podiums += 1;
    u.stats.bestLapMsByMap = bestMapLaps;
    u.stats.topSpeedKmh = newTopSpeed;

    // Evaluate achievements locally
    for (const def of ACHIEVEMENTS) {
      let val = 0;
      if (def.metric === 'races') val = u.stats.totalRaces;
      else if (def.metric === 'wins') val = u.stats.wins;
      else if (def.metric === 'distance_km') val = Math.floor(u.profile.totalDistanceKm);
      else if (def.metric === 'cars_unlocked') val = u.unlockedCars.length;
      else if (def.metric === 'top_speed') val = u.stats.topSpeedKmh;
      else if (def.metric === 'multiplayer_races') {
        val = u.raceHistory.filter((r) => r.totalTimeMs > 0).length;
      }

      const existing = u.achievements.find((a) => a.achievementId === def.id);
      if (existing) {
        existing.progress = Math.min(def.targetValue, val);
        if (!existing.unlockedAt && val >= def.targetValue) {
          existing.unlockedAt = new Date().toISOString();
          u.profile.xp += def.xpReward;
          u.profile.credits += def.creditReward;
          u.profile.level = getLevelProgress(u.profile.xp).level;
        }
      }
    }

    this.saveLocal();
    return this.toPlayerBundle(u);
  }

  public async addFriendByTag(userId: string, playerTag: string) {
    const cleanTag = playerTag.trim().toUpperCase();
    if (this.supabase) {
      const { data: target } = await this.supabase
        .from('player_profiles')
        .select('user_id')
        .eq('player_tag', cleanTag)
        .maybeSingle();
      if (!target) throw new Error('Player tag not found');
      await this.supabase
        .from('friendships')
        .upsert({ user_id: userId, friend_user_id: target.user_id });
      return this.getSupabaseBundle(userId);
    }

    const u = this.localDb.users[userId];
    const target = Object.values(this.localDb.users).find(
      (x) => x.profile.playerTag.toUpperCase() === cleanTag
    );
    if (!target || target.id === userId) throw new Error('Valid friend player tag not found');
    if (!u.friendIds.includes(target.id)) {
      u.friendIds.push(target.id);
      this.saveLocal();
    }
    return this.toPlayerBundle(u);
  }

  public async getLeaderboard(mapId?: MapId, friendIds?: string[]): Promise<LeaderboardEntry[]> {
    if (this.supabase) {
      const rpcRes = await this.supabase.rpc('get_leaderboard', {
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

      let query = this.supabase
        .from('player_profiles')
        .select('user_id, username, player_tag, avatar_url, level, xp, favorite_car_id')
        .order('xp', { ascending: false })
        .limit(50);

      if (friendIds && friendIds.length > 0) {
        query = query.in('user_id', friendIds);
      }

      const { data: profs } = await query;
      const userIds = (profs ?? []).map((p) => p.user_id);
      const { data: stats } =
        userIds.length > 0
          ? await this.supabase
              .from('player_statistics')
              .select('user_id, total_races, wins, best_lap_ms_by_map')
              .in('user_id', userIds)
          : { data: [] };

      const statsMap = new Map((stats ?? []).map((s) => [s.user_id, s]));

      return (profs ?? []).map((p, idx) => {
        const s = statsMap.get(p.user_id);
        const total = s?.total_races ?? 0;
        const wins = s?.wins ?? 0;
        const bestMap = (s?.best_lap_ms_by_map ?? {}) as Partial<Record<MapId, number>>;
        return {
          rank: idx + 1,
          userId: p.user_id,
          username: p.username,
          playerTag: p.player_tag,
          avatarUrl: p.avatar_url,
          level: p.level,
          xp: p.xp,
          wins,
          totalRaces: total,
          winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
          bestLapMs: mapId ? bestMap[mapId] ?? null : null,
          favoriteCarId: p.favorite_car_id,
        };
      });
    }

    const all = Object.values(this.localDb.users).filter((u) =>
      friendIds && friendIds.length > 0 ? friendIds.includes(u.id) : true
    );
    all.sort((a, b) => b.profile.xp - a.profile.xp);

    return all.slice(0, 50).map((u, idx) => ({
      rank: idx + 1,
      userId: u.id,
      username: u.profile.username,
      playerTag: u.profile.playerTag,
      avatarUrl: u.profile.avatarUrl,
      level: u.profile.level,
      xp: u.profile.xp,
      wins: u.stats.wins,
      totalRaces: u.stats.totalRaces,
      winRate:
        u.stats.totalRaces > 0 ? Math.round((u.stats.wins / u.stats.totalRaces) * 100) : 0,
      bestLapMs: mapId ? u.stats.bestLapMsByMap[mapId] ?? null : null,
      favoriteCarId: u.profile.favoriteCarId,
    }));
  }
}

export function normalizeCustomization(
  carId: string,
  partial?: Partial<CarCustomization>
): CarCustomization {
  return { ...getDefaultCustomization(carId), ...(partial ?? {}), carId };
}
