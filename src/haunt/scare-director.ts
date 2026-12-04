export type CreatureId = 'wraith' | 'crawler' | 'skeleton-king' | 'scarecrow' | 'stitched';

export type EventType = 'STALK' | 'RUSH' | 'PEEK';

export interface ScareEvent {
  type: EventType;
  creature: CreatureId;
  startTime: number;
  duration: number;
  x: number;
  rushDuration?: number;
}

export interface DirectorState {
  events: ScareEvent[];
  lastCreature: CreatureId | null;
  nextEventTime: number;
  graceEndTime: number;
  eventHistory: EventType[]; // Track last few event types for RUSH enforcement
}

const CREATURES: CreatureId[] = ['wraith', 'crawler', 'skeleton-king', 'scarecrow', 'stitched'];
const MIN_GAP_MS = 7000;
const MAX_GAP_MS = 16000;
const GRACE_MS = 5000;

export function initialState(nowMs: number): DirectorState {
  return {
    events: [],
    lastCreature: null,
    nextEventTime: nowMs + GRACE_MS,
    graceEndTime: nowMs + GRACE_MS,
    eventHistory: [],
  };
}

export function update(
  state: DirectorState,
  nowMs: number,
  random: () => number
): DirectorState {
  // Remove ended events
  const activeEvents = state.events.filter(
    (event) => event.startTime + event.duration >= nowMs
  );

  // Check if any event is currently active
  const hasActiveEvent = activeEvents.some(
    (event) => event.startTime <= nowMs && event.startTime + event.duration >= nowMs
  );

  // Generate new event if time has come and no event is active
  if (nowMs >= state.nextEventTime && !hasActiveEvent) {
    // Check the last two event types in history to ensure at least one RUSH in every three
    const lastTwoTypes = state.eventHistory.slice(-2);
    const rushCount = lastTwoTypes.filter((t) => t === 'RUSH').length;
    
    // Choose event type
    let type: EventType;
    if (lastTwoTypes.length === 2 && rushCount === 0) {
      // Force a RUSH if the last two were not RUSHes
      type = 'RUSH';
    } else {
      const r = random();
      if (r < 0.4) {
        type = 'STALK';
      } else if (r < 0.65) {
        type = 'PEEK';
      } else {
        type = 'RUSH';
      }
    }

    // Choose a creature (never the same as lastCreature)
    let creature: CreatureId;
    do {
      creature = CREATURES[Math.floor(random() * CREATURES.length)];
    } while (creature === state.lastCreature && CREATURES.length > 1);

    // Set position and duration based on type
    let x: number;
    let duration: number;
    let rushDuration: number | undefined;

    if (type === 'STALK') {
      x = -3 + random() * 6; // -3 to 3
      duration = 2000 + random() * 2000; // 2 to 4 seconds
    } else if (type === 'RUSH') {
      x = -0.8 + random() * 1.6; // -0.8 to 0.8
      rushDuration = 1400 + random() * 800; // 1.4 to 2.2 seconds
      duration = rushDuration + 120 + 700; // rushDuration + lunge + decay
    } else {
      // PEEK
      x = random() < 0.5 ? -3 : 3;
      duration = 800;
    }

    const newEvent: ScareEvent = {
      type,
      creature,
      startTime: nowMs,
      duration,
      x,
      rushDuration,
    };

    // Calculate next event time
    const gap = MIN_GAP_MS + random() * (MAX_GAP_MS - MIN_GAP_MS);
    const nextEventTime = nowMs + duration + gap;

    return {
      events: [...activeEvents, newEvent],
      lastCreature: creature,
      nextEventTime,
      graceEndTime: state.graceEndTime,
      eventHistory: [...state.eventHistory, type],
    };
  }

  return {
    ...state,
    events: activeEvents,
  };
}

export function rushDistance(t: number, T: number): number {
  return 10 * Math.pow(1 - t / T, 2);
}
