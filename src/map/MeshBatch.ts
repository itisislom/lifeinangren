import * as THREE from "three";

export type Vec3 = readonly [x: number, y: number, z: number];
export type Uv = readonly [u: number, v: number];

const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();

export class MeshBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  get isEmpty(): boolean {
    return this.indices.length === 0;
  }

  polygon(corners: readonly Vec3[], uvs: readonly Uv[], color: THREE.Color): void {
    const [a, b, c] = corners as readonly [Vec3, Vec3, Vec3];
    edgeA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    edgeB.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const normal = edgeA.cross(edgeB).normalize();
    const first = this.positions.length / 3;
    corners.forEach((corner, i) => {
      this.positions.push(...corner);
      this.normals.push(normal.x, normal.y, normal.z);
      this.uvs.push(...uvs[i]!);
      this.colors.push(color.r, color.g, color.b);
    });
    for (let i = 1; i + 1 < corners.length; i++) this.indices.push(first, first + i, first + i + 1);
  }

  band(
    from: { readonly points: readonly Vec3[]; readonly normals: readonly Vec3[] },
    to: { readonly points: readonly Vec3[]; readonly normals: readonly Vec3[] },
    breadth: number,
    length: number,
    color: THREE.Color,
  ): void {
    const count = from.points.length;
    const first = this.positions.length / 3;
    [from, to].forEach(({ points, normals }, row) =>
      points.forEach((point, i) => {
        this.positions.push(...point);
        this.normals.push(...normals[i]!);
        this.uvs.push((i / (count - 1)) * breadth, row * length);
        this.colors.push(color.r, color.g, color.b);
      }),
    );
    for (let i = 0; i + 1 < count; i++) {
      const a = first + i;
      this.indices.push(a, a + 1, a + count, a + 1, a + count + 1, a + count);
    }
  }

  toGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }

  build(material: THREE.Material, name: string): THREE.Mesh | null {
    if (this.isEmpty) return null;
    const mesh = new THREE.Mesh(this.toGeometry(), material);
    mesh.name = name;
    return mesh;
  }
}
