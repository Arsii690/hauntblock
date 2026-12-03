import { describe, it, expect } from 'vitest';
import {
  DepthState,
  initialState,
  shouldRequest,
  markPending,
  markComplete,
  markStopped,
} from '../../src/filter/depth-scheduler';
import * as fc from 'fast-check';

describe('depth-scheduler', () => {
  describe('initialState', () => {
    it('returns idle state with lastRequestTime at -Infinity', () => {
      const state = initialState();
      expect(state.kind).toBe('idle');
      if (state.kind === 'idle') {
        expect(state.lastRequestTime).toBe(-Infinity);
      }
    });
  });

  describe('shouldRequest', () => {
    it('returns true for idle state after 250ms', () => {
      const state: DepthState = { kind: 'idle', lastRequestTime: 0 };
      expect(shouldRequest(state, 251)).toBe(true);
    });

    it('returns false for idle state before 250ms', () => {
      const state: DepthState = { kind: 'idle', lastRequestTime: 0 };
      expect(shouldRequest(state, 249)).toBe(false);
    });

    it('returns false for pending state', () => {
      const state: DepthState = { kind: 'pending', requestTime: 0 };
      expect(shouldRequest(state, 1000)).toBe(false);
    });

    it('returns false for stopped state', () => {
      const state: DepthState = { kind: 'stopped' };
      expect(shouldRequest(state, 1000)).toBe(false);
    });
  });

  describe('markPending', () => {
    it('transitions from idle to pending', () => {
      const state: DepthState = { kind: 'idle', lastRequestTime: 0 };
      const newState = markPending(state, 100);
      expect(newState.kind).toBe('pending');
      if (newState.kind === 'pending') {
        expect(newState.requestTime).toBe(100);
      }
    });

    it('stays the same for pending state', () => {
      const state: DepthState = { kind: 'pending', requestTime: 0 };
      const newState = markPending(state, 100);
      expect(newState.kind).toBe('pending');
    });

    it('stays the same for stopped state', () => {
      const state: DepthState = { kind: 'stopped' };
      const newState = markPending(state, 100);
      expect(newState.kind).toBe('stopped');
    });
  });

  describe('markComplete', () => {
    it('transitions from pending to idle', () => {
      const state: DepthState = { kind: 'pending', requestTime: 0 };
      const newState = markComplete(state, 100);
      expect(newState.kind).toBe('idle');
      if (newState.kind === 'idle') {
        expect(newState.lastRequestTime).toBe(100);
      }
    });

    it('stays the same for idle state', () => {
      const state: DepthState = { kind: 'idle', lastRequestTime: 0 };
      const newState = markComplete(state, 100);
      expect(newState.kind).toBe('idle');
    });

    it('stays the same for stopped state', () => {
      const state: DepthState = { kind: 'stopped' };
      const newState = markComplete(state, 100);
      expect(newState.kind).toBe('stopped');
    });
  });

  describe('markStopped', () => {
    it('always returns stopped state', () => {
      expect(markStopped({ kind: 'idle', lastRequestTime: 0 }).kind).toBe('stopped');
      expect(markStopped({ kind: 'pending', requestTime: 0 }).kind).toBe('stopped');
      expect(markStopped({ kind: 'stopped' }).kind).toBe('stopped');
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
          fc.nat(),
          fc.nat(),
          fc.nat(),
          (initialLastRequest, t1, t2) => {
            // Start from any initial state
            let state: DepthState = { kind: 'idle', lastRequestTime: initialLastRequest };

            // Apply a sequence of operations
            // First, try to request at t1
            if (shouldRequest(state, t1)) {
              state = markPending(state, t1);
            }

            // Then try to request at t2 while still pending
            // This should never be allowed
            const canRequestWhilePending = shouldRequest(state, t2);

            // If we're pending, shouldRequest should return false
            if (state.kind === 'pending') {
              expect(canRequestWhilePending).toBe(false);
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
          fc.nat(),
          fc.nat(),
          fc.nat({ max: 248 }), // Gap less than 250ms (t2 < t1 + 250)
          (requestTime, completionTime, gap) => {
            // Start from a pending state (meaning a request was made)
            let state: DepthState = { kind: 'pending', requestTime };

            // Mark the request as complete at completionTime
            state = markComplete(state, completionTime);

            // Now try to request again after a gap less than 250ms
            const newRequestTime = completionTime + gap;
            const canRequest = shouldRequest(state, newRequestTime);

            // Should return false because gap < 250ms
            expect(canRequest).toBe(false);
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});