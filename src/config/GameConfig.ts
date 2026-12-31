export type QualityPreset = 'low' | 'medium' | 'high';
export type CameraMode = 'third-person' | 'rider';

export interface QualitySettings {
  readonly label: string;
  readonly maxPixelRatio: number;
  readonly shadowsEnabled: boolean;
  readonly shadowMapSize: number;
  readonly activeChunkRadius: number;
  readonly fogDensity: number;
}

export const QUALITY_PRESETS: Record<QualityPreset, QualitySettings> = {
  low: {
    label: 'Düşük',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    activeChunkRadius: 1,
    fogDensity: 0.0068,
  },
  medium: {
    label: 'Orta',
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    activeChunkRadius: 2,
    fogDensity: 0.0052,
  },
  high: {
    label: 'Yüksek',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    activeChunkRadius: 2,
    fogDensity: 0.0044,
  },
};

export const WORLD_CONFIG = {
  chunkSize: 120,
  roadWidth: 16,
  laneWidth: 4,
  sidewalkWidth: 4.5,
  sidewalkHeight: 0.16,
  roadSurfaceY: 0.02,
  markingY: 0.045,
  terrainSize: 1400,
  maxActiveChunkRadius: 2,
  sunDirection: {x: 65, y: 110, z: 45},
  skyHorizonColor: 0xcbd9e8,
  skyZenithColor: 0x3b6ea5,
  skyGroundColor: 0x2c3440,
} as const;

export const VEHICLE_CONFIG = {
  wheelbase: 1.38, // Real Yamaha YZF-R25 wheelbase
  wheelRadius: 0.32,
  frontWheelZ: 0.71,
  rearWheelZ: -0.68,
  collisionRadius: 0.62,
  maxSpeedMs: 52, // ~187 km/h
  maxReverseMs: -6.0, // ~22 km/h
  acceleration: 14.5,
  braking: 27.0,
  reverseAcceleration: 7.5,
  rollingDrag: 0.85,
  aeroDrag: 0.0048,
  lateralGripG: 22.0,
  maxSteerAngle: 0.52,
  steerSpeed: 9.5,
  steerReturnSpeed: 14.0,
  maxLeanAngle: 0.64, // ~36.5 deg sportbike lean
  leanDamping: 12.5,
  pitchSquatMax: 0.045,
  pitchDiveMax: -0.062,
  spawnPosition: {x: 3.6, y: 0, z: 18},
  spawnHeading: Math.PI, // Facing -Z down the central avenue
} as const;

export const CAMERA_CONFIG = {
  near: 0.12,
  far: 900,
  defaultFov: 62,
  minFov: 48,
  maxFov: 82,
  orbit: {
    yawSensitivity: 0.0058,
    pitchSensitivity: 0.0046,
    minPitch: -0.22,
    maxPitch: 0.92,
    minDistance: 2.8,
    maxDistance: 10.0,
    autoRecenterDelay: 1.1,
    autoRecenterSpeed: 5.5,
    riderMaxYaw: 1.15,
    riderMinPitch: -0.45,
    riderMaxPitch: 0.36,
  },
  thirdPerson: {
    distance: 5.6,
    height: 2.15,
    lookAhead: 4.5,
    lookHeight: 1.05,
    positionDamping: 12.5,
    targetDamping: 16.5,
    fovSpeedGain: 10,
    rollFactor: 0.16,
    minGroundY: 0.65,
    wallPadding: 0.45,
  },
  rider: {
    localOffsetX: 0,
    localOffsetY: 1.24,
    localOffsetZ: 0.04,
    lookDistance: 24,
    lookHeightOffset: -0.1,
    fovOffset: 8,
    headBobAccel: 0.018,
  },
} as const;

export const LOOP_CONFIG = {
  fixedTimeStep: 1 / 60,
  maxDelta: 0.05,
  maxSubSteps: 4,
  telemetryEmitIntervalMs: 66, // ~15 Hz UI sync to avoid React thrash
} as const;

export function detectDefaultQuality(): QualityPreset {
  if (typeof navigator === 'undefined') return 'medium';
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
  const memory = (navigator as Navigator & {deviceMemory?: number}).deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile && ((memory !== undefined && memory <= 4) || cores <= 4)) {
    return 'low';
  }
  return isMobile ? 'medium' : 'high';
}
