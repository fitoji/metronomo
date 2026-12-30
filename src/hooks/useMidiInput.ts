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
  buildProgramChangeLatchFrames,
  buildResetAllControllers,
  buildRpnFrames,
  DEFAULT_BANK_PROGRAM_GAP_MS,
  POST_PROGRAM_CHANGE_LATCH_DELAY_MS,
} from '@/lib/midiOut';
import {
  findMatchingRolandTone,
  findRolandToneByDt1,
  getRolandToneDt1Encoding,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
  ROLAND_FP30X_TONES,
  toneUsesBankProgram,
} from '@/lib/rolandFp30x';
import {
  buildAmbienceSet,
  buildAppConnectHandshake,
  buildBrillianceSet,
  buildDualBalanceSet,
  buildDualTone1OctaveShiftSet,
  buildDualTone2OctaveShiftSet,
  buildKeyboardModeSet,
  buildKeyTouchSet,
  buildKeyTransposeSet,
  buildMasterCoarseTuningRealtime,
  buildMasterTuningSetHz,
  buildMasterVolumeSet,
  buildMetronomeBeatSet,
  buildMetronomePatternSet,
  buildMetronomeSwitchSet,
  buildMetronomeTempoSet,
  buildMetronomeToneSet,
  buildMetronomeVolumeSet,
  buildModeTonesReadRequests,
  buildPianoSettingsReadRequests,
  buildSplitBalanceSet,
  buildSplitLeftOctaveShiftSet,
  buildSplitPointSet,
  buildSplitRightOctaveShiftSet,
  buildToneForDualSet,
  buildToneForSingleSet,
  buildToneForSplitSet,
  buildTwinPianoModeSet,
  decodeRolandDt1Event,
  DEFAULT_ROLAND_KEYBOARD_MODE_STATE,
  DEFAULT_ROLAND_METRONOME_STATE,
  DEFAULT_ROLAND_PIANO_SETTINGS,
  MASTER_VOLUME_DT1_MAX,
  MIDI_DUAL_LAYER_VOLUME_CH,
  MIDI_DUAL_MAIN_VOLUME_CH,
  parseRolandDt1,
  type RolandKeyboardModeState,
  type RolandMetronomeState,
  type RolandPianoSettings,
} from '@/lib/rolandSysex';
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
  sysexEnabled?: boolean;
  pianoSettings?: RolandPianoSettings;
  keyboardModeState?: RolandKeyboardModeState;
  pianoMetronomeState?: RolandMetronomeState;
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
  syncPianoSettings?: () => boolean;
  setMasterVolume?: (value: number) => boolean;
  setKeyTouch?: (index: number) => boolean;
  setBrilliance?: (value: number) => boolean;
  setAmbience?: (value: number) => boolean;
  setMasterTuningHz?: (hz: number) => boolean;
  setKeyTranspose?: (semitones: number) => boolean;
  setGlobalTranspose?: (semitones: number) => boolean;
  setKeyboardMode?: (mode: 0 | 1 | 2 | 3) => boolean;
  setSplitPoint?: (noteMidi: number) => boolean;
  setSplitBalance?: (panelValue: number) => boolean;
  setSplitLeftOctaveShift?: (octave: number) => boolean;
  setSplitRightOctaveShift?: (octave: number) => boolean;
  setSplitLeftTone?: (toneId: string) => boolean;
  setDualBalance?: (panelValue: number) => boolean;
  setDualTone1OctaveShift?: (octave: number) => boolean;
  setDualTone2OctaveShift?: (octave: number) => boolean;
  setDualLayerTone?: (toneId: string) => boolean;
  setTwinPianoMode?: (mode: 0 | 1) => boolean;
  setPianoMetronomeOn?: (on: boolean) => boolean;
  setPianoMetronomeTempo?: (bpm: number) => boolean;
  setPianoMetronomeVolume?: (volume: number) => boolean;
  setPianoMetronomeTone?: (toneIndex: number) => boolean;
  setPianoMetronomeBeat?: (beatIndex: number) => boolean;
  setPianoMetronomePattern?: (patternIndex: number) => boolean;
  panic: () => void;
}

function isVirtualLoopbackPort(name: string): boolean {
  return /\b(iac|midi through|loopbe|loopmidi|virtual)\b/i.test(name);
}

export function isBluetoothMidiPortName(name: string): boolean {
  return /\b(bluetooth|ble)\b/i.test(name);
}

function stripTrailingPortIndex(name: string): string {
  return name.trim().replace(/\s+\d+$/, '').trim().toLowerCase();
}

export function findCompanionMidiPort(
  sourceName: string,
  candidates: readonly MidiPortDescriptor[]
): MidiPortDescriptor | undefined {
  const trimmed = sourceName.trim();
  if (!trimmed) return undefined;
  const connected = candidates.filter(
    (d) => d.state === 'connected' && !isVirtualLoopbackPort(d.name)
  );
  const exact = connected.find((d) => d.name === trimmed);
  if (exact) return exact;

  const baseSource = stripTrailingPortIndex(trimmed);
  if (baseSource.length > 0) {
    const baseMatch = connected.find(
      (d) => stripTrailingPortIndex(d.name) === baseSource
    );
    if (baseMatch) return baseMatch;
  }

  const lowerSource = trimmed.toLowerCase();
  return connected.find((d) => {
    const lowerCandidate = d.name.trim().toLowerCase();
    return (
      lowerCandidate.length >= 3 &&
      lowerSource.length >= 3 &&
      (lowerCandidate.includes(lowerSource) || lowerSource.includes(lowerCandidate))
    );
  });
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
  const [sysexEnabled, setSysexEnabled] = useState(false);
  const [pianoSettings, setPianoSettings] = useState<RolandPianoSettings>(
    DEFAULT_ROLAND_PIANO_SETTINGS
  );
  const [keyboardModeState, setKeyboardModeState] =
    useState<RolandKeyboardModeState>(DEFAULT_ROLAND_KEYBOARD_MODE_STATE);
  const [pianoMetronomeState, setPianoMetronomeState] =
    useState<RolandMetronomeState>(DEFAULT_ROLAND_METRONOME_STATE);

  const incomingBankRef = useRef<{ msb: number; lsb: number }>({ msb: 0, lsb: 0 });
  const latticeTrackerRef = useRef(createTimingLatticeTracker());
  const onMidiEventRef = useRef(options.onMidiEvent);
  const selectedInputIdRef = useRef(selectedInputId);
  const selectedOutputIdRef = useRef(selectedOutputId);
  const outputsRef = useRef(outputs);
  const statusRef = useRef(status);
  const toneTimersRef = useRef<number[]>([]);
  const handshakeTimersRef = useRef<number[]>([]);
  const handshakedOutputIdRef = useRef<string | null>(null);
  const masterVolSentAtRef = useRef(0);
  const secondaryToneChangeUntilRef = useRef(0);
  const activeToneIdRef = useRef<string | null>(activeToneId);

  const clearToneTimers = useCallback(() => {
    for (const timerId of toneTimersRef.current) {
      window.clearTimeout(timerId);
    }
    toneTimersRef.current = [];
  }, []);

  const clearHandshakeTimers = useCallback(() => {
    for (const timerId of handshakeTimersRef.current) {
      window.clearTimeout(timerId);
    }
    handshakeTimersRef.current = [];
  }, []);

  useEffect(() => {
    onMidiEventRef.current = options.onMidiEvent;
    selectedInputIdRef.current = selectedInputId;
    selectedOutputIdRef.current = selectedOutputId;
    outputsRef.current = outputs;
    statusRef.current = status;
    activeToneIdRef.current = activeToneId;
  });

  const sendFramesSpaced = useCallback(
    (frames: number[][], gapMs = DEFAULT_BANK_PROGRAM_GAP_MS) => {
      if (frames.length === 0) return;
      adapterRef.current.sendFrames([frames[0]]);
      for (let i = 1; i < frames.length; i += 1) {
        const frame = frames[i];
        const timerId = window.setTimeout(() => {
          adapterRef.current.sendFrames([frame]);
        }, i * gapMs);
        handshakeTimersRef.current.push(timerId);
      }
    },
    []
  );

  const activateOutputPort = useCallback(
    (outputId: string | null, nextOutputs: readonly MidiPortDescriptor[]) => {
      const selectPromise = Promise.resolve(adapterRef.current.selectOutput(outputId));
      if (!outputId) {
        handshakedOutputIdRef.current = null;
        return;
      }
      const outDevice = nextOutputs.find((d) => d.id === outputId);
      if (!outDevice || isVirtualLoopbackPort(outDevice.name)) return;
      if (!adapterRef.current.supportsSysEx()) return;
      if (handshakedOutputIdRef.current === outputId) return;

      handshakedOutputIdRef.current = outputId;
      void selectPromise.then(() => {
        if (selectedOutputIdRef.current !== outputId) return;
        adapterRef.current.sendFrames([buildAppConnectHandshake()]);
        clearHandshakeTimers();
        const readTimer = window.setTimeout(() => {
          if (
            selectedOutputIdRef.current === outputId &&
            selectedInputIdRef.current
          ) {
            sendFramesSpaced(
              buildPianoSettingsReadRequests(),
              DEFAULT_BANK_PROGRAM_GAP_MS
            );
          }
        }, 200);
        handshakeTimersRef.current.push(readTimer);
      });
    },
    [clearHandshakeTimers, sendFramesSpaced]
  );

  const syncPorts = useCallback(
    (snapshot: MidiPortsSnapshot) => {
      const nextInputs = snapshot.inputs;
      const nextOutputs = snapshot.outputs;
      setInputs(nextInputs);
      setOutputs(nextOutputs);

      const currentInputId = selectedInputIdRef.current;
      let resolvedInputId: string | null;
      const hadConnectedInput = Boolean(currentInputId && statusRef.current === 'connected');
      if (
        currentInputId &&
        nextInputs.some((d) => d.id === currentInputId && d.state === 'connected')
      ) {
        resolvedInputId = currentInputId;
      } else {
        const hardwareConnected = nextInputs.find(
          (d) => d.state === 'connected' && !isVirtualLoopbackPort(d.name)
        );
        const anyConnected = nextInputs.find((d) => d.state === 'connected');
        resolvedInputId =
          hardwareConnected?.id ?? anyConnected?.id ?? nextInputs[0]?.id ?? null;
        if (
          hadConnectedInput &&
          (!resolvedInputId ||
            !nextInputs.some((d) => d.id === resolvedInputId && d.state === 'connected'))
        ) {
          setLastDisconnectReason('unexpected');
        }
      }
      setSelectedInputId(resolvedInputId);
      selectedInputIdRef.current = resolvedInputId;
      void adapterRef.current.selectInput(resolvedInputId);

      const currentOutputId = selectedOutputIdRef.current;
      let resolvedOutputId: string | null;
      if (
        currentOutputId &&
        nextOutputs.some((d) => d.id === currentOutputId && d.state === 'connected')
      ) {
        resolvedOutputId = currentOutputId;
      } else {
        const matchedInput = nextInputs.find((d) => d.id === resolvedInputId);
        const companion = matchedInput
          ? findCompanionMidiPort(matchedInput.name, nextOutputs)
          : undefined;
        if (companion) {
          resolvedOutputId = companion.id;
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
      selectedOutputIdRef.current = resolvedOutputId;
      activateOutputPort(resolvedOutputId, nextOutputs);
    },
    [activateOutputPort]
  );

  useEffect(() => {
    const adapter = adapterRef.current;
    const unsubPorts = adapter.onPortsChange((snapshot) => {
      syncPorts(snapshot);
    });
    const unsubMsg = adapter.onMessage(({ data, perfTimestampMs }) => {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      if (bytes.length > 0 && bytes[0] === 0xf0) {
        const dt1 = parseRolandDt1(bytes);
        if (dt1) {
          setLastMessageAtMs(Date.now());
          const event = decodeRolandDt1Event(dt1.address, dt1.data);
          if (!event) return;
          if (event.type === 'toneSingle') {
            if (Date.now() < secondaryToneChangeUntilRef.current) return;
            const matchedTone = findRolandToneByDt1(
              event.categoryIndex,
              event.toneIndex
            );
            if (matchedTone) {
              setActiveToneId(matchedTone.id);
            }
          } else if (event.type === 'masterVolume') {
            if (Date.now() - masterVolSentAtRef.current < 1500) return;
            setPianoSettings((prev) => ({ ...prev, masterVolume: event.value }));
          } else if (event.type === 'keyTouch') {
            setPianoSettings((prev) => ({ ...prev, keyTouch: event.index }));
          } else if (event.type === 'brilliance') {
            setPianoSettings((prev) => ({ ...prev, brilliance: event.value }));
          } else if (event.type === 'ambience') {
            setPianoSettings((prev) => ({ ...prev, ambience: event.value }));
          } else if (event.type === 'masterTuning') {
            setPianoSettings((prev) => ({ ...prev, masterTuningHz: event.hz }));
          } else if (event.type === 'keyTranspose') {
            setPianoSettings((prev) => ({ ...prev, keyTranspose: event.semitones }));
          } else if (event.type === 'keyboardMode') {
            setKeyboardModeState((prev) => ({ ...prev, mode: event.mode }));
          } else if (event.type === 'splitPoint') {
            setKeyboardModeState((prev) => ({ ...prev, splitPoint: event.value }));
          } else if (event.type === 'splitBalance') {
            setKeyboardModeState((prev) => ({
              ...prev,
              splitBalance: event.panelValue,
            }));
          } else if (event.type === 'splitLeftOctaveShift') {
            setKeyboardModeState((prev) => ({
              ...prev,
              splitLeftOctaveShift: event.value,
            }));
          } else if (event.type === 'splitRightOctaveShift') {
            setKeyboardModeState((prev) => ({
              ...prev,
              splitRightOctaveShift: event.value,
            }));
          } else if (event.type === 'dualBalance') {
            setKeyboardModeState((prev) => ({
              ...prev,
              dualBalance: event.panelValue,
            }));
          } else if (event.type === 'dualTone1OctaveShift') {
            setKeyboardModeState((prev) => ({
              ...prev,
              dualTone1OctaveShift: event.value,
            }));
          } else if (event.type === 'dualTone2OctaveShift') {
            setKeyboardModeState((prev) => ({
              ...prev,
              dualTone2OctaveShift: event.value,
            }));
          } else if (event.type === 'twinPianoMode') {
            setKeyboardModeState((prev) => ({ ...prev, twinMode: event.mode }));
          } else if (event.type === 'toneSplitLeft') {
            setKeyboardModeState((prev) => ({
              ...prev,
              splitLeftToneDt1: {
                categoryIndex: event.categoryIndex,
                toneIndex: event.toneIndex,
              },
            }));
          } else if (event.type === 'toneDualLayer') {
            setKeyboardModeState((prev) => ({
              ...prev,
              dualLayerToneDt1: {
                categoryIndex: event.categoryIndex,
                toneIndex: event.toneIndex,
              },
            }));
          } else if (event.type === 'metronomeStatus') {
            setPianoMetronomeState((prev) => ({ ...prev, on: event.on }));
          } else if (event.type === 'sequencerTempo') {
            setPianoMetronomeState((prev) => ({ ...prev, bpm: event.bpm }));
          } else if (event.type === 'metronomeVolume') {
            setPianoMetronomeState((prev) => ({ ...prev, volume: event.value }));
          } else if (event.type === 'metronomeTone') {
            setPianoMetronomeState((prev) => ({ ...prev, tone: event.index }));
          } else if (event.type === 'metronomeBeat') {
            setPianoMetronomeState((prev) => ({ ...prev, beat: event.value }));
          } else if (event.type === 'metronomePattern') {
            setPianoMetronomeState((prev) => ({ ...prev, pattern: event.index }));
          }
        }
        return;
      }

      const parsed = parseMidiMessage(bytes, perfTimestampMs);
      if (!parsed) return;
      if (parsed.type === 'bankselect') {
        if (parsed.bank === 'msb') incomingBankRef.current.msb = parsed.value;
        if (parsed.bank === 'lsb') incomingBankRef.current.lsb = parsed.value;
      } else if (parsed.type === 'programchange') {
        if (Date.now() < secondaryToneChangeUntilRef.current) {
          return;
        }
        if (adapter.supportsSysEx()) {
          const currentTone = ROLAND_FP30X_TONES.find(
            (t) => t.id === activeToneIdRef.current
          );
          if (currentTone && !toneUsesBankProgram(currentTone)) {
            return;
          }
        }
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
      clearToneTimers();
      clearHandshakeTimers();
      unsubPorts();
      unsubMsg();
      void adapter.disconnect();
    };
  }, [clearHandshakeTimers, clearToneTimers, syncPorts]);

  const connect = useCallback(async (): Promise<boolean> => {
    const adapter = adapterRef.current;
    if (!adapter.isSupported()) {
      setStatus('unsupported');
      setErrorMessage('Este navegador no soporta Web MIDI API.');
      return false;
    }

    setStatus('connecting');
    setErrorMessage(null);
    handshakedOutputIdRef.current = null;

    try {
      const snapshot = await adapter.connect({ sysex: true });
      setSysexEnabled(adapter.supportsSysEx());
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
    clearToneTimers();
    clearHandshakeTimers();
    handshakedOutputIdRef.current = null;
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
    setSysexEnabled(false);
    setPianoSettings(DEFAULT_ROLAND_PIANO_SETTINGS);
    setKeyboardModeState(DEFAULT_ROLAND_KEYBOARD_MODE_STATE);
    setPianoMetronomeState(DEFAULT_ROLAND_METRONOME_STATE);
    setLastDisconnectReason('manual');
    setErrorMessage(null);
    setStatus(adapterRef.current.isSupported() ? 'idle' : 'unsupported');
  }, [clearHandshakeTimers, clearToneTimers]);

  const selectInput = useCallback(
    (id: string) => {
      setSelectedInputId(id);
      selectedInputIdRef.current = id;
      void adapterRef.current.selectInput(id);
      setKeyboard(createEmptyMidiKeyboardState());
      setLastMessageAtMs(null);
      resetTimingLatticeTracker(latticeTrackerRef.current);
      setIsBleLattice(false);
      const inputDevice = inputs.find((d) => d.id === id);
      if (inputDevice) {
        const matchingOut = findCompanionMidiPort(inputDevice.name, outputs);
        if (matchingOut) {
          setSelectedOutputId(matchingOut.id);
          selectedOutputIdRef.current = matchingOut.id;
          activateOutputPort(matchingOut.id, outputs);
        }
      }
    },
    [activateOutputPort, inputs, outputs]
  );

  const selectOutput = useCallback(
    (id: string) => {
      setSelectedOutputId(id);
      selectedOutputIdRef.current = id;
      activateOutputPort(id, outputsRef.current);
    },
    [activateOutputPort]
  );

  const sendTone = useCallback(
    (
      msb: number,
      lsb: number,
      pc: number,
      channel1Based = ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL
    ): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      clearToneTimers();

      const matched = findMatchingRolandTone(lsb, pc, msb);
      if (
        adapterRef.current.supportsSysEx() &&
        matched &&
        !toneUsesBankProgram(matched)
      ) {
        if (handshakedOutputIdRef.current !== selectedOutputId) {
          handshakedOutputIdRef.current = selectedOutputId;
          adapterRef.current.sendFrames([buildAppConnectHandshake()]);
        }
        const { categoryIndex, toneIndex } = getRolandToneDt1Encoding(matched);
        const sent = adapterRef.current.sendFrames([
          buildToneForSingleSet(categoryIndex, toneIndex),
        ]);
        if (sent) {
          setActiveToneId(matched.id);
        }
        return sent;
      }

      const [cc0, cc32, pcFrame] = buildBankSelectAndProgramChange(
        channel1Based,
        msb,
        lsb,
        pc
      );
      const sent = adapterRef.current.sendFrames([cc0]);
      if (!sent) return false;

      setActiveToneId(matched ? matched.id : null);

      const t1 = window.setTimeout(() => {
        adapterRef.current.sendFrames([cc32]);
      }, DEFAULT_BANK_PROGRAM_GAP_MS);
      const t2 = window.setTimeout(() => {
        adapterRef.current.sendFrames([pcFrame]);
      }, DEFAULT_BANK_PROGRAM_GAP_MS * 2);
      toneTimersRef.current.push(t1, t2);

      const outDevice = outputsRef.current.find((d) => d.id === selectedOutputId);
      if (!outDevice || !isVirtualLoopbackPort(outDevice.name)) {
        const t3 = window.setTimeout(() => {
          adapterRef.current.sendFrames(
            buildProgramChangeLatchFrames(channel1Based, 60, 1)
          );
        }, DEFAULT_BANK_PROGRAM_GAP_MS * 2 + POST_PROGRAM_CHANGE_LATCH_DELAY_MS);
        toneTimersRef.current.push(t3);
      }

      return true;
    },
    [clearToneTimers, selectedOutputId, status]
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

  const ensureHandshakeForOutput = useCallback((): boolean => {
    if (status !== 'connected' || !selectedOutputId) return false;
    if (!adapterRef.current.supportsSysEx()) return false;
    if (handshakedOutputIdRef.current !== selectedOutputId) {
      handshakedOutputIdRef.current = selectedOutputId;
      adapterRef.current.sendFrames([buildAppConnectHandshake()]);
    }
    return true;
  }, [selectedOutputId, status]);

  const syncPianoSettings = useCallback((): boolean => {
    if (!ensureHandshakeForOutput() || !selectedInputIdRef.current) return false;
    clearHandshakeTimers();
    sendFramesSpaced(buildPianoSettingsReadRequests(), DEFAULT_BANK_PROGRAM_GAP_MS);
    return true;
  }, [clearHandshakeTimers, ensureHandshakeForOutput, sendFramesSpaced]);

  const setMasterVolume = useCallback(
    (value: number): boolean => {
      const clamped = Math.max(0, Math.min(MASTER_VOLUME_DT1_MAX, Math.round(value)));
      setPianoSettings((prev) => ({ ...prev, masterVolume: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      masterVolSentAtRef.current = Date.now();
      return adapterRef.current.sendFrames([buildMasterVolumeSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setKeyTouch = useCallback(
    (index: number): boolean => {
      const clamped = Math.max(0, Math.min(5, Math.round(index)));
      setPianoSettings((prev) => ({ ...prev, keyTouch: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildKeyTouchSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setBrilliance = useCallback(
    (value: number): boolean => {
      const clamped = Math.max(-1, Math.min(1, Math.round(value)));
      setPianoSettings((prev) => ({ ...prev, brilliance: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildBrillianceSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setAmbience = useCallback(
    (value: number): boolean => {
      const clamped = Math.max(0, Math.min(10, Math.round(value)));
      setPianoSettings((prev) => ({ ...prev, ambience: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildAmbienceSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setMasterTuningHz = useCallback(
    (hz: number): boolean => {
      const clamped = Math.max(415.3, Math.min(466.2, Math.round(hz * 10) / 10));
      setPianoSettings((prev) => ({ ...prev, masterTuningHz: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMasterTuningSetHz(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setKeyTranspose = useCallback(
    (semitones: number): boolean => {
      const clamped = Math.max(-6, Math.min(5, Math.round(semitones)));
      setPianoSettings((prev) => ({ ...prev, keyTranspose: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildKeyTransposeSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setGlobalTranspose = useCallback(
    (semitones: number): boolean => {
      if (status !== 'connected' || !selectedOutputId) return false;
      if (!adapterRef.current.supportsSysEx()) return false;
      return adapterRef.current.sendFrames([buildMasterCoarseTuningRealtime(semitones)]);
    },
    [selectedOutputId, status]
  );

  const scheduleModeTonesRefresh = useCallback(() => {
    if (!adapterRef.current.supportsSysEx() || !selectedInputIdRef.current) return;
    clearHandshakeTimers();
    const timerId = window.setTimeout(() => {
      if (selectedOutputIdRef.current && selectedInputIdRef.current) {
        sendFramesSpaced(
          buildModeTonesReadRequests(),
          DEFAULT_BANK_PROGRAM_GAP_MS
        );
      }
    }, 120);
    handshakeTimersRef.current.push(timerId);
  }, [clearHandshakeTimers, sendFramesSpaced]);

  const setKeyboardMode = useCallback(
    (mode: 0 | 1 | 2 | 3): boolean => {
      setKeyboardModeState((prev) => ({ ...prev, mode }));
      if (!ensureHandshakeForOutput()) return false;
      const sent = adapterRef.current.sendFrames([buildKeyboardModeSet(mode)]);
      if (sent) {
        scheduleModeTonesRefresh();
      }
      return sent;
    },
    [ensureHandshakeForOutput, scheduleModeTonesRefresh]
  );

  const setSplitPoint = useCallback(
    (noteMidi: number): boolean => {
      const clamped = Math.max(0, Math.min(127, Math.round(noteMidi)));
      setKeyboardModeState((prev) => ({ ...prev, splitPoint: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildSplitPointSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setSplitBalance = useCallback(
    (panelValue: number): boolean => {
      const clamped = Math.max(0, Math.min(18, Math.round(panelValue)));
      setKeyboardModeState((prev) => ({ ...prev, splitBalance: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      const d = clamped - 9;
      const leftCc = Math.max(1, Math.min(127, 100 - d));
      const rightCc = Math.max(1, Math.min(127, 100 + d));
      return adapterRef.current.sendFrames([
        buildSplitBalanceSet(clamped),
        buildControlChange(MIDI_DUAL_LAYER_VOLUME_CH, 7, leftCc),
        buildControlChange(MIDI_DUAL_MAIN_VOLUME_CH, 7, rightCc),
      ]);
    },
    [ensureHandshakeForOutput]
  );

  const setSplitLeftOctaveShift = useCallback(
    (octave: number): boolean => {
      const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
      setKeyboardModeState((prev) => ({ ...prev, splitLeftOctaveShift: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildSplitLeftOctaveShiftSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setSplitRightOctaveShift = useCallback(
    (octave: number): boolean => {
      const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
      setKeyboardModeState((prev) => ({ ...prev, splitRightOctaveShift: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildSplitRightOctaveShiftSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setDualBalance = useCallback(
    (panelValue: number): boolean => {
      const clamped = Math.max(0, Math.min(18, Math.round(panelValue)));
      setKeyboardModeState((prev) => ({ ...prev, dualBalance: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      const d = (clamped - 9) * 3;
      const mainCc = Math.max(1, Math.min(127, 100 - d));
      const layerCc = Math.max(1, Math.min(127, 100 + d));
      return adapterRef.current.sendFrames([
        buildDualBalanceSet(clamped),
        buildControlChange(MIDI_DUAL_MAIN_VOLUME_CH, 7, mainCc),
        buildControlChange(MIDI_DUAL_LAYER_VOLUME_CH, 7, layerCc),
      ]);
    },
    [ensureHandshakeForOutput]
  );

  const setDualTone1OctaveShift = useCallback(
    (octave: number): boolean => {
      const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
      setKeyboardModeState((prev) => ({ ...prev, dualTone1OctaveShift: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildDualTone1OctaveShiftSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setDualTone2OctaveShift = useCallback(
    (octave: number): boolean => {
      const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
      setKeyboardModeState((prev) => ({ ...prev, dualTone2OctaveShift: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildDualTone2OctaveShiftSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setTwinPianoMode = useCallback(
    (mode: 0 | 1): boolean => {
      setKeyboardModeState((prev) => ({ ...prev, twinMode: mode }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildTwinPianoModeSet(mode)]);
    },
    [ensureHandshakeForOutput]
  );

  const setSplitLeftTone = useCallback(
    (toneId: string): boolean => {
      const tone = ROLAND_FP30X_TONES.find((t) => t.id === toneId);
      if (!tone || toneUsesBankProgram(tone)) return false;
      const enc = getRolandToneDt1Encoding(tone);
      secondaryToneChangeUntilRef.current = Date.now() + 800;
      setKeyboardModeState((prev) => ({ ...prev, splitLeftToneDt1: enc }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([
        buildToneForSplitSet(enc.categoryIndex, enc.toneIndex),
      ]);
    },
    [ensureHandshakeForOutput]
  );

  const setDualLayerTone = useCallback(
    (toneId: string): boolean => {
      const tone = ROLAND_FP30X_TONES.find((t) => t.id === toneId);
      if (!tone || toneUsesBankProgram(tone)) return false;
      const enc = getRolandToneDt1Encoding(tone);
      secondaryToneChangeUntilRef.current = Date.now() + 800;
      setKeyboardModeState((prev) => ({ ...prev, dualLayerToneDt1: enc }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([
        buildToneForDualSet(enc.categoryIndex, enc.toneIndex),
      ]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomeOn = useCallback(
    (on: boolean): boolean => {
      setPianoMetronomeState((prev) => ({ ...prev, on }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomeSwitchSet(on)]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomeTempo = useCallback(
    (bpm: number): boolean => {
      const clamped = Math.max(10, Math.min(500, Math.round(bpm)));
      setPianoMetronomeState((prev) => ({ ...prev, bpm: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomeTempoSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomeVolume = useCallback(
    (volume: number): boolean => {
      const clamped = Math.max(0, Math.min(10, Math.round(volume)));
      setPianoMetronomeState((prev) => ({ ...prev, volume: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomeVolumeSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomeTone = useCallback(
    (toneIndex: number): boolean => {
      const clamped = Math.max(0, Math.min(3, Math.round(toneIndex)));
      setPianoMetronomeState((prev) => ({ ...prev, tone: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomeToneSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomeBeat = useCallback(
    (beatIndex: number): boolean => {
      const clamped = Math.max(0, Math.min(5, Math.round(beatIndex)));
      setPianoMetronomeState((prev) => ({ ...prev, beat: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomeBeatSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

  const setPianoMetronomePattern = useCallback(
    (patternIndex: number): boolean => {
      const clamped = Math.max(0, Math.min(7, Math.round(patternIndex)));
      setPianoMetronomeState((prev) => ({ ...prev, pattern: clamped }));
      if (!ensureHandshakeForOutput()) return false;
      return adapterRef.current.sendFrames([buildMetronomePatternSet(clamped)]);
    },
    [ensureHandshakeForOutput]
  );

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
    sysexEnabled,
    pianoSettings,
    keyboardModeState,
    pianoMetronomeState,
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
    syncPianoSettings,
    setMasterVolume,
    setKeyTouch,
    setBrilliance,
    setAmbience,
    setMasterTuningHz,
    setKeyTranspose,
    setGlobalTranspose,
    setKeyboardMode,
    setSplitPoint,
    setSplitBalance,
    setSplitLeftOctaveShift,
    setSplitRightOctaveShift,
    setSplitLeftTone,
    setDualBalance,
    setDualTone1OctaveShift,
    setDualTone2OctaveShift,
    setDualLayerTone,
    setTwinPianoMode,
    setPianoMetronomeOn,
    setPianoMetronomeTempo,
    setPianoMetronomeVolume,
    setPianoMetronomeTone,
    setPianoMetronomeBeat,
    setPianoMetronomePattern,
    panic,
  };
}
