import * as THREE from 'three';

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

/**
 * Lightweight zero-GC particle & skid mark pool using InstancedMesh
 * for rear tire smoke, off-road dust, exhaust boost sparks, and asphalt skid decals.
 */
export class EffectsManager {
  public readonly group: THREE.Group;
  private readonly smokeCount = 56;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeParticles: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeSpawnAcc = 0;

  private readonly skidCount = 120;
  private readonly skidMesh: THREE.InstancedMesh;
  private skidCursor = 0;
  private skidTimer = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly colorScratch = new THREE.Color();
  private readonly disposables: Array<{dispose: () => void}> = [];

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'EffectsRoot';
    scene.add(this.group);

    // Smoke / dust puffs
    const puffGeo = new THREE.IcosahedronGeometry(0.24, 0);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0xd9dde3,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(puffGeo, puffMat, this.smokeCount);
    this.smokeMesh.frustumCulled = false;

    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeParticles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.6,
        scale: 0,
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
      this.colorScratch.setHex(0xd9dde3);
      this.smokeMesh.setColorAt(i, this.colorScratch);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.smokeMesh);
    this.disposables.push(puffGeo, puffMat);

    // Persistent pooled tire skid marks
    const skidGeo = new THREE.PlaneGeometry(0.26, 0.72);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111317,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.skidCount);
    this.skidMesh.frustumCulled = false;
    for (let i = 0; i < this.skidCount; i++) {
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);
    this.disposables.push(skidGeo, skidMat);
  }

  public update(
    dt: number,
    rearX: number,
    rearY: number,
    rearZ: number,
    heading: number,
    speed: number,
    skidIntensity: number,
    surfaceType: 'road' | 'sidewalk' | 'grass',
    boosting: boolean,
    exhaustPop = 0,
  ): void {
    // Emit smoke/dust puffs behind rear tire
    const absSpeed = Math.abs(speed);
    const shouldEmitSmoke = skidIntensity > 0.18 || (surfaceType === 'grass' && absSpeed > 6) || boosting;

    if (shouldEmitSmoke) {
      const rate = boosting ? 32 : skidIntensity > 0.35 ? 36 : 16;
      this.smokeSpawnAcc += dt * rate;
      while (this.smokeSpawnAcc >= 1) {
        this.smokeSpawnAcc -= 1;
        this.spawnPuff(rearX, rearY + 0.16, rearZ, heading, surfaceType, boosting);
      }
    }

    // Backfire exhaust pop spark & flame puff burst from right-side muffler tip
    if (exhaustPop > 0.58) {
      const cosH = Math.cos(heading);
      const sinH = Math.sin(heading);
      const tipX = rearX - cosH * 0.27 - sinH * 0.14;
      const tipZ = rearZ + sinH * 0.27 - cosH * 0.14;
      const count = exhaustPop > 0.85 ? 4 : 2;
      for (let i = 0; i < count; i++) {
        this.spawnBackfireSpark(tipX, rearY + 0.56, tipZ, heading, exhaustPop);
      }
    }

    // Paint tire skid marks on asphalt during drift / hard brake
    this.skidTimer += dt;
    if (skidIntensity > 0.25 && surfaceType !== 'grass' && absSpeed > 4 && this.skidTimer >= 0.032) {
      this.skidTimer = 0;
      const idx = this.skidCursor;
      this.skidCursor = (this.skidCursor + 1) % this.skidCount;
      this.dummy.position.set(rearX, rearY + 0.045, rearZ);
      this.dummy.rotation.set(0, heading, 0);
      this.dummy.scale.set(1, 1, 1 + Math.min(1.4, absSpeed * 0.03));
      this.dummy.updateMatrix();
      this.skidMesh.setMatrixAt(idx, this.dummy.matrix);
      this.skidMesh.instanceMatrix.needsUpdate = true;
    }

    // Advance active smoke puffs
    let dirty = false;
    for (let i = 0; i < this.smokeCount; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = p.age / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.94;
      p.vz *= 0.94;

      const s = p.scale * (0.65 + t * 1.65) * (1 - t * 0.72);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 1.4, p.age * 2.1, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    heading: number,
    surfaceType: 'road' | 'sidewalk' | 'grass',
    boosting: boolean,
  ): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeCount;
    const p = this.smokeParticles[idx];
    p.active = true;
    p.age = 0;
    p.life = boosting ? 0.28 : 0.55 + Math.random() * 0.22;
    p.x = x + (Math.random() - 0.5) * 0.26;
    p.y = y + (boosting ? 0.34 : 0.02);
    p.z = z + (Math.random() - 0.5) * 0.26;
    p.vx = -Math.sin(heading) * (boosting ? 4 : 1.5) + (Math.random() - 0.5) * 1.4;
    p.vy = boosting ? 0.6 : 0.9 + Math.random() * 0.8;
    p.vz = -Math.cos(heading) * (boosting ? 4 : 1.5) + (Math.random() - 0.5) * 1.4;
    p.scale = boosting ? 0.65 : surfaceType === 'grass' ? 0.95 : 1.15;

    if (boosting) {
      this.colorScratch.setHex(Math.random() > 0.4 ? 0xf59e0b : 0xff6b2b);
    } else if (surfaceType === 'grass') {
      this.colorScratch.setHex(0x8a7d62);
    } else {
      this.colorScratch.setHex(0xd4dae3);
    }
    this.smokeMesh.setColorAt(idx, this.colorScratch);
    if (this.smokeMesh.instanceColor) {
      this.smokeMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnBackfireSpark(
    x: number,
    y: number,
    z: number,
    heading: number,
    strength: number,
  ): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeCount;
    const p = this.smokeParticles[idx];
    p.active = true;
    p.age = 0;
    p.life = 0.16 + Math.random() * 0.14;
    p.x = x + (Math.random() - 0.5) * 0.08;
    p.y = y + (Math.random() - 0.5) * 0.08;
    p.z = z + (Math.random() - 0.5) * 0.08;
    const blast = 4.2 + strength * 4.5 + Math.random() * 2.2;
    p.vx = -Math.sin(heading) * blast + (Math.random() - 0.5) * 1.8;
    p.vy = 1.2 + Math.random() * 1.5;
    p.vz = -Math.cos(heading) * blast + (Math.random() - 0.5) * 1.8;
    p.scale = 0.34 + strength * 0.28;

    const palette = [0xfff0b8, 0xf97316, 0xf59e0b, 0x38bdf8];
    this.colorScratch.setHex(palette[Math.floor(Math.random() * palette.length)]);
    this.smokeMesh.setColorAt(idx, this.colorScratch);
    if (this.smokeMesh.instanceColor) {
      this.smokeMesh.instanceColor.needsUpdate = true;
    }
  }

  public reset(): void {
    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeParticles[i].active = false;
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.skidCount; i++) {
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
    this.smokeMesh.dispose();
    this.skidMesh.dispose();
    this.group.parent?.remove(this.group);
  }
}
