import * as THREE from 'three';
import type {QualityPreset} from '../config/GameConfig';
import {QUALITY_PRESETS} from '../config/GameConfig';
import type {AssetManager} from '../core/AssetManager';
import {RoadSystem, type WorldCollider} from './RoadSystem';
import {Terrain} from './Terrain';
import {WorldChunk} from './WorldChunk';

export class WorldManager {
  public readonly roadSystem: RoadSystem;
  public readonly terrain: Terrain;
  private readonly scene: THREE.Scene;
  private readonly assetManager: AssetManager;
  private readonly chunks = new Map<string, WorldChunk>();
  private readonly worldGroup: THREE.Group;
  private activeRadius: number;
  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;

  constructor(scene: THREE.Scene, assetManager: AssetManager, quality: QualityPreset) {
    this.scene = scene;
    this.assetManager = assetManager;
    this.roadSystem = new RoadSystem();
    this.terrain = new Terrain(assetManager);
    this.activeRadius = QUALITY_PRESETS[quality].activeChunkRadius;

    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'WorldManagerRoot';
    this.scene.add(this.terrain.group);
    this.scene.add(this.worldGroup);
  }

  public initAround(x: number, z: number, onProgress?: (ratio: number) => void): void {
    this.terrain.updateCenter(x, z);
    const {cx, cz} = this.roadSystem.getChunkCoords(x, z);
    this.lastCenterCx = cx;
    this.lastCenterCz = cz;

    const total = (this.activeRadius * 2 + 1) ** 2;
    let loaded = 0;

    for (let dx = -this.activeRadius; dx <= this.activeRadius; dx++) {
      for (let dz = -this.activeRadius; dz <= this.activeRadius; dz++) {
        this.ensureChunk(cx + dx, cz + dz);
        loaded += 1;
        onProgress?.(loaded / total);
      }
    }
  }

  public update(playerX: number, playerZ: number): void {
    this.terrain.updateCenter(playerX, playerZ);
    const {cx, cz} = this.roadSystem.getChunkCoords(playerX, playerZ);
    if (cx === this.lastCenterCx && cz === this.lastCenterCz) return;

    this.lastCenterCx = cx;
    this.lastCenterCz = cz;

    const needed = new Set<string>();
    for (let dx = -this.activeRadius; dx <= this.activeRadius; dx++) {
      for (let dz = -this.activeRadius; dz <= this.activeRadius; dz++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        const key = `${ncx},${ncz}`;
        needed.add(key);
        this.ensureChunk(ncx, ncz);
      }
    }

    // Unload chunks beyond active streaming radius
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.worldGroup.remove(chunk.group);
        chunk.dispose();
        this.chunks.delete(key);
      }
    }
  }

  private ensureChunk(cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    if (this.chunks.has(key)) return;
    const chunk = new WorldChunk(cx, cz, this.roadSystem, this.assetManager);
    this.chunks.set(key, chunk);
    this.worldGroup.add(chunk.group);
  }

  public applyQuality(quality: QualityPreset, playerX: number, playerZ: number): void {
    const nextRadius = QUALITY_PRESETS[quality].activeChunkRadius;
    if (nextRadius === this.activeRadius) return;
    this.activeRadius = nextRadius;
    this.lastCenterCx = Number.NaN;
    this.lastCenterCz = Number.NaN;
    this.update(playerX, playerZ);
  }

  public getActiveChunkCount(): number {
    return this.chunks.size;
  }

  public getGroundHeightAt(x: number, z: number): number {
    return this.roadSystem.getGroundHeightAt(x, z);
  }

  public getCollidersNear(x: number, z: number, radius: number, out: WorldCollider[]): WorldCollider[] {
    out.length = 0;
    const minX = x - radius;
    const maxX = x + radius;
    const minZ = z - radius;
    const maxZ = z + radius;

    for (const chunk of this.chunks.values()) {
      const list = chunk.colliders;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ) {
          out.push(c);
        }
      }
    }
    return out;
  }

  /**
   * Checks the line segment from target to desired camera position against nearby building AABBs.
   * Returns a safe camera position pulled in front of the nearest wall hit so the camera never clips inside buildings.
   */
  public resolveCameraCollision(
    target: THREE.Vector3,
    desired: THREE.Vector3,
    padding: number,
    out: THREE.Vector3,
    colliderScratch: WorldCollider[],
  ): THREE.Vector3 {
    out.copy(desired);

    const midX = (target.x + desired.x) * 0.5;
    const midZ = (target.z + desired.z) * 0.5;
    const dx = desired.x - target.x;
    const dy = desired.y - target.y;
    const dz = desired.z - target.z;
    const dist = Math.hypot(dx, dz) + 2;

    const colliders = this.getCollidersNear(midX, midZ, dist * 0.65 + 4, colliderScratch);
    let closestT = 1.0;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const minX = c.minX - padding;
      const maxX = c.maxX + padding;
      const minZ = c.minZ - padding;
      const maxZ = c.maxZ + padding;
      const minY = 0;
      const maxY = c.height + padding;

      // Slab intersection for ray segment t in [0, 1]
      let tMin = 0;
      let tMax = closestT;

      if (Math.abs(dx) < 1e-6) {
        if (target.x < minX || target.x > maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (minX - target.x) * inv;
        let t2 = (maxX - target.x) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (target.z < minZ || target.z > maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (minZ - target.z) * inv;
        let t2 = (maxZ - target.z) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (target.y < minY || target.y > maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (minY - target.y) * inv;
        let t2 = (maxY - target.y) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin > 0 && tMin < closestT) {
        closestT = tMin;
      }
    }

    if (closestT < 1.0) {
      const safeT = Math.max(0.24, closestT * 0.94);
      out.set(target.x + dx * safeT, target.y + dy * safeT, target.z + dz * safeT);
    }

    return out;
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.worldGroup.remove(chunk.group);
      chunk.dispose();
    }
    this.chunks.clear();
    this.terrain.dispose();
    this.scene.remove(this.terrain.group);
    this.scene.remove(this.worldGroup);
  }
}
