/**
 * Depth scheduler for managing depth estimation requests.
 * Ensures at most one request is in flight and respects the 250ms interval.
 */

export type DepthState =
  | { kind: 'idle'; lastRequestTime: number }
  | { kind: 'pending'; requestTime: number }
  | { kind: 'stopped' };

/**
 * Creates the initial depth scheduler state.
 * @returns Initial idle state with lastRequestTime at negative infinity
 */
export function initialState(): DepthState {
  return { kind: 'idle', lastRequestTime: -Infinity };
}

/**
 * Checks if a new depth request should be made.
 * @param state - Current depth state
 * @param nowMs - Current time in milliseconds
 * @returns True if a request should be made
 */
export function shouldRequest(state: DepthState, nowMs: number): boolean {
  if (state.kind !== 'idle') {
    return false;
  }
  return nowMs - state.lastRequestTime >= 250;
}

/**
 * Marks a request as pending.
 * @param state - Current depth state
 * @param nowMs - Current time in milliseconds
 * @returns New state with the request marked as pending
 */
export function markPending(state: DepthState, nowMs: number): DepthState {
  if (state.kind !== 'idle') {
    return state;
  }
  return { kind: 'pending', requestTime: nowMs };
}

/**
 * Marks a pending request as complete.
 * @param state - Current depth state
 * @param nowMs - Current time in milliseconds
 * @returns New state with the request marked as complete (idle)
 */
export function markComplete(state: DepthState, nowMs: number): DepthState {
  if (state.kind !== 'pending') {
    return state;
  }
  return { kind: 'idle', lastRequestTime: nowMs };
}

/**
 * Stops the depth scheduler permanently.
 * @param state - Current depth state
 * @returns Stopped state
 */
export function markStopped(state: DepthState): DepthState {
  return { kind: 'stopped' };
}