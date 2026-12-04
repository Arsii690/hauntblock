// HauntBlock · core · arsii
// Spell sigil recogniser: a unistroke recogniser after the $1 recogniser
// (Wobbrock, Wilson and Li, UIST 2007). Resample, rotate to the indicative angle,
// scale to a square, translate to the origin, then a golden-section search for the best angle.
// Every function is pure: it never mutates its input and never returns NaN for finite input.

/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ name: string, points: Point[] }} Template
 */

/** Points after resampling. */
export const SIGIL_N = 64;
/** Side of the reference square. */
export const SIGIL_SIZE = 250;
/** Half the diagonal of the reference square. */
export const SIGIL_HALF_DIAGONAL = 0.5 * Math.sqrt(2 * SIGIL_SIZE ** 2);

/** Strokes shorter than this are not recognised. */
const MIN_STROKE_LENGTH = 1e-6;
/** A side of the bounding box shorter than this is left unscaled. */
const MIN_SIDE = 1e-9;
/** Angle step at which `recognize` stops its search (0.0057 degrees). */
const RECOGNIZE_EPS = 1e-4;
/** Golden ratio conjugate, (sqrt(5) - 1) / 2. */
const PHI = 0.5 * (Math.sqrt(5) - 1);

/**
 * Sum of segment lengths; 0 for fewer than 2 points.
 * @param {Point[]} points
 * @returns {number}
 */
export function pathLength(points) {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    d += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return d;
}

/**
 * n points equally spaced along the path (by path length). The first point equals the input's
 * first point and the last equals the input's last point. Empty input gives []. Fewer than 2
 * points, or a path of zero length, gives n copies of the first point.
 * @param {Point[]} points
 * @param {number} [n]
 * @returns {Point[]}
 */
export function resample(points, n = SIGIL_N) {
  if (points.length === 0) return [];
  const count = Math.floor(n);
  if (!(count >= 1)) return [];
  const first = points[0];
  const total = pathLength(points);
  if (points.length < 2 || !(total > 0)) {
    const copies = [];
    for (let i = 0; i < count; i++) copies.push({ x: first.x, y: first.y });
    return copies;
  }
  const last = points[points.length - 1];
  const out = [{ x: first.x, y: first.y }];
  if (count === 1) return out;
  const step = total / (count - 1);
  let seg = 0; // current segment runs from points[seg] to points[seg + 1]
  let before = 0; // path length up to points[seg]
  for (let i = 1; i < count - 1; i++) {
    const target = i * step;
    let segLen = Math.hypot(points[seg + 1].x - points[seg].x, points[seg + 1].y - points[seg].y);
    while (seg < points.length - 2 && before + segLen < target) {
      before += segLen;
      seg++;
      segLen = Math.hypot(points[seg + 1].x - points[seg].x, points[seg + 1].y - points[seg].y);
    }
    const t = segLen > 0 ? Math.min(1, Math.max(0, (target - before) / segLen)) : 0;
    const a = points[seg];
    const b = points[seg + 1];
    out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
  }
  out.push({ x: last.x, y: last.y });
  return out;
}

/**
 * Mean of the points; the origin for no points.
 * @param {Point[]} points
 * @returns {Point}
 */
