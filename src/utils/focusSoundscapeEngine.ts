/**
 * Procedural Web Audio synthesizer for OlymGate Ambient Study Soundscapes
 * and workspace Focus Sound Effects (SFX).
 *
 * 100% browser-native Web Audio API — zero external MP3 dependencies,
 * works seamlessly offline, smooth click-free fade-in/fade-out envelopes.
 */

import {
  FOCUS_AUDIO_STORAGE_KEY,
  clampVolume,
  parseFocusAudioPrefs,
  type FocusSoundscapeId,
} from './focusSoundscapeRules.ts';

export type FocusSfxKind = 'toggle' | 'send' | 'session-start' | 'complete';

interface ActiveSoundscapeGraph {
  id: FocusSoundscapeId;
  masterGain: GainNode;
  cleanup: () => void;
}

let focusAudioCtx: AudioContext | null = null;
let activeGraph: ActiveSoundscapeGraph | null = null;
let cachedSfxEnabled: boolean | null = null;

function getFocusAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!focusAudioCtx) {
    try {
      focusAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (focusAudioCtx.state === 'suspended') {
    focusAudioCtx.resume().catch(() => {});
  }
  return focusAudioCtx;
}

/**
 * Reads whether workspace Sound Effects are enabled.
 * Synchronized with `olymgate_focus_audio_v1` so all audio modules respect mute.
 */
export function isWorkspaceSfxEnabled(): boolean {
  if (cachedSfxEnabled !== null) return cachedSfxEnabled;
  if (typeof window === 'undefined') return true;
  try {
    const prefs = parseFocusAudioPrefs(localStorage.getItem(FOCUS_AUDIO_STORAGE_KEY));
    cachedSfxEnabled = prefs.sfxEnabled;
    return prefs.sfxEnabled;
  } catch {
    return true;
  }
}

export function setWorkspaceSfxEnabledCache(enabled: boolean): void {
  cachedSfxEnabled = Boolean(enabled);
}

/**
 * Creates a seamless looping stereo colored-noise buffer (pink or brown).
 */
function createLoopingNoiseBuffer(
  ctx: AudioContext,
  color: 'pink' | 'brown',
  durationSec = 6
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const out = buffer.getChannelData(ch);
    if (color === 'pink') {
      // Paul Kellet's refined pink-noise filter
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
    } else {
      // Warm Brownian noise with gentle DC leak
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        out[i] = lastOut * 0.42;
      }
    }

    // Crossfade the final 120ms back into the beginning so looping is completely seamless
    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.12), Math.floor(length / 4));
    for (let i = 0; i < fadeSamples; i += 1) {
      const t = i / fadeSamples;
      out[length - fadeSamples + i] =
        out[length - fadeSamples + i] * (1 - t) + out[i] * t;
    }
  }

  return buffer;
}

