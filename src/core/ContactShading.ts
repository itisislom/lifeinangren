import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { BLUR_FRAGMENT, COMPOSE_FRAGMENT, FULLSCREEN_VERTEX, OCCLUSION_FRAGMENT } from "./shadingShaders";

const SAMPLES = 12;
const TURNS = 5;
const RADIUS = 1.3;
const MAX_PIXELS = 90;
const BIAS = 0.0015;
const STRENGTH = 2.4;
const FADE_START = 45;
const FADE_END = 90;
const SUNLIT_SHARE = 0.65;
const EDGE_SAMPLES = 4;
const OCCLUSION_SCALE = 0.5;

function createPass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    uniforms,
    defines: {
      SAMPLES,
      TURNS: TURNS.toFixed(1),
      RADIUS: RADIUS.toFixed(3),
      MAX_PIXELS: MAX_PIXELS.toFixed(1),
      BIAS: BIAS.toFixed(5),
      STRENGTH: STRENGTH.toFixed(3),
      FADE_START: FADE_START.toFixed(1),
      FADE_END: FADE_END.toFixed(1),
      SUNLIT_SHARE: SUNLIT_SHARE.toFixed(3),
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

function createOcclusionTarget(): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    format: THREE.RGFormat,
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
}

export class ContactShading {
  private readonly frame = Object.assign(
    new THREE.WebGLRenderTarget(1, 1, {
      samples: EDGE_SAMPLES,
      colorSpace: THREE.SRGBColorSpace,
      internalFormat: "RGBA8",
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    }),
    { isXRRenderTarget: true },
  );
  private readonly raw = createOcclusionTarget();
  private readonly smooth = createOcclusionTarget();
  private readonly texel = new THREE.Vector2();
  private readonly lens = new THREE.Vector2();
  private readonly range = new THREE.Vector2();
  private readonly occlusion = createPass(OCCLUSION_FRAGMENT, {
    uDepth: { value: this.frame.depthTexture },
    uTexel: { value: this.texel },
    uLens: { value: this.lens },
    uRange: { value: this.range },
    uPixelsPerMeter: { value: 1 },
  });
  private readonly blur = createPass(BLUR_FRAGMENT, {
    uOcclusion: { value: this.raw.texture },
    uTexel: { value: this.texel },
  });
  private readonly compose = createPass(COMPOSE_FRAGMENT, {
    uColor: { value: this.frame.texture },
    uOcclusion: { value: this.smooth.texture },
  });
  private readonly quad = new FullScreenQuad(this.occlusion);

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  setSize(width: number, height: number): void {
    this.frame.setSize(width, height);
    const halfWidth = Math.max(Math.round(width * OCCLUSION_SCALE), 1);
    const halfHeight = Math.max(Math.round(height * OCCLUSION_SCALE), 1);
    this.raw.setSize(halfWidth, halfHeight);
    this.smooth.setSize(halfWidth, halfHeight);
    this.texel.set(1 / halfWidth, 1 / halfHeight);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.frame);
    renderer.render(scene, camera);

    const slope = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
    this.lens.set(slope * camera.aspect, slope);
    this.range.set(camera.near, camera.far);
    this.occlusion.uniforms["uPixelsPerMeter"]!.value = this.raw.height / (2 * slope);
    this.pass(this.occlusion, this.raw);
    this.pass(this.blur, this.smooth);
    this.pass(this.compose, null);
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    this.quad.material = material;
    this.quad.render(this.renderer);
  }
}
