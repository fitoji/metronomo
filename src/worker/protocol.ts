export type WorkerRequest =
  | { type: 'start'; bpm: number }
  | { type: 'stop' }
  | { type: 'setBpm'; bpm: number };

export type WorkerResponse =
  | { type: 'tick'; beat: number; leadMs: number }
  | { type: 'started' }
  | { type: 'stopped' };