function buildSoundscapeNodes(
  ctx: AudioContext,
  id: FocusSoundscapeId,
  masterGain: GainNode
): () => void {
  const stoppables: Array<{ stop: () => void }> = [];
  const nodes: AudioNode[] = [];
  const trackNode = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  const trackSource = <T extends AudioScheduledSourceNode>(src: T): T => {
    stoppables.push(src);
    nodes.push(src);
    return src;
  };

  const now = ctx.currentTime;

  if (id === 'rain') {
    const rainBed = trackSource(ctx.createBufferSource());
    rainBed.buffer = createLoopingNoiseBuffer(ctx, 'pink', 6);
    rainBed.loop = true;

    const band = trackNode(ctx.createBiquadFilter());
    band.type = 'lowpass';
    band.frequency.setValueAtTime(1750, now);
    band.Q.setValueAtTime(0.6, now);

    // Gentle cloud swell modulation
    const swellLfo = trackSource(ctx.createOscillator());
    swellLfo.type = 'sine';
    swellLfo.frequency.setValueAtTime(0.11, now);
    const swellDepth = trackNode(ctx.createGain());
    swellDepth.gain.setValueAtTime(340, now);
    swellLfo.connect(swellDepth);
    swellDepth.connect(band.frequency);

    // Soft distant rainfall air shimmer
    const mist = trackSource(ctx.createBufferSource());
    mist.buffer = createLoopingNoiseBuffer(ctx, 'pink', 5);
    mist.loop = true;
    const mistHp = trackNode(ctx.createBiquadFilter());
    mistHp.type = 'bandpass';
    mistHp.frequency.setValueAtTime(3600, now);
    mistHp.Q.setValueAtTime(1.1, now);
    const mistGain = trackNode(ctx.createGain());
    mistGain.gain.setValueAtTime(0.16, now);

    rainBed.connect(band);
    band.connect(masterGain);

    mist.connect(mistHp);
    mistHp.connect(mistGain);
    mistGain.connect(masterGain);

    rainBed.start(now);
    mist.start(now);
    swellLfo.start(now);
  } else if (id === 'brown-noise') {
    const brown = trackSource(ctx.createBufferSource());
    brown.buffer = createLoopingNoiseBuffer(ctx, 'brown', 6);
    brown.loop = true;

    const lp = trackNode(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.Q.setValueAtTime(0.7, now);

    const warmth = trackNode(ctx.createBiquadFilter());
    warmth.type = 'lowshelf';
    warmth.frequency.setValueAtTime(140, now);
    warmth.gain.setValueAtTime(4.5, now);

    brown.connect(lp);
    lp.connect(warmth);
    warmth.connect(masterGain);
    brown.start(now);
  } else if (id === 'cafe') {
    // Warm muffled library/cafe room air + subtle low chatter contour + soft room warmth
    const room = trackSource(ctx.createBufferSource());
    room.buffer = createLoopingNoiseBuffer(ctx, 'brown', 6);
    room.loop = true;

    const roomFilter = trackNode(ctx.createBiquadFilter());
    roomFilter.type = 'bandpass';
    roomFilter.frequency.setValueAtTime(520, now);
    roomFilter.Q.setValueAtTime(0.9, now);

    const murmurLfo = trackSource(ctx.createOscillator());
    murmurLfo.type = 'sine';
    murmurLfo.frequency.setValueAtTime(0.27, now);
    const murmurDepth = trackNode(ctx.createGain());
    murmurDepth.gain.setValueAtTime(110, now);
    murmurLfo.connect(murmurDepth);
    murmurDepth.connect(roomFilter.frequency);

    const softAir = trackSource(ctx.createBufferSource());
    softAir.buffer = createLoopingNoiseBuffer(ctx, 'pink', 5);
    softAir.loop = true;
    const airLp = trackNode(ctx.createBiquadFilter());
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(1100, now);
    const airGain = trackNode(ctx.createGain());
    airGain.gain.setValueAtTime(0.32, now);

    // Subtle warm acoustic resonance (soft café chord floor)
    [130.81, 196.0, 246.94].forEach((freq) => {
      const osc = trackSource(ctx.createOscillator());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = trackNode(ctx.createGain());
      g.gain.setValueAtTime(0.018, now);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
    });

    room.connect(roomFilter);
    roomFilter.connect(masterGain);
    softAir.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(masterGain);

    room.start(now);
    softAir.start(now);
    murmurLfo.start(now);
  } else if (id === 'lofi-drone') {
    // Lush, calm Cmaj9 harmonic study pad with gentle breathing filter
    const padFilter = trackNode(ctx.createBiquadFilter());
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(680, now);
    padFilter.Q.setValueAtTime(0.8, now);

    const breathLfo = trackSource(ctx.createOscillator());
    breathLfo.type = 'sine';
    breathLfo.frequency.setValueAtTime(0.085, now);
    const breathDepth = trackNode(ctx.createGain());
    breathDepth.gain.setValueAtTime(220, now);
    breathLfo.connect(breathDepth);
    breathDepth.connect(padFilter.frequency);

    const chord = [130.81, 164.81, 196.0, 246.94, 293.66];
    chord.forEach((freq, idx) => {
      const osc = trackSource(ctx.createOscillator());
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const g = trackNode(ctx.createGain());
      g.gain.setValueAtTime(0.075, now);
      osc.connect(g);
      g.connect(padFilter);
      osc.start(now);
    });

    // Vinyl-soft air layer
    const vinyl = trackSource(ctx.createBufferSource());
    vinyl.buffer = createLoopingNoiseBuffer(ctx, 'pink', 5);
    vinyl.loop = true;
    const vinylLp = trackNode(ctx.createBiquadFilter());
    vinylLp.type = 'lowpass';
    vinylLp.frequency.setValueAtTime(1250, now);
    const vinylGain = trackNode(ctx.createGain());
    vinylGain.gain.setValueAtTime(0.11, now);
    vinyl.connect(vinylLp);
    vinylLp.connect(vinylGain);
    vinylGain.connect(masterGain);

    padFilter.connect(masterGain);
    breathLfo.start(now);
    vinyl.start(now);
  } else if (id === 'binaural-focus') {
    // Gentle 40Hz Gamma focus beat (200Hz L / 240Hz R) layered with soft pink air
    const leftOsc = trackSource(ctx.createOscillator());
    leftOsc.type = 'sine';
    leftOsc.frequency.setValueAtTime(200, now);

    const rightOsc = trackSource(ctx.createOscillator());
    rightOsc.type = 'sine';
    rightOsc.frequency.setValueAtTime(240, now);

    const toneGain = trackNode(ctx.createGain());
    toneGain.gain.setValueAtTime(0.11, now);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = trackNode(ctx.createStereoPanner());
      panL.pan.setValueAtTime(-0.85, now);
      const panR = trackNode(ctx.createStereoPanner());
      panR.pan.setValueAtTime(0.85, now);
      leftOsc.connect(panL);
      rightOsc.connect(panR);
      panL.connect(toneGain);
      panR.connect(toneGain);
    } else {
      leftOsc.connect(toneGain);
      rightOsc.connect(toneGain);
    }
    toneGain.connect(masterGain);

    const air = trackSource(ctx.createBufferSource());
    air.buffer = createLoopingNoiseBuffer(ctx, 'pink', 6);
    air.loop = true;
    const airLp = trackNode(ctx.createBiquadFilter());
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(920, now);
    const airGain = trackNode(ctx.createGain());
    airGain.gain.setValueAtTime(0.45, now);
    air.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(masterGain);

    leftOsc.start(now);
    rightOsc.start(now);
    air.start(now);
  } else {
    // forest-night: whispering pine breeze with slow sweeping bandpass
    const wind = trackSource(ctx.createBufferSource());
    wind.buffer = createLoopingNoiseBuffer(ctx, 'pink', 6);
    wind.loop = true;

    const windBp = trackNode(ctx.createBiquadFilter());
    windBp.type = 'bandpass';
    windBp.frequency.setValueAtTime(580, now);
    windBp.Q.setValueAtTime(1.8, now);

    const gustLfo = trackSource(ctx.createOscillator());
    gustLfo.type = 'sine';
    gustLfo.frequency.setValueAtTime(0.09, now);
    const gustDepth = trackNode(ctx.createGain());
    gustDepth.gain.setValueAtTime(260, now);
    gustLfo.connect(gustDepth);
    gustDepth.connect(windBp.frequency);

    const subBed = trackSource(ctx.createBufferSource());
    subBed.buffer = createLoopingNoiseBuffer(ctx, 'brown', 6);
    subBed.loop = true;
    const subLp = trackNode(ctx.createBiquadFilter());
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(240, now);
    const subGain = trackNode(ctx.createGain());
    subGain.gain.setValueAtTime(0.45, now);

    wind.connect(windBp);
    windBp.connect(masterGain);
    subBed.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(masterGain);

    wind.start(now);
    subBed.start(now);
    gustLfo.start(now);
  }

  return () => {
    for (const src of stoppables) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
  };
}

