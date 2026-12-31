import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {QualityPreset} from '../config/GameConfig';
import {QUALITY_PRESETS, WORLD_CONFIG} from '../config/GameConfig';

export type TimeOfDay = 'day' | 'sunset' | 'night';

interface TimePalette {
  zenith: number;
  horizon: number;
  ground: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  fogScale: number;
  exposure: number;
}

const TIME_PALETTES: Record<TimeOfDay, TimePalette> = {
  day: {
    zenith: WORLD_CONFIG.skyZenithColor,
    horizon: WORLD_CONFIG.skyHorizonColor,
    ground: WORLD_CONFIG.skyGroundColor,
    sunColor: 0xfff0d4,
    sunIntensity: 2.35,
    sunPos: [65, 110, 45],
    hemiSky: 0xaad0f5,
    hemiGround: 0x4b473f,
    hemiIntensity: 0.92,
    rimColor: 0x9fc5ff,
    rimIntensity: 0.52,
    envIntensity: 0.65,
    fogScale: 1.0,
    exposure: 1.08,
  },
  sunset: {
    zenith: 0x263459,
    horizon: 0xe6955e,
    ground: 0x2b2224,
    sunColor: 0xffa65e,
    sunIntensity: 2.55,
    sunPos: [120, 26, -65],
    hemiSky: 0xf0a67a,
    hemiGround: 0x3b2c32,
    hemiIntensity: 0.72,
    rimColor: 0x6b8fd4,
    rimIntensity: 0.65,
    envIntensity: 0.55,
    fogScale: 1.15,
    exposure: 1.05,
  },
  night: {
    zenith: 0x070d1c,
    horizon: 0x162238,
    ground: 0x0a0d14,
    sunColor: 0x8bb0e8,
    sunIntensity: 0.85,
    sunPos: [-55, 85, 50],
    hemiSky: 0x2b4166,
    hemiGround: 0x181c24,
    hemiIntensity: 0.55,
    rimColor: 0xf59e0b,
    rimIntensity: 0.32,
    envIntensity: 0.32,
    fogScale: 1.28,
    exposure: 1.22,
  },
};

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly fog: THREE.FogExp2;
  private readonly skyDome: THREE.Mesh;
  private readonly skyUniforms: {
    topColor: {value: THREE.Color};
    horizonColor: {value: THREE.Color};
    bottomColor: {value: THREE.Color};
    sunDir: {value: THREE.Vector3};
  };
  private readonly envTexture: THREE.Texture;
  private readonly shadowOffset = new THREE.Vector3(
    WORLD_CONFIG.sunDirection.x,
    WORLD_CONFIG.sunDirection.y,
    WORLD_CONFIG.sunDirection.z,
  );
  private readonly shadowFrustumHalf = 58;
  private currentTime: TimeOfDay = 'day';
  private currentQuality: QualityPreset;

  constructor(renderer: THREE.WebGLRenderer, quality: QualityPreset) {
    this.renderer = renderer;
    this.currentQuality = quality;
    this.scene = new THREE.Scene();
    const preset = QUALITY_PRESETS[quality];

    this.scene.background = new THREE.Color(WORLD_CONFIG.skyHorizonColor);
    this.fog = new THREE.FogExp2(WORLD_CONFIG.skyHorizonColor, preset.fogDensity);
    this.scene.fog = this.fog;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = TIME_PALETTES.day.envIntensity;
    pmremGenerator.dispose();

    this.skyUniforms = {
      topColor: {value: new THREE.Color(WORLD_CONFIG.skyZenithColor)},
      horizonColor: {value: new THREE.Color(WORLD_CONFIG.skyHorizonColor)},
      bottomColor: {value: new THREE.Color(WORLD_CONFIG.skyGroundColor)},
      sunDir: {
        value: new THREE.Vector3(
          WORLD_CONFIG.sunDirection.x,
          WORLD_CONFIG.sunDirection.y,
          WORLD_CONFIG.sunDirection.z,
        ).normalize(),
      },
    };
    this.skyDome = this.createSkyDome();
    this.scene.add(this.skyDome);

    this.hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x4b473f, 0.92);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    this.sunLight.position.copy(this.shadowOffset);
    this.sunLight.castShadow = preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 260;
    const d = this.shadowFrustumHalf;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9fc5ff, 0.52);
    this.rimLight.position.set(-55, 38, -50);
    this.scene.add(this.rimLight);
  }

  private createSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(520, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.4));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.9, 0.72) * pow(sunDot, 220.0) * 1.1;
          col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 16.0) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  public getTimeOfDay(): TimeOfDay {
    return this.currentTime;
  }

  public setTimeOfDay(time: TimeOfDay): void {
    this.currentTime = time;
    const p = TIME_PALETTES[time];
    this.skyUniforms.topColor.value.setHex(p.zenith);
    this.skyUniforms.horizonColor.value.setHex(p.horizon);
    this.skyUniforms.bottomColor.value.setHex(p.ground);
    this.shadowOffset.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    this.skyUniforms.sunDir.value.copy(this.shadowOffset).normalize();

    this.scene.background = new THREE.Color(p.horizon);
    this.fog.color.setHex(p.horizon);
    this.fog.density = QUALITY_PRESETS[this.currentQuality].fogDensity * p.fogScale;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.rimLight.color.setHex(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;
    this.scene.environmentIntensity = p.envIntensity;
    this.renderer.toneMappingExposure = p.exposure;
  }

  public updateFollowTarget(target: THREE.Vector3): void {
    this.skyDome.position.set(target.x, 0, target.z);
    const snap = 2;
    const sx = Math.round(target.x / snap) * snap;
    const sz = Math.round(target.z / snap) * snap;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.position.set(
      sx + this.shadowOffset.x,
      this.shadowOffset.y,
      sz + this.shadowOffset.z,
    );
  }

  public applyQuality(quality: QualityPreset, isSoftwareGl: boolean): void {
    this.currentQuality = quality;
    const preset = QUALITY_PRESETS[quality];
    this.fog.density = preset.fogDensity * TIME_PALETTES[this.currentTime].fogScale;
    this.sunLight.castShadow = !isSoftwareGl && preset.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    }
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.envTexture.dispose();
    this.sunLight.shadow.map?.dispose();
    this.scene.clear();
  }
}
