-- APEX HORIZON: F1 RACERZZ
-- Migration 002: Supabase Auth Hardening, RLS Performance Optimization,
-- Missing FK Indexes, Covering/Partial/Composite/GIN Indexes & Leaderboard RPC

-- ============================================================
-- 1. HARDEN SIGNUP TRIGGER (search_path = '' for SECURITY DEFINER)
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  base_username TEXT;
  tag TEXT;
BEGIN
  base_username := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(NEW.email, '@', 1)
  );
  base_username := left(regexp_replace(base_username, '[^a-zA-Z0-9_]', '', 'g'), 16);
  IF char_length(base_username) < 2 THEN
    base_username := 'Racer';
  END IF;
  tag := 'APX-' || upper(substr(md5(NEW.id::text), 1, 5));

  INSERT INTO public.users (id, email)
  VALUES (NEW.id, NEW.email)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.player_profiles (user_id, username, player_tag, avatar_url)
  VALUES (
    NEW.id,
    base_username || '_' || substr(md5(NEW.id::text), 1, 3),
    tag,
    'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=' || NEW.id::text
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.player_statistics (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.unlocked_cars (user_id, car_id)
  VALUES
    (NEW.id, 'aichi-supra-mk5'),
    (NEW.id, 'bavaria-mgt4'),
    (NEW.id, 'yokohama-r35')
  ON CONFLICT (user_id, car_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 2. FOREIGN KEY INDEXES (Postgres does not auto-index FKs)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_unlocked_cars_car_id
  ON public.unlocked_cars (car_id);

CREATE INDEX IF NOT EXISTS idx_car_customizations_car_id
  ON public.car_customizations (car_id);

CREATE INDEX IF NOT EXISTS idx_multiplayer_rooms_host_user_id
  ON public.multiplayer_rooms (host_user_id);

CREATE INDEX IF NOT EXISTS idx_room_players_user_id
  ON public.room_players (user_id);

CREATE INDEX IF NOT EXISTS idx_room_players_car_id
  ON public.room_players (car_id);

CREATE INDEX IF NOT EXISTS idx_race_results_room_id
  ON public.race_results (room_id)
  WHERE room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_race_results_car_id
  ON public.race_results (car_id);

CREATE INDEX IF NOT EXISTS idx_player_achievements_achievement_id
  ON public.player_achievements (achievement_id);

CREATE INDEX IF NOT EXISTS idx_player_rewards_user_id
  ON public.player_rewards (user_id);

CREATE INDEX IF NOT EXISTS idx_friendships_friend_user_id
  ON public.friendships (friend_user_id);

-- ============================================================
-- 3. COVERING, PARTIAL, COMPOSITE & GIN INDEXES
-- ============================================================
-- Covering index for global XP leaderboard (enables Index-Only Scans)
DROP INDEX IF EXISTS public.idx_profiles_xp;
CREATE INDEX IF NOT EXISTS idx_profiles_xp_covering
  ON public.player_profiles (xp DESC)
  INCLUDE (user_id, username, player_tag, avatar_url, level, favorite_car_id);

-- Covering index for player_statistics joins on leaderboard
CREATE INDEX IF NOT EXISTS idx_stats_user_covering
  ON public.player_statistics (user_id)
  INCLUDE (total_races, wins, losses, podiums, top_speed_kmh, best_lap_ms_by_map);

-- Partial index for active public multiplayer lobbies
CREATE INDEX IF NOT EXISTS idx_rooms_open_public
  ON public.multiplayer_rooms (created_at DESC)
  WHERE is_private = false AND status <> 'finished';

-- Partial index for connected players inside rooms
CREATE INDEX IF NOT EXISTS idx_room_players_connected
  ON public.room_players (room_id, slot_index)
  WHERE is_connected = true;

-- Composite covering index for player race history
DROP INDEX IF EXISTS public.idx_race_results_user;
CREATE INDEX IF NOT EXISTS idx_race_results_user_created
  ON public.race_results (user_id, created_at DESC)
  INCLUDE (map_id, game_mode, car_id, position, total_time_ms, best_lap_ms, xp_earned, credits_earned);

-- Partial composite index for fastest lap leaderboard queries by map
CREATE INDEX IF NOT EXISTS idx_race_results_map_best_lap
  ON public.race_results (map_id, best_lap_ms ASC)
  INCLUDE (user_id, car_id)
  WHERE best_lap_ms IS NOT NULL;

-- GIN index for JSONB best_lap_ms_by_map queries
CREATE INDEX IF NOT EXISTS idx_stats_best_laps_gin
  ON public.player_statistics USING GIN (best_lap_ms_by_map jsonb_path_ops);

-- ============================================================
-- 4. OPTIMIZED RLS POLICIES ((select auth.uid()) + TO role + WITH CHECK)
-- ============================================================
-- users
DROP POLICY IF EXISTS "Users read own row" ON public.users;
CREATE POLICY "Users read own row"
  ON public.users FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

-- player_profiles
DROP POLICY IF EXISTS "Public read profiles" ON public.player_profiles;
CREATE POLICY "Public read profiles"
  ON public.player_profiles FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner update profile" ON public.player_profiles;
CREATE POLICY "Owner update profile"
  ON public.player_profiles FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- player_statistics
DROP POLICY IF EXISTS "Public read statistics" ON public.player_statistics;
CREATE POLICY "Public read statistics"
  ON public.player_statistics FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner update statistics" ON public.player_statistics;
CREATE POLICY "Owner update statistics"
  ON public.player_statistics FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- cars
DROP POLICY IF EXISTS "Public read cars" ON public.cars;
CREATE POLICY "Public read cars"
  ON public.cars FOR SELECT
  TO anon, authenticated
  USING (true);

-- unlocked_cars
DROP POLICY IF EXISTS "Owner read unlocked cars" ON public.unlocked_cars;
CREATE POLICY "Owner read unlocked cars"
  ON public.unlocked_cars FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner insert unlocked cars" ON public.unlocked_cars;
CREATE POLICY "Owner insert unlocked cars"
  ON public.unlocked_cars FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- car_customizations
DROP POLICY IF EXISTS "Owner manage customizations" ON public.car_customizations;
DROP POLICY IF EXISTS "Owner select customizations" ON public.car_customizations;
CREATE POLICY "Owner select customizations"
  ON public.car_customizations FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner insert customizations" ON public.car_customizations;
CREATE POLICY "Owner insert customizations"
  ON public.car_customizations FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner update customizations" ON public.car_customizations;
CREATE POLICY "Owner update customizations"
  ON public.car_customizations FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner delete customizations" ON public.car_customizations;
CREATE POLICY "Owner delete customizations"
  ON public.car_customizations FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- multiplayer_rooms
DROP POLICY IF EXISTS "Public read non-private rooms" ON public.multiplayer_rooms;
DROP POLICY IF EXISTS "Read accessible rooms" ON public.multiplayer_rooms;
CREATE POLICY "Read accessible rooms"
  ON public.multiplayer_rooms FOR SELECT
  TO authenticated
  USING (
    is_private = false
    OR (select auth.uid()) = host_user_id
    OR EXISTS (
      SELECT 1 FROM public.room_players rp
      WHERE rp.room_id = multiplayer_rooms.id AND rp.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Authenticated create rooms" ON public.multiplayer_rooms;
CREATE POLICY "Authenticated create rooms"
  ON public.multiplayer_rooms FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = host_user_id);

DROP POLICY IF EXISTS "Host update room" ON public.multiplayer_rooms;
CREATE POLICY "Host update room"
  ON public.multiplayer_rooms FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = host_user_id)
  WITH CHECK ((select auth.uid()) = host_user_id);

DROP POLICY IF EXISTS "Host delete room" ON public.multiplayer_rooms;
CREATE POLICY "Host delete room"
  ON public.multiplayer_rooms FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = host_user_id);

-- room_players
DROP POLICY IF EXISTS "Public read room players" ON public.room_players;
DROP POLICY IF EXISTS "Authenticated read room players" ON public.room_players;
CREATE POLICY "Authenticated read room players"
  ON public.room_players FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "User manage own room seat" ON public.room_players;
DROP POLICY IF EXISTS "User insert own room seat" ON public.room_players;
CREATE POLICY "User insert own room seat"
  ON public.room_players FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "User update own room seat" ON public.room_players;
CREATE POLICY "User update own room seat"
  ON public.room_players FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "User delete own room seat" ON public.room_players;
CREATE POLICY "User delete own room seat"
  ON public.room_players FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- race_results
DROP POLICY IF EXISTS "Public read race results" ON public.race_results;
CREATE POLICY "Public read race results"
  ON public.race_results FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner insert race result" ON public.race_results;
CREATE POLICY "Owner insert race result"
  ON public.race_results FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- achievements & player_achievements
DROP POLICY IF EXISTS "Public read achievements" ON public.achievements;
CREATE POLICY "Public read achievements"
  ON public.achievements FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner manage player achievements" ON public.player_achievements;
CREATE POLICY "Owner select player achievements"
  ON public.player_achievements FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owner upsert player achievements"
  ON public.player_achievements FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owner update player achievements"
  ON public.player_achievements FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- player_rewards & friendships
DROP POLICY IF EXISTS "Owner read rewards" ON public.player_rewards;
CREATE POLICY "Owner read rewards"
  ON public.player_rewards FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner manage friendships" ON public.friendships;
CREATE POLICY "Owner select friendships"
  ON public.friendships FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owner insert friendships"
  ON public.friendships FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owner delete friendships"
  ON public.friendships FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================
-- 5. SINGLE-QUERY LEADERBOARD RPC (Eliminates N+1 / multi-query joins)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_map_id TEXT DEFAULT NULL,
  p_friend_ids UUID[] DEFAULT NULL,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  player_tag TEXT,
  avatar_url TEXT,
  level INTEGER,
  xp INTEGER,
  wins INTEGER,
  total_races INTEGER,
  win_rate INTEGER,
  best_lap_ms INTEGER,
  favorite_car_id TEXT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH joined AS (
    SELECT
      p.user_id,
      p.username,
      p.player_tag,
      p.avatar_url,
      p.level,
      p.xp,
      COALESCE(s.wins, 0) AS wins,
      COALESCE(s.total_races, 0) AS total_races,
      CASE
        WHEN COALESCE(s.total_races, 0) > 0
          THEN ROUND((s.wins::numeric / s.total_races::numeric) * 100)::INTEGER
        ELSE 0
      END AS win_rate,
      CASE
        WHEN p_map_id IS NOT NULL AND (s.best_lap_ms_by_map ? p_map_id)
          THEN (s.best_lap_ms_by_map ->> p_map_id)::INTEGER
        ELSE NULL
      END AS best_lap_ms,
      p.favorite_car_id
    FROM public.player_profiles p
    LEFT JOIN public.player_statistics s ON s.user_id = p.user_id
    WHERE (p_friend_ids IS NULL OR p.user_id = ANY(p_friend_ids))
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY
        CASE WHEN p_map_id IS NOT NULL THEN COALESCE(j.best_lap_ms, 2147483647) ELSE 0 END ASC,
        j.xp DESC
    ) AS rank,
    j.user_id,
    j.username,
    j.player_tag,
    j.avatar_url,
    j.level,
    j.xp,
    j.wins,
    j.total_races,
    j.win_rate,
    j.best_lap_ms,
    j.favorite_car_id
  FROM joined j
  ORDER BY
    CASE WHEN p_map_id IS NOT NULL THEN COALESCE(j.best_lap_ms, 2147483647) ELSE 0 END ASC,
    j.xp DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
$$;

GRANT EXECUTE ON FUNCTION public.get_leaderboard(TEXT, UUID[], INTEGER) TO anon, authenticated;

-- Ensure Data API roles have explicit table access (RLS still restricts row access)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.player_profiles, public.player_statistics, public.cars, public.race_results, public.achievements TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.users,
  public.player_profiles,
  public.player_statistics,
  public.unlocked_cars,
  public.car_customizations,
  public.multiplayer_rooms,
  public.room_players,
  public.race_results,
  public.player_achievements,
  public.player_rewards,
  public.friendships
TO authenticated;
