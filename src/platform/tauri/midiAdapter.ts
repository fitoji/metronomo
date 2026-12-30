import { calibrateNativeClockOffset, nativeMsToPerfMs } from '@/platform/clock';
import {
  createTauriChannel,
  tauriInvoke,
  type TauriStreamChannel,
} from '@/platform/tauri/ipc';
import type {
  MidiAdapter,
  MidiConnectOptions,
  MidiNotePingOptions,
  MidiPortsSnapshot,
  MidiRawMessageEvent,
} from '@/platform/types';

interface NativeMidiMessage {
  data: number[];
  nativeMs: number;
}

export function createTauriMidiAdapter(): MidiAdapter {
  const portListeners = new Set<(snapshot: MidiPortsSnapshot) => void>();
  const msgListeners = new Set<(event: MidiRawMessageEvent) => void>();

  let msgChannel: TauriStreamChannel | null = null;
  let portsPollTimer: number | null = null;
  let lastPortsFingerprint = '';

  const syncClock = async () => {
    const sent = performance.now();
    const nativeNowMs = await tauriInvoke<number>('clock_now_ms');
    const received = performance.now();
    calibrateNativeClockOffset(sent, received, nativeNowMs);
  };

  const emitPortsIfChanged = (snapshot: MidiPortsSnapshot) => {
    const fp = JSON.stringify(snapshot);
    if (fp === lastPortsFingerprint) return;
    lastPortsFingerprint = fp;
    for (const listener of portListeners) listener(snapshot);
  };

  const stopPolling = () => {
    if (portsPollTimer !== null) {
      window.clearInterval(portsPollTimer);
      portsPollTimer = null;
    }
  };

  return {
    isSupported: () => true,
    supportsSysEx: () => true,

    async connect(_options?: MidiConnectOptions): Promise<MidiPortsSnapshot> {
      await syncClock();

      msgChannel?.close();
      msgChannel = createTauriChannel<NativeMidiMessage>((payload) => {
        const perfTimestampMs = nativeMsToPerfMs(payload.nativeMs);
        const event: MidiRawMessageEvent = {
          data: payload.data,
          perfTimestampMs,
        };
        for (const listener of msgListeners) listener(event);
      });

      const snapshot = await tauriInvoke<MidiPortsSnapshot>('midi_connect', {
        onMessage: msgChannel,
      });
      lastPortsFingerprint = JSON.stringify(snapshot);
      for (const listener of portListeners) listener(snapshot);

      stopPolling();
      portsPollTimer = window.setInterval(() => {
        void tauriInvoke<MidiPortsSnapshot>('midi_list_ports')
          .then(emitPortsIfChanged)
          .catch(() => undefined);
      }, 2000);

      return snapshot;
    },

    async disconnect() {
      stopPolling();
      msgChannel?.close();
      msgChannel = null;
      lastPortsFingerprint = '';
      await tauriInvoke<void>('midi_disconnect').catch(() => undefined);
    },

    async selectInput(id: string | null) {
      await tauriInvoke<void>('midi_select_input', { id }).catch(() => undefined);
    },

    async selectOutput(id: string | null) {
      await tauriInvoke<void>('midi_select_output', { id }).catch(() => undefined);
    },

    sendFrames(frames: number[][]): boolean {
      void tauriInvoke<boolean>('midi_send_frames', { frames }).catch(() => false);
      return true;
    },

    sendNotePing(options: MidiNotePingOptions): boolean {
      void tauriInvoke<boolean>('midi_send_note_ping', { options }).catch(() => false);
      return true;
    },

    onPortsChange(listener) {
      portListeners.add(listener);
      return () => {
        portListeners.delete(listener);
      };
    },

    onMessage(listener) {
      msgListeners.add(listener);
      return () => {
        msgListeners.delete(listener);
      };
    },
  };
}
