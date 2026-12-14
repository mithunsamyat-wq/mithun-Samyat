import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VoicePlaybackController,
  clampSpeechRate,
  cleanSpeechText,
  computeClientRetryDelayMs,
  computeGaplessPcmStartTime,
  createInitialVoiceState,
  encodePcm24kToWavBase64,
  evaluateVoiceConsistency,
  isRequestActive,
  parseRetryAfterHeaderMs,
  splitSpeechIntoChunks,
  transitionVoiceState,
} from './voiceStateMachine.ts';

test('voice state machine follows IDLE -> GENERATING -> PLAYING -> PAUSED -> PLAYING -> COMPLETED', () => {
  let state = createInitialVoiceState('Kore');
  assert.equal(state.phase, 'IDLE');

  state = transitionVoiceState(state, {
    type: 'START',
    turnId: 'turn-1',
    text: 'First sentence. Second sentence.',
    chunks: ['First sentence.', 'Second sentence.'],
    rate: 1.25,
  });
  assert.equal(state.phase, 'GENERATING');
  assert.equal(state.requestId, 1);
  assert.equal(state.rate, 1.25);
  assert.equal(state.diagnostics.totalChunks, 2);

  state = transitionVoiceState(state, { type: 'CHUNK_READY', requestId: 1, chunkIndex: 0 });
  assert.equal(state.phase, 'PLAYING');
  assert.equal(state.currentChunkIndex, 0);

  state = transitionVoiceState(state, {
    type: 'CHUNK_COMPLETED',
    requestId: 1,
    chunkIndex: 0,
    spokenChars: 'First sentence.'.length,
  });
  state = transitionVoiceState(state, {
    type: 'CHUNK_COMPLETED',
    requestId: 1,
    chunkIndex: 1,
    spokenChars: 'Second sentence.'.length,
  });

  state = transitionVoiceState(state, { type: 'PAUSE' });
  assert.equal(state.phase, 'PAUSED');

  state = transitionVoiceState(state, { type: 'RESUME' });
  assert.equal(state.phase, 'PLAYING');

  state = transitionVoiceState(state, {
    type: 'COMPLETE',
    requestId: 1,
    playbackDurationMs: 2400,
  });
  assert.equal(state.phase, 'COMPLETED');
  assert.equal(state.diagnostics.mismatchDetected, false);
  assert.equal(state.diagnostics.completionStatus, 'completed');
  assert.equal(state.diagnostics.successfulChunks, 2);
});

test('CANCEL overrides GENERATING, PLAYING, and PAUSED immediately and invalidates stale async chunks', () => {
  for (const targetPhase of ['GENERATING', 'PLAYING', 'PAUSED'] as const) {
    let state = transitionVoiceState(createInitialVoiceState(), {
      type: 'START',
      turnId: 'turn-cancel',
      text: 'Long explanation for student.',
      chunks: ['Long explanation', 'for student.'],
    });
    const startedReqId = state.requestId;

    if (targetPhase === 'PLAYING' || targetPhase === 'PAUSED') {
      state = transitionVoiceState(state, {
        type: 'CHUNK_READY',
        requestId: startedReqId,
        chunkIndex: 0,
      });
    }
    if (targetPhase === 'PAUSED') {
      state = transitionVoiceState(state, { type: 'PAUSE' });
    }
    assert.equal(state.phase, targetPhase);

    state = transitionVoiceState(state, { type: 'CANCEL' });
    assert.equal(state.phase, 'CANCELLED');
    assert.ok(state.requestId > startedReqId);
    assert.equal(isRequestActive(state, startedReqId), false);
    assert.equal(state.diagnostics.completionStatus, 'cancelled');

    const afterStaleChunk = transitionVoiceState(state, {
      type: 'CHUNK_READY',
      requestId: startedReqId,
      chunkIndex: 1,
    });
    assert.equal(afterStaleChunk.phase, 'CANCELLED');

    const afterStaleComplete = transitionVoiceState(state, {
      type: 'COMPLETE',
      requestId: startedReqId,
    });
    assert.equal(afterStaleComplete.phase, 'CANCELLED');
  }
});

