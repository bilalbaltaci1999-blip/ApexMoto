import * as THREE from 'three';

export interface R25FilterStats {
  totalTriangles: number;
  keptTriangles: number;
  removedKickstand: number;
  removedFrontWheel: number;
  removedRearWheel: number;
  removedMirrors: number;
}

export interface R25TransformParams {
  rawCenterX: number;
  rawMinY: number;
  rawCenterZ: number;
  scale: number;
  frontAxleGame: THREE.Vector3;
  rearAxleGame: THREE.Vector3;
  frontWheelRadius: number;
  rearWheelRadius: number;
}

export interface R25UpgradeRig {
  root: THREE.Group;
  frontSteerPivot: THREE.Group;
  frontWheelPivot: THREE.Group;
  rearWheelPivot: THREE.Group;
  cockpitGroup: THREE.Group;
  tailLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  shiftLedMats: THREE.MeshStandardMaterial[];
  boostFlameOuter: THREE.Mesh;
  boostFlameCore: THREE.Mesh;
  exhaustLight: THREE.PointLight;
  underglowLight: THREE.PointLight;
  setNightMode: (mode: 'day' | 'sunset' | 'night') => void;
  updateState: (params: {
    wheelSpin: number;
    steerAngle: number;
    braking: boolean;
    boosting: boolean;
    rpmNormalized: number;
    shiftPop: number;
    exhaustPop: number;
    frontSuspComp: number;
    rearSuspComp: number;
  }) => void;
  dispose: () => void;
}

// Raw GLB coordinates measured from public/assets/models/yamaha_r25.glb
// (Matches real Yamaha YZF-R25: 2090 mm length, 1380 mm wheelbase)
const RAW_FW_CENTER_X = -0.658;
const RAW_FW_CENTER_Y = -0.264;
const RAW_FW_EXCISION_R = 0.306;
const RAW_FW_HALF_Z = 0.114;
const RAW_FW_MAX_Y = 0.025;

const RAW_RW_CENTER_X = 0.601;
const RAW_RW_CENTER_Y = -0.254;
const RAW_RW_EXCISION_R = 0.312;
const RAW_RW_HALF_Z = 0.128;
const RAW_RW_MAX_Y = 0.048;

function isKickstandVertex(x: number, y: number, z: number): boolean {
  if (x < -0.14 || x > 0.14) return false;
  if (y < -0.415 && z > 0.045) return true;
  if (y < -0.392 && z > 0.068 && x > -0.06 && x < 0.09) return true;
  return false;
}

function isFrontWheelVertex(x: number, y: number, z: number): boolean {
  if (y > RAW_FW_MAX_Y || Math.abs(z) > RAW_FW_HALF_Z) return false;
  return Math.hypot(x - RAW_FW_CENTER_X, y - RAW_FW_CENTER_Y) < RAW_FW_EXCISION_R;
}

function isRearWheelVertex(x: number, y: number, z: number): boolean {
  if (y > RAW_RW_MAX_Y || Math.abs(z) > RAW_RW_HALF_Z) return false;
  return Math.hypot(x - RAW_RW_CENTER_X, y - RAW_RW_CENTER_Y) < RAW_RW_EXCISION_R;
}

// Excises the chunky silver mirror blobs fused into the raw Meshy GLB
// while keeping the windscreen center (|z|<=0.215) and handlebars (y<=0.365) intact.
function isMirrorVertex(x: number, y: number, z: number): boolean {
  if (x < -0.68 || x > -0.54) return false;
  if (y > 0.39 && Math.abs(z) > 0.215) return true;
  if (y > 0.365 && Math.abs(z) > 0.26) return true;
  return false;
}

