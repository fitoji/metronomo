import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  findCompanionMidiPort,
  isBluetoothMidiPortName,
  useMidiInput,
} from '@/hooks/useMidiInput';
import {
  buildAmbienceSet,
  buildAppConnectHandshake,
  buildMasterVolumeSet,
  buildToneForSingleSet,
} from '@/lib/rolandSysex';

class MockMidiInput {
  id: string;
  name: string;
  manufacturer: string;
  state: MIDIPortDeviceState = 'connected';
  onmidimessage: ((ev: MIDIMessageEvent) => void) | null = null;

  constructor(id: string, name: string, manufacturer = 'Yamaha') {
    this.id = id;
    this.name = name;
    this.manufacturer = manufacturer;
  }

  emit(data: number[], timeStamp = 100) {
    this.onmidimessage?.({
      data: new Uint8Array(data),
      timeStamp,
    } as unknown as MIDIMessageEvent);
  }
}

describe('useMidiInput', () => {
  const originalRequestMidi = navigator.requestMIDIAccess;

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: originalRequestMidi,
    });
  });

  test('reports unsupported when requestMIDIAccess is missing', () => {
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useMidiInput());
    expect(result.current.isSupported).toBe(false);
    expect(result.current.status).toBe('unsupported');
  });

  test('requests sysex first and gracefully falls back when browser denies sysex', async () => {
    const port = new MockMidiInput('in-1', 'Digital Piano');
    const inputsMap = new Map<string, MockMidiInput>([['in-1', port]]);
    const mockAccess = {
      inputs: inputsMap,
      sysexEnabled: false,
      onstatechange: null as ((ev: MIDIConnectionEvent) => void) | null,
    };

    const requestSpy = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('SysEx denied', 'SecurityError'))
      .mockResolvedValueOnce(mockAccess);

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: requestSpy,
    });

    const { result } = renderHook(() => useMidiInput());
    expect(result.current.status).toBe('idle');

    await act(async () => {
      await result.current.connect();
    });

    expect(requestSpy).toHaveBeenNthCalledWith(1, { sysex: true });
    expect(requestSpy).toHaveBeenNthCalledWith(2, { sysex: false });
    expect(result.current.status).toBe('connected');
    expect(result.current.selectedInputId).toBe('in-1');

    act(() => {
      port.emit([0x90, 60, 100], 500);
    });
    expect(result.current.keyboard.pressedNotes).toEqual({ 60: 100 });

    act(() => {
      result.current.panic();
    });
    expect(result.current.keyboard.pressedNotes).toEqual({});
  });

  test('handles hot-plugging via onstatechange', async () => {
    const inputsMap = new Map<string, MockMidiInput>();
    const mockAccess = {
      inputs: inputsMap,
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput());
    await act(async () => {
      await result.current.connect();
    });
    expect(result.current.inputs).toHaveLength(0);

    const newPort = new MockMidiInput('in-2', 'USB MIDI');
    inputsMap.set('in-2', newPort);

    act(() => {
      mockAccess.onstatechange?.();
    });

    expect(result.current.inputs).toHaveLength(1);
    expect(result.current.selectedInputId).toBe('in-2');
  });

  test('spaces Bank+PC frames by 20 ms with 80 ms latch when sysex is unavailable', async () => {
    vi.useFakeTimers();
    const portIn = new MockMidiInput('in-fp', 'FP-30X MIDI', 'Roland');
    const sendSpy = vi.fn();
    const portOut = {
      id: 'out-fp',
      name: 'FP-30X MIDI',
      manufacturer: 'Roland',
      state: 'connected' as MIDIPortDeviceState,
      send: sendSpy,
    };

    const mockAccess = {
      inputs: new Map<string, MockMidiInput>([['in-fp', portIn]]),
      outputs: new Map([['out-fp', portOut]]),
      sysexEnabled: false,
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput());
    await act(async () => {
      await result.current.connect();
    });

    expect(result.current.selectedOutputId).toBe('out-fp');

    act(() => {
      expect(result.current.sendTone(8, 71, 5, 4)).toBe(true);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(1, [0xb3, 0, 8]);
    expect(result.current.activeToneId).toBe('fp30x-1976-suitcase');

    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(2, [0xb3, 32, 71]);

    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(3, [0xc3, 4]);

    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(4, [0x93, 60, 1]);
    expect(sendSpy).toHaveBeenNthCalledWith(5, [0x83, 60, 0]);

    act(() => {
      portIn.emit([0xb0, 0, 0], 699);
      portIn.emit([0xb0, 32, 68], 700);
      portIn.emit([0xc0, 0], 701);
    });
    expect(result.current.activeToneId).toBe('fp30x-concert-piano');
  });

  test('sends handshake + DT1 for panel categories and Bank+PC for GM2/Drums when sysex is enabled', async () => {
    vi.useFakeTimers();
    const onMidiEvent = vi.fn();
    const portIn = new MockMidiInput('in-fp', 'Roland Digital Piano 0', 'Roland');
    const sendSpy = vi.fn();
    const portOut = {
      id: 'out-fp',
      name: 'Roland Digital Piano 1',
      manufacturer: 'Roland',
      state: 'connected' as MIDIPortDeviceState,
      send: sendSpy,
    };

    const mockAccess = {
      inputs: new Map<string, MockMidiInput>([['in-fp', portIn]]),
      outputs: new Map([['out-fp', portOut]]),
      sysexEnabled: true,
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput({ onMidiEvent }));
    await act(async () => {
      await result.current.connect();
    });

    expect(result.current.selectedOutputId).toBe('out-fp');
    expect(sendSpy).toHaveBeenCalledWith(buildAppConnectHandshake());

    sendSpy.mockClear();
    act(() => {
      expect(result.current.sendTone(8, 71, 5, 4)).toBe(true);
    });
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith(buildToneForSingleSet(1, 0));
    expect(result.current.activeToneId).toBe('fp30x-1976-suitcase');

    sendSpy.mockClear();
    act(() => {
      expect(result.current.sendTone(121, 0, 13, 4)).toBe(true);
      vi.advanceTimersByTime(120);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(1, [0xb3, 0, 121]);
    expect(sendSpy).toHaveBeenNthCalledWith(2, [0xb3, 32, 0]);
    expect(sendSpy).toHaveBeenNthCalledWith(3, [0xc3, 12]);
    expect(sendSpy).toHaveBeenNthCalledWith(4, [0x93, 60, 1]);
    expect(sendSpy).toHaveBeenNthCalledWith(5, [0x83, 60, 0]);
    expect(result.current.activeToneId).toBe('fp30x-gm2-marimba');

    act(() => {
      for (let i = 0; i < 25; i += 1) {
        portIn.emit(buildToneForSingleSet(3, 1), 100 + i * 20);
      }
    });
    expect(result.current.activeToneId).toBe('fp30x-rich-strings');
    expect(result.current.isBleLattice).toBe(false);
    expect(onMidiEvent).not.toHaveBeenCalled();
  });

  test('syncs Piano Settings via DT1 and suppresses master volume echo for 1.5s', async () => {
    vi.useFakeTimers();
    const portIn = new MockMidiInput('in-fp', 'Roland FP-30X', 'Roland');
    const sendSpy = vi.fn();
    const portOut = {
      id: 'out-fp',
      name: 'Roland FP-30X',
      manufacturer: 'Roland',
      state: 'connected' as MIDIPortDeviceState,
      send: sendSpy,
    };

    const mockAccess = {
      inputs: new Map<string, MockMidiInput>([['in-fp', portIn]]),
      outputs: new Map([['out-fp', portOut]]),
      sysexEnabled: true,
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput());
    await act(async () => {
      await result.current.connect();
    });

    expect(result.current.sysexEnabled).toBe(true);

    act(() => {
      expect(result.current.setMasterVolume?.(70)).toBe(true);
    });
    expect(sendSpy).toHaveBeenCalledWith(buildMasterVolumeSet(70));
    expect(result.current.pianoSettings?.masterVolume).toBe(70);

    // Echo right after send should be ignored.
    act(() => {
      portIn.emit(buildMasterVolumeSet(95), 200);
    });
    expect(result.current.pianoSettings?.masterVolume).toBe(70);

    // After 1.5s, incoming DT1 updates local state.
    act(() => {
      vi.advanceTimersByTime(1600);
      portIn.emit(buildMasterVolumeSet(62), 1800);
      portIn.emit(buildAmbienceSet(6), 1820);
    });
    expect(result.current.pianoSettings?.masterVolume).toBe(62);
    expect(result.current.pianoSettings?.ambience).toBe(6);

    sendSpy.mockClear();
    act(() => {
      expect(result.current.syncPianoSettings?.()).toBe(true);
      vi.advanceTimersByTime(600);
    });
    expect(sendSpy).toHaveBeenCalledTimes(24);
  });

  test('does not let echoed Program Change or toneSingle overwrite Piano 1 when changing Dual Layer 2', async () => {
    vi.useFakeTimers();
    const portIn = new MockMidiInput('in-fp', 'Roland FP-30X', 'Roland');
    const sendSpy = vi.fn();
    const portOut = {
      id: 'out-fp',
      name: 'Roland FP-30X',
      manufacturer: 'Roland',
      state: 'connected' as MIDIPortDeviceState,
      send: sendSpy,
    };

    const mockAccess = {
      inputs: new Map<string, MockMidiInput>([['in-fp', portIn]]),
      outputs: new Map([['out-fp', portOut]]),
      sysexEnabled: true,
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput());
    await act(async () => {
      await result.current.connect();
    });

    act(() => {
      result.current.sendTone(0, 68, 1, 4);
    });
    expect(result.current.activeToneId).toBe('fp30x-concert-piano');

    act(() => {
      expect(result.current.setDualLayerTone?.('fp30x-rich-strings')).toBe(true);
      // Echoed Bank/PC and toneSingle right after Dual Layer 2 change
      portIn.emit([0xb0, 0, 0], 100);
      portIn.emit([0xb0, 32, 71], 105);
      portIn.emit([0xc0, 49], 110);
      portIn.emit(buildToneForSingleSet(3, 1), 115);
    });

    expect(result.current.activeToneId).toBe('fp30x-concert-piano');
    expect(result.current.keyboardModeState?.dualLayerToneDt1).toEqual({
      categoryIndex: 3,
      toneIndex: 1,
    });
  });

  test('matches companion MIDI output ports across Windows index and Bluetooth suffixes', () => {
    expect(
      findCompanionMidiPort('Roland Digital Piano 0', [
        {
          id: 'out-1',
          name: 'Roland Digital Piano 1',
          manufacturer: 'Roland',
          state: 'connected',
        },
      ])?.id
    ).toBe('out-1');
    expect(
      findCompanionMidiPort('FP-30X', [
        {
          id: 'out-ble',
          name: 'FP-30X Bluetooth',
          manufacturer: 'Roland',
          state: 'connected',
        },
      ])?.id
    ).toBe('out-ble');
  });

  test('detects Bluetooth MIDI ports and tracks lastMessageAtMs', async () => {
    expect(isBluetoothMidiPortName('FP-30X MIDI Bluetooth')).toBe(true);
    expect(isBluetoothMidiPortName('Roland BLE MIDI')).toBe(true);
    expect(isBluetoothMidiPortName('FP-30X')).toBe(false);

    const portIn = new MockMidiInput('in-ble', 'FP-30X MIDI Bluetooth', 'Roland');
    const mockAccess = {
      inputs: new Map<string, MockMidiInput>([['in-ble', portIn]]),
      outputs: new Map(),
      onstatechange: null as (() => void) | null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(mockAccess),
    });

    const { result } = renderHook(() => useMidiInput());
    await act(async () => {
      await result.current.connect();
    });

    expect(result.current.isBluetoothPort).toBe(true);
    expect(result.current.lastMessageAtMs).toBeNull();

    act(() => {
      portIn.emit([0x90, 60, 80], 100);
    });
    expect(typeof result.current.lastMessageAtMs).toBe('number');

    act(() => {
      result.current.disconnect();
    });
    expect(result.current.lastMessageAtMs).toBeNull();
    expect(result.current.isBluetoothPort).toBe(false);
  });
});
