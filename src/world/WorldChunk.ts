import * as THREE from 'three';
import {WORLD_CONFIG} from '../config/GameConfig';
import type {AssetManager} from '../core/AssetManager';
import type {RoadSystem, WorldCollider} from './RoadSystem';

interface SharedChunkMaterials {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  laneYellow: THREE.MeshStandardMaterial;
  laneWhite: THREE.MeshStandardMaterial;
  facadeGlass: THREE.MeshStandardMaterial;
  facadeConcrete: THREE.MeshStandardMaterial;
  facadeWarm: THREE.MeshStandardMaterial;
  facadeIndustrial: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  lobbyGlass: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalTrim: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  plazaGrass: THREE.MeshStandardMaterial;
  awningAmber: THREE.MeshStandardMaterial;
  awningSlate: THREE.MeshStandardMaterial;
}

interface SharedChunkGeometries {
  unitBox: THREE.BoxGeometry;
  poleGeo: THREE.CylinderGeometry;
  armGeo: THREE.BoxGeometry;
  lampHeadGeo: THREE.BoxGeometry;
  bollardGeo: THREE.CylinderGeometry;
  trunkGeo: THREE.CylinderGeometry;
  canopyLowGeo: THREE.IcosahedronGeometry;
  canopyHighGeo: THREE.IcosahedronGeometry;
}

let cachedGeos: SharedChunkGeometries | null = null;

function getSharedGeometries(): SharedChunkGeometries {
  if (cachedGeos) return cachedGeos;
  cachedGeos = {
    unitBox: new THREE.BoxGeometry(1, 1, 1),
    poleGeo: new THREE.CylinderGeometry(0.11, 0.16, 7.2, 8),
    armGeo: new THREE.BoxGeometry(1.9, 0.12, 0.14),
    lampHeadGeo: new THREE.BoxGeometry(0.65, 0.14, 0.3),
    bollardGeo: new THREE.CylinderGeometry(0.11, 0.13, 0.85, 8),
    trunkGeo: new THREE.CylinderGeometry(0.2, 0.3, 3.0, 7),
    canopyLowGeo: new THREE.IcosahedronGeometry(2.15, 0),
    canopyHighGeo: new THREE.IcosahedronGeometry(1.55, 0),
  };
  cachedGeos.poleGeo.translate(0, 3.6, 0);
  cachedGeos.bollardGeo.translate(0, 0.425, 0);
  cachedGeos.trunkGeo.translate(0, 1.5, 0);
  return cachedGeos;
}