export function filterR25Geometry(source: THREE.BufferGeometry): {
  geometry: THREE.BufferGeometry;
  stats: R25FilterStats;
} {
  const posAttr = source.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = source.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const tangentAttr = source.getAttribute('tangent') as THREE.BufferAttribute | undefined;
  const uvAttr = source.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const uv1Attr = source.getAttribute('uv1') as THREE.BufferAttribute | undefined;
  const indexAttr = source.getIndex();

  const totalIndices = indexAttr ? indexAttr.count : posAttr.count;
  const totalTriangles = Math.floor(totalIndices / 3);

  const keptIndices: number[] = [];
  let removedKickstand = 0;
  let removedFrontWheel = 0;
  let removedRearWheel = 0;
  let removedMirrors = 0;
  const getIndex = (i: number) => (indexAttr ? indexAttr.getX(i) : i);

  for (let t = 0; t < totalTriangles; t++) {
    const a = getIndex(t * 3);
    const b = getIndex(t * 3 + 1);
    const c = getIndex(t * 3 + 2);

    const ax = posAttr.getX(a);
    const ay = posAttr.getY(a);
    const az = posAttr.getZ(a);
    const bx = posAttr.getX(b);
    const by = posAttr.getY(b);
    const bz = posAttr.getZ(b);
    const cx = posAttr.getX(c);
    const cy = posAttr.getY(c);
    const cz = posAttr.getZ(c);

    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;
    const mz = (az + bz + cz) / 3;

    if (
      isKickstandVertex(mx, my, mz) ||
      isKickstandVertex(ax, ay, az) ||
      isKickstandVertex(bx, by, bz) ||
      isKickstandVertex(cx, cy, cz)
    ) {
      removedKickstand += 1;
      continue;
    }

    if (
      isFrontWheelVertex(mx, my, mz) ||
      (isFrontWheelVertex(ax, ay, az) &&
        isFrontWheelVertex(bx, by, bz) &&
        isFrontWheelVertex(cx, cy, cz)) ||
      (Math.hypot(mx - RAW_FW_CENTER_X, my - RAW_FW_CENTER_Y) < 0.275 &&
        Math.abs(mz) < 0.095 &&
        my < 0.0)
    ) {
      removedFrontWheel += 1;
      continue;
    }

    if (
      isRearWheelVertex(mx, my, mz) ||
      (isRearWheelVertex(ax, ay, az) &&
        isRearWheelVertex(bx, by, bz) &&
        isRearWheelVertex(cx, cy, cz)) ||
      (Math.hypot(mx - RAW_RW_CENTER_X, my - RAW_RW_CENTER_Y) < 0.278 &&
        Math.abs(mz) < 0.11 &&
        my < 0.02)
    ) {
      removedRearWheel += 1;
      continue;
    }

    if (
      isMirrorVertex(mx, my, mz) ||
      isMirrorVertex(ax, ay, az) ||
      isMirrorVertex(bx, by, bz) ||
      isMirrorVertex(cx, cy, cz)
    ) {
      removedMirrors += 1;
      continue;
    }

    keptIndices.push(a, b, c);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', posAttr.clone());
  if (normAttr) out.setAttribute('normal', normAttr.clone());
  if (tangentAttr) out.setAttribute('tangent', tangentAttr.clone());
  if (uvAttr) out.setAttribute('uv', uvAttr.clone());
  if (uv1Attr) out.setAttribute('uv1', uv1Attr.clone());
  out.setIndex(keptIndices);
  if (!normAttr) out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();

  return {
    geometry: out,
    stats: {
      totalTriangles,
      keptTriangles: keptIndices.length / 3,
      removedKickstand,
      removedFrontWheel,
      removedRearWheel,
      removedMirrors,
    },
  };
}

export function computeR25TransformParams(
  rawBox: THREE.Box3,
  targetLength: number,
): R25TransformParams {
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rawBox.getSize(size);
  rawBox.getCenter(center);

  const maxHoriz = Math.max(size.x, size.z, 0.001);
  const scale = targetLength / maxHoriz;

  const toGame = (rx: number, ry: number, rz: number) =>
    new THREE.Vector3(
      (rz - center.z) * scale,
      (ry - rawBox.min.y) * scale,
      -(rx - center.x) * scale,
    );

  const frontAxleGame = toGame(RAW_FW_CENTER_X, RAW_FW_CENTER_Y, 0);
  const rearAxleGame = toGame(RAW_RW_CENTER_X, RAW_RW_CENTER_Y, 0);

  return {
    rawCenterX: center.x,
    rawMinY: rawBox.min.y,
    rawCenterZ: center.z,
    scale,
    frontAxleGame,
    rearAxleGame,
    frontWheelRadius: frontAxleGame.y,
    rearWheelRadius: rearAxleGame.y,
  };
}

/**
 * Faithfully preserves the source GLB's embedded 2048x2048 PBR maps
 * (baseColor, normal, metallicRoughness), glTF doubleSided flag, and exact
 * roughness/metalness factors — fixing color space, anisotropy, and outdoor IBL balance
 * without downsampling or overwriting source textures.
 */
export function enhanceR25Materials(
  root: THREE.Group,
  maxAnisotropy: number,
  _extraDisposables?: Array<{dispose: () => void}>,
): void {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const mats = Array.isArray(child.material) ? child.material : [child.material];
    const configured = mats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;

      // AssetManager.cloneGLTFInstance already cloned this material instance,
      // so configure it in-place without leaking an extra duplicate material.
      m.name = `${m.name || 'R25'}_PreservedPBR`;

      // Enforce glTF 2.0 texture color spaces and grazing-angle sharpness
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.anisotropy = aniso;
        m.map.needsUpdate = true;
      }
      if (m.normalMap) {
        m.normalMap.colorSpace = THREE.NoColorSpace;
        m.normalMap.anisotropy = aniso;
        m.normalMap.needsUpdate = true;
      }
      if (m.roughnessMap) {
        m.roughnessMap.colorSpace = THREE.NoColorSpace;
        m.roughnessMap.anisotropy = aniso;
        m.roughnessMap.needsUpdate = true;
      }
      if (m.metalnessMap) {
        m.metalnessMap.colorSpace = THREE.NoColorSpace;
        m.metalnessMap.anisotropy = aniso;
        m.metalnessMap.needsUpdate = true;
      }
      if (m.emissiveMap) {
        m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        m.emissiveMap.anisotropy = aniso;
        m.emissiveMap.needsUpdate = true;
      }

      // Preserve source GLB doubleSided (THREE.DoubleSide) and factors (roughness=1, metalness=1)
      m.envMapIntensity = 0.78;
      m.needsUpdate = true;

      return m;
    });

    child.material = Array.isArray(child.material) ? configured : configured[0];
  });
}

function createCarbonWeaveTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12151b';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const parity = ((x / cell) + (y / cell)) % 2;
      const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (parity === 0) {
        g.addColorStop(0, '#2a303b');
        g.addColorStop(0.5, '#171b22');
        g.addColorStop(1, '#0e1116');
      } else {
        g.addColorStop(0, '#12161c');
        g.addColorStop(0.5, '#272e38');
        g.addColorStop(1, '#141820');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createTireProfileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#080a0d';
  ctx.lineWidth = 6;
  for (let y = -32; y < 560; y += 44) {
    ctx.beginPath();
    ctx.moveTo(118, y);
    ctx.quadraticCurveTo(72, y + 18, 22, y + 36);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(138, y + 20);
    ctx.quadraticCurveTo(184, y + 38, 234, y + 56);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

function createTireGeometry(outerRadius: number, width: number): THREE.LatheGeometry {
  const rimSeatR = outerRadius * 0.69;
  const hw = width * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimSeatR, -hw * 0.72),
    new THREE.Vector2(outerRadius * 0.85, -hw * 0.96),
    new THREE.Vector2(outerRadius * 0.94, -hw * 0.82),
    new THREE.Vector2(outerRadius * 0.99, -hw * 0.42),
    new THREE.Vector2(outerRadius, 0),
    new THREE.Vector2(outerRadius * 0.99, hw * 0.42),
    new THREE.Vector2(outerRadius * 0.94, hw * 0.82),
    new THREE.Vector2(outerRadius * 0.85, hw * 0.96),
    new THREE.Vector2(rimSeatR, hw * 0.72),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createBrakeRotorTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = '#c4cdd8';
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.arc(cx, cy, 76, 0, Math.PI * 2, true);
  ctx.fill();

  ctx.fillStyle = '#1f252f';
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.arc(cx, cy, 38, 0, Math.PI * 2, true);
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 57, cy + Math.sin(a) * 57, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (let r = 89; r <= 109; r += 10) {
      const ang = a + (r - 89) * 0.014;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds faithful Yamaha YZF-R25 10-spoke Y-split cast wheels:
 * - Front: 110/70-17 with SINGLE 298mm right-side disc rotor
 * - Rear: 140/70-17 with SINGLE 220mm right-side rotor + left-side sprocket
 */
function buildFactoryR25Wheel(
  radius: number,
  width: number,
  isRear: boolean,
  mats: {
    tire: THREE.Material;
    rim: THREE.Material;
    rimTape: THREE.Material;
    metal: THREE.Material;
    gold: THREE.Material;
    rotor: THREE.Material;
  },
  disposables: Array<{dispose: () => void}>,
): THREE.Group {
  const wheel = new THREE.Group();
  wheel.name = isRear ? 'R25RearWheelSpin' : 'R25FrontWheelSpin';

  const tireGeo = createTireGeometry(radius, width);
  const tireMesh = new THREE.Mesh(tireGeo, mats.tire);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheel.add(tireMesh);
  disposables.push(tireGeo);

  const rimR = radius * 0.695;

  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.72, 32, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, mats.rim));
  disposables.push(barrelGeo);

  const lipGeo = new THREE.TorusGeometry(rimR, 0.009, 10, 36);
  lipGeo.rotateY(Math.PI / 2);
  disposables.push(lipGeo);
  [-1, 1].forEach((side) => {
    const lip = new THREE.Mesh(lipGeo, mats.rim);
    lip.position.x = side * width * 0.36;
    wheel.add(lip);
  });

  // Subtle authentic thin Yamaha blue rim pinstripe
  const tapeGeo = new THREE.RingGeometry(rimR - 0.008, rimR + 0.003, 40);
  tapeGeo.rotateY(Math.PI / 2);
  disposables.push(tapeGeo);
  [-1, 1].forEach((side) => {
    const tape = new THREE.Mesh(tapeGeo, mats.rimTape);
    tape.position.x = side * (width * 0.368);
    wheel.add(tape);
  });

  // Slim 10-spoke Y-split R25 cast wheel
  const spokeLen = rimR - 0.044;
  const spokeGeo = new THREE.BoxGeometry(0.017, spokeLen, 0.017);
  disposables.push(spokeGeo);
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    [-0.14, 0.14].forEach((splay) => {
      const spoke = new THREE.Mesh(spokeGeo, mats.rim);
      const a = baseAngle + splay;
      spoke.position.set(
        0,
        Math.cos(a) * (spokeLen * 0.5 + 0.032),
        Math.sin(a) * (spokeLen * 0.5 + 0.032),
      );
      spoke.rotation.x = a + splay * 0.65;
      spoke.castShadow = true;
      wheel.add(spoke);
    });
  }

  const hubGeo = new THREE.CylinderGeometry(0.048, 0.048, width * 0.94, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(0.019, 0.019, width * 1.08, 6);
  nutGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, mats.rim), new THREE.Mesh(nutGeo, mats.metal));
  disposables.push(hubGeo, nutGeo);

  // Authentic single disc brakes: 298mm front right (-X), 220mm rear right (-X)
  const rotorR = isRear ? 0.115 : 0.15;
  const rotorGeo = new THREE.CircleGeometry(rotorR, 32);
  rotorGeo.rotateY(Math.PI / 2);
  disposables.push(rotorGeo);

  const disc = new THREE.Mesh(rotorGeo, mats.rotor);
  disc.position.x = -(width * 0.49);
  wheel.add(disc);

  if (isRear) {
    // Left-side (+X) gold/steel rear sprocket
    const spR = 0.128;
    const spGeo = new THREE.RingGeometry(0.056, spR, 28);
    spGeo.rotateY(Math.PI / 2);
    const spMesh = new THREE.Mesh(spGeo, mats.gold);
    spMesh.position.x = width * 0.49;
    wheel.add(spMesh);
    disposables.push(spGeo);
  }

  return wheel;
}

