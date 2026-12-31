import * as THREE from "three";

export interface GeometryData {
  readonly attributes: ReadonlyArray<{ readonly name: string; readonly size: number; readonly values: Float32Array }>;
  readonly index: Uint32Array | null;
  readonly sphere: readonly [x: number, y: number, z: number, radius: number];
}

export function packGeometry(geometry: THREE.BufferGeometry): GeometryData {
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere!;
  return {
    attributes: Object.entries(geometry.attributes).map(([name, attribute]) => ({
      name,
      size: attribute.itemSize,
      values: attribute.array as Float32Array,
    })),
    index: geometry.index ? Uint32Array.from(geometry.index.array) : null,
    sphere: [center.x, center.y, center.z, radius],
  };
}

export function unpackGeometry({ attributes, index, sphere }: GeometryData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const { name, size, values } of attributes) geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
  if (index) geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const [x, y, z, radius] = sphere;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), radius);
  return geometry;
}

export function buffersOf({ attributes, index }: GeometryData): ArrayBuffer[] {
  return [...attributes.map(({ values }) => values.buffer as ArrayBuffer), ...(index ? [index.buffer as ArrayBuffer] : [])];
}

export function sizeOf({ attributes, index }: GeometryData): number {
  return attributes.reduce((sum, { values }) => sum + values.byteLength, index?.byteLength ?? 0);
}
