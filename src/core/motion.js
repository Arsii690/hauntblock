// HauntBlock · core · arsii
// Motion math: the gold slash, springs, smoothing, flight paths and easing.
// All functions are pure. Screen and image coordinates are uv:
// x 0..1 left to right, y 0..1 bottom to top.

/**
 * The slash leans like `/`: moving up by dy (uv) moves it right by
 * dy * SLASH_LEAN / aspect (uv).
 */
export const SLASH_LEAN = 0.42;

/**
 * x (uv) of the gold slash at height y.
 * @param {number} split slash position at mid height (uv)
 * @param {number} y height (uv)
 * @param {number} aspect screen width / height
 * @returns {number}
 */
export function slashX(split, y, aspect) {
  return split + ((y - 0.5) * SLASH_LEAN) / aspect;
}

/**
 * True when the point is strictly right of the slash.
 * @param {number} x
 * @param {number} y
 * @param {number} split
 * @param {number} aspect
 * @returns {boolean}
 */
export function isHaunted(x, y, split, aspect) {
  return x > slashX(split, y, aspect);
}

/**
 * The split value whose slash passes through (x, y).
 * @param {number} x
 * @param {number} y
 * @param {number} aspect
 * @returns {number}
 */
export function splitThrough(x, y, aspect) {
  return x - ((y - 0.5) * SLASH_LEAN) / aspect;
}

/**
 * Critically damped spring step. Returns a new state.
 * @param {{x: number, v: number}} state
 * @param {number} target
 * @param {number} dt seconds; dt <= 0 returns a copy of state
 * @param {number} [omega] stiffness, 1 / seconds
 * @returns {{x: number, v: number}}
 */
export function springStep(state, target, dt, omega = 6) {
  if (!(dt > 0)) return { x: state.x, v: state.v };
  const d = state.x - target;
  const e = Math.exp(-omega * dt);
  const b = state.v + omega * d;
  return {
    x: target + (d + b * dt) * e,
    v: (state.v - omega * b * dt) * e,
  };
}

/**
 * Exponential smoothing toward a target.
 * @param {number} current
 * @param {number} target
 * @param {number} dt seconds
 * @param {number} rate 1 / seconds
 * @returns {number}
 */
export function smoothToward(current, target, dt, rate) {
  return current + (target - current) * (1 - Math.exp(-rate * Math.max(dt, 0)));
}

/**
 * Point on a figure eight (a lemniscate-like loop, period 2π).
 * @param {number} t
 * @param {number} cx
 * @param {number} cy
 * @param {number} cz
 * @param {number} rx
 * @param {number} ry
 * @param {number} rz
 * @returns {[number, number, number]}
 */
export function figureEight(t, cx, cy, cz, rx, ry, rz) {
  return [cx + rx * Math.sin(t), cy + (ry * Math.sin(2 * t)) / 2, cz + rz * Math.cos(t)];
}

/**
 * @param {number} x
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 */
export function clamp(x, lo, hi) {
  return Math.min(Math.max(x, lo), hi);
}

/**
 * Cubic ease in and out. t is clamped to 0..1.
 * @param {number} t
 * @returns {number}
 */
export function easeInOutCubic(t) {
  const c = clamp(t, 0, 1);
  if (c < 0.5) return 4 * c * c * c;
  const u = 2 - 2 * c;
  return 1 - (u * u * u) / 2;
}
