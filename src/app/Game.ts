import * as THREE from 'three';
import {SoundEngine} from '../audio/SoundEngine';
import {CameraManager} from '../camera/CameraManager';
import {
  LOOP_CONFIG,
  type CameraMode,
  type QualityPreset,
} from '../config/GameConfig';
import {InputManager} from '../controls/InputManager';
import type {TouchControlKey} from '../controls/MobileControls';
import {AssetManager} from '../core/AssetManager';
import {PerformanceManager} from '../core/PerformanceManager';
import {GameRenderer, isWebGLAvailable} from '../core/Renderer';
import {SceneManager, type TimeOfDay} from '../core/SceneManager';
import {EffectsManager} from '../effects/EffectsManager';
import {TrafficManager} from '../traffic/TrafficManager';
import {Motorcycle} from '../vehicle/Motorcycle';
import {VehicleController} from '../vehicle/VehicleController';
import type {WorldCollider} from '../world/RoadSystem';
import {WorldManager} from '../world/WorldManager';
import {GameLoop} from './GameLoop';
import {GameStateStore, type GameSnapshot} from './GameState';

const TIME_ORDER: TimeOfDay[] = ['day', 'sunset', 'night'];

export class Game {
  public readonly state = new GameStateStore();
  private readonly container: HTMLElement;
  private renderer: GameRenderer | null = null;
  private sceneManager: SceneManager | null = null;
  private assetManager: AssetManager | null = null;
  private performanceManager: PerformanceManager | null = null;
  private worldManager: WorldManager | null = null;
  private trafficManager: TrafficManager | null = null;
  private effectsManager: EffectsManager | null = null;
  private soundEngine: SoundEngine | null = null;
  private motorcycle: Motorcycle | null = null;
  private vehicleController: VehicleController | null = null;
  private cameraManager: CameraManager | null = null;
  private inputManager: InputManager | null = null;
  private gameLoop: GameLoop | null = null;

  private readonly playerPosScratch = new THREE.Vector3();
  private readonly getGroundHeightBound = (x: number, z: number) =>
    this.worldManager ? this.worldManager.getGroundHeightAt(x, z) : 0;
  private readonly getSurfaceTypeBound = (x: number, z: number) =>
    this.worldManager ? this.worldManager.roadSystem.getSurfaceType(x, z) : 'road';
  private readonly getCollidersBound = (
    x: number,
    z: number,
    radius: number,
    out: WorldCollider[],
  ) => {
    if (this.worldManager) {
      this.worldManager.getCollidersNear(x, z, radius, out);
    } else {
      out.length = 0;
    }
    this.trafficManager?.appendCollidersNear(x, z, radius, out);
    return out;
  };

  private lastEmitTime = 0;
  private lastImpactCooldown = 0;
  private handleResizeBound: (() => void) | null = null;
  private handlePointerUnlockBound: (() => void) | null = null;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public subscribe(listener: (snapshot: GameSnapshot) => void): () => void {
    return this.state.subscribe(listener);
  }

  public async init(): Promise<void> {
    if (this.disposed) return;

    this.state.patch({
      status: 'loading',
      loadingProgress: 8,
      loadingStage: 'WebGL yetenekleri kontrol ediliyor...',
      errorMessage: null,
      warningMessage: null,
    });

    if (!isWebGLAvailable()) {
      this.state.patch({
        status: 'error',
        webglSupported: false,
        errorMessage:
          'Bu cihazda veya tarayıcıda WebGL desteği bulunamadı. Donanım hızlandırmayı açıp tekrar deneyin.',
      });
      return;
    }

    try {
      const snap = this.state.getSnapshot();
      const quality = snap.quality;

      this.performanceManager = new PerformanceManager();
      this.assetManager = new AssetManager();
      this.soundEngine = new SoundEngine();
      this.soundEngine.setMuted(snap.muted);
      this.soundEngine.setVolume(snap.volume);

      this.renderer = new GameRenderer({
        container: this.container,
        quality,
        onContextLost: () => {
          this.state.patch({
            warningMessage: 'Grafik bağlamı kaybedildi. Yeniden kuruluyor...',
          });
          this.gameLoop?.setPaused(true);
        },
        onContextRestored: () => {
          this.state.patch({warningMessage: null});
          if (this.state.getSnapshot().status === 'playing') {
            this.gameLoop?.setPaused(false);
          }
        },
      });

      this.assetManager.setMaxAnisotropy(this.renderer.getMaxAnisotropy());
      this.state.patch({
        loadingProgress: 22,
        loadingStage: 'Sahne, gökyüzü ve ışıklandırma hazırlanıyor...',
        isSoftwareGl: this.renderer.isSoftwareGl,
      });

      this.sceneManager = new SceneManager(this.renderer.instance, quality);
      this.sceneManager.setTimeOfDay(snap.timeOfDay);

      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.cameraManager = new CameraManager(width / height);

      this.state.patch({
        loadingProgress: 38,
        loadingStage: 'Prosedürel dokular üretiliyor...',
      });
      this.assetManager.getProceduralTextures();

      this.state.patch({
        loadingProgress: 50,
        loadingStage: 'Şehir blokları ve trafik oluşturuluyor...',
      });
      this.worldManager = new WorldManager(this.sceneManager.scene, this.assetManager, quality);
      this.effectsManager = new EffectsManager(this.sceneManager.scene);

      this.motorcycle = new Motorcycle(this.assetManager);
      this.motorcycle.setNightMode(snap.timeOfDay);

      // Bundle the repository's real Yamaha R25 GLB with Vite so production builds
      // load the same model as development instead of silently showing the fallback.
      this.state.patch({
        loadingProgress: 56,
        loadingStage: 'Yamaha R25 modeli yükleniyor...',
      });
      const bundledMotorcycleUrl = new URL(
        '../../Meshy_AI_Yamaha_YZF_R25_Sportbike_20261229_image-to-3d-texture_remesh_tri.glb',
        import.meta.url,
      ).href;
      const externalModelLoaded = await this.motorcycle.tryLoadExternalGLB(
        this.assetManager,
        bundledMotorcycleUrl,
      );
      if (!externalModelLoaded) {
        this.state.patch({
          warningMessage:
            'Yamaha R25 modeli yüklenemedi; geçici yedek motor gösteriliyor.',
        });
      }

      this.sceneManager.scene.add(this.motorcycle.root);
      this.vehicleController = new VehicleController(this.motorcycle);

      const spawn = this.vehicleController.state;
      this.worldManager.initAround(spawn.x, spawn.z, (ratio) => {
        this.state.patch({
          loadingProgress: 50 + Math.round(ratio * 34),
        });
      });

      this.trafficManager = new TrafficManager(
        this.sceneManager.scene,
        this.assetManager,
        this.worldManager.roadSystem,
      );
      this.trafficManager.initAround(spawn.x, spawn.z);

      this.playerPosScratch.set(spawn.x, spawn.y, spawn.z);
      this.sceneManager.updateFollowTarget(this.playerPosScratch);
      this.cameraManager.snapTo(spawn);
      this.syncLampGlow(snap.timeOfDay);

      this.inputManager = new InputManager({
        onToggleCamera: () => this.toggleCamera(),
        onTogglePause: () => this.togglePause(),
        onReset: () => this.resetVehicle(),
        onCycleTimeOfDay: () => this.cycleTimeOfDay(),
        onToggleMute: () => this.toggleMute(),
        onUserInteract: () => this.soundEngine?.unlock(),
      });

      this.handlePointerUnlockBound = () => this.soundEngine?.unlock();
      window.addEventListener('pointerdown', this.handlePointerUnlockBound, {passive: true});

      this.state.patch({
        loadingProgress: 94,
        loadingStage: 'Gölgelendiriciler hazırlanıyor...',
      });

      if (!this.renderer.isSoftwareGl) {
        this.renderer.instance.compile(this.sceneManager.scene, this.cameraManager.camera);
      }

      this.renderer.render(this.sceneManager.scene, this.cameraManager.camera);

      this.handleResizeBound = () => this.handleResize();
      window.addEventListener('resize', this.handleResizeBound);
      window.addEventListener('orientationchange', this.handleResizeBound);

      this.gameLoop = new GameLoop(this.renderer.instance, this.renderer.isSoftwareGl, {
        onFixedUpdate: (dt) => this.fixedUpdate(dt),
        onFrameUpdate: (dt) => this.frameUpdate(dt),
        onRender: () => this.renderFrame(),
        onRecordPerf: (rawDt) => {
          if (this.performanceManager && this.renderer) {
            this.performanceManager.recordFrame(rawDt, this.renderer.instance);
          }
          this.maybeEmitTelemetry();
        },
        onVisibilityHidden: () => {
          this.inputManager?.releaseAllInputs();
          this.soundEngine?.update(0.016, 0, 0, 0, 1, 0, false, true);
        },
      });

      this.state.patch({
        status: 'playing',
        loadingProgress: 100,
        loadingStage: 'Hazır',
        activeChunks: this.worldManager.getActiveChunkCount(),
        posX: Math.round(spawn.x),
        posZ: Math.round(spawn.z),
        heading: spawn.heading,
      });

      this.gameLoop.start();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : '3D oyun motoru başlatılırken beklenmeyen bir hata oluştu.';
      console.error('[ApexMoto] Başlatma hatası:', err);
      this.state.patch({
        status: 'error',
        errorMessage: message,
      });
    }
  }

  private fixedUpdate(fixedDt: number): void {
    if (!this.inputManager || !this.vehicleController) return;
    const input = this.inputManager.readInput();
    this.vehicleController.update(
      fixedDt,
      input,
      this.getGroundHeightBound,
      this.getSurfaceTypeBound,
      this.getCollidersBound,
    );

    const s = this.vehicleController.state;
    this.trafficManager?.update(fixedDt, s.x, s.z);

    if (this.lastImpactCooldown > 0) {
      this.lastImpactCooldown -= fixedDt;
    }
    if (s.impactStrength > 0.14 && this.lastImpactCooldown <= 0) {
      this.soundEngine?.playImpact(s.impactStrength);
      this.lastImpactCooldown = 0.28;
    }
  }

  private frameUpdate(dt: number): void {
    if (
      !this.vehicleController ||
      !this.worldManager ||
      !this.sceneManager ||
      !this.cameraManager ||
      !this.motorcycle ||
      !this.inputManager
    ) {
      return;
    }

    const s = this.vehicleController.state;
    this.worldManager.update(s.x, s.z);

    this.playerPosScratch.set(s.x, s.y, s.z);
    this.sceneManager.updateFollowTarget(this.playerPosScratch);

    // The bundled GLB is the motorcycle, not a rider. Keep the rider visible
    // in third-person mode even when the external motorcycle model is active.
    this.motorcycle.rider.setVisible(this.cameraManager.getMode() !== 'rider');
    this.cameraManager.update(dt, this.motorcycle, s, this.worldManager);

    // Rear tire world position for smoke / skid marks
    const rearX = s.x - Math.sin(s.heading) * 0.72;
    const rearZ = s.z - Math.cos(s.heading) * 0.72;
    this.effectsManager?.update(
      dt,
      rearX,
      s.y,
      rearZ,
      s.heading,
      s.speed,
      s.skidIntensity,
      s.surfaceType,
      s.boosting,
    );

    const input = this.inputManager.readInput();
    this.soundEngine?.update(
      dt,
      s.speed,
      s.rpmNormalized,
      input.throttle,
      s.gear,
      s.skidIntensity,
      s.boosting,
      false,
    );
  }

  private renderFrame(): void {
    if (!this.renderer || !this.sceneManager || !this.cameraManager) return;
    this.renderer.render(this.sceneManager.scene, this.cameraManager.camera);
  }

  private maybeEmitTelemetry(): void {
    const now = performance.now();
    if (now - this.lastEmitTime < LOOP_CONFIG.telemetryEmitIntervalMs) return;
    this.lastEmitTime = now;

    if (!this.vehicleController || !this.performanceManager || !this.renderer || !this.worldManager) {
      return;
    }
    const s = this.vehicleController.state;
    const perf = this.performanceManager.getSnapshot(this.renderer.instance);

    this.state.patch({
      speedKmh: Math.round(Math.abs(s.speed) * 3.6),
      gear: s.gear,
      rpmNormalized: s.rpmNormalized,
      leanDeg: Math.round(THREE.MathUtils.radToDeg(Math.abs(s.leanAngle))),
      wheelieDeg: Math.round(THREE.MathUtils.radToDeg(s.wheelieAngle)),
      drifting: Math.abs(s.driftSlip) > 0.06,
      boosting: s.boosting,
      boostFuel: s.boostFuel,
      surfaceType: s.surfaceType,
      fps: perf.fps,
      frameTimeMs: perf.frameTimeMs,
      drawCalls: perf.drawCalls,
      triangles: perf.triangles,
      activeChunks: this.worldManager.getActiveChunkCount(),
      posX: Math.round(s.x),
      posZ: Math.round(s.z),
      heading: s.heading,
      trafficDots: this.trafficManager ? this.trafficManager.getMinimapDots() : [],
      collided: s.collided,
    });
  }

