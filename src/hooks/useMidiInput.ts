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
  buildNoteOff,
  buildNoteOn,
  buildResetAllControllers,
  buildRpnFrames,
} from '@/lib/midiOut';
import {
  findMatchingRolandTone,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
} from '@/lib/rolandFp30x';

export type MidiConnectionStatus =
  | 'unsupported'
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'denied'
  | 'error';

export interface MidiInputDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: MIDIPortDeviceState;
}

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
  panic: () => void;
}

function isVirtualLoopbackPort(name: string): boolean {
  return /\b(iac|midi through|loopbe|loopmidi|virtual)\b/i.test(name);
}

function checkMidiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.requestMIDIAccess === 'function'
  );
}

function extractPortDevices(
  ports: { forEach: (cb: (port: MIDIPort) => void) => void } | undefined
): MidiInputDeviceInfo[] {
  const list: MidiInputDeviceInfo[] = [];
  ports?.forEach((port) => {
    list.push({
      id: port.id,
      name: port.name || 'Dispositivo MIDI',
      manufacturer: port.manufacturer || '',
      state: port.state,
    });
  });
  return list;
}

export function useMidiInput(
  options: UseMidiInputOptions = {}
): UseMidiInputResult {
  const isSupported = checkMidiSupported();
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

  const accessRef = useRef<MIDIAccess | null>(null);
  const activePortRef = useRef<MIDIInput | null>(null);
  const incomingBankRef = useRef<{ msb: number; lsb: number }>({ msb: 0, lsb: 0 });
  const onMidiEventRef = useRef(options.onMidiEvent);
  const selectedInputIdRef = useRef(selectedInputId);
  const selectedOutputIdRef = useRef(selectedOutputId);

  useEffect(() => {
    onMidiEventRef.current = options.onMidiEvent;
    selectedInputIdRef.current = selectedInputId;
    selectedOutputIdRef.current = selectedOutputId;
  });

  const detachActivePort = useCallback(() => {
    if (activePortRef.current) {
      activePortRef.current.onmidimessage = null;
      activePortRef.current = null;
    }
  }, []);

  const syncPortsFromAccess = useCallback((access: MIDIAccess) => {
    const nextInputs = extractPortDevices(access.inputs);
    const nextOutputs = extractPortDevices(access.outputs);
    setInputs(nextInputs);
    setOutputs(nextOutputs);

    const currentInputId = selectedInputIdRef.current;
    let resolvedInputId: string | null;
    if (currentInputId && nextInputs.some((d) => d.id === currentInputId && d.state === 'connected')) {
      resolvedInputId = currentInputId;
    } else {
      const hardwareConnected = nextInputs.find(
        (d) => d.state === 'connected' && !isVirtualLoopbackPort(d.name)
      );
      const anyConnected = nextInputs.find((d) => d.state === 'connected');
      resolvedInputId =
        hardwareConnected?.id ?? anyConnected?.id ?? nextInputs[0]?.id ?? null;
    }
    setSelectedInputId(resolvedInputId);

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
  }, []);

  const connect = useCallback(async (): Promise<boolean> => {
    if (!checkMidiSupported()) {
      setStatus('unsupported');
      setErrorMessage('Este navegador no soporta Web MIDI API.');
      return false;
    }

    setStatus('connecting');
    setErrorMessage(null);

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      accessRef.current = access;
      access.onstatechange = () => {
        syncPortsFromAccess(access);
      };
      syncPortsFromAccess(access);
      setStatus('connected');
      const foundInputs = extractPortDevices(access.inputs);
      return foundInputs.some((d) => d.state === 'connected');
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
  }, [syncPortsFromAccess]);

  const disconnect = useCallback(() => {
    detachActivePort();
    if (accessRef.current) {
      accessRef.current.onstatechange = null;
      accessRef.current = null;
    }
    setInputs([]);
    setOutputs([]);
    setSelectedInputId(null);
    setSelectedOutputId(null);
    setActiveToneId(null);
    setKeyboard(createEmptyMidiKeyboardState());
    setErrorMessage(null);
    setStatus(checkMidiSupported() ? 'idle' : 'unsupported');
  }, [detachActivePort]);

  const selectInput = useCallback(
    (id: string) => {
      setSelectedInputId(id);
      setKeyboard(createEmptyMidiKeyboardState());
      const inputDevice = inputs.find((d) => d.id === id);
      if (inputDevice) {
        const matchingOut = outputs.find(
          (o) => o.name === inputDevice.name && o.state === 'connected'
        );
        if (matchingOut) {
          setSelectedOutputId(matchingOut.id);
        }
      }
    },
    [inputs, outputs]
  );

  const selectOutput = useCallback((id: string) => {
    setSelectedOutputId(id);
  }, []);

  const sendTone = useCallback(
    (
      msb: number,
      lsb: number,
      pc: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      const access = accessRef.current;
      if (!access || status !== 'connected' || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port) return false;
      try {
        const frames = buildBankSelectAndProgramChange(channel1Based, msb, lsb, pc);
        for (const frame of frames) {
          port.send(frame);
        }
        const matched = findMatchingRolandTone(lsb, pc, msb);
        setActiveToneId(matched ? matched.id : null);
        return true;
      } catch {
        return false;
      }
    },
    [selectedOutputId, status]
  );

  const sendControlChange = useCallback(
    (
      cc: number,
      value: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      const access = accessRef.current;
      if (!access || status !== 'connected' || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port) return false;
      try {
        port.send(buildControlChange(channel1Based, cc, value));
        return true;
      } catch {
        return false;
      }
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
      const access = accessRef.current;
      if (!access || status !== 'connected' || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port) return false;
      try {
        const frames = buildRpnFrames(channel1Based, rpnMsb, rpnLsb, dataMsb, dataLsb);
        for (const frame of frames) {
          port.send(frame);
        }
        return true;
      } catch {
        return false;
      }
    },
    [selectedOutputId, status]
  );

  const resetControllers = useCallback(
    (channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL): boolean => {
      const access = accessRef.current;
      if (!access || status !== 'connected' || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port) return false;
      try {
        port.send(buildResetAllControllers(channel1Based));
        return true;
      } catch {
        return false;
      }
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
      const access = accessRef.current;
      if (!access || status !== 'connected' || !selectedOutputId) return false;
      const port = access.outputs?.get(selectedOutputId);
      if (!port || port.state !== 'connected') return false;
      const matchedOut = outputs.find((o) => o.id === selectedOutputId);
      if (matchedOut && isVirtualLoopbackPort(matchedOut.name)) return false;
      try {
        port.send(buildNoteOn(channel1Based, note, velocity));
        window.setTimeout(() => {
          try {
            port.send(buildNoteOff(channel1Based, note));
          } catch {
            // Port closed before noteoff.
          }
        }, Math.max(25, durationMs));
        return true;
      } catch {
        return false;
      }
    },
    [outputs, selectedOutputId, status]
  );

  const panic = useCallback(() => {
    setKeyboard(createEmptyMidiKeyboardState());
  }, []);

  useEffect(() => {
    detachActivePort();
    const access = accessRef.current;
    if (!access || status !== 'connected' || !selectedInputId) {
      return;
    }

    const port = access.inputs.get(selectedInputId);
    if (!port) return;

    activePortRef.current = port;
    port.onmidimessage = (message: MIDIMessageEvent) => {
      const now = performance.now();
      const rawTimestamp = message.timeStamp;
      const safeTimestamp =
        typeof rawTimestamp === 'number' &&
        Number.isFinite(rawTimestamp) &&
        rawTimestamp > 0 &&
        Math.abs(rawTimestamp - now) < 1000
          ? rawTimestamp
          : now;
      const parsed = parseMidiMessage(message.data, safeTimestamp);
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
      onMidiEventRef.current?.(parsed);
    };

    return () => {
      if (activePortRef.current === port) {
        port.onmidimessage = null;
        activePortRef.current = null;
      }
    };
  }, [detachActivePort, selectedInputId, status]);

  useEffect(() => {
    return () => {
      detachActivePort();
      if (accessRef.current) {
        accessRef.current.onstatechange = null;
        accessRef.current = null;
      }
    };
  }, [detachActivePort]);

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
    connect,
    disconnect,
    selectInput,
    selectOutput,
    sendTone,
    sendControlChange,
    sendRpn,
    resetControllers,
    sendNotePing,
    panic,
  };
}
