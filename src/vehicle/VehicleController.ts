import type {SurfaceType, WorldCollider} from '../world/RoadSystem';
import type {Motorcycle} from './Motorcycle';
import {MotorcyclePhysics, type PhysicsState, type VehicleInput} from './MotorcyclePhysics';

export class VehicleController {
  public readonly motorcycle: Motorcycle;
  public readonly physics: MotorcyclePhysics;

  constructor(motorcycle: Motorcycle) {
    this.motorcycle = motorcycle;
    this.physics = new MotorcyclePhysics();
    this.syncVisuals();
  }

  public get state(): PhysicsState {
    return this.physics.state;
  }

  public update(
    dt: number,
    input: VehicleInput,
    getGroundHeight: (x: number, z: number) => number,
    getSurfaceType: (x: number, z: number) => SurfaceType,
    getCollidersNear: (x: number, z: number, radius: number, out: WorldCollider[]) => WorldCollider[],
  ): void {
    this.physics.step(dt, input, getGroundHeight, getSurfaceType, getCollidersNear);
    this.syncVisuals();
  }

  public reset(): void {
    this.physics.reset();
    this.syncVisuals();
  }

  public syncVisuals(): void {
    const s = this.physics.state;
    this.motorcycle.syncVisualState({
      x: s.x,
      y: s.y,
      z: s.z,
      heading: s.heading,
      leanAngle: s.leanAngle,
      pitchAngle: s.pitchAngle,
      steerAngle: s.steerAngle,
      wheelSpin: s.wheelSpin,
      braking: s.braking,
      boosting: s.boosting,
      speedKmh: Math.abs(s.speed) * 3.6,
      gear: s.gear,
      rpmNormalized: s.rpmNormalized,
      boostFuel: s.boostFuel,
      shiftPop: s.shiftPop,
      exhaustPop: s.exhaustPop,
      frontSuspComp: s.frontSuspComp,
      rearSuspComp: s.rearSuspComp,
    });
  }
}
