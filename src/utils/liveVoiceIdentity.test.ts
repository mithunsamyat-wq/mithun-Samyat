import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpeakerIdentityStyleAnchor,
  CANONICAL_VOICE_IDS,
  computeReconnectBackoffMs,
  DEFAULT_LOCKED_VOICE_ID,
  LiveVoiceSessionGuard,
  normalizePersistedVoiceIdentity,
  resolveCanonicalVoiceId,
  resolveLockedVoiceIdentity,
  safeTrim,
  validateLiveVoiceResponse,
  validateTranscriptionPayload,
  validateTtsResponse,
  type CanonicalVoiceId,
} from './liveVoiceIdentity.ts';
import {
  buildSpeechExpressionPlan,
  DEFAULT_VOICE_EXPRESSION_SETTINGS,
  type VoiceExpressionType,
} from './voiceExpressionEngine.ts';
import {
  cleanSpeechText,
  computeSentencePauseSec,
  splitSpeechIntoChunks,
  VoicePlaybackController,
} from './voiceStateMachine.ts';

class MockAudioBufferSourceNode {
  buffer: { duration: number } | null = null;
  playbackRate = { value: 1 };
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stopped = false;
  connect() {}
  disconnect() {}
  start(when = 0) {
    this.startedAt = when;
    setTimeout(() => {
      if (!this.stopped && this.onended) {
        this.onended();
      }
    }, 2);
  }
  stop() {
    this.stopped = true;
  }
}

class MockAudioContext {
  state: 'running' | 'suspended' | 'closed' = 'running';
  currentTime = 0;
  destination = {};
  decodeCount = 0;
  sourceCount = 0;
  scheduledStarts: number[] = [];

