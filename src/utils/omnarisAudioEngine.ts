/**
 * Procedural Web Audio API sound engine for OMNARIS & OlymGate.
 * Zero external audio files — zero 404s, instant playback on user interaction.
 *
 * Acoustic signatures:
 * 1. `playOmnarisEagleArrival`: Razor-sharp, piercing Peregrine Falcon & Bald Eagle
 *    predator battle cry (2.8kHz–4.4kHz dual-formant avian syrinx screech + aggressive
 *    throat-flutter FM rasp + canyon echo double-shriek + aerodynamic wing-snap + deep
 *    chest-thumping sub-bass shockwave).
 * 2. `playOlymGateDropImpact`: High-velocity spinning turbine drop + crystalline
 *    luminous rainbow impact chord for the OlymGate welcome launch reveal.
 */

import { isWorkspaceSfxEnabled } from './focusSoundscapeEngine.ts';

let sharedAudioCtx: AudioContext | null = null;
let lastEaglePlayedAt = 0;
let userGestureUnlocked = false;
let gestureListenersBound = false;

function bindGestureUnlockListeners(): void {
  if (typeof window === 'undefined' || gestureListenersBound) return;
  gestureListenersBound = true;
  const markUnlocked = () => {
    userGestureUnlocked = true;
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', markUnlocked, { once: true, passive: true });
  window.addEventListener('touchstart', markUnlocked, { once: true, passive: true });
  window.addEventListener('keydown', markUnlocked, { once: true, passive: true });
}

if (typeof window !== 'undefined') {
  bindGestureUnlockListeners();
}

function getAudioContext(fromUserGesture = false): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (fromUserGesture) {
    userGestureUnlocked = true;
  }
  if (!userGestureUnlocked) {
    return null;
  }
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on the first pointer/key gesture so subsequent eagle cries
 * and launch impacts play cleanly without browser autoplay blocks.
 */
export function unlockOmnarisAudio(): void {
  const ctx = getAudioContext(true);
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function isOmnarisAudioReady(): boolean {
  return Boolean(userGestureUnlocked && sharedAudioCtx && sharedAudioCtx.state === 'running');
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Synthesizes a single fierce falcon/eagle syrinx screech strike with dual avian
 * formant resonance, harsh FM vocal-cord snarl, and breathy shriek hiss.
 */
function triggerPredatorShriek(
  ctx: AudioContext,
  destination: AudioNode,
  startAt: number,
  options: {
    baseFreq: number;
    peakFreq: number;
    endFreq: number;
    duration: number;
    gainLevel: number;
    pan: number;
  }
) {
  const { baseFreq, peakFreq, endFreq, duration, gainLevel, pan } = options;

  // Stereo panner for dramatic spatial presence
  const panner =
    typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.setValueAtTime(pan, startAt);
    panner.connect(destination);
  }
  const out = panner ?? destination;

  // Main shriek envelope — razor-sharp 14ms attack, fierce sustain, taut screech decay
  const shriekGain = ctx.createGain();
  shriekGain.gain.setValueAtTime(0.0001, startAt);
  shriekGain.gain.exponentialRampToValueAtTime(gainLevel, startAt + 0.014);
  shriekGain.gain.setValueAtTime(gainLevel * 0.92, startAt + duration * 0.34);
  shriekGain.gain.exponentialRampToValueAtTime(gainLevel * 0.52, startAt + duration * 0.72);
  shriekGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  // Subtle aggressive waveshaper saturation for piercing metallic predator bite
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) {
    const x = (i * 2) / 256 - 1;
    curve[i] = ((3 + 18) * x * 20 * (Math.PI / 180)) / (Math.PI + 18 * Math.abs(x));
  }
  shaper.curve = curve;
  shaper.oversample = '2x';

  // Dual avian vocal tract formant resonators (Peregrine Falcon / Red-Tailed Hawk peaks)
  const formantPrimary = ctx.createBiquadFilter();
  formantPrimary.type = 'bandpass';
  formantPrimary.frequency.setValueAtTime(peakFreq * 0.92, startAt);
  formantPrimary.frequency.exponentialRampToValueAtTime(endFreq * 1.15, startAt + duration);
  formantPrimary.Q.setValueAtTime(6.8, startAt);

  const formantHigh = ctx.createBiquadFilter();
  formantHigh.type = 'bandpass';
  formantHigh.frequency.setValueAtTime(Math.min(5400, peakFreq * 1.48), startAt);
  formantHigh.frequency.exponentialRampToValueAtTime(Math.max(2200, endFreq * 1.4), startAt + duration);
  formantHigh.Q.setValueAtTime(5.2, startAt);

  // Carrier 1: Piercing sawtooth syrinx fundamental
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(baseFreq, startAt);
  osc1.frequency.exponentialRampToValueAtTime(peakFreq, startAt + duration * 0.16);
  osc1.frequency.exponentialRampToValueAtTime(peakFreq * 0.88, startAt + duration * 0.44);
  osc1.frequency.exponentialRampToValueAtTime(endFreq, startAt + duration);

  // Carrier 2: Detuned razor harmonic overtone (gives fierce harsh predator edge)
  const osc2 = ctx.createOscillator();
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(baseFreq * 1.503, startAt);
  osc2.frequency.exponentialRampToValueAtTime(peakFreq * 1.498, startAt + duration * 0.16);
  osc2.frequency.exponentialRampToValueAtTime(endFreq * 1.51, startAt + duration);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.32, startAt);

  // Fierce FM syrinx rasp / predator throat snarl (76Hz rapid vibrato-rasp)
  const fmLfo = ctx.createOscillator();
  fmLfo.type = 'sawtooth';
  fmLfo.frequency.setValueAtTime(78, startAt);
  fmLfo.frequency.linearRampToValueAtTime(54, startAt + duration);

  const fmDepth = ctx.createGain();
  fmDepth.gain.setValueAtTime(210, startAt);
  fmDepth.gain.exponentialRampToValueAtTime(85, startAt + duration);

  fmLfo.connect(fmDepth);
  fmDepth.connect(osc1.frequency);
  fmDepth.connect(osc2.frequency);

  // Secondary rapid scream flutter (AM modulation at 44Hz)
  const amLfo = ctx.createOscillator();
  amLfo.type = 'sine';
  amLfo.frequency.setValueAtTime(44, startAt);
  const amDepth = ctx.createGain();
  amDepth.gain.setValueAtTime(gainLevel * 0.24, startAt);
  amLfo.connect(amDepth);
  amDepth.connect(shriekGain.gain);

  // Breathy high-velocity air shriek noise burst
  const shriekNoise = ctx.createBufferSource();
  shriekNoise.buffer = createNoiseBuffer(ctx, duration + 0.05);
  const noiseHp = ctx.createBiquadFilter();
  noiseHp.type = 'bandpass';
  noiseHp.frequency.setValueAtTime(3600, startAt);
  noiseHp.Q.setValueAtTime(3.2, startAt);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, startAt);
  noiseGain.gain.exponentialRampToValueAtTime(gainLevel * 0.42, startAt + 0.018);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration * 0.85);

  shriekNoise.connect(noiseHp);
  noiseHp.connect(noiseGain);
  noiseGain.connect(out);

  // Wire carriers -> waveshaper -> dual formants -> gain -> out
  osc1.connect(shaper);
  osc2.connect(osc2Gain);
  osc2Gain.connect(shaper);
  shaper.connect(formantPrimary);
  shaper.connect(formantHigh);
  formantPrimary.connect(shriekGain);
  formantHigh.connect(shriekGain);
  shriekGain.connect(out);

  osc1.start(startAt);
  osc2.start(startAt);
  fmLfo.start(startAt);
  amLfo.start(startAt);
  shriekNoise.start(startAt);

  const stopAt = startAt + duration + 0.04;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  fmLfo.stop(stopAt);
  amLfo.stop(stopAt);
  shriekNoise.stop(stopAt);
}

