import type * as THREE from 'three';

export interface PerformanceSnapshot {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export class PerformanceManager {
  private smoothedFrameMs = 16.67;
  private frameCounter = 0;
  private lastSampleTime = 0;
  private fps = 60;
  private lastRenderMs = 0;

  public recordFrame(rawDeltaSeconds: number, renderer: THREE.WebGLRenderer): void {
    const clampedMs = Math.min(Math.max(rawDeltaSeconds * 1000, 1), 250);
    this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + clampedMs * 0.1;
    this.lastRenderMs = clampedMs;
    this.frameCounter += 1;

    const now = performance.now();
    if (this.lastSampleTime === 0) {
      this.lastSampleTime = now;
      return;
    }

    const elapsed = now - this.lastSampleTime;
    if (elapsed >= 500) {
      this.fps = Math.round((this.frameCounter * 1000) / elapsed);
      this.frameCounter = 0;
      this.lastSampleTime = now;
    }

    // Touch info reference safely for stats queries
    void renderer.info.render.calls;
  }

  public getSnapshot(renderer: THREE.WebGLRenderer): PerformanceSnapshot {
    const info = renderer.info;
    return {
      fps: this.fps,
      frameTimeMs: Number(this.smoothedFrameMs.toFixed(1)),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  public getLastFrameMs(): number {
    return this.lastRenderMs;
  }

  public reset(): void {
    this.frameCounter = 0;
    this.lastSampleTime = 0;
    this.smoothedFrameMs = 16.67;
  }
}
