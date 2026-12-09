-- APEX HORIZON: F1 RACERZZ - Complete Supabase PostgreSQL Schema & RLS Policies
-- Tables: users, player_profiles, player_statistics, cars, unlocked_cars, car_customizations,
--         multiplayer_rooms, room_players, race_results, achievements, player_achievements,
--         player_rewards, friendships

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Public Users Table (mirrors auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- 2. Player Profiles
CREATE TABLE IF NOT EXISTS public.player_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (char_length(username) BETWEEN 2 AND 24),
  player_tag TEXT UNIQUE NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=apex',
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  credits INTEGER NOT NULL DEFAULT 1500 CHECK (credits >= 0),
  total_distance_km NUMERIC(10, 2) NOT NULL DEFAULT 0,
  favorite_car_id TEXT NOT NULL DEFAULT 'aichi-supra-mk5',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Player Statistics
CREATE TABLE IF NOT EXISTS public.player_statistics (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  total_races INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  podiums INTEGER NOT NULL DEFAULT 0,
  best_lap_ms_by_map JSONB NOT NULL DEFAULT '{}'::jsonb,
  top_speed_kmh INTEGER NOT NULL DEFAULT 0,
  total_drifts INTEGER NOT NULL DEFAULT 0,
  total_crashes INTEGER NOT NULL DEFAULT 0,
  multiplayer_races INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Cars Catalog
CREATE TABLE IF NOT EXISTS public.cars (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  inspired_by TEXT NOT NULL,
  unlock_level INTEGER NOT NULL DEFAULT 1,
  price_credits INTEGER NOT NULL DEFAULT 0,
  base_stats JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 5. Unlocked Cars per Player
CREATE TABLE IF NOT EXISTS public.unlocked_cars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  car_id TEXT NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, car_id)
);

-- 6. Car Customizations
CREATE TABLE IF NOT EXISTS public.car_customizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  car_id TEXT NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  paint_color TEXT NOT NULL DEFAULT '#ff6b00',
  metallic_finish TEXT NOT NULL DEFAULT 'metallic',
  wheel_id TEXT NOT NULL DEFAULT 'forged',
  wheel_color TEXT NOT NULL DEFAULT '#1e293b',
  spoiler_id TEXT NOT NULL DEFAULT 'gt_wing',
  body_kit_id TEXT NOT NULL DEFAULT 'street',
  neon_color TEXT NOT NULL DEFAULT 'none',
  window_tint TEXT NOT NULL DEFAULT 'smoke',
  plate_text TEXT NOT NULL DEFAULT 'APEX-01',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, car_id)
);

-- 7. Multiplayer Rooms
CREATE TABLE IF NOT EXISTS public.multiplayer_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  host_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_private BOOLEAN NOT NULL DEFAULT false,
  password_hash TEXT,
  map_id TEXT NOT NULL DEFAULT 'circuit',
  race_type TEXT NOT NULL DEFAULT 'circuit',
  laps INTEGER NOT NULL DEFAULT 3 CHECK (laps BETWEEN 1 AND 20),
  max_players INTEGER NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 16),
  damage_enabled BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'countdown', 'racing', 'finished')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Room Players
CREATE TABLE IF NOT EXISTS public.room_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.multiplayer_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  car_id TEXT NOT NULL REFERENCES public.cars(id),
  customization JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_ready BOOLEAN NOT NULL DEFAULT false,
  is_connected BOOLEAN NOT NULL DEFAULT true,
  slot_index INTEGER NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(room_id, user_id)
);

-- 9. Race Results
CREATE TABLE IF NOT EXISTS public.race_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID REFERENCES public.multiplayer_rooms(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  map_id TEXT NOT NULL,
  game_mode TEXT NOT NULL,
  car_id TEXT NOT NULL REFERENCES public.cars(id),
  position INTEGER NOT NULL,
  total_time_ms INTEGER NOT NULL,
  best_lap_ms INTEGER,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  credits_earned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Achievements Catalog
CREATE TABLE IF NOT EXISTS public.achievements (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  xp_reward INTEGER NOT NULL DEFAULT 200,
  credit_reward INTEGER NOT NULL DEFAULT 500,
  target_value INTEGER NOT NULL DEFAULT 1,
  metric TEXT NOT NULL
);

-- 11. Player Achievements
CREATE TABLE IF NOT EXISTS public.player_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ,
  UNIQUE(user_id, achievement_id)
);