/**
 * Synthesizes a deep, commanding Golden Eagle chest resonance + baritone vocal growl
 * and heavy aerodynamic wing-beat thuds to anchor the piercing falcon shriek.
 */
function triggerDeepEagleChestRoar(
  ctx: AudioContext,
  destination: AudioNode,
  startAt: number
) {
  // 1) Deep Golden Eagle chest rumble (175Hz -> 88Hz)
  const chestOsc = ctx.createOscillator();
  chestOsc.type = 'sawtooth';
  chestOsc.frequency.setValueAtTime(178, startAt);
  chestOsc.frequency.exponentialRampToValueAtTime(118, startAt + 0.24);
  chestOsc.frequency.exponentialRampToValueAtTime(86, startAt + 0.78);

  const chestFilter = ctx.createBiquadFilter();
  chestFilter.type = 'bandpass';
  chestFilter.frequency.setValueAtTime(340, startAt);
  chestFilter.frequency.exponentialRampToValueAtTime(175, startAt + 0.78);
  chestFilter.Q.setValueAtTime(2.8, startAt);

  const chestGain = ctx.createGain();
  chestGain.gain.setValueAtTime(0.0001, startAt);
  chestGain.gain.exponentialRampToValueAtTime(0.36, startAt + 0.035);
  chestGain.gain.exponentialRampToValueAtTime(0.24, startAt + 0.42);
  chestGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.84);

  // Low guttural raptor flutter (32Hz modulation)
  const chestLfo = ctx.createOscillator();
  chestLfo.type = 'sine';
  chestLfo.frequency.setValueAtTime(32, startAt);
  const chestLfoDepth = ctx.createGain();
  chestLfoDepth.gain.setValueAtTime(24, startAt);
  chestLfo.connect(chestLfoDepth);
  chestLfoDepth.connect(chestOsc.frequency);

  chestOsc.connect(chestFilter);
  chestFilter.connect(chestGain);
  chestGain.connect(destination);

  chestOsc.start(startAt);
  chestLfo.start(startAt);
  chestOsc.stop(startAt + 0.88);
  chestLfo.stop(startAt + 0.88);

  // 2) Baritone Golden Eagle mid-syrinx body (640Hz -> 310Hz)
  const midOsc = ctx.createOscillator();
  midOsc.type = 'sawtooth';
  midOsc.frequency.setValueAtTime(640, startAt + 0.02);
  midOsc.frequency.exponentialRampToValueAtTime(790, startAt + 0.14);
  midOsc.frequency.exponentialRampToValueAtTime(310, startAt + 0.68);

  const midBand = ctx.createBiquadFilter();
  midBand.type = 'bandpass';
  midBand.frequency.setValueAtTime(780, startAt + 0.02);
  midBand.frequency.exponentialRampToValueAtTime(420, startAt + 0.68);
  midBand.Q.setValueAtTime(3.6, startAt + 0.02);

  const midGain = ctx.createGain();
  midGain.gain.setValueAtTime(0.0001, startAt + 0.02);
  midGain.gain.exponentialRampToValueAtTime(0.28, startAt + 0.06);
  midGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.72);

  midOsc.connect(midBand);
  midBand.connect(midGain);
  midGain.connect(destination);
  midOsc.start(startAt + 0.02);
  midOsc.stop(startAt + 0.75);

  // 3) Double Thunderous Wing-Beat Impacts (t+0.02s and t+0.30s)
  [0.02, 0.3].forEach((offset, idx) => {
    const wt = startAt + offset;
    const thudOsc = ctx.createOscillator();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(idx === 0 ? 114 : 96, wt);
    thudOsc.frequency.exponentialRampToValueAtTime(30, wt + 0.34);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, wt);
    thudGain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.52 : 0.36, wt + 0.022);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, wt + 0.42);

    thudOsc.connect(thudGain);
    thudGain.connect(destination);
    thudOsc.start(wt);
    thudOsc.stop(wt + 0.45);

    // Heavy feathered wind-slam burst
    const flapNoise = ctx.createBufferSource();
    flapNoise.buffer = createNoiseBuffer(ctx, 0.28);
    const flapLp = ctx.createBiquadFilter();
    flapLp.type = 'lowpass';
    flapLp.frequency.setValueAtTime(420, wt);
    flapLp.frequency.exponentialRampToValueAtTime(110, wt + 0.24);
    const flapGain = ctx.createGain();
    flapGain.gain.setValueAtTime(0.0001, wt);
    flapGain.gain.exponentialRampToValueAtTime(0.32, wt + 0.028);
    flapGain.gain.exponentialRampToValueAtTime(0.0001, wt + 0.26);

    flapNoise.connect(flapLp);
    flapLp.connect(flapGain);
    flapGain.connect(destination);
    flapNoise.start(wt);
    flapNoise.stop(wt + 0.28);
  });
}

/**
 * Plays a deep, powerful, commanding Golden Eagle & Peregrine Falcon battle cry:
 * heavy chest resonance + thunderous wing-beat impacts + razor-sharp dual-formant
 * falcon screech + canyon echo strike.
 */
export function playOmnarisEagleArrival(options?: { force?: boolean; volume?: number }): boolean {
  if (!isWorkspaceSfxEnabled()) {
    return false;
  }
  const nowMs = Date.now();
  if (!options?.force && nowMs - lastEaglePlayedAt < 1400) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;
  lastEaglePlayedAt = nowMs;

  const t = ctx.currentTime + 0.015;
  const masterVol = Math.min(1, Math.max(0.15, options?.volume ?? 0.96));

  const master = ctx.createGain();
  master.gain.setValueAtTime(masterVol, t);

  // Punchy master compressor keeps both deep bass roar and razor screech fierce & clean
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, t);
  comp.knee.setValueAtTime(10, t);
  comp.ratio.setValueAtTime(7, t);
  comp.attack.setValueAtTime(0.002, t);
  comp.release.setValueAtTime(0.16, t);

  master.connect(comp);
  comp.connect(ctx.destination);

  // 1. Deep Golden Eagle chest roar + baritone body + heavy double wing-beat thuds
  triggerDeepEagleChestRoar(ctx, master, t);

  // 2. Sharp aerodynamic falcon dive / wing-slice whoosh
  const whooshSrc = ctx.createBufferSource();
  whooshSrc.buffer = createNoiseBuffer(ctx, 1.0);
  const whooshFilter = ctx.createBiquadFilter();
  whooshFilter.type = 'bandpass';
  whooshFilter.frequency.setValueAtTime(280, t);
  whooshFilter.frequency.exponentialRampToValueAtTime(2850, t + 0.24);
  whooshFilter.frequency.exponentialRampToValueAtTime(420, t + 0.88);
  whooshFilter.Q.setValueAtTime(2.4, t);

  const whooshGain = ctx.createGain();
  whooshGain.gain.setValueAtTime(0.0001, t);
  whooshGain.gain.exponentialRampToValueAtTime(0.32, t + 0.16);
  whooshGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.94);

  whooshSrc.connect(whooshFilter);
  whooshFilter.connect(whooshGain);
  whooshGain.connect(master);
  whooshSrc.start(t);
  whooshSrc.stop(t + 0.98);

  // 3. Primary Deep-Anchored Eagle / Falcon Battle Cry (commanding center-right)
  triggerPredatorShriek(ctx, master, t + 0.04, {
    baseFreq: 2240,
    peakFreq: 3860,
    endFreq: 1480,
    duration: 0.64,
    gainLevel: 0.46,
    pan: 0.08,
  });

  // 4. Secondary Talon Strike Falcon Cry (piercing left-panned strike)
  triggerPredatorShriek(ctx, master, t + 0.48, {
    baseFreq: 2680,
    peakFreq: 4160,
    endFreq: 1840,
    duration: 0.48,
    gainLevel: 0.28,
    pan: -0.34,
  });

  // 5. Deep Canyon Reverb Tail (atmospheric distant echo)
  triggerPredatorShriek(ctx, master, t + 0.82, {
    baseFreq: 2320,
    peakFreq: 3480,
    endFreq: 1580,
    duration: 0.38,
    gainLevel: 0.13,
    pan: 0.36,
  });

  return true;
}

