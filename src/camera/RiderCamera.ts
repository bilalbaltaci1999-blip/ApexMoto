import * as THREE from 'three';
import {CAMERA_CONFIG} from '../config/GameConfig';
import type {Motorcycle} from '../vehicle/Motorcycle';
import type {PhysicsState} from '../vehicle/MotorcyclePhysics';

export class RiderCamera {
  private readonly anchorWorldPos = new THREE.Vector3();
  private readonly bikeQuat = new THREE.Quaternion();
  private readonly lookDir = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();
  private smoothedBob = 0;

  public update(
    dt: number,
    motorcycle: Motorcycle,
    state: PhysicsState,
    camera: THREE.PerspectiveCamera,
    baseFov: number,
  ): void {
    const cfg = CAMERA_CONFIG.rider;

    // Ensure matrices reflect the latest vehicle transforms for crisp cockpit lock
    motorcycle.root.updateMatrixWorld(true);
    motorcycle.riderCameraAnchor.getWorldPosition(this.anchorWorldPos);
    motorcycle.leanPivot.getWorldQuaternion(this.bikeQuat);

    // Subtle acceleration/braking head bob
    const targetBob = THREE.MathUtils.clamp(
      -state.acceleration * 0.0022,
      -cfg.headBobAccel,
      cfg.headBobAccel,
    );
    this.smoothedBob = THREE.MathUtils.damp(this.smoothedBob, targetBob, 10, dt);

    camera.position.copy(this.anchorWorldPos);
    camera.position.y += this.smoothedBob;

    // Look straight down the bike's forward axis with subtle horizon stabilization
    this.lookDir.set(0, cfg.lookHeightOffset, 1).applyQuaternion(this.bikeQuat).normalize();
    this.targetPos.copy(camera.position).addScaledVector(this.lookDir, cfg.lookDistance);

    // Blend bike roll with world up (55% bike lean keeps horizon comfortable on mobile)
    this.upVec.set(0, 1, 0).applyQuaternion(this.bikeQuat);
    this.upVec.lerp(THREE.Object3D.DEFAULT_UP, 0.45).normalize();

    const speedRatio = THREE.MathUtils.clamp(Math.abs(state.speed) / 48, 0, 1);
    const targetFov = THREE.MathUtils.clamp(
      baseFov + cfg.fovOffset + speedRatio * 7,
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
