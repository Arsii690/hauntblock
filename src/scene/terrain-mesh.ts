import {
  InstancedMesh,
  BoxGeometry,
  MeshStandardMaterial,
  Color,
  Matrix4,
  Vector3,
  Quaternion,
  Ray,
  Box3,
} from 'three';
import { TerrainBlock } from '../world/terrain-builder';

const TEMP_MATRIX = new Matrix4();
const TEMP_POSITION = new Vector3();
const TEMP_SCALE = new Vector3();
const TEMP_QUATERNION = new Quaternion();
const TEMP_COLOR = new Color();
const TEMP_FORWARD = new Vector3();
const TEMP_UP = new Vector3();
const TEMP_RIGHT = new Vector3();
const TEMP_UP2 = new Vector3();
const TEMP_RAY_ORIGIN = new Vector3();
const TEMP_RAY_DIR = new Vector3();
const TEMP_BOX = new Box3();
const TEMP_INVERSE_MATRIX = new Matrix4();

export class TerrainMesh {
  readonly mesh: InstancedMesh;
  private readonly blocks: TerrainBlock[];
  private readonly hidden: Set<number>;
  private readonly matrices: Matrix4[];
  private readonly quaternions: Quaternion[];

  constructor(blocks: TerrainBlock[], material: MeshStandardMaterial) {
    this.blocks = blocks;
    this.hidden = new Set();
    this.matrices = [];
    this.quaternions = [];

    const geometry = new BoxGeometry(1, 1, 1);
    this.mesh = new InstancedMesh(geometry, material, blocks.length);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];

      TEMP_POSITION.set(block.position.x, block.position.y, block.position.z);
      TEMP_FORWARD.copy(TEMP_POSITION).normalize().negate();

      TEMP_UP.set(0, 1, 0);
      TEMP_RIGHT.crossVectors(TEMP_UP, TEMP_FORWARD);
      const rightLen = TEMP_RIGHT.length();
      if (rightLen < 0.001) {
        TEMP_RIGHT.set(1, 0, 0);
      } else {
        TEMP_RIGHT.divideScalar(rightLen);
      }

      TEMP_UP2.crossVectors(TEMP_FORWARD, TEMP_RIGHT);

      TEMP_MATRIX.makeBasis(TEMP_RIGHT, TEMP_UP2, TEMP_FORWARD);
      TEMP_QUATERNION.setFromRotationMatrix(TEMP_MATRIX);
      this.quaternions.push(TEMP_QUATERNION.clone());

      TEMP_SCALE.set(block.size.x, block.size.y, block.size.z);
      TEMP_MATRIX.compose(TEMP_POSITION, TEMP_QUATERNION, TEMP_SCALE);
      this.matrices.push(TEMP_MATRIX.clone());

      this.mesh.setMatrixAt(i, TEMP_MATRIX);
      TEMP_COLOR.setRGB(block.color.r, block.color.g, block.color.b);
      this.mesh.setColorAt(i, TEMP_COLOR);
    }

    this.mesh.count = blocks.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  hide(cellIndex: number): void {
    this.hidden.add(cellIndex);
    const i = this.blocks.findIndex((b) => b.cellIndex === cellIndex);
    if (i === -1) return;

    const block = this.blocks[i];
    TEMP_POSITION.set(block.position.x, block.position.y, block.position.z);
    TEMP_SCALE.set(0, 0, 0);
    TEMP_MATRIX.compose(TEMP_POSITION, this.quaternions[i], TEMP_SCALE);
    this.mesh.setMatrixAt(i, TEMP_MATRIX);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  show(cellIndex: number): void {
    this.hidden.delete(cellIndex);
    const i = this.blocks.findIndex((b) => b.cellIndex === cellIndex);
    if (i === -1) return;

    const block = this.blocks[i];
    TEMP_POSITION.set(block.position.x, block.position.y, block.position.z);
    TEMP_SCALE.set(block.size.x, block.size.y, block.size.z);
    TEMP_MATRIX.compose(TEMP_POSITION, this.quaternions[i], TEMP_SCALE);
    this.mesh.setMatrixAt(i, TEMP_MATRIX);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  isHidden(cellIndex: number): boolean {
    return this.hidden.has(cellIndex);
  }

  raycast(
    ray: Ray,
    maxDistance: number
  ): { block: TerrainBlock; distance: number; blockIndex: number } | null {
    let nearest: { block: TerrainBlock; distance: number; blockIndex: number } | null = null;

    for (let i = 0; i < this.blocks.length; i++) {
      const block = this.blocks[i];
      if (this.hidden.has(block.cellIndex)) continue;

      TEMP_INVERSE_MATRIX.copy(this.matrices[i]).invert();
      TEMP_RAY_ORIGIN.copy(ray.origin).applyMatrix4(TEMP_INVERSE_MATRIX);
      TEMP_RAY_DIR.copy(ray.direction).transformDirection(TEMP_INVERSE_MATRIX);

      TEMP_BOX.min.set(-0.5, -0.5, -0.5);
      TEMP_BOX.max.set(0.5, 0.5, 0.5);

      const localRay = new Ray(TEMP_RAY_ORIGIN.clone(), TEMP_RAY_DIR.clone());
      const point = localRay.intersectBox(TEMP_BOX, TEMP_POSITION);
      if (point) {
        point.applyMatrix4(this.matrices[i]);
        const distance = ray.origin.distanceTo(point);
        if (distance <= maxDistance && (!nearest || distance < nearest.distance)) {
          nearest = { block, distance, blockIndex: i };
        }
      }
    }

    return nearest;
  }
}