test('splitSpeechIntoChunks preserves 100% of long multilingual Kannada + Hindi + English text with zero truncation', () => {
  const longText = [
    'ನಮಸ್ಕಾರ ಮಚ್ಚಾ, ಇವತ್ತು ನಾವು ಕ್ವಾಂಟಮ್ ಕಂಪ್ಯೂಟಿಂಗ್ ಬಗ್ಗೆ ಸಂಪೂರ್ಣವಾಗಿ ಕಲಿಯೋಣ.',
    'First, a classical bit can only be zero or one at any instant in time.',
    'A qubit uses superposition to represent a linear combination of basis states until measurement.',
    'यह सिद्धांत समानांतर गणना में बहुत शक्तिशाली साबित होता है।',
    'Entanglement links multiple qubits so measuring one immediately correlates with its partner.',
    'Finally, quantum interference amplifies correct solution paths while cancelling wrong answers completely.',
  ].join(' ');

  const cleaned = cleanSpeechText(longText);
  const chunks = splitSpeechIntoChunks(longText, 160);
  assert.ok(chunks.length >= 4);
  const rejoined = chunks.join(' ');
  assert.equal(rejoined, cleaned);
  assert.ok(rejoined.includes('ನಮಸ್ಕಾರ'));
  assert.ok(rejoined.includes('समानांतर'));
  assert.ok(rejoined.includes('cancelling wrong answers completely.'));
});

test('evaluateVoiceConsistency flags text-vs-audio mismatch when chunks fail or truncate', () => {
  const fullOk = evaluateVoiceConsistency({
    generatedTextLength: 800,
    spokenTextLength: 800,
    failedChunks: 0,
    wasCancelled: false,
  });
  assert.equal(fullOk.mismatchDetected, false);
  assert.equal(fullOk.completionStatus, 'completed');

  const partialFail = evaluateVoiceConsistency({
    generatedTextLength: 800,
    spokenTextLength: 320,
    failedChunks: 1,
    wasCancelled: false,
  });
  assert.equal(partialFail.mismatchDetected, true);
  assert.equal(partialFail.completionStatus, 'incomplete');

  const userStopped = evaluateVoiceConsistency({
    generatedTextLength: 800,
    spokenTextLength: 100,
    failedChunks: 0,
    wasCancelled: true,
  });
  assert.equal(userStopped.mismatchDetected, false);
  assert.equal(userStopped.completionStatus, 'cancelled');
});

test('clampSpeechRate keeps speaking speed within safe bounds', () => {
  assert.equal(clampSpeechRate(0.1), 0.5);
  assert.equal(clampSpeechRate(1.25), 1.25);
  assert.equal(clampSpeechRate(5), 2);
  assert.equal(clampSpeechRate(Number.NaN), 1);
});

test('computeGaplessPcmStartTime schedules contiguous chunks back-to-back with 0ms gap', () => {
  const firstStart = computeGaplessPcmStartTime({
    currentTime: 10.0,
    scheduledEndTime: 0,
    isFirstChunk: true,
    initialLeadInSec: 0.06,
  });
  assert.equal(firstStart, 10.06);

  const secondStart = computeGaplessPcmStartTime({
    currentTime: 10.12,
    scheduledEndTime: 10.26,
    isFirstChunk: false,
  });
  assert.equal(secondStart, 10.26);

  const recovered = computeGaplessPcmStartTime({
    currentTime: 12.0,
    scheduledEndTime: 11.5,
    isFirstChunk: false,
    underrunSafetySec: 0.025,
  });
  assert.equal(recovered, 12.025);
});

