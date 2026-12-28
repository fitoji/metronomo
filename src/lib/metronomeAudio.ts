export const METRONOME_SOUNDS = [
  { id: 'click', label: 'Clásico' },
  { id: 'woodblock', label: 'Madera' },
  { id: 'hihat', label: 'Hi-Hat' },
] as const;

export type MetronomeSound = (typeof METRONOME_SOUNDS)[number]['id'];

export const DEFAULT_METRONOME_SOUND: MetronomeSound = 'click';
export const DEFAULT_METRONOME_VOLUME = 0.8;

export type BeatAccent = 'accent' | 'normal' | 'mute';

export interface ScheduleMetronomeClickOptions {
  when: number;
  beat: number;
  isSubdivision: boolean;
  accent?: BeatAccent;
  sound: MetronomeSound;
  volume: number;
  onNodeCreated?: (node: AudioScheduledSourceNode, gain: GainNode) => void;
}

function scheduleOscillator(
  ctx: AudioContext,
  {
    when,
    frequency,
    peakGain,
    duration,
    type,
    onNodeCreated,
  }: {
    when: number;
    frequency: number;
    peakGain: number;
    duration: number;
    type: OscillatorType;
    onNodeCreated?: (node: AudioScheduledSourceNode, gain: GainNode) => void;
  }
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(Math.max(0.001, peakGain), when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.02);
  onNodeCreated?.(osc, gain);
}

function scheduleHiHat(
  ctx: AudioContext,
  {
    when,
    peakGain,
    duration,
    onNodeCreated,
  }: {
    when: number;
    peakGain: number;
    duration: number;
    onNodeCreated?: (node: AudioScheduledSourceNode, gain: GainNode) => void;
  }
) {
  if (
    typeof ctx.createBuffer !== 'function' ||
    typeof ctx.createBufferSource !== 'function' ||
    typeof ctx.createBiquadFilter !== 'function'
  ) {
    scheduleOscillator(ctx, {
      when,
      frequency: 4200,
      peakGain: peakGain * 0.6,
      duration,
      type: 'square',
      onNodeCreated,
    });
    return;
  }

  const sampleRate = ctx.sampleRate || 44100;
  const frameCount = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channel[i] = Math.random() * 2 - 1;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 7000;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.max(0.001, peakGain), when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);

  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(when);
  source.stop(when + duration + 0.01);
  onNodeCreated?.(source, gain);
}

export function scheduleMetronomeClick(
  ctx: AudioContext,
  {
    when,
    beat,
    isSubdivision,
    accent,
    sound,
    volume,
    onNodeCreated,
  }: ScheduleMetronomeClickOptions
) {
  const safeVolume = Math.min(1, Math.max(0, volume));
  const resolvedAccent: BeatAccent = accent ?? (beat === 0 ? 'accent' : 'normal');
  if (safeVolume <= 0 || resolvedAccent === 'mute') return;

  const isStrong = resolvedAccent === 'accent';
  const baseLevel = isStrong ? 0.48 : isSubdivision ? 0.2 : 0.36;
  const peakGain = baseLevel * safeVolume;

  if (sound === 'woodblock') {
    const frequency = isStrong ? 920 : isSubdivision ? 620 : 740;
    scheduleOscillator(ctx, {
      when,
      frequency,
      peakGain,
      duration: 0.065,
      type: 'triangle',
      onNodeCreated,
    });
    return;
  }

  if (sound === 'hihat') {
    const duration = isStrong ? 0.06 : isSubdivision ? 0.025 : 0.035;
    scheduleHiHat(ctx, {
      when,
      peakGain,
      duration,
      onNodeCreated,
    });
    return;
  }

  const frequency = isStrong ? 1000 : isSubdivision ? 450 : 600;
  scheduleOscillator(ctx, {
    when,
    frequency,
    peakGain,
    duration: 0.08,
    type: 'sine',
    onNodeCreated,
  });
}
