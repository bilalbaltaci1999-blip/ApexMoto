import type {VehicleInput} from '../vehicle/MotorcyclePhysics';
import {KeyboardControls, type KeyboardActions} from './KeyboardControls';
import {MobileControls, type TouchControlKey} from './MobileControls';

export class InputManager {
  public readonly keyboard: KeyboardControls;
  public readonly mobile: MobileControls;
  private readonly output: VehicleInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    drift: false,
    boost: false,
    wheelie: false,
  };

  constructor(actions: KeyboardActions = {}) {
    this.keyboard = new KeyboardControls(actions);
    this.mobile = new MobileControls();
  }

  public setTouchControl(key: TouchControlKey, pressed: boolean, pointerId: number): void {
    if (pressed) {
      this.mobile.press(key, pointerId);
    } else {
      this.mobile.release(key, pointerId);
    }
  }

  public releaseAllInputs(): void {
    this.keyboard.clear();
    this.mobile.clear();
  }

  public readInput(): VehicleInput {
    let throttle = Math.max(this.keyboard.getThrottle(), this.mobile.getThrottle());
    let brake = Math.max(this.keyboard.getBrake(), this.mobile.getBrake());
    let steer = this.keyboard.getSteer() + this.mobile.getSteer();
    let drift = this.keyboard.getDrift() || this.mobile.getDrift();
    let boost = this.keyboard.getBoost() || this.mobile.getBoost();
    let wheelie = this.keyboard.getWheelie() || this.mobile.getWheelie();

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      const pad = pads?.[0];
      if (pad && pad.connected) {
        const rt = pad.buttons[7]?.value ?? 0;
        const lt = pad.buttons[6]?.value ?? 0;
        const axisX = pad.axes[0] ?? 0;
        if (rt > 0.08) throttle = Math.max(throttle, rt);
        if (lt > 0.08) brake = Math.max(brake, lt);
        if (Math.abs(axisX) > 0.14) steer += -axisX;
        if (pad.buttons[0]?.pressed) drift = true; // A / Cross
        if (pad.buttons[1]?.pressed) boost = true; // B / Circle
        if (pad.buttons[3]?.pressed) wheelie = true; // Y / Triangle
      }
    }

    this.output.throttle = Math.min(1, Math.max(0, throttle));
    this.output.brake = Math.min(1, Math.max(0, brake));
    this.output.steer = Math.min(1, Math.max(-1, steer));
    this.output.drift = drift;
    this.output.boost = boost;
    this.output.wheelie = wheelie;
    return this.output;
  }

  public dispose(): void {
    this.keyboard.dispose();
    this.mobile.clear();
  }
}
