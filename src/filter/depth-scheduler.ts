/**
 * Pure depth scheduler for managing depth estimation requests.
 * Controls timing and state of depth estimation to avoid overwhelming the worker.
 */

export type DepthState =
  | { kind: 'idle'; lastRequestTime: number }
  | { kind: 'pending'; requestTime: number }
  | { kind: 'stopped' };

/**
 * Creates the initial depth scheduler state.
 * @returns Initial idle state with lastRequestTime set to -Infinity
 */
export function initialState(): DepthState {
  return { kind: 'idle', lastRequestTime: -Infinity };
}

/**
 * Determines whether a new depth request should be made.
 * @param state - Current depth scheduler state
 * @param nowMs - Current time in milliseconds
 * @returns true if state is 'idle' and at least 250ms have passed since last request
 */
export function shouldRequest(state: DepthState, nowMs: number): boolean {
  if (state.kind !== 'idle') {
    return false;
  }
  return nowMs - state.lastRequestTime >= 250;
}

/**
 * Marks a depth request as pending.
 * @param state - Current depth scheduler state
 * @param nowMs - Current time in milliseconds
 * @returns New state with kind 'pending' if state was 'idle', otherwise unchanged
 */
export function markPending(state: DepthState, nowMs: number): DepthState {
  if (state.kind !== 'idle') {
    return state;
  }
  return { kind: 'pending', requestTime: nowMs };
}

/**
 * Marks a depth request as complete.
 * @param state - Current depth scheduler state
 * @param nowMs - Current time in milliseconds
 * @returns New idle state with updated lastRequestTime if state was 'pending', otherwise unchanged
 */
export function markComplete(state: DepthState, nowMs: number): DepthState {
  if (state.kind !== 'pending') {
    return state;
  }
  return { kind: 'idle', lastRequestTime: nowMs };
}

/**
 * Marks the depth scheduler as stopped.
 * @param state - Current depth scheduler state
 * @returns Stopped state
 */
export function markStopped(state: DepthState): DepthState {
  return { kind: 'stopped' };
}