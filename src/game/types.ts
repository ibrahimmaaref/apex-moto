export type MapId = 'coastal' | 'canyon' | 'alpine' | 'metro';

export type TrafficDirection = 'one-way' | 'two-way';
export type TrafficDensity = 'low' | 'medium' | 'high';
export type CameraMode = 'cockpit' | 'nose' | 'chase';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type FpsCap = 30 | 60 | 90 | 120 | 0; // 0 = Unlimited
export type ResolutionScale = 0.6 | 0.8 | 1.0 | 0; // 0 = Auto

export type EngineSoundProfile = 'single' | 'twin' | 'inline4' | 'inline4_track' | 'v4' | 'supercharged';

export interface BikeSpec {
  id: string;
  name: string;
  classLabel: string;
  displacement: string;
  topSpeedKmh: number;
  accelRate: number; // 0-100 scaled rate
  brakePower: number;
  handling: number; // lateral responsiveness
  gears: number;
  redlineRpm: number;
  powerHp: number;
  weightKg: number;
  price: number;
  unlockMissionId?: number; // Winning this mission unlocks the bike directly!
  engineProfile: EngineSoundProfile;
  paintHex: string;
  accentHex: string;
  frameHex: string;
  forkHex: string;
  dashStyle: 'compact' | 'naked' | 'sport' | 'track' | 'superbike' | 'hyper';
  hasWinglets: boolean;
  windscreenTint: string;
  description: string;
}

export interface MapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  gantryLabel: string;
  timeLabel: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  asphaltBase: string;
  asphaltWear: string;
  asphaltWetness: number; // 0 = dry, 1 = wet reflective
  shoulderColor: string;
  groundColor: string;
  stripeColor: string;
  isNight: boolean;
  unlockMissionCount: number; // 0 = unlocked from start
}

export type MissionObjectiveType = 'distance_time' | 'overtakes_time' | 'score_time' | 'speed_sustain';

export interface MissionSpec {
  id: number;
  title: string;
  mapId: MapId;
  trafficMode: TrafficDirection;
  density: TrafficDensity;
  objectiveType: MissionObjectiveType;
  targetValue: number; // km for distance, count for overtakes, points for score, seconds for speed_sustain
  minSpeedKmh?: number; // used by speed_sustain or overtakes
  timeLimitSec: number;
  rewardCash: number;
  unlockBikeId?: string;
  recommendedSpeedKmh: number;
  briefing: string;
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  fpsCap: FpsCap;
  resolutionScale: ResolutionScale;
  showFps: boolean;
  speedEffects: boolean;
  trafficShadows: boolean;
  mirrorReflections: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  steeringSensitivity: number; // 0.5..1.8
  touchControls: 'auto' | 'on' | 'off';
  phoneSteerMode: 'buttons' | 'drag' | 'tilt';
  autoAccel: boolean;
  cameraMode: CameraMode;
  invertTilt?: boolean;
}

export interface SaveData {
  cash: number;
  unlockedBikes: string[];
  selectedBikeId: string;
  completedMissions: number[];
  missionBestTimes: Record<number, number>;
  freeRoadBestScore: number;
  freeRoadBestDistanceKm: number;
  totalDistanceKm: number;
  settings: GraphicsSettings;
}

export type ScreenView = 'home' | 'missions' | 'freeroad' | 'garage' | 'settings' | 'playing' | 'paused' | 'result';

export interface ActiveRunConfig {
  mode: 'mission' | 'freeroad';
  mapId: MapId;
  trafficMode: TrafficDirection;
  density: TrafficDensity;
  mission?: MissionSpec;
  bikeId: string;
}

export interface HudSnapshot {
  speedKmh: number;
  topSpeedKmh: number;
  rpmRatio: number; // 0..1
  gear: number; // 1..6
  distanceKm: number;
  score: number;
  combo: number;
  comboTimer: number; // 0..1
  overtakes: number;
  closeCalls: number;
  oncomingTimeSec: number;
  highSpeedSec: number;
  timeRemainingSec: number; // for mission
  elapsedSec: number;
  progressRatio: number; // 0..1 for mission objective
  objectiveText: string;
  fps: number;
  lastCallout: {
    id: number;
    label: string;
    points: number;
    tone: 'amber' | 'cyan' | 'red';
  } | null;
  cameraMode: CameraMode;
  isWheelie: boolean;
  isBraking: boolean;
  isCrash: boolean;
}

export interface RunResult {
  mode: 'mission' | 'freeroad';
  victory: boolean;
  reason: string;
  mapName: string;
  bikeName: string;
  score: number;
  distanceKm: number;
  timeSec: number;
  maxSpeedKmh: number;
  closeCalls: number;
  overtakes: number;
  cashEarned: number;
  unlockedBike?: BikeSpec;
  mission?: MissionSpec;
  isNewBest?: boolean;
}
