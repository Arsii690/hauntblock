import { WebGLRenderer } from 'three';

export interface FilterHooks {
  notice(text: string): void;
  onHome(): void;
}

export function startFilter(
  renderer: WebGLRenderer,
  overlay: HTMLElement,
  hooks: FilterHooks,
  stream: MediaStream
): () => void {
  // Stub: will be implemented in task 4
  // Stop function: stops camera tracks
  const stop = () => {
    stream.getTracks().forEach(t => t.stop());
  };

  // TODO: implement filter rendering in task 4

  return stop;
}

export function getLastCapture(): Blob | null {
  // Stub: will be implemented in task 4
  return null;
}