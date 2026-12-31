import {
  CAMERA_CONFIG,
  detectDefaultQuality,
  type CameraMode,
  type QualityPreset,
} from '../config/GameConfig';
import type {TimeOfDay} from '../core/SceneManager';
import type {TrafficDot} from '../traffic/TrafficManager';
import type {SurfaceType} from '../world/RoadSystem';

export type GameStatus = 'loading' | 'playing' | 'paused' | 'error';

export interface GameSnapshot {
  status: GameStatus;
  loadingProgress: number;
  loadingStage: string;
  errorMessage: string | null;
  warningMessage: string | null;
  webglSupported: boolean;
  isSoftwareGl: boolean;
  speedKmh: number;
  gear: number;
  rpmNormalized: number;
  leanDeg: number;
  wheelieDeg: number;
  drifting: boolean;
  boosting: boolean;
  boostFuel: number;
  surfaceType: SurfaceType;
  cameraMode: CameraMode;
  cameraFov: number;
  cameraSensitivity: number;
  timeOfDay: TimeOfDay;
  muted: boolean;
  volume: number;
  quality: QualityPreset;
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  activeChunks: number;
  posX: number;
  posZ: number;
  heading: number;
  trafficDots: TrafficDot[];
  collided: boolean;
  showTouchControls: boolean;
  showStats: boolean;
  showMinimap: boolean;
  customModelName: string | null;
  customModelYawDeg: number;
  customModelError: string | null;
}

export function createInitialSnapshot(): GameSnapshot {
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches);

  return {
    status: 'loading',
    loadingProgress: 0,
    loadingStage: 'Motor başlatılıyor...',
    errorMessage: null,
    warningMessage: null,
    webglSupported: true,
    isSoftwareGl: false,
    speedKmh: 0,
    gear: 1,
    rpmNormalized: 0.14,
    leanDeg: 0,
    wheelieDeg: 0,
    drifting: false,
    boosting: false,
    boostFuel: 1,
    surfaceType: 'road',
    cameraMode: 'third-person',
    cameraFov: CAMERA_CONFIG.defaultFov,
    cameraSensitivity: 1.0,
    timeOfDay: 'day',
    muted: false,
    volume: 0.55,
    quality: detectDefaultQuality(),
    fps: 60,
    frameTimeMs: 16.7,
    drawCalls: 0,
    triangles: 0,
    activeChunks: 0,
    posX: 0,
    posZ: 0,
    heading: Math.PI,
    trafficDots: [],
    collided: false,
    showTouchControls: isTouch,
    showStats: false,
    showMinimap: true,
    customModelName: null,
    customModelYawDeg: 0,
    customModelError: null,
  };
}

export class GameStateStore {
  private state: GameSnapshot = createInitialSnapshot();
  private readonly listeners = new Set<(snapshot: GameSnapshot) => void>();

  public getSnapshot(): GameSnapshot {
    return this.state;
  }

  public patch(partial: Partial<GameSnapshot>): void {
    this.state = {...this.state, ...partial};
    this.emit();
  }

  public subscribe(listener: (snapshot: GameSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener(this.state));
  }
}
