import * as THREE from 'three';
import {VEHICLE_CONFIG} from '../config/GameConfig';
import type {AssetManager} from '../core/AssetManager';
import {RiderModel} from './RiderModel';

export interface MotorcycleVisualState {
  x: number;
  y: number;
  z: number;
  heading: number;
  leanAngle: number;
  pitchAngle: number;
  steerAngle: number;
  wheelSpin: number;
  braking: boolean;
  boosting: boolean;
  speedKmh: number;
  gear: number;
  rpmNormalized: number;
  boostFuel: number;
}

export class Motorcycle {
  public readonly root: THREE.Group;
  public readonly leanPivot: THREE.Group;
  public readonly frontForkPivot: THREE.Group;
  public readonly frontWheelPivot: THREE.Group;
  public readonly rearWheelPivot: THREE.Group;
  public readonly riderCameraAnchor: THREE.Object3D;
  public readonly rider: RiderModel;

  private readonly fallbackBodyGroup: THREE.Group;
  private externalModelGroup: THREE.Group | null = null;
  private externalModelOwnsResources = false;
  private readonly tailLightMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly headlightSpot: THREE.SpotLight;
  private readonly headlightTarget: THREE.Object3D;
  private readonly boostFlame: THREE.Mesh;
  private readonly contactShadow: THREE.Mesh;

  // Live cockpit TFT instrument canvas
  private readonly dashCanvas: HTMLCanvasElement;
  private readonly dashCtx: CanvasRenderingContext2D;
  private readonly dashTexture: THREE.CanvasTexture;
  private dashFrameSkip = 0;

  private readonly disposables: Array<{dispose: () => void}> = [];