export function centroid(points) {
  if (points.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/**
 * Angle from the first point to the centroid.
 * @param {Point[]} points
 * @returns {number}
 */
export function indicativeAngle(points) {
  if (points.length === 0) return 0;
  const c = centroid(points);
  return Math.atan2(c.y - points[0].y, c.x - points[0].x);
}

/**
 * Rotate about the centroid.
 * @param {Point[]} points
 * @param {number} angle radians
 * @returns {Point[]}
 */
export function rotateBy(points, angle) {
  const c = centroid(points);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((p) => ({
    x: (p.x - c.x) * cos - (p.y - c.y) * sin + c.x,
    y: (p.x - c.x) * sin + (p.y - c.y) * cos + c.y,
  }));
}

/**
 * Non-uniform scale of the bounding box to size x size. A side shorter than 1e-9 is left unscaled.
 * @param {Point[]} points
 * @param {number} [size]
 * @returns {Point[]}
 */
export function scaleToSquare(points, size = SIGIL_SIZE) {
  if (points.length === 0) return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const sx = w < MIN_SIDE ? 1 : size / w;
  const sy = h < MIN_SIDE ? 1 : size / h;
  return points.map((p) => ({ x: p.x * sx, y: p.y * sy }));
}

/**
 * Move the centroid to (0, 0).
 * @param {Point[]} points
 * @returns {Point[]}
 */
export function translateToOrigin(points) {
  const c = centroid(points);
  return points.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

/**
 * resample(SIGIL_N), rotate by minus the indicative angle, scale to the square, translate to the origin.
 * @param {Point[]} points
 * @returns {Point[]}
 */
export function normalize(points) {
  const resampled = resample(points, SIGIL_N);
  const rotated = rotateBy(resampled, -indicativeAngle(resampled));
  return translateToOrigin(scaleToSquare(rotated, SIGIL_SIZE));
}

/**
 * Mean distance between points with the same index. If the lengths differ, only the shared
 * indexes count. 0 when there are no points to compare.
 * @param {Point[]} a
 * @param {Point[]} b
 * @returns {number}
 */
export function pathDistance(a, b) {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let d = 0;
  for (let i = 0; i < len; i++) d += Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
  return d / len;
}

/**
 * Golden-section search over rotateBy(points, angle) for the smallest pathDistance to template.points.
 * @param {Point[]} points
 * @param {Template} template
 * @param {number} [from]
 * @param {number} [to]
 * @param {number} [eps] stop when the angle interval is narrower than this
 * @returns {number}
 */
export function distanceAtBestAngle(
  points,
  template,
  from = -Math.PI / 4,
  to = Math.PI / 4,
  eps = Math.PI / 90,
) {
  const stop = eps > 1e-9 ? eps : 1e-9;
  const f = (angle) => pathDistance(rotateBy(points, angle), template.points);
  let a = from;
  let b = to;
  let x1 = PHI * a + (1 - PHI) * b;
  let f1 = f(x1);
  let x2 = (1 - PHI) * a + PHI * b;
  let f2 = f(x2);
  while (Math.abs(b - a) > stop) {
    if (f1 < f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = PHI * a + (1 - PHI) * b;
      f1 = f(x1);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = (1 - PHI) * a + PHI * b;
      f2 = f(x2);
    }
  }
  return Math.min(f1, f2);
}

/**
 * @param {string} name
 * @param {Point[]} points raw stroke
 * @returns {Template}
 */
export function makeTemplate(name, points) {
  return { name, points: normalize(points) };
}

/**
 * Best template for a stroke. score = 1 - d / SIGIL_HALF_DIAGONAL, clamped to 0..1. No templates,
 * fewer than 2 points, or a stroke shorter than 1e-6 gives { name: null, score: 0 }.
 * @param {Point[]} points raw stroke
 * @param {Template[]} templates
 * @returns {{ name: string | null, score: number }}
 */
export function recognize(points, templates) {
  if (!templates || templates.length === 0 || points.length < 2) return { name: null, score: 0 };
  if (!(pathLength(points) >= MIN_STROKE_LENGTH)) return { name: null, score: 0 };
  const candidate = normalize(points);
  let best = Infinity;
  let name = null;
  for (const template of templates) {
    const d = distanceAtBestAngle(
      candidate,
      template,
      -Math.PI / 4,
      Math.PI / 4,
      RECOGNIZE_EPS,
    );
    if (name === null || d < best) {
      best = d;
      name = template.name;
    }
  }
  if (name === null) return { name: null, score: 0 };
  const score = Math.min(1, Math.max(0, 1 - best / SIGIL_HALF_DIAGONAL));
  return { name, score };
}

/**
 * Insert 9 points between neighbours (10 points per segment, plus the final vertex).
 * @param {Array<[number, number]>} vertices
 * @returns {Point[]}
 */
function densify(vertices) {
  const out = [];
  for (let i = 0; i < vertices.length - 1; i++) {
    const [ax, ay] = vertices[i];
    const [bx, by] = vertices[i + 1];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      out.push({ x: ax + t * (bx - ax), y: ay + t * (by - ay) });
    }
  }
  const [lx, ly] = vertices[vertices.length - 1];
  out.push({ x: lx, y: ly });
  return out;
}

/**
 * The raw strokes of the built-in sigils.
 * circle: 48 points counter-clockwise from angle 0, and reversed.
 * zigzag: a lightning bolt, a Z and a W, each densified and each reversed.
 * eight: a sideways and an upright figure eight (t = 2 pi i / 64, so the loop is not closed and its
 * first point is not repeated), scaled to 100 units wide, and both reversed.
 * @returns {{ circle: Point[][], zigzag: Point[][], eight: Point[][] }}
 */
export function sigilStrokes() {
  const circle = [];
  for (let i = 0; i < 48; i++) {
    const t = (2 * Math.PI * i) / 48;
    circle.push({ x: Math.cos(t), y: Math.sin(t) });
  }

  const zigzag = [
    densify([[60, 0], [20, 55], [70, 55], [30, 110]]),
    densify([[0, 0], [100, 0], [0, 100], [100, 100]]),
    densify([[0, 0], [25, 60], [50, 0], [75, 60], [100, 0]]),
  ];

  const sideways = [];
  const upright = [];
  for (let i = 0; i < 64; i++) {
    const t = (2 * Math.PI * i) / 64;
    const x = 50 * Math.sin(t);
    const y = 50 * (Math.sin(2 * t) / 2);
    sideways.push({ x, y });
    upright.push({ x: y, y: x });
  }

  const withReversed = (strokes) => [
    ...strokes,
    ...strokes.map((s) => s.map((p) => ({ x: p.x, y: p.y })).reverse()),
  ];
  return {
    circle: withReversed([circle]),
    zigzag: withReversed(zigzag),
    eight: withReversed([sideways, upright]),
  };
}

/**
 * makeTemplate(name, stroke) for every stroke in sigilStrokes().
 * @returns {Template[]}
 */
export function sigilTemplates() {
  const strokes = sigilStrokes();
  const templates = [];
  for (const name of Object.keys(strokes)) {
    for (const stroke of strokes[name]) templates.push(makeTemplate(name, stroke));
  }
  return templates;
}
