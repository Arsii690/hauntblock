import {
  InstancedMesh,
  BoxGeometry,
  MeshBasicMaterial,
  Color,
  Matrix4,
  Vector3,
  Quaternion,
  Ray,
  Box3,
  SRGBColorSpace,
} from 'three';
import { TerrainBlock } from '../world/terrain-builder';

const TEMP_MATRIX = new Matrix4();
const TEMP_POSITION = new Vector3();
const TEMP_SCALE = new Vector3();
const TEMP_QUATERNION = new Quaternion();
const TEMP_COLOR = new Color();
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

  constructor(blocks: TerrainBlock[], material: MeshBasicMaterial) {
    this.blocks = blocks;
    this.hidden = new Set();
    this.matrices = [];
    this.quaternions = [];

    const geometry = new BoxGeometry(1, 1, 1);
    this.mesh = new InstancedMesh(geometry, material, blocks.length);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];

      // Compute ray direction
      const dist = Math.sqrt(
        block.frontFace.x * block.frontFace.x +
        block.frontFace.y * block.frontFace.y +
        block.frontFace.z * block.frontFace.z
      );
      const rx = block.frontFace.x / dist;
      const ry = block.frontFace.y / dist;
      const rz = block.frontFace.z / dist;

      // Instance matrix columns
      const xAxis = new Vector3(block.size.x, 0, 0);
      const yAxis = new Vector3(0, block.size.y, 0);
      const zAxis = new Vector3(rx * block.size.z, ry * block.size.z, rz * block.size.z);

      TEMP_MATRIX.makeBasis(xAxis, yAxis, zAxis);
      TEMP_MATRIX.setPosition(block.position.x, block.position.y, block.position.z);
      
      this.matrices.push(TEMP_MATRIX.clone());
      
      // Store identity quaternion for compatibility
      TEMP_QUATERNION.set(0, 0, 0, 1);
      this.quaternions.push(TEMP_QUATERNION.clone());

      this.mesh.setMatrixAt(i, TEMP_MATRIX);
      TEMP_COLOR.setRGB(block.color.r, block.color.g, block.color.b, SRGBColorSpace);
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
    
    // Compute sheared matrix with zero scale
    const dist = Math.sqrt(
      block.frontFace.x * block.frontFace.x +
      block.frontFace.y * block.frontFace.y +
      block.frontFace.z * block.frontFace.z
    );
    const rx = block.frontFace.x / dist;
    const ry = block.frontFace.y / dist;
    const rz = block.frontFace.z / dist;

    const xAxis = new Vector3(0, 0, 0);
    const yAxis = new Vector3(0, 0, 0);
    const zAxis = new Vector3(0, 0, 0);

    TEMP_MATRIX.makeBasis(xAxis, yAxis, zAxis);
    TEMP_MATRIX.setPosition(block.position.x, block.position.y, block.position.z);
    
    this.mesh.setMatrixAt(i, TEMP_MATRIX);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  show(cellIndex: number): void {
    this.hidden.delete(cellIndex);
    const i = this.blocks.findIndex((b) => b.cellIndex === cellIndex);
    if (i === -1) return;

    const block = this.blocks[i];
    
    // Restore sheared matrix
    const dist = Math.sqrt(
      block.frontFace.x * block.frontFace.x +
      block.frontFace.y * block.frontFace.y +
      block.frontFace.z * block.frontFace.z
    );
    const rx = block.frontFace.x / dist;
    const ry = block.frontFace.y / dist;
    const rz = block.frontFace.z / dist;

    const xAxis = new Vector3(block.size.x, 0, 0);
    const yAxis = new Vector3(0, block.size.y, 0);
    const zAxis = new Vector3(rx * block.size.z, ry * block.size.z, rz * block.size.z);

    TEMP_MATRIX.makeBasis(xAxis, yAxis, zAxis);
    TEMP_MATRIX.setPosition(block.position.x, block.position.y, block.position.z);
    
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
