import { describe, it, expect } from 'vitest';
import {
  initialState,
  shouldRequest,
  markPending,
  markComplete,
  markStopped,
  DepthState,
} from '../../src/filter/depth-scheduler';
import * as fc from 'fast-check';

// Helper functions to create specific states for testing
function createIdleState(lastRequestTime: number): DepthState {
  return { kind: 'idle', lastRequestTime };
}

function createPendingState(requestTime: number): DepthState {
  return { kind: 'pending', requestTime };
}

function createStoppedState(): DepthState {
  return { kind: 'stopped' };
}

describe('depth-scheduler', () => {
  describe('initialState', () => {
    it('returns idle state with -Infinity lastRequestTime', () => {
      const state = initialState();
      expect(state.kind).toBe('idle');
      if (state.kind === 'idle') {
        expect(state.lastRequestTime).toBe(-Infinity);
      }
    });
  });

  describe('shouldRequest', () => {
    it('returns true when idle and 250ms have passed', () => {
      const state = createIdleState(0);
      expect(shouldRequest(state, 251)).toBe(true);
    });

    it('returns false when idle but less than 250ms have passed', () => {
      const state = createIdleState(0);
      expect(shouldRequest(state, 249)).toBe(false);
    });

    it('returns false when state is pending', () => {
      const state = createPendingState(100);
      expect(shouldRequest(state, 500)).toBe(false);
    });

    it('returns false when state is stopped', () => {
      const state = createStoppedState();
      expect(shouldRequest(state, 1000)).toBe(false);
    });
  });

  describe('markPending', () => {
    it('transitions from idle to pending', () => {
      const state = initialState();
      const newState = markPending(state, 100);
      expect(newState.kind).toBe('pending');
      if (newState.kind === 'pending') {
        expect(newState.requestTime).toBe(100);
      }
    });

    it('returns unchanged state when already pending', () => {
      const state = createPendingState(100);
      const newState = markPending(state, 200);
      expect(newState).toBe(state);
    });

    it('returns unchanged state when stopped', () => {
      const state = createStoppedState();
      const newState = markPending(state, 200);
      expect(newState).toBe(state);
    });
  });

  describe('markComplete', () => {
    it('transitions from pending to idle with updated time', () => {
      const state = createPendingState(100);
      const newState = markComplete(state, 300);
      expect(newState.kind).toBe('idle');
      if (newState.kind === 'idle') {
        expect(newState.lastRequestTime).toBe(300);
      }
    });

    it('returns unchanged state when idle', () => {
      const state = createIdleState(100);
      const newState = markComplete(state, 300);
      expect(newState).toBe(state);
    });

    it('returns unchanged state when stopped', () => {
      const state = createStoppedState();
      const newState = markComplete(state, 300);
      expect(newState).toBe(state);
    });
  });

  describe('markStopped', () => {
    it('returns stopped state regardless of input', () => {
      expect(markStopped(initialState()).kind).toBe('stopped');
      expect(markStopped(createPendingState(100)).kind).toBe('stopped');
      expect(markStopped(createStoppedState()).kind).toBe('stopped');
    });
  });
});

// Property tests with fast-check
describe('LF6: depth scheduler never allows two pending requests', () => {
  it(
    'LF6: depth scheduler never allows two pending requests',
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0 }),
          fc.array(
            fc.oneof(
              fc.record({ type: fc.constant('shouldRequest'), time: fc.integer({ min: 0 }) }),
              fc.record({ type: fc.constant('markPending'), time: fc.integer({ min: 0 }) }),
              fc.record({ type: fc.constant('markComplete'), time: fc.integer({ min: 0 }) }),
              fc.record({ type: fc.constant('markStopped'), time: fc.integer({ min: 0 }) })
            ),
            { minLength: 1, maxLength: 50 }
          ),
          (startTime, ops) => {
            let state: DepthState = initialState();
            // Start with a request so lastRequestTime is set
            if (ops.length > 0) {
              state = markPending(state, startTime);
              state = markComplete(state, startTime + 300);
            }

            for (const op of ops) {
              const opTime = 'time' in op ? (op as { time: number }).time : 0;

              if (op.type === 'shouldRequest') {
                // Should never request while pending
                if (state.kind === 'pending') {
                  expect(shouldRequest(state, opTime)).toBe(false);
                }
              } else if (op.type === 'markPending') {
                state = markPending(state, opTime);
              } else if (op.type === 'markComplete') {
                state = markComplete(state, opTime);
              } else if (op.type === 'markStopped') {
                state = markStopped(state);
              }

              // After any operation, if state is pending, shouldRequest should be false
              if (state.kind === 'pending') {
                expect(shouldRequest(state, opTime + 1000)).toBe(false);
              }
            }
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});

describe('LF7: depth scheduler respects the 250 ms interval', () => {
  it(
    'LF7: depth scheduler respects the 250 ms interval',
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 10000 }),
          fc.integer({ min: 1, max: 1000 }),
          (t1, interval) => {
            // Start with idle state
            let state: DepthState = initialState();

            // Make a request and complete it at time t1
            state = markPending(state, t1);
            state = markComplete(state, t1);

            // Test various times after completion
            const t2 = t1 + interval;
            const shouldAllow = interval >= 250;

            // If interval >= 250ms, shouldRequest should return true
            // If interval < 250ms, shouldRequest should return false
            if (shouldAllow) {
              expect(shouldRequest(state, t2)).toBe(true);
            } else {
              expect(shouldRequest(state, t2)).toBe(false);
            }
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});