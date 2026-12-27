import { useCallback, useEffect, useRef, useState } from 'react';
import MetronomeWorker from '@/worker/metronome.worker?worker';
import type { WorkerRequest, WorkerResponse } from '@/worker/protocol';

export type BeatEvent = { beat: number; leadMs: number };

export function useMetronome(onTick: (event: BeatEvent) => void) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);

  const workerRef = useRef<Worker | null>(null);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    const worker = new MetronomeWorker();
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (data.type === 'tick') {
        onTickRef.current({ beat: data.beat, leadMs: data.leadMs });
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

  const start = useCallback(() => post({ type: 'start', bpm }), [post, bpm]);
  const stop = useCallback(() => post({ type: 'stop' }), [post]);
  const changeBpm = useCallback(
    (newBpm: number) => {
      setBpm(newBpm);
      post({ type: 'setBpm', bpm: newBpm });
    },
    [post]
  );

  return { isPlaying, bpm, start, stop, changeBpm };
}
