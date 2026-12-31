import * as THREE from 'three';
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
    sunColor: 0xfff2d8,
    sunIntensity: 2.45,
    sunPos: [65, 110, 45],
    hemiSky: 0x8cc2f2,
    hemiGround: 0x262930,
    hemiIntensity: 0.78,
    rimColor: 0x7cb0f5,
    rimIntensity: 0.42,
    envIntensity: 0.58,
    fogScale: 1.0,
    exposure: 1.04,
  },
  sunset: {
    zenith: 0x263459,
    horizon: 0xe6955e,
    ground: 0x241d20,
    sunColor: 0xffa65e,
    sunIntensity: 2.45,
    sunPos: [120, 26, -65],
    hemiSky: 0xe69c72,
    hemiGround: 0x282026,
    hemiIntensity: 0.65,
    rimColor: 0x5c80c4,
    rimIntensity: 0.48,
    envIntensity: 0.48,
    fogScale: 1.15,
    exposure: 1.05,
  },
  night: {
    zenith: 0x070d1c,
    horizon: 0x162238,
    ground: 0x090b10,
    sunColor: 0x8bb0e8,
    sunIntensity: 0.85,
    sunPos: [-55, 85, 50],
    hemiSky: 0x223456,
    hemiGround: 0x11141a,
    hemiIntensity: 0.52,
    rimColor: 0xf59e0b,
    rimIntensity: 0.3,
    envIntensity: 0.28,
    fogScale: 1.28,
    exposure: 1.18,
  },
};

/**
 * Generates an authentic outdoor PMREM environment (deep sky blue overhead,
 * soft daylight horizon band, warm sun glint, dark asphalt ground bounce)
 * instead of Three.js's sterile pure-white indoor RoomEnvironment softboxes.
 */
function buildOutdoorEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 32, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 zenith = vec3(0.14, 0.33, 0.68);
        vec3 horizon = vec3(0.62, 0.72, 0.86);
        vec3 ground = vec3(0.06, 0.07, 0.09);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.5))
          : mix(horizon * 0.45, ground, pow(clamp(-h, 0.0, 1.0), 0.32));
        vec3 sunDir = normalize(vec3(0.5, 0.75, 0.35));
        float sunDot = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.78) * pow(sunDot, 48.0) * 1.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const tex = pmrem.fromScene(envScene, 0.035).texture;
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return tex;
}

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

    this.envTexture = buildOutdoorEnvMap(renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = TIME_PALETTES.day.envIntensity;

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
