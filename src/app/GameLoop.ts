import type * as THREE from 'three';
import {LOOP_CONFIG} from '../config/GameConfig';

export interface GameLoopCallbacks {
  onFixedUpdate: (fixedDt: number) => void;
  onFrameUpdate: (dt: number) => void;
  onRender: () => void;
  onRecordPerf: (rawDt: number) => void;
  onVisibilityHidden?: () => void;
}

/**
 * Deterministic game loop with clamped delta time, fixed-step physics accumulator,
 * visibility handling, and fence-paced software WebGL rendering.
 */
export class GameLoop {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly callbacks: GameLoopCallbacks;
  private rafId = 0;
  private timeoutId = 0;
  private running = false;
  private paused = false;
  private lastTime = 0;
  private accumulator = 0;
  private readonly handleVisibilityChange: () => void;

  constructor(
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    callbacks: GameLoopCallbacks,
  ) {
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;
    this.callbacks = callbacks;

    this.handleVisibilityChange = () => {
      if (document.hidden) {
        this.accumulator = 0;
        this.lastTime = 0;
        this.callbacks.onVisibilityHidden?.();
      } else {
        this.lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.scheduleNextFrame();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTime = performance.now();
      this.accumulator = 0;
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = 0;
    }
  }

  private scheduleNextFrame(): void {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!this.running) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timeoutId = window.setTimeout(cb, 80);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
    } else {
      this.timeoutId = window.setTimeout(cb, 80);
    }
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;

    if (this.lastTime === 0) {
      this.lastTime = now;
    }

    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const clampedDt = Math.min(rawDt, LOOP_CONFIG.maxDelta);

    if (!this.paused && !document.hidden) {
      this.accumulator += clampedDt;
      let steps = 0;
      const fixedStep = LOOP_CONFIG.fixedTimeStep;

      while (this.accumulator >= fixedStep && steps < LOOP_CONFIG.maxSubSteps) {
        this.callbacks.onFixedUpdate(fixedStep);
        this.accumulator -= fixedStep;
        steps += 1;
      }

      if (steps >= LOOP_CONFIG.maxSubSteps) {
        this.accumulator = 0;
      }

      this.callbacks.onFrameUpdate(clampedDt);
    }

    this.callbacks.onRender();
    this.callbacks.onRecordPerf(rawDt);

    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(() => this.scheduleNextFrame());
    } else {
      this.scheduleNextFrame();
    }
  };

  public dispose(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}
