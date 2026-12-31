import * as THREE from 'three';
import type {AssetManager} from '../core/AssetManager';
import type {RoadSystem, WorldCollider} from '../world/RoadSystem';

export interface TrafficDot {
  x: number;
  z: number;
  heading: number;
}

interface TrafficCar {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  dir: 1 | -1; // +1 moves along +Z (ns) or +X (ew)
  laneCoord: number; // Fixed X for ns, fixed Z for ew
  speed: number;
  baseSpeed: number;
  halfLen: number;
  halfWid: number;
  heading: number;
}

const CAR_PALETTE = [
  0xc8d0da, // silver
  0x2c4b6e, // slate blue
  0x7a2626, // deep crimson
  0x2a2f36, // charcoal
  0x3b5944, // racing green
  0xd9a13b, // taxi amber
  0xebeef2, // pearl white
];

/**
 * Lightweight lane-following AI city traffic manager.
 * Spawns composite multi-part vehicles along continuous grid roads around the player
 * and exposes live colliders + minimap positions.
 */
export class TrafficManager {
  public readonly group: THREE.Group;
  private readonly cars: TrafficCar[] = [];
  private readonly roadSystem: RoadSystem;
  private readonly wheelGeo: THREE.CylinderGeometry;
  private readonly wheelMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly headMat: THREE.MeshStandardMaterial;
  private readonly tailMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly bodyMats: THREE.MeshStandardMaterial[] = [];
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowGeo: THREE.PlaneGeometry;
  private readonly disposables: Array<{dispose: () => void}> = [];

  private readonly targetCount = 12;
  private readonly laneOffset = 3.8;
  private readonly maxDist = 200;