  private syncLampGlow(time: TimeOfDay): void {
    if (!this.assetManager) return;
    const lampMat = this.assetManager.getOrCreateMaterial(
      'chunk-lamp-glow',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff3d4,
          emissive: 0xffd28a,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        }),
    );
    lampMat.emissiveIntensity = time === 'night' ? 3.8 : time === 'sunset' ? 1.8 : 0.45;
  }

  public handleResize(): void {
    if (!this.renderer || !this.cameraManager) return;
    const {width, height} = this.renderer.resize();
    this.cameraManager.resize(width, height);
  }

  public togglePause(): void {
    const status = this.state.getSnapshot().status;
    if (status === 'playing') {
      this.pause();
    } else if (status === 'paused') {
      this.resume();
    }
  }

  public pause(): void {
    if (this.state.getSnapshot().status !== 'playing') return;
    this.inputManager?.releaseAllInputs();
    this.gameLoop?.setPaused(true);
    this.soundEngine?.update(0.016, 0, 0, 0, 1, 0, false, true);
    this.state.patch({status: 'paused'});
  }

  public resume(): void {
    if (this.state.getSnapshot().status !== 'paused') return;
    this.soundEngine?.unlock();
    this.gameLoop?.setPaused(false);
    this.state.patch({status: 'playing'});
  }

  public toggleCamera(): void {
    if (!this.cameraManager || !this.vehicleController || !this.motorcycle) return;
    const next = this.cameraManager.toggleMode(this.vehicleController.state);
    this.motorcycle.rider.setVisible(next !== 'rider');
    this.state.patch({cameraMode: next});
  }

  public setCameraMode(mode: CameraMode): void {
    if (!this.cameraManager || !this.vehicleController || !this.motorcycle) return;
    this.cameraManager.setMode(mode, this.vehicleController.state);
    this.motorcycle.rider.setVisible(mode !== 'rider');
    this.state.patch({cameraMode: mode});
  }

  public setCameraFov(fov: number): void {
    if (!this.cameraManager) return;
    this.cameraManager.setBaseFov(fov);
    this.state.patch({cameraFov: this.cameraManager.getBaseFov()});
  }

  public setCameraSensitivity(sensitivity: number): void {
    if (!this.cameraManager) return;
    this.cameraManager.setSensitivity(sensitivity);
    this.state.patch({cameraSensitivity: this.cameraManager.getSensitivity()});
  }

  public setTimeOfDay(time: TimeOfDay): void {
    if (!this.sceneManager) return;
    this.sceneManager.setTimeOfDay(time);
    this.motorcycle?.setNightMode(time);
    this.syncLampGlow(time);
    this.state.patch({timeOfDay: time});
  }

  public cycleTimeOfDay(): void {
    const current = this.state.getSnapshot().timeOfDay;
    const next = TIME_ORDER[(TIME_ORDER.indexOf(current) + 1) % TIME_ORDER.length];
    this.setTimeOfDay(next);
  }

  public toggleMute(): void {
    this.soundEngine?.unlock();
    const next = !this.state.getSnapshot().muted;
    this.soundEngine?.setMuted(next);
    this.state.patch({muted: next});
  }

  public setVolume(volume: number): void {
    this.soundEngine?.unlock();
    const clamped = Math.max(0, Math.min(1, volume));
    this.soundEngine?.setVolume(clamped);
    this.state.patch({volume: clamped});
  }

  public setQuality(quality: QualityPreset): void {
    if (!this.renderer || !this.sceneManager || !this.worldManager || !this.vehicleController) {
      return;
    }
    this.renderer.applyQuality(quality);
    this.sceneManager.applyQuality(quality, this.renderer.isSoftwareGl);
    const s = this.vehicleController.state;
    this.worldManager.applyQuality(quality, s.x, s.z);
    this.state.patch({
      quality,
      activeChunks: this.worldManager.getActiveChunkCount(),
    });
  }

  public setShowTouchControls(show: boolean): void {
    this.inputManager?.mobile.clear();
    this.state.patch({showTouchControls: show});
  }

  public setShowStats(show: boolean): void {
    this.state.patch({showStats: show});
  }

  public setShowMinimap(show: boolean): void {
    this.state.patch({showMinimap: show});
  }

  public async importCustomMotorcycleFile(file: File): Promise<void> {
    if (!this.motorcycle || !this.assetManager) return;
    this.state.patch({customModelError: null});
    try {
      const ext = file.name.toLowerCase();
      if (!ext.endsWith('.glb') && !ext.endsWith('.gltf')) {
        throw new Error('Lütfen .glb veya tek dosyalı .gltf formatında bir model seçin.');
      }
      const buffer = await file.arrayBuffer();
      await this.motorcycle.loadCustomModelFromBuffer(this.assetManager, buffer);
      this.state.patch({
        customModelName: file.name,
        customModelYawDeg: this.motorcycle.getCustomModelYawDeg(),
        customModelError: null,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? `Model yüklenemedi: ${err.message}`
          : 'Model yüklenirken beklenmeyen bir hata oluştu.';
      console.error('[ApexMoto] Özel model yükleme hatası:', err);
      this.state.patch({customModelError: message});
    }
  }

  public rotateCustomMotorcycle(): void {
    if (!this.motorcycle) return;
    const deg = this.motorcycle.rotateCustomModel90();
    this.state.patch({customModelYawDeg: deg});
  }

  public clearCustomMotorcycle(): void {
    this.motorcycle?.clearCustomModel();
    this.state.patch({
      customModelName: null,
      customModelYawDeg: 0,
      customModelError: null,
    });
  }

  public resetVehicle(): void {
    if (!this.vehicleController || !this.cameraManager || !this.worldManager || !this.sceneManager) {
      return;
    }
    this.vehicleController.reset();
    this.effectsManager?.reset();
    const s = this.vehicleController.state;
    this.worldManager.update(s.x, s.z);
    this.trafficManager?.initAround(s.x, s.z);
    this.playerPosScratch.set(s.x, s.y, s.z);
    this.sceneManager.updateFollowTarget(this.playerPosScratch);
    this.cameraManager.snapTo(s);
    this.state.patch({
      speedKmh: 0,
      gear: 1,
      rpmNormalized: 0.14,
      leanDeg: 0,
      wheelieDeg: 0,
      drifting: false,
      boosting: false,
      boostFuel: 1,
      posX: Math.round(s.x),
      posZ: Math.round(s.z),
      heading: s.heading,
      collided: false,
    });
  }

  public setTouchInput(key: TouchControlKey, pressed: boolean, pointerId: number): void {
    if (pressed) {
      this.soundEngine?.unlock();
    }
    this.inputManager?.setTouchControl(key, pressed, pointerId);
  }

  public async retry(): Promise<void> {
    this.cleanupSubsystems();
    this.disposed = false;
    await this.init();
  }

  private cleanupSubsystems(): void {
    if (this.handleResizeBound) {
      window.removeEventListener('resize', this.handleResizeBound);
      window.removeEventListener('orientationchange', this.handleResizeBound);
      this.handleResizeBound = null;
    }
    if (this.handlePointerUnlockBound) {
      window.removeEventListener('pointerdown', this.handlePointerUnlockBound);
      this.handlePointerUnlockBound = null;
    }
    this.gameLoop?.dispose();
    this.gameLoop = null;
    this.inputManager?.dispose();
    this.inputManager = null;
    this.soundEngine?.dispose();
    this.soundEngine = null;
    this.effectsManager?.dispose();
    this.effectsManager = null;
    this.trafficManager?.dispose();
    this.trafficManager = null;
    this.worldManager?.dispose();
    this.worldManager = null;
    this.motorcycle?.dispose();
    this.motorcycle = null;
    this.vehicleController = null;
    this.sceneManager?.dispose();
    this.sceneManager = null;
    this.assetManager?.dispose();
    this.assetManager = null;
    this.renderer?.dispose();
    this.renderer = null;
    this.performanceManager = null;
    this.cameraManager = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.cleanupSubsystems();
  }
}