export function stopStudySoundscape(fadeMs = 260): void {
  const current = activeGraph;
  activeGraph = null;
  if (!current) return;

  const ctx = focusAudioCtx;
  if (ctx) {
    const now = ctx.currentTime;
    try {
      current.masterGain.gain.cancelScheduledValues(now);
      current.masterGain.gain.setValueAtTime(
        Math.max(0.0001, current.masterGain.gain.value),
        now
      );
      current.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeMs / 1000);
    } catch {
      // ignore scheduling error
    }
    window.setTimeout(() => {
      current.cleanup();
      try {
        current.masterGain.disconnect();
      } catch {
        // ignore
      }
    }, fadeMs + 40);
  } else {
    current.cleanup();
  }
}

export function startStudySoundscape(id: FocusSoundscapeId, volume: number): boolean {
  const ctx = getFocusAudioContext();
  if (!ctx) return false;

  const clamped = clampVolume(volume);
  if (activeGraph && activeGraph.id === id) {
    setStudySoundscapeVolume(clamped);
    return true;
  }

  if (activeGraph) {
    stopStudySoundscape(180);
  }

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, clamped * 0.72), now + 0.35);
  masterGain.connect(ctx.destination);

  const cleanup = buildSoundscapeNodes(ctx, id, masterGain);
  activeGraph = { id, masterGain, cleanup };
  return true;
}

export function setStudySoundscapeVolume(volume: number): void {
  if (!activeGraph || !focusAudioCtx) return;
  const clamped = clampVolume(volume);
  const now = focusAudioCtx.currentTime;
  try {
    activeGraph.masterGain.gain.cancelScheduledValues(now);
    activeGraph.masterGain.gain.setTargetAtTime(Math.max(0.0001, clamped * 0.72), now, 0.06);
  } catch {
    // ignore
  }
}

export function isStudySoundscapePlaying(): boolean {
  return activeGraph !== null;
}

/**
 * Plays subtle, calming focus-session UI sound effects when SFX are enabled.
 */
export function playFocusSfx(kind: FocusSfxKind, options?: { force?: boolean }): boolean {
  if (!options?.force && !isWorkspaceSfxEnabled()) {
    return false;
  }
  const ctx = getFocusAudioContext();
  if (!ctx) return false;

  const now = ctx.currentTime + 0.008;

  if (kind === 'toggle') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
    return true;
  }

  if (kind === 'send') {
    [440, 659.25].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
    return true;
  }

  if (kind === 'session-start') {
    [392.0, 523.25].forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
    return true;
  }

  // 'complete': warm harmonic bell chord when focus timer finishes
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    const t = now + idx * 0.075;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.085, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.76);
  });
  return true;
}
