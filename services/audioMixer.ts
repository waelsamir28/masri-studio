import { BackgroundTrackId, VoiceFilterId, SfxId } from '../types';

/**
 * Generates a subtle procedural room impulse response for the Cinematic Hall reverb filter
 */
const createHallImpulse = (ctx: BaseAudioContext, seconds: number = 1.45, decay: number = 2.8): AudioBuffer => {
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = impulse.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const n = i / length;
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - n, decay);
  }
  return impulse;
};

/**
 * Connects a voice source node through the chosen broadcast FX filter + optional mastering chain
 * Works identically for both live AudioContext and OfflineAudioContext WAV export!
 */
export interface VoiceEqOptions {
  noiseClean?: boolean;
  eqBass?: number;
  eqMid?: number;
  eqTreble?: number;
}

export const connectVoiceFxChain = (
  ctx: BaseAudioContext,
  source: AudioNode,
  destination: AudioNode,
  filterId: VoiceFilterId = 'clean',
  masterEnabled: boolean = false,
  eqOpts?: VoiceEqOptions
): AudioNode => {
  let current: AudioNode = source;

  // Optional Noise Cleanup for mic/imported recordings (rumble + 50/60Hz hum + hiss)
  if (eqOpts?.noiseClean) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;
    hp.Q.value = 0.7;

    const hum50 = ctx.createBiquadFilter();
    hum50.type = 'peaking';
    hum50.frequency.value = 50;
    hum50.Q.value = 2.5;
    hum50.gain.value = -8;

    const hum60 = ctx.createBiquadFilter();
    hum60.type = 'peaking';
    hum60.frequency.value = 60;
    hum60.Q.value = 2.5;
    hum60.gain.value = -6;

    const hiss = ctx.createBiquadFilter();
    hiss.type = 'lowpass';
    hiss.frequency.value = 7800;
    hiss.Q.value = 0.7;

    current.connect(hp);
    hp.connect(hum50);
    hum50.connect(hum60);
    hum60.connect(hiss);
    current = hiss;
  }

  if (filterId === 'warm_mic') {
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 180;
    lowShelf.gain.value = 5;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 1.1;
    presence.gain.value = 3.5;

    const highCut = ctx.createBiquadFilter();
    highCut.type = 'lowpass';
    highCut.frequency.value = 11000;

    current.connect(lowShelf);
    lowShelf.connect(presence);
    presence.connect(highCut);
    current = highCut;
  } else if (filterId === 'radio') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 420;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3400;

    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1400;
    mid.Q.value = 1.5;
    mid.gain.value = 4;

    current.connect(hp);
    hp.connect(mid);
    mid.connect(lp);
    current = lp;
  } else if (filterId === 'telephone') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 520;
    hp.Q.value = 1.2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 1.4;

    current.connect(hp);
    hp.connect(lp);
    current = lp;
  } else if (filterId === 'hall') {
    const convolver = ctx.createConvolver();
    convolver.buffer = createHallImpulse(ctx, 1.3, 2.7);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.3;
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.85;
    const merger = ctx.createGain();

    current.connect(dryGain);
    dryGain.connect(merger);
    current.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(merger);
    current = merger;
  }

  // Manual 3-Band EQ (Bass / Mid / Treble, -12 to +12 dB)
  const bassVal = eqOpts?.eqBass ?? 0;
  const midVal = eqOpts?.eqMid ?? 0;
  const trebleVal = eqOpts?.eqTreble ?? 0;
  if (bassVal !== 0 || midVal !== 0 || trebleVal !== 0) {
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 200;
    lowShelf.gain.value = Math.max(-12, Math.min(12, bassVal));

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 1400;
    midPeak.Q.value = 1.0;
    midPeak.gain.value = Math.max(-12, Math.min(12, midVal));

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 4000;
    highShelf.gain.value = Math.max(-12, Math.min(12, trebleVal));

    current.connect(lowShelf);
    lowShelf.connect(midPeak);
    midPeak.connect(highShelf);
    current = highShelf;
  }

  if (masterEnabled) {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.18;

    const makeup = ctx.createGain();
    makeup.gain.value = 1.35;

    current.connect(compressor);
    compressor.connect(makeup);
    current = makeup;
  }

  current.connect(destination);
  return current;
};

/**
 * Peak-normalize an AudioBuffer in place to -1 dBFS (0.89) for crisp broadcast loudness
 */
export const normalizeAudioBuffer = (buffer: AudioBuffer, targetPeak: number = 0.89): void => {
  let max = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i]);
      if (v > max) max = v;
    }
  }
  if (max > 0.001) {
    const gain = targetPeak / max;
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.max(-1, Math.min(1, data[i] * gain));
      }
    }
  }
};

/**
 * Synthesize real studio sound effects (SFX) completely client-side via Web Audio API
 */
export const renderSfxBuffer = async (
  sfxId: SfxId,
  sampleRate: number = 24000
): Promise<AudioBuffer | null> => {
  if (sfxId === 'none') return null;

  const durations: Record<Exclude<SfxId, 'none'>, number> = {
    whoosh: 0.55,
    ding: 0.9,
    boom: 1.15,
    applause: 1.6,
    pop: 0.14,
    chime: 0.85,
  };
  const dur = durations[sfxId];
  const offline = new OfflineAudioContext(1, Math.ceil(dur * sampleRate), sampleRate);

  if (sfxId === 'whoosh') {
    const noiseBuf = offline.createBuffer(1, Math.ceil(dur * sampleRate), sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;

    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(220, 0);
    filter.frequency.exponentialRampToValueAtTime(2800, dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(300, dur);

    const g = offline.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.5, dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(offline.destination);
    src.start(0);
  } else if (sfxId === 'ding') {
    [1318.5, 2637].forEach((f, idx) => {
      const osc = offline.createOscillator();
      const g = offline.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(idx === 0 ? 0.35 : 0.12, 0);
      g.gain.exponentialRampToValueAtTime(0.001, dur);
      osc.connect(g);
      g.connect(offline.destination);
      osc.start(0);
      osc.stop(dur);
    });
  } else if (sfxId === 'boom') {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, 0);
    osc.frequency.exponentialRampToValueAtTime(34, dur * 0.85);
    g.gain.setValueAtTime(0.75, 0);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(dur);
  } else if (sfxId === 'applause') {
    const noiseBuf = offline.createBuffer(1, Math.ceil(dur * sampleRate), sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const clapEnv = Math.pow(Math.sin(t * 28) * 0.5 + 0.5, 2);
      const micro = Math.random() > 0.72 ? 1 : 0.35;
      data[i] = (Math.random() * 2 - 1) * clapEnv * micro;
    }
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    const g = offline.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.45, 0.18);
    g.gain.setValueAtTime(0.42, dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(offline.destination);
    src.start(0);
  } else if (sfxId === 'pop') {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, 0);
    osc.frequency.exponentialRampToValueAtTime(140, 0.09);
    g.gain.setValueAtTime(0.45, 0);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(dur);
  } else if (sfxId === 'chime') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = offline.createOscillator();
      const g = offline.createGain();
      const start = idx * 0.09;
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.24, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(g);
      g.connect(offline.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  return await offline.startRendering();
};

/**
 * Preview a single SFX live right in the browser
 */
export const previewSfx = async (sfxId: SfxId): Promise<void> => {
  if (sfxId === 'none') return;
  const ctx = new AudioContext();
  try {
    const buf = await renderSfxBuffer(sfxId, ctx.sampleRate);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    await new Promise((r) => setTimeout(r, Math.ceil(buf.duration * 1000) + 120));
  } finally {
    await ctx.close().catch(() => {});
  }
};

/**
 * Synthesizes an ambient background music AudioBuffer completely client-side via Web Audio API
 */
export const renderBackgroundTrackBuffer = async (
  trackId: BackgroundTrackId,
  durationSec: number,
  sampleRate: number = 24000
): Promise<AudioBuffer | null> => {
  if (trackId === 'none' || durationSec <= 0.1) return null;

  const length = Math.max(1, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineAudioContext(1, length, sampleRate);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.85, Math.min(0.45, durationSec * 0.2));
  master.gain.setValueAtTime(0.85, Math.max(0.5, durationSec - 0.6));
  master.gain.linearRampToValueAtTime(0.001, durationSec);
  master.connect(offline.destination);

  const scheduleTone = (
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoff = 1800
  ) => {
    if (start >= durationSec) return;
    const osc = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const g = offline.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, start + dur));

    osc.connect(filter);
    filter.connect(g);
    g.connect(master);

    osc.start(start);
    osc.stop(Math.min(durationSec, start + dur + 0.02));
  };

  if (trackId === 'ad_upbeat') {
    const beat = 0.5;
    const prog = [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ];
    let step = 0;
    for (let t = 0; t < durationSec; t += beat / 2) {
      const chord = prog[Math.floor(step / 8) % prog.length];
      if (step % 2 === 0) scheduleTone(chord[0] / 2, t, 0.22, 'triangle', 0.22, 420);
      const note = chord[step % chord.length] * (step % 4 === 3 ? 2 : 1);
      scheduleTone(note, t, 0.16, 'sine', 0.1, 2600);
      step++;
    }
  } else if (trackId === 'drama_pad') {
    const chords = [
      [110.0, 164.81, 220.0, 261.63],
      [87.31, 130.81, 174.61, 220.0],
      [98.0, 146.83, 196.0, 246.94],
      [110.0, 164.81, 220.0, 261.63],
    ];
    const bar = 3.2;
    let i = 0;
    for (let t = 0; t < durationSec; t += bar) {
      for (const f of chords[i % chords.length]) {
        scheduleTone(f, t, bar + 0.5, 'sawtooth', 0.055, 520);
      }
      i++;
    }
  } else if (trackId === 'comedy_pluck') {
    const scale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25];
    const pattern = [0, 2, 4, 2, 1, 3, 5, 3];
    const stepDur = 0.28;
    let idx = 0;
    for (let t = 0; t < durationSec; t += stepDur) {
      scheduleTone(scale[pattern[idx % pattern.length]], t, 0.14, 'triangle', 0.13, 1900);
      if (idx % 2 === 0) scheduleTone(196.0, t, 0.15, 'sine', 0.14, 500);
      idx++;
    }
  } else if (trackId === 'podcast_warm') {
    const chords = [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 293.66],
      [130.81, 164.81, 196.0, 246.94],
      [146.83, 185.0, 220.0, 261.63],
    ];
    const bar = 2.4;
    let i = 0;
    for (let t = 0; t < durationSec; t += bar) {
      chords[i % chords.length].forEach((f, idx) => {
        scheduleTone(f, t + idx * 0.04, bar * 0.92, 'sine', 0.085, 1100);
      });
      i++;
    }
  } else if (trackId === 'oriental_oud') {
    const hijaz = [220.0, 233.08, 277.18, 293.66, 329.63, 349.23, 415.3];
    scheduleTone(110.0, 0, durationSec, 'triangle', 0.1, 320);
    scheduleTone(164.81, 0, durationSec, 'sine', 0.06, 420);
    const pattern = [0, 2, 3, 2, 4, 3, 1, 0];
    let idx = 0;
    for (let t = 0.2; t < durationSec; t += 0.65) {
      scheduleTone(hijaz[pattern[idx % pattern.length]], t, 0.55, 'sawtooth', 0.048, 860);
      idx++;
    }
  }

  return await offline.startRendering();
};

/**
 * Helper to encode an AudioBuffer into a downloadable 16-bit PCM WAV Blob
 */
export const audioBufferToWavBlob = (abuffer: AudioBuffer): Blob => {
  const numOfChan = abuffer.numberOfChannels;
  const len = abuffer.length;
  const length = len * numOfChan * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const channels: Float32Array[] = [];
  let offset = 0;
  let pos = 0;

  const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };
  const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };

  setUint32(0x46464952);
  setUint32(length - 8);
  setUint32(0x45564157);
  setUint32(0x20746d66);
  setUint32(16);
  setUint16(1);
  setUint16(numOfChan);
  setUint32(abuffer.sampleRate);
  setUint32(abuffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2);
  setUint16(16);
  setUint32(0x61746164);
  setUint32(length - pos - 4);

  for (let i = 0; i < abuffer.numberOfChannels; i++) {
    channels.push(abuffer.getChannelData(i));
  }

  while (pos < length) {
    for (let i = 0; i < numOfChan; i++) {
      const sample = Math.max(-1, Math.min(1, channels[i][offset]));
      view.setInt16(pos, (sample < 0 ? sample * 0x8000 : sample * 0x7fff) | 0, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([buffer], { type: 'audio/wav' });
};

/**
 * Extract normalized waveform amplitude peaks & auto-trim region
 */
export const extractWaveformPeaks = async (
  audioUrl: string,
  buckets: number = 100
): Promise<{ peaks: number[]; duration: number; trimStart: number; trimEnd: number }> => {
  const ctx = new AudioContext();
  try {
    const res = await fetch(audioUrl);
    const ab = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(ab);
    const data = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / buckets));
    const peaks: number[] = [];

    for (let i = 0; i < buckets; i++) {
      let max = 0;
      const start = i * step;
      const end = Math.min(start + step, data.length);
      for (let j = start; j < end; j++) {
        const v = Math.abs(data[j]);
        if (v > max) max = v;
      }
      peaks.push(max);
    }

    const peakMax = Math.max(0.01, ...peaks);
    const { startSec, endSec } = detectNonSilentRegion(buf);

    return {
      peaks: peaks.map((p) => p / peakMax),
      duration: buf.duration,
      trimStart: startSec,
      trimEnd: endSec,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
};

export const detectNonSilentRegion = (
  buffer: AudioBuffer,
  threshold: number = 0.015
): { startSec: number; endSec: number } => {
  const data = buffer.getChannelData(0);
  const windowSize = Math.floor(buffer.sampleRate * 0.02);
  let firstActive = 0;
  let lastActive = data.length;

  for (let i = 0; i < data.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(i + windowSize, data.length);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    if (Math.sqrt(sum / Math.max(1, end - i)) > threshold) {
      firstActive = Math.max(0, i - Math.floor(buffer.sampleRate * 0.05));
      break;
    }
  }

  for (let i = data.length; i > firstActive; i -= windowSize) {
    let sum = 0;
    const start = Math.max(0, i - windowSize);
    for (let j = start; j < i; j++) sum += data[j] * data[j];
    if (Math.sqrt(sum / Math.max(1, i - start)) > threshold) {
      lastActive = Math.min(data.length, i + Math.floor(buffer.sampleRate * 0.08));
      break;
    }
  }

  return {
    startSec: Number((firstActive / buffer.sampleRate).toFixed(2)),
    endSec: Number((lastActive / buffer.sampleRate).toFixed(2)),
  };
};

/**
 * Merge multiple recording audio URLs into one seamless WAV Blob with optional silence gap
 */
export const mergeAudioUrls = async (
  urls: string[],
  gapSeconds: number = 0.4
): Promise<{ blob: Blob; url: string; duration: number }> => {
  const tempCtx = new AudioContext();
  try {
    const buffers: AudioBuffer[] = [];
    for (const url of urls) {
      const res = await fetch(url);
      const ab = await res.arrayBuffer();
      buffers.push(await tempCtx.decodeAudioData(ab));
    }

    const sampleRate = buffers[0]?.sampleRate || 24000;
    const totalDuration =
      buffers.reduce((acc, b) => acc + b.duration, 0) +
      Math.max(0, buffers.length - 1) * gapSeconds;

    const offline = new OfflineAudioContext(1, Math.ceil(totalDuration * sampleRate), sampleRate);
    let cursor = 0;

    for (const b of buffers) {
      const src = offline.createBufferSource();
      src.buffer = b;
      src.connect(offline.destination);
      src.start(cursor);
      cursor += b.duration + gapSeconds;
    }

    const rendered = await offline.startRendering();
    normalizeAudioBuffer(rendered);
    const blob = audioBufferToWavBlob(rendered);
    return { blob, url: URL.createObjectURL(blob), duration: rendered.duration };
  } finally {
    await tempCtx.close().catch(() => {});
  }
};

/**
 * Generate & download synchronized SRT or VTT subtitle file weighted by Arabic word count
 */
const formatSubTime = (sec: number, sep: ',' | '.') => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`;
};

export const exportSubtitlesFromAudio = async (
  audioUrl: string,
  rawText: string,
  format: 'srt' | 'vtt',
  baseName: string = 'MasriStudio_Subtitles'
): Promise<void> => {
  const ctx = new AudioContext();
  let duration = 5;
  try {
    const res = await fetch(audioUrl);
    const ab = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(ab);
    duration = buf.duration;
  } finally {
    await ctx.close().catch(() => {});
  }

  const clean = rawText.replace(/\([^)]{1,40}\)/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const chunkSize = 6;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
  }
  if (chunks.length === 0) chunks.push(clean || '...');

  const totalChars = chunks.reduce((a, c) => a + Math.max(1, c.length), 0);
  const sep = format === 'srt' ? ',' : '.';
  let cursor = 0;
  const lines: string[] = format === 'vtt' ? ['WEBVTT', ''] : [];

  chunks.forEach((chunk, idx) => {
    const segDur = (Math.max(1, chunk.length) / totalChars) * duration;
    const start = cursor;
    const end = idx === chunks.length - 1 ? duration : cursor + segDur;
    cursor = end;
    lines.push(String(idx + 1));
    lines.push(`${formatSubTime(start, sep)} --> ${formatSubTime(end, sep)}`);
    lines.push(chunk);
    lines.push('');
  });

  const blob = new Blob([lines.join('\n')], { type: format === 'srt' ? 'application/x-subrip;charset=utf-8' : 'text/vtt;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export interface PlayOptions {
  trimStart?: number;
  trimEnd?: number;
  bgTrack?: BackgroundTrackId;
  bgVolume?: number;
  filterId?: VoiceFilterId;
  sfxStart?: SfxId;
  sfxEnd?: SfxId;
  masterEnabled?: boolean;
  noiseClean?: boolean;
  eqBass?: number;
  eqMid?: number;
  eqTreble?: number;
  fadeIn?: number;
  fadeOut?: number;
  onProgress?: (currentSec: number, totalSec: number) => void;
  onEnded?: () => void;
}

/**
 * Voice Processor Engine
 * Supports Speed/Pitch, Trimming, Broadcast FX Filters, SFX Overlays, Mastering, Background Music, and WAV Export.
 */
export class VoiceProcessor {
  private ctx: AudioContext;
  private sourceNode: AudioBufferSourceNode | null = null;
  private bgSourceNode: AudioBufferSourceNode | null = null;
  private sfxNodes: AudioBufferSourceNode[] = [];
  private gainNode: GainNode;
  private bgGainNode: GainNode;
  private isPlaying: boolean = false;
  private progressRaf: number | null = null;
  private startedAt: number = 0;

  public analyser: AnalyserNode;

  constructor() {
    const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioContextClass();
    this.gainNode = this.ctx.createGain();
    this.bgGainNode = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();

    this.analyser.fftSize = 256;
    this.gainNode.connect(this.analyser);
    this.bgGainNode.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  public async processAndPlay(
    audioUrl: string,
    pitchFactor: number = 1.0,
    speedFactor: number = 1.0,
    onEnded?: () => void,
    extra?: PlayOptions
  ): Promise<void> {
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.stop();

    try {
      const response = await fetch(audioUrl);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);

      const combinedRate = Math.max(0.5, Math.min(2.0, speedFactor * pitchFactor));
      const trimStart = Math.max(0, Math.min(extra?.trimStart ?? 0, audioBuffer.duration - 0.05));
      const trimEnd = Math.max(trimStart + 0.05, Math.min(extra?.trimEnd ?? audioBuffer.duration, audioBuffer.duration));
      const clipDuration = trimEnd - trimStart;
      const effectiveDuration = clipDuration / combinedRate;

      this.sourceNode = this.ctx.createBufferSource();
      this.sourceNode.buffer = audioBuffer;
      this.sourceNode.playbackRate.value = combinedRate;

      // Apply Broadcast Filter + Noise Clean + 3-Band EQ + Optional Mastering Chain
      connectVoiceFxChain(
        this.ctx,
        this.sourceNode,
        this.gainNode,
        extra?.filterId || 'clean',
        extra?.masterEnabled || false,
        {
          noiseClean: extra?.noiseClean,
          eqBass: extra?.eqBass,
          eqMid: extra?.eqMid,
          eqTreble: extra?.eqTreble,
        }
      );

      // Start SFX overlay + Fade In/Out envelope
      const startTime = this.ctx.currentTime;
      const fadeIn = Math.max(0, Math.min(extra?.fadeIn ?? 0, effectiveDuration * 0.48));
      const fadeOut = Math.max(0, Math.min(extra?.fadeOut ?? 0, effectiveDuration * 0.48));
      this.gainNode.gain.cancelScheduledValues(startTime);
      if (fadeIn > 0.01) {
        this.gainNode.gain.setValueAtTime(0.001, startTime);
        this.gainNode.gain.linearRampToValueAtTime(1.0, startTime + fadeIn);
      } else {
        this.gainNode.gain.setValueAtTime(1.0, startTime);
      }
      if (fadeOut > 0.01) {
        const fadeOutStart = Math.max(startTime + fadeIn, startTime + effectiveDuration - fadeOut);
        this.gainNode.gain.setValueAtTime(1.0, fadeOutStart);
        this.gainNode.gain.linearRampToValueAtTime(0.001, startTime + effectiveDuration);
      }
      if (extra?.sfxStart && extra.sfxStart !== 'none') {
        const sfxBuf = await renderSfxBuffer(extra.sfxStart, audioBuffer.sampleRate);
        if (sfxBuf) {
          const sSrc = this.ctx.createBufferSource();
          sSrc.buffer = sfxBuf;
          const sg = this.ctx.createGain();
          sg.gain.value = 0.5;
          sSrc.connect(sg);
          sg.connect(this.analyser);
          sSrc.start(startTime);
          this.sfxNodes.push(sSrc);
        }
      }

      if (extra?.sfxEnd && extra.sfxEnd !== 'none') {
        const sfxBuf = await renderSfxBuffer(extra.sfxEnd, audioBuffer.sampleRate);
        if (sfxBuf) {
          const sSrc = this.ctx.createBufferSource();
          sSrc.buffer = sfxBuf;
          const sg = this.ctx.createGain();
          sg.gain.value = 0.5;
          sSrc.connect(sg);
          sg.connect(this.analyser);
          sSrc.start(startTime + Math.max(0.05, effectiveDuration - 0.15));
          this.sfxNodes.push(sSrc);
        }
      }

      // Background Music Bed
      const bgTrack = extra?.bgTrack || 'none';
      const bgVolume = extra?.bgVolume ?? 0.16;
      if (bgTrack !== 'none' && bgVolume > 0) {
        const bgBuffer = await renderBackgroundTrackBuffer(bgTrack, effectiveDuration + 0.35, audioBuffer.sampleRate);
        if (bgBuffer) {
          this.bgSourceNode = this.ctx.createBufferSource();
          this.bgSourceNode.buffer = bgBuffer;
          this.bgGainNode.gain.setValueAtTime(bgVolume, startTime);
          this.bgSourceNode.connect(this.bgGainNode);
          this.bgSourceNode.start(startTime);
        }
      }

      this.sourceNode.onended = () => {
        this.isPlaying = false;
        this.stopExtras();
        if (this.progressRaf) {
          cancelAnimationFrame(this.progressRaf);
          this.progressRaf = null;
        }
        if (onEnded) onEnded();
      };

      this.startedAt = startTime;
      this.sourceNode.start(startTime, trimStart, clipDuration);
      this.isPlaying = true;

      if (extra?.onProgress) {
        const tick = () => {
          if (!this.isPlaying) return;
          const elapsed = (this.ctx.currentTime - this.startedAt) * combinedRate;
          extra.onProgress?.(Math.min(trimEnd, trimStart + elapsed), audioBuffer.duration);
          this.progressRaf = requestAnimationFrame(tick);
        };
        this.progressRaf = requestAnimationFrame(tick);
      }
    } catch (e) {
      console.error('Error playing audio:', e);
      if (onEnded) onEnded();
    }
  }

  private stopExtras() {
    if (this.bgSourceNode) {
      try { this.bgSourceNode.stop(); } catch {}
      this.bgSourceNode.disconnect();
      this.bgSourceNode = null;
    }
    this.sfxNodes.forEach((n) => {
      try { n.stop(); } catch {}
      try { n.disconnect(); } catch {}
    });
    this.sfxNodes = [];
  }

  public stop() {
    if (this.progressRaf) {
      cancelAnimationFrame(this.progressRaf);
      this.progressRaf = null;
    }
    if (this.sourceNode) {
      try { this.sourceNode.stop(); } catch {}
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    this.stopExtras();
    this.isPlaying = false;
  }

  public resume() {
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  public async exportProcessedAudio(
    audioUrl: string,
    pitchFactor: number = 1.0,
    speedFactor: number = 1.0,
    trimStart?: number,
    trimEnd?: number,
    bgTrack: BackgroundTrackId = 'none',
    bgVolume: number = 0.16,
    filterId: VoiceFilterId = 'clean',
    sfxStart: SfxId = 'none',
    sfxEnd: SfxId = 'none',
    masterEnabled: boolean = false,
    noiseClean: boolean = false,
    eqBass: number = 0,
    eqMid: number = 0,
    eqTreble: number = 0,
    fadeIn: number = 0,
    fadeOut: number = 0
  ): Promise<Blob> {
    const response = await fetch(audioUrl);
    const ab = await response.arrayBuffer();
    const originalBuffer = await this.ctx.decodeAudioData(ab);

    const combinedRate = Math.max(0.5, Math.min(2.0, speedFactor * pitchFactor));
    const safeStart = Math.max(0, Math.min(trimStart ?? 0, originalBuffer.duration - 0.05));
    const safeEnd = Math.max(safeStart + 0.05, Math.min(trimEnd ?? originalBuffer.duration, originalBuffer.duration));
    const clipDuration = safeEnd - safeStart;
    const newDuration = clipDuration / combinedRate;
    const tailSec = sfxEnd !== 'none' ? 0.65 : filterId === 'hall' ? 0.7 : 0;
    const totalLen = Math.max(1, Math.ceil((newDuration + tailSec) * originalBuffer.sampleRate));

    const offlineCtx = new OfflineAudioContext(1, totalLen, originalBuffer.sampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = originalBuffer;
    source.playbackRate.value = combinedRate;

    const voiceGain = offlineCtx.createGain();
    const safeFadeIn = Math.max(0, Math.min(fadeIn, newDuration * 0.48));
    const safeFadeOut = Math.max(0, Math.min(fadeOut, newDuration * 0.48));
    if (safeFadeIn > 0.01) {
      voiceGain.gain.setValueAtTime(0.001, 0);
      voiceGain.gain.linearRampToValueAtTime(1.0, safeFadeIn);
    } else {
      voiceGain.gain.setValueAtTime(1.0, 0);
    }
    if (safeFadeOut > 0.01) {
      const fadeOutStart = Math.max(safeFadeIn, newDuration - safeFadeOut);
      voiceGain.gain.setValueAtTime(1.0, fadeOutStart);
      voiceGain.gain.linearRampToValueAtTime(0.001, newDuration);
    }
    voiceGain.connect(offlineCtx.destination);

    connectVoiceFxChain(offlineCtx, source, voiceGain, filterId, masterEnabled, {
      noiseClean,
      eqBass,
      eqMid,
      eqTreble,
    });
    source.start(0, safeStart, clipDuration);

    if (sfxStart !== 'none') {
      const sfxBuf = await renderSfxBuffer(sfxStart, originalBuffer.sampleRate);
      if (sfxBuf) {
        const sSrc = offlineCtx.createBufferSource();
        sSrc.buffer = sfxBuf;
        const sg = offlineCtx.createGain();
        sg.gain.value = 0.5;
        sSrc.connect(sg);
        sg.connect(offlineCtx.destination);
        sSrc.start(0);
      }
    }

    if (sfxEnd !== 'none') {
      const sfxBuf = await renderSfxBuffer(sfxEnd, originalBuffer.sampleRate);
      if (sfxBuf) {
        const sSrc = offlineCtx.createBufferSource();
        sSrc.buffer = sfxBuf;
        const sg = offlineCtx.createGain();
        sg.gain.value = 0.5;
        sSrc.connect(sg);
        sg.connect(offlineCtx.destination);
        sSrc.start(Math.max(0.05, newDuration - 0.12));
      }
    }

    if (bgTrack !== 'none' && bgVolume > 0) {
      const bgBuffer = await renderBackgroundTrackBuffer(bgTrack, newDuration + tailSec, originalBuffer.sampleRate);
      if (bgBuffer) {
        const bgSrc = offlineCtx.createBufferSource();
        bgSrc.buffer = bgBuffer;
        const bgGain = offlineCtx.createGain();
        bgGain.gain.setValueAtTime(bgVolume, 0);
        bgSrc.connect(bgGain);
        bgGain.connect(offlineCtx.destination);
        bgSrc.start(0);
      }
    }

    const renderedBuffer = await offlineCtx.startRendering();
    if (masterEnabled) {
      normalizeAudioBuffer(renderedBuffer, 0.91);
    }
    return audioBufferToWavBlob(renderedBuffer);
  }
}
