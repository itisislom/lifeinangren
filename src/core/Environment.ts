import * as THREE from "three";
import type { Bounds } from "../types";
import { MovingShadow } from "./MovingShadow";
import { createSkyDome } from "./skyDome";
import type { SkyTextures } from "./skyTextures";
import { installSunShadow } from "./sunShadow";

const SUN_ELEVATION = 47.86;
const SUN_AZIMUTH = 142;
const SUN_DISTANCE = 300;
const SUN_COLOR = 0xfff3e0;
const SUN_INTENSITY = 5.57;
const SKY_LIGHT = 1.15;
const SKY_COVERAGE = 1065 / 2048;
const SHADOW_RADIUS = 95;
const SHADOW_MAP_SIZE = 2048;
const SHADOW_SOFTNESS = 1.6;
const SHADOW_REFRESH_DISTANCE = 8;
const FAR_SHADOW_SIZE = 3072;
const FAR_SHADOW_DISTANCE = 900;
const FAR_SHADOW_MARGIN = 30;
const HAZE_COLOR = 0xc3cfd7;
const HAZE_NEAR = 250;
const HAZE_FAR = 2300;

const SHADOW_GRAIN = "interleavedGradientNoise( gl_FragCoord.xy ) * PI2";

THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll(SHADOW_GRAIN, "0.0");

export class Environment {
  private readonly sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  private readonly farSun = new THREE.DirectionalLight(SUN_COLOR, 0);
  private readonly sunDirection: THREE.Vector3;
  private readonly shadowRight = new THREE.Vector3();
  private readonly shadowUp = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private readonly shadowCenter = new THREE.Vector3(Infinity, Infinity, Infinity);
  private readonly movingShadow: MovingShadow;

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    { sky, light }: SkyTextures,
  ) {
    renderer.shadowMap.autoUpdate = false;
    this.sunDirection = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
      THREE.MathUtils.degToRad(180 - SUN_AZIMUTH),
    );
    installSunShadow(this.sunDirection);
    this.shadowRight.crossVectors(THREE.Object3D.DEFAULT_UP, this.sunDirection).normalize();
    this.shadowUp.crossVectors(this.sunDirection, this.shadowRight);

    const generator = new THREE.PMREMGenerator(renderer);
    scene.environment = generator.fromEquirectangular(light).texture;
    scene.environmentIntensity = SKY_LIGHT;
    generator.dispose();
    light.dispose();
    scene.add(createSkyDome(sky, SKY_COVERAGE, new THREE.Color(HAZE_COLOR)));
    scene.fog = new THREE.Fog(HAZE_COLOR, HAZE_NEAR, HAZE_FAR);

    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    shadow.camera.left = shadow.camera.bottom = -SHADOW_RADIUS;
    shadow.camera.right = shadow.camera.top = SHADOW_RADIUS;
    shadow.camera.near = 1;
    shadow.camera.far = SUN_DISTANCE * 2;
    shadow.bias = -0.00005;
    shadow.normalBias = 0.05;
    shadow.radius = SHADOW_SOFTNESS;
    this.farSun.castShadow = true;
    this.farSun.shadow.mapSize.setScalar(FAR_SHADOW_SIZE);
    this.farSun.shadow.autoUpdate = false;
    this.farSun.shadow.radius = 1;
    scene.add(this.sun, this.sun.target, this.farSun, this.farSun.target);
    this.movingShadow = new MovingShadow(renderer, this.sun, this.farSun);
  }

  addMovingShadow(meshes: readonly THREE.Mesh[]): void {
    this.movingShadow.add(meshes);
    this.shadowCenter.setScalar(Infinity);
  }

  forgetNearShadow(): void {
    this.shadowCenter.setScalar(Infinity);
  }

  coverMap({ minX, maxX, minZ, maxZ }: Bounds, level: number): void {
    const center = new THREE.Vector3((minX + maxX) / 2, level, (minZ + maxZ) / 2);
    const corner = new THREE.Vector3((maxX - minX) / 2, 0, (maxZ - minZ) / 2);
    const mirrored = new THREE.Vector3(corner.x, 0, -corner.z);
    const reach = (axis: THREE.Vector3): number =>
      Math.max(Math.abs(corner.dot(axis)), Math.abs(mirrored.dot(axis))) + FAR_SHADOW_MARGIN;
    const width = reach(this.shadowRight);
    const height = reach(this.shadowUp);
    const { shadow } = this.farSun;
    Object.assign(shadow.camera, { left: -width, right: width, bottom: -height, top: height, near: 1, far: FAR_SHADOW_DISTANCE * 2 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = (Math.max(width, height) * 2) / FAR_SHADOW_SIZE;
    shadow.bias = -0.0002;
    this.farSun.target.position.copy(center);
    this.farSun.position.copy(center).addScaledVector(this.sunDirection, FAR_SHADOW_DISTANCE);
    shadow.needsUpdate = true;
    this.movingShadow.drawStill(this.scene);
    this.shadowCenter.setScalar(Infinity);
  }

  follow(position: THREE.Vector3, hasMotion: boolean): void {
    const isStale = !(position.distanceTo(this.shadowCenter) < SHADOW_REFRESH_DISTANCE);
    if (isStale) this.refreshShadow(position);
    if (isStale || hasMotion) this.movingShadow.drawMoving();
  }

  private refreshShadow(position: THREE.Vector3): void {
    this.shadowCenter.copy(position);
    const texel = (SHADOW_RADIUS * 2) / SHADOW_MAP_SIZE;
    const right = Math.round(position.dot(this.shadowRight) / texel) * texel;
    const up = Math.round(position.dot(this.shadowUp) / texel) * texel;
    this.focus
      .copy(this.sunDirection)
      .multiplyScalar(position.dot(this.sunDirection))
      .addScaledVector(this.shadowRight, right)
      .addScaledVector(this.shadowUp, up);
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).addScaledVector(this.sunDirection, SUN_DISTANCE);
    this.movingShadow.drawStill(this.scene);
  }
}