test('START with startChunkIndex and preSpokenChars credits already-spoken prefix so resume completes cleanly', () => {
  const chunks = ['First spoken sentence.', 'Second resumed sentence.'];
  let state = transitionVoiceState(createInitialVoiceState('Kore'), {
    type: 'START',
    turnId: 'turn-resume',
    text: chunks.join(' '),
    chunks,
    startChunkIndex: 1,
    preSpokenChars: chunks[0].length,
  });

  assert.equal(state.currentChunkIndex, 1);
  assert.equal(state.diagnostics.spokenTextLength, chunks[0].length);
  assert.equal(state.diagnostics.successfulChunks, 1);

  state = transitionVoiceState(state, {
    type: 'CHUNK_COMPLETED',
    requestId: state.requestId,
    chunkIndex: 1,
    spokenChars: chunks[1].length,
  });
  state = transitionVoiceState(state, {
    type: 'COMPLETE',
    requestId: state.requestId,
    playbackDurationMs: 1200,
  });

  assert.equal(state.phase, 'COMPLETED');
  assert.equal(state.diagnostics.mismatchDetected, false);
  assert.equal(state.diagnostics.completionStatus, 'completed');
  assert.equal(state.diagnostics.successfulChunks, 2);
});

test('VoicePlaybackController flags autoplayBlocked accurately and replays from clip cache without re-fetching', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevAudioCtx = g.AudioContext;
  const prevAudio = g.Audio;

  let allowAudioPlayback = false;
  let apiCalls = 0;

  class MockAudioContext {
    state: 'suspended' | 'running' | 'closed' = 'suspended';
    currentTime = 0;
    destination = {};
    async resume() {
      if (allowAudioPlayback) {
        this.state = 'running';
      }
    }
    async decodeAudioData() {
      return { duration: 0.08, numberOfChannels: 1, sampleRate: 24000, length: 1920 };
    }
    createBufferSource() {
      const node = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect() {},
        disconnect() {},
        stop() {},
        start() {
          setTimeout(() => {
            node.onended?.();
          }, 10);
        },
      };
      return node;
    }
  }

  class MockAudio {
    playbackRate = 1;
    duration = 0.08;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onloadedmetadata: (() => void) | null = null;
    src: string;
    constructor(src: string) {
      this.src = src;
    }
    play() {
      if (!allowAudioPlayback) {
        const err = new Error('play() failed because the user did not interact with the document first.');
        err.name = 'NotAllowedError';
        return Promise.reject(err);
      }
      setTimeout(() => {
        this.onended?.();
      }, 10);
      return Promise.resolve();
    }
    pause() {}
  }

  g.AudioContext = MockAudioContext;
  g.Audio = MockAudio;

  try {
    const controller = new VoicePlaybackController('Kore');
    const mockWavBase64 = Buffer.from('RIFF0000WAVEfmt ').toString('base64');
    const mockApiFetch = async <T,>(): Promise<T> => {
      apiCalls += 1;
      return {
        audioBase64: mockWavBase64,
        mimeType: 'audio/wav',
        voiceName: 'Kore',
      } as T;
    };

    const firstOutcome = await controller.speak({
      turnId: 'turn-autoplay',
      text: 'Hello, OMNARIS audio verification.',
      voiceName: 'Kore',
      apiFetch: mockApiFetch,
    });

    const firstDiag = controller.getSnapshot().diagnostics;
    assert.equal(firstOutcome, 'completed');
    assert.equal(apiCalls, 1);
    assert.equal(firstDiag.autoplayBlocked, true);
    assert.equal(firstDiag.mismatchDetected, true);
    assert.equal(firstDiag.spokenTextLength, 0);
    assert.notEqual(firstDiag.completionStatus, 'completed');
    assert.notEqual(controller.getSnapshot().phase, 'PLAYING');

    // Simulate user clicking Tap to allow playback -> AudioContext unlocks and replays from cache
    allowAudioPlayback = true;
    controller.unlockAudio();
    await controller.replay();
    const replayDiag = controller.getSnapshot().diagnostics;

    assert.equal(apiCalls, 1, 'Replay must use the client clip cache instead of re-fetching /api/ai/tts');
    assert.equal(replayDiag.autoplayBlocked, false);
    assert.equal(replayDiag.mismatchDetected, false);
    assert.equal(replayDiag.completionStatus, 'completed');
    assert.equal(controller.getSnapshot().phase, 'COMPLETED');
  } finally {
    if (prevAudioCtx === undefined) delete g.AudioContext;
    else g.AudioContext = prevAudioCtx;
    if (prevAudio === undefined) delete g.Audio;
    else g.Audio = prevAudio;
  }
});

test('VoicePlaybackController stops immediately on 429/503 quota errors without burst retries and preserves Kore voice', async () => {
  const controller = new VoicePlaybackController('Kore');
  let apiCalls = 0;

  const outcome = await controller.speak({
    turnId: 'turn-quota',
    text: 'Testing rate limit handling without retry storms.',
    voiceName: 'Kore',
    apiFetch: async () => {
      apiCalls += 1;
      throw new Error('503 Voice provider temporarily busy (429 RESOURCE_EXHAUSTED)');
    },
  });

  const diag = controller.getSnapshot().diagnostics;
  assert.equal(outcome, 'completed');
  assert.equal(apiCalls, 1, 'Must not fire burst retries on 429/503 quota errors');
  assert.equal(diag.lockedVoiceId, 'Kore');
  assert.equal(controller.getSnapshot().voiceName, 'Kore');
  assert.equal(diag.mismatchDetected, true);
  assert.equal(diag.autoplayBlocked, false);
  assert.match(diag.lastError ?? '', /rate limit|temporarily busy|429|RESOURCE_EXHAUSTED/i);
});

test('VoicePlaybackController intentional stop() cancels active playback cleanly with cancelled status', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevAudioCtx = g.AudioContext;
  let startedResolve: (() => void) | null = null;
  const playbackStarted = new Promise<void>((resolve) => {
    startedResolve = resolve;
  });

  class LongMockAudioContext {
    state: 'running' | 'suspended' | 'closed' = 'running';
    currentTime = 0;
    destination = {};
    async resume() {}
    async decodeAudioData() {
      return { duration: 4.0, numberOfChannels: 1, sampleRate: 24000, length: 96000 };
    }
    createBufferSource() {
      const node = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect() {},
        disconnect() {},
        stop() {},
        start() {
          startedResolve?.();
        },
      };
      return node;
    }
  }

  g.AudioContext = LongMockAudioContext;

  try {
    const controller = new VoicePlaybackController('Kore');
    controller.unlockAudio();
    const mockWavBase64 = Buffer.from('RIFF0000WAVEfmt ').toString('base64');

    const speakPromise = controller.speak({
      turnId: 'turn-stop',
      text: 'This is a long utterance that the user intentionally cancels mid-way.',
      voiceName: 'Kore',
      apiFetch: async <T,>() =>
        ({
          audioBase64: mockWavBase64,
          mimeType: 'audio/wav',
          voiceName: 'Kore',
        }) as T,
    });

    await playbackStarted;
    assert.equal(controller.getSnapshot().phase, 'PLAYING');

    controller.stop();
    const outcome = await speakPromise;
    const diag = controller.getSnapshot().diagnostics;

    assert.equal(outcome, 'cancelled');
    assert.equal(controller.getSnapshot().phase, 'CANCELLED');
    assert.equal(diag.completionStatus, 'cancelled');
    assert.equal(diag.mismatchDetected, false);
  } finally {
    if (prevAudioCtx === undefined) delete g.AudioContext;
    else g.AudioContext = prevAudioCtx;
  }
});

test('VoicePlaybackController falls back seamlessly to gender-matched Girl (Kore) and Boy (Puck) speech on cloud TTS 429 with zero interruption', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevUtter = g.SpeechSynthesisUtterance;

  const spokenUtterances: Array<{ text: string; voiceName: string; pitch: number }> = [];
  const fakeVoices = [
    { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'uri-girl-uk', localService: false },
    { name: 'Google UK English Male', lang: 'en-GB', voiceURI: 'uri-boy-uk', localService: false },
  ];

  class MockUtterance {
    text: string;
    lang = 'en-US';
    rate = 1;
    pitch = 1;
    voice: { name: string; voiceURI: string } | null = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(t: string) {
      this.text = t;
    }
  }

  g.SpeechSynthesisUtterance = MockUtterance;
  g.window = {
    speechSynthesis: {
      speaking: false,
      paused: false,
      getVoices: () => fakeVoices,
      cancel: () => {},
      resume: () => {},
      pause: () => {},
      speak: (u: MockUtterance) => {
        spokenUtterances.push({
          text: u.text,
          voiceName: u.voice?.name ?? '',
          pitch: u.pitch,
        });
        setTimeout(() => u.onstart?.(), 1);
        setTimeout(() => u.onend?.(), 5);
      },
    },
  };

  try {
    const controller = new VoicePlaybackController('Kore');
    const quotaFailFetch = async () => {
      throw new Error('503 Voice engine temporarily busy (429 RESOURCE_EXHAUSTED)');
    };

    // 1. Default strict neural voice consistency: NEVER silently switch to robotic OS speechSynthesis on 429
    const strictRes = await controller.speak({
      turnId: 'turn-strict-no-robot',
      text: 'Locked neural voice only.',
      voiceName: 'Kore',
      apiFetch: quotaFailFetch,
    });
    assert.equal(strictRes, 'completed');
    assert.equal(spokenUtterances.length, 0);
    const strictDiag = controller.getSnapshot().diagnostics;
    assert.equal(strictDiag.failedChunks, 1);
    assert.ok(strictDiag.lastError && strictDiag.lastError.length > 0);

    // 2. Explicit opt-in allowBrowserFallback: true still works when caller explicitly permits it
    const girlRes = await controller.speak({
      turnId: 'turn-girl-429',
      text: 'Hey! I am right here with you.',
      voiceName: 'Kore',
      allowBrowserFallback: true,
      apiFetch: quotaFailFetch,
    });
    assert.equal(girlRes, 'completed');
    const girlDiag = controller.getSnapshot().diagnostics;
    assert.equal(girlDiag.mismatchDetected, false);
    assert.equal(girlDiag.failedChunks, 0);
    assert.equal(girlDiag.completionStatus, 'completed');

    controller.setVoice('Puck');
    const boyRes = await controller.speak({
      turnId: 'turn-boy-429',
      text: 'Yo! Ready whenever you are.',
      voiceName: 'Puck',
      allowBrowserFallback: true,
      apiFetch: quotaFailFetch,
    });
    assert.equal(boyRes, 'completed');
    const boyDiag = controller.getSnapshot().diagnostics;
    assert.equal(boyDiag.mismatchDetected, false);
    assert.equal(boyDiag.failedChunks, 0);
    assert.equal(boyDiag.completionStatus, 'completed');

    assert.equal(spokenUtterances.length, 2);
    assert.equal(spokenUtterances[0].voiceName, 'Google UK English Female');
    assert.equal(spokenUtterances[1].voiceName, 'Google UK English Male');
    assert.ok(spokenUtterances[0].pitch > spokenUtterances[1].pitch);
  } finally {
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
    if (prevUtter === undefined) delete g.SpeechSynthesisUtterance;
    else g.SpeechSynthesisUtterance = prevUtter;
  }
});