/**
 * Clean, faithful Yamaha YZF-R25 upgrade kit.
 * Lets the sculpted GLB bodywork breathe naturally without bulky overlapping boxes.
 * Only replaces excised mechanical parts (wheels, brakes, gold USD forks, slim swingarm,
 * stubby mid-ship exhaust, sleek fairing mirrors, recessed OEM digital cluster, tail tidy).
 */
export function buildR25UpgradeKit(
  params: R25TransformParams,
  dashTexture: THREE.CanvasTexture,
): R25UpgradeRig {
  const disposables: Array<{dispose: () => void}> = [];
  const root = new THREE.Group();
  root.name = 'R25UpgradeKitRoot';

  const tireTex = createTireProfileTexture();
  const rotorTex = createBrakeRotorTexture();
  const carbonTex = createCarbonWeaveTexture();
  disposables.push(tireTex, rotorTex, carbonTex);

  const tireMat = new THREE.MeshStandardMaterial({
    map: tireTex,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x0f131a,
    roughness: 0.34,
    metalness: 0.55,
  });
  const rimTapeMat = new THREE.MeshStandardMaterial({
    color: 0x1668ff,
    emissive: 0x0a44d6,
    emissiveIntensity: 0.25,
    roughness: 0.26,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x242a34,
    roughness: 0.36,
    metalness: 0.58,
    envMapIntensity: 0.38,
  });
  const satinSteelMat = new THREE.MeshStandardMaterial({
    color: 0x76808f,
    roughness: 0.3,
    metalness: 0.78,
    envMapIntensity: 0.55,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd19f2b,
    roughness: 0.26,
    metalness: 0.82,
    envMapIntensity: 0.62,
    side: THREE.DoubleSide,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0dc,
    roughness: 0.16,
    metalness: 0.9,
    envMapIntensity: 0.7,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.42,
  });
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x10141a,
    roughness: 0.82,
    metalness: 0.06,
    envMapIntensity: 0.22,
  });
  const mirrorHousingMat = new THREE.MeshStandardMaterial({
    color: 0x10141b,
    roughness: 0.34,
    metalness: 0.24,
    envMapIntensity: 0.32,
  });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x21354a,
    roughness: 0.1,
    metalness: 0.82,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0x232832,
    roughness: 0.36,
    metalness: 0.62,
  });
  const springRedMat = new THREE.MeshStandardMaterial({
    color: 0xd91d2b,
    roughness: 0.3,
    metalness: 0.32,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    map: rotorTex,
    transparent: true,
    alphaTest: 0.2,
    roughness: 0.28,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    emissive: 0xcfe8ff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2828,
    emissive: 0xe61414,
    emissiveIntensity: 1.1,
    roughness: 0.18,
  });
  const amberSignalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    roughness: 0.22,
  });
  const dashScreenMat = new THREE.MeshBasicMaterial({
    map: dashTexture,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  // Compact Turkish license plate texture ("34 APX R25")
  const makePlateTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 144;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 256, 144);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 136);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(8, 8, 36, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TR', 26, 122);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 54px monospace';
    ctx.fillText('34 APX', 148, 68);
    ctx.font = 'bold 50px monospace';
    ctx.fillText('R25', 148, 122);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const plateTex = makePlateTexture();
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.38,
    metalness: 0.1,
  });

  disposables.push(
    tireMat,
    rimMat,
    rimTapeMat,
    darkMetalMat,
    satinSteelMat,
    goldForkMat,
    chromeMat,
    carbonMat,
    matteBlackMat,
    mirrorHousingMat,
    mirrorGlassMat,
    caliperMat,
    springRedMat,
    rotorMat,
    headlightMat,
    tailLightMat,
    amberSignalMat,
    dashScreenMat,
    flameOuterMat,
    flameCoreMat,
    plateTex,
    plateMat,
  );

  // =========================================================================
  // 1) FRONT WHEEL (110/70-17) + SINGLE 298mm DISC + SLIM 37mm KYB USD FORKS
  // =========================================================================
  const frontSteerPivot = new THREE.Group();
  frontSteerPivot.position.copy(params.frontAxleGame);
  root.add(frontSteerPivot);

  const frontWheelPivot = buildFactoryR25Wheel(
    params.frontWheelRadius,
    0.115,
    false,
    {
      tire: tireMat,
      rim: rimMat,
      rimTape: rimTapeMat,
      metal: satinSteelMat,
      gold: goldForkMat,
      rotor: rotorMat,
    },
    disposables,
  );
  frontSteerPivot.add(frontWheelPivot);

  const frontUpperForkGroup = new THREE.Group();
  frontSteerPivot.add(frontUpperForkGroup);

  const fCaliperGeo = new THREE.BoxGeometry(0.036, 0.072, 0.052);
  const footBlockGeo = new THREE.BoxGeometry(0.03, 0.054, 0.048);
  const stanchionGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.25, 12);
  const forkOuterGeo = new THREE.CylinderGeometry(0.025, 0.023, 0.32, 14);
  const sealGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.018, 12);
  disposables.push(fCaliperGeo, footBlockGeo, stanchionGeo, forkOuterGeo, sealGeo);

  // Single front right brake caliper (-X)
  const fCaliper = new THREE.Mesh(fCaliperGeo, caliperMat);
  fCaliper.position.set(-0.072, 0.038, -0.132);
  fCaliper.rotation.x = 0.26;
  frontSteerPivot.add(fCaliper);

  // Slim 37mm KYB Gold USD forks cleanly aligned to the real R25 axle width
  [-1, 1].forEach((side) => {
    const foot = new THREE.Mesh(footBlockGeo, darkMetalMat);
    foot.position.set(side * 0.092, 0.012, 0);
    frontSteerPivot.add(foot);

    const stanchion = new THREE.Mesh(stanchionGeo, chromeMat);
    stanchion.position.set(side * 0.092, 0.145, -0.044);
    stanchion.rotation.x = -0.34;
    frontSteerPivot.add(stanchion);

    const outer = new THREE.Mesh(forkOuterGeo, goldForkMat);
    outer.position.set(side * 0.092, 0.365, -0.122);
    outer.rotation.x = -0.34;
    outer.castShadow = true;
    const seal = new THREE.Mesh(sealGeo, matteBlackMat);
    seal.position.set(side * 0.092, 0.215, -0.07);
    seal.rotation.x = -0.34;
    frontUpperForkGroup.add(outer, seal);
  });

  // =========================================================================
  // 2) REAR WHEEL (140/70-17) + SLIM MONOCROSS SWINGARM + TUCKED MONOSHOCK
  // =========================================================================
  const swingarmPivotPos = new THREE.Vector3(0, 0.355, -0.2);
  const swingarmGroup = new THREE.Group();
  swingarmGroup.name = 'R25SwingarmPivot';
  swingarmGroup.position.copy(swingarmPivotPos);
  root.add(swingarmGroup);

  const rearRelX = params.rearAxleGame.x - swingarmPivotPos.x;
  const rearRelY = params.rearAxleGame.y - swingarmPivotPos.y;
  const rearRelZ = params.rearAxleGame.z - swingarmPivotPos.z;
  const armLen = Math.hypot(rearRelY, rearRelZ);

  const rearWheelPivot = buildFactoryR25Wheel(
    params.rearWheelRadius,
    0.145,
    true,
    {
      tire: tireMat,
      rim: rimMat,
      rimTape: rimTapeMat,
      metal: satinSteelMat,
      gold: goldForkMat,
      rotor: rotorMat,
    },
    disposables,
  );
  rearWheelPivot.position.set(rearRelX, rearRelY, rearRelZ);
  swingarmGroup.add(rearWheelPivot);

  // Slim factory-style box-section steel swingarm hugging the 140 rear tire cleanly
  const armBeamGeo = new THREE.BoxGeometry(0.026, 0.056, armLen + 0.04);
  disposables.push(armBeamGeo);
  [-1, 1].forEach((side) => {
    const beam = new THREE.Mesh(armBeamGeo, darkMetalMat);
    beam.position.set(side * 0.112, -0.012, rearRelZ * 0.5);
    beam.rotation.x = 0.04;
    beam.castShadow = true;
    swingarmGroup.add(beam);
  });

  // Compact rear caliper on right side (-X)
  const rCaliperGeo = new THREE.BoxGeometry(0.036, 0.056, 0.054);
  const rCaliper = new THREE.Mesh(rCaliperGeo, caliperMat);
  rCaliper.position.set(rearRelX - 0.088, rearRelY + 0.082, rearRelZ + 0.045);
  swingarmGroup.add(rCaliper);
  disposables.push(rCaliperGeo);

  // Slim drive chain on left side (+X)
  const chainGeo = new THREE.BoxGeometry(0.012, 0.014, armLen);
  const topChain = new THREE.Mesh(chainGeo, goldForkMat);
  topChain.position.set(rearRelX + 0.084, rearRelY + 0.105, rearRelZ + 0.24);
  topChain.rotation.x = 0.05;
  swingarmGroup.add(topChain);
  disposables.push(chainGeo);

  // Compact tucked rear monoshock coil spring (visible subtly inside rear triangle)
  const monoShockGroup = new THREE.Group();
  monoShockGroup.position.set(0, 0.49, -0.34);
  monoShockGroup.rotation.x = 0.48;
  root.add(monoShockGroup);

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const a = t * 5.5 * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * 0.026, (t - 0.5) * 0.16, Math.sin(a) * 0.026));
  }
  const coilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.0065, 6, false);
  const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 10);
  const coilSpring = new THREE.Mesh(coilGeo, springRedMat);
  const damperShaft = new THREE.Mesh(shaftGeo, chromeMat);
  monoShockGroup.add(coilSpring, damperShaft);
  disposables.push(coilGeo, shaftGeo);

  // =========================================================================
  // 3) CLEAN MINIMAL OEM R25 INSTRUMENT CLUSTER (sits neatly inside GLB cowl)
  // =========================================================================
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'R25LiveCockpit';
  cockpitGroup.position.set(0, 1.015, 0.475);
  cockpitGroup.rotation.order = 'YXZ';
  cockpitGroup.rotation.y = Math.PI;
  cockpitGroup.rotation.x = -0.44;
  root.add(cockpitGroup);

  // Slim factory digital dash housing (NO giant boxy cheeks or clutter!)
  const housingGeo = new THREE.BoxGeometry(0.214, 0.106, 0.028);
  const housing = new THREE.Mesh(housingGeo, matteBlackMat);
  housing.position.set(0, 0, -0.008);
  cockpitGroup.add(housing);

  const screenGeo = new THREE.PlaneGeometry(0.194, 0.088);
  const screen = new THREE.Mesh(screenGeo, dashScreenMat);
  screen.position.set(0, -0.001, 0.0075);
  cockpitGroup.add(screen);
  disposables.push(housingGeo, screenGeo);

  // 5 subtle flush shift-light micro-LEDs across upper bezel
  const ledGeo = new THREE.BoxGeometry(0.016, 0.0045, 0.006);
  disposables.push(ledGeo);
  const shiftLedMats: THREE.MeshStandardMaterial[] = [];
  const ledColors = [0x22c55e, 0x22c55e, 0xf59e0b, 0xef4444, 0xef4444];
  for (let i = 0; i < 5; i++) {
    const lm = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      emissive: ledColors[i],
      emissiveIntensity: 0,
      roughness: 0.18,
    });
    shiftLedMats.push(lm);
    disposables.push(lm);
    const led = new THREE.Mesh(ledGeo, lm);
    led.position.set((i - 2) * 0.024, 0.048, 0.008);
    cockpitGroup.add(led);
  }

  // =========================================================================
  // 4) SLIM FAIRING-MOUNTED BLACK SPORT MIRRORS (replaces silver GLB blobs)
  // =========================================================================
  const mHeadShape = new THREE.Shape();
  mHeadShape.moveTo(0, 0);
  mHeadShape.lineTo(0.105, 0.015);
  mHeadShape.lineTo(0.125, 0.042);
  mHeadShape.lineTo(0.072, 0.062);
  mHeadShape.lineTo(0.008, 0.036);
  mHeadShape.closePath();
  const mHeadGeo = new THREE.ExtrudeGeometry(mHeadShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  mHeadGeo.center();

  const mLensShape = new THREE.Shape();
  mLensShape.moveTo(-0.048, -0.016);
  mLensShape.lineTo(0.04, -0.006);
  mLensShape.lineTo(0.052, 0.012);
  mLensShape.lineTo(0.006, 0.024);
  mLensShape.lineTo(-0.042, 0.012);
  mLensShape.closePath();
  const mLensGeo = new THREE.ShapeGeometry(mLensShape);
  const makeExtStalkGeo = (side: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.065, 0.052, -0.012),
      new THREE.Vector3(side * 0.128, 0.094, -0.025),
    ]);
    const g = new THREE.TubeGeometry(curve, 12, 0.01, 8, false);
    g.scale(1.0, 1.0, 1.3);
    return g;
  };
  const mStalkGeoL = makeExtStalkGeo(1);
  const mStalkGeoR = makeExtStalkGeo(-1);
  disposables.push(mHeadGeo, mLensGeo, mStalkGeoL, mStalkGeoR);

  [-1, 1].forEach((side) => {
    const mGroup = new THREE.Group();
    mGroup.name = side < 0 ? 'R25MirrorRight' : 'R25MirrorLeft';
    mGroup.position.set(side * 0.215, 0.96, 0.615);

    const stalk = new THREE.Mesh(side > 0 ? mStalkGeoL : mStalkGeoR, mirrorHousingMat);
    mGroup.add(stalk);

    const headPivot = new THREE.Group();
    headPivot.position.set(side * 0.145, 0.098, -0.028);
    headPivot.rotation.order = 'YXZ';
    headPivot.rotation.y = side * -0.14;
    headPivot.rotation.z = side * 0.1;

    const head = new THREE.Mesh(mHeadGeo, mirrorHousingMat);
    if (side < 0) head.scale.x = -1;
    head.castShadow = true;
    headPivot.add(head);

    const lens = new THREE.Mesh(mLensGeo, mirrorGlassMat);
    if (side < 0) lens.scale.x = -1;
    lens.position.set(0, 0.001, -0.0145);
    lens.rotation.y = Math.PI;
    headPivot.add(lens);

    mGroup.add(headPivot);
    root.add(mGroup);
  });

  // =========================================================================
  // 5) AUTHENTIC SHORT STUBBY R25 MID-SHIP UPSWEPT EXHAUST (low right side)
  // =========================================================================
  const exhaustRoot = new THREE.Group();
  exhaustRoot.name = 'R25Exhaust';
  root.add(exhaustRoot);

  // Subtle stainless/titanium heat-tint gradient (straw -> bronze -> faint blue)
  const heatCanvas = document.createElement('canvas');
  heatCanvas.width = 128;
  heatCanvas.height = 32;
  const hctx = heatCanvas.getContext('2d')!;
  const hGrad = hctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0.0, '#787e88');
  hGrad.addColorStop(0.32, '#9e8864'); // warm heat straw
  hGrad.addColorStop(0.58, '#8a6c4f'); // bronze
  hGrad.addColorStop(0.82, '#5a6e8c'); // subtle titanium blue
  hGrad.addColorStop(1.0, '#6e7684');
  hctx.fillStyle = hGrad;
  hctx.fillRect(0, 0, 128, 32);
  const heatTex = new THREE.CanvasTexture(heatCanvas);
  heatTex.colorSpace = THREE.SRGBColorSpace;
  const heatPipeMat = new THREE.MeshStandardMaterial({
    map: heatTex,
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 0.62,
  });
  disposables.push(heatTex, heatPipeMat);

  const linkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.24, -0.05),
    new THREE.Vector3(-0.19, 0.295, -0.28),
    new THREE.Vector3(-0.218, 0.382, -0.462),
  ]);
  const linkGeo = new THREE.TubeGeometry(linkCurve, 12, 0.02, 10, false);
  const linkPipe = new THREE.Mesh(linkGeo, heatPipeMat);
  exhaustRoot.add(linkPipe);

  const mufflerGroup = new THREE.Group();
  mufflerGroup.position.set(-0.222, 0.425, -0.585);
  mufflerGroup.rotation.order = 'YXZ';
  mufflerGroup.rotation.y = -0.04;
  mufflerGroup.rotation.x = 0.34; // Upswept neatly along right swingarm
  exhaustRoot.add(mufflerGroup);

  // Compact R25 stubby oval-hex matte carbon canister (0.26 m long)
  const canGeo = new THREE.CylinderGeometry(0.048, 0.038, 0.26, 6);
  canGeo.rotateX(Math.PI / 2);
  const can = new THREE.Mesh(canGeo, carbonMat);
  can.scale.set(0.82, 1.15, 1.0);
  can.castShadow = true;
  mufflerGroup.add(can);

  const tipGeo = new THREE.CylinderGeometry(0.034, 0.044, 0.055, 10);
  tipGeo.rotateX(Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, heatPipeMat);
  tip.position.z = -0.155;
  mufflerGroup.add(tip);

  const innerGeo = new THREE.CircleGeometry(0.028, 12);
  innerGeo.rotateY(Math.PI);
  const innerMat = new THREE.MeshBasicMaterial({color: 0x050608});
  const inner = new THREE.Mesh(innerGeo, innerMat);
  inner.position.z = -0.184;
  mufflerGroup.add(inner);

  // Compact exhaust flame & dynamic pop glow right at muffler outlet
  const flameOuterGeo = new THREE.ConeGeometry(0.046, 0.4, 10);
  flameOuterGeo.rotateX(-Math.PI / 2);
  const boostFlameOuter = new THREE.Mesh(flameOuterGeo, flameOuterMat);
  boostFlameOuter.position.z = -0.38;
  boostFlameOuter.visible = false;

  const flameCoreGeo = new THREE.ConeGeometry(0.024, 0.26, 8);
  flameCoreGeo.rotateX(-Math.PI / 2);
  const boostFlameCore = new THREE.Mesh(flameCoreGeo, flameCoreMat);
  boostFlameCore.position.z = -0.31;
  boostFlameCore.visible = false;

  const exhaustLight = new THREE.PointLight(0x38bdf8, 0, 3.2, 2);
  exhaustLight.position.set(0, 0, -0.3);
  mufflerGroup.add(boostFlameOuter, boostFlameCore, exhaustLight);

  disposables.push(linkGeo, canGeo, tipGeo, innerGeo, innerMat, flameOuterGeo, flameCoreGeo);

  // =========================================================================
  // 6) CLEAN SUBTLE FACTORY LIGHTING & TAIL TIDY (NO MotoGP wings or boxy cowls)
  // =========================================================================
  const drlGeo = new THREE.BoxGeometry(0.095, 0.014, 0.022);
  disposables.push(drlGeo);
  [-1, 1].forEach((side) => {
    const drl = new THREE.Mesh(drlGeo, headlightMat);
    drl.position.set(side * 0.098, 0.785, 0.825);
    drl.rotation.z = side * -0.26;
    drl.rotation.y = side * 0.22;
    root.add(drl);
  });

  // Flush compact rear LED tail light bar nestled cleanly into GLB tail
  const tailBarGeo = new THREE.BoxGeometry(0.145, 0.02, 0.022);
  const tailBar = new THREE.Mesh(tailBarGeo, tailLightMat);
  tailBar.position.set(0, 0.912, -0.945);
  tailBar.rotation.x = -0.22;
  root.add(tailBar);

  // Clean under-tail mount cap closing the seam above the license plate hanger
  const tidyCapGeo = new THREE.BoxGeometry(0.13, 0.032, 0.09);
  const tidyCap = new THREE.Mesh(tidyCapGeo, matteBlackMat);
  tidyCap.position.set(0, 0.875, -0.925);
  tidyCap.rotation.x = -0.18;
  root.add(tidyCap);

  // Properly rearward-angled fender eliminator (tail tidy) arm + flush plate backing
  const tidyArmGeo = new THREE.BoxGeometry(0.044, 0.145, 0.016);
  const tidyArm = new THREE.Mesh(tidyArmGeo, matteBlackMat);
  tidyArm.position.set(0, 0.815, -0.975);
  tidyArm.rotation.x = -0.45;
  root.add(tidyArm);

  const plateBackGeo = new THREE.BoxGeometry(0.182, 0.104, 0.008);
  const plateBack = new THREE.Mesh(plateBackGeo, matteBlackMat);
  plateBack.position.set(0, 0.768, -1.015);
  plateBack.rotation.x = -0.45;
  root.add(plateBack);

  const plateGeo = new THREE.BoxGeometry(0.174, 0.096, 0.006);
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.766, -1.021);
  plateMesh.rotation.x = -0.45;
  root.add(plateMesh);

  // Slim connected rear LED blinker stalks (NO floating pods!)
  const rStalkGeo = new THREE.BoxGeometry(0.24, 0.01, 0.014);
  const rStalk = new THREE.Mesh(rStalkGeo, matteBlackMat);
  rStalk.position.set(0, 0.822, -0.975);
  root.add(rStalk);

  const rSigGeo = new THREE.BoxGeometry(0.032, 0.014, 0.018);
  disposables.push(tailBarGeo, tidyCapGeo, tidyArmGeo, plateBackGeo, plateGeo, rStalkGeo, rSigGeo);
  [-1, 1].forEach((side) => {
    const rPod = new THREE.Mesh(rSigGeo, amberSignalMat);
    rPod.position.set(side * 0.132, 0.822, -0.975);
    root.add(rPod);
  });

  // Subtle underglow activated only at sunset/night
  const underglowLight = new THREE.PointLight(0x1668ff, 0, 3.2, 2);
  underglowLight.position.set(0, 0.22, 0.0);
  root.add(underglowLight);

  return {
    root,
    frontSteerPivot,
    frontWheelPivot,
    rearWheelPivot,
    cockpitGroup,
    tailLightMat,
    headlightMat,
    shiftLedMats,
    boostFlameOuter,
    boostFlameCore,
    exhaustLight,
    underglowLight,
    setNightMode(mode) {
      if (mode === 'night') {
        headlightMat.emissiveIntensity = 3.4;
        underglowLight.intensity = 2.0;
        rimTapeMat.emissiveIntensity = 0.85;
      } else if (mode === 'sunset') {
        headlightMat.emissiveIntensity = 2.4;
        underglowLight.intensity = 0.65;
        rimTapeMat.emissiveIntensity = 0.45;
      } else {
        headlightMat.emissiveIntensity = 1.65;
        underglowLight.intensity = 0;
        rimTapeMat.emissiveIntensity = 0.22;
      }
    },
    updateState({
      wheelSpin,
      steerAngle,
      braking,
      boosting,
      rpmNormalized,
      shiftPop,
      exhaustPop,
      frontSuspComp,
      rearSuspComp,
    }) {
      frontWheelPivot.rotation.x = wheelSpin;
      rearWheelPivot.rotation.x = wheelSpin;
      frontSteerPivot.rotation.y = steerAngle * 0.4;

      // Clean KYB USD front fork & rear Monocross swingarm suspension travel
      frontSteerPivot.position.y = params.frontAxleGame.y + frontSuspComp * 0.82;
      frontUpperForkGroup.position.y = -frontSuspComp * 0.9;

      swingarmGroup.rotation.x = -rearSuspComp * 2.0;
      coilSpring.scale.y = Math.max(0.72, 1.0 - rearSuspComp * 2.8);

      tailLightMat.emissiveIntensity = braking ? 3.8 : 1.1;

      const activePop = Math.max(shiftPop, exhaustPop);
      const popFlash = activePop > 0.24;
      const showFlame = boosting || popFlash;
      boostFlameOuter.visible = showFlame;
      boostFlameCore.visible = showFlame;

      if (showFlame) {
        const flicker = boosting
          ? 0.85 + Math.random() * 0.58
          : 0.5 + activePop * 0.9;
        flameOuterMat.color.setHex(boosting ? 0x2563eb : Math.random() > 0.4 ? 0xf97316 : 0xfacc15);
        boostFlameOuter.scale.set(1.0 + activePop * 0.22, 1.0 + activePop * 0.22, flicker);
        boostFlameCore.scale.set(0.92, 0.92, flicker * 0.92);
        exhaustLight.color.setHex(boosting ? 0x38bdf8 : 0xfb923c);
        exhaustLight.intensity = boosting ? 2.8 + Math.random() * 1.4 : activePop * 3.8;
      } else {
        exhaustLight.intensity = 0;
      }

      const flash = rpmNormalized > 0.93 && Math.floor(performance.now() / 75) % 2 === 0;
      for (let i = 0; i < shiftLedMats.length; i++) {
        const threshold = 0.54 + i * 0.095;
        shiftLedMats[i].emissiveIntensity = flash || rpmNormalized >= threshold ? 3.2 : 0;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      disposables.length = 0;
    },
  };
}