  constructor(scene: THREE.Scene, assetManager: AssetManager, roadSystem: RoadSystem) {
    this.roadSystem = roadSystem;
    this.group = new THREE.Group();
    this.group.name = 'TrafficRoot';
    scene.add(this.group);

    this.wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
    this.wheelGeo.rotateZ(Math.PI / 2);

    this.wheelMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e3044,
      roughness: 0.14,
      metalness: 0.82,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: 0xffe4aa,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: 0xff2828,
      emissive: 0xcf1414,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x252b34,
      roughness: 0.45,
      metalness: 0.6,
    });

    const shadowTex = assetManager.getProceduralTextures().contactShadow;
    this.shadowGeo = new THREE.PlaneGeometry(2.35, 5.2);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });

    CAR_PALETTE.forEach((hex) => {
      const m = new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.28,
        metalness: 0.52,
        clearcoat: 0.85,
        clearcoatRoughness: 0.18,
      });
      this.bodyMats.push(m);
      this.disposables.push(m);
    });

    this.disposables.push(
      this.wheelGeo,
      this.wheelMat,
      this.glassMat,
      this.headMat,
      this.tailMat,
      this.trimMat,
      this.shadowGeo,
      this.shadowMat,
    );
  }

  public initAround(playerX: number, playerZ: number): void {
    this.clear();
    for (let i = 0; i < this.targetCount; i++) {
      const car = this.createCar(i);
      this.placeCarNear(car, playerX, playerZ, 28 + Math.random() * 140);
      this.cars.push(car);
      this.group.add(car.mesh);
    }
  }

  private createCar(index: number): TrafficCar {
    const isSuv = index % 3 === 0;
    const width = isSuv ? 1.98 : 1.84;
    const length = isSuv ? 4.65 : 4.35;
    const lowerH = isSuv ? 0.8 : 0.62;
    const cabinH = isSuv ? 0.72 : 0.56;
    const cabinLen = isSuv ? 2.75 : 2.15;
    const bodyMat = this.bodyMats[index % this.bodyMats.length];

    const mesh = new THREE.Group();
    mesh.name = `TrafficCar_${index}`;

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.position.y = 0.035;
    mesh.add(shadow);

    const bodyGeo = new THREE.BoxGeometry(width, lowerH, length);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.34 + lowerH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    mesh.add(body);
    this.disposables.push(bodyGeo);

    const cabinGeo = new THREE.BoxGeometry(width * 0.86, cabinH, cabinLen);
    const cabin = new THREE.Mesh(cabinGeo, this.glassMat);
    cabin.position.set(0, 0.34 + lowerH + cabinH / 2 - 0.04, isSuv ? -0.25 : -0.18);
    cabin.castShadow = true;
    mesh.add(cabin);
    this.disposables.push(cabinGeo);

    const roofGeo = new THREE.BoxGeometry(width * 0.84, 0.08, cabinLen * 0.88);
    const roof = new THREE.Mesh(roofGeo, bodyMat);
    roof.position.set(0, 0.34 + lowerH + cabinH - 0.04, isSuv ? -0.25 : -0.18);
    mesh.add(roof);
    this.disposables.push(roofGeo);

    // Front & rear bumpers
    const bumperGeo = new THREE.BoxGeometry(width + 0.06, 0.2, 0.24);
    const fBumper = new THREE.Mesh(bumperGeo, this.trimMat);
    fBumper.position.set(0, 0.38, length / 2);
    const rBumper = new THREE.Mesh(bumperGeo, this.trimMat);
    rBumper.position.set(0, 0.38, -length / 2);
    mesh.add(fBumper, rBumper);
    this.disposables.push(bumperGeo);

    // Headlights & taillights
    const lightGeo = new THREE.BoxGeometry(0.42, 0.14, 0.05);
    [-1, 1].forEach((side) => {
      const hl = new THREE.Mesh(lightGeo, this.headMat);
      hl.position.set(side * (width * 0.34), 0.66, length / 2 + 0.01);
      const tl = new THREE.Mesh(lightGeo, this.tailMat);
      tl.position.set(side * (width * 0.34), 0.72, -length / 2 - 0.01);
      mesh.add(hl, tl);
    });
    this.disposables.push(lightGeo);

    // 4 wheels
    const wheels: THREE.Object3D[] = [];
    const wx = width / 2 - 0.04;
    const wz = length / 2 - 0.72;
    [
      [-wx, wz],
      [wx, wz],
      [-wx, -wz],
      [wx, -wz],
    ].forEach(([x, z]) => {
      const w = new THREE.Mesh(this.wheelGeo, this.wheelMat);
      w.position.set(x, 0.32, z);
      mesh.add(w);
      wheels.push(w);
    });

    const baseSpeed = 9.5 + (index % 5) * 2.1;

    return {
      mesh,
      wheels,
      x: 0,
      z: 0,
      axis: 'ns',
      dir: -1,
      laneCoord: this.laneOffset,
      speed: baseSpeed,
      baseSpeed,
      halfLen: length / 2,
      halfWid: width / 2,
      heading: Math.PI,
    };
  }

  private placeCarNear(car: TrafficCar, px: number, pz: number, minDist = 70): void {
    const chunkSize = this.roadSystem.chunkSize;
    const baseCx = Math.floor((px + chunkSize / 2) / chunkSize);
    const baseCz = Math.floor((pz + chunkSize / 2) / chunkSize);

    const axis: 'ns' | 'ew' = Math.random() > 0.5 ? 'ns' : 'ew';
    const dir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
    const roadOffset = Math.floor(Math.random() * 3) - 1; // -1, 0, +1 avenue

    car.axis = axis;
    car.dir = dir;

    if (axis === 'ns') {
      const avenueX = (baseCx + roadOffset) * chunkSize;
      // Right-hand driving: moving +Z uses -X lane; moving -Z uses +X lane
      car.laneCoord = avenueX + (dir === 1 ? -this.laneOffset : this.laneOffset);
      car.x = car.laneCoord;
      const sideSign = Math.random() > 0.5 ? 1 : -1;
      car.z = pz + sideSign * (minDist + Math.random() * 85);
      car.heading = dir === 1 ? 0 : Math.PI;
    } else {
      const avenueZ = (baseCz + roadOffset) * chunkSize;
      // Right-hand driving: moving +X uses +Z lane; moving -X uses -Z lane
      car.laneCoord = avenueZ + (dir === 1 ? this.laneOffset : -this.laneOffset);
      car.z = car.laneCoord;
      const sideSign = Math.random() > 0.5 ? 1 : -1;
      car.x = px + sideSign * (minDist + Math.random() * 85);
      car.heading = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }

    car.speed = car.baseSpeed;
    car.mesh.position.set(car.x, 0.02, car.z);
    car.mesh.rotation.y = car.heading;
  }

  public update(dt: number, playerX: number, playerZ: number): void {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];

      // Simple safety braking behind same-lane cars or player
      let desiredSpeed = car.baseSpeed;
      const fx = Math.sin(car.heading);
      const fz = Math.cos(car.heading);

      // Slow down if player bike is directly ahead in the same lane
      const pdx = playerX - car.x;
      const pdz = playerZ - car.z;
      const pFwd = pdx * fx + pdz * fz;
      const pLat = Math.abs(pdx * fz - pdz * fx);
      if (pFwd > 2 && pFwd < 13 && pLat < 2.2) {
        desiredSpeed = Math.max(0, car.baseSpeed * ((pFwd - 3.5) / 10));
      }

      // Check car ahead
      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const fwd = dx * fx + dz * fz;
        const lat = Math.abs(dx * fz - dz * fx);
        if (fwd > 0 && fwd < 16 && lat < 2.4) {
          desiredSpeed = Math.min(desiredSpeed, fwd < 7.5 ? 0 : other.speed * 0.9);
        }
      }

      car.speed = THREE.MathUtils.damp(car.speed, desiredSpeed, 4.5, dt);

      if (car.axis === 'ns') {
        car.z += car.dir * car.speed * dt;
      } else {
        car.x += car.dir * car.speed * dt;
      }

      car.mesh.position.set(car.x, 0.02, car.z);
      car.mesh.rotation.y = car.heading;

      const wheelStep = (car.speed / 0.32) * dt;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x += wheelStep;
      }

      // Respawn cars that wandered far from player
      if (Math.hypot(car.x - playerX, car.z - playerZ) > this.maxDist) {
        this.placeCarNear(car, playerX, playerZ, 95);
      }
    }
  }

  public appendCollidersNear(
    x: number,
    z: number,
    radius: number,
    out: WorldCollider[],
  ): void {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (Math.abs(car.x - x) > radius + 5 || Math.abs(car.z - z) > radius + 5) continue;
      const hx = car.axis === 'ns' ? car.halfWid : car.halfLen;
      const hz = car.axis === 'ns' ? car.halfLen : car.halfWid;
      out.push({
        minX: car.x - hx,
        maxX: car.x + hx,
        minZ: car.z - hz,
        maxZ: car.z + hz,
        height: 1.65,
      });
    }
  }

  public getMinimapDots(): TrafficDot[] {
    return this.cars.map((c) => ({x: c.x, z: c.z, heading: c.heading}));
  }

  public clear(): void {
    this.cars.forEach((c) => this.group.remove(c.mesh));
    this.cars.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
    this.group.parent?.remove(this.group);
  }
}