test('parseRetryAfterHeaderMs and computeClientRetryDelayMs parse Retry-After seconds, HTTP dates, and apply jitter', () => {
  assert.equal(parseRetryAfterHeaderMs('12'), 12000);
  assert.equal(parseRetryAfterHeaderMs('2.5'), 2500);
  assert.equal(parseRetryAfterHeaderMs('invalid'), null);
  assert.equal(parseRetryAfterHeaderMs(null), null);

  const now = 1_700_000_000_000;
  const futureHttpDate = new Date(now + 15_000).toUTCString();
  assert.equal(parseRetryAfterHeaderMs(futureHttpDate, now), 15_000);

  // Jitter & exponential backoff bounds
  assert.equal(computeClientRetryDelayMs(0, null, () => 0), 400);
  assert.equal(computeClientRetryDelayMs(0, null, () => 1), 650);
  assert.equal(computeClientRetryDelayMs(2, null, () => 0.5), 1725);
  assert.equal(computeClientRetryDelayMs(0, 5000, () => 0.4), 5100);
});

test('encodePcm24kToWavBase64 builds a valid 44-byte RIFF/WAVE header around 24kHz PCM chunks', () => {
  const chunk1 = new Uint8Array([1, 2, 3, 4]);
  const chunk2 = new Uint8Array([5, 6]);
  const wavBase64 = encodePcm24kToWavBase64([chunk1, chunk2], 24000);
  const decoded = Buffer.from(wavBase64, 'base64');
  assert.equal(decoded.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(decoded.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(decoded.subarray(12, 16).toString('ascii'), 'fmt ');
  assert.equal(decoded.readUInt32LE(24), 24000);
  assert.equal(decoded.readUInt16LE(34), 16);
  assert.equal(decoded.subarray(36, 40).toString('ascii'), 'data');
  assert.equal(decoded.readUInt32LE(40), 6);
  assert.deepEqual([...decoded.subarray(44)], [1, 2, 3, 4, 5, 6]);
});

test('VoicePlaybackController preserves streaming queue on partial stream failure, caches WAV for 0-API Replay, and preserves toneModifier', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudioCtx = g.AudioContext;

  const streamCalls: Array<{ text: string; toneModifier: string }> = [];
  const apiFetchCalls: Array<{ text: string; toneModifier: string }> = [];

  class StreamMockAudioContext {
    state: 'running' | 'suspended' | 'closed' = 'running';
    currentTime = 0;
    destination = {};
    async resume() {}
    createBuffer(_ch: number, length: number, sampleRate: number) {
      return {
        duration: length / sampleRate,
        numberOfChannels: 1,
        sampleRate,
        length,
        copyToChannel() {},
      };
    }
    async decodeAudioData() {
      return { duration: 0.04, numberOfChannels: 1, sampleRate: 24000, length: 960 };
    }
    createBufferSource() {
      const node = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect() {},
        disconnect() {},
        stop() {},
        start() {
          setTimeout(() => node.onended?.(), 5);
        },
      };
      return node;
    }
  }

  const encoder = new TextEncoder();
  const samplePcm = Buffer.from(new Uint8Array([10, 0, 20, 0, 30, 0, 40, 0])).toString('base64');
  const mockWavBase64 = Buffer.from('RIFF0000WAVEfmt ').toString('base64');

  g.AudioContext = StreamMockAudioContext;
  g.window = {
    fetch: async (_url: string, init?: { body?: string }) => {
      const parsedBody = JSON.parse(init?.body || '{}') as { text: string; toneModifier: string };
      streamCalls.push({ text: parsedBody.text, toneModifier: parsedBody.toneModifier });
      // Simulate chunk 1 stream emitting partial audio and then failing mid-stream (must NOT wipe chunk 2!)
      const lines = parsedBody.text.includes('First')
        ? [
            JSON.stringify({ pcm: samplePcm }),
            JSON.stringify({ error: 'Transient upstream mid-stream socket hiccup' }),
          ]
        : [
            JSON.stringify({ pcm: samplePcm }),
            JSON.stringify({ done: true, expression: 'warm', expressionLabel: 'Warm' }),
          ];
      let idx = 0;
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: {
          getReader() {
            return {
              async read() {
                if (idx >= lines.length) return { done: true, value: undefined };
                const bytes = encoder.encode(lines[idx] + '\n');
                idx += 1;
                return { done: false, value: bytes };
              },
              async cancel() {},
            };
          },
        },
      };
    },
  };

  try {
    const controller = new VoicePlaybackController('Kore');
    const apiFetch = async <T,>(_url: string, init?: RequestInit): Promise<T> => {
      const body = JSON.parse(String(init?.body || '{}')) as { text: string; toneModifier: string };
      apiFetchCalls.push({ text: body.text, toneModifier: body.toneModifier });
      return {
        audioBase64: mockWavBase64,
        mimeType: 'audio/wav',
        voiceName: 'Kore',
      } as T;
    };

    controller.beginStreamingTurn({
      turnId: 'turn-stream-recover',
      voiceName: 'Kore',
      toneModifier: 'softer',
      allowBrowserFallback: false,
      apiFetch,
    });
    controller.enqueueStreamingSentence('First sentence fails mid-stream.');
    controller.enqueueStreamingSentence('Second sentence stays queued.');

    const outcome = await controller.finishStreamingTurn(
      'First sentence fails mid-stream. Second sentence stays queued.'
    );
    const snap = controller.getSnapshot();

    assert.equal(outcome, 'completed');
    assert.equal(snap.phase, 'COMPLETED');
    assert.equal(snap.diagnostics.mismatchDetected, false);
    assert.equal(snap.diagnostics.successfulChunks, 2);
    assert.equal(streamCalls.length, 2);
    assert.equal(apiFetchCalls.length, 1);
    assert.equal(apiFetchCalls[0].toneModifier, 'softer');
    assert.ok(apiFetchCalls[0].text.includes('First sentence'));

    // Replay must hit clipCache + turnChunksCache with ZERO network requests (both stream and buffered)!
    await controller.replay();
    assert.equal(streamCalls.length, 2, 'Replay must not re-call /api/ai/tts/stream');
    assert.equal(apiFetchCalls.length, 1, 'Replay must not re-call /api/ai/tts');
    assert.equal(controller.getSnapshot().phase, 'COMPLETED');
  } finally {
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
    if (prevAudioCtx === undefined) delete g.AudioContext;
    else g.AudioContext = prevAudioCtx;
  }
});

