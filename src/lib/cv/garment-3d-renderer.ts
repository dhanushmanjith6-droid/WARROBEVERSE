"use client";

import * as THREE from "three";
import { removeGarmentBackgroundToCanvas } from "@/lib/image-processing";
import type { TryOnGarment } from "@/types/wardrobe";
import type { SmoothedBodyGeometry } from "./pose-smoother";

interface ActiveGarmentLayer {
  garment: TryOnGarment;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  shadowMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  basePositions: Float32Array;
  fadeProgress: number;
  aspectRatio: number;
}

export type AmbientLightingPreset = "natural" | "warm_atelier" | "cool_daylight";

const SEG_X = 28;
const SEG_Y = 32;

/**
 * Generates a subtle procedural woven fabric bump texture so garments
 * respond to directional studio lighting with realistic cloth micro-texture.
 */
function createFabricMicroWeaveTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const weave = ((x + y) % 4 === 0 ? 18 : -14) + ((x * 7 + y * 13) % 9);
        const v = Math.max(0, Math.min(255, 128 + weave));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  return tex;
}

/**
 * Real-time Three.js + WebGL deformable 3D garment renderer.
 * Features:
 * - Pose-driven torso cylindrical wrap & 3D yaw perspective deformation
 * - Upper-body sleeve articulation tracking left/right elbow angles
 * - Lower-body split-leg articulation tracking left/right knees for jeans & trousers
 * - Fluid velocity-driven hemline sway for sarees, dresses & pleated skirts
 * - Three-point atelier lighting with selectable room ambient presets
 */
export class Garment3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private layers: Map<string, ActiveGarmentLayer> = new Map();
  private textureCache: Map<
    string,
    { texture: THREE.CanvasTexture; aspectRatio: number }
  > = new Map();
  private fabricBumpTex: THREE.CanvasTexture;
  private clock = new THREE.Clock();
  private width = 1280;
  private height = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();

    this.camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
    this.camera.position.z = 3;

    // Three-point luxury atelier lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xfdfaf6, 0x262129, 1.35);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5ec, 1.05);
    this.keyLight.position.set(0.7, 0.9, 2.2);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd8cef0, 0.48);
    this.rimLight.position.set(-1.1, 0.3, 1.1);
    this.scene.add(this.rimLight);

    this.fabricBumpTex = createFabricMicroWeaveTexture();
  }

  setLightingPreset(preset: AmbientLightingPreset) {
    if (preset === "warm_atelier") {
      this.hemiLight.color.setHex(0xfff1e4);
      this.keyLight.color.setHex(0xffdfc8);
      this.keyLight.intensity = 1.18;
      this.rimLight.color.setHex(0xc89b8b);
    } else if (preset === "cool_daylight") {
      this.hemiLight.color.setHex(0xf3f7ff);
      this.keyLight.color.setHex(0xeef4ff);
      this.keyLight.intensity = 1.12;
      this.rimLight.color.setHex(0xd8cef0);
    } else {
      this.hemiLight.color.setHex(0xfdfaf6);
      this.keyLight.color.setHex(0xfff5ec);
      this.keyLight.intensity = 1.05;
      this.rimLight.color.setHex(0xd8cef0);
    }
  }

  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.left = -0.5 * aspect;
    this.camera.right = 0.5 * aspect;
    this.camera.top = 0.5;
    this.camera.bottom = -0.5;
    this.camera.updateProjectionMatrix();
  }

  private async loadGarmentTexture(
    imageUrl: string
  ): Promise<{ texture: THREE.CanvasTexture; aspectRatio: number }> {
    const cached = this.textureCache.get(imageUrl);
    if (cached) return cached;

    const cutoutCanvas = await removeGarmentBackgroundToCanvas(imageUrl, 34);
    const texture = new THREE.CanvasTexture(cutoutCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;

    const entry = {
      texture,
      aspectRatio: cutoutCanvas.width / Math.max(1, cutoutCanvas.height),
    };
    this.textureCache.set(imageUrl, entry);
    return entry;
  }

  async setGarments(garments: TryOnGarment[]): Promise<void> {
    const wantedIds = new Set(garments.map((g) => g.id));

    for (const [id, layer] of this.layers.entries()) {
      if (!wantedIds.has(id)) {
        this.scene.remove(layer.mesh);
        this.scene.remove(layer.shadowMesh);
        layer.mesh.geometry.dispose();
        layer.mesh.material.dispose();
        layer.shadowMesh.geometry.dispose();
        layer.shadowMesh.material.dispose();
        this.layers.delete(id);
      }
    }

    for (const garment of garments) {
      const existing = this.layers.get(garment.id);
      if (existing) {
        // Keep zone, garmentType, and renderConfig live-synced when user switches uploaded garment type
        existing.garment = garment;
        const zOrder =
          garment.zone === "lower"
            ? 0.0
            : garment.zone === "outerwear"
            ? 0.14
            : 0.07;
        existing.mesh.position.z = zOrder;
        existing.shadowMesh.position.z = zOrder - 0.03;
        continue;
      }

      try {
        const { texture, aspectRatio } = await this.loadGarmentTexture(
          garment.imageUrl
        );

        const geometry = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
        const basePositions = new Float32Array(
          geometry.attributes.position.array as Float32Array
        );

        const sheen = garment.renderConfig.fabricSheen;
        const material = new THREE.MeshStandardMaterial({
          map: texture,
          bumpMap: this.fabricBumpTex,
          bumpScale: 0.008 * (1.2 - sheen * 0.6),
          roughness: Math.max(0.26, 0.88 - sheen * 0.54),
          metalness: sheen * 0.16,
          transparent: true,
          opacity: 0.01,
          alphaTest: 0.05,
          side: THREE.DoubleSide,
        });

        const mesh = new THREE.Mesh(geometry, material);

        const shadowGeo = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
        const shadowMat = new THREE.MeshBasicMaterial({
          map: texture,
          color: 0x09070a,
          transparent: true,
          opacity: 0.0,
          alphaTest: 0.1,
          depthWrite: false,
        });
        const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);

        const zOrder =
          garment.zone === "lower"
            ? 0.0
            : garment.zone === "outerwear"
            ? 0.14
            : 0.07;
        mesh.position.z = zOrder;
        shadowMesh.position.z = zOrder - 0.03;

        this.scene.add(shadowMesh);
        this.scene.add(mesh);

        this.layers.set(garment.id, {
          garment,
          mesh,
          shadowMesh,
          basePositions,
          fadeProgress: 0,
          aspectRatio,
        });
      } catch (e) {
        console.warn("[Garment3DRenderer] Failed to load garment texture:", e);
      }
    }
  }

  private toWorld(nx: number, ny: number): { wx: number; wy: number } {
    const aspect = this.width / Math.max(1, this.height);
    return {
      wx: (nx - 0.5) * aspect,
      wy: 0.5 - ny,
    };
  }

  render(
    body: SmoothedBodyGeometry | null,
    options: {
      scaleAdjust: number;
      verticalAdjust: number;
      showShadows: boolean;
      backViewMode: boolean;
      lightingPreset?: AmbientLightingPreset;
      garmentOpacity?: number;
      videoDrawRect: { x: number; y: number; w: number; h: number };
    }
  ) {
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    if (options.lightingPreset) {
      this.setLightingPreset(options.lightingPreset);
    }

    if (!body || !body.valid) {
      for (const layer of this.layers.values()) {
        layer.mesh.visible = false;
        layer.shadowMesh.visible = false;
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const {
      videoDrawRect,
      scaleAdjust,
      verticalAdjust,
      showShadows,
      backViewMode,
      garmentOpacity = 0.97,
    } = options;

    const mapPoint = (vx: number, vy: number) => {
      const cx = (videoDrawRect.x + vx * videoDrawRect.w) / this.width;
      const cy = (videoDrawRect.y + vy * videoDrawRect.h) / this.height;
      return this.toWorld(cx, cy);
    };

    const lsW = mapPoint(body.leftShoulder.x, body.leftShoulder.y);
    const rsW = mapPoint(body.rightShoulder.x, body.rightShoulder.y);
    const leW = mapPoint(body.leftElbow.x, body.leftElbow.y);
    const reW = mapPoint(body.rightElbow.x, body.rightElbow.y);
    const lhW = mapPoint(body.leftHip.x, body.leftHip.y);
    const rhW = mapPoint(body.rightHip.x, body.rightHip.y);
    const lkW = mapPoint(body.leftKnee.x, body.leftKnee.y);
    const rkW = mapPoint(body.rightKnee.x, body.rightKnee.y);

    // Determine screen-left vs screen-right shoulders/elbows/knees for mirrored or rear cameras
    const leftIsScreenLeft = lsW.wx < rsW.wx;
    const screenLeftS = leftIsScreenLeft ? lsW : rsW;
    const screenRightS = leftIsScreenLeft ? rsW : lsW;
    const screenLeftE = leftIsScreenLeft ? leW : reW;
    const screenRightE = leftIsScreenLeft ? reW : leW;
    const screenLeftK = leftIsScreenLeft ? lkW : rkW;
    const screenRightK = leftIsScreenLeft ? rkW : lkW;
    const screenLeftH = leftIsScreenLeft ? lhW : rhW;
    const screenRightH = leftIsScreenLeft ? rhW : lhW;

    const shoulderMid = {
      wx: (lsW.wx + rsW.wx) * 0.5,
      wy: (lsW.wy + rsW.wy) * 0.5,
    };
    const hipMid = {
      wx: (lhW.wx + rhW.wx) * 0.5,
      wy: (lhW.wy + rhW.wy) * 0.5,
    };
    const kneeMid = {
      wx: (lkW.wx + rkW.wx) * 0.5,
      wy: (lkW.wy + rkW.wy) * 0.5,
    };

    const worldShoulderW = Math.max(
      0.08,
      Math.hypot(rsW.wx - lsW.wx, rsW.wy - lsW.wy)
    );
    const worldHipW = Math.max(
      worldShoulderW * 0.65,
      Math.hypot(rhW.wx - lhW.wx, rhW.wy - lhW.wy)
    );
    const worldTorsoH = Math.max(
      worldShoulderW * 1.05,
      Math.hypot(hipMid.wx - shoulderMid.wx, hipMid.wy - shoulderMid.wy)
    );
    const worldLegH = Math.max(
      worldTorsoH * 1.15,
      Math.hypot(kneeMid.wx - hipMid.wx, kneeMid.wy - hipMid.wy) * 1.9
    );

    // Normalized elbow flare/lift deltas for sleeve articulation
    const leftElbowVisible = (body.leftElbow.visibility ?? 0) > 0.45;
    const rightElbowVisible = (body.rightElbow.visibility ?? 0) > 0.45;
    const leftSleeveFlareX = leftElbowVisible
      ? Math.max(-0.14, Math.min(0.14, (screenLeftE.wx - screenLeftS.wx) * 0.38))
      : 0;
    const leftSleeveLiftY = leftElbowVisible
      ? Math.max(-0.08, Math.min(0.12, (screenLeftE.wy - (screenLeftS.wy - worldTorsoH * 0.42)) * 0.36))
      : 0;
    const rightSleeveFlareX = rightElbowVisible
      ? Math.max(-0.14, Math.min(0.14, (screenRightE.wx - screenRightS.wx) * 0.38))
      : 0;
    const rightSleeveLiftY = rightElbowVisible
      ? Math.max(-0.08, Math.min(0.12, (screenRightE.wy - (screenRightS.wy - worldTorsoH * 0.42)) * 0.36))
      : 0;

    // Split-leg lateral offsets for trousers & jeans tracking knees
    const kneesVisible =
      (body.leftKnee.visibility ?? 0) > 0.45 &&
      (body.rightKnee.visibility ?? 0) > 0.45;
    const leftLegShiftX = kneesVisible
      ? Math.max(-0.12, Math.min(0.12, (screenLeftK.wx - screenLeftH.wx) * 0.55))
      : 0;
    const rightLegShiftX = kneesVisible
      ? Math.max(-0.12, Math.min(0.12, (screenRightK.wx - screenRightH.wx) * 0.55))
      : 0;

    const yaw = body.torsoYaw;
    const sway = Math.max(-0.08, Math.min(0.08, -body.lateralVelocity * 2.4));

    for (const layer of this.layers.values()) {
      layer.mesh.visible = true;
      layer.shadowMesh.visible = showShadows;

      layer.fadeProgress = Math.min(1, layer.fadeProgress + dt * 4.2);
      const easedFade = 1 - Math.pow(1 - layer.fadeProgress, 3);
      layer.mesh.material.opacity = easedFade * garmentOpacity;
      layer.shadowMesh.material.opacity = showShadows ? easedFade * 0.24 : 0;

      const cfg = layer.garment.renderConfig;
      const isLower = layer.garment.zone === "lower";
      const isSplitLeg =
        layer.garment.garmentType === "jeans" ||
        layer.garment.garmentType === "trousers";
      const isFull =
        layer.garment.zone === "full" ||
        layer.garment.garmentType === "saree";
      const isKurta = layer.garment.garmentType === "kurta";
      const hasSleeves =
        !isLower &&
        !isFull &&
        layer.garment.garmentType !== "top";

      let targetW: number;
      let targetH: number;
      let centerX: number;
      let centerY: number;

      if (isLower) {
        targetW = worldHipW * cfg.widthScale * scaleAdjust;
        targetH = worldLegH * (cfg.heightScale * 0.56) * scaleAdjust;
        centerX = hipMid.wx;
        centerY = hipMid.wy - targetH * 0.44 + verticalAdjust * 0.12;
      } else if (isFull) {
        targetW = worldShoulderW * cfg.widthScale * scaleAdjust;
        targetH =
          (worldTorsoH + worldLegH * 0.62) *
          (cfg.heightScale * 0.5) *
          scaleAdjust;
        centerX = shoulderMid.wx * 0.62 + hipMid.wx * 0.38;
        centerY =
          shoulderMid.wy -
          targetH * (0.42 + cfg.yOffset * 0.14) +
          verticalAdjust * 0.12;
      } else {
        targetW = worldShoulderW * cfg.widthScale * scaleAdjust;
        targetH =
          worldTorsoH *
          (isKurta ? cfg.heightScale * 0.92 : cfg.heightScale * 0.94) *
          scaleAdjust;
        centerX = shoulderMid.wx * 0.56 + hipMid.wx * 0.44;
        centerY =
          shoulderMid.wy -
          targetH * (0.41 + cfg.yOffset * 0.2) +
          verticalAdjust * 0.12;
      }

      const minWFromAspect = targetH * layer.aspectRatio * 0.68;
      const maxWFromAspect = targetH * layer.aspectRatio * 1.45;
      targetW = Math.max(minWFromAspect, Math.min(maxWFromAspect, targetW));

      const posAttr = layer.mesh.geometry.attributes
        .position as THREE.BufferAttribute;
      const shPosAttr = layer.shadowMesh.geometry.attributes
        .position as THREE.BufferAttribute;
      const base = layer.basePositions;

      const fluidity = cfg.drapeFluidity;
      const flipBack = backViewMode ? -1 : 1;

      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3]; // [-0.5 .. 0.5]
        const by = base[i * 3 + 1]; // [-0.5 .. 0.5]
        const vNorm = 0.5 - by; // 0 = top, 1 = bottom

        // 1. Natural waist contour & hem flare
        let widthFactor = 1.0;
        if (!isLower) {
          const waistPinch =
            Math.sin(vNorm * Math.PI) * (isFull ? -0.05 : -0.035);
          const hemFlare = isFull
            ? Math.pow(vNorm, 1.8) * 0.14
            : Math.pow(vNorm, 2.0) * 0.04;
          widthFactor = 1 + waistPinch + hemFlare;
        } else {
          widthFactor = 1 + Math.pow(vNorm, 1.5) * (fluidity * 0.14);
        }

        // 2. 3D Yaw perspective compression
        const yawScale = 1 - Math.abs(yaw) * 0.18 + bx * yaw * 0.24;

        // 3. Sleeve articulation for outer sleeve vertices (|bx| > 0.28, upper-mid height)
        let sleeveDx = 0;
        let sleeveDy = 0;
        if (hasSleeves && Math.abs(bx) > 0.26 && vNorm > 0.08 && vNorm < 0.78) {
          const outerWeight = Math.min(1, (Math.abs(bx) - 0.26) / 0.24);
          const elbowArc = Math.sin(((vNorm - 0.08) / 0.7) * Math.PI);
          const influence = outerWeight * elbowArc;
          if (bx < 0) {
            sleeveDx = leftSleeveFlareX * influence;
            sleeveDy = leftSleeveLiftY * influence;
          } else {
            sleeveDx = rightSleeveFlareX * influence;
            sleeveDy = rightSleeveLiftY * influence;
          }
        }

        // 4. Split-leg knee tracking for jeans & tailored trousers
        let legDx = 0;
        if (isSplitLeg && vNorm > 0.22) {
          const legWeight = Math.pow((vNorm - 0.22) / 0.78, 1.25);
          if (bx < -0.04) {
            legDx = leftLegShiftX * legWeight;
          } else if (bx > 0.04) {
            legDx = rightLegShiftX * legWeight;
          }
        }

        // 5. Dynamic cloth hem sway & subtle silk micro-motion
        const hemWeight = Math.pow(vNorm, 1.65);
        const microBreeze =
          Math.sin(elapsed * 2.4 + bx * 5.2 + vNorm * 3.1) *
          0.006 *
          fluidity *
          hemWeight;
        const dynamicSway = (sway * fluidity * 1.4 + microBreeze) * hemWeight;

        // 6. Cylindrical torso/leg curvature along Z for realistic studio lighting
        const wrapAngle = bx * Math.PI;
        const cylZ = Math.cos(wrapAngle) * 0.09 + bx * yaw * 0.06;
        const foldRipple =
          Math.sin(bx * 14 + elapsed * 1.6) * 0.008 * fluidity * hemWeight;

        const dx =
          bx * flipBack * targetW * widthFactor * yawScale +
          dynamicSway +
          sleeveDx +
          legDx;
        const dy = by * targetH + sleeveDy;
        const dz = cylZ + foldRipple;

        posAttr.setXYZ(i, dx, dy, dz);
        shPosAttr.setXYZ(i, dx * 1.03 + 0.008, dy * 1.02 - 0.012, dz - 0.02);
      }

      posAttr.needsUpdate = true;
      shPosAttr.needsUpdate = true;
      layer.mesh.geometry.computeVertexNormals();

      layer.mesh.position.x = centerX;
      layer.mesh.position.y = centerY;
      layer.mesh.rotation.z = -body.shoulderRollRad;

      layer.shadowMesh.position.x = centerX;
      layer.shadowMesh.position.y = centerY;
      layer.shadowMesh.rotation.z = -body.shoulderRollRad;

      layer.mesh.material.color.setHex(backViewMode ? 0xe4dfe8 : 0xffffff);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const layer of this.layers.values()) {
      layer.mesh.geometry.dispose();
      layer.mesh.material.dispose();
      layer.shadowMesh.geometry.dispose();
      layer.shadowMesh.material.dispose();
    }
    this.layers.clear();
    for (const cached of this.textureCache.values()) {
      cached.texture.dispose();
    }
    this.textureCache.clear();
    this.fabricBumpTex.dispose();
    this.renderer.dispose();
  }
}
