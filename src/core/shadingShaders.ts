export const FULLSCREEN_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const OCCLUSION_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D uDepth;
uniform vec2 uTexel;
uniform vec2 uLens;
uniform vec2 uRange;
uniform float uPixelsPerMeter;

float viewDepth(vec2 uv) {
  float depth = textureLod(uDepth, uv, 0.0).r;
  return uRange.x * uRange.y / (uRange.y - depth * (uRange.y - uRange.x));
}

vec3 viewPoint(vec2 uv) {
  float z = viewDepth(uv);
  return vec3((uv * 2.0 - 1.0) * uLens * z, -z);
}

vec3 nearer(vec3 a, vec3 b) {
  return abs(a.z) < abs(b.z) ? a : b;
}

void main() {
  vec3 center = viewPoint(vUv);
  float distance = -center.z;
  if (distance > FADE_END) {
    gl_FragColor = vec4(1.0, distance, 0.0, 1.0);
    return;
  }
  vec2 x = vec2(uTexel.x, 0.0);
  vec2 y = vec2(0.0, uTexel.y);
  vec3 across = nearer(viewPoint(vUv + x) - center, center - viewPoint(vUv - x));
  vec3 along = nearer(viewPoint(vUv + y) - center, center - viewPoint(vUv - y));
  vec3 normal = normalize(cross(across, along));

  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float turn = (cell.x * 4.0 + mod(cell.y * 2.0 + cell.x, 4.0) + 0.5) / 16.0;
  float reach = min(RADIUS * uPixelsPerMeter / distance, MAX_PIXELS);
  float hidden = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float share = (float(i) + 0.5) / float(SAMPLES);
    float angle = (share * TURNS + turn) * 6.2831853;
    vec2 uv = vUv + vec2(cos(angle), sin(angle)) * share * reach * uTexel;
    vec3 toward = viewPoint(uv) - center;
    float squared = dot(toward, toward);
    float falloff = max(1.0 - squared / (RADIUS * RADIUS), 0.0);
    hidden += falloff * max(dot(toward, normal) - BIAS * distance - 0.01, 0.0) / sqrt(squared + 0.0004);
  }
  float open = clamp(1.0 - hidden * STRENGTH / float(SAMPLES), 0.0, 1.0);
  gl_FragColor = vec4(mix(open, 1.0, smoothstep(FADE_START, FADE_END, distance)), distance, 0.0, 1.0);
}
`;

export const BLUR_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D uOcclusion;
uniform vec2 uTexel;
void main() {
  float center = texture2D(uOcclusion, vUv).g;
  float sum = texture2D(uOcclusion, vUv).r * 0.01;
  float total = 0.01;
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 near = textureLod(uOcclusion, vUv + (vec2(float(x), float(y)) - 2.0) * uTexel, 0.0).rg;
      float weight = max(1.0 - abs(near.g - center) / (0.02 * center + 0.05), 0.0);
      sum += near.r * weight;
      total += weight;
    }
  }
  gl_FragColor = vec4(sum / total, center, 0.0, 1.0);
}
`;

export const COMPOSE_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D uColor;
uniform sampler2D uOcclusion;
void main() {
  vec3 color = texture2D(uColor, vUv).rgb;
  float light = dot(color, vec3(0.3, 0.59, 0.11));
  float open = texture2D(uOcclusion, vUv).r;
  color *= mix(open, 1.0, smoothstep(0.35, 0.95, light) * SUNLIT_SHARE);
  gl_FragColor = vec4(color, 1.0);
}
`;
