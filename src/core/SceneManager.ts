import * as THREE from "three";
import type { Bounds } from "../types";
import { ContactShading } from "./ContactShading";
import { Environment } from "./Environment";
import { installPhotoTone } from "./photoTone";
import { RenderScale } from "./RenderScale";
import type { SkyTextures } from "./skyTextures";

const CAMERA_FOV = 65;
const CAMERA_NEAR = 0.2;
const CABIN_NEAR = 0.08;
const CAMERA_FAR = 2500;
const MAX_PIXEL_RATIO = 2;
const EXPOSURE = 0.72;

export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, CAMERA_NEAR, CAMERA_FAR);
  readonly renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  private readonly environment: Environment;
  private readonly shading = new ContactShading(this.renderer);
  private readonly scale = new RenderScale();

  constructor(container: HTMLElement, sky: SkyTextures) {
    this.renderer.toneMapping = installPhotoTone();
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.environment = new Environment(this.scene, this.renderer, sky);

    container.appendChild(this.renderer.domElement);
    window.addEventListener("resize", this.resize);
    this.resize();
  }

  coverMapWithShadow(bounds: Bounds, height = 0): void {
    this.environment.coverMap(bounds, height);
  }

  refreshNearShadow(): void {
    this.environment.forgetNearShadow();
  }

  addMovingShadow(meshes: readonly THREE.Mesh[]): void {
    this.environment.addMovingShadow(meshes);
  }

  setCabinView(isInCabin: boolean): void {
    const near = isInCabin ? CABIN_NEAR : CAMERA_NEAR;
    if (this.camera.near === near) return;
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
  }

  keepPace(frameTime: number): void {
    if (this.scale.measure(frameTime)) this.resize();
  }

  render(shadowFocus: THREE.Vector3 = this.camera.position, hasMotion = false): void {
    this.environment.follow(shadowFocus, hasMotion);
    this.shading.render(this.scene, this.camera);
  }

  private readonly resize = (): void => {
    const width = window.innerWidth;
    const height = Math.max(window.innerHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * this.scale.value);
    this.renderer.setSize(width, height);
    const { width: pixelWidth, height: pixelHeight } = this.renderer.domElement;
    this.shading.setSize(pixelWidth, pixelHeight);
  };
}
