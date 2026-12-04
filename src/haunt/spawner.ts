// Portal spawner - replaces the scare director with a portal-based spawning system
// Pure module with no side effects

export type CreatureType = 'ghost' | 'bat' | 'miniSkeleton' | 'vampire' | 'pumpkinImp' | 'gloomling' | 'lanternMoth';

export interface SpawnState {
  nextSpawnTime: number;
  aliveCreatures: number;
}

const SPAWN_INTERVAL = 1000; // 1.0 s
const MAX_ALIVE = 5;

export function initialSpawnState(nowMs: number): SpawnState {
  return {
    nextSpawnTime: nowMs + SPAWN_INTERVAL,
    aliveCreatures: 0,
  };
}

export function nextSpawnTime(currentTime: number): number {
  return currentTime + SPAWN_INTERVAL;
}

export function canSpawn(alive: number): boolean {
  return alive < 4;
}

export function pickPortalPosition(
  rng: () => number,
  w: number,
  h: number,
  taken: Array<{ x: number; y: number }>
): { x: number; y: number } | null {
  const minX = w * 0.15;
  const maxX = w * 0.85;
  const minY = h * 0.18;
  const maxY = h * 0.70;
  const minDist = 90;

  for (let attempt = 0; attempt < 20; attempt++) {
    const x = minX + rng() * (maxX - minX);
    const y = minY + rng() * (maxY - minY);

    // Check distance from all taken points
    let valid = true;
    for (const point of taken) {
      const dist = Math.hypot(x - point.x, y - point.y);
      if (dist < minDist) {
        valid = false;
        break;
      }
    }

    if (valid) {
      return { x, y };
    }
  }

  return null;
}

export function pickCreatureType(rng: () => number): CreatureType {
  const r = rng() * 100;
  
  // ghost 25, bat 20, miniSkeleton 15, vampire 15, pumpkinImp 10, gloomling 10, lanternMoth 5
  if (r < 25) return 'ghost';
  if (r < 45) return 'bat';
  if (r < 60) return 'miniSkeleton';
  if (r < 75) return 'vampire';
  if (r < 85) return 'pumpkinImp';
  if (r < 95) return 'gloomling';
  return 'lanternMoth';
}