function getSharedMaterials(assetManager: AssetManager): SharedChunkMaterials {
  const tex = assetManager.getProceduralTextures();
  return {
    asphalt: assetManager.getOrCreateMaterial(
      'chunk-asphalt',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.asphalt,
          roughness: 0.92,
          metalness: 0.04,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
    ),
    sidewalk: assetManager.getOrCreateMaterial(
      'chunk-sidewalk',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.sidewalk,
          roughness: 0.88,
          metalness: 0.02,
        }),
    ),
    curb: assetManager.getOrCreateMaterial(
      'chunk-curb',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x7c848d,
          roughness: 0.9,
          metalness: 0.02,
        }),
    ),
    laneYellow: assetManager.getOrCreateMaterial(
      'chunk-lane-yellow',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xe6b43c,
          roughness: 0.72,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
    ),
    laneWhite: assetManager.getOrCreateMaterial(
      'chunk-lane-white',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xe5e8ed,
          roughness: 0.75,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
    ),
    facadeGlass: assetManager.getOrCreateMaterial(
      'facade-glass',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.facadeGlass,
          roughness: 0.24,
          metalness: 0.65,
        }),
    ),
    facadeConcrete: assetManager.getOrCreateMaterial(
      'facade-concrete',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.facadeConcrete,
          roughness: 0.78,
          metalness: 0.08,
        }),
    ),
    facadeWarm: assetManager.getOrCreateMaterial(
      'facade-warm',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.facadeWarm,
          roughness: 0.84,
          metalness: 0.05,
        }),
    ),
    facadeIndustrial: assetManager.getOrCreateMaterial(
      'facade-industrial',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.facadeIndustrial,
          roughness: 0.66,
          metalness: 0.28,
        }),
    ),
    roof: assetManager.getOrCreateMaterial(
      'chunk-roof',
      () =>
        new THREE.MeshStandardMaterial({
          map: tex.roof,
          roughness: 0.92,
          metalness: 0.06,
        }),
    ),
    lobbyGlass: assetManager.getOrCreateMaterial(
      'lobby-glass',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x3b5973,
          roughness: 0.14,
          metalness: 0.78,
        }),
    ),
    metalDark: assetManager.getOrCreateMaterial(
      'chunk-metal-dark',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x2a313b,
          roughness: 0.44,
          metalness: 0.72,
        }),
    ),
    metalTrim: assetManager.getOrCreateMaterial(
      'chunk-metal-trim',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x8e99a6,
          roughness: 0.36,
          metalness: 0.68,
        }),
    ),
    lampGlow: assetManager.getOrCreateMaterial(
      'chunk-lamp-glow',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff3d4,
          emissive: 0xffd28a,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        }),
    ),
    trunk: assetManager.getOrCreateMaterial(
      'tree-trunk',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x5c4636,
          roughness: 0.94,
          metalness: 0.0,
        }),
    ),
    foliage: assetManager.getOrCreateMaterial(
      'tree-foliage',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x4f7848,
          roughness: 0.86,
          metalness: 0.0,
          flatShading: true,
        }),
    ),
    plazaGrass: assetManager.getOrCreateMaterial(
      'plaza-grass',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x557348,
          roughness: 0.94,
          metalness: 0.0,
        }),
    ),
    awningAmber: assetManager.getOrCreateMaterial(
      'awning-amber',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xb96c2a,
          roughness: 0.65,
          metalness: 0.12,
        }),
    ),
    awningSlate: assetManager.getOrCreateMaterial(
      'awning-slate',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x3b4859,
          roughness: 0.62,
          metalness: 0.22,
        }),
    ),
  };
}

export class WorldChunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly key: string;
  public readonly group: THREE.Group;
  public readonly colliders: WorldCollider[] = [];
  private readonly ownGeometries: THREE.BufferGeometry[] = [];
  private readonly rand: () => number;

  constructor(cx: number, cz: number, roadSystem: RoadSystem, assetManager: AssetManager) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;
    this.group = new THREE.Group();
    this.group.name = `WorldChunk_${cx}_${cz}`;

    const worldX = cx * roadSystem.chunkSize;
    const worldZ = cz * roadSystem.chunkSize;
    this.group.position.set(worldX, 0, worldZ);

    // Deterministic per-chunk PRNG
    let seed = Math.imul(cx * 73856093 ^ cz * 19349663, 1274126177) >>> 0;
    if (seed === 0) seed = 918273645;
    this.rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const mats = getSharedMaterials(assetManager);
    const geos = getSharedGeometries();

    this.buildRoads(roadSystem, mats, worldX, worldZ);
    this.buildCityBlocks(roadSystem, mats, geos, worldX, worldZ);
  }

  private buildRoads(
    roadSystem: RoadSystem,
    mats: SharedChunkMaterials,
    _worldX: number,
    _worldZ: number,
  ): void {
    const size = roadSystem.chunkSize;
    const roadW = roadSystem.roadWidth;
    const halfSize = size / 2;
    const halfRoad = roadW / 2;
    const armLen = halfSize - halfRoad;
    const yRoad = WORLD_CONFIG.roadSurfaceY;
    const yMark = WORLD_CONFIG.markingY;

    // North-South & East-West asphalt strips + central intersection pad (no overlapping Z-fight)
    const centerGeo = new THREE.PlaneGeometry(roadW, roadW);
    centerGeo.rotateX(-Math.PI / 2);
    const centerMesh = new THREE.Mesh(centerGeo, mats.asphalt);
    centerMesh.position.y = yRoad;
    centerMesh.receiveShadow = true;
    this.group.add(centerMesh);
    this.ownGeometries.push(centerGeo);

    const nsArmGeo = new THREE.PlaneGeometry(roadW, armLen);
    nsArmGeo.rotateX(-Math.PI / 2);
    const northArm = new THREE.Mesh(nsArmGeo, mats.asphalt);
    northArm.position.set(0, yRoad, -(halfRoad + armLen / 2));
    northArm.receiveShadow = true;
    const southArm = new THREE.Mesh(nsArmGeo, mats.asphalt);
    southArm.position.set(0, yRoad, halfRoad + armLen / 2);
    southArm.receiveShadow = true;
    this.group.add(northArm, southArm);
    this.ownGeometries.push(nsArmGeo);

    const ewArmGeo = new THREE.PlaneGeometry(armLen, roadW);
    ewArmGeo.rotateX(-Math.PI / 2);
    const westArm = new THREE.Mesh(ewArmGeo, mats.asphalt);
    westArm.position.set(-(halfRoad + armLen / 2), yRoad, 0);
    westArm.receiveShadow = true;
    const eastArm = new THREE.Mesh(ewArmGeo, mats.asphalt);
    eastArm.position.set(halfRoad + armLen / 2, yRoad, 0);
    eastArm.receiveShadow = true;
    this.group.add(westArm, eastArm);
    this.ownGeometries.push(ewArmGeo);

    // Instanced road markings (double yellow centerlines, edge lines, crosswalk zebra stripes)
    const markMatrices: Array<{mat: THREE.Matrix4; isYellow: boolean}> = [];
    const dummy = new THREE.Object3D();
    const pushMark = (
      x: number,
      z: number,
      sx: number,
      sz: number,
      isYellow: boolean,
    ) => {
      dummy.position.set(x, yMark, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(sx, sz, 1);
      dummy.updateMatrix();
      markMatrices.push({mat: dummy.matrix.clone(), isYellow});
    };

    const crosswalkDist = halfRoad + 2.4;
    const dashStart = crosswalkDist + 3.4;

    // Crosswalks on all 4 sides of intersection
    for (let i = -3; i <= 3; i++) {
      const offset = i * 1.9;
      pushMark(offset, -crosswalkDist, 0.72, 2.8, false);
      pushMark(offset, crosswalkDist, 0.72, 2.8, false);
      pushMark(-crosswalkDist, offset, 2.8, 0.72, false);
      pushMark(crosswalkDist, offset, 2.8, 0.72, false);
    }

    // Stop bars
    pushMark(3.8, -(crosswalkDist + 1.85), 6.2, 0.42, false);
    pushMark(-3.8, crosswalkDist + 1.85, 6.2, 0.42, false);
    pushMark(-(crosswalkDist + 1.85), -3.8, 0.42, 6.2, false);
    pushMark(crosswalkDist + 1.85, 3.8, 0.42, 6.2, false);

    // Double yellow centerlines + dashed white lane edges
    for (let d = dashStart; d < halfSize - 1.5; d += 8.0) {
      const segLen = Math.min(4.2, halfSize - d);
      if (segLen <= 0.5) continue;
      // N/S arms
      pushMark(-0.22, -(d + segLen / 2), 0.16, segLen, true);
      pushMark(0.22, -(d + segLen / 2), 0.16, segLen, true);
      pushMark(-0.22, d + segLen / 2, 0.16, segLen, true);
      pushMark(0.22, d + segLen / 2, 0.16, segLen, true);
      // E/W arms
      pushMark(-(d + segLen / 2), -0.22, segLen, 0.16, true);
      pushMark(-(d + segLen / 2), 0.22, segLen, 0.16, true);
      pushMark(d + segLen / 2, -0.22, segLen, 0.16, true);
      pushMark(d + segLen / 2, 0.22, segLen, 0.16, true);
    }

    // Solid white shoulder edge lines
    const edgeLen = halfSize - crosswalkDist - 1.8;
    const edgeMid = crosswalkDist + 1.8 + edgeLen / 2;
    const edgeOffset = halfRoad - 0.35;
    pushMark(-edgeOffset, -edgeMid, 0.18, edgeLen, false);
    pushMark(edgeOffset, -edgeMid, 0.18, edgeLen, false);
    pushMark(-edgeOffset, edgeMid, 0.18, edgeLen, false);
    pushMark(edgeOffset, edgeMid, 0.18, edgeLen, false);
    pushMark(-edgeMid, -edgeOffset, edgeLen, 0.18, false);
    pushMark(-edgeMid, edgeOffset, edgeLen, 0.18, false);
    pushMark(edgeMid, -edgeOffset, edgeLen, 0.18, false);
    pushMark(edgeMid, edgeOffset, edgeLen, 0.18, false);

    const yellowMats = markMatrices.filter((m) => m.isYellow).map((m) => m.mat);
    const whiteMats = markMatrices.filter((m) => !m.isYellow).map((m) => m.mat);

    const markGeo = new THREE.PlaneGeometry(1, 1);
    this.ownGeometries.push(markGeo);

    if (yellowMats.length > 0) {
      const yellowInst = new THREE.InstancedMesh(markGeo, mats.laneYellow, yellowMats.length);
      yellowMats.forEach((m, i) => yellowInst.setMatrixAt(i, m));
      yellowInst.instanceMatrix.needsUpdate = true;
      yellowInst.computeBoundingSphere();
      yellowInst.receiveShadow = true;
      this.group.add(yellowInst);
    }

    if (whiteMats.length > 0) {
      const whiteInst = new THREE.InstancedMesh(markGeo, mats.laneWhite, whiteMats.length);
      whiteMats.forEach((m, i) => whiteInst.setMatrixAt(i, m));
      whiteInst.instanceMatrix.needsUpdate = true;
      whiteInst.computeBoundingSphere();
      whiteInst.receiveShadow = true;
      this.group.add(whiteInst);
    }
  }

  private buildCityBlocks(
    roadSystem: RoadSystem,
    mats: SharedChunkMaterials,
    geos: SharedChunkGeometries,
    worldX: number,
    worldZ: number,
  ): void {
    const halfSize = roadSystem.chunkSize / 2;
    const halfRoad = roadSystem.roadWidth / 2;
    const blockSpan = halfSize - halfRoad;
    const swH = roadSystem.sidewalkHeight;

    const lampPositions: Array<{x: number; z: number; rotY: number}> = [];
    const bollardPositions: Array<{x: number; z: number}> = [];
    const treePositions: Array<{x: number; z: number; scale: number; tint: number}> = [];

    const quadrants = [
      {sx: -1, sz: -1},
      {sx: 1, sz: -1},
      {sx: -1, sz: 1},
      {sx: 1, sz: 1},
    ];

    quadrants.forEach(({sx, sz}, qIdx) => {
      const centerX = sx * (halfRoad + blockSpan / 2);
      const centerZ = sz * (halfRoad + blockSpan / 2);

      // Raised sidewalk slab
      const pad = new THREE.Mesh(geos.unitBox, mats.sidewalk);
      pad.scale.set(blockSpan, swH, blockSpan);
      pad.position.set(centerX, swH / 2, centerZ);
      pad.receiveShadow = true;
      this.group.add(pad);

      // Corner street lamps & crosswalk bollards
      const edgeX = sx * (halfRoad + 1.2);
      const edgeZ = sz * (halfRoad + 1.2);
      lampPositions.push({x: edgeX, z: sz * (halfRoad + 16), rotY: sx > 0 ? Math.PI : 0});
      lampPositions.push({x: edgeX, z: sz * (halfRoad + 38), rotY: sx > 0 ? Math.PI : 0});
      lampPositions.push({x: sx * (halfRoad + 18), z: edgeZ, rotY: sz > 0 ? Math.PI / 2 : -Math.PI / 2});
      lampPositions.push({x: sx * (halfRoad + 40), z: edgeZ, rotY: sz > 0 ? Math.PI / 2 : -Math.PI / 2});

      bollardPositions.push({x: edgeX, z: edgeZ});
      bollardPositions.push({x: sx * (halfRoad + 3.2), z: edgeZ});
      bollardPositions.push({x: edgeX, z: sz * (halfRoad + 3.2)});

      // Reserve origin corner chunk for an inviting urban plaza + landmark skyline
      const isCentralPark = this.cx === 0 && this.cz === 0 && qIdx === 0;
      const isPark = isCentralPark || this.rand() < 0.16;

      if (isPark) {
        this.buildParkBlock(
          centerX,
          centerZ,
          blockSpan - roadSystem.sidewalkWidth * 2,
          swH,
          mats,
          geos,
          treePositions,
        );
      } else {
        this.buildArchitecturalBlock(
          centerX,
          centerZ,
          blockSpan - roadSystem.sidewalkWidth * 2 - 1.5,
          swH,
          sx,
          sz,
          mats,
          geos,
          worldX,
          worldZ,
          treePositions,
        );
      }
    });

    // Instanced streetlamps
    if (lampPositions.length > 0) {
      const poles = new THREE.InstancedMesh(geos.poleGeo, mats.metalDark, lampPositions.length);
      const arms = new THREE.InstancedMesh(geos.armGeo, mats.metalDark, lampPositions.length);
      const heads = new THREE.InstancedMesh(geos.lampHeadGeo, mats.lampGlow, lampPositions.length);
      const dummy = new THREE.Object3D();

      lampPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, swH, lp.z);
        dummy.rotation.set(0, lp.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          lp.x + Math.cos(lp.rotY) * 0.85,
          swH + 7.12,
          lp.z - Math.sin(lp.rotY) * 0.85,
        );
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          lp.x + Math.cos(lp.rotY) * 1.65,
          swH + 7.05,
          lp.z - Math.sin(lp.rotY) * 1.65,
        );
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);
      });

      poles.castShadow = true;
      poles.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      poles.computeBoundingSphere();
      arms.computeBoundingSphere();
      heads.computeBoundingSphere();
      this.group.add(poles, arms, heads);
    }

    // Instanced bollards
    if (bollardPositions.length > 0) {
      const bollards = new THREE.InstancedMesh(
        geos.bollardGeo,
        mats.metalTrim,
        bollardPositions.length,
      );
      const dummy = new THREE.Object3D();
      bollardPositions.forEach((bp, i) => {
        dummy.position.set(bp.x, swH, bp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollards.setMatrixAt(i, dummy.matrix);
      });
      bollards.instanceMatrix.needsUpdate = true;
      bollards.computeBoundingSphere();
      this.group.add(bollards);
    }

    // Instanced multi-part trees (trunk + dual layered canopy)
    if (treePositions.length > 0) {
      const trunks = new THREE.InstancedMesh(geos.trunkGeo, mats.trunk, treePositions.length);
      const canopyLow = new THREE.InstancedMesh(
        geos.canopyLowGeo,
        mats.foliage,
        treePositions.length,
      );
      const canopyHigh = new THREE.InstancedMesh(
        geos.canopyHighGeo,
        mats.foliage,
        treePositions.length,
      );
      const dummy = new THREE.Object3D();
      const tintColor = new THREE.Color();

      treePositions.forEach((tp, i) => {
        const s = tp.scale;
        dummy.position.set(tp.x, swH, tp.z);
        dummy.rotation.set(0, tp.tint * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x, swH + 3.6 * s, tp.z);
        dummy.scale.set(s, s * 0.92, s);
        dummy.updateMatrix();
        canopyLow.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x + 0.35 * s, swH + 5.1 * s, tp.z - 0.25 * s);
        dummy.scale.set(s * 0.95, s * 0.88, s * 0.95);
        dummy.updateMatrix();
        canopyHigh.setMatrixAt(i, dummy.matrix);

        const v = 0.84 + tp.tint * 0.32;
        tintColor.setRGB(0.92 * v, 1.0 * v, 0.86 * v);
        canopyLow.setColorAt(i, tintColor);
        tintColor.setRGB(1.0 * v, 1.05 * v, 0.92 * v);
        canopyHigh.setColorAt(i, tintColor);

        this.colliders.push({
          minX: worldX + tp.x - 0.45 * s,
          maxX: worldX + tp.x + 0.45 * s,
          minZ: worldZ + tp.z - 0.45 * s,
          maxZ: worldZ + tp.z + 0.45 * s,
          height: 3.5 * s,
        });
      });

      trunks.castShadow = true;
      canopyLow.castShadow = true;
      trunks.instanceMatrix.needsUpdate = true;
      canopyLow.instanceMatrix.needsUpdate = true;
      canopyHigh.instanceMatrix.needsUpdate = true;
      if (canopyLow.instanceColor) canopyLow.instanceColor.needsUpdate = true;
      if (canopyHigh.instanceColor) canopyHigh.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      canopyLow.computeBoundingSphere();
      canopyHigh.computeBoundingSphere();
      this.group.add(trunks, canopyLow, canopyHigh);
    }
  }

  private buildParkBlock(
    cx: number,
    cz: number,
    innerSpan: number,
    swH: number,
    mats: SharedChunkMaterials,
    geos: SharedChunkGeometries,
    treePositions: Array<{x: number; z: number; scale: number; tint: number}>,
  ): void {
    const lawn = new THREE.Mesh(geos.unitBox, mats.plazaGrass);
    lawn.scale.set(innerSpan, 0.08, innerSpan);
    lawn.position.set(cx, swH + 0.04, cz);
    lawn.receiveShadow = true;
    this.group.add(lawn);

    // Central stone plaza plinth + minimalist geometric sculpture
    const plinth = new THREE.Mesh(geos.unitBox, mats.curb);
    plinth.scale.set(10, 0.28, 10);
    plinth.position.set(cx, swH + 0.14, cz);
    plinth.receiveShadow = true;
    this.group.add(plinth);

    const archA = new THREE.Mesh(geos.unitBox, mats.metalTrim);
    archA.scale.set(0.8, 5.2, 0.8);
    archA.position.set(cx - 1.6, swH + 2.8, cz);
    archA.castShadow = true;
    const archB = new THREE.Mesh(geos.unitBox, mats.metalTrim);
    archB.scale.set(0.8, 4.1, 0.8);
    archB.position.set(cx + 1.6, swH + 2.25, cz);
    archB.castShadow = true;
    const bar = new THREE.Mesh(geos.unitBox, mats.awningAmber);
    bar.scale.set(4.8, 0.65, 0.9);
    bar.position.set(cx, swH + 5.1, cz);
    bar.rotation.z = -0.16;
    bar.castShadow = true;
    this.group.add(archA, archB, bar);

    // Ring of multi-part trees
    const offset = innerSpan * 0.34;
    const spots = [
      [-offset, -offset],
      [offset, -offset],
      [-offset, offset],
      [offset, offset],
      [0, -offset],
      [0, offset],
    ];
    spots.forEach(([ox, oz]) => {
      treePositions.push({
        x: cx + ox + (this.rand() - 0.5) * 2.5,
        z: cz + oz + (this.rand() - 0.5) * 2.5,
        scale: 0.85 + this.rand() * 0.45,
        tint: this.rand(),
      });
    });
  }

  private buildArchitecturalBlock(
    cx: number,
    cz: number,
    innerSpan: number,
    swH: number,
    sx: number,
    sz: number,
    mats: SharedChunkMaterials,
    geos: SharedChunkGeometries,
    worldX: number,
    worldZ: number,
    treePositions: Array<{x: number; z: number; scale: number; tint: number}>,
  ): void {
    // Subdivide block into 1 hero landmark tower or 2 complementary buildings
    const singleTower = this.rand() < 0.42;

    if (singleTower) {
      const w = innerSpan * (0.76 + this.rand() * 0.16);
      const d = innerSpan * (0.76 + this.rand() * 0.16);
      const isCentral = Math.abs(this.cx) <= 1 && Math.abs(this.cz) <= 1;
      const h = isCentral ? 26 + this.rand() * 34 : 16 + this.rand() * 24;
      this.addCompositeBuilding(cx, cz, w, d, h, swH, sx, sz, mats, geos, worldX, worldZ);

      // Corner street trees flanking the plaza
      treePositions.push({
        x: cx - sx * (innerSpan * 0.42),
        z: cz + sz * (innerSpan * 0.38),
        scale: 0.82 + this.rand() * 0.28,
        tint: this.rand(),
      });
    } else {
      const splitX = this.rand() > 0.5;
      const gap = 3.6;
      const w1 = splitX ? (innerSpan - gap) * 0.52 : innerSpan * 0.86;
      const d1 = splitX ? innerSpan * 0.86 : (innerSpan - gap) * 0.52;
      const h1 = 12 + this.rand() * 22;

      const w2 = splitX ? (innerSpan - gap) * 0.44 : innerSpan * 0.78;
      const d2 = splitX ? innerSpan * 0.74 : (innerSpan - gap) * 0.44;
      const h2 = 8 + this.rand() * 14;

      const off1x = splitX ? -innerSpan * 0.24 : 0;
      const off1z = splitX ? 0 : -innerSpan * 0.24;
      const off2x = splitX ? innerSpan * 0.26 : 0;
      const off2z = splitX ? 0 : innerSpan * 0.26;

      this.addCompositeBuilding(
        cx + off1x,
        cz + off1z,
        w1,
        d1,
        h1,
        swH,
        sx,
        sz,
        mats,
        geos,
        worldX,
        worldZ,
      );
      this.addCompositeBuilding(
        cx + off2x,
        cz + off2z,
        w2,
        d2,
        h2,
        swH,
        sx,
        sz,
        mats,
        geos,
        worldX,
        worldZ,
      );
    }
  }

  private addCompositeBuilding(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    baseY: number,
    sx: number,
    sz: number,
    mats: SharedChunkMaterials,
    geos: SharedChunkGeometries,
    worldX: number,
    worldZ: number,
  ): void {
    const styleRoll = this.rand();
    const facadeMat =
      styleRoll < 0.34
        ? mats.facadeGlass
        : styleRoll < 0.62
          ? mats.facadeConcrete
          : styleRoll < 0.85
            ? mats.facadeWarm
            : mats.facadeIndustrial;

    const podiumH = Math.min(4.6, h * 0.3);
    const upperH = Math.max(4, h - podiumH);

    // 1. Ground-floor podium with darker architectural plinth base
    const podium = new THREE.Mesh(geos.unitBox, mats.metalDark);
    podium.scale.set(w, podiumH, d);
    podium.position.set(x, baseY + podiumH / 2, z);
    podium.castShadow = true;
    podium.receiveShadow = true;
    this.group.add(podium);

    // Storefront glass recessed strip facing the avenue
    const frontFaceZ = z - sz * (d / 2 + 0.06);
    const lobby = new THREE.Mesh(geos.unitBox, mats.lobbyGlass);
    lobby.scale.set(w * 0.68, podiumH * 0.68, 0.14);
    lobby.position.set(x, baseY + podiumH * 0.42, frontFaceZ);
    this.group.add(lobby);

    // Entrance awning canopy
    const awningMat = this.rand() > 0.5 ? mats.awningAmber : mats.awningSlate;
    const awning = new THREE.Mesh(geos.unitBox, awningMat);
    awning.scale.set(w * 0.46, 0.24, 2.1);
    awning.position.set(x, baseY + podiumH * 0.78, z - sz * (d / 2 + 0.95));
    awning.castShadow = true;
    this.group.add(awning);

    // 2. Main upper facade shaft (slightly inset for authentic architectural profile)
    const shaftW = w * 0.94;
    const shaftD = d * 0.94;
    const shaft = new THREE.Mesh(geos.unitBox, facadeMat);
    shaft.scale.set(shaftW, upperH, shaftD);
    shaft.position.set(x, baseY + podiumH + upperH / 2, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    this.group.add(shaft);

    // Mid-level cornice band
    const cornice = new THREE.Mesh(geos.unitBox, mats.curb);
    cornice.scale.set(w * 1.02, 0.45, d * 1.02);
    cornice.position.set(x, baseY + podiumH + 0.12, z);
    this.group.add(cornice);

    // Roof slab & parapet cap
    const roofY = baseY + podiumH + upperH;
    const roofSlab = new THREE.Mesh(geos.unitBox, mats.roof);
    roofSlab.scale.set(shaftW + 0.5, 0.55, shaftD + 0.5);
    roofSlab.position.set(x, roofY + 0.27, z);
    roofSlab.receiveShadow = true;
    this.group.add(roofSlab);

    // 3. Optional stepped setback upper tier for tall towers
    let topY = roofY + 0.55;
    if (h > 26) {
      const tierH = 6 + this.rand() * 10;
      const tierW = shaftW * 0.68;
      const tierD = shaftD * 0.68;
      const tier = new THREE.Mesh(geos.unitBox, facadeMat);
      tier.scale.set(tierW, tierH, tierD);
      tier.position.set(x, topY + tierH / 2, z);
      tier.castShadow = true;
      tier.receiveShadow = true;
      this.group.add(tier);

      const cap = new THREE.Mesh(geos.unitBox, mats.metalTrim);
      cap.scale.set(tierW + 0.45, 0.4, tierD + 0.45);
      cap.position.set(x, topY + tierH + 0.2, z);
      this.group.add(cap);
      topY += tierH + 0.4;
    }

    // 4. Rooftop mechanical penthouse / HVAC unit
    const hvacW = Math.min(4.8, shaftW * 0.34);
    const hvacD = Math.min(4.2, shaftD * 0.32);
    const hvacH = 1.6 + this.rand() * 1.8;
    const hvac = new THREE.Mesh(geos.unitBox, mats.metalTrim);
    hvac.scale.set(hvacW, hvacH, hvacD);
    hvac.position.set(
      x + (this.rand() - 0.5) * shaftW * 0.28,
      topY + hvacH / 2,
      z + (this.rand() - 0.5) * shaftD * 0.28,
    );
    hvac.castShadow = true;
    this.group.add(hvac);

    // Register exact AABB collider in world space (slightly tighter than awning)
    this.colliders.push({
      minX: worldX + x - w / 2,
      maxX: worldX + x + w / 2,
      minZ: worldZ + z - d / 2,
      maxZ: worldZ + z + d / 2,
      height: h,
    });

    // Ensure unused directional flag stays referenced cleanly
    void sx;
  }

  public dispose(): void {
    this.ownGeometries.forEach((g) => g.dispose());
    this.ownGeometries.length = 0;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
    });
    this.group.clear();
  }
}
