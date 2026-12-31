import * as THREE from 'three';

/**
 * Articulated composite procedural rider seated in an athletic streetfighter posture.
 * Automatically hidden in rider cockpit camera mode so first-person view stays clear.
 */
export class RiderModel {
  public readonly group: THREE.Group;
  private readonly torsoPivot: THREE.Group;
  private readonly helmetPivot: THREE.Group;
  private readonly disposables: Array<{dispose: () => void}> = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'RiderModel';

    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x1b212a,
      roughness: 0.76,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xd94826,
      roughness: 0.58,
      metalness: 0.14,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.88,
      metalness: 0.04,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x12151a,
      roughness: 0.62,
      metalness: 0.18,
    });
    const helmetMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6e9ee,
      roughness: 0.16,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f1926,
      roughness: 0.08,
      metalness: 0.88,
      clearcoat: 1.0,
    });

    this.disposables.push(jacketMat, accentMat, pantsMat, bootMat, helmetMat, visorMat);

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Pelvis seated flush on saddle
    addPart(this.group, new THREE.BoxGeometry(0.28, 0.16, 0.24), pantsMat, 0, 0.88, -0.22);

    // Legs bent naturally onto rearsets/footpegs
    [-1, 1].forEach((side) => {
      // Thigh hugging tank
      addPart(
        this.group,
        new THREE.CapsuleGeometry(0.072, 0.26, 6, 8),
        pantsMat,
        side * 0.175,
        0.79,
        -0.02,
        1.15,
        side * 0.16,
        0,
      );
      // Calf down to footpeg
      addPart(
        this.group,
        new THREE.CapsuleGeometry(0.056, 0.26, 6, 8),
        pantsMat,
        side * 0.205,
        0.58,
        -0.04,
        -0.55,
        0,
        0,
      );
      // Riding boot
      addPart(
        this.group,
        new THREE.BoxGeometry(0.085, 0.085, 0.21),
        bootMat,
        side * 0.205,
        0.41,
        -0.11,
        0.1,
        0,
        0,
      );
    });

    // Forward-pitched upper torso
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 0.94, -0.22);
    this.torsoPivot.rotation.x = 0.48;
    this.group.add(this.torsoPivot);

    addPart(this.torsoPivot, new THREE.BoxGeometry(0.32, 0.42, 0.2), jacketMat, 0, 0.21, 0);
    // Racing stripe accent across shoulders/back
    addPart(this.torsoPivot, new THREE.BoxGeometry(0.34, 0.08, 0.215), accentMat, 0, 0.34, 0);
    // Aerodynamic speed hump on back of jacket
    addPart(this.torsoPivot, new THREE.BoxGeometry(0.14, 0.16, 0.08), jacketMat, 0, 0.33, -0.115, 0.28);

    // Arms reaching cleanly toward handlebar grips
    [-1, 1].forEach((side) => {
      // Shoulder pad
      addPart(
        this.torsoPivot,
        new THREE.SphereGeometry(0.078, 10, 8),
        accentMat,
        side * 0.2,
        0.37,
        0.01,
      );
      // Upper arm
      addPart(
        this.torsoPivot,
        new THREE.CapsuleGeometry(0.052, 0.22, 6, 8),
        jacketMat,
        side * 0.24,
        0.28,
        0.13,
        0.85,
        side * -0.2,
        side * -0.2,
      );
      // Forearm extending to grip
      addPart(
        this.torsoPivot,
        new THREE.CapsuleGeometry(0.044, 0.22, 6, 8),
        jacketMat,
        side * 0.28,
        0.23,
        0.32,
        1.15,
        0,
        side * -0.12,
      );
      // Glove
      addPart(
        this.torsoPivot,
        new THREE.SphereGeometry(0.046, 8, 8),
        bootMat,
        side * 0.3,
        0.22,
        0.44,
      );
    });

    // Helmet & visor pivot countering torso pitch so rider looks downrange
    this.helmetPivot = new THREE.Group();
    this.helmetPivot.position.set(0, 0.52, 0.03);
    this.helmetPivot.rotation.x = -0.36;
    this.torsoPivot.add(this.helmetPivot);

    addPart(this.helmetPivot, new THREE.SphereGeometry(0.135, 16, 12), helmetMat, 0, 0, 0);
    // Chin bar elongation
    addPart(this.helmetPivot, new THREE.BoxGeometry(0.16, 0.095, 0.13), helmetMat, 0, -0.06, 0.065);
    // Dark tinted visor
    addPart(
      this.helmetPivot,
      new THREE.CylinderGeometry(0.138, 0.132, 0.085, 14, 1, false, -0.95, 1.9),
      visorMat,
      0,
      0.015,
      0.01,
    );
    // Helmet racing stripe
    addPart(this.helmetPivot, new THREE.BoxGeometry(0.045, 0.055, 0.24), accentMat, 0, 0.12, -0.02);
  }

  public updatePose(leanAngle: number, steerAngle: number, speedMs: number): void {
    // Rider hangs slightly further inside the turn at speed and tucks low on straight speed
    const tuck = Math.min(0.24, Math.abs(speedMs) / 170);
    this.torsoPivot.rotation.x = 0.44 + tuck;
    this.torsoPivot.rotation.z = -leanAngle * 0.28;
    this.torsoPivot.position.x = leanAngle * 0.09;

    // Rider looks into the turn
    this.helmetPivot.rotation.y = steerAngle * 0.65 + leanAngle * 0.35;
    this.helmetPivot.rotation.x = -0.32 - tuck * 0.65;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
  }
}
