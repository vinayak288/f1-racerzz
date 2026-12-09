export type CarCategory =
  | 'Formula'
  | 'Hypercar'
  | 'Supercar'
  | 'Track GT'
  | 'Muscle'
  | 'JDM Tuner';

export type EngineSoundProfile =
  | 'v10_f1'
  | 'w16_quad'
  | 'v12_na'
  | 'v12_tt'
  | 'v8_tt'
  | 'v8_fp'
  | 'v8_sc'
  | 'flat6'
  | 'i6_turbo';

export type CarSilhouette =
  | 'formula'
  | 'wedge_hyper'
  | 'gt_front'
  | 'mid_exotic'
  | 'muscle'
  | 'jdm_coupe'
  | 'aero_track';

export interface CarPhysicsParams {
  massKg: number;
  maxSpeedKmh: number;
  engineForce: number;
  brakeForce: number;
  maxSteerRad: number;
  speedSteerFactor: number;
  suspensionRestLen: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  gripFront: number;
  gripRear: number;
  driftSlipFactor: number;
  downforceCoeff: number;
  dragCoeff: number;
  gearRatios: number[];
  finalDrive: number;
  redlineRpm: number;
  idleRpm: number;
  bodySize: [number, number, number]; // width, height, length
  wheelRadius: number;
  wheelWidth: number;
  wheelBase: number;
  trackWidth: number;
  awdBias: number; // 0 = pure RWD, 0.5 = 50/50 AWD, 0.3 = rear-biased AWD
}

export interface CarSpec {
  id: string;
  name: string;
  category: CarCategory;
  inspiredBy: string;
  silhouette: CarSilhouette;
  engineProfile: EngineSoundProfile;
  unlockLevel: number;
  priceCredits: number;
  description: string;
  defaultColor: string;
  accentColor: string;
  stats: {
    speed: number;
    acceleration: number;
    handling: number;
    braking: number;
    nitro: number;
  };
  physics: CarPhysicsParams;
}

export type MetallicFinish = 'matte' | 'satin' | 'gloss' | 'metallic' | 'chrome';
export type WheelDesign = 'spoke5' | 'turbofan' | 'forged' | 'aero';
export type SpoilerType = 'none' | 'ducktail' | 'gt_wing' | 'drs_wing';
export type BodyKitType = 'stock' | 'street' | 'widebody' | 'track_carbon';
export type WindowTintType = 'clear' | 'smoke' | 'limo' | 'blue_mirror';

export interface CarCustomization {
  carId: string;
  paintColor: string;
  metallicFinish: MetallicFinish;
  wheelId: WheelDesign;
  wheelColor: string;
  spoilerId: SpoilerType;
  bodyKitId: BodyKitType;
  neonColor: string; // 'none' or hex
  windowTint: WindowTintType;
  plateText: string;
}

export type MapId =
  | 'city'
  | 'mountain'
  | 'desert'
  | 'circuit'
  | 'coastal'
  | 'night_city';

export type GameMode =
  | 'solo_ai'
  | 'time_trial'
  | 'challenge'
  | 'free_roam'
  | 'quick_race'
  | 'multiplayer';

export type MultiplayerRaceType = 'circuit' | 'time_attack' | 'free_roam';

export interface MapTheme {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  roadColor: string;
  curbPrimary: string;
  curbSecondary: string;
  groundColor: string;
}

export interface MapConfig {
  id: MapId;
  name: string;
  subtitle: string;
  difficulty: 'Rookie' | 'Pro' | 'Expert' | 'Legend';
  lengthKm: number;
  roadWidth: number;
  defaultLaps: number;
  surfaceGrip: number;
  parLapMs: number;
  description: string;
  challengeTitle: string;
  challengeDescription: string;
  challengeType: 'lap_time' | 'top_speed' | 'clean_finish';
  challengeTargetValue: number;
  isNight: boolean;
  hasTraffic: boolean;
  hasPitLane: boolean;
  hasTunnel: boolean;
  hasOcean: boolean;
  hasDust: boolean;
  theme: MapTheme;
  controlPoints: [number, number, number][];
}

export interface PlayerProfile {
  id: string;
  userId: string;
  username: string;
  playerTag: string;
  avatarUrl: string;
  level: number;
  xp: number;
  credits: number;
  totalDistanceKm: number;
  favoriteCarId: string;
  createdAt: string;
}

export interface PlayerStats {
  userId: string;
  totalRaces: number;
  wins: number;
  losses: number;
  podiums: number;
  bestLapMsByMap: Partial<Record<MapId, number>>;
  topSpeedKmh: number;
  totalDrifts: number;
  totalCrashes: number;
}

export interface AchievementDef {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
  creditReward: number;
  targetValue: number;
  metric: 'races' | 'wins' | 'distance_km' | 'cars_unlocked' | 'top_speed' | 'multiplayer_races';
}

export interface PlayerAchievement {
  achievementId: string;
  progress: number;
  unlockedAt: string | null;
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  mapId?: MapId;
  xpReward: number;
  creditReward: number;
  target: number;
  progress: number;
  completed: boolean;
}

export interface RoomPlayer {
  userId: string;
  username: string;
  avatarUrl: string;
  level: number;
  carId: string;
  customization: CarCustomization;
  isReady: boolean;
  isHost: boolean;
  isConnected: boolean;
  slotIndex: number;
}

export interface RoomState {
  id: string;
  roomCode: string;
  name: string;
  hostUserId: string;
  isPrivate: boolean;
  hasPassword: boolean;
  mapId: MapId;
  raceType: MultiplayerRaceType;
  laps: number;
  maxPlayers: number;
  damageEnabled: boolean;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  countdownEndsAt?: number;
  raceStartedAt?: number;
  players: RoomPlayer[];
  createdAt: string;
}

export interface NetVehicleState {
  userId: string;
  carId: string;
  customization: CarCustomization;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  velocity: [number, number, number];
  angularVelocity: [number, number, number];
  steerAngle: number;
  wheelRotation: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  braking: boolean;
  nitroActive: boolean;
  drifting: boolean;
  damage: number;
  lap: number;
  trackProgress: number; // 0..1 within current lap
  totalProgress: number; // lap + trackProgress
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  timestamp: number;
}

export interface RaceResultEntry {
  userId: string;
  username: string;
  carId: string;
  carName: string;
  position: number;
  totalTimeMs: number;
  bestLapMs: number | null;
  xpEarned: number;
  creditsEarned: number;
  isAI?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  playerTag: string;
  avatarUrl: string;
  level: number;
  xp: number;
  wins: number;
  totalRaces: number;
  winRate: number;
  bestLapMs: number | null;
  favoriteCarId: string;
}

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  shadows: boolean;
  particles: boolean;
  motionBlur: boolean;
  dynamicFov: boolean;
}

export interface AudioSettings {
  masterVolume: number;
  engineVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
}

export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'cinematic';

export interface HudTelemetry {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1 = R, 0 = N, 1..8
  nitro: number; // 0..100
  nitroActive: boolean;
  damage: number; // 0..100 (0 = pristine, 100 = wrecked)
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapDeltaMs: number | null;
  drifting: boolean;
  driftScore: number;
  cameraMode: CameraMode;
  countdownText: string | null;
  minimapRacers: {
    id: string;
    name: string;
    x: number;
    z: number;
    isLocal: boolean;
    color: string;
  }[];
  standings: {
    id: string;
    name: string;
    carName: string;
    position: number;
    lap: number;
    totalProgress: number;
    isLocal: boolean;
    finished: boolean;
    gapMs: number;
  }[];
}