/**
 * Plays a crisp, exhilarating spinning-drop & volumetric light-burst impact sound
 * when the OlymGate logo falls rapidly from top to bottom on app opening.
 */
export function playOlymGateDropImpact(volume = 0.78): boolean {
  if (!isWorkspaceSfxEnabled()) {
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;

  const t = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.min(1, Math.max(0.1, volume)), t);
  master.connect(ctx.destination);

  // Rapid spinning turbine drop sweep
  const spinOsc = ctx.createOscillator();
  spinOsc.type = 'triangle';
  spinOsc.frequency.setValueAtTime(1180, t);
  spinOsc.frequency.exponentialRampToValueAtTime(160, t + 0.56);

  const spinGain = ctx.createGain();
  spinGain.gain.setValueAtTime(0.0001, t);
  spinGain.gain.exponentialRampToValueAtTime(0.18, t + 0.12);
  spinGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);

  spinOsc.connect(spinGain);
  spinGain.connect(master);
  spinOsc.start(t);
  spinOsc.stop(t + 0.62);

  // Impact sub-boom at landing (t + 0.56s)
  const boom = ctx.createOscillator();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(120, t + 0.54);
  boom.frequency.exponentialRampToValueAtTime(36, t + 1.05);

  const boomGain = ctx.createGain();
  boomGain.gain.setValueAtTime(0.0001, t + 0.54);
  boomGain.gain.exponentialRampToValueAtTime(0.42, t + 0.57);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);

  boom.connect(boomGain);
  boomGain.connect(master);
  boom.start(t + 0.54);
  boom.stop(t + 1.18);

  // Luminous crystalline open-portal shimmer chord at impact
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t + 0.56 + i * 0.025);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.56 + i * 0.025);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.62 + i * 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.38);
    osc.connect(g);
    g.connect(master);
    osc.start(t + 0.56 + i * 0.025);
    osc.stop(t + 1.42);
  });

  return true;
}

let lastBirdsGatheredAt = 0;

