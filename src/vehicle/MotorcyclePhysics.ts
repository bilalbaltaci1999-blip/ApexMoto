import * as THREE from 'three';
import {VEHICLE_CONFIG} from '../config/GameConfig';
import type {SurfaceType, WorldCollider} from '../world/RoadSystem';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  drift: boolean; // Rear handbrake / drift slide
  boost: boolean; // Nitro / turbo surge
  wheelie: boolean; // Manual wheelie pitch lift
}

export interface PhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // Visual heading including drift slip
  travelHeading: number; // Velocity vector heading
  speed: number; // m/s signed
  steerAngle: number;
  leanAngle: number;
  pitchAngle: number; // Suspension squat/dive + wheelie pitch
  wheelieAngle: number; // Extra nose-up angle around rear axle (radians, >= 0)
  driftSlip: number; // Signed rear slip angle during drift
  skidIntensity: number; // 0..1 for audio + tire smoke/skid marks
  boostFuel: number; // 0..1 rechargeable boost reserve
  boosting: boolean;
  wheelSpin: number;
  acceleration: number;
  braking: boolean;
  collided: boolean;
  impactStrength: number; // 0..1 peak impact strength this step
  gear: number;
  rpmNormalized: number;
  surfaceType: SurfaceType;
}

/**
 * Stage 2 Motorcycle Physics Engine:
 * - Surface-aware grip (road / sidewalk / grass)
 * - Controlled rear drift with lateral slip angle & skid intensity
 * - Wheelie balance around rear axle with landing suspension bounce
 * - Recharging turbo boost surge
 * - Smooth sliding AABB collision response against buildings & moving traffic
 */
export class MotorcyclePhysics {
  public readonly state: PhysicsState;
  private readonly colliderScratch: WorldCollider[] = [];
  private wheelieVel = 0;

  constructor() {
    this.state = {
      x: VEHICLE_CONFIG.spawnPosition.x,
      y: VEHICLE_CONFIG.spawnPosition.y,
      z: VEHICLE_CONFIG.spawnPosition.z,
      heading: VEHICLE_CONFIG.spawnHeading,
      travelHeading: VEHICLE_CONFIG.spawnHeading,
      speed: 0,
      steerAngle: 0,
      leanAngle: 0,
      pitchAngle: 0,
      wheelieAngle: 0,
      driftSlip: 0,
      skidIntensity: 0,
      boostFuel: 1.0,
      boosting: false,
      wheelSpin: 0,
      acceleration: 0,
      braking: false,
      collided: false,
      impactStrength: 0,
      gear: 1,
      rpmNormalized: 0.14,
      surfaceType: 'road',
    };
  }

  public reset(): void {
    this.state.x = VEHICLE_CONFIG.spawnPosition.x;
    this.state.y = VEHICLE_CONFIG.spawnPosition.y;
    this.state.z = VEHICLE_CONFIG.spawnPosition.z;
    this.state.heading = VEHICLE_CONFIG.spawnHeading;
    this.state.travelHeading = VEHICLE_CONFIG.spawnHeading;
    this.state.speed = 0;
    this.state.steerAngle = 0;
    this.state.leanAngle = 0;
    this.state.pitchAngle = 0;
    this.state.wheelieAngle = 0;
    this.wheelieVel = 0;
    this.state.driftSlip = 0;
    this.state.skidIntensity = 0;
    this.state.boostFuel = 1.0;
    this.state.boosting = false;
    this.state.acceleration = 0;
    this.state.braking = false;
    this.state.collided = false;
    this.state.impactStrength = 0;
    this.state.gear = 1;
    this.state.rpmNormalized = 0.14;
    this.state.surfaceType = 'road';
  }

  public step(
    dt: number,
    input: VehicleInput,
    getGroundHeight: (x: number, z: number) => number,
    getSurfaceType: (x: number, z: number) => SurfaceType,
    getCollidersNear: (x: number, z: number, radius: number, out: WorldCollider[]) => WorldCollider[],
  ): void {
    const s = this.state;
    const prevSpeed = s.speed;
    s.surfaceType = getSurfaceType(s.x, s.z);

    const isOffroad = s.surfaceType === 'grass';
    const gripFactor = isOffroad ? 0.68 : s.surfaceType === 'sidewalk' ? 0.92 : 1.0;

    // 1. Boost reserve management
    const canBoost = input.boost && input.throttle > 0.15 && s.speed > 2.5 && s.boostFuel > 0.04;
    s.boosting = canBoost;
    if (canBoost) {
      s.boostFuel = Math.max(0, s.boostFuel - dt * 0.28);
    } else {
      // Regenerate smoothly while cruising or drifting
      const regenRate = Math.abs(s.driftSlip) > 0.08 ? 0.24 : 0.11;
      s.boostFuel = Math.min(1, s.boostFuel + dt * regenRate);
    }

    // 2. Longitudinal acceleration, braking, drift drag & aero drag
    let accel = 0;
    s.braking = false;

    if (input.throttle > 0.01) {
      const boostMul = s.boosting ? 1.62 : 1.0;
      accel += VEHICLE_CONFIG.acceleration * input.throttle * boostMul * (isOffroad ? 0.78 : 1.0);
    }

    if (input.brake > 0.01) {
      if (s.speed > 0.35) {
        accel -= VEHICLE_CONFIG.braking * input.brake * gripFactor;
        s.braking = true;
      } else {
        accel -= VEHICLE_CONFIG.reverseAcceleration * input.brake;
        s.braking = true;
      }
    }

    if (input.drift && s.speed > 4.0) {
      accel -= 8.8 * gripFactor;
      s.braking = true;
    }

    const drag =
      VEHICLE_CONFIG.rollingDrag * (isOffroad ? 2.4 : 1.0) * Math.sign(s.speed) +
      VEHICLE_CONFIG.aeroDrag * s.speed * Math.abs(s.speed);
    if (Math.abs(s.speed) > 0.01 || Math.abs(accel) > 0.01) {
      accel -= drag;
    }

    const maxSpeed = VEHICLE_CONFIG.maxSpeedMs * (s.boosting ? 1.24 : isOffroad ? 0.65 : 1.0);
    s.speed = THREE.MathUtils.clamp(
      s.speed + accel * dt,
      VEHICLE_CONFIG.maxReverseMs,
      maxSpeed,
    );

    if (input.throttle < 0.01 && input.brake < 0.01 && Math.abs(s.speed) < 0.14) {
      s.speed = 0;
    }

    s.acceleration = (s.speed - prevSpeed) / Math.max(dt, 1e-4);

    // 3. Speed-sensitive steering
    const absSpeed = Math.abs(s.speed);
    const speedFactor = THREE.MathUtils.clamp(1.0 - absSpeed / 74, 0.28, 1.0);
    const driftSteerBonus = input.drift && absSpeed > 5 ? 1.28 : 1.0;
    const targetSteer = input.steer * VEHICLE_CONFIG.maxSteerAngle * speedFactor * driftSteerBonus;
    const steerLambda =
      Math.abs(input.steer) > 0.02 ? VEHICLE_CONFIG.steerSpeed : VEHICLE_CONFIG.steerReturnSpeed;
    s.steerAngle = THREE.MathUtils.damp(s.steerAngle, targetSteer, steerLambda, dt);

    // 4. Drift slip angle calculation
    const driftingNow = input.drift && absSpeed > 6.0 && Math.abs(s.steerAngle) > 0.05;
    const targetSlip = driftingNow
      ? THREE.MathUtils.clamp(input.steer * 0.34 * Math.min(1, absSpeed / 18), -0.36, 0.36)
      : 0;
    s.driftSlip = THREE.MathUtils.damp(s.driftSlip, targetSlip, driftingNow ? 6.5 : 8.0, dt);

    // 5. Yaw update (drift kicks rear out so yaw rate increases cleanly)
    if (absSpeed > 0.05) {
      const yawGain = driftingNow ? 1.48 : 1.0;
      const yawRate = (s.speed / VEHICLE_CONFIG.wheelbase) * Math.tan(s.steerAngle) * yawGain;
      s.travelHeading += yawRate * dt;
    }

    // Visual heading leads travel direction by the drift slip angle
    s.heading = s.travelHeading + s.driftSlip;

    // 6. Planar integration along travelHeading
    const forwardX = Math.sin(s.travelHeading);
    const forwardZ = Math.cos(s.travelHeading);
    s.x += forwardX * s.speed * dt;
    s.z += forwardZ * s.speed * dt;

    // 7. Resolve collisions with buildings + moving traffic
    const impact = this.resolveCollisions(getCollidersNear);
    s.collided = impact > 0.01;
    s.impactStrength = impact;

    // 8. Ground height following
    const targetGroundY = getGroundHeight(s.x, s.z);
    s.y = THREE.MathUtils.damp(s.y, targetGroundY, 16, dt);

    // 9. Skid intensity (for smoke, skid marks, and tire screech audio)
    const hardBrakeSkid = input.brake > 0.6 && s.speed > 11 ? 0.65 : 0;
    const driftSkid = driftingNow
      ? THREE.MathUtils.clamp(0.45 + Math.abs(s.driftSlip) * 1.9, 0, 1)
      : input.drift && absSpeed > 5
        ? 0.52
        : 0;
    s.skidIntensity = THREE.MathUtils.damp(
      s.skidIntensity,
      Math.max(hardBrakeSkid, driftSkid),
      12,
      dt,
    );

    // 10. Lean angle into corner (slightly deeper when drifting)
    const turnIntensity = THREE.MathUtils.clamp(absSpeed / 14, 0, 1);
    const driftLeanMul = driftingNow ? 1.18 : 1.0;
    const targetLean =
      s.steerAngle * 1.48 * turnIntensity * driftLeanMul * (s.speed >= -0.2 ? 1 : -0.4);
    s.leanAngle = THREE.MathUtils.damp(
      s.leanAngle,
      THREE.MathUtils.clamp(targetLean, -VEHICLE_CONFIG.maxLeanAngle, VEHICLE_CONFIG.maxLeanAngle),
      VEHICLE_CONFIG.leanDamping,
      dt,
    );

    // 11. Wheelie spring dynamics (manual wheelie key or strong low-gear boost launch)
    const wantsWheelie =
      (input.wheelie && s.speed > 4.5 && !input.brake && !input.drift) ||
      (s.boosting && s.speed > 4 && s.speed < 24 && input.throttle > 0.5);
    const targetWheelie = wantsWheelie
      ? input.wheelie
        ? THREE.MathUtils.clamp(0.32 + (s.speed / 35) * 0.14, 0.28, 0.48)
        : 0.22
      : 0;

    // Second-order spring gives natural lift & soft fork rebound on landing
    const stiffness = wantsWheelie ? 22 : 34;
    const damping = wantsWheelie ? 6.5 : 8.2;
    const springAcc = (targetWheelie - s.wheelieAngle) * stiffness - this.wheelieVel * damping;
    this.wheelieVel += springAcc * dt;
    s.wheelieAngle = Math.max(0, Math.min(0.54, s.wheelieAngle + this.wheelieVel * dt));

    // Suspension squat/dive combined with negative X nose-up wheelie pitch
    const suspTarget = THREE.MathUtils.clamp(
      -s.acceleration * 0.0036,
      -VEHICLE_CONFIG.pitchSquatMax,
      -VEHICLE_CONFIG.pitchDiveMax,
    );
    const combinedPitch = suspTarget - s.wheelieAngle;
    s.pitchAngle = THREE.MathUtils.damp(s.pitchAngle, combinedPitch, 14, dt);

    // 12. Wheel rotation synced to ground speed
    s.wheelSpin += (s.speed / VEHICLE_CONFIG.wheelRadius) * dt;

    // 13. Simulated gearbox readout
    const speedKmh = absSpeed * 3.6;
    if (s.speed < -0.2) {
      s.gear = 0;
      s.rpmNormalized = THREE.MathUtils.clamp(0.18 + speedKmh / 28, 0.14, 0.72);
    } else if (speedKmh < 34) {
      s.gear = 1;
      s.rpmNormalized = THREE.MathUtils.clamp(0.14 + (speedKmh / 34) * 0.8, 0.14, 0.98);
    } else if (speedKmh < 68) {
      s.gear = 2;
      s.rpmNormalized = THREE.MathUtils.clamp(0.35 + ((speedKmh - 34) / 34) * 0.6, 0.3, 0.98);
    } else if (speedKmh < 104) {
      s.gear = 3;
      s.rpmNormalized = THREE.MathUtils.clamp(0.4 + ((speedKmh - 68) / 36) * 0.56, 0.35, 0.98);
    } else if (speedKmh < 138) {
      s.gear = 4;
      s.rpmNormalized = THREE.MathUtils.clamp(0.44 + ((speedKmh - 104) / 34) * 0.52, 0.38, 0.98);
    } else if (speedKmh < 172) {
      s.gear = 5;
      s.rpmNormalized = THREE.MathUtils.clamp(0.48 + ((speedKmh - 138) / 34) * 0.48, 0.42, 0.98);
    } else {
      s.gear = 6;
      s.rpmNormalized = THREE.MathUtils.clamp(0.55 + ((speedKmh - 172) / 55) * 0.44, 0.48, 1.0);
    }
  }

