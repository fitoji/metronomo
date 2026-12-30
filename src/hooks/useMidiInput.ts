import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyMidiEvent,
  createEmptyMidiKeyboardState,
  parseMidiMessage,
  type MidiEvent,
  type MidiKeyboardState,
} from '@/lib/midi';
import {
  buildBankSelectAndProgramChange,
  buildControlChange,
  buildResetAllControllers,
  buildRpnFrames,
} from '@/lib/midiOut';
import {
  findMatchingRolandTone,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
} from '@/lib/rolandFp30x';
import {
  createTimingLatticeTracker,
  recordTimingLatticeSample,
  resetTimingLatticeTracker,
} from '@/lib/midiTransport';
import { createMidiAdapter } from '@/platform';
import type { MidiPortDescriptor, MidiPortsSnapshot } from '@/platform/types';

export type MidiConnectionStatus =
  | 'unsupported'
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'denied'
  | 'error';

export type MidiInputDeviceInfo = MidiPortDescriptor;

export interface UseMidiInputOptions {
  onMidiEvent?: (event: MidiEvent) => void;
}

export interface UseMidiInputResult {
  isSupported: boolean;
  status: MidiConnectionStatus;
  errorMessage: string | null;
  inputs: MidiInputDeviceInfo[];
  outputs: MidiInputDeviceInfo[];
  selectedInputId: string | null;
  selectedOutputId: string | null;
  keyboard: MidiKeyboardState;
  activeToneId: string | null;
  /** Wall-clock timestamp (`Date.now()`) of the latest received MIDI message. */
  lastMessageAtMs?: number | null;
  /** True when the currently selected MIDI input appears to be Bluetooth MIDI. */
  isBluetoothPort?: boolean;
  /** True when empirical inter-packet timing shows a >=99% 5 ms BLE lattice. */
  isBleLattice?: boolean;
  /** Distinguishes manual button disconnect from unexpected cable/BLE loss. */
  lastDisconnectReason?: 'manual' | 'unexpected' | null;
  connect: () => Promise<boolean | void>;
  disconnect: () => void;
  selectInput: (id: string) => void;
  selectOutput: (id: string) => void;
  sendTone: (msb: number, lsb: number, pc: number, channel1Based?: number) => boolean;
  sendControlChange: (cc: number, value: number, channel1Based?: number) => boolean;
  sendRpn: (
    rpnMsb: number,
    rpnLsb: number,
    dataMsb: number,
    dataLsb?: number,
    channel1Based?: number
  ) => boolean;
  resetControllers: (channel1Based?: number) => boolean;
  sendNotePing?: (
    note?: number,
    velocity?: number,
    durationMs?: number,
    channel1Based?: number
  ) => boolean;
  sendRawFrames?: (frames: number[][]) => boolean;
  /** Updates the visual keyboard/staff state without triggering recording or metrics. */
  applyVisualEvent?: (event: MidiEvent) => void;
  panic: () => void;
}

function isVirtualLoopbackPort(name: string): boolean {
  return /\b(iac|midi through|loopbe|loopmidi|virtual)\b/i.test(name);
}

export function isBluetoothMidiPortName(name: string): boolean {
  return /\b(bluetooth|ble)\b/i.test(name);
}

export function useMidiInput(
  options: UseMidiInputOptions = {}
): UseMidiInputResult {
  const adapterRef = useRef(createMidiAdapter());
  const isSupported = adapterRef.current.isSupported();
  const [status, setStatus] = useState<MidiConnectionStatus>(
    isSupported ? 'idle' : 'unsupported'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inputs, setInputs] = useState<MidiInputDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MidiInputDeviceInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string | null>(null);
  const [selectedOutputId, setSelectedOutputId] = useState<string | null>(null);
  const [activeToneId, setActiveToneId] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState<MidiKeyboardState>(
    createEmptyMidiKeyboardState
  );
  const [lastMessageAtMs, setLastMessageAtMs] = useState<number | null>(null);
  const [isBleLattice, setIsBleLattice] = useState(false);
  const [lastDisconnectReason, setLastDisconnectReason] = useState<'manual' | 'unexpected' | null>(null);

  const incomingBankRef = useRef<{ msb: number; lsb: number }>({ msb: 0, lsb: 0 });
  const latticeTrackerRef = useRef(createTimingLatticeTracker());
  const onMidiEventRef = useRef(options.onMidiEvent);
  const selectedInputIdRef = useRef(selectedInputId);
  const selectedOutputIdRef = useRef(selectedOutputId);
  const statusRef = useRef(status);

  useEffect(() => {
    onMidiEventRef.current = options.onMidiEvent;
    selectedInputIdRef.current = selectedInputId;
    selectedOutputIdRef.current = selectedOutputId;
    statusRef.current = status;
  });

  const syncPorts = useCallback((snapshot: MidiPortsSnapshot) => {
    const nextInputs = snapshot.inputs;
    const nextOutputs = snapshot.outputs;
    setInputs(nextInputs);
    setOutputs(nextOutputs);

    const currentInputId = selectedInputIdRef.current;
    let resolvedInputId: string | null;
    const hadConnectedInput = Boolean(currentInputId && statusRef.current === 'connected');
    if (currentInputId && nextInputs.some((d) => d.id === currentInputId && d.state === 'connected')) {
      resolvedInputId = currentInputId;
    } else {
      const hardwareConnected = nextInputs.find(
        (d) => d.state === 'connected' && !isVirtualLoopbackPort(d.name)
      );
      const anyConnected = nextInputs.find((d) => d.state === 'connected');
      resolvedInputId =
        hardwareConnected?.id ?? anyConnected?.id ?? nextInputs[0]?.id ?? null;
      if (hadConnectedInput && (!resolvedInputId || !nextInputs.some((d) => d.id === resolvedInputId && d.state === 'connected'))) {
        setLastDisconnectReason('unexpected');
      }
    }
    setSelectedInputId(resolvedInputId);
    void adapterRef.current.selectInput(resolvedInputId);

    const currentOutputId = selectedOutputIdRef.current;
    let resolvedOutputId: string | null;
    if (currentOutputId && nextOutputs.some((d) => d.id === currentOutputId && d.state === 'connected')) {
      resolvedOutputId = currentOutputId;
    } else {
      const matchedInput = nextInputs.find((d) => d.id === resolvedInputId);
      const sameName = matchedInput
        ? nextOutputs.find((d) => d.name === matchedInput.name && d.state === 'connected')
        : undefined;
      if (sameName) {
        resolvedOutputId = sameName.id;
      } else {
        const hardwareOut = nextOutputs.find(
          (d) => d.state === 'connected' && !isVirtualLoopbackPort(d.name)
        );
        const connectedOut = nextOutputs.find((d) => d.state === 'connected');
        resolvedOutputId =
          hardwareOut?.id ?? connectedOut?.id ?? nextOutputs[0]?.id ?? null;
      }
    }
    setSelectedOutputId(resolvedOutputId);
    void adapterRef.current.selectOutput(resolvedOutputId);
  }, []);

  useEffect(() => {
    const adapter = adapterRef.current;
    const unsubPorts = adapter.onPortsChange((snapshot) => {
      syncPorts(snapshot);
    });
    const unsubMsg = adapter.onMessage(({ data, perfTimestampMs }) => {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      const parsed = parseMidiMessage(bytes, perfTimestampMs);
      if (!parsed) return;
      if (parsed.type === 'bankselect') {
        if (parsed.bank === 'msb') incomingBankRef.current.msb = parsed.value;
        if (parsed.bank === 'lsb') incomingBankRef.current.lsb = parsed.value;
      } else if (parsed.type === 'programchange') {
        const matched = findMatchingRolandTone(
          incomingBankRef.current.lsb,
          parsed.program,
          incomingBankRef.current.msb
        );
        setActiveToneId(matched ? matched.id : null);
      }
      setKeyboard((prev) => applyMidiEvent(prev, parsed));
      setLastMessageAtMs(Date.now());
      const latticeDetected = recordTimingLatticeSample(
        latticeTrackerRef.current,
        perfTimestampMs
      );
      setIsBleLattice((prev) => (prev === latticeDetected ? prev : latticeDetected));
      onMidiEventRef.current?.(parsed);
    });
    return () => {
      unsubPorts();
      unsubMsg();
      void adapter.disconnect();
    };
  }, [syncPorts]);

  const connect = useCallback(async (): Promise<boolean> => {
    const adapter = adapterRef.current;
    if (!adapter.isSupported()) {
      setStatus('unsupported');
      setErrorMessage('Este navegador no soporta Web MIDI API.');
      return false;
    }

    setStatus('connecting');
    setErrorMessage(null);

    try {
      const snapshot = await adapter.connect({ sysex: adapter.supportsSysEx() });
      setLastDisconnectReason(null);
      syncPorts(snapshot);
      setStatus('connected');
      return snapshot.inputs.some((d) => d.state === 'connected');
    } catch (error) {
      const isDenied =
        error instanceof DOMException &&
        (error.name === 'SecurityError' || error.name === 'NotAllowedError');
      setStatus(isDenied ? 'denied' : 'error');
      setErrorMessage(
        isDenied
          ? 'Permiso MIDI denegado. Habilita el acceso MIDI en tu navegador.'
          : 'No se pudo acceder a los dispositivos MIDI.'
      );
      return false;
    }
  }, [syncPorts]);

  const disconnect = useCallback(() => {
    void adapterRef.current.disconnect();
    setInputs([]);
    setOutputs([]);
    setSelectedInputId(null);
    setSelectedOutputId(null);
    setActiveToneId(null);
    setKeyboard(createEmptyMidiKeyboardState());
    setLastMessageAtMs(null);
    resetTimingLatticeTracker(latticeTrackerRef.current);
    setIsBleLattice(false);
    setLastDisconnectReason('manual');
    setErrorMessage(null);
    setStatus(adapterRef.current.isSupported() ? 'idle' : 'unsupported');
  }, []);

  const selectInput = useCallback(
    (id: string) => {
      setSelectedInputId(id);
      void adapterRef.current.selectInput(id);
      setKeyboard(createEmptyMidiKeyboardState());
      setLastMessageAtMs(null);
      resetTimingLatticeTracker(latticeTrackerRef.current);
      setIsBleLattice(false);
      const inputDevice = inputs.find((d) => d.id === id);
      if (inputDevice) {
        const matchingOut = outputs.find(
          (o) => o.name === inputDevice.name && o.state === 'connected'
        );
        if (matchingOut) {
          setSelectedOutputId(matchingOut.id);
          void adapterRef.current.selectOutput(matchingOut.id);
        }
      }
    },
    [inputs, outputs]
  );

  const selectOutput = useCallback((id: string) => {
    setSelectedOutputId(id);
    void adapterRef.current.selectOutput(id);
  }, []);

  const sendTone = useCallback(
    (
      msb: number,
      lsb: number,
      pc: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      const frames = buildBankSelectAndProgramChange(channel1Based, msb, lsb, pc);
      const sent = adapterRef.current.sendFrames(frames);
      if (sent) {
        const matched = findMatchingRolandTone(lsb, pc, msb);
        setActiveToneId(matched ? matched.id : null);
      }
      return sent;
    },
    [selectedOutputId, status]
  );

  const sendControlChange = useCallback(
    (
      cc: number,
      value: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      return adapterRef.current.sendFrames([
        buildControlChange(channel1Based, cc, value),
      ]);
    },
    [selectedOutputId, status]
  );

  const sendRpn = useCallback(
    (
      rpnMsb: number,
      rpnLsb: number,
      dataMsb: number,
      dataLsb?: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      const frames = buildRpnFrames(channel1Based, rpnMsb, rpnLsb, dataMsb, dataLsb);
      return adapterRef.current.sendFrames(frames);
    },
    [selectedOutputId, status]
  );

  const resetControllers = useCallback(
    (channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      return adapterRef.current.sendFrames([buildResetAllControllers(channel1Based)]);
    },
    [selectedOutputId, status]
  );

  const sendNotePing = useCallback(
    (
      note = 96,
      velocity = 100,
      durationMs = 85,
      channel1Based = 1
    ): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      const matchedOut = outputs.find((o) => o.id === selectedOutputId);
      if (matchedOut && isVirtualLoopbackPort(matchedOut.name)) return false;
      return adapterRef.current.sendNotePing({
        note,
        velocity,
        durationMs,
        channel1Based,
      });
    },
    [outputs, selectedOutputId, status]
  );

  const sendRawFrames = useCallback(
    (frames: number[][]): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      return adapterRef.current.sendFrames(frames);
    },
    [selectedOutputId, status]
  );

  const applyVisualEvent = useCallback((event: MidiEvent) => {
    setKeyboard((prev) => applyMidiEvent(prev, event));
  }, []);

  const panic = useCallback(() => {
    setKeyboard(createEmptyMidiKeyboardState());
  }, []);

  const selectedInputName =
    inputs.find((d) => d.id === selectedInputId)?.name ?? '';
  const isBluetoothPort =
    status === 'connected' && isBluetoothMidiPortName(selectedInputName);

  return {
    isSupported,
    status,
    errorMessage,
    inputs,
    outputs,
    selectedInputId,
    selectedOutputId,
    keyboard,
    activeToneId,
    lastMessageAtMs,
    isBluetoothPort,
    isBleLattice,
    lastDisconnectReason,
    connect,
    disconnect,
    selectInput,
    selectOutput,
    sendTone,
    sendControlChange,
    sendRpn,
    resetControllers,
    sendNotePing,
    sendRawFrames,
    applyVisualEvent,
    panic,
  };
}
