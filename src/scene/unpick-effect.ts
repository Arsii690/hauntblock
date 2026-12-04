import {
  Group,
  LineSegments,
  EdgesGeometry,
  BoxGeometry,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { Cell, BlockType } from '../core/types';
import { cellCenter } from '../core/grid';

const LINE_DURATION = 120;
const TOTAL_DURATION = 300;

export class UnpickEffect {
  readonly object: Group;
  private readonly line: LineSegments;
  private readonly box: Mesh;
  private readonly transparentMaterials: MeshStandardMaterial[];
  private startTime: number | null = null;
  private readonly reducedMotion: boolean;

  constructor(materials: readonly MeshStandardMaterial[]) {
    this.object = new Group();
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Create line for thread effect
    const lineGeometry = new EdgesGeometry(new BoxGeometry(0.1, 0.1, 0.1));
    const lineMaterial = new LineBasicMaterial({ color: '#4DFFC3' });
    this.line = new LineSegments(lineGeometry, lineMaterial);
    this.object.add(this.line);

    // Create box with transparent materials - keep all five clones
    const boxGeometry = new BoxGeometry(0.1, 0.1, 0.1);
    this.transparentMaterials = materials.map((mat) => {
      const clone = mat.clone();
      clone.transparent = true;
      clone.opacity = 1;
      return clone;
    });

    this.box = new Mesh(boxGeometry, this.transparentMaterials[0]);
    this.object.add(this.box);

    this.object.visible = false;
  }

  start(cell: Cell, type: BlockType, nowMs: number): void {
    if (this.reducedMotion) {
      this.object.visible = false;
      return;
    }

    // Move to cell position
    const center = cellCenter(cell);
    this.object.position.set(center.x, center.y, center.z);

    // Reset scale and opacity
    this.object.scale.set(1, 1, 1);
    this.box.material = this.transparentMaterials[type];
    this.box.material.opacity = 1;

    // Reset line draw range
    const lineGeo = this.line.geometry as EdgesGeometry;
    lineGeo.setDrawRange(0, 0);

    this.startTime = nowMs;
    this.object.visible = true;
  }

  startBox(position: { x: number; y: number; z: number }, size: { x: number; y: number; z: number }, nowMs: number): void {
    if (this.reducedMotion) {
      this.object.visible = false;
      return;
    }

    // Move to position
    this.object.position.set(position.x, position.y, position.z);

    // Set scale to match terrain block size
    this.object.scale.set(size.x / 0.1, size.y / 0.1, size.z / 0.1);
    
    // Use a default material with full opacity
    this.box.material = this.transparentMaterials[0];
    this.box.material.opacity = 1;

    // Reset line draw range
    const lineGeo = this.line.geometry as EdgesGeometry;
    lineGeo.setDrawRange(0, 0);

    this.startTime = nowMs;
    this.object.visible = true;
  }

  update(nowMs: number): void {
    if (this.startTime === null || !this.object.visible) {
      return;
    }

    const elapsed = nowMs - this.startTime;

    if (elapsed >= TOTAL_DURATION) {
      this.object.visible = false;
      this.startTime = null;
      return;
    }

    // Phase 1: thread runs around edges (0 to 120ms)
    if (elapsed <= LINE_DURATION) {
      const progress = elapsed / LINE_DURATION;
      const lineGeo = this.line.geometry as EdgesGeometry;
      const maxVertices = 24; // 12 edges * 2 vertices
      lineGeo.setDrawRange(0, Math.floor(12 * progress) * 2);
    }

    // Phase 2: box shrinks and fades (120 to 300ms)
    if (elapsed > LINE_DURATION) {
      const fadeElapsed = elapsed - LINE_DURATION;
      const fadeProgress = fadeElapsed / (TOTAL_DURATION - LINE_DURATION);

      // Scale from 1 to 0
      const scale = 1 - fadeProgress;
      this.object.scale.set(scale, scale, scale);

      // Opacity from 1 to 0
      const material = this.box.material as MeshStandardMaterial;
      material.opacity = 1 - fadeProgress;
    }
  }
}