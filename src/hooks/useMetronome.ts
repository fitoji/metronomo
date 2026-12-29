import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_TIME_SIGNATURE,
  TIME_SIGNATURE_CONFIG,
  type TimeSignature,
} from '@/lib/tempo';
import MetronomeWorker from '@/worker/metronome.worker?worker';
import type { WorkerRequest, WorkerResponse } from '@/worker/protocol';

export type BeatEvent = {
  beat: number;
  bar: number;
  leadMs: number;
  targetTimeMs: number;
  isSubdivision: boolean;
};

export function useMetronome(onTick: (event: BeatEvent) => void) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>(DEFAULT_TIME_SIGNATURE);

  const workerRef = useRef<Worker | null>(null);
  const onTickRef = useRef(onTick);

  useEffect(() => {
    onTickRef.current = onTick;
  }, [onTick]);

  useEffect(() => {
    const worker = new MetronomeWorker();
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (data.type === 'tick') {
        const targetTimeMs =
          typeof data.targetEpochMs === 'number'
            ? data.targetEpochMs - performance.timeOrigin
            : performance.now() + data.leadMs;
        const isSubdivision =
          typeof data.subdivisions === 'number' && data.subdivisions > 1
            ? data.beat % data.subdivisions !== 0
            : false;
        onTickRef.current({
          beat: data.beat,
          bar: data.bar ?? 0,
          leadMs: data.leadMs,
          targetTimeMs,
          isSubdivision,
        });
      } else if (data.type === 'stopped') {
        setIsPlaying(false);
      } else if (data.type === 'started') {
        setIsPlaying(true);
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
      setIsPlaying(false);
    };
  }, []);

  const post = useCallback((message: WorkerRequest) => {
    workerRef.current?.postMessage(message);
  }, []);

  const start = useCallback(() => {
    const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignature];
    post({ type: 'start', bpm, beatsPerBar, subdivisions });
  }, [post, bpm, timeSignature]);

  const stop = useCallback(() => post({ type: 'stop' }), [post]);
  const changeBpm = useCallback(
    (newBpm: number) => {
      setBpm(newBpm);
      post({ type: 'setBpm', bpm: newBpm });
    },
    [post]
  );

  const changeTimeSignature = useCallback(
    (next: TimeSignature) => {
      setTimeSignature(next);
      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[next];
      post({ type: 'setTimeSignature', beatsPerBar, subdivisions });
    },
    [post]
  );

  return { isPlaying, bpm, timeSignature, start, stop, changeBpm, changeTimeSignature };
}
