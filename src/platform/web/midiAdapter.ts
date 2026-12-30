import { buildNoteOff, buildNoteOn } from '@/lib/midiOut';
import { normalizeWebMidiTimestamp } from '@/platform/clock';
import type {
  MidiAdapter,
  MidiConnectOptions,
  MidiNotePingOptions,
  MidiPortDescriptor,
  MidiPortsSnapshot,
  MidiRawMessageEvent,
} from '@/platform/types';

function extractPortDescriptors(
  ports: { forEach: (cb: (port: MIDIPort) => void) => void } | undefined
): MidiPortDescriptor[] {
  const list: MidiPortDescriptor[] = [];
  ports?.forEach((port) => {
    list.push({
      id: port.id,
      name: port.name || 'Dispositivo MIDI',
      manufacturer: port.manufacturer || '',
      state: port.state === 'connected' ? 'connected' : 'disconnected',
    });
  });
  return list;
}

export function createWebMidiAdapter(): MidiAdapter {
  let access: MIDIAccess | null = null;
  let activeInputPort: MIDIInput | null = null;
  let selectedInputId: string | null = null;
  let selectedOutputId: string | null = null;
  let sysexEnabled = false;

  const portListeners = new Set<(snapshot: MidiPortsSnapshot) => void>();
  const msgListeners = new Set<(event: MidiRawMessageEvent) => void>();

  const emitPorts = () => {
    const snapshot: MidiPortsSnapshot = {
      inputs: extractPortDescriptors(access?.inputs),
      outputs: extractPortDescriptors(access?.outputs),
    };
    for (const listener of portListeners) listener(snapshot);
  };

  const detachActiveInput = () => {
    if (activeInputPort) {
      activeInputPort.onmidimessage = null;
      activeInputPort = null;
    }
  };

  const attachSelectedInput = () => {
    detachActiveInput();
    if (!access || !selectedInputId) return;
    const port = access.inputs.get(selectedInputId);
    if (!port) return;
    activeInputPort = port;
    port.onmidimessage = (message: MIDIMessageEvent) => {
      const data = message.data;
      if (!data) return;
      const perfTimestampMs = normalizeWebMidiTimestamp(message.timeStamp);
      for (const listener of msgListeners) {
        listener({ data, perfTimestampMs });
      }
    };
  };

  const isSupported = () =>
    typeof navigator !== 'undefined' &&
    typeof navigator.requestMIDIAccess === 'function';

  return {
    isSupported,
    supportsSysEx: () => sysexEnabled,

    async connect(options?: MidiConnectOptions): Promise<MidiPortsSnapshot> {
      if (!isSupported()) {
        throw new Error('UNSUPPORTED');
      }
      const wantSysex = options?.sysex ?? true;
      let nextAccess: MIDIAccess;
      if (wantSysex) {
        try {
          nextAccess = await navigator.requestMIDIAccess({ sysex: true });
          sysexEnabled = Boolean(nextAccess.sysexEnabled);
        } catch (err) {
          const isDenied =
            err instanceof DOMException &&
            (err.name === 'SecurityError' || err.name === 'NotAllowedError');
          if (!isDenied) throw err;
          nextAccess = await navigator.requestMIDIAccess({ sysex: false });
          sysexEnabled = false;
        }
      } else {
        nextAccess = await navigator.requestMIDIAccess({ sysex: false });
        sysexEnabled = false;
      }
      access = nextAccess;
      nextAccess.onstatechange = () => {
        emitPorts();
        attachSelectedInput();
      };
      const snapshot: MidiPortsSnapshot = {
        inputs: extractPortDescriptors(nextAccess.inputs),
        outputs: extractPortDescriptors(nextAccess.outputs),
      };
      for (const listener of portListeners) listener(snapshot);
      return snapshot;
    },

    disconnect() {
      detachActiveInput();
      if (access) {
        access.onstatechange = null;
        access = null;
      }
      sysexEnabled = false;
      selectedInputId = null;
      selectedOutputId = null;
    },

    selectInput(id: string | null) {
      selectedInputId = id;
      attachSelectedInput();
    },

    selectOutput(id: string | null) {
      selectedOutputId = id;
    },

    sendFrames(frames: number[][]): boolean {
      if (!access || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port) return false;
      try {
        for (const frame of frames) {
          port.send(frame);
        }
        return true;
      } catch {
        return false;
      }
    },

    sendNotePing(options: MidiNotePingOptions): boolean {
      if (!access || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port || port.state !== 'connected') return false;
      try {
        port.send(buildNoteOn(options.channel1Based, options.note, options.velocity));
        window.setTimeout(() => {
          try {
            port.send(buildNoteOff(options.channel1Based, options.note));
          } catch {
            // Port closed before noteoff.
          }
        }, Math.max(25, options.durationMs));
        return true;
      } catch {
        return false;
      }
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
