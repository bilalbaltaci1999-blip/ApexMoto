import * as THREE from 'three';
import type {QualityPreset} from '../config/GameConfig';
import {QUALITY_PRESETS} from '../config/GameConfig';

export interface RendererOptions {
  container: HTMLElement;
  quality: QualityPreset;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  const gl =
    (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
    (canvas.getContext('webgl') as WebGLRenderingContext | null);
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export class GameRenderer {
  public readonly instance: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private readonly handleContextLost: (event: Event) => void;
  private readonly handleContextRestored: () => void;
  private disposed = false;

  constructor(options: RendererOptions) {
    this.container = options.container;
    this.isSoftwareGl = detectSoftwareWebGL();

    const preset = QUALITY_PRESETS[options.quality];

    this.instance = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });

    this.instance.outputColorSpace = THREE.SRGBColorSpace;
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 1.08;
    this.instance.shadowMap.enabled = !this.isSoftwareGl && preset.shadowsEnabled;
    this.instance.shadowMap.type = THREE.PCFSoftShadowMap;

    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.instance.setPixelRatio(pixelRatio);

    this.resize();
    this.container.appendChild(this.instance.domElement);

    this.handleContextLost = (event: Event) => {
      event.preventDefault();
      options.onContextLost?.();
    };
    this.handleContextRestored = () => {
      options.onContextRestored?.();
    };

    this.instance.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.instance.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false,
    );
  }

  public applyQuality(quality: QualityPreset): void {
    const preset = QUALITY_PRESETS[quality];
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.instance.setPixelRatio(pixelRatio);
    this.instance.shadowMap.enabled = !this.isSoftwareGl && preset.shadowsEnabled;
    this.instance.shadowMap.needsUpdate = true;
    this.resize();
  }

  public resize(): {width: number; height: number} {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.instance.setSize(width, height, false);
    this.instance.domElement.style.width = '100%';
    this.instance.domElement.style.height = '100%';
    return {width, height};
  }

  public getMaxAnisotropy(): number {
    return this.instance.capabilities.getMaxAnisotropy();
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.disposed) return;
    this.instance.render(scene, camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const dom = this.instance.domElement;
    dom.removeEventListener('webglcontextlost', this.handleContextLost, false);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.instance.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
