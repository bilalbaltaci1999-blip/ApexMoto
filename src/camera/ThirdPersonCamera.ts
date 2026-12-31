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

  // Free-look 360° orbit state (mouse / touch drag + scroll zoom)
  private orbitYaw = 0;
  private orbitPitch = 0.24; // Slight overhead hero chase angle
  private orbitDistance: number = CAMERA_CONFIG.thirdPerson.distance;
  private lastOrbitInputAgo = 999;

  public addOrbitDelta(dx: number, dy: number, sensitivity: number): void {
    const cfg = CAMERA_CONFIG.orbit;
    const sens = THREE.MathUtils.clamp(sensitivity, 0.5, 1.8);
    this.orbitYaw -= dx * cfg.yawSensitivity * sens;
    this.orbitPitch = THREE.MathUtils.clamp(
      this.orbitPitch + dy * cfg.pitchSensitivity * sens,
      cfg.minPitch,
      cfg.maxPitch,
    );
    // Keep yaw wrapped inside [-PI, PI] for shortest auto-recenter path
    this.orbitYaw = Math.atan2(Math.sin(this.orbitYaw), Math.cos(this.orbitYaw));
    this.lastOrbitInputAgo = 0;
  }

  public addZoomDelta(deltaY: number): void {
    const cfg = CAMERA_CONFIG.orbit;
    this.orbitDistance = THREE.MathUtils.clamp(
      this.orbitDistance + deltaY * 0.0055,
      cfg.minDistance,
      cfg.maxDistance,
    );
  }

  public resetOrbit(): void {
    this.orbitYaw = 0;
    this.orbitPitch = 0.24;
    this.orbitDistance = CAMERA_CONFIG.thirdPerson.distance;
    this.lastOrbitInputAgo = 999;
  }

  public snapTo(state: PhysicsState, camera: THREE.PerspectiveCamera, baseFov: number): void {
    const cfg = CAMERA_CONFIG.thirdPerson;
    this.resetOrbit();
    this.forward.set(Math.sin(state.heading), 0, Math.cos(state.heading));

    this.currentTarget.set(
      state.x + this.forward.x * cfg.lookAhead,
      state.y + cfg.lookHeight,
      state.z + this.forward.z * cfg.lookAhead,
    );
    this.currentPos.set(
      state.x - this.forward.x * this.orbitDistance,
      state.y + cfg.height,
      state.z - this.forward.z * this.orbitDistance,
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
    const oCfg = CAMERA_CONFIG.orbit;
    this.lastOrbitInputAgo += dt;

    // Auto-recenter gently only while actively moving after user stops dragging
    if (
      this.lastOrbitInputAgo > oCfg.autoRecenterDelay &&
      Math.abs(state.speed) > 2.2
    ) {
      this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, 0, oCfg.autoRecenterSpeed, dt);
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, 0.24, oCfg.autoRecenterSpeed * 0.6, dt);
    }

    // Blend chase yaw slightly toward travelHeading during drifts
    const baseHeading = state.travelHeading + state.driftSlip * 0.35;
    const camYaw = baseHeading + this.orbitYaw;
    const cosPitch = Math.cos(this.orbitPitch);
    const sinPitch = Math.sin(this.orbitPitch);

    const speedRatio = THREE.MathUtils.clamp(Math.abs(state.speed) / 48, 0, 1);
    const dynamicDist = this.orbitDistance + speedRatio * 0.95 + (state.boosting ? 0.5 : 0);

    // When orbiting close to inspect the bike, center target right on the motorcycle
    const orbitBlend = Math.min(1, Math.abs(this.orbitYaw) * 1.4);
    const lookAheadDist = THREE.MathUtils.lerp(cfg.lookAhead + speedRatio * 2.0, 0.15, orbitBlend);
    this.forward.set(Math.sin(baseHeading), 0, Math.cos(baseHeading));

    this.desiredTarget.set(
      state.x + this.forward.x * lookAheadDist,
      state.y + cfg.lookHeight,
      state.z + this.forward.z * lookAheadDist,
    );

    this.desiredPos.set(
      this.desiredTarget.x - Math.sin(camYaw) * cosPitch * dynamicDist,
      this.desiredTarget.y + sinPitch * dynamicDist + 0.38,
      this.desiredTarget.z - Math.cos(camYaw) * cosPitch * dynamicDist,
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

    const userDragging = this.lastOrbitInputAgo < 0.12;
    const posLambda = userDragging
      ? 24
      : cfg.positionDamping * THREE.MathUtils.clamp(sensitivity, 0.6, 1.8);
    const tgtLambda = userDragging
      ? 24
      : cfg.targetDamping * THREE.MathUtils.clamp(sensitivity, 0.6, 1.8);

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

    // Subtle speed FOV widening & gentle bank roll when chasing forward
    const targetFov = THREE.MathUtils.clamp(
      baseFov + speedRatio * cfg.fovSpeedGain + (state.boosting ? 6.0 : 0),
      CAMERA_CONFIG.minFov,
      CAMERA_CONFIG.maxFov,
    );
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
      camera.updateProjectionMatrix();
    }

    const targetRoll = state.leanAngle * cfg.rollFactor * (1 - orbitBlend);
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
