import * as THREE from "three";
import { ROOM_FURNITURE } from "./roomFurniture";

const COLUMNS = 4;
const ROWS = 7;
const LAYERS = 3;
const MOST_ITEMS = 10;
const MARCH_STEPS = 14;
const REFINE_STEPS = 4;
const DEPTH_SLACK = "0.006";
const SMOOTH_DEPTH = "0.1";
const THIN_ITEM = "0.14";
const SAME_SURFACE = "0.12";
const NUMBERS_PER_ITEM = 8;
const FIRST_WIDE = 16;
const WIDE_ROW = FIRST_WIDE / COLUMNS;
const WIDE_COLUMNS = COLUMNS / 2;
const FIRST_FULL = 20;
const FULL_ROW = 6;
const PICTURE_SIZE = 512;
const ROOM_LIGHT = 0.4;
const CURTAIN_DEPTH = 0.13;

const VERTEX_HEAD = `
attribute vec4 roomSpot;
attribute vec4 roomSize;
attribute vec2 roomPane;
attribute vec4 roomOther;
varying vec2 vRoomSpot;
flat varying vec2 vRoomPane;
flat varying vec4 vRoomOther;
flat varying vec2 vRoomKey;
flat varying vec4 vRoomSize;
varying vec3 vRoomRay;
`;

const VERTEX = `
vRoomSpot = roomSpot.xy;
vRoomKey = roomSpot.zw;
vRoomSize = roomSize;
vRoomPane = roomPane;
vRoomOther = roomOther;
vec3 roomRay = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
vRoomRay = vec3(dot(roomRay, vec3(normal.z, 0.0, -normal.x)), roomRay.y, -dot(roomRay, normal));
`;

const FRAGMENT_HEAD = `
uniform sampler2D roomPictures;
uniform sampler2D roomDepths;
uniform highp sampler2D roomFurniture;
varying vec2 vRoomSpot;
flat varying vec2 vRoomPane;
flat varying vec4 vRoomOther;
flat varying vec2 vRoomKey;
flat varying vec4 vRoomSize;
varying vec3 vRoomRay;
vec3 roomLight = vec3(0.0);

float roomRandom(float seed, float index) {
  return fract(sin(seed * 917.31 + index * 78.233) * 43758.5453);
}

bool isMirrored(float picture, float seed) {
  float order = fract(picture);
  return order > 0.3 || (order < 0.1 && roomRandom(seed, 1.0) > 0.5);
}

vec2 pictureSpot(vec3 spot, float level) {
  vec2 seen = 0.5 + (spot.xy - 0.5) / (1.0 + spot.z);
  float edge = 0.5 * exp2(ceil(level)) / ${PICTURE_SIZE.toFixed(1)};
  return clamp(seen, edge, 1.0 - edge);
}

vec2 atlasSpot(vec2 seen, float picture, float layer, float layers) {
  if (picture > ${(FIRST_FULL - 0.5).toFixed(1)}) {
    float line = ${FULL_ROW.toFixed(1)} + picture - ${FIRST_FULL.toFixed(1)} + layer * ${ROWS.toFixed(1)};
    return vec2(seen.x, 1.0 - (line + 1.0 - seen.y) / (layers * ${ROWS.toFixed(1)}));
  }
  bool isWide = picture > ${(FIRST_WIDE - 0.5).toFixed(1)};
  float wide = picture - ${FIRST_WIDE.toFixed(1)};
  float column = isWide ? mod(wide, ${WIDE_COLUMNS.toFixed(1)}) : mod(picture, ${COLUMNS.toFixed(1)});
  float row = (isWide ? ${WIDE_ROW.toFixed(1)} + floor(wide / ${WIDE_COLUMNS.toFixed(1)}) : floor(picture / ${COLUMNS.toFixed(1)})) + layer * ${ROWS.toFixed(1)};
  return vec2((column + seen.x) / (isWide ? ${WIDE_COLUMNS.toFixed(1)} : ${COLUMNS.toFixed(1)}), 1.0 - (row + 1.0 - seen.y) / (layers * ${ROWS.toFixed(1)}));
}

vec4 readRoom(vec3 spot, float picture, float layer, float level) {
  return textureLod(roomPictures, atlasSpot(pictureSpot(spot, level), picture, layer, ${LAYERS.toFixed(1)}), level);
}

float frontDepth(vec2 place) {
  ivec2 last = textureSize(roomDepths, 0) - 1;
  vec2 texel = place * vec2(last + 1) - 0.5;
  ivec2 corner = ivec2(floor(texel));
  vec2 part = texel - vec2(corner);
  vec4 near;
  for (int i = 0; i < 4; i++) near[i] = texelFetch(roomDepths, clamp(corner + ivec2(i & 1, i >> 1), ivec2(0), last), 0).r;
  float low = min(min(near.x, near.y), min(near.z, near.w));
  float high = max(max(near.x, near.y), max(near.z, near.w));
  float front = near[(part.x > 0.5 ? 1 : 0) + (part.y > 0.5 ? 2 : 0)];
  if (low > 0.0 && high - low < ${SMOOTH_DEPTH}) front = mix(mix(near.x, near.y, part.x), mix(near.z, near.w, part.x), part.y);
  return (front * 255.0 - 1.0) / 254.0;
}

vec2 probeFurniture(vec3 spot, float picture, float layer, float level) {
  vec2 seen = pictureSpot(spot, level);
  float front = frontDepth(atlasSpot(seen, picture, layer - 1.0, ${(LAYERS - 1).toFixed(1)}));
  bool isEmpty = front < 0.0 || textureLod(roomPictures, atlasSpot(seen, picture, layer, ${LAYERS.toFixed(1)}), level).a <= 0.5;
  return isEmpty ? vec2(-1.0, 0.0) : vec2(front, spot.z - front + ${DEPTH_SLACK});
}

vec4 findFurniture(vec3 from, vec3 way, float travel, float picture, float level, float depth) {
  vec3 pace = 1.0 / mix(way, vec3(1e-5), lessThan(abs(way), vec3(1e-5)));
  vec4 found = vec4(0.0);
  for (int i = 0; i < ${MOST_ITEMS}; i++) {
    vec4 low = texelFetch(roomFurniture, ivec2(i * 2, int(picture)), 0);
    if (low.w < 0.5) break;
    vec4 high = texelFetch(roomFurniture, ivec2(i * 2 + 1, int(picture)), 0);
    vec3 a = (low.xyz - from) * pace;
    vec3 b = (high.xyz - from) * pace;
    vec3 near = min(a, b);
    vec3 far = max(a, b);
    float enter = max(near.x, max(near.y, near.z));
    float leave = min(travel, min(far.x, min(far.y, far.z)));
    if (enter <= 0.0 || enter >= leave) continue;
    vec3 spot = from + way * enter;
    bool isLeft = way.x > 0.0;
    bool hasTwin = isLeft ? high.x < 0.5 : low.x > 0.5;
    bool isSolid = high.w > 0.5;
    bool isOpenSide = isSolid && near.x >= enter && (isLeft ? low.x > 0.5 : high.x < 0.5);
    bool isTwin = isSolid && near.x >= enter && hasTwin;
    bool isBack = isSolid && !isTwin && near.z >= enter && way.z < 0.0;
    if (isTwin) spot.x = isLeft ? high.x : low.x;
    else if (isBack) spot.z = low.z;
    vec4 seen = readRoom(spot, picture, low.w, level);
    if (seen.a > 0.5 && (isTwin || isBack || isOpenSide)) {
      travel = enter;
      found = vec4(seen.rgb, 1.0);
      continue;
    }
    float thickness = isSolid ? 1.0 : ${THIN_ITEM} / depth;
    float before = enter;
    float stride = (leave - enter) / ${MARCH_STEPS.toFixed(1)};
    vec2 last = vec2(-1.0, 0.0);
    for (int k = 0; k <= ${MARCH_STEPS}; k++) {
      float here = enter + stride * float(k);
      vec2 now = probeFurniture(from + way * here, picture, low.w, level);
      bool isCrossed = last.x >= 0.0 && last.y < 0.0 && now.y > 0.0 && abs(now.x - last.x) < ${SAME_SURFACE};
      if (now.x < 0.0 || now.y < 0.0 || (now.y > thickness && !isCrossed)) {
        before = here;
        last = now;
        continue;
      }
      for (int n = 0; n < ${REFINE_STEPS}; n++) {
        float middle = (before + here) * 0.5;
        vec2 between = probeFurniture(from + way * middle, picture, low.w, level);
        if (between.x >= 0.0 && between.y >= 0.0) here = middle;
        else before = middle;
      }
      travel = here;
      found = vec4(readRoom(from + way * here, picture, low.w, level).rgb, 1.0);
      break;
    }
  }
  return found;
}

vec3 plainRoom(vec3 spot) {
  float side = step(0.999, spot.z) * 0.8 + step(0.999, spot.y) * 1.1;
  return vec3(0.32, 0.3, 0.27) * (0.55 + 0.3 * side) * mix(1.0, 0.4, spot.z);
}

vec3 curtainColor(float pick) {
  if (pick < 0.3) return vec3(0.74, 0.7, 0.6);
  if (pick < 0.5) return vec3(0.6, 0.47, 0.3);
  if (pick < 0.57) return vec3(0.3, 0.13, 0.12);
  if (pick < 0.75) return vec3(0.3, 0.4, 0.28);
  if (pick < 0.87) return vec3(0.27, 0.36, 0.48);
  return vec3(0.56, 0.38, 0.4);
}

vec4 curtainAt(vec2 spot, float seed, vec2 pane, float blur) {
  float folds = sin(spot.x * 41.0 + 2.2 * sin(spot.x * 6.3 + seed * 40.0)) * smoothstep(0.09, 0.02, blur);
  float across = (spot.x - pane.x) / max(pane.y - pane.x, 0.1);
  float style = roomRandom(seed, 3.0);
  float leftEdge = style < 0.72 ? 0.1 + 0.2 * roomRandom(seed, 4.0) : (style < 0.86 ? 0.35 + 0.4 * roomRandom(seed, 5.0) : 1.5);
  float rightEdge = style < 0.72 ? 1.0 - 0.1 - 0.2 * roomRandom(seed, 6.0) : 1.0 - 0.12 * roomRandom(seed, 7.0);
  float soft = 0.012 + blur;
  float cloth = max(smoothstep(leftEdge + soft, leftEdge - soft, across), smoothstep(rightEdge - soft, rightEdge + soft, across));
  float net = roomRandom(seed, 8.0) < 0.62 ? 0.5 + 0.13 * folds : 0.0;
  vec3 color = mix(vec3(0.72, 0.73, 0.72) * (0.86 + 0.14 * folds), curtainColor(roomRandom(seed, 9.0)) * (0.76 + 0.24 * folds), cloth);
  return vec4(color, max(net, cloth * 0.97));
}

vec3 otherWindow(vec2 spot, vec4 frame, float seed, bool hasCurtains, vec3 wall) {
  vec2 inside = (spot - frame.xz) / (frame.yw - frame.xz);
  vec2 border = min(inside, 1.0 - inside);
  float edge = min(border.x * (frame.y - frame.x), border.y * (frame.w - frame.z));
  if (edge < 0.0) return wall;
  if (edge < 0.07 || abs(inside.x - 0.5) * (frame.y - frame.x) < 0.03) return vec3(0.72, 0.72, 0.7);
  vec3 outside = mix(vec3(0.62, 0.74, 0.5), vec3(1.25, 1.45, 1.7), smoothstep(0.3, 0.5, inside.y));
  float cloth = hasCurtains ? smoothstep(0.24, 0.2, border.x) : 0.0;
  return mix(outside, curtainColor(roomRandom(seed, 9.0)) * (0.8 + 0.2 * sin(spot.x * 41.0)), cloth);
}
`;

