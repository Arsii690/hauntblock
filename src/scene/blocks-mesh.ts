import { Group, InstancedMesh, BoxGeometry, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { Cell, BlockType, MAX_BLOCKS } from '../core/types';

const TEMP_MATRIX = new Matrix4();
const TEMP_POSITION = new Vector3();

export class BlocksMesh {
  readonly group: Group;
  private readonly meshes: InstancedMesh[];

  constructor(materials: readonly MeshStandardMaterial[]) {
    this.group = new Group();
    const geometry = new BoxGeometry(0.1, 0.1, 0.1);

    this.meshes = materials.map((material) => {
      const mesh = new InstancedMesh(geometry, material, MAX_BLOCKS);
      mesh.frustumCulled = false;
      mesh.count = 0;
      return mesh;
    });

    this.meshes.forEach((mesh) => this.group.add(mesh));
  }

  sync(blocks: readonly { cell: Cell; type: BlockType }[]): void {
    // Reset all counts first
    this.meshes.forEach((mesh) => {
      mesh.count = 0;
    });

    // Group blocks by type
    const byType: Map<BlockType, { cell: Cell; type: BlockType }[]> = new Map();
    for (let t = 0; t <= 4; t++) {
      byType.set(t as BlockType, []);
    }

    for (const block of blocks) {
      const list = byType.get(block.type);
      if (list) {
        list.push(block);
      }
    }

    // Update each instanced mesh
    for (const [type, list] of byType) {
      const mesh = this.meshes[type];
      for (let i = 0; i < list.length; i++) {
        const c = list[i].cell;
        TEMP_POSITION.set((c.x + 0.5) * 0.1, (c.y + 0.5) * 0.1, (c.z + 0.5) * 0.1);
        TEMP_MATRIX.setPosition(TEMP_POSITION);
        mesh.setMatrixAt(i, TEMP_MATRIX);
      }
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}