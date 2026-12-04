import { describe, test, expect } from 'vitest';
import * as fc from 'fast-check';
import { initialState, update, rushDistance } from '../../src/haunt/scare-director';

describe('Scare director', () => {
  test('LH5.1: gaps always inside 7 to 16 s after grace', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 50, maxLength: 50 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        let lastEventEnd: number | null = null;
        let isFirstEvent = true;
        
        for (let t = 0; t < 50000; t += 100) {
          const prevEventCount = state.events.length;
          state = update(state, t, mockRandom);
          
          // Track when new events start
          if (state.events.length > prevEventCount) {
            const newEvent = state.events[state.events.length - 1];
            
            if (isFirstEvent) {
              // First event must start at or after grace period
              if (newEvent.startTime < state.graceEndTime - 100) {
                return false;
              }
              isFirstEvent = false;
            } else if (lastEventEnd !== null) {
              const gap = newEvent.startTime - lastEventEnd;
              // Allow 100ms tolerance for simulation step size
              if (gap < 7000 - 100 || gap > 16000 + 100) {
                return false;
              }
            }
            
            lastEventEnd = newEvent.startTime + newEvent.duration;
          }
        }
        
        return true;
      }),
      { numRuns: 10 }
    );
  });

  test('LH5.2: no overlap', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 50, maxLength: 50 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        for (let t = 0; t < 50000; t += 100) {
          state = update(state, t, mockRandom);
          
          // Check no two events overlap
          for (let i = 0; i < state.events.length; i++) {
            for (let j = i + 1; j < state.events.length; j++) {
              const a = state.events[i];
              const b = state.events[j];
              const aEnd = a.startTime + a.duration;
              const bEnd = b.startTime + b.duration;
              
              // Check if they overlap
              const overlap = a.startTime < bEnd && b.startTime < aEnd;
              if (overlap) {
                return false;
              }
            }
          }
        }
        
        return true;
      }),
      { numRuns: 10 }
    );
  });

  test('LH5.3: no immediate repeat', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 50, maxLength: 50 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        const creatures: string[] = [];
        let prevEventCount = 0;
        
        for (let t = 0; t < 50000; t += 100) {
          state = update(state, t, mockRandom);
          
          // Record creatures from new events
          if (state.events.length > prevEventCount) {
            const newEvent = state.events[state.events.length - 1];
            creatures.push(newEvent.creature);
          }
          prevEventCount = state.events.length;
        }
        
        // Check no consecutive duplicates
        for (let i = 1; i < creatures.length; i++) {
          if (creatures[i] === creatures[i - 1]) {
            return false;
          }
        }
        
        return true;
      }),
      { numRuns: 10 }
    );
  });

  test('LH5.4: a RUSH appears in every window of three events', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 50, maxLength: 50 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        const types: string[] = [];
        let prevEventCount = 0;
        
        for (let t = 0; t < 50000; t += 100) {
          state = update(state, t, mockRandom);
          
          // Record types from new events
          if (state.events.length > prevEventCount) {
            const newEvent = state.events[state.events.length - 1];
            types.push(newEvent.type);
          }
          prevEventCount = state.events.length;
        }
        
        // Check every window of three has at least one RUSH
        for (let i = 2; i < types.length; i++) {
          const window = [types[i - 2], types[i - 1], types[i]];
          if (!window.includes('RUSH')) {
            return false;
          }
        }
        
        return true;
      }),
      { numRuns: 10 }
    );
  });

  test('LH5.5: rush distance is monotonic decreasing and ends at or below 0.6 m', () => {
    fc.assert(
      fc.property(fc.float({ min: Math.fround(1.4), max: Math.fround(2.2), noNaN: true }), (T) => {
        // Check starting distance
        const startDist = rushDistance(0, T);
        if (Math.abs(startDist - 10) > 0.1) {
          return false;
        }
        
        let prevDist = startDist;
        
        // Check monotonic decreasing with fewer samples
        for (let t = 0; t <= T; t += 0.1) {
          const dist = rushDistance(t, T);
          if (dist > prevDist + 0.01) {
            return false;
          }
          prevDist = dist;
        }
        
        // Check final distance
        const finalDist = rushDistance(T, T);
        return finalDist <= 0.6;
      }),
      { numRuns: 50 }
    );
  });
});