const FRAGMENT = `
float seeThrough = vRoomSize.z > 0.0 ? texture2D(roughnessMap, vRoughnessMapUv).r : 0.0;
vec2 roomGrain = fwidth(vRoomSpot);
if (seeThrough > 0.0) {
  vec3 ray = normalize(vRoomRay);
  float facing = max(ray.z, 0.0);
  ray.z = max(ray.z, 0.03);
  vec2 slide = ray.xy / ray.z;
  vec3 size = vRoomSize.xyz;
  float turn = vRoomSize.w;
  float side = sign(turn);
  bool isSideWindow = abs(turn) > 0.5 && abs(turn) < 1.5;
  float seed = abs(vRoomKey.y);
  vec3 start = vec3(vRoomSpot, 0.0);
  if (isSideWindow) {
    start = vec3(side > 0.0 ? size.x : 0.0, vRoomSpot.y, vRoomSpot.x);
    ray = vec3(-ray.z * side, ray.y, ray.x * side);
  }
  vec3 reach = mix(start, size - start, step(0.0, ray));
  vec3 steps = reach / max(abs(ray), vec3(1e-4));
  float travel = min(steps.x, min(steps.y, steps.z));
  vec3 hit = start + ray * travel;
  vec3 spot = clamp(hit / size, 0.0, 1.0);
  vec2 grain = roomGrain / size.xy;
  float level = clamp(log2(max(grain.x, grain.y) * ${(PICTURE_SIZE * 0.6).toFixed(1)} + 1e-4), 0.0, 5.0);
  float picture = floor(vRoomKey.x);
  bool isFlipped = isMirrored(vRoomKey.x, seed);
  bool isFrontWall = isSideWindow && steps.z <= travel && ray.z < 0.0;
  vec3 from = start / size;
  vec3 way = ray / size;
  if (isFlipped) {
    from.x = 1.0 - from.x;
    way.x = -way.x;
    spot.x = 1.0 - spot.x;
  }
  if (picture < -0.5) roomLight = plainRoom(spot);
  else if (isFrontWall) roomLight = readRoom(vec3((side > 0.0) == isFlipped ? 0.0 : 1.0, spot.y, 0.12), picture, 0.0, max(level, 3.0)).rgb;
  else roomLight = readRoom(spot, picture, 0.0, level).rgb;
  if (isFrontWall) roomLight = otherWindow(hit.xy, vRoomOther, seed, vRoomKey.y > 0.0, roomLight);
  else if (abs(turn) > 1.5 && steps.x <= travel && ray.x * side > 0.0) roomLight = otherWindow(hit.zy, vRoomOther, seed, vRoomKey.y > 0.0, roomLight);
  if (picture > -0.5) {
    vec4 furniture = findFurniture(from, way, travel, picture, level, size.z);
    roomLight = mix(roomLight, furniture.rgb, furniture.a);
  }
  roomLight *= ${ROOM_LIGHT.toFixed(3)} * (0.6 + 0.6 * roomRandom(seed, 2.0));
  if (roomRandom(seed, 10.0) < 0.1) roomLight *= vec3(1.75, 1.45, 1.05);
  vec4 curtain = vec4(0.0);
  if (vRoomKey.y > 0.0) curtain = curtainAt(vRoomSpot + slide * min(${CURTAIN_DEPTH.toFixed(3)}, 0.6 * facing), seed, vRoomPane, roomGrain.x);
  roomLight = mix(roomLight, curtain.rgb * 0.07, curtain.a);
  roomLight *= seeThrough * (1.0 - pow(1.0 - facing, 4.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, curtain.rgb * curtain.a * 0.62, seeThrough);
}
`;

