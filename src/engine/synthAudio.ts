import type { EqPresetId, SynthAudioId } from '../types/editor';

// Shared decoded/generated AudioBuffers so playback & export are instantaneous
const synthBufferCache = new Map<SynthAudioId, AudioBuffer>();
const localBufferCache = new Map<string, AudioBuffer>();

let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export async function generateSynthBuffer(
  id: SynthAudioId,
  duration = 14,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const cached = synthBufferCache.get(id);
  if (cached) return cached;

  const actualDuration =
    id === 'whoosh-hit'
      ? 1.2
      : id === 'shutter-click'
      ? 0.5
      : id === 'sub-drop'
      ? 1.8
      : id === 'pop-tick'
      ? 0.4
      : duration;

  const frameCount = Math.floor(actualDuration * sampleRate);
  const ctx = getSharedAudioContext();
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (id === 'lofi-pulse') {
    // Warm electric-piano chord progression + gentle muted kick at 92 BPM
    const bpm = 92;
    const beatSec = 60 / bpm;
    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [196.0, 246.94, 293.66, 349.23], // G6/7
    ];

    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const barIdx = Math.floor(t / (beatSec * 4)) % chords.length;
      const barT = t % (beatSec * 4);
      const chord = chords[barIdx];

      // Soft Rhodes-like chord swell
      const env =
        Math.min(1, barT / 0.14) * Math.exp(-barT * 0.55) * 0.16;
      let l = 0;
      let r = 0;
      chord.forEach((f, idx) => {
        const detune = (idx - 1.5) * 0.002;
        const sL = Math.sin(2 * Math.PI * f * (1 + detune) * t);
        const sR = Math.sin(2 * Math.PI * f * (1 - detune) * t);
        const warm = 0.22 * Math.sin(4 * Math.PI * f * t) * Math.exp(-barT * 1.4);
        l += (sL + warm) * env;
        r += (sR + warm) * env;
      });

      // Soft low kick on beats 0 and 2.5
      const beatInBar = (t / beatSec) % 4;
      const kickEnv =
        beatInBar < 0.28
          ? Math.exp(-beatInBar * 18)
          : beatInBar >= 2.5 && beatInBar < 2.78
          ? Math.exp(-(beatInBar - 2.5) * 18)
          : 0;
      const kickPhase = beatInBar < 0.28 ? beatInBar : beatInBar - 2.5;
      const kick =
        kickEnv > 0
          ? Math.sin(2 * Math.PI * (52 + 88 * Math.exp(-kickPhase * 28)) * kickPhase) *
            kickEnv *
            0.34
          : 0;

      // Subtle tape brush hat
      const eighth = (t / (beatSec * 0.5)) % 1;
      const hat = eighth < 0.06 ? (rand() * 2 - 1) * Math.exp(-eighth * 75) * 0.045 : 0;

      // Soft vinyl dust
      const dust = rand() > 0.9994 ? (rand() - 0.5) * 0.06 : 0;

      const fadeEdge =
        Math.min(1, t / 0.35) * Math.min(1, (actualDuration - t) / 0.8);
      left[i] = Math.tanh((l + kick + hat + dust) * 1.1) * fadeEdge;
      right[i] = Math.tanh((r + kick - hat * 0.6 + dust) * 1.1) * fadeEdge;
    }
  } else if (id === 'ambient-pad') {
    const freqs = [146.83, 220.0, 261.63, 329.63, 440.0];
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.12 * t);
      let l = 0;
      let r = 0;
      freqs.forEach((f, idx) => {
        const pan = idx / (freqs.length - 1);
        const mod = Math.sin(2 * Math.PI * (0.09 + idx * 0.03) * t) * 0.4;
        const val = Math.sin(2 * Math.PI * (f + mod) * t) * (0.085 / (idx * 0.35 + 1));
        l += val * (1 - pan * 0.45);
        r += val * (0.55 + pan * 0.45);
      });
      const env = Math.min(1, t / 1.4) * Math.min(1, (actualDuration - t) / 1.6);
      left[i] = l * lfo * env * 1.4;
      right[i] = r * lfo * env * 1.4;
    }
  } else if (id === 'minimal-beat') {
    const bpm = 110;
    const beatSec = 60 / bpm;
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const beat = (t / beatSec) % 4;
      const sub = (t / (beatSec / 2)) % 1;
      const kickT = beat % 1;
      const kick =
        kickT < 0.22
          ? Math.sin(2 * Math.PI * (48 + 110 * Math.exp(-kickT * 36)) * kickT) *
            Math.exp(-kickT * 20) *
            0.42
          : 0;
      const clapPos = beat >= 1 && beat < 1.15 ? beat - 1 : beat >= 3 && beat < 3.15 ? beat - 3 : -1;
      const clap = clapPos >= 0 ? (rand() * 2 - 1) * Math.exp(-clapPos * 38) * 0.16 : 0;
      const tick = sub < 0.04 ? (rand() * 2 - 1) * Math.exp(-sub * 90) * 0.08 : 0;
      const bassNote = beat < 2 ? 73.42 : 65.41;
      const bass = Math.sin(2 * Math.PI * bassNote * t) * (0.14 + 0.06 * Math.sin(2 * Math.PI * 2 * t));
      const env = Math.min(1, t / 0.1) * Math.min(1, (actualDuration - t) / 0.6);
      left[i] = Math.tanh(kick + clap + tick + bass) * 0.72 * env;
      right[i] = Math.tanh(kick + clap * 0.9 + tick * 0.6 + bass) * 0.72 * env;
    }
  } else if (id === 'whoosh-hit') {
    let lp = 0;
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const norm = t / actualDuration;
      const env = Math.sin(Math.pow(norm, 0.75) * Math.PI);
      const cutoff = 0.015 + 0.26 * Math.pow(env, 1.5);
      const n = rand() * 2 - 1;
      lp += cutoff * (n - lp);
      const sub = Math.sin(2 * Math.PI * (90 - 50 * norm) * t) * env * 0.18;
      left[i] = (lp * 1.9 + sub) * env * 0.75;
      right[i] = (lp * 1.7 + sub) * env * 0.75;
    }
  } else if (id === 'shutter-click') {
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const click1 = t < 0.045 ? (rand() * 2 - 1) * Math.exp(-t * 140) * 0.55 : 0;
      const click2 = t >= 0.085 && t < 0.16 ? (rand() * 2 - 1) * Math.exp(-(t - 0.085) * 105) * 0.48 : 0;
      const body = t < 0.06 ? Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 90) * 0.22 : 0;
      left[i] = (click1 + click2 + body) * 0.9;
      right[i] = (click1 * 0.95 + click2 + body) * 0.9;
    }
  } else if (id === 'sub-drop') {
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const norm = t / actualDuration;
      const freq = 140 * Math.pow(0.24, norm);
      const env = Math.min(1, t / 0.015) * Math.exp(-t * 1.9);
      const v = Math.tanh(Math.sin(2 * Math.PI * freq * t) * 1.35) * env * 0.65;
      left[i] = v;
      right[i] = v;
    }
  } else if (id === 'pop-tick') {
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      const f = 420 + 680 * Math.exp(-t * 40);
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 28);
      const v = Math.sin(2 * Math.PI * f * t) * env * 0.42;
      left[i] = v;
      right[i] = v;
    }
  }

  synthBufferCache.set(id, buffer);
  return buffer;
}

export async function decodeLocalAudioBuffer(
  assetId: string,
  url: string
): Promise<{ buffer: AudioBuffer; waveform: number[] } | null> {
  const cached = localBufferCache.get(assetId);
  if (cached) {
    return { buffer: cached, waveform: extractWaveformPeaks(cached, 140) };
  }
  try {
    const res = await fetch(url);
    const arrayBuf = await res.arrayBuffer();
    const ctx = getSharedAudioContext();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    localBufferCache.set(assetId, decoded);
    return { buffer: decoded, waveform: extractWaveformPeaks(decoded, 140) };
  } catch {
    return null;
  }
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  let max = 0.001;
  for (let i = 0; i < bars; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(data.length, start + step);
    for (let j = start; j < end; j += Math.max(1, Math.floor(step / 16))) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  return peaks.map((p) => Math.max(0.06, Math.min(1, p / max)));
}

export function applyEqNodes(
  ctx: BaseAudioContext,
  preset: EqPresetId
): BiquadFilterNode[] {
  if (preset === 'flat') return [];
  const filter = ctx.createBiquadFilter();
  if (preset === 'voice') {
    filter.type = 'peaking';
    filter.frequency.value = 1800;
    filter.Q.value = 0.9;
    filter.gain.value = 5.5;
  } else if (preset === 'warm') {
    filter.type = 'lowshelf';
    filter.frequency.value = 240;
    filter.gain.value = 6;
  } else {
    filter.type = 'highshelf';
    filter.frequency.value = 3800;
    filter.gain.value = 5;
  }
  return [filter];
}

export function getCachedSynthBuffer(id: SynthAudioId): AudioBuffer | undefined {
  return synthBufferCache.get(id);
}

export function getCachedLocalBuffer(assetId: string): AudioBuffer | undefined {
  return localBufferCache.get(assetId);
}
