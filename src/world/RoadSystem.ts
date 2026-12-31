import {WORLD_CONFIG} from '../config/GameConfig';

export type SurfaceType = 'road' | 'sidewalk' | 'grass';

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export class RoadSystem {
  public readonly chunkSize = WORLD_CONFIG.chunkSize;
  public readonly halfChunk = WORLD_CONFIG.chunkSize / 2;
  public readonly roadWidth = WORLD_CONFIG.roadWidth;
  public readonly halfRoad = WORLD_CONFIG.roadWidth / 2;
  public readonly sidewalkWidth = WORLD_CONFIG.sidewalkWidth;
  public readonly sidewalkHeight = WORLD_CONFIG.sidewalkHeight;

  /**
   * Returns world coordinate snapped into local chunk coordinates [-halfChunk, +halfChunk].
   */
  public worldToLocal(value: number): number {
    const mod = ((value + this.halfChunk) % this.chunkSize + this.chunkSize) % this.chunkSize;
    return mod - this.halfChunk;
  }

  public isOnRoad(x: number, z: number): boolean {
    const lx = Math.abs(this.worldToLocal(x));
    const lz = Math.abs(this.worldToLocal(z));
    return lx <= this.halfRoad || lz <= this.halfRoad;
  }

  public isOnSidewalk(x: number, z: number): boolean {
    const lx = Math.abs(this.worldToLocal(x));
    const lz = Math.abs(this.worldToLocal(z));
    const outer = this.halfRoad + this.sidewalkWidth;
    if (lx <= this.halfRoad || lz <= this.halfRoad) return false;
    return lx <= outer || lz <= outer;
  }

  public getSurfaceType(x: number, z: number): SurfaceType {
    if (this.isOnRoad(x, z)) return 'road';
    if (this.isOnSidewalk(x, z)) return 'sidewalk';
    return 'grass';
  }

  public getGroundHeightAt(x: number, z: number): number {
    if (this.isOnRoad(x, z)) return WORLD_CONFIG.roadSurfaceY;
    if (this.isOnSidewalk(x, z)) return this.sidewalkHeight;
    return 0.04;
  }

  public getChunkCoords(x: number, z: number): {cx: number; cz: number} {
    return {
      cx: Math.floor((x + this.halfChunk) / this.chunkSize),
      cz: Math.floor((z + this.halfChunk) / this.chunkSize),
    };
  }
}
