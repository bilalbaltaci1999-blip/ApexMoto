import * as THREE from 'three';
import {CAMERA_CONFIG} from '../config/GameConfig';
import type {PhysicsState} from '../vehicle/MotorcyclePhysics';
import type {WorldCollider} from '../world/RoadSystem';
import type {WorldManager} from '../world/WorldManager';

export class ThirdPersonCamera {
  private readonly currentPos = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly safePos = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly colliderScratch: WorldCollider[] = [];
  private currentRoll = 0;
  private initialized = false;

  public snapTo(state: PhysicsState, camera: THREE.PerspectiveCamera, baseFov: number): void {
    const cfg = CAMERA_CONFIG.thirdPerson;
    this.forward.set(Math.sin(state.heading), 0, Math.cos(state.heading));

    this.currentTarget.set(
      state.x + this.forward.x * cfg.lookAhead,
      state.y + cfg.lookHeight,
      state.z + this.forward.z * cfg.lookAhead,
    );
    this.currentPos.set(
      state.x - this.forward.x * cfg.distance,
      state.y + cfg.height,
      state.z - this.forward.z * cfg.distance,
    );

    camera.position.copy(this.currentPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.currentTarget);
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    this.currentRoll = 0;
    this.initialized = true;
  }

  public update(
    dt: number,
    state: PhysicsState,
    camera: THREE.PerspectiveCamera,
    world: WorldManager,
    baseFov: number,
    sensitivity: number,
  ): void {
    if (!this.initialized) {
      this.snapTo(state, camera, baseFov);
      return;
    }

    const cfg = CAMERA_CONFIG.thirdPerson;
    // Blend toward travelHeading so the rear wheel visibly kicks out during a drift
    const camHeading = state.travelHeading + state.driftSlip * 0.35;
    this.forward.set(Math.sin(camHeading), 0, Math.cos(camHeading));

    const speedRatio = THREE.MathUtils.clamp(Math.abs(state.speed) / 48, 0, 1);
    const dynamicDist = cfg.distance + speedRatio * 1.15 + (state.boosting ? 0.55 : 0);
    const dynamicHeight = cfg.height + speedRatio * 0.25;

    // Target slightly ahead of the motorcycle for crisp road readability
    this.desiredTarget.set(
      state.x + this.forward.x * (cfg.lookAhead + speedRatio * 2.4),
      state.y + cfg.lookHeight,
      state.z + this.forward.z * (cfg.lookAhead + speedRatio * 2.4),
    );

    this.desiredPos.set(
      state.x - this.forward.x * dynamicDist,
      state.y + dynamicHeight,
      state.z - this.forward.z * dynamicDist,
    );

    // Prevent camera from clipping into buildings using ray-AABB check
    world.resolveCameraCollision(
      this.desiredTarget,
      this.desiredPos,
      cfg.wallPadding,
      this.safePos,
      this.colliderScratch,
    );

    // Prevent camera from clipping below terrain or sidewalk
    const minGround = world.getGroundHeightAt(this.safePos.x, this.safePos.z) + cfg.minGroundY;
    if (this.safePos.y < minGround) {
      this.safePos.y = minGround;
    }

    const posLambda = cfg.positionDamping * THREE.MathUtils.clamp(sensitivity, 0.5, 1.8);
    const tgtLambda = cfg.targetDamping * THREE.MathUtils.clamp(sensitivity, 0.5, 1.8);

    this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this.safePos.x, posLambda, dt);
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this.safePos.y, posLambda, dt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this.safePos.z, posLambda, dt);

    this.currentTarget.x = THREE.MathUtils.damp(
      this.currentTarget.x,
      this.desiredTarget.x,
      tgtLambda,
      dt,
    );
    this.currentTarget.y = THREE.MathUtils.damp(
      this.currentTarget.y,
      this.desiredTarget.y,
      tgtLambda,
      dt,
    );
    this.currentTarget.z = THREE.MathUtils.damp(
      this.currentTarget.z,
      this.desiredTarget.z,
      tgtLambda,
      dt,
    );

    // Subtle speed FOV widening & gentle bank roll for dynamic driving feel
    const targetFov = THREE.MathUtils.clamp(
      baseFov + speedRatio * cfg.fovSpeedGain + (state.boosting ? 6.5 : 0),
      CAMERA_CONFIG.minFov,
      CAMERA_CONFIG.maxFov,
    );
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
      camera.updateProjectionMatrix();
    }

    const targetRoll = state.leanAngle * cfg.rollFactor;
    this.currentRoll = THREE.MathUtils.damp(this.currentRoll, targetRoll, 7.0, dt);

    camera.position.copy(this.currentPos);
    this.upVec.set(
      Math.cos(state.heading) * Math.sin(this.currentRoll),
      Math.cos(this.currentRoll),
      -Math.sin(state.heading) * Math.sin(this.currentRoll),
    );
    camera.up.copy(this.upVec);
    camera.lookAt(this.currentTarget);
  }
}