test('VoicePlaybackController respects HTTP 429 Retry-After on stream and sets FAILED phase without duplicate /api/ai/tts hit', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudioCtx = g.AudioContext;

  let streamFetchCount = 0;
  let bufferedFetchCount = 0;

  class MinimalAudioContext {
    state: 'running' | 'suspended' | 'closed' = 'running';
    currentTime = 0;
    destination = {};
    async resume() {}
  }

  g.AudioContext = MinimalAudioContext;
  g.window = {
    fetch: async () => {
      streamFetchCount += 1;
      return {
        ok: false,
        status: 429,
        headers: { get: (h: string) => (h.toLowerCase() === 'retry-after' ? '25' : null) },
        body: null,
        async json() {
          return { quotaExceeded: true, retryAfterMs: 25000 };
        },
      };
    },
  };

  try {
    const controller = new VoicePlaybackController('Puck');
    await controller.speak({
      turnId: 'turn-stream-429',
      text: 'Checking 429 handling cleanly.',
      voiceName: 'Puck',
      apiFetch: async <T,>(): Promise<T> => {
        bufferedFetchCount += 1;
        return {} as T;
      },
    });

    const snap = controller.getSnapshot();
    assert.equal(streamFetchCount, 1);
    assert.equal(
      bufferedFetchCount,
      0,
      'Must NOT hit /api/ai/tts immediately after /api/ai/tts/stream returned HTTP 429'
    );
    assert.equal(snap.phase, 'FAILED');
    assert.equal(snap.voiceName, 'Puck');
    assert.equal(snap.diagnostics.completionStatus, 'error');
    assert.match(snap.diagnostics.lastError ?? '', /rate limit/i);
  } finally {
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
    if (prevAudioCtx === undefined) delete g.AudioContext;
    else g.AudioContext = prevAudioCtx;
  }
});
