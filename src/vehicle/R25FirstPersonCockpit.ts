import * as THREE from 'three';

export interface FirstPersonCockpitRig {
  root: THREE.Group;
  updateState: (params: {
    steerAngle: number;
    rpmNormalized: number;
    braking: boolean;
  }) => void;
  setNightMode: (mode: 'day' | 'sunset' | 'night') => void;
  dispose: () => void;
}

function createMicroGrainTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#12161e';
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const px = img.data;
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < px.length; i += 4) {
    const n = Math.floor((rand() - 0.5) * 14);
    px[i] = Math.max(8, Math.min(34, 18 + n));
    px[i + 1] = Math.max(10, Math.min(38, 22 + n));
    px[i + 2] = Math.max(14, Math.min(46, 30 + n));
    px[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createCarbonWeaveTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#10141a';
  ctx.fillRect(0, 0, size, size);
  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const parity = ((x / cell) + (y / cell)) % 2;
      const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (parity === 0) {
        g.addColorStop(0, '#2c3340');
        g.addColorStop(0.5, '#181c24');
        g.addColorStop(1, '#0d1016');
      } else {
        g.addColorStop(0, '#12161c');
        g.addColorStop(0.5, '#28303c');
        g.addColorStop(1, '#12171f');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createDiamondGripTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#101318';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#252c36';
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createMirrorGlassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, '#1e3a5f'); // deep tinted sky reflection
  grad.addColorStop(0.46, '#3b5878'); // cool horizon
  grad.addColorStop(0.5, '#0f1724'); // horizon line
  grad.addColorStop(0.56, '#1c222d'); // dark asphalt behind
  grad.addColorStop(1.0, '#0d1117');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);
  // Subtle diagonal glass highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(18, 64);
  ctx.lineTo(54, 0);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dedicated high-detail First-Person Yamaha YZF-R25 Cockpit.
 * Shown ONLY in 'rider' camera mode (while the low-poly Meshy GLB exterior is hidden)
 * so the rider sees zero melted triangles, zero gaps, and razor-sharp geometry.
 *
 * Coordinate convention (inside leanPivot):
 * +Z = forward, +Y = up, +X = rider's LEFT, -X = rider's RIGHT.
 * Rider camera eye sits at (0, 1.24, 0.08) looking toward (0, -0.10, +1).
 */
export function buildR25FirstPersonCockpit(
  dashTexture: THREE.CanvasTexture,
): FirstPersonCockpitRig {
  const disposables: Array<{dispose: () => void}> = [];
  const root = new THREE.Group();
  root.name = 'R25FirstPersonCockpit';
  root.visible = false;

  const grainTex = createMicroGrainTexture();
  const carbonTex = createCarbonWeaveTexture();
  const gripTex = createDiamondGripTexture();
  const mirrorTex = createMirrorGlassTexture();
  disposables.push(grainTex, carbonTex, gripTex, mirrorTex);

  const iconBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x0646f0,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.65,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    map: grainTex,
    bumpMap: grainTex,
    bumpScale: 0.0014,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.24,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.14,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.45,
  });
  const yokeAluMat = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.32,
    metalness: 0.68,
    envMapIntensity: 0.48,
  });
  const billetMat = new THREE.MeshStandardMaterial({
    color: 0xb0bac9,
    roughness: 0.24,
    metalness: 0.82,
    envMapIntensity: 0.62,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a12e,
    roughness: 0.26,
    metalness: 0.85,
    envMapIntensity: 0.66,
  });
  const blueAnoMat = new THREE.MeshStandardMaterial({
    color: 0x1668ff,
    roughness: 0.24,
    metalness: 0.72,
    envMapIntensity: 0.56,
  });
  const redSwitchMat = new THREE.MeshStandardMaterial({
    color: 0xe11d2e,
    roughness: 0.34,
    metalness: 0.1,
    envMapIntensity: 0.28,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x0e1116,
    roughness: 0.9,
    metalness: 0.03,
    envMapIntensity: 0.16,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    map: gripTex,
    bumpMap: gripTex,
    bumpScale: 0.0024,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.14,
  });
  const fluidCupMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a448,
    transparent: true,
    opacity: 0.78,
    roughness: 0.18,
    clearcoat: 0.7,
    clearcoatRoughness: 0.1,
  });
  const windscreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1f33,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  const mirrorShellMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.34,
    metalness: 0.22,
    envMapIntensity: 0.32,
  });
  const mirrorGlassMat = new THREE.MeshBasicMaterial({
    map: mirrorTex,
    side: THREE.DoubleSide,
  });
  const dashScreenMat = new THREE.MeshBasicMaterial({
    map: dashTexture,
  });
  const screenSheenMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    transparent: true,
    opacity: 0.06,
    roughness: 0.08,
    metalness: 0.08,
    depthWrite: false,
  });

  disposables.push(
    iconBlueMat,
    polymerMat,
    carbonMat,
    yokeAluMat,
    billetMat,
    goldMat,
    blueAnoMat,
    redSwitchMat,
    rubberMat,
    gripMat,
    fluidCupMat,
    windscreenMat,
    mirrorShellMat,
    mirrorGlassMat,
    dashScreenMat,
    screenSheenMat,
  );

  // =========================================================================
  // 1) SOLID SCULPTED ICON BLUE FUEL TANK + CENTER PAD + CNC FUEL CAP
  //    Seals the entire lower cockpit view cleanly with smooth curved surfaces!
  // =========================================================================
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.08, 0.72);
  tankShape.lineTo(-0.08, 0.94);
  tankShape.quadraticCurveTo(0.18, 1.02, 0.34, 0.99);
  tankShape.quadraticCurveTo(0.45, 0.96, 0.50, 0.88);
  tankShape.lineTo(0.50, 0.72);
  tankShape.closePath();

  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
  });
  tankGeo.center();
  // Rotate so shape X runs along +Z (forward) and extrusion depth runs along X (width)
  tankGeo.rotateY(-Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, iconBlueMat);
  tank.position.set(0, 0.865, 0.21);
  tank.castShadow = true;
  tank.receiveShadow = true;
  root.add(tank);

  // Sculpted beveled matte-black center tank strip + contoured knee grip cheeks
  const stripShape = new THREE.Shape();
  stripShape.moveTo(-0.056, -0.175);
  stripShape.quadraticCurveTo(-0.068, 0, -0.05, 0.175);
  stripShape.lineTo(0.05, 0.175);
  stripShape.quadraticCurveTo(0.068, 0, 0.056, -0.175);
  stripShape.closePath();
  const tankStripGeo = new THREE.ExtrudeGeometry(stripShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  tankStripGeo.center();
  tankStripGeo.rotateX(Math.PI / 2);
  const tankStrip = new THREE.Mesh(tankStripGeo, polymerMat);
  tankStrip.position.set(0, 0.99, 0.22);
  tankStrip.rotation.x = 0.08;
  root.add(tankStrip);

  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(-0.15, -0.065);
  cheekShape.quadraticCurveTo(0, -0.08, 0.15, -0.05);
  cheekShape.quadraticCurveTo(0.165, 0.02, 0.11, 0.072);
  cheekShape.quadraticCurveTo(-0.02, 0.085, -0.14, 0.052);
  cheekShape.closePath();
  const kneeCheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  kneeCheekGeo.center();
  kneeCheekGeo.rotateY(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(kneeCheekGeo, polymerMat);
    cheek.position.set(side * 0.236, 0.892, 0.24);
    cheek.rotation.z = side * 0.18;
    cheek.rotation.y = side * -0.06;
    root.add(cheek);
  });

  // Subtle tuning-fork tank emblem ring + inner bars forward of the fuel cap
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0, 0.993, 0.348);
  emblemGroup.rotation.x = -Math.PI / 2 + 0.09;
  const emblemOuterGeo = new THREE.RingGeometry(0.019, 0.023, 28);
  const emblemBackGeo = new THREE.CircleGeometry(0.02, 24);
  const emblemForkGeo = new THREE.BoxGeometry(0.0032, 0.03, 0.0022);
  emblemGroup.add(
    new THREE.Mesh(emblemBackGeo, rubberMat),
    new THREE.Mesh(emblemOuterGeo, billetMat),
  );
  for (let i = 0; i < 3; i++) {
    const fork = new THREE.Mesh(emblemForkGeo, billetMat);
    fork.rotation.z = (i * Math.PI * 2) / 3;
    fork.position.z = 0.0014;
    emblemGroup.add(fork);
  }
  root.add(emblemGroup);

  // CNC Machined Aluminum Fuel Filler Cap flush on tank crown
  const capOuterGeo = new THREE.CylinderGeometry(0.056, 0.06, 0.012, 24);
  const capOuter = new THREE.Mesh(capOuterGeo, billetMat);
  capOuter.position.set(0, 1.004, 0.25);
  capOuter.rotation.x = 0.1;
  const capInnerGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.015, 20);
  const capInner = new THREE.Mesh(capInnerGeo, blueAnoMat);
  capInner.position.set(0, 1.006, 0.25);
  capInner.rotation.x = 0.1;
  const boltGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.017, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(boltGeo, rubberMat);
    b.position.set(Math.cos(a) * 0.046, 1.005, 0.25 + Math.sin(a) * 0.046);
    root.add(b);
  }
  root.add(capOuter, capInner);
  disposables.push(
    tankGeo,
    tankStripGeo,
    kneeCheekGeo,
    emblemOuterGeo,
    emblemBackGeo,
    emblemForkGeo,
    capOuterGeo,
    capInnerGeo,
    boltGeo,
  );

  // =========================================================================
  // 2) COMPLETELY SEALED INNER FAIRING TUB & UPPER ICON BLUE NOSE COWL
  // =========================================================================
  // Solid lower bulkhead closing the entire cavity between tank and nose stay
  const bulkheadGeo = new THREE.BoxGeometry(0.66, 0.28, 0.34);
  const bulkhead = new THREE.Mesh(bulkheadGeo, polymerMat);
  bulkhead.position.set(0, 0.89, 0.56);
  bulkhead.rotation.x = 0.26;
  root.add(bulkhead);

  // Smooth beveled side inner fairing walls seamlessly joining tank shoulders to upper nose
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-0.2, -0.11);
  wallShape.lineTo(0.2, -0.09);
  wallShape.quadraticCurveTo(0.215, 0.06, 0.17, 0.115);
  wallShape.quadraticCurveTo(0.0, 0.135, -0.18, 0.095);
  wallShape.closePath();
  const sideWallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  sideWallGeo.center();
  sideWallGeo.rotateY(Math.PI / 2);

  const rimShape = new THREE.Shape();
  rimShape.moveTo(-0.165, -0.028);
  rimShape.quadraticCurveTo(0.0, -0.036, 0.165, -0.02);
  rimShape.quadraticCurveTo(0.175, 0.016, 0.15, 0.03);
  rimShape.quadraticCurveTo(0.0, 0.04, -0.155, 0.024);
  rimShape.closePath();
  const blueRimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.01,
    bevelSegments: 3,
  });
  blueRimGeo.center();
  blueRimGeo.rotateY(Math.PI / 2);

  const fairingBoltGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 6);
  [-1, 1].forEach((side) => {
    const wall = new THREE.Mesh(sideWallGeo, polymerMat);
    wall.position.set(side * 0.255, 0.99, 0.52);
    wall.rotation.y = side * 0.18;
    wall.rotation.z = side * -0.22;
    root.add(wall);

    // Glossy Icon Blue painted upper fairing edge framing left & right of cockpit
    const rim = new THREE.Mesh(blueRimGeo, iconBlueMat);
    rim.position.set(side * 0.25, 1.085, 0.62);
    rim.rotation.order = 'YXZ';
    rim.rotation.y = side * 0.28;
    rim.rotation.x = 0.36;
    rim.rotation.z = side * -0.24;
    root.add(rim);

    // Small CNC fairing fasteners recessed on inner panel trim
    [0.54, 0.65].forEach((bz, idx) => {
      const fb = new THREE.Mesh(fairingBoltGeo, billetMat);
      fb.position.set(side * (0.238 - idx * 0.012), 1.045 + idx * 0.016, bz);
      fb.rotation.z = side * -0.65;
      root.add(fb);
    });
  });

  // Curved beveled front fairing stay panel closing the nose lip beneath windscreen
  const noseLipShape = new THREE.Shape();
  noseLipShape.moveTo(-0.22, -0.042);
  noseLipShape.quadraticCurveTo(0, -0.056, 0.22, -0.042);
  noseLipShape.quadraticCurveTo(0.235, 0.02, 0.205, 0.046);
  noseLipShape.quadraticCurveTo(0, 0.058, -0.205, 0.046);
  noseLipShape.closePath();
  const noseLipGeo = new THREE.ExtrudeGeometry(noseLipShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  noseLipGeo.center();
  const noseLip = new THREE.Mesh(noseLipGeo, iconBlueMat);
  noseLip.position.set(0, 1.095, 0.72);
  noseLip.rotation.x = 0.42;
  root.add(noseLip);
  disposables.push(bulkheadGeo, sideWallGeo, blueRimGeo, fairingBoltGeo, noseLipGeo);

  // =========================================================================
  // 3) STEERABLE TRIPLE CLAMP, GOLD KYB FORK CAPS, CLIP-ONS, GRIPS & LEVERS
  // =========================================================================
  const steerGroup = new THREE.Group();
  steerGroup.name = 'FirstPersonSteerRig';
  steerGroup.position.set(0, 1.01, 0.445);
  root.add(steerGroup);

  // Sculpted dark anodized top yoke (triple clamp)
  const yokeShape = new THREE.Shape();
  yokeShape.moveTo(-0.155, -0.02);
  yokeShape.lineTo(-0.13, 0.036);
  yokeShape.lineTo(0.13, 0.036);
  yokeShape.lineTo(0.155, -0.02);
  yokeShape.lineTo(0.08, -0.048);
  yokeShape.lineTo(-0.08, -0.048);
  yokeShape.closePath();
  const yokeGeo = new THREE.ExtrudeGeometry(yokeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  yokeGeo.center();
  yokeGeo.rotateX(Math.PI / 2 - 0.14);
  const yoke = new THREE.Mesh(yokeGeo, yokeAluMat);
  steerGroup.add(yoke);

  // Carbon center triple-clamp protector pad
  const padGeo = new THREE.BoxGeometry(0.15, 0.01, 0.068);
  const pad = new THREE.Mesh(padGeo, carbonMat);
  pad.position.set(0, 0.014, 0.002);
  pad.rotation.x = -0.14;
  steerGroup.add(pad);

  // Blue anodized steering stem nut
  const stemNutGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.018, 6);
  const stemNut = new THREE.Mesh(stemNutGeo, blueAnoMat);
  stemNut.position.set(0, 0.022, -0.004);
  stemNut.rotation.x = -0.14;
  steerGroup.add(stemNut);

  // Recessed ignition switch barrel + key head
  const ignGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.022, 18);
  const ign = new THREE.Mesh(ignGeo, rubberMat);
  ign.position.set(0, 0.02, 0.046);
  ign.rotation.x = -0.14;
  const keyGeo = new THREE.BoxGeometry(0.022, 0.028, 0.007);
  const keyHead = new THREE.Mesh(keyGeo, rubberMat);
  keyHead.position.set(0, 0.042, 0.046);
  keyHead.rotation.y = 0.28;
  steerGroup.add(ign, keyHead);

  // Anodized gold KYB 37mm USD fork top caps + blue preload adjusters
  const forkCapGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.022, 16);
  const preloadGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.016, 6);
  [-0.116, 0.116].forEach((fx) => {
    const cap = new THREE.Mesh(forkCapGeo, goldMat);
    cap.position.set(fx, 0.018, 0.012);
    cap.rotation.x = -0.14;
    const pre = new THREE.Mesh(preloadGeo, blueAnoMat);
    pre.position.set(fx, 0.032, 0.01);
    pre.rotation.x = -0.14;
    steerGroup.add(cap, pre);
  });

  // Clip-on racing handlebars (+X = rider's LEFT, -X = rider's RIGHT)
  const tubeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.24, 14);
  tubeGeo.rotateZ(Math.PI / 2);
  const gripGeo = new THREE.CylinderGeometry(0.0175, 0.0175, 0.135, 18);
  gripGeo.rotateZ(Math.PI / 2);
  const flangeGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.009, 18);
  flangeGeo.rotateZ(Math.PI / 2);

  // Rounded beveled switch cube housing (no harsh 90-degree bricks)
  const cubeShape = new THREE.Shape();
  cubeShape.moveTo(-0.016, -0.024);
  cubeShape.lineTo(0.016, -0.024);
  cubeShape.quadraticCurveTo(0.025, -0.024, 0.025, -0.015);
  cubeShape.lineTo(0.025, 0.015);
  cubeShape.quadraticCurveTo(0.025, 0.024, 0.016, 0.024);
  cubeShape.lineTo(-0.016, 0.024);
  cubeShape.quadraticCurveTo(-0.025, 0.024, -0.025, 0.015);
  cubeShape.lineTo(-0.025, -0.015);
  cubeShape.quadraticCurveTo(-0.025, -0.024, -0.016, -0.024);
  const cubeGeo = new THREE.ExtrudeGeometry(cubeShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  cubeGeo.center();
  cubeGeo.rotateY(Math.PI / 2);

  const btnGeo = new THREE.BoxGeometry(0.015, 0.013, 0.011);
  const perchGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.032, 14);
  const dialGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12);

  // Ergonomic curved & beveled CNC lever profile (+X direction)
  const leverShape = new THREE.Shape();
  leverShape.moveTo(0, -0.008);
  leverShape.lineTo(0.028, -0.008);
  leverShape.quadraticCurveTo(0.075, -0.002, 0.132, 0.014);
  leverShape.lineTo(0.132, 0.022);
  leverShape.quadraticCurveTo(0.075, 0.007, 0.028, 0.007);
  leverShape.lineTo(0, 0.008);
  leverShape.closePath();
  const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0018,
    bevelSegments: 2,
  });
  leverGeo.rotateX(Math.PI / 2);

  const ballGeo = new THREE.SphereGeometry(0.0085, 12, 12);
  const barEndGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.034, 18);
  barEndGeo.rotateZ(Math.PI / 2);

  [-1, 1].forEach((side) => {
    const clip = new THREE.Group();
    clip.position.set(side * 0.118, 0.008, 0.008);
    clip.rotation.order = 'YXZ';
    clip.rotation.y = side * 0.22; // swept naturally toward rider
    clip.rotation.z = side * -0.09; // clear, visible sportbike clip-on stance

    const tube = new THREE.Mesh(tubeGeo, billetMat);
    tube.position.x = side * 0.095;
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.x = side * 0.155;
    const flange = new THREE.Mesh(flangeGeo, rubberMat);
    flange.position.x = side * 0.092;
    const cube = new THREE.Mesh(cubeGeo, polymerMat);
    cube.position.x = side * 0.068;
    // Right switch cube (-X) gets red engine kill switch; left (+X) gets blue accent
    const btn = new THREE.Mesh(btnGeo, side < 0 ? redSwitchMat : blueAnoMat);
    btn.position.set(side * 0.068, 0.014, -0.025);
    const perch = new THREE.Mesh(perchGeo, yokeAluMat);
    perch.position.set(side * 0.092, 0, 0.024);
    const dial = new THREE.Mesh(dialGeo, blueAnoMat);
    dial.position.set(side * 0.106, 0.014, 0.035);

    const lever = new THREE.Mesh(leverGeo, billetMat);
    if (side < 0) lever.scale.x = -1;
    lever.position.set(side * 0.094, 0.001, 0.04);
    lever.rotation.y = side * -0.06;

    const ball = new THREE.Mesh(ballGeo, billetMat);
    ball.position.set(side * 0.224, -0.002, 0.064);
    const barEnd = new THREE.Mesh(barEndGeo, blueAnoMat);
    barEnd.position.x = side * 0.232;

    clip.add(tube, grip, flange, cube, btn, perch, dial, lever, ball, barEnd);
    steerGroup.add(clip);
  });

  // Translucent front brake fluid reservoir cup on rider's RIGHT (-X) + inner fluid tint
  const cupGeo = new THREE.CylinderGeometry(0.02, 0.018, 0.038, 18);
  const cupFluidGeo = new THREE.CylinderGeometry(0.0165, 0.0155, 0.024, 16);
  const cupFluidMat = new THREE.MeshStandardMaterial({
    color: 0xc28b22,
    roughness: 0.22,
    metalness: 0.05,
  });
  disposables.push(cupFluidMat);
  const cupLidGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.009, 18);
  const stayGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8);
  const cup = new THREE.Mesh(cupGeo, fluidCupMat);
  cup.position.set(-0.175, 0.072, 0.045);
  const cupFluid = new THREE.Mesh(cupFluidGeo, cupFluidMat);
  cupFluid.position.set(-0.175, 0.066, 0.045);
  const cupLid = new THREE.Mesh(cupLidGeo, polymerMat);
  cupLid.position.set(-0.175, 0.094, 0.045);
  const cupStay = new THREE.Mesh(stayGeo, yokeAluMat);
  cupStay.position.set(-0.175, 0.038, 0.04);
  steerGroup.add(cupFluid, cup, cupLid, cupStay);

  disposables.push(
    yokeGeo,
    padGeo,
    stemNutGeo,
    ignGeo,
    keyGeo,
    forkCapGeo,
    preloadGeo,
    tubeGeo,
    gripGeo,
    flangeGeo,
    cubeGeo,
    btnGeo,
    perchGeo,
    dialGeo,
    leverGeo,
    ballGeo,
    barEndGeo,
    cupGeo,
    cupFluidGeo,
    cupLidGeo,
    stayGeo,
  );

  // =========================================================================
  // 4) RAZOR-SHARP RECESSED 1024x512 OEM TFT INSTRUMENT CLUSTER
  // =========================================================================
  const dashPivot = new THREE.Group();
  dashPivot.position.set(0, 1.055, 0.565);
  // Tilted upward to face the rider's eyes (-Z) cleanly with zero distortion
  dashPivot.rotation.order = 'YXZ';
  dashPivot.rotation.y = Math.PI;
  dashPivot.rotation.x = -0.34;
  root.add(dashPivot);

  const bezelShape = new THREE.Shape();
  bezelShape.moveTo(-0.106, -0.062);
  bezelShape.lineTo(0.106, -0.062);
  bezelShape.quadraticCurveTo(0.124, -0.062, 0.124, -0.044);
  bezelShape.lineTo(0.124, 0.044);
  bezelShape.quadraticCurveTo(0.124, 0.062, 0.106, 0.062);
  bezelShape.lineTo(-0.106, 0.062);
  bezelShape.quadraticCurveTo(-0.124, 0.062, -0.124, 0.044);
  bezelShape.lineTo(-0.124, -0.044);
  bezelShape.quadraticCurveTo(-0.124, -0.062, -0.106, -0.062);
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  bezelGeo.center();
  const bezel = new THREE.Mesh(bezelGeo, polymerMat);
  bezel.position.set(0, 0, -0.008);
  dashPivot.add(bezel);

  const gasketGeo = new THREE.BoxGeometry(0.226, 0.11, 0.012);
  const gasket = new THREE.Mesh(gasketGeo, rubberMat);
  gasket.position.set(0, 0, 0.008);
  dashPivot.add(gasket);

  // Carbon anti-glare visor hood overhanging top edge of TFT
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.132, -0.006);
  hoodShape.lineTo(-0.116, 0.022);
  hoodShape.lineTo(0.116, 0.022);
  hoodShape.lineTo(0.132, -0.006);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.062,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  hoodGeo.center();
  const hood = new THREE.Mesh(hoodGeo, carbonMat);
  hood.position.set(0, 0.062, 0.02);
  dashPivot.add(hood);

  // Live crisp 1024x512 OLED TFT screen
  const screenGeo = new THREE.PlaneGeometry(0.214, 0.102);
  const screen = new THREE.Mesh(screenGeo, dashScreenMat);
  screen.position.set(0, -0.001, 0.0155);
  dashPivot.add(screen);

  // Subtle recessed glass cover sheen
  const glassCover = new THREE.Mesh(screenGeo, screenSheenMat);
  glassCover.position.set(0, -0.001, 0.0168);
  dashPivot.add(glassCover);

  // 5 flush progressive shift-light micro-LEDs across upper brow
  const ledGeo = new THREE.BoxGeometry(0.018, 0.0048, 0.006);
  const shiftLedMats: THREE.MeshStandardMaterial[] = [];
  const ledColors = [0x22c55e, 0x22c55e, 0xf59e0b, 0xef4444, 0xef4444];
  for (let i = 0; i < 5; i++) {
    const lm = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      emissive: ledColors[i],
      emissiveIntensity: 0,
      roughness: 0.16,
    });
    shiftLedMats.push(lm);
    disposables.push(lm);
    const led = new THREE.Mesh(ledGeo, lm);
    led.position.set((i - 2) * 0.028, 0.055, 0.022);
    dashPivot.add(led);
  }
  disposables.push(bezelGeo, gasketGeo, hoodGeo, screenGeo, ledGeo);

  // =========================================================================
  // 5) CRYSTAL-CLEAR LIGHT-SMOKE DOUBLE-BUBBLE WINDSCREEN + BLACK FRIT SEAL
  // =========================================================================
  const wsGeo = new THREE.CylinderGeometry(0.245, 0.275, 0.26, 28, 1, true, -0.96, 1.92);
  const ws = new THREE.Mesh(wsGeo, windscreenMat);
  // Convex arch bulges forward (+Z) and slopes smoothly back over the TFT hood
  ws.position.set(0, 1.03, 0.44);
  ws.rotation.order = 'YXZ';
  ws.rotation.y = 0;
  ws.rotation.x = -0.58;
  root.add(ws);

  // Ceramic-frit edge seal parented directly to windscreen so it hugs the rim perfectly
  const fritGeo = new THREE.TorusGeometry(0.245, 0.008, 8, 28, 1.92);
  const frit = new THREE.Mesh(fritGeo, rubberMat);
  frit.position.set(0, 0.13, 0);
  frit.rotation.set(Math.PI / 2, 0, Math.PI * 0.5 - 0.96);
  ws.add(frit);
  disposables.push(wsGeo, fritGeo);

  // =========================================================================
  // 6) SLEEK FAIRING-MOUNTED MATTE-BLACK AERO MIRRORS (NO SILVER BLOBS!)
  // =========================================================================
  const mHeadShape = new THREE.Shape();
  mHeadShape.moveTo(0, 0);
  mHeadShape.lineTo(0.112, 0.016);
  mHeadShape.lineTo(0.132, 0.044);
  mHeadShape.lineTo(0.078, 0.066);
  mHeadShape.lineTo(0.008, 0.04);
  mHeadShape.closePath();
  const mHeadGeo = new THREE.ExtrudeGeometry(mHeadShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  mHeadGeo.center();

  const mLensShape = new THREE.Shape();
  mLensShape.moveTo(-0.052, -0.018);
  mLensShape.lineTo(0.044, -0.007);
  mLensShape.lineTo(0.055, 0.013);
  mLensShape.lineTo(0.006, 0.026);
  mLensShape.lineTo(-0.045, 0.013);
  mLensShape.closePath();
  const mLensGeo = new THREE.ShapeGeometry(mLensShape);
  mLensGeo.computeBoundingBox();
  if (mLensGeo.boundingBox) {
    const bb = mLensGeo.boundingBox;
    const uvAttr = mLensGeo.getAttribute('uv') as THREE.BufferAttribute;
    const spanX = Math.max(1e-4, bb.max.x - bb.min.x);
    const spanY = Math.max(1e-4, bb.max.y - bb.min.y);
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(
        i,
        (uvAttr.getX(i) - bb.min.x) / spanX,
        (uvAttr.getY(i) - bb.min.y) / spanY,
      );
    }
    uvAttr.needsUpdate = true;
  }
  // Sculpted curved aero mirror stalks (replaces rigid flat boxes)
  const makeStalkGeo = (side: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.048, 0.056, -0.008),
      new THREE.Vector3(side * 0.095, 0.092, -0.016),
    ]);
    const g = new THREE.TubeGeometry(curve, 12, 0.0105, 8, false);
    g.scale(1.0, 1.0, 1.35);
    return g;
  };
  const mStalkGeoL = makeStalkGeo(1);
  const mStalkGeoR = makeStalkGeo(-1);
  const mBaseGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.024, 14);
  disposables.push(mHeadGeo, mLensGeo, mStalkGeoL, mStalkGeoR, mBaseGeo);

  [-1, 1].forEach((side) => {
    const mg = new THREE.Group();
    // Framed clearly inside BOTH widescreen & narrow mobile aspect ratios
    mg.position.set(side * 0.19, 1.095, 0.645);

    const base = new THREE.Mesh(mBaseGeo, mirrorShellMat);
    base.rotation.z = side * -0.36;
    mg.add(base);

    const stalk = new THREE.Mesh(side > 0 ? mStalkGeoL : mStalkGeoR, mirrorShellMat);
    mg.add(stalk);

    const headPivot = new THREE.Group();
    headPivot.position.set(side * 0.108, 0.096, -0.018);
    headPivot.rotation.order = 'YXZ';
    headPivot.rotation.y = side * -0.18;
    headPivot.rotation.z = side * 0.08;

    const head = new THREE.Mesh(mHeadGeo, mirrorShellMat);
    if (side < 0) head.scale.x = -1;
    headPivot.add(head);

    const lens = new THREE.Mesh(mLensGeo, mirrorGlassMat);
    if (side < 0) lens.scale.x = -1;
    lens.position.set(0, 0.002, -0.016);
    lens.rotation.y = Math.PI;
    headPivot.add(lens);

    mg.add(headPivot);
    root.add(mg);
  });

  // Subtle ambient instrument glow for night rides
  const cockpitGlow = new THREE.PointLight(0x2563eb, 0, 1.4, 2);
  cockpitGlow.position.set(0, 1.12, 0.44);
  root.add(cockpitGlow);

  return {
    root,
    updateState({steerAngle, rpmNormalized, braking}) {
      const now = performance.now();
      // Subtle organic inline-twin engine micro-vibration scaled by RPM
      const vibAmp = 0.00045 + rpmNormalized * 0.00095;
      const vibY = Math.sin(now * 0.085) * vibAmp;
      const vibX = Math.cos(now * 0.113) * vibAmp * 0.55;
      const brakeDive = braking ? -0.0028 : 0;

      // Real interactive steering of triple clamp, clip-ons, grips, levers & brake cup
      steerGroup.rotation.y = steerAngle * 0.58;
      steerGroup.position.set(vibX, 1.01 + vibY + brakeDive, 0.445);
      dashPivot.position.set(vibX * 0.45, 1.055 + vibY * 0.65, 0.565);

      const flash = rpmNormalized > 0.93 && Math.floor(now / 75) % 2 === 0;
      for (let i = 0; i < shiftLedMats.length; i++) {
        const threshold = 0.54 + i * 0.095;
        shiftLedMats[i].emissiveIntensity = flash || rpmNormalized >= threshold ? 3.2 : 0;
      }
    },
    setNightMode(mode) {
      cockpitGlow.intensity = mode === 'night' ? 0.55 : mode === 'sunset' ? 0.22 : 0;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      disposables.length = 0;
    },
  };
}