/**
 * Plays the signature OMNARIS Birds Gathered sound:
 * - Layered stereo feathered wing-beats sweeping inward from left and right
 * - Harmonic avian gathering calls panning into center
 * - Crisp convergence wing-snap + unified Omnaris eagle call & luminous fusion chord
 */
export function playOmnarisBirdsGatheredSound(options?: {
  force?: boolean;
  volume?: number;
  fromGesture?: boolean;
}): boolean {
  if (!options?.force && !isWorkspaceSfxEnabled()) {
    return false;
  }
  const nowMs = Date.now();
  if (!options?.force && nowMs - lastBirdsGatheredAt < 900) {
    return false;
  }

  const ctx = getAudioContext(Boolean(options?.fromGesture));
  if (!ctx) return false;
  lastBirdsGatheredAt = nowMs;

  const t = ctx.currentTime + 0.012;
  const masterVol = Math.min(1, Math.max(0.15, options?.volume ?? 0.88));

  const master = ctx.createGain();
  master.gain.setValueAtTime(masterVol, t);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, t);
  comp.knee.setValueAtTime(12, t);
  comp.ratio.setValueAtTime(5, t);
  comp.attack.setValueAtTime(0.003, t);
  comp.release.setValueAtTime(0.18, t);

  master.connect(comp);
  comp.connect(ctx.destination);

  // 1. Staggered stereo flock wing-beats sweeping inward from left & right toward center
  const flockBeats = [
    { offset: 0.0, panStart: -0.88, panEnd: -0.22, freq: 540, gain: 0.24 },
    { offset: 0.055, panStart: 0.88, panEnd: 0.22, freq: 620, gain: 0.24 },
    { offset: 0.125, panStart: -0.68, panEnd: -0.08, freq: 780, gain: 0.27 },
    { offset: 0.185, panStart: 0.68, panEnd: 0.08, freq: 860, gain: 0.27 },
    { offset: 0.26, panStart: -0.35, panEnd: 0.0, freq: 1120, gain: 0.3 },
    { offset: 0.31, panStart: 0.35, panEnd: 0.0, freq: 1240, gain: 0.3 },
  ];

  flockBeats.forEach((beat) => {
    const start = t + beat.offset;
    const flapSrc = ctx.createBufferSource();
    flapSrc.buffer = createNoiseBuffer(ctx, 0.22);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(beat.freq * 0.65, start);
    bp.frequency.exponentialRampToValueAtTime(beat.freq * 1.65, start + 0.14);
    bp.Q.setValueAtTime(1.8, start);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(beat.gain, start + 0.032);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);

    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(beat.panStart, start);
      panner.pan.linearRampToValueAtTime(beat.panEnd, start + 0.19);
      flapSrc.connect(bp);
      bp.connect(g);
      g.connect(panner);
      panner.connect(master);
    } else {
      flapSrc.connect(bp);
      bp.connect(g);
      g.connect(master);
    }

    flapSrc.start(start);
    flapSrc.stop(start + 0.22);
  });

  // 2. Three brief avian gathering calls converging left -> right -> center
  const gatheringCalls = [
    { offset: 0.07, pan: -0.62, base: 1960, peak: 2980, end: 2150, dur: 0.22, gain: 0.16 },
    { offset: 0.17, pan: 0.62, base: 2180, peak: 3340, end: 2420, dur: 0.22, gain: 0.17 },
    { offset: 0.34, pan: 0.0, base: 2380, peak: 3920, end: 1720, dur: 0.44, gain: 0.34 },
  ];
  gatheringCalls.forEach((call) => {
    triggerPredatorShriek(ctx, master, t + call.offset, {
      baseFreq: call.base,
      peakFreq: call.peak,
      endFreq: call.end,
      duration: call.dur,
      gainLevel: call.gain,
      pan: call.pan,
    });
  });

  // 3. Center fusion pulse (sub-warmth + crystalline convergence chord at t+0.36s)
  const fusionAt = t + 0.36;
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(118, fusionAt);
  sub.frequency.exponentialRampToValueAtTime(44, fusionAt + 0.36);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, fusionAt);
  subGain.gain.exponentialRampToValueAtTime(0.32, fusionAt + 0.025);
  subGain.gain.exponentialRampToValueAtTime(0.0001, fusionAt + 0.42);
  sub.connect(subGain);
  subGain.connect(master);
  sub.start(fusionAt);
  sub.stop(fusionAt + 0.45);

  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const start = fusionAt + i * 0.022;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.068, start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.56);
    osc.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + 0.6);
  });

  return true;
}
