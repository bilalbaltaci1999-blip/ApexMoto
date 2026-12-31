export interface KeyboardActions {
  onToggleCamera?: () => void;
  onTogglePause?: () => void;
  onReset?: () => void;
  onCycleTimeOfDay?: () => void;
  onToggleMute?: () => void;
  onUserInteract?: () => void;
}

export class KeyboardControls {
  private readonly pressed = new Set<string>();
  private readonly actions: KeyboardActions;
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private readonly handleKeyUp: (e: KeyboardEvent) => void;
  private readonly handleBlur: () => void;

  constructor(actions: KeyboardActions = {}) {
    this.actions = actions;

    this.handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      this.actions.onUserInteract?.();

      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (!e.repeat) {
        if (code === 'KeyC') {
          this.actions.onToggleCamera?.();
        } else if (code === 'KeyP' || code === 'Escape') {
          this.actions.onTogglePause?.();
        } else if (code === 'KeyR') {
          this.actions.onReset?.();
        } else if (code === 'KeyT') {
          this.actions.onCycleTimeOfDay?.();
        } else if (code === 'KeyM') {
          this.actions.onToggleMute?.();
        }
      }

      this.pressed.add(code);
    };

    this.handleKeyUp = (e: KeyboardEvent) => {
      this.pressed.delete(e.code);
    };

    this.handleBlur = () => {
      this.pressed.clear();
    };

    window.addEventListener('keydown', this.handleKeyDown, {passive: false});
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public getThrottle(): number {
    return this.pressed.has('KeyW') || this.pressed.has('ArrowUp') ? 1 : 0;
  }

  public getBrake(): number {
    return this.pressed.has('KeyS') || this.pressed.has('ArrowDown') ? 1 : 0;
  }

  public getSteer(): number {
    const left = this.pressed.has('KeyA') || this.pressed.has('ArrowLeft') ? 1 : 0;
    const right = this.pressed.has('KeyD') || this.pressed.has('ArrowRight') ? 1 : 0;
    return left - right;
  }

  public getDrift(): boolean {
    return this.pressed.has('Space');
  }

  public getBoost(): boolean {
    return this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight');
  }

  public getWheelie(): boolean {
    return this.pressed.has('KeyQ') || this.pressed.has('KeyE');
  }

  public clear(): void {
    this.pressed.clear();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.pressed.clear();
  }
}
