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
  shiftPop: number; // 0..1 exhaust flame/bark pulse on quickshifter shift
  exhaustPop: number; // 0..1 combined backfire pop (shift + decel crackle + boost boom)
  frontSuspComp: number; // 0..0.095 m front USD fork compression
  rearSuspComp: number; // 0..0.085 m rear monoshock compression
  surfaceType: SurfaceType;
}

const GEAR_MAX_KMH = [0, 38, 74, 110, 144, 176, 232] as const;
const GEAR_TORQUE_MUL = [0.85, 1.32, 1.15, 1.02, 0.92, 0.84, 0.76] as const;
const GEAR_MIN_KMH = [0, 0, 22, 48, 76, 106, 136] as const;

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
  private steerInputFiltered = 0;
  private shiftTimer = 0;
  private shiftCooldown = 0;
  private lastThrottle = 0;
  private decelPopCooldown = 0;
  private wasBoosting = false;
  private bumpPhase = 0;
  private frontSuspVel = 0;
  private rearSuspVel = 0;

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
      shiftPop: 0,
      exhaustPop: 0,
      frontSuspComp: 0.012,
      rearSuspComp: 0.012,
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
    this.steerInputFiltered = 0;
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
    this.state.shiftPop = 0;
    this.state.exhaustPop = 0;
    this.state.frontSuspComp = 0.012;
    this.state.rearSuspComp = 0.012;
    this.frontSuspVel = 0;
    this.rearSuspVel = 0;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.lastThrottle = 0;
    this.decelPopCooldown = 0;
    this.wasBoosting = false;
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
      s.boostFuel = Math.max(0, s.boostFuel - dt * 0.25);
    } else {
      const regenRate = Math.abs(s.driftSlip) > 0.06 ? 0.26 : 0.12;
      s.boostFuel = Math.min(1, s.boostFuel + dt * regenRate);
    }

    // 2. Longitudinal acceleration with progressive torque taper, ABS braking & drag
    let accel = 0;
    s.braking = false;
    const maxSpeed = VEHICLE_CONFIG.maxSpeedMs * (s.boosting ? 1.24 : isOffroad ? 0.66 : 1.0);

    // Advance quickshifter & exhaust backfire pop timers
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    this.decelPopCooldown = Math.max(0, this.decelPopCooldown - dt);
    s.shiftPop = Math.max(0, s.shiftPop - dt * 5.2);
    s.exhaustPop = Math.max(0, s.exhaustPop - dt * 4.8);

    // Boost ignition boom
    if (canBoost && !this.wasBoosting) {
      s.exhaustPop = Math.max(s.exhaustPop, 0.96);
    }
    this.wasBoosting = canBoost;

    // Deceleration / throttle-chop overrun exhaust crackle bangs
    const choppedThrottle = this.lastThrottle > 0.42 && input.throttle < 0.12 && s.rpmNormalized > 0.46;
    if (choppedThrottle && this.decelPopCooldown <= 0) {
      s.exhaustPop = Math.max(s.exhaustPop, 0.68 + s.rpmNormalized * 0.28);
      this.decelPopCooldown = 0.16 + Math.random() * 0.18;
    } else if (
      input.throttle < 0.08 &&
      s.rpmNormalized > 0.5 &&
      this.decelPopCooldown <= 0 &&
      Math.random() < dt * 3.4
    ) {
      s.exhaustPop = Math.max(s.exhaustPop, 0.52 + Math.random() * 0.34);
      this.decelPopCooldown = 0.22 + Math.random() * 0.28;
    }
    this.lastThrottle = input.throttle;

    if (input.throttle > 0.01) {
      const gearMul = GEAR_TORQUE_MUL[Math.max(0, Math.min(6, s.gear))] ?? 1.0;
      const shiftCut = this.shiftTimer > 0 ? 0.18 : 1.0;
      const speedNorm = THREE.MathUtils.clamp(Math.abs(s.speed) / Math.max(maxSpeed, 1), 0, 1);
      const torqueCurve = (1.06 - speedNorm * 0.24) * gearMul * shiftCut;
      const boostMul = s.boosting ? 1.48 : 1.0;
      accel +=
        VEHICLE_CONFIG.acceleration *
        input.throttle *
        torqueCurve *
        boostMul *
        (isOffroad ? 0.78 : 1.0);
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
      accel -= 6.8 * gripFactor;
      s.braking = true;
    }

    // Gentle natural engine braking when coasting off-throttle
    const engineBrake =
      input.throttle < 0.05 && input.brake < 0.05 && Math.abs(s.speed) > 0.5
        ? Math.sign(s.speed) * 1.4
        : 0;

    const drag =
      engineBrake +
      VEHICLE_CONFIG.rollingDrag * (isOffroad ? 2.4 : 1.0) * Math.sign(s.speed) +
      VEHICLE_CONFIG.aeroDrag * s.speed * Math.abs(s.speed);
    if (Math.abs(s.speed) > 0.01 || Math.abs(accel) > 0.01) {
      accel -= drag;
    }

    s.speed = THREE.MathUtils.clamp(
      s.speed + accel * dt,
      VEHICLE_CONFIG.maxReverseMs,
      maxSpeed,
    );

    if (input.throttle < 0.01 && input.brake < 0.01 && Math.abs(s.speed) < 0.14) {
      s.speed = 0;
    }

    s.acceleration = (s.speed - prevSpeed) / Math.max(dt, 1e-4);

    // 3. Crisp, responsive steering filter (instant turn-in, snappy reversal & self-centering)
    const reversingDirection =
      Math.abs(input.steer) > 0.05 &&
      Math.sign(input.steer) !== Math.sign(this.steerInputFiltered) &&
      Math.abs(this.steerInputFiltered) > 0.06;
    const filterLambda =
      Math.abs(input.steer) > 0.02
        ? reversingDirection
          ? 16.0
          : VEHICLE_CONFIG.steerSpeed
        : VEHICLE_CONFIG.steerReturnSpeed;
    this.steerInputFiltered = THREE.MathUtils.damp(
      this.steerInputFiltered,
      input.steer,
      filterLambda,
      dt,
    );

    // Nearly linear response so quick taps register cleanly and held turns feel effortless
    const steerCurved =
      Math.sign(this.steerInputFiltered) * Math.pow(Math.abs(this.steerInputFiltered), 1.12);

    const absSpeed = Math.abs(s.speed);
    const visualSteerScale = THREE.MathUtils.clamp(1.0 - absSpeed / 75, 0.36, 1.0);
    const targetSteer = steerCurved * VEHICLE_CONFIG.maxSteerAngle * visualSteerScale;
    s.steerAngle = THREE.MathUtils.damp(s.steerAngle, targetSteer, 16.0, dt);

    // 4. Lean angle driven smoothly by progressive steer input
    const turnIntensity = THREE.MathUtils.clamp(absSpeed / 6.5, 0, 1);
    const driftingNow = input.drift && absSpeed > 5.0 && Math.abs(steerCurved) > 0.06;
    const maxAllowedLean = driftingNow
      ? Math.min(0.7, VEHICLE_CONFIG.maxLeanAngle + 0.06)
      : VEHICLE_CONFIG.maxLeanAngle;
    const targetLean =
      steerCurved * maxAllowedLean * turnIntensity * (s.speed >= -0.2 ? 1 : -0.45);
    s.leanAngle = THREE.MathUtils.damp(
      s.leanAngle,
      THREE.MathUtils.clamp(targetLean, -maxAllowedLean, maxAllowedLean),
      VEHICLE_CONFIG.leanDamping,
      dt,
    );

    // 5. Controlled drift rear slip (easy to initiate, hold, and exit)
    const targetSlip = driftingNow
      ? THREE.MathUtils.clamp(steerCurved * 0.32 * Math.min(1, absSpeed / 14), -0.34, 0.34)
      : 0;
    s.driftSlip = THREE.MathUtils.damp(s.driftSlip, targetSlip, driftingNow ? 7.5 : 11.5, dt);

    // 6. Balanced agile turn rate across ALL city speeds (fixes sluggish high-speed understeer!)
    if (absSpeed > 0.08) {
      const dirSign = Math.sign(s.speed);
      // Nimble low-speed maneuvering (U-turns & traffic filtering)
      const lowSpeedFactor = THREE.MathUtils.clamp(absSpeed / 7.5, 0, 1);
      // Smoothly tapers from 2.25 rad/s at city speeds down to 1.25 rad/s at top speed
      const speedRatio = THREE.MathUtils.clamp((absSpeed - 12) / 42, 0, 1);
      const maxTurnRate = THREE.MathUtils.lerp(2.25, 1.25, speedRatio);
      const driftBoost = driftingNow ? 1.38 : 1.0;
      const surfaceGrip = isOffroad ? 0.85 : 1.0;
      const yawRate = dirSign * steerCurved * maxTurnRate * lowSpeedFactor * driftBoost * surfaceGrip;
      s.travelHeading += yawRate * dt;
    }

    // Visual heading leads travel direction subtly during drift
    s.heading = s.travelHeading + s.driftSlip;

    // 7. Planar integration along travelHeading
    const forwardX = Math.sin(s.travelHeading);
    const forwardZ = Math.cos(s.travelHeading);
    s.x += forwardX * s.speed * dt;
    s.z += forwardZ * s.speed * dt;

    // 8. Resolve collisions with buildings + moving traffic
    const impact = this.resolveCollisions(getCollidersNear);
    s.collided = impact > 0.01;
    s.impactStrength = impact;

    // 9. Ground height following
    const targetGroundY = getGroundHeight(s.x, s.z);
    s.y = THREE.MathUtils.damp(s.y, targetGroundY, 16, dt);

    // 10. Skid intensity (for smoke, skid marks, and tire screech audio)
    const hardBrakeSkid = input.brake > 0.6 && s.speed > 11 ? 0.65 : 0;
    const driftSkid = driftingNow
      ? THREE.MathUtils.clamp(0.42 + Math.abs(s.driftSlip) * 1.9, 0, 1)
      : input.drift && absSpeed > 5
        ? 0.48
        : 0;
    s.skidIntensity = THREE.MathUtils.damp(
      s.skidIntensity,
      Math.max(hardBrakeSkid, driftSkid),
      12,
      dt,
    );

    // 11. Wheelie & physical front/rear suspension spring-damper compression
    const wantsWheelie =
      (input.wheelie && s.speed > 4.5 && !input.brake && !input.drift) ||
      (s.boosting && s.speed > 4 && s.speed < 22 && input.throttle > 0.5);
    const targetWheelie = wantsWheelie
      ? input.wheelie
        ? THREE.MathUtils.clamp(0.3 + (s.speed / 36) * 0.14, 0.26, 0.46)
        : 0.18
      : 0;

    const prevWheelie = s.wheelieAngle;
    const stiffness = wantsWheelie ? 22 : 34;
    const damping = wantsWheelie ? 6.8 : 8.5;
    const springAcc = (targetWheelie - s.wheelieAngle) * stiffness - this.wheelieVel * damping;
    this.wheelieVel += springAcc * dt;
    s.wheelieAngle = Math.max(0, Math.min(0.52, s.wheelieAngle + this.wheelieVel * dt));

    // Wheelie touchdown bump compresses front forks sharply
    const landedHard = prevWheelie > 0.04 && s.wheelieAngle <= 0.015;
    if (landedHard) {
      this.frontSuspVel += 0.9;
    }

    // Subtle speed-scaled road texture ripple (stronger on sidewalk/grass)
    this.bumpPhase += dt * (4 + absSpeed * 1.45);
    const surfaceRipple = isOffroad ? 0.028 : s.surfaceType === 'sidewalk' ? 0.014 : 0.004;
    const frontBump = Math.sin(this.bumpPhase) * surfaceRipple * Math.min(1, absSpeed / 12);
    const rearBump = Math.sin(this.bumpPhase - 1.3) * surfaceRipple * Math.min(1, absSpeed / 12);

    // Braking dives front fork down; accelerating squats rear monoshock down
    const targetFrontComp = THREE.MathUtils.clamp(
      0.012 + Math.max(0, -s.acceleration) * 0.0036 - Math.max(0, s.acceleration) * 0.001 + frontBump - s.wheelieAngle * 0.06,
      0,
      0.095,
    );
    const targetRearComp = THREE.MathUtils.clamp(
      0.012 + Math.max(0, s.acceleration) * 0.0038 + s.wheelieAngle * 0.055 + rearBump - Math.max(0, -s.acceleration) * 0.0012,
      0,
      0.085,
    );

    const fAcc = (targetFrontComp - s.frontSuspComp) * 85 - this.frontSuspVel * 11;
    this.frontSuspVel += fAcc * dt;
    s.frontSuspComp = THREE.MathUtils.clamp(s.frontSuspComp + this.frontSuspVel * dt, 0, 0.098);

    const rAcc = (targetRearComp - s.rearSuspComp) * 78 - this.rearSuspVel * 10.5;
    this.rearSuspVel += rAcc * dt;
    s.rearSuspComp = THREE.MathUtils.clamp(s.rearSuspComp + this.rearSuspVel * dt, 0, 0.088);

    const suspTarget = THREE.MathUtils.clamp(
      (s.rearSuspComp - s.frontSuspComp) * 1.35 - s.acceleration * 0.0022,
      -VEHICLE_CONFIG.pitchSquatMax,
      -VEHICLE_CONFIG.pitchDiveMax,
    );
    const combinedPitch = suspTarget - s.wheelieAngle;
    s.pitchAngle = THREE.MathUtils.damp(s.pitchAngle, combinedPitch, 14, dt);

    // 12. Wheel rotation synced to ground speed
    s.wheelSpin += (s.speed / VEHICLE_CONFIG.wheelRadius) * dt;

    // 13. Realistic 6-speed gearbox with hysteresis, powerband drop & quickshifter pop
    const speedKmh = absSpeed * 3.6;
    if (s.speed < -0.2) {
      s.gear = 0;
      s.rpmNormalized = THREE.MathUtils.clamp(0.18 + speedKmh / 26, 0.14, 0.78);
    } else {
      if (s.gear < 1) s.gear = 1;
      const g = s.gear;
      const maxKmh = GEAR_MAX_KMH[g];
      const minKmh = GEAR_MIN_KMH[g];
      const rawRpm = THREE.MathUtils.clamp(
        0.16 + ((speedKmh - minKmh) / Math.max(12, maxKmh - minKmh)) * 0.84,
        0.14,
        1.0,
      );

      // Upshift smoothly near redline with quickshifter ignition cut & exhaust pop
      if (
        this.shiftCooldown <= 0 &&
        g < 6 &&
        rawRpm >= 0.94 &&
        input.throttle > 0.2 &&
        speedKmh > maxKmh * 0.91
      ) {
        s.gear = g + 1;
        this.shiftTimer = 0.105;
        this.shiftCooldown = 0.24;
        s.shiftPop = 1.0;
        s.exhaustPop = 1.0;
        s.acceleration *= 0.25;
      } else if (
        this.shiftCooldown <= 0 &&
        g > 1 &&
        (rawRpm <= 0.36 || speedKmh < minKmh + 4)
      ) {
        s.gear = g - 1;
        this.shiftTimer = 0.085;
        this.shiftCooldown = 0.2;
        s.shiftPop = 0.78;
        s.exhaustPop = Math.max(s.exhaustPop, 0.88);
      }

      const ng = s.gear;
      const targetRpm = THREE.MathUtils.clamp(
        0.15 +
          ((speedKmh - GEAR_MIN_KMH[ng]) / Math.max(12, GEAR_MAX_KMH[ng] - GEAR_MIN_KMH[ng])) * 0.85,
        0.14,
        1.0,
      );
      s.rpmNormalized = THREE.MathUtils.damp(
        s.rpmNormalized,
        targetRpm,
        this.shiftTimer > 0 ? 18 : 11,
        dt,
      );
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
