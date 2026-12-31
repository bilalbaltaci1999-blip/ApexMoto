import * as THREE from 'three';
import {WORLD_CONFIG} from '../config/GameConfig';
import type {AssetManager} from '../core/AssetManager';

export class Terrain {
  public readonly group: THREE.Group;
  private readonly groundMesh: THREE.Mesh;
  private readonly hillsGroup: THREE.Group;
  private readonly disposables: Array<{dispose: () => void}> = [];

  constructor(assetManager: AssetManager) {
    this.group = new THREE.Group();
    this.group.name = 'TerrainRoot';

    const textures = assetManager.getProceduralTextures();

    // Expansive continuous base ground plane extending well past fog horizon
    const groundGeo = new THREE.PlaneGeometry(WORLD_CONFIG.terrainSize, WORLD_CONFIG.terrainSize);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = assetManager.getOrCreateMaterial(
      'terrain-ground',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.grass,
          color: 0x6f7f67,
          roughness: 0.96,
          metalness: 0.0,
        }),
    );

    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.groundMesh.position.y = -0.02;
    this.group.add(this.groundMesh);
    this.disposables.push(groundGeo);

    // Distant perimeter mountain/hill silhouettes so horizon feels natural and grounded
    this.hillsGroup = this.createHorizonHills(assetManager);
    this.group.add(this.hillsGroup);
  }

  private createHorizonHills(assetManager: AssetManager): THREE.Group {
    const group = new THREE.Group();
    group.name = 'HorizonHills';

    const hillGeo = new THREE.ConeGeometry(95, 68, 7);
    hillGeo.translate(0, 26, 0);
    this.disposables.push(hillGeo);

    const hillMat = assetManager.getOrCreateMaterial(
      'horizon-hills',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x637382,
          roughness: 0.98,
          metalness: 0.0,
          flatShading: true,
        }),
    );

    const count = 28;
    const mesh = new THREE.InstancedMesh(hillGeo, hillMat, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = 420 + (Math.sin(i * 3.7) * 0.5 + 0.5) * 140;
      const sx = 1.2 + ((Math.sin(i * 5.3) * 0.5 + 0.5) * 1.4);
      const sy = 0.7 + ((Math.cos(i * 2.9) * 0.5 + 0.5) * 1.65);
      const sz = 1.0 + ((Math.sin(i * 4.1) * 0.5 + 0.5) * 1.1);

      dummy.position.set(Math.cos(angle) * dist, -6, Math.sin(angle) * dist);
      dummy.rotation.y = angle + i * 0.4;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const tint = 0.88 + ((Math.sin(i * 6.1) * 0.5 + 0.5) * 0.22);
      color.setRGB(0.45 * tint, 0.52 * tint, 0.6 * tint);
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);

    return group;
  }

  public updateCenter(x: number, z: number): void {
    // Keep ground plane & distant horizon ring centered near player in discrete steps
    const step = WORLD_CONFIG.chunkSize;
    const sx = Math.round(x / step) * step;
    const sz = Math.round(z / step) * step;
    this.groundMesh.position.set(sx, -0.02, sz);
    this.hillsGroup.position.set(sx, 0, sz);
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
  }
}
