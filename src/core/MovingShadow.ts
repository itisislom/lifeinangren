import * as THREE from "three";

const EMPTY_LAYER = 31;

export class MovingShadow {
  private readonly stage = new THREE.Scene();
  private readonly blindCamera = new THREE.PerspectiveCamera();
  private readonly blindTarget = new THREE.WebGLRenderTarget(1, 1);
  private readonly material = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private still: THREE.WebGLRenderTarget | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly light: THREE.DirectionalLight,
    farLight: THREE.DirectionalLight,
  ) {
    this.stage.matrixWorldAutoUpdate = false;
    this.blindCamera.layers.set(EMPTY_LAYER);
    for (const source of [light, farLight]) {
      source.layers.enable(EMPTY_LAYER);
      source.shadow.camera.layers.enable(1);
    }
  }

  add(meshes: readonly THREE.Mesh[]): void {
    for (const mesh of meshes) {
      const caster = new THREE.Mesh(mesh.geometry, this.material);
      caster.matrixAutoUpdate = false;
      caster.matrixWorldAutoUpdate = false;
      caster.matrixWorld = mesh.matrixWorld;
      caster.frustumCulled = false;
      this.stage.add(caster);
    }
  }

  drawStill(scene: THREE.Scene): void {
    const { renderer, light } = this;
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(this.blindTarget);
    renderer.render(scene, this.blindCamera);
    renderer.setRenderTarget(null);
    const map = light.shadow.map;
    if (!map?.depthTexture) return;
    if (!this.still) {
      this.still = new THREE.WebGLRenderTarget(map.width, map.height, {
        depthTexture: new THREE.DepthTexture(map.width, map.height, THREE.UnsignedIntType),
      });
      renderer.initRenderTarget(this.still);
    }
    renderer.copyTextureToTexture(map.depthTexture, this.still.depthTexture!);
  }

  drawMoving(): void {
    const { renderer, light, still } = this;
    const map = light.shadow.map;
    if (!still?.depthTexture || !map?.depthTexture || this.stage.children.length === 0) return;
    renderer.copyTextureToTexture(still.depthTexture, map.depthTexture);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(map as THREE.WebGLRenderTarget);
    renderer.render(this.stage, light.shadow.camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }
}