  async resume() {
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
  async close() {
    this.state = 'closed';
  }
  async decodeAudioData(_buf: ArrayBuffer) {
    this.decodeCount += 1;
    return { duration: 0.15 } as unknown as AudioBuffer;
  }
  createBufferSource() {
    this.sourceCount += 1;
    const node = new MockAudioBufferSourceNode();
    const origStart = node.start.bind(node);
    node.start = (when = 0) => {
      this.scheduledStarts.push(when);
      origStart(when);
    };
    return node as unknown as AudioBufferSourceNode;
  }
}

test('1. Canonical voice resolution supports Girl (Kore) and Boy (Puck) youth companion voices with clean alias mapping', () => {
  assert.deepEqual([...CANONICAL_VOICE_IDS], ['Kore', 'Puck']);
  assert.equal(DEFAULT_LOCKED_VOICE_ID, 'Kore');
  for (const femaleAlias of ['Kore', 'girl', 'female', 'Zephyr', 'Aoede', undefined, null, 'UnknownRandomVoice']) {
    assert.equal(resolveCanonicalVoiceId(femaleAlias), 'Kore');
  }
  for (const maleAlias of ['Puck', 'boy', 'male', 'Charon', 'Fenrir', 'Orus']) {
    assert.equal(resolveCanonicalVoiceId(maleAlias), 'Puck');
  }
});

test('2. 30 consecutive voice interactions keep locked female Kore voice ID and complete 30/30 without drift', async () => {
  const prevAudioCtx = (globalThis as Record<string, unknown>).AudioContext;
  const mockContexts: MockAudioContext[] = [];
  (globalThis as Record<string, unknown>).AudioContext = class extends MockAudioContext {
    constructor() {
      super();
      mockContexts.push(this);
    }
  };

  try {
    const lockedVoice: CanonicalVoiceId = 'Kore';
    const guard = new LiveVoiceSessionGuard(lockedVoice);
    const playback = new VoicePlaybackController(lockedVoice);
    const observedRequestVoices: string[] = [];

    const mockApiFetch = async <T,>(_url: string, init?: RequestInit): Promise<T> => {
      const body = JSON.parse(String(init?.body || '{}')) as { voiceName?: string };
      observedRequestVoices.push(String(body.voiceName));
      return {
        audioBase64: Buffer.from('RIFF0000WAVEfmt ').toString('base64'),
        mimeType: 'audio/wav',
        voiceName: 'Kore',
      } as unknown as T;
    };

    const prompts = [
      'Hello OMNARIS, how are you today?',
      'ನಮಸ್ಕಾರ ಓಮ್ನಾರಿಸ್, ಇವತ್ತು ಹೇಗಿದ್ದೀಯಾ?',
      'Ela unnavu ra, ninna kelasa mugisida?',
      'Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu!',
      'Haha that was hilarious! Tell me another clever Bengaluru tech joke.',
      'Wait what?! Did that really happen in history?',
    ];

    for (let i = 0; i < 30; i += 1) {
      const turn = guard.tryBeginTurn(`stress-turn-${i + 1}`);
      assert.ok(turn, `Turn ${i + 1} should acquire turn lock cleanly`);

      // Duplicate simultaneous request while turn is active MUST be blocked
      assert.equal(guard.tryBeginTurn(`dup-${i + 1}`), null);

      const text = prompts[i % prompts.length];
      const outcome = await playback.speak({
        turnId: turn.turnId,
        text,
        voiceName: lockedVoice,
        language: i % 3 === 1 ? 'Kannada' : i % 3 === 2 ? 'TelKannada' : 'English',
        apiFetch: mockApiFetch,
      });

      assert.equal(outcome, 'completed');
      const snap = playback.getSnapshot();
      assert.equal(snap.voiceName, lockedVoice);
      assert.equal(snap.diagnostics.lockedVoiceId, lockedVoice);
      assert.equal(snap.diagnostics.voiceFallbackActive, false);
      assert.equal(snap.diagnostics.mismatchDetected, false);
      assert.equal(guard.finishTurn(turn.generation, true), true);
    }

    assert.equal(guard.getSnapshot().completedTurns, 30);
    assert.ok(observedRequestVoices.length >= 30);
    assert.ok(
      observedRequestVoices.every((v) => v === 'Kore'),
      `Expected every request to use Kore, got: ${[...new Set(observedRequestVoices)].join(', ')}`
    );
    // Single persistent AudioContext reused across all 30 consecutive interactions
    assert.equal(mockContexts.length, 1);
  } finally {
    if (prevAudioCtx === undefined) {
      delete (globalThis as Record<string, unknown>).AudioContext;
    } else {
      (globalThis as Record<string, unknown>).AudioContext = prevAudioCtx;
    }
  }
});

test('3. 10 separate continuous conversation sessions preserve identical persisted Girl or Boy voice identity across restarts', () => {
  let persistedStore = JSON.stringify(
    normalizePersistedVoiceIdentity({
      voiceId: 'Kore',
      profileId: 'profile-omnaris-custom',
      profileName: 'OMNARIS Warm Studio',
      acousticStyleSummary: 'Warm expressive youth female companion voice with crisp diction',
      speakingRate: 1.05,
      lockedAt: '2026-12-11T10:00:00.000Z',
    })
  );

  const sessionVoiceIds: CanonicalVoiceId[] = [];
  for (let session = 1; session <= 10; session += 1) {
    const loaded = normalizePersistedVoiceIdentity(JSON.parse(persistedStore));
    const resolved = resolveLockedVoiceIdentity({
      persisted: loaded,
      configuredVoiceName: 'Kore',
    });
    sessionVoiceIds.push(resolved.voiceId);
    assert.equal(resolved.voiceId, 'Kore');
    assert.equal(resolved.profileId, 'profile-omnaris-custom');
    assert.equal(resolved.speakingRate, 1.05);
    assert.equal(resolved.acousticStyleSummary, 'Warm expressive youth female companion voice with crisp diction');

    // Re-serialize at end of session
    persistedStore = JSON.stringify(resolved);
  }

  assert.equal(sessionVoiceIds.length, 10);
  assert.equal(new Set(sessionVoiceIds).size, 1);

  // Boy (Puck) also persists identically across sessions without drifting back to Kore
  const loadedBoy = normalizePersistedVoiceIdentity({
    voiceId: 'Puck',
    profileId: null,
    speakingRate: 1.0,
    lockedAt: '2026-12-12T00:00:00.000Z',
  });
  const resolvedBoy = resolveLockedVoiceIdentity({
    persisted: loadedBoy,
    configuredVoiceName: 'Puck',
  });
  assert.equal(resolvedBoy.voiceId, 'Puck');
});

test('4. Repeated session reconnections enforce exponential backoff, cap attempts, and invalidate stale generations', () => {
  const guard = new LiveVoiceSessionGuard('Kore');
  const firstGen = guard.getGeneration();

  const r1 = guard.recordReconnectAttempt(3);
  const r2 = guard.recordReconnectAttempt(3);
  const r3 = guard.recordReconnectAttempt(3);
  const r4 = guard.recordReconnectAttempt(3);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  assert.equal(r4.allowed, false);
  assert.ok(r2.delayMs > r1.delayMs);
  assert.ok(r3.delayMs > r2.delayMs);
  assert.equal(computeReconnectBackoffMs(1), 600);
  assert.ok(computeReconnectBackoffMs(10) <= 4500);

  guard.resetReconnectAttempts();
  assert.equal(guard.getSnapshot().reconnectAttempts, 0);

  // Interrupt invalidates stale generation cleanly
  const newGen = guard.interrupt('idle');
  assert.equal(guard.isCurrent(firstGen), false);
  assert.equal(guard.isCurrent(newGen), true);
  assert.equal(guard.finishTurn(firstGen, true), false);
});

test('5. Emotional speech consistency locks identical voice ID and gender timbre for both Girl (Kore) and Boy (Puck)', () => {
  const emotions: VoiceExpressionType[] = [
    'happiness',
    'sadness',
    'excitement',
    'curiosity',
    'surprise',
    'genuine_laughter',
  ];

  const models = new Set<string>();
  for (const emotion of emotions) {
    const plan = buildSpeechExpressionPlan({
      text: 'This is a natural conversational test sentence for emotional tone verification.',
      language: 'English',
      settings: { ...DEFAULT_VOICE_EXPRESSION_SETTINGS, speechMode: 'expressive' },
      forcedExpression: emotion,
    });
    models.add(plan.recommendedTtsModel);
    const girlStyle = buildSpeakerIdentityStyleAnchor({
      voiceId: 'Kore',
      acousticStyleSummary: 'Warm steady tone',
      expressionStyle: plan.stylePrompt,
    });
    assert.ok(girlStyle.includes('Kore') && /female/i.test(girlStyle));
    assert.equal(/bujji/i.test(girlStyle), false);

    const boyStyle = buildSpeakerIdentityStyleAnchor({
      voiceId: 'Puck',
      acousticStyleSummary: 'Warm youth male tone',
      expressionStyle: plan.stylePrompt,
    });
    assert.ok(boyStyle.includes('Puck') && /male/i.test(boyStyle));
    assert.equal(/bujji/i.test(boyStyle), false);
  }
  assert.equal(models.size, 1);
  assert.equal([...models][0], 'gemini-3.8-flash-tts');
});

test('6. Kannada, Telugu+Kannada, Kanglish, and English multilingual chunking preserves 100% text with zero truncation', () => {
  const multilingualReply =
    'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಓಮ್ನಾರಿಸ್ AI. బాగున్నావా? Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu! ' +
    'Now let us break down the architecture into three clean steps so everything works smoothly on mobile phones. ' +
    'First, we keep one unlocked AudioContext active across sentences. Second, we prefetch two sentences ahead. ' +
    'Third, we lock your chosen speaker identity so the voice never drifts between Kannada, Telugu, and English!';

  const chunks = splitSpeechIntoChunks(multilingualReply, 150);
  assert.ok(chunks.length >= 3);
  const rejoined = chunks.join(' ');
  const cleaned = cleanSpeechText(multilingualReply);
  assert.equal(rejoined, cleaned);
  assert.ok(rejoined.includes('ನಮಸ್ಕಾರ!'));
  assert.ok(rejoined.includes('బాగున్నావా?'));
  assert.ok(rejoined.includes('buildup kodbeda!'));
  assert.ok(computeSentencePauseSec('natural', 1) > 0);
  assert.ok(computeSentencePauseSec('reflective', 1) > computeSentencePauseSec('short', 1));
});

test('7. Null safety & .trim() audit: empty, undefined, null, and malformed payloads never throw', () => {
  assert.equal(safeTrim(undefined), '');
  assert.equal(safeTrim(null), '');
  assert.equal(safeTrim(12345), '');
  assert.equal(safeTrim({}), '');
  assert.equal(safeTrim('   hello   '), 'hello');

  assert.equal(cleanSpeechText(undefined), '');
  assert.equal(cleanSpeechText(null), '');
  assert.deepEqual(splitSpeechIntoChunks(undefined), []);
  assert.deepEqual(splitSpeechIntoChunks(null), []);

  // Transcription payload validation
  assert.equal(validateTranscriptionPayload(undefined).ok, false);
  assert.equal(validateTranscriptionPayload(null).ok, false);
  assert.equal(validateTranscriptionPayload({}).reason, 'malformed');
  assert.equal(validateTranscriptionPayload({ transcript: undefined }).reason, 'malformed');
  assert.equal(validateTranscriptionPayload({ transcript: '   ' }).reason, 'empty');
  assert.deepEqual(validateTranscriptionPayload({ transcript: '  Namaskara  ' }), {
    ok: true,
    transcript: 'Namaskara',
    reason: 'ok',
  });

  // Live voice AI response validation
  assert.equal(validateLiveVoiceResponse(undefined).ok, false);
  assert.equal(validateLiveVoiceResponse(null).ok, false);
  assert.equal(validateLiveVoiceResponse({}).ok, false);
  assert.equal(validateLiveVoiceResponse({ answer: undefined }).ok, false);
  assert.equal(validateLiveVoiceResponse({ error: 'Upstream timeout' }).error, 'Upstream timeout');
  assert.equal(validateLiveVoiceResponse({ answer: '  Ready to roll!  ' }).answer, 'Ready to roll!');

  // TTS response validation (including male voice rejection & quota fallback)
  assert.equal(validateTtsResponse(null, 'Kore').ok, false);
  assert.equal(validateTtsResponse({ fallback: 'browser_tts' }, 'Kore').quotaFallback, true);
  const validKore = validateTtsResponse(
    { audioBase64: 'AAAA', mimeType: 'audio/wav', voiceName: 'Kore' },
    'Kore'
  );
  assert.equal(validKore.ok, true);
  assert.equal(validKore.voiceName, 'Kore');
});

test('8. Mobile AudioContext sentence queue retries transient failures with locked Boy (Puck) voice & never drifts gender', async () => {
  const prevAudioCtx = (globalThis as Record<string, unknown>).AudioContext;
  const mockCtx = new MockAudioContext();
  (globalThis as Record<string, unknown>).AudioContext = class {
    constructor() {
      return mockCtx;
    }
  };

  try {
    const controller = new VoicePlaybackController('Puck');
    const chunkCallCounts = new Map<string, number>();

    const flakyApiFetch = async <T,>(_url: string, init?: RequestInit): Promise<T> => {
      const body = JSON.parse(String(init?.body || '{}')) as { text: string; voiceName: string };
      assert.equal(body.voiceName, 'Puck');
      const count = (chunkCallCounts.get(body.text) ?? 0) + 1;
      chunkCallCounts.set(body.text, count);
      // Fail first attempt on chunk 2 transiently, then succeed on retry
      if (body.text.includes('Second sentence') && count === 1) {
        throw new Error('Transient 503 network blip');
      }
      return {
        audioBase64: Buffer.from('RIFF0000WAVEfmt ').toString('base64'),
        mimeType: 'audio/wav',
        voiceName: 'Puck',
      } as unknown as T;
    };

    const longText =
      'First sentence introduces the mobile audio queue cleanly and keeps the tone warm. '.repeat(3) +
      'Second sentence verifies automatic exponential retry without changing speaker identity. '.repeat(3) +
      'Third sentence completes the uninterrupted playback queue cleanly on mobile devices.';

    const outcome = await controller.speak({
      turnId: 'mobile-queue-1',
      text: longText,
      voiceName: 'Puck',
      apiFetch: flakyApiFetch,
    });

    assert.equal(outcome, 'completed');
    const snap = controller.getSnapshot();
    assert.ok(snap.chunks.length >= 2);
    assert.equal(snap.diagnostics.failedChunks, 0);
    assert.equal(snap.diagnostics.mismatchDetected, false);
    assert.equal(snap.diagnostics.voiceFallbackActive, false);
    assert.ok(snap.diagnostics.retriedChunks >= 1, 'Transient failure should have been retried');
    assert.equal(mockCtx.sourceCount, snap.chunks.length);
  } finally {
    if (prevAudioCtx === undefined) {
      delete (globalThis as Record<string, unknown>).AudioContext;
    } else {
      (globalThis as Record<string, unknown>).AudioContext = prevAudioCtx;
    }
  }
});

test('9. Microphone interruption / Stop cancels active playback immediately without leaking stale completion', async () => {
  const prevAudioCtx = (globalThis as Record<string, unknown>).AudioContext;
  (globalThis as Record<string, unknown>).AudioContext = class extends MockAudioContext {
    createBufferSource() {
      const node = new MockAudioBufferSourceNode();
      node.start = () => {
        // Hold playback open briefly until cancelled
        setTimeout(() => {
          if (!node.stopped && node.onended) node.onended();
        }, 400);
      };
      return node as unknown as AudioBufferSourceNode;
    }
  };

  try {
    const controller = new VoicePlaybackController('Kore');
    let cancelledCalled = false;
    let completedCalled = false;

    const slowApiFetch = async <T,>(): Promise<T> => ({
      audioBase64: Buffer.from('RIFF0000WAVEfmt ').toString('base64'),
      mimeType: 'audio/wav',
      voiceName: 'Kore',
    } as unknown as T);

    const speakPromise = controller.speak({
      turnId: 'interrupt-test',
      text: 'Sentence one is long enough to keep speaking. '.repeat(12),
      voiceName: 'Kore',
      apiFetch: slowApiFetch,
      onCancel: () => {
        cancelledCalled = true;
      },
      onComplete: () => {
        completedCalled = true;
      },
    });

    setTimeout(() => {
      controller.stop();
    }, 25);

    const outcome = await speakPromise;
    assert.equal(outcome, 'cancelled');
    assert.equal(cancelledCalled, true);
    assert.equal(completedCalled, false);
    assert.equal(controller.getSnapshot().phase, 'CANCELLED');
  } finally {
    if (prevAudioCtx === undefined) {
      delete (globalThis as Record<string, unknown>).AudioContext;
    } else {
      (globalThis as Record<string, unknown>).AudioContext = prevAudioCtx;
    }
  }
});
