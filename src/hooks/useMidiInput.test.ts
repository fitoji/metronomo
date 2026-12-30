import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { isBluetoothMidiPortName, useMidiInput } from '@/hooks/useMidiInput';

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

  test('connects on demand, lists inputs, and processes MIDI messages', async () => {
    const port = new MockMidiInput('in-1', 'Digital Piano');
    const inputsMap = new Map<string, MockMidiInput>([['in-1', port]]);
    const mockAccess = {
      inputs: inputsMap,
      onstatechange: null as ((ev: MIDIConnectionEvent) => void) | null,
    };

    const requestSpy = vi.fn().mockResolvedValue(mockAccess);
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      writable: true,
      value: requestSpy,
    });

    const { result } = renderHook(() => useMidiInput());
    expect(result.current.status).toBe('idle');
    expect(requestSpy).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.connect();
    });

    expect(requestSpy).toHaveBeenCalledWith({ sysex: false });
    expect(result.current.status).toBe('connected');
    expect(result.current.selectedInputId).toBe('in-1');
    expect(result.current.inputs).toHaveLength(1);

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

  test('pairs matching output, sends tone/CC frames, and syncs incoming Program Change', async () => {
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
    expect(sendSpy).toHaveBeenNthCalledWith(2, [0xb3, 32, 71]);
    expect(sendSpy).toHaveBeenNthCalledWith(3, [0xc3, 4]);
    expect(result.current.activeToneId).toBe('fp30x-1976-suitcase');

    act(() => {
      expect(result.current.sendControlChange(7, 80, 4)).toBe(true);
    });
    expect(sendSpy).toHaveBeenNthCalledWith(4, [0xb3, 7, 80]);

    act(() => {
      portIn.emit([0xb0, 32, 68], 700);
      portIn.emit([0xc0, 0], 701);
    });
    expect(result.current.activeToneId).toBe('fp30x-concert-piano');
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