  constructor(assetManager: AssetManager) {
    this.root = new THREE.Group();
    this.root.name = 'MotorcycleRoot';

    this.leanPivot = new THREE.Group();
    this.leanPivot.name = 'MotorcycleLeanPivot';
    this.root.add(this.leanPivot);

    this.frontForkPivot = new THREE.Group();
    this.frontWheelPivot = new THREE.Group();
    this.rearWheelPivot = new THREE.Group();
    this.fallbackBodyGroup = new THREE.Group();
    this.fallbackBodyGroup.name = 'ProceduralMotorcycleFallback';

    this.riderCameraAnchor = new THREE.Object3D();
    this.riderCameraAnchor.position.set(0, 1.38, -0.06);
    this.leanPivot.add(this.riderCameraAnchor);

    // Live TFT canvas texture
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 256;
    this.dashCanvas.height = 128;
    this.dashCtx = this.dashCanvas.getContext('2d')!;
    this.dashTexture = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTexture.colorSpace = THREE.SRGBColorSpace;
    this.drawDash(0, 1, 0.14, 1);
    this.disposables.push(this.dashTexture);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xd94826,
      roughness: 0.24,
      metalness: 0.55,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1d232c,
      roughness: 0.48,
      metalness: 0.72,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0xb6bec8,
      roughness: 0.26,
      metalness: 0.9,
    });
    const goldForkMat = new THREE.MeshStandardMaterial({
      color: 0xc99c38,
      roughness: 0.22,
      metalness: 0.92,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.92,
      metalness: 0.04,
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      roughness: 0.88,
      metalness: 0.02,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.36,
      metalness: 0.38,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3d9,
      emissiveIntensity: 1.25,
      roughness: 0.15,
    });
    this.tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xff2828,
      emissive: 0xd91414,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const dashScreenMat = new THREE.MeshBasicMaterial({
      map: this.dashTexture,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xaad4f5,
      roughness: 0.08,
      metalness: 0.9,
      transparent: true,
      opacity: 0.42,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffa629,
      transparent: true,
      opacity: 0.88,
    });

    this.disposables.push(
      paintMat,
      frameMat,
      aluminumMat,
      goldForkMat,
      tireMat,
      seatMat,
      carbonMat,
      this.headlightMat,
      this.tailLightMat,
      dashScreenMat,
      glassMat,
      flameMat,
    );

    const shadowTex = assetManager.getProceduralTextures().contactShadow;
    const shadowGeo = new THREE.PlaneGeometry(1.55, 2.7);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.03;
    this.root.add(this.contactShadow);
    this.disposables.push(shadowGeo, shadowMat);

    const wR = VEHICLE_CONFIG.wheelRadius;

    this.rearWheelPivot.position.set(0, wR, VEHICLE_CONFIG.rearWheelZ);
    this.rearWheelPivot.add(this.createWheelAssembly(wR, 0.19, tireMat, frameMat, aluminumMat));
    this.fallbackBodyGroup.add(this.rearWheelPivot);

    this.buildChassis(
      paintMat,
      frameMat,
      aluminumMat,
      seatMat,
      carbonMat,
      this.tailLightMat,
      wR,
    );

    // Exhaust boost flame cone at muffler tip
    const flameGeo = new THREE.ConeGeometry(0.068, 0.48, 10);
    flameGeo.rotateX(-Math.PI / 2 - 0.32);
    this.boostFlame = new THREE.Mesh(flameGeo, flameMat);
    this.boostFlame.position.set(-0.22, 0.61, -1.04);
    this.boostFlame.visible = false;
    this.fallbackBodyGroup.add(this.boostFlame);
    this.disposables.push(flameGeo);

    this.frontForkPivot.position.set(0, 0.88, 0.46);
    this.frontForkPivot.rotation.order = 'YXZ';
    this.buildFrontAssembly(
      paintMat,
      frameMat,
      aluminumMat,
      goldForkMat,
      tireMat,
      carbonMat,
      this.headlightMat,
      dashScreenMat,
      glassMat,
      wR,
    );
    this.fallbackBodyGroup.add(this.frontForkPivot);

    // Functional real-time headlight beam (intensifies at sunset & night)
    this.headlightSpot = new THREE.SpotLight(0xfff1d6, 0, 58, Math.PI / 5.2, 0.55, 1.4);
    this.headlightSpot.position.set(0, 0.02, 0.32);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -1.8, 16);
    this.frontForkPivot.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    // Articulated rider seated on bike
    this.rider = new RiderModel();
    this.leanPivot.add(this.rider.group);

    this.leanPivot.add(this.fallbackBodyGroup);
  }

  private drawDash(speedKmh: number, gear: number, rpmNorm: number, boostFuel: number): void {
    const ctx = this.dashCtx;
    ctx.fillStyle = '#07111c';
    ctx.fillRect(0, 0, 256, 128);

    // Outer subtle frame
    ctx.strokeStyle = '#1f364d';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    // RPM bar across top
    const bars = 14;
    for (let i = 0; i < bars; i++) {
      const thresh = i / bars;
      ctx.fillStyle =
        rpmNorm > thresh
          ? i >= 11
            ? '#ef4444'
            : i >= 8
              ? '#f59e0b'
              : '#38bdf8'
          : '#162433';
      ctx.fillRect(16 + i * 16, 14, 12, 16);
    }

    // Digital speed
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 18, 92);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('KM/S', 18, 114);

    // Gear box
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 62px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(gear === 0 ? 'R' : String(gear), 232, 92);

    // Boost bar across bottom right
    ctx.fillStyle = '#162433';
    ctx.fillRect(126, 102, 110, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(126, 102, Math.round(110 * Math.max(0, Math.min(1, boostFuel))), 12);

    this.dashTexture.needsUpdate = true;
  }

  public setNightMode(mode: 'day' | 'sunset' | 'night'): void {
    if (mode === 'night') {
      this.headlightSpot.intensity = 18;
      this.headlightMat.emissiveIntensity = 3.2;
    } else if (mode === 'sunset') {
      this.headlightSpot.intensity = 5.5;
      this.headlightMat.emissiveIntensity = 2.0;
    } else {
      this.headlightSpot.intensity = 0;
      this.headlightMat.emissiveIntensity = 1.25;
    }
  }

  private createWheelAssembly(
    radius: number,
    tireWidth: number,
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    rotorMat: THREE.Material,
  ): THREE.Group {
    const wheel = new THREE.Group();
    const tubeR = tireWidth * 0.42;
    const majorR = radius - tubeR;

    const tireGeo = new THREE.TorusGeometry(majorR, tubeR, 14, 28);
    tireGeo.rotateY(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wheel.add(tire);
    this.disposables.push(tireGeo);

    const rimGeo = new THREE.CylinderGeometry(
      majorR - tubeR * 0.35,
      majorR - tubeR * 0.35,
      tireWidth * 0.72,
      20,
      1,
      true,
    );
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(rim);
    this.disposables.push(rimGeo);

    const hubGeo = new THREE.CylinderGeometry(0.065, 0.065, tireWidth * 1.05, 12);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    wheel.add(hub);
    this.disposables.push(hubGeo);

    const spokeGeo = new THREE.BoxGeometry(0.032, majorR * 1.75, 0.034);
    this.disposables.push(spokeGeo);
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (i / 5) * Math.PI;
      wheel.add(spoke);
    }

    const rotorGeo = new THREE.RingGeometry(0.085, 0.165, 22);
    rotorGeo.rotateY(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = -tireWidth * 0.52;
    wheel.add(rotor);
    this.disposables.push(rotorGeo);

    return wheel;
  }

  private buildChassis(
    paintMat: THREE.Material,
    frameMat: THREE.Material,
    aluminumMat: THREE.Material,
    seatMat: THREE.Material,
    carbonMat: THREE.Material,
    tailLightMat: THREE.Material,
    wR: number,
  ): void {
    const addBox = (
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
      castShadow = true,
    ) => {
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rotX, rotY, rotZ);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      this.fallbackBodyGroup.add(mesh);
      return mesh;
    };

    addBox(0.32, 0.34, 0.46, 0, 0.44, 0.04, frameMat);
    addBox(0.38, 0.12, 0.28, 0, 0.5, 0.16, aluminumMat, 0.28);
    addBox(0.32, 0.18, 0.06, 0, 0.5, 0.38, carbonMat, -0.18);

    addBox(0.05, 0.07, 0.72, 0.18, 0.72, 0.1, frameMat, -0.32, 0, 0.06);
    addBox(0.05, 0.07, 0.72, -0.18, 0.72, 0.1, frameMat, -0.32, 0, -0.06);

    const tankShape = new THREE.Shape();
    tankShape.moveTo(-0.34, 0);
    tankShape.lineTo(-0.24, 0.18);
    tankShape.quadraticCurveTo(0.05, 0.34, 0.28, 0.21);
    tankShape.lineTo(0.36, 0.05);
    tankShape.lineTo(0.22, -0.04);
    tankShape.lineTo(-0.26, -0.03);
    tankShape.closePath();

    const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    tankGeo.center();
    tankGeo.rotateY(Math.PI / 2);
    this.disposables.push(tankGeo);
    const tank = new THREE.Mesh(tankGeo, paintMat);
    tank.position.set(0, 0.87, 0.14);
    tank.castShadow = true;
    this.fallbackBodyGroup.add(tank);

    addBox(0.05, 0.14, 0.36, 0.21, 0.8, 0.32, carbonMat, -0.16, 0.12);
    addBox(0.05, 0.14, 0.36, -0.21, 0.8, 0.32, carbonMat, -0.16, -0.12);

    addBox(0.28, 0.09, 0.42, 0, 0.78, -0.24, seatMat, 0.08);
    addBox(0.24, 0.09, 0.3, 0, 0.88, -0.58, seatMat, 0.18);
    addBox(0.28, 0.12, 0.56, 0, 0.83, -0.62, paintMat, -0.22);
    addBox(0.24, 0.045, 0.04, 0, 0.9, -0.89, tailLightMat, -0.2, 0, 0, false);

    addBox(0.03, 0.22, 0.04, 0, 0.72, -0.94, frameMat, 0.58, 0, 0, false);
    addBox(0.18, 0.11, 0.015, 0, 0.62, -1.02, aluminumMat, 0.45, 0, 0, false);

    addBox(0.045, 0.085, 0.66, 0.14, wR + 0.03, -0.44, aluminumMat, -0.09);
    addBox(0.045, 0.085, 0.66, -0.14, wR + 0.03, -0.44, aluminumMat, -0.09);
    addBox(0.2, 0.04, 0.3, 0, wR + 0.33, -0.58, carbonMat, 0.38);

    const pipeGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.62, 10);
    pipeGeo.rotateX(Math.PI / 2 - 0.18);
    this.disposables.push(pipeGeo);
    const pipe = new THREE.Mesh(pipeGeo, aluminumMat);
    pipe.position.set(-0.19, 0.32, -0.2);
    pipe.castShadow = true;
    this.fallbackBodyGroup.add(pipe);

    const mufflerGeo = new THREE.CylinderGeometry(0.056, 0.046, 0.46, 12);
    mufflerGeo.rotateX(Math.PI / 2 - 0.36);
    this.disposables.push(mufflerGeo);
    const muffler = new THREE.Mesh(mufflerGeo, carbonMat);
    muffler.position.set(-0.22, 0.46, -0.62);
    muffler.castShadow = true;
    this.fallbackBodyGroup.add(muffler);

    const tipGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.07, 12);
    tipGeo.rotateX(Math.PI / 2 - 0.36);
    this.disposables.push(tipGeo);
    const tip = new THREE.Mesh(tipGeo, aluminumMat);
    tip.position.set(-0.22, 0.54, -0.84);
    this.fallbackBodyGroup.add(tip);
  }

  private buildFrontAssembly(
    paintMat: THREE.Material,
    frameMat: THREE.Material,
    aluminumMat: THREE.Material,
    goldForkMat: THREE.Material,
    tireMat: THREE.Material,
    carbonMat: THREE.Material,
    headlightMat: THREE.Material,
    dashScreenMat: THREE.Material,
    glassMat: THREE.Material,
    wR: number,
  ): void {
    const forkRake = 0.42;
    const forkLen = 0.66;
    const forkGroup = new THREE.Group();
    forkGroup.rotation.x = -forkRake;
    this.frontForkPivot.add(forkGroup);

    const tubeGeo = new THREE.CylinderGeometry(0.032, 0.028, forkLen, 10);
    const lowerGeo = new THREE.CylinderGeometry(0.022, 0.022, forkLen * 0.5, 10);
    this.disposables.push(tubeGeo, lowerGeo);

    [-0.125, 0.125].forEach((fx) => {
      const upper = new THREE.Mesh(tubeGeo, goldForkMat);
      upper.position.set(fx, -0.22, 0.02);
      upper.castShadow = true;
      const lower = new THREE.Mesh(lowerGeo, aluminumMat);
      lower.position.set(fx, -0.46, 0.02);
      forkGroup.add(upper, lower);
    });

    const clampGeo = new THREE.BoxGeometry(0.32, 0.045, 0.11);
    this.disposables.push(clampGeo);
    const topClamp = new THREE.Mesh(clampGeo, frameMat);
    topClamp.position.set(0, 0.08, 0.02);
    const botClamp = new THREE.Mesh(clampGeo, frameMat);
    botClamp.position.set(0, -0.1, 0.02);
    forkGroup.add(topClamp, botClamp);

    const wheelLocalY = wR - 0.88;
    const wheelLocalZ = VEHICLE_CONFIG.frontWheelZ - 0.46;
    this.frontWheelPivot.position.set(0, wheelLocalY, wheelLocalZ);
    this.frontWheelPivot.add(this.createWheelAssembly(wR, 0.14, tireMat, frameMat, aluminumMat));
    this.frontForkPivot.add(this.frontWheelPivot);

    const fenderGeo = new THREE.BoxGeometry(0.16, 0.045, 0.34);
    this.disposables.push(fenderGeo);
    const fender = new THREE.Mesh(fenderGeo, paintMat);
    fender.position.set(0, wheelLocalY + wR + 0.04, wheelLocalZ - 0.04);
    fender.rotation.x = 0.25;
    fender.castShadow = true;
    this.frontForkPivot.add(fender);

    const cowlGeo = new THREE.BoxGeometry(0.26, 0.19, 0.18);
    const lensGeo = new THREE.BoxGeometry(0.22, 0.1, 0.03);
    this.disposables.push(cowlGeo, lensGeo);
    const cowl = new THREE.Mesh(cowlGeo, carbonMat);
    cowl.position.set(0, 0.02, 0.18);
    cowl.rotation.x = 0.22;
    cowl.castShadow = true;
    const lens = new THREE.Mesh(lensGeo, headlightMat);
    lens.position.set(0, 0.015, 0.275);
    lens.rotation.x = 0.22;
    this.frontForkPivot.add(cowl, lens);

    const screenGeo = new THREE.BoxGeometry(0.25, 0.18, 0.018);
    this.disposables.push(screenGeo);
    const screen = new THREE.Mesh(screenGeo, glassMat);
    screen.position.set(0, 0.19, 0.14);
    screen.rotation.x = -0.52;
    this.frontForkPivot.add(screen);

    const dashHousingGeo = new THREE.BoxGeometry(0.18, 0.095, 0.035);
    const dashFaceGeo = new THREE.PlaneGeometry(0.155, 0.076);
    this.disposables.push(dashHousingGeo, dashFaceGeo);
    const dashHousing = new THREE.Mesh(dashHousingGeo, frameMat);
    dashHousing.position.set(0, 0.16, 0.08);
    dashHousing.rotation.x = -0.68;
    const dashFace = new THREE.Mesh(dashFaceGeo, dashScreenMat);
    dashFace.position.set(0, 0.175, 0.062);
    dashFace.rotation.order = 'YXZ';
    dashFace.rotation.y = Math.PI;
    dashFace.rotation.x = -0.68;
    this.frontForkPivot.add(dashHousing, dashFace);

    const barGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.72, 10);
    barGeo.rotateZ(Math.PI / 2);
    this.disposables.push(barGeo);
    const bar = new THREE.Mesh(barGeo, aluminumMat);
    bar.position.set(0, 0.165, -0.02);
    bar.castShadow = true;
    this.frontForkPivot.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10);
    gripGeo.rotateZ(Math.PI / 2);
    const leverGeo = new THREE.BoxGeometry(0.12, 0.012, 0.018);
    const mirrorStemGeo = new THREE.BoxGeometry(0.016, 0.11, 0.016);
    const mirrorGeo = new THREE.BoxGeometry(0.11, 0.065, 0.018);
    this.disposables.push(gripGeo, leverGeo, mirrorStemGeo, mirrorGeo);

    [-1, 1].forEach((side) => {
      const grip = new THREE.Mesh(gripGeo, tireMat);
      grip.position.set(side * 0.31, 0.165, -0.02);
      const lever = new THREE.Mesh(leverGeo, aluminumMat);
      lever.position.set(side * 0.25, 0.16, 0.055);
      lever.rotation.y = side * -0.18;
      const stem = new THREE.Mesh(mirrorStemGeo, frameMat);
      stem.position.set(side * 0.34, 0.22, -0.01);
      stem.rotation.z = side * -0.35;
      const mirror = new THREE.Mesh(mirrorGeo, frameMat);
      mirror.position.set(side * 0.38, 0.265, -0.01);
      this.frontForkPivot.add(grip, lever, stem, mirror);
    });
  }

  private customModelYawDeg = 0;

  public async tryLoadExternalGLB(assetManager: AssetManager, url: string): Promise<boolean> {
    const loaded = await assetManager.loadGLTFModel('motorcycle-custom', url);
    if (!loaded) return false;
    this.installNormalizedModel(loaded);
    return true;
  }

  /**
   * Parses a user-uploaded .glb/.gltf ArrayBuffer in memory, auto-scales it to
   * motorcycle dimensions (~2.15m long), grounds it flush at Y=0, and enables shadows.
   */
  public async loadCustomModelFromBuffer(
    assetManager: AssetManager,
    buffer: ArrayBuffer,
  ): Promise<{name: string; meshCount: number}> {
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await new Promise<{scene: THREE.Group}>((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });

    const meshCount = this.installNormalizedModel(gltf.scene, true);
    void assetManager;
    return {name: 'Özel Model', meshCount};
  }

  private installNormalizedModel(rawModel: THREE.Group, ownsResources = false): number {
    // Wrap in a pivot so centering & scaling remain clean when rotating yaw
    const pivot = new THREE.Group();
    pivot.name = 'CustomMotorcyclePivot';

    let meshCount = 0;
    rawModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        meshCount += 1;
        child.castShadow = true;
        child.receiveShadow = true;

        // Preserve the artist-authored materials while improving texture clarity
        // on mobile devices. Never replace the GLB's original paint or maps.
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          const texturedMaterial = material as THREE.MeshStandardMaterial;
          const maps = [
            texturedMaterial.map,
            texturedMaterial.normalMap,
            texturedMaterial.roughnessMap,
            texturedMaterial.metalnessMap,
            texturedMaterial.emissiveMap,
            texturedMaterial.aoMap,
          ];
          for (const texture of maps) {
            if (texture) texture.anisotropy = Math.max(texture.anisotropy, 4);
          }
          if ('envMapIntensity' in texturedMaterial) {
            texturedMaterial.envMapIntensity = Math.max(
              texturedMaterial.envMapIntensity ?? 1,
              1,
            );
          }
        }
      }
    });

    rawModel.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawModel);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxHoriz = Math.max(size.x, size.z, 0.001);
    const targetLength = 2.15;
    const scale = targetLength / maxHoriz;

    rawModel.scale.setScalar(scale);
    rawModel.position.set(
      -center.x * scale,
      -box.min.y * scale,
      -center.z * scale,
    );

    // If model was exported wider along X than Z, auto-orient length along +Z
    if (size.x > size.z * 1.15) {
      this.customModelYawDeg = 90;
    } else {
      this.customModelYawDeg = 0;
    }
    pivot.rotation.y = THREE.MathUtils.degToRad(this.customModelYawDeg);
    pivot.add(rawModel);

    if (this.externalModelGroup) {
      this.clearCustomModel();
    }
    this.externalModelGroup = pivot;
    this.externalModelOwnsResources = ownsResources;
    this.fallbackBodyGroup.visible = false;
    this.leanPivot.add(pivot);
    return meshCount;
  }

  public rotateCustomModel90(): number {
    this.customModelYawDeg = (this.customModelYawDeg + 90) % 360;
    if (this.externalModelGroup) {
      this.externalModelGroup.rotation.y = THREE.MathUtils.degToRad(this.customModelYawDeg);
    }
    return this.customModelYawDeg;
  }

  public getCustomModelYawDeg(): number {
    return this.customModelYawDeg;
  }

  public hasCustomModel(): boolean {
    return this.externalModelGroup !== null;
  }

  public clearCustomModel(): void {
    if (this.externalModelGroup) {
      this.leanPivot.remove(this.externalModelGroup);

      // Cached GLTF clones share GPU resources. Dispose only models parsed from
      // a user buffer, which are exclusively owned by this motorcycle instance.
      if (this.externalModelOwnsResources) {
        const disposedTextures = new Set<THREE.Texture>();
        const disposedMaterials = new Set<THREE.Material>();
        const disposedGeometries = new Set<THREE.BufferGeometry>();
        this.externalModelGroup.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          if (child.geometry && !disposedGeometries.has(child.geometry)) {
            disposedGeometries.add(child.geometry);
            child.geometry.dispose();
          }
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          for (const material of materials) {
            if (!material || disposedMaterials.has(material)) continue;
            disposedMaterials.add(material);
            for (const value of Object.values(material)) {
              if (value && typeof value === 'object' && 'isTexture' in value) {
                const texture = value as THREE.Texture;
                if (!disposedTextures.has(texture)) {
                  disposedTextures.add(texture);
                  texture.dispose();
                }
              }
            }
            material.dispose();
          }
        });
      }
      this.externalModelGroup = null;
      this.externalModelOwnsResources = false;
    }
    this.fallbackBodyGroup.visible = true;
    this.customModelYawDeg = 0;
  }

  public syncVisualState(state: MotorcycleVisualState): void {
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.y = state.heading;

    this.leanPivot.rotation.set(state.pitchAngle, 0, -state.leanAngle);
    this.frontForkPivot.rotation.y = state.steerAngle;

    this.frontWheelPivot.rotation.x = state.wheelSpin;
    this.rearWheelPivot.rotation.x = state.wheelSpin;

    this.tailLightMat.emissiveIntensity = state.braking ? 2.8 : 0.85;
    this.contactShadow.scale.set(1 + Math.abs(state.leanAngle) * 0.35, 1, 1);

    // Exhaust boost flame flicker
    this.boostFlame.visible = state.boosting;
    if (state.boosting) {
      const flicker = 0.78 + Math.random() * 0.55;
      this.boostFlame.scale.set(0.95, flicker, 0.95);
    }

    // Rider lean & tuck pose
    this.rider.updatePose(state.leanAngle, state.steerAngle, state.speedKmh / 3.6);

    // Throttle live TFT canvas redraw (~15 Hz) for mobile efficiency
    this.dashFrameSkip += 1;
    if (this.dashFrameSkip >= 4) {
      this.dashFrameSkip = 0;
      this.drawDash(state.speedKmh, state.gear, state.rpmNormalized, state.boostFuel);
    }
  }

  public dispose(): void {
    this.clearCustomModel();
    this.rider.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
  }
}
