import { AchievementDef, DailyChallenge, GameMode, MapId } from './types.js';

export function xpRequiredForLevel(level: number): number {
  return Math.round(500 * Math.pow(level, 1.35));
}

export function getLevelProgress(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (true) {
    const req = xpRequiredForLevel(level);
    if (remaining < req) {
      return {
        level,
        currentLevelXp: remaining,
        nextLevelXp: req,
        progressPct: Math.min(100, Math.round((remaining / req) * 100)),
      };
    }
    remaining -= req;
    level++;
  }
}

export function calculateRaceReward(params: {
  mode: GameMode;
  position: number;
  totalRacers: number;
  lapsCompleted: number;
  bestLapMs: number | null;
  parLapMs: number;
  damage: number;
}): { xp: number; credits: number } {
  const { mode, position, totalRacers, lapsCompleted, bestLapMs, parLapMs, damage } = params;

  if (mode === 'free_roam') {
    const xp = Math.max(40, lapsCompleted * 60 + 50);
    const credits = Math.max(80, lapsCompleted * 100 + 100);
    return { xp, credits };
  }

  let baseXp = 140 + lapsCompleted * 45;
  let baseCredits = 260 + lapsCompleted * 90;

  if (mode === 'multiplayer') {
    baseXp += 160;
    baseCredits += 300;
  }

  // Placement bonus
  if (totalRacers > 1) {
    if (position === 1) {
      baseXp += 240;
      baseCredits += 650;
    } else if (position === 2) {
      baseXp += 160;
      baseCredits += 420;
    } else if (position === 3) {
      baseXp += 110;
      baseCredits += 280;
    } else {
      baseXp += Math.max(30, (totalRacers - position + 1) * 20);
      baseCredits += Math.max(80, (totalRacers - position + 1) * 40);
    }
  }

  // Par lap pace bonus
  if (bestLapMs && bestLapMs <= parLapMs) {
    baseXp += 120;
    baseCredits += 250;
  }

  // Clean driving bonus
  if (damage < 15) {
    baseXp += 60;
    baseCredits += 120;
  }

  return { xp: Math.round(baseXp), credits: Math.round(baseCredits) };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-first-lap',
    code: 'FIRST_CHECKERED',
    title: 'Checkered Debut',
    description: 'Complete your first official race.',
    icon: 'Flag',
    xpReward: 200,
    creditReward: 500,
    targetValue: 1,
    metric: 'races',
  },
  {
    id: 'ach-first-win',
    code: 'FIRST_VICTORY',
    title: 'Apex Winner',
    description: 'Stand on the top step of the podium in 1st place.',
    icon: 'Trophy',
    xpReward: 350,
    creditReward: 900,
    targetValue: 1,
    metric: 'wins',
  },
  {
    id: 'ach-ten-wins',
    code: 'DOMINATOR',
    title: 'Grid Dominator',
    description: 'Win 10 races across any circuit or street map.',
    icon: 'Crown',
    xpReward: 900,
    creditReward: 2500,
    targetValue: 10,
    metric: 'wins',
  },
  {
    id: 'ach-speed-350',
    code: 'HYPER_VELOCITY',
    title: 'Mach Street',
    description: 'Hit a verified top speed of 350 km/h.',
    icon: 'Zap',
    xpReward: 450,
    creditReward: 1200,
    targetValue: 350,
    metric: 'top_speed',
  },
  {
    id: 'ach-collector',
    code: 'SUPERCAR_MOGUL',
    title: 'Garage Collector',
    description: 'Unlock 8 supercars in your personal garage.',
    icon: 'Car',
    xpReward: 700,
    creditReward: 2000,
    targetValue: 8,
    metric: 'cars_unlocked',
  },
  {
    id: 'ach-distance-50',
    code: 'ENDURANCE_ACE',
    title: 'Grand Tourer',
    description: 'Drive a total distance of 50 km across all maps.',
    icon: 'Route',
    xpReward: 500,
    creditReward: 1400,
    targetValue: 50,
    metric: 'distance_km',
  },
  {
    id: 'ach-multiplayer',
    code: 'ONLINE_RIVAL',
    title: 'Live Grid Rival',
    description: 'Complete 3 online multiplayer races with real opponents.',
    icon: 'Users',
    xpReward: 600,
    creditReward: 1600,
    targetValue: 3,
    metric: 'multiplayer_races',
  },
  {
    id: 'ach-veteran-25',
    code: 'APEX_LEGEND',
    title: 'Apex Veteran',
    description: 'Complete 25 races in Solo or Multiplayer modes.',
    icon: 'Award',
    xpReward: 1200,
    creditReward: 3500,
    targetValue: 25,
    metric: 'races',
  },
];

export function getDailyChallenges(stats: {
  totalRaces: number;
  wins: number;
  topSpeedKmh: number;
  bestLapMsByMap: Partial<Record<MapId, number>>;
}): DailyChallenge[] {
  return [
    {
      id: 'daily-win-1',
      title: 'Podium Hunter',
      description: 'Win a race on any circuit or street course.',
      xpReward: 300,
      creditReward: 750,
      target: 1,
      progress: Math.min(1, stats.wins),
      completed: stats.wins >= 1,
    },
    {
      id: 'daily-speed-290',
      title: 'Velocity Check',
      description: 'Reach 290+ km/h in any supercar.',
      xpReward: 250,
      creditReward: 600,
      target: 290,
      progress: Math.min(290, Math.round(stats.topSpeedKmh)),
      completed: stats.topSpeedKmh >= 290,
    },
    {
      id: 'daily-circuit-lap',
      title: 'Circuit Attack',
      description: 'Set an official lap time on Apex International Circuit.',
      mapId: 'circuit',
      xpReward: 350,
      creditReward: 900,
      target: 1,
      progress: stats.bestLapMsByMap.circuit ? 1 : 0,
      completed: Boolean(stats.bestLapMsByMap.circuit),
    },
  ];
}