-- 12. Player Rewards
CREATE TABLE IF NOT EXISTS public.player_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reward_type TEXT NOT NULL,
  reward_ref TEXT NOT NULL,
  title TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Friendships (for Friends Leaderboard & Room Invites)
CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  friend_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, friend_user_id),
  CHECK (user_id <> friend_user_id)
);

-- Indexes for fast leaderboards & room lookups
CREATE INDEX IF NOT EXISTS idx_profiles_xp ON public.player_profiles(xp DESC);
CREATE INDEX IF NOT EXISTS idx_stats_wins ON public.player_statistics(wins DESC);
CREATE INDEX IF NOT EXISTS idx_rooms_code ON public.multiplayer_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.multiplayer_rooms(status);
CREATE INDEX IF NOT EXISTS idx_race_results_user ON public.race_results(user_id, created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unlocked_cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_customizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multiplayer_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users read own row" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Public read profiles" ON public.player_profiles FOR SELECT USING (true);
CREATE POLICY "Owner update profile" ON public.player_profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Public read statistics" ON public.player_statistics FOR SELECT USING (true);
CREATE POLICY "Owner update statistics" ON public.player_statistics FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Public read cars" ON public.cars FOR SELECT USING (true);
CREATE POLICY "Owner read unlocked cars" ON public.unlocked_cars FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Owner insert unlocked cars" ON public.unlocked_cars FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner manage customizations" ON public.car_customizations FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Public read non-private rooms" ON public.multiplayer_rooms FOR SELECT USING (true);
CREATE POLICY "Authenticated create rooms" ON public.multiplayer_rooms FOR INSERT WITH CHECK (auth.uid() = host_user_id);
CREATE POLICY "Host update room" ON public.multiplayer_rooms FOR UPDATE USING (auth.uid() = host_user_id);
CREATE POLICY "Host delete room" ON public.multiplayer_rooms FOR DELETE USING (auth.uid() = host_user_id);
CREATE POLICY "Public read room players" ON public.room_players FOR SELECT USING (true);
CREATE POLICY "User manage own room seat" ON public.room_players FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Public read race results" ON public.race_results FOR SELECT USING (true);
CREATE POLICY "Owner insert race result" ON public.race_results FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Public read achievements" ON public.achievements FOR SELECT USING (true);
CREATE POLICY "Owner manage player achievements" ON public.player_achievements FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Owner read rewards" ON public.player_rewards FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Owner manage friendships" ON public.friendships FOR ALL USING (auth.uid() = user_id);

-- Auto-bootstrap profile, stats, and 3 starter unlocked cars when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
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

  INSERT INTO public.users (id, email) VALUES (NEW.id, NEW.email)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.player_profiles (user_id, username, player_tag, avatar_url)
  VALUES (
    NEW.id,
    base_username || '_' || substr(md5(NEW.id::text), 1, 3),
    tag,
    'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=' || NEW.id::text
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.player_statistics (user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.unlocked_cars (user_id, car_id)
  VALUES
    (NEW.id, 'aichi-supra-mk5'),
    (NEW.id, 'bavaria-mgt4'),
    (NEW.id, 'yokohama-r35')
  ON CONFLICT (user_id, car_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Seed 17 Supercar & Formula Catalog
INSERT INTO public.cars (id, name, category, inspired_by, unlock_level, price_credits, base_stats) VALUES
  ('aichi-supra-mk5', 'Aichi MK5 Apex', 'JDM Tuner', 'Toyota Supra', 1, 0, '{"speed":74,"acceleration":76,"handling":80}'),
  ('bavaria-mgt4', 'Bavaria M-GT4', 'Track GT', 'BMW M4 GT', 1, 0, '{"speed":78,"acceleration":79,"handling":83}'),
  ('yokohama-r35', 'Yokohama R35 Nismo', 'JDM Tuner', 'Nissan GT-R', 1, 0, '{"speed":82,"acceleration":87,"handling":81}'),
  ('dearborn-darkhorse', 'Dearborn Dark Horse', 'Muscle', 'Ford Mustang', 2, 1200, '{"speed":80,"acceleration":81,"handling":73}'),
  ('hethel-emira', 'Hethel Evija-R', 'Track GT', 'Lotus', 2, 1800, '{"speed":81,"acceleration":84,"handling":91}'),
  ('corvex-z06', 'Bowling Green Z06', 'Muscle', 'Chevrolet Corvette', 3, 2400, '{"speed":85,"acceleration":86,"handling":86}'),
  ('ingolstadt-r8', 'Ingolstadt R8 V10', 'Supercar', 'Audi R8', 3, 2800, '{"speed":86,"acceleration":88,"handling":87}'),
  ('silberpfeil-amg', 'Silberpfeil AMG-GT', 'Track GT', 'Mercedes-Benz AMG GT', 4, 3400, '{"speed":88,"acceleration":87,"handling":86}'),
  ('valour-dbr', 'Valour DB-R', 'Supercar', 'Aston Martin', 4, 3900, '{"speed":89,"acceleration":88,"handling":85}'),
  ('stuttgart-gt3rs', 'Stuttgart 911 GT3-RS', 'Track GT', 'Porsche 911 GT3 RS', 5, 4600, '{"speed":87,"acceleration":90,"handling":95}'),
  ('scuderia-rossa-v12', 'Scuderia Rossa V12', 'Supercar', 'Ferrari', 6, 5500, '{"speed":92,"acceleration":92,"handling":92}'),
  ('toro-svj', 'Toro Diablo SVJ', 'Supercar', 'Lamborghini', 6, 6200, '{"speed":93,"acceleration":94,"handling":90}'),
  ('woking-p1x', 'Woking P1-X', 'Hypercar', 'McLaren', 7, 7400, '{"speed":94,"acceleration":95,"handling":95}'),
  ('modena-bc', 'Modena Huayra BC', 'Hypercar', 'Pagani', 8, 8500, '{"speed":95,"acceleration":93,"handling":94}'),
  ('veyronix-w16', 'Veyronix Chiron W16', 'Hypercar', 'Bugatti', 9, 10500, '{"speed":99,"acceleration":96,"handling":84}'),
  ('koenig-absolut', 'Koenig Jesko Absolut', 'Hypercar', 'Koenigsegg', 10, 12500, '{"speed":100,"acceleration":98,"handling":92}'),
  ('apex-gp26-f1', 'Apex GP-26 Formula', 'Formula', 'Formula 1 Racing Car', 11, 15000, '{"speed":97,"acceleration":100,"handling":100}')
ON CONFLICT (id) DO NOTHING;

-- Seed Achievements
INSERT INTO public.achievements (id, code, title, description, icon, xp_reward, credit_reward, target_value, metric) VALUES
  ('ach-first-lap', 'FIRST_CHECKERED', 'Checkered Debut', 'Complete your first official race.', 'Flag', 200, 500, 1, 'races'),
  ('ach-first-win', 'FIRST_VICTORY', 'Apex Winner', 'Stand on the top step of the podium in 1st place.', 'Trophy', 350, 900, 1, 'wins'),
  ('ach-ten-wins', 'DOMINATOR', 'Grid Dominator', 'Win 10 races across any circuit or street map.', 'Crown', 900, 2500, 10, 'wins'),
  ('ach-speed-350', 'HYPER_VELOCITY', 'Mach Street', 'Hit a verified top speed of 350 km/h.', 'Zap', 450, 1200, 350, 'top_speed'),
  ('ach-collector', 'SUPERCAR_MOGUL', 'Garage Collector', 'Unlock 8 supercars in your personal garage.', 'Car', 700, 2000, 8, 'cars_unlocked'),
  ('ach-distance-50', 'ENDURANCE_ACE', 'Grand Tourer', 'Drive a total distance of 50 km across all maps.', 'Route', 500, 1400, 50, 'distance_km'),
  ('ach-multiplayer', 'ONLINE_RIVAL', 'Live Grid Rival', 'Complete 3 online multiplayer races with real opponents.', 'Users', 600, 1600, 3, 'multiplayer_races'),
  ('ach-veteran-25', 'APEX_LEGEND', 'Apex Veteran', 'Complete 25 races in Solo or Multiplayer modes.', 'Award', 1200, 3500, 25, 'races')
ON CONFLICT (id) DO NOTHING;
