import * as THREE from 'three';
import {CAMERA_CONFIG, type CameraMode} from '../config/GameConfig';
import type {Motorcycle} from '../vehicle/Motorcycle';
import type {PhysicsState} from '../vehicle/MotorcyclePhysics';
import type {WorldManager} from '../world/WorldManager';
import {RiderCamera} from './RiderCamera';
import {ThirdPersonCamera} from './ThirdPersonCamera';

export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  private readonly thirdPerson: ThirdPersonCamera;
  private readonly rider: RiderCamera;
  private mode: CameraMode = 'third-person';
  private baseFov: number = CAMERA_CONFIG.defaultFov;
  private sensitivity = 1.0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      aspect,
      CAMERA_CONFIG.near,
      CAMERA_CONFIG.far,
    );
    this.thirdPerson = new ThirdPersonCamera();
    this.rider = new RiderCamera();
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(mode: CameraMode, state: PhysicsState): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'third-person') {
      this.thirdPerson.snapTo(state, this.camera, this.baseFov);
    }
  }

  public toggleMode(state: PhysicsState): CameraMode {
    const next: CameraMode = this.mode === 'third-person' ? 'rider' : 'third-person';
    this.setMode(next, state);
    return next;
  }

  public getBaseFov(): number {
    return this.baseFov;
  }

  public setBaseFov(fov: number): void {
    this.baseFov = THREE.MathUtils.clamp(fov, CAMERA_CONFIG.minFov, CAMERA_CONFIG.maxFov - 8);
  }

  public getSensitivity(): number {
    return this.sensitivity;
  }

  public setSensitivity(value: number): void {
    this.sensitivity = THREE.MathUtils.clamp(value, 0.5, 1.8);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.mode === 'third-person') {
      this.thirdPerson.addOrbitDelta(dx, dy, this.sensitivity);
    } else {
      this.rider.addLookDelta(dx, dy, this.sensitivity);
    }
  }

  public addZoomDelta(deltaY: number): void {
    if (this.mode === 'third-person') {
      this.thirdPerson.addZoomDelta(deltaY);
    }
  }

  public resetLook(): void {
    this.thirdPerson.resetOrbit();
    this.rider.resetLook();
  }

  public snapTo(state: PhysicsState): void {
    this.thirdPerson.snapTo(state, this.camera, this.baseFov);
    this.rider.resetLook();
  }

  public update(
    dt: number,
    motorcycle: Motorcycle,
    state: PhysicsState,
    world: WorldManager,
  ): void {
    if (this.mode === 'third-person') {
      this.thirdPerson.update(
        dt,
        state,
        this.camera,
        world,
        this.baseFov,
        this.sensitivity,
      );
    } else {
      this.rider.update(dt, motorcycle, state, this.camera, this.baseFov);
    }
  }
}