  private resolveCollisions(
    getCollidersNear: (x: number, z: number, radius: number, out: WorldCollider[]) => WorldCollider[],
  ): number {
    const s = this.state;
    const r = VEHICLE_CONFIG.collisionRadius;
    const colliders = getCollidersNear(s.x, s.z, 5.5, this.colliderScratch);
    let maxImpact = 0;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const closestX = Math.max(c.minX, Math.min(s.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(s.z, c.maxZ));
      const dx = s.x - closestX;
      const dz = s.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        const prevSpeed = Math.abs(s.speed);
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = r - dist;
          s.x += nx * overlap;
          s.z += nz * overlap;

          const fx = Math.sin(s.travelHeading);
          const fz = Math.cos(s.travelHeading);
          const headOn = Math.abs(fx * nx + fz * nz);
          s.speed *= 1 - Math.min(0.86, headOn * 0.72 + 0.08);
          maxImpact = Math.max(maxImpact, Math.min(1, (prevSpeed / 22) * (0.4 + headOn * 0.6)));
        } else {
          const penLeft = Math.abs(s.x - c.minX);
          const penRight = Math.abs(c.maxX - s.x);
          const penTop = Math.abs(s.z - c.minZ);
          const penBot = Math.abs(c.maxZ - s.z);
          const m = Math.min(penLeft, penRight, penTop, penBot);
          if (m === penLeft) s.x = c.minX - r;
          else if (m === penRight) s.x = c.maxX + r;
          else if (m === penTop) s.z = c.minZ - r;
          else s.z = c.maxZ + r;
          s.speed *= 0.2;
          maxImpact = Math.max(maxImpact, Math.min(1, prevSpeed / 16));
        }
      }
    }

    return maxImpact;
  }
}