function furnitureTable(): THREE.DataTexture {
  const width = MOST_ITEMS * 2;
  const numbers = new Float32Array(width * ROOM_FURNITURE.length * 4);
  ROOM_FURNITURE.forEach((items, picture) => {
    items.forEach(([x0, y0, z0, x1, y1, z1, layer, isSolid], i) => {
      numbers.set([x0, y0, z0, layer, x1, y1, z1, isSolid], picture * width * 4 + i * NUMBERS_PER_ITEM);
    });
  });
  const table = new THREE.DataTexture(numbers, width, ROOM_FURNITURE.length, THREE.RGBAFormat, THREE.FloatType);
  table.needsUpdate = true;
  return table;
}

export interface RoomTextures {
  readonly pictures: THREE.Texture;
  readonly depths: THREE.Texture;
}

export function addRooms(material: THREE.MeshStandardMaterial, { pictures, depths }: RoomTextures): void {
  depths.minFilter = depths.magFilter = THREE.NearestFilter;
  depths.generateMipmaps = false;
  const furniture = furnitureTable();
  material.onBeforeCompile = (shader) => {
    shader.uniforms["roomFurniture"] = { value: furniture };
    shader.uniforms["roomPictures"] = { value: pictures };
    shader.uniforms["roomDepths"] = { value: depths };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${FRAGMENT}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;");
  };
}
