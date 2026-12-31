import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  facadeGlass: THREE.CanvasTexture;
  facadeConcrete: THREE.CanvasTexture;
  facadeWarm: THREE.CanvasTexture;
  facadeIndustrial: THREE.CanvasTexture;
  roof: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export class AssetManager {
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly materials = new Map<string, THREE.Material>();
  private readonly models = new Map<string, THREE.Group>();
  private readonly gltfLoader = new GLTFLoader();
  private maxAnisotropy = 4;
  private textureSet: ProceduralTextureSet | null = null;

  public setMaxAnisotropy(value: number): void {
    this.maxAnisotropy = Math.max(1, Math.min(value, 8));
  }

  public getProceduralTextures(): ProceduralTextureSet {
    if (this.textureSet) return this.textureSet;

    this.textureSet = {
      asphalt: this.registerTexture('asphalt', this.createAsphaltTexture()),
      sidewalk: this.registerTexture('sidewalk', this.createSidewalkTexture()),
      grass: this.registerTexture('grass', this.createGrassTexture()),
      facadeGlass: this.registerTexture('facadeGlass', this.createFacadeTexture('glass')),
      facadeConcrete: this.registerTexture('facadeConcrete', this.createFacadeTexture('concrete')),
      facadeWarm: this.registerTexture('facadeWarm', this.createFacadeTexture('warm')),
      facadeIndustrial: this.registerTexture(
        'facadeIndustrial',
        this.createFacadeTexture('industrial'),
      ),
      roof: this.registerTexture('roof', this.createRoofTexture()),
      contactShadow: this.registerTexture('contactShadow', this.createContactShadowTexture()),
    };

    return this.textureSet;
  }

  public getOrCreateMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.materials.get(key);
    if (existing) return existing as T;
    const mat = factory();
    this.materials.set(key, mat);
    return mat;
  }

  private cloneGLTFInstance(source: THREE.Group): THREE.Group {
    const clone = source.clone(true);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.geometry instanceof THREE.BufferGeometry) {
          child.geometry = child.geometry.clone();
        }
        if (Array.isArray(child.material)) {
          child.material = child.material.map((m) => (m ? m.clone() : m));
        } else if (child.material) {
          child.material = child.material.clone();
        }
      }
    });
    return clone;
  }

  /**
   * Loads an external GLB/GLTF model with retry support and caching.
   * Returns a cloned hierarchy with independent geometry/material instances
   * (sharing decoded GPU textures owned by AssetManager) so disposal is safe.
   */
  public async loadGLTFModel(
    key: string,
    url: string,
    maxRetries = 2,
  ): Promise<THREE.Group | null> {
    const cached = this.models.get(key);
    if (cached) return this.cloneGLTFInstance(cached);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const gltf = await new Promise<{scene: THREE.Group}>((resolve, reject) => {
          this.gltfLoader.load(url, resolve, undefined, reject);
        });
        this.models.set(key, gltf.scene);
        return this.cloneGLTFInstance(gltf.scene);
      } catch (err) {
        if (attempt === maxRetries) {
          console.warn(`[AssetManager] Model yüklenemedi (${url}):`, err);
          return null;
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    return null;
  }

  private registerTexture(key: string, tex: THREE.CanvasTexture): THREE.CanvasTexture {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.textures.set(key, tex);
    return tex;
  }

  private seededRandom(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  private createAsphaltTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRandom(101);

    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, size, size);

    // Subtle aggregate grain
    for (let i = 0; i < 6500; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const v = Math.floor(34 + rand() * 34);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
    }

    // Subtle tire wear bands
    ctx.fillStyle = 'rgba(18, 20, 24, 0.22)';
    ctx.fillRect(size * 0.18, 0, size * 0.14, size);
    ctx.fillRect(size * 0.68, 0, size * 0.14, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 6);
    return tex;
  }

  private createSidewalkTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRandom(202);

    ctx.fillStyle = '#9aa1aa';
    ctx.fillRect(0, 0, size, size);

    const step = 64;
    for (let gx = 0; gx < size; gx += step) {
      for (let gy = 0; gy < size; gy += step) {
        const shade = Math.floor(146 + rand() * 20);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
        ctx.fillRect(gx + 2, gy + 2, step - 4, step - 4);
      }
    }

    // Concrete grain
    for (let i = 0; i < 1800; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const shade = Math.floor(125 + rand() * 45);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = 'rgba(72, 78, 86, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  }

  private createGrassTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRandom(303);

    ctx.fillStyle = '#4e6346';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const g = Math.floor(82 + rand() * 38);
      const r = Math.floor(g * 0.72 + rand() * 14);
      const b = Math.floor(g * 0.56 + rand() * 10);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 2 + rand() * 2, 2 + rand() * 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(40, 40);
    return tex;
  }

  private createFacadeTexture(
    style: 'glass' | 'concrete' | 'warm' | 'industrial',
  ): THREE.CanvasTexture {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRandom(
      style === 'glass' ? 401 : style === 'concrete' ? 402 : style === 'warm' ? 403 : 404,
    );

    if (style === 'glass') {
      ctx.fillStyle = '#33465c';
      ctx.fillRect(0, 0, w, h);
    } else if (style === 'concrete') {
      ctx.fillStyle = '#a8aeb5';
      ctx.fillRect(0, 0, w, h);
    } else if (style === 'warm') {
      ctx.fillStyle = '#b4947a';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#6f747b';
      ctx.fillRect(0, 0, w, h);
    }

    const cols = style === 'industrial' ? 4 : style === 'glass' ? 6 : 4;
    const rows = style === 'industrial' ? 6 : style === 'glass' ? 12 : 8;
    const cellW = w / cols;
    const cellH = h / rows;

    // Horizontal floor slab bands
    for (let r = 0; r < rows; r++) {
      const y = r * cellH;
      ctx.fillStyle =
        style === 'glass'
          ? 'rgba(20, 29, 41, 0.72)'
          : style === 'warm'
            ? 'rgba(130, 102, 82, 0.55)'
            : 'rgba(72, 78, 86, 0.48)';
      ctx.fillRect(0, y, w, style === 'glass' ? 6 : 8);

      for (let c = 0; c < cols; c++) {
        const x = c * cellW;
        const padX = style === 'glass' ? 4 : 10;
        const padTop = style === 'glass' ? 8 : 14;
        const padBot = style === 'glass' ? 5 : 10;

        // Window frame shadow
        ctx.fillStyle = 'rgba(15, 22, 32, 0.65)';
        ctx.fillRect(x + padX - 2, y + padTop - 2, cellW - padX * 2 + 4, cellH - padTop - padBot + 4);

        const litRoll = rand();
        let winColor: string;
        if (style === 'glass') {
          winColor =
            litRoll > 0.72
              ? '#8cb4d6'
              : litRoll > 0.35
                ? '#4c7191'
                : '#2d455e';
        } else if (style === 'warm') {
          winColor =
            litRoll > 0.78
              ? '#f2dcb4'
              : litRoll > 0.3
                ? '#415568'
                : '#2b3847';
        } else if (style === 'industrial') {
          winColor = litRoll > 0.65 ? '#9eb2c2' : '#35404a';
        } else {
          winColor = litRoll > 0.75 ? '#c6d6e4' : litRoll > 0.35 ? '#485d70' : '#2e3c4a';
        }

        ctx.fillStyle = winColor;
        const winW = cellW - padX * 2;
        const winH = cellH - padTop - padBot;
        ctx.fillRect(x + padX, y + padTop, winW, winH);

        // Diagonal sky reflection sheen
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(x + padX, y + padTop);
        ctx.lineTo(x + padX + winW * 0.55, y + padTop);
        ctx.lineTo(x + padX + winW * 0.15, y + padTop + winH);
        ctx.lineTo(x + padX, y + padTop + winH);
        ctx.closePath();
        ctx.fill();

        // Center mullion
        if (style !== 'glass') {
          ctx.fillStyle = 'rgba(28, 34, 40, 0.7)';
          ctx.fillRect(x + cellW / 2 - 1, y + padTop, 2, winH);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createRoofTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRandom(505);

    ctx.fillStyle = '#5c626b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1200; i++) {
      const shade = Math.floor(78 + rand() * 34);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
      ctx.fillRect(rand() * size, rand() * size, 3, 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(6, 8, 12, 0.78)');
    grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.36)');
    grad.addColorStop(1, 'rgba(6, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  }

  public dispose(): void {
    const disposedTextures = new Set<THREE.Texture>();
    const disposedMaterials = new Set<THREE.Material>();
    const disposedGeometries = new Set<THREE.BufferGeometry>();

    for (const model of this.models.values()) {
      model.traverse((child) => {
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

    this.textures.forEach((tex) => tex.dispose());
    this.textures.clear();
    this.materials.forEach((mat) => mat.dispose());
    this.materials.clear();
    this.models.forEach((model) => {
      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            if (!m) return;
            if (m instanceof THREE.MeshStandardMaterial) {
              m.map?.dispose();
              m.normalMap?.dispose();
              m.roughnessMap?.dispose();
              m.metalnessMap?.dispose();
              m.emissiveMap?.dispose();
            }
            m.dispose();
          });
        }
      });
    });
    this.models.clear();
    this.textureSet = null;
  }
}
