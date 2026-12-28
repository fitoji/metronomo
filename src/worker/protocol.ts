export type WorkerRequest =
  | { type: 'start'; bpm: number; beatsPerBar?: number; subdivisions?: number }
  | { type: 'stop' }
  | { type: 'setBpm'; bpm: number }
  | { type: 'setTimeSignature'; beatsPerBar: number; subdivisions?: number };

export type WorkerResponse =
  | {
      type: 'tick';
      beat: number;
      bar: number;
      leadMs: number;
      targetEpochMs: number;
      subdivisions: number;
    }
  | { type: 'started' }
  | { type: 'stopped' };
