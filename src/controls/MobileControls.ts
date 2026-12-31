export type TouchControlKey = 'throttle' | 'brake' | 'left' | 'right' | 'drift' | 'boost' | 'wheelie';

/**
 * Multi-touch safe control state manager. Tracks active pointer IDs per control
 * so simultaneous steering + throttle + drift/boost works cleanly on Android/iOS.
 */
export class MobileControls {
  private readonly activePointers: Record<TouchControlKey, Set<number>> = {
    throttle: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set(),
    drift: new Set(),
    boost: new Set(),
    wheelie: new Set(),
  };

  public press(key: TouchControlKey, pointerId: number): void {
    this.activePointers[key].add(pointerId);
  }

  public release(key: TouchControlKey, pointerId: number): void {
    this.activePointers[key].delete(pointerId);
  }

  public releasePointerEverywhere(pointerId: number): void {
    (Object.keys(this.activePointers) as TouchControlKey[]).forEach((k) => {
      this.activePointers[k].delete(pointerId);
    });
  }

  public clear(): void {
    (Object.keys(this.activePointers) as TouchControlKey[]).forEach((k) => {
      this.activePointers[k].clear();
    });
  }

  public getThrottle(): number {
    return this.activePointers.throttle.size > 0 ? 1 : 0;
  }

  public getBrake(): number {
    return this.activePointers.brake.size > 0 ? 1 : 0;
  }

  public getSteer(): number {
    const left = this.activePointers.left.size > 0 ? 1 : 0;
    const right = this.activePointers.right.size > 0 ? 1 : 0;
    return left - right;
  }

  public getDrift(): boolean {
    return this.activePointers.drift.size > 0;
  }

  public getBoost(): boolean {
    return this.activePointers.boost.size > 0;
  }

  public getWheelie(): boolean {
    return this.activePointers.wheelie.size > 0;
  }

  public static isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  }
}
