import * as THREE from 'three';
import {CAMERA_CONFIG} from '../config/GameConfig';
import type {Motorcycle} from '../vehicle/Motorcycle';
import type {PhysicsState} from '../vehicle/MotorcyclePhysics';

export class RiderCamera {
  private readonly anchorWorldPos = new THREE.Vector3();
  private readonly bikeQuat = new THREE.Quaternion();
  private readonly lookQuat = new THREE.Quaternion();
  private readonly lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly lookDir = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();

  private smoothedBob = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private lastLookInputAgo = 999;

  public addLookDelta(dx: number, dy: number, sensitivity: number): void {
    const oCfg = CAMERA_CONFIG.orbit;
    const sens = THREE.MathUtils.clamp(sensitivity, 0.5, 1.8);
    this.lookYaw = THREE.MathUtils.clamp(
      this.lookYaw - dx * oCfg.yawSensitivity * 0.85 * sens,
      -oCfg.riderMaxYaw,
      oCfg.riderMaxYaw,
    );
    this.lookPitch = THREE.MathUtils.clamp(
      this.lookPitch - dy * oCfg.pitchSensitivity * 0.85 * sens,
      oCfg.riderMinPitch,
      oCfg.riderMaxPitch,
    );
    this.lastLookInputAgo = 0;
  }

  public resetLook(): void {
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lastLookInputAgo = 999;
  }

  public update(
    dt: number,
    motorcycle: Motorcycle,
    state: PhysicsState,
    camera: THREE.PerspectiveCamera,
    baseFov: number,
  ): void {
    const cfg = CAMERA_CONFIG.rider;
    const oCfg = CAMERA_CONFIG.orbit;
    this.lastLookInputAgo += dt;

    // Auto-center rider head gently while moving forward
    if (this.lastLookInputAgo > oCfg.autoRecenterDelay && Math.abs(state.speed) > 2.2) {
      this.lookYaw = THREE.MathUtils.damp(this.lookYaw, 0, 4.0, dt);
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0, 3.6, dt);
    }

    motorcycle.root.updateMatrixWorld(true);
    motorcycle.riderCameraAnchor.getWorldPosition(this.anchorWorldPos);
    motorcycle.leanPivot.getWorldQuaternion(this.bikeQuat);

    // Subtle acceleration/braking head bob
    const targetBob = THREE.MathUtils.clamp(
      -state.acceleration * 0.002,
      -cfg.headBobAccel,
      cfg.headBobAccel,
    );
    this.smoothedBob = THREE.MathUtils.damp(this.smoothedBob, targetBob, 10, dt);

    camera.position.copy(this.anchorWorldPos);
    camera.position.y += this.smoothedBob;

    // Apply rider free-look yaw/pitch relative to motorcycle cockpit orientation
    this.lookEuler.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
    this.lookQuat.setFromEuler(this.lookEuler);

    this.lookDir
      .set(0, cfg.lookHeightOffset, 1)
      .applyQuaternion(this.lookQuat)
      .applyQuaternion(this.bikeQuat)
      .normalize();
    this.targetPos.copy(camera.position).addScaledVector(this.lookDir, cfg.lookDistance);

    // Blend bike roll with world up (50% stabilization for comfortable horizon)
    this.upVec.set(0, 1, 0).applyQuaternion(this.bikeQuat);
    this.upVec.lerp(THREE.Object3D.DEFAULT_UP, 0.5).normalize();

    const speedRatio = THREE.MathUtils.clamp(Math.abs(state.speed) / 48, 0, 1);
    const targetFov = THREE.MathUtils.clamp(
      baseFov + cfg.fovOffset + speedRatio * 6.5,
      CAMERA_CONFIG.minFov,
      CAMERA_CONFIG.maxFov,
    );
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
      camera.updateProjectionMatrix();
    }

    camera.up.copy(this.upVec);
    camera.lookAt(this.targetPos);
  }
}
