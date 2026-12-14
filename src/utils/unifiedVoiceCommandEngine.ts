/**
 * OMNARIS — Unified Human Voice Intelligence:
 * Voice Command Recognition + Voice Identity Manager + Speech/Singing/Dialogue Router.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only & ESM `.ts`-safe.
 *
 * Architecture:
 *   Unified Voice Controller
 *     -> Voice Command Recognition (parseVoiceCommand)
 *     -> Voice Identity Manager (Boy Voice 'Puck' / Girl Voice 'Kore', previousVoiceId, toneModifier)
 *     -> Speech / Singing / Dialogue Performance Router (classifyVoicePerformanceRoute)
 */

import {
  DEFAULT_LOCKED_VOICE_ID,
  loadPersistedVoiceIdentity,
  resolveCanonicalVoiceId,
  safeTrim,
  savePersistedVoiceIdentity,
  type CanonicalVoiceId,
} from './liveVoiceIdentity.ts';

export type VoiceToneModifier = 'normal' | 'deeper' | 'softer';

export interface UnifiedVoiceState {
  activeVoiceId: CanonicalVoiceId;
  previousVoiceId: CanonicalVoiceId;
  toneModifier: VoiceToneModifier;
  speechRate: number;
}

export type VoiceCommandKind =
  | 'switch_boy'
  | 'switch_girl'
  | 'toggle_voice'
  | 'previous_voice'
  | 'normal_voice'
  | 'deeper_voice'
  | 'softer_voice'
  | 'faster_voice'
  | 'slower_voice'
  | 'normal_speed';

export interface ParsedVoiceCommandResult {
  matched: boolean;
  commandKind?: VoiceCommandKind;
  nextState: UnifiedVoiceState;
  /** Natural spoken confirmation delivered immediately in the NEW voice identity */
  confirmationReply?: string;
  /** Any remaining user request after an inline command, e.g. "Switch to girl voice and tell me a joke" */
  remainingPrompt?: string;
}

export type VoicePerformanceRoute = 'conversation' | 'dialogue' | 'singing';

export interface VoicePerformanceClassification {
  route: VoicePerformanceRoute;
  /** Optional expression hint inferred from performance request */
  expressionHint?:
    | 'dramatic_dialogue'
    | 'comedy'
    | 'storytelling'
    | 'sadness'
    | 'whisper'
    | 'confidence'
    | 'character_voice'
    | 'singing';
  /** Requested musical genre for singing route */
  genreHint?: string;
}

const UNIFIED_VOICE_STATE_KEY = 'omnaris_unified_voice_state_v1';

export function getVoiceIdentityDisplayName(voiceId: CanonicalVoiceId): 'Boy Voice' | 'Girl Voice' {
  return voiceId === 'Puck' ? 'Boy Voice' : 'Girl Voice';
}

export function createDefaultUnifiedVoiceState(
  initialVoice: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): UnifiedVoiceState {
  const active = resolveCanonicalVoiceId(initialVoice);
  return {
    activeVoiceId: active,
    previousVoiceId: active === 'Puck' ? 'Kore' : 'Puck',
    toneModifier: 'normal',
    speechRate: 1.0,
  };
}

export function loadUnifiedVoiceState(
  fallbackVoice: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): UnifiedVoiceState {
  const persistedLegacy = loadPersistedVoiceIdentity(fallbackVoice);
  const base = createDefaultUnifiedVoiceState(persistedLegacy.voiceId);
  base.speechRate = persistedLegacy.speakingRate;

  if (typeof window === 'undefined' || !window.localStorage) {
    return base;
  }
  try {
    const raw = window.localStorage.getItem(UNIFIED_VOICE_STATE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<UnifiedVoiceState>;
    const activeVoiceId = resolveCanonicalVoiceId(parsed.activeVoiceId, base.activeVoiceId);
    const previousVoiceId = resolveCanonicalVoiceId(
      parsed.previousVoiceId,
      activeVoiceId === 'Puck' ? 'Kore' : 'Puck'
    );
    const toneModifier: VoiceToneModifier =
      parsed.toneModifier === 'deeper' || parsed.toneModifier === 'softer'
        ? parsed.toneModifier
        : 'normal';
    const speechRate =
      typeof parsed.speechRate === 'number' && Number.isFinite(parsed.speechRate)
        ? Math.min(1.5, Math.max(0.75, Math.round(parsed.speechRate * 100) / 100))
        : base.speechRate;
    return { activeVoiceId, previousVoiceId, toneModifier, speechRate };
  } catch {
    return base;
  }
}

export function saveUnifiedVoiceState(next: UnifiedVoiceState): UnifiedVoiceState {
  const activeVoiceId = resolveCanonicalVoiceId(next.activeVoiceId);
  const previousVoiceId = resolveCanonicalVoiceId(
    next.previousVoiceId,
    activeVoiceId === 'Puck' ? 'Kore' : 'Puck'
  );
  const toneModifier: VoiceToneModifier =
    next.toneModifier === 'deeper' || next.toneModifier === 'softer'
      ? next.toneModifier
      : 'normal';
  const speechRate = Math.min(1.5, Math.max(0.75, Math.round((next.speechRate || 1) * 100) / 100));

  const clean: UnifiedVoiceState = {
    activeVoiceId,
    previousVoiceId,
    toneModifier,
    speechRate,
  };

  // Sync canonical identity into shared persisted store so every module stays locked to ONE voice
  savePersistedVoiceIdentity({
    voiceId: activeVoiceId,
    profileId: null,
    profileName: null,
    acousticStyleSummary:
      toneModifier === 'deeper'
        ? 'Speak with a richer, slightly deeper resonant adult conversational tone'
        : toneModifier === 'softer'
          ? 'Speak with a softer, gentler, warm low-volume conversational tone'
          : null,
    speakingRate: speechRate,
    lockedAt: new Date().toISOString(),
  });

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(UNIFIED_VOICE_STATE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

/**
 * Strips leading command phrases and optional conjunctions ("and", "now", "please", ",")
 * so inline prompts like "Switch to boy voice and tell me a dramatic monologue" preserve
 * the user's actual request cleanly.
 */
function extractRemainingPrompt(raw: string, match: RegExpMatchArray): string {
  const idx = match.index ?? 0;
  const before = raw.slice(0, idx).trim();
  const after = raw.slice(idx + match[0].length).trim();

  // Only treat as an inline command when the command appears near the start (or is the whole utterance)
  if (before.length > 24 && !/^(?:hey\s+omnaris|omnaris|please|can\s+you|could\s+you|now|ok(?:ay)?)\b/i.test(before)) {
    return '';
  }

  const cleanedAfter = after
    .replace(/^(?:please|now|for\s+me|right\s+now)\b[\s,.:;-]*/i, '')
    .replace(/^(?:and|then|so|now|,)[\s,.:;-]*/i, '')
    .replace(/^[.,!?;:\-–—\s]+/, '')
    .trim();
  return cleanedAfter;
}

interface CommandRule {
  kind: VoiceCommandKind;
  pattern: RegExp;
}

const VOICE_COMMAND_RULES: readonly CommandRule[] = [
  // Switch back to previous voice (check BEFORE generic switch/change!)
  {
    kind: 'previous_voice',
    pattern:
      /\b(?:switch|change|go)\s+back\s+to\s+(?:your\s+|the\s+)?previous\s+voice\b|\buse\s+(?:your\s+|the\s+)?previous\s+voice\b|\bprevious\s+voice\b/i,
  },
  // Switch to Boy Voice
  {
    kind: 'switch_boy',
    pattern:
      /\b(?:switch|change|turn|swap|go\s+back)\s+(?:to\s+)?(?:a\s+|the\s+|your\s+)?(?:boy|male|man|masculine|guy)(?:'s)?\s+voice\b|\b(?:use|speak\s+(?:in|with)|talk\s+(?:in|with|like))\s+(?:a\s+|the\s+|your\s+)?(?:boy|male|man|masculine|guy)(?:'s)?\s+voice\b|\bboy\s+voice\s*(?:please|now)?$/i,
  },
  // Switch to Girl Voice
  {
    kind: 'switch_girl',
    pattern:
      /\b(?:switch|change|turn|swap|go\s+back)\s+(?:to\s+)?(?:a\s+|the\s+|your\s+)?(?:girl|female|woman|feminine|lady)(?:'s)?\s+voice\b|\b(?:use|speak\s+(?:in|with)|talk\s+(?:in|with|like))\s+(?:a\s+|the\s+|your\s+)?(?:girl|female|woman|feminine|lady)(?:'s)?\s+voice\b|\bgirl\s+voice\s*(?:please|now)?$/i,
  },
  // Toggle / change voice without specifying gender
  {
    kind: 'toggle_voice',
    pattern:
      /\b(?:change|switch|swap|toggle)\s+(?:your\s+|the\s+)?voice\b/i,
  },
  // Use normal voice (resets deeper/softer modifier)
  {
    kind: 'normal_voice',
    pattern:
      /\b(?:use|switch\s+to|go\s+back\s+to|return\s+to)\s+(?:your\s+|the\s+)?normal\s+voice\b|\breset\s+(?:your\s+)?voice(?:\s+tone)?\b|\bspeak\s+normally\b/i,
  },
  // Deeper voice modifier
  {
    kind: 'deeper_voice',
    pattern:
      /\b(?:speak|talk)\s+(?:in\s+|with\s+)?a\s+deeper\s+(?:voice|tone)\b|\buse\s+a\s+deeper\s+(?:voice|tone)\b|\bdeeper\s+voice\b/i,
  },
  // Softer voice modifier
  {
    kind: 'softer_voice',
    pattern:
      /\b(?:speak|talk)\s+(?:in\s+|with\s+)?a\s+softer\s+(?:voice|tone)\b|\buse\s+a\s+softer\s+(?:voice|tone)\b|\bsofter\s+voice\b|\bspeak\s+(?:more\s+)?(?:softly|gently)\b/i,
  },
  // Conversational speed adjustments
  {
    kind: 'faster_voice',
    pattern: /\b(?:speak|talk)\s+(?:a\s+bit\s+|a\s+little\s+)?faster\b/i,
  },
  {
    kind: 'slower_voice',
    pattern: /\b(?:speak|talk)\s+(?:a\s+bit\s+|a\s+little\s+)?slower\b/i,
  },
  {
    kind: 'normal_speed',
    pattern: /\b(?:speak|talk)\s+at\s+normal\s+speed\b|\bnormal\s+speaking\s+speed\b/i,
  },
];

/**
 * Recognizes natural-language voice commands and computes the exact next UnifiedVoiceState
 * without any page refresh or restart.
 */
export function parseVoiceCommand(
  rawInput: unknown,
  currentState: UnifiedVoiceState
): ParsedVoiceCommandResult {
  const input = safeTrim(rawInput);
  if (!input) {
    return { matched: false, nextState: currentState };
  }

  for (const rule of VOICE_COMMAND_RULES) {
    const match = input.match(rule.pattern);
    if (!match) continue;

    // Ignore questions ABOUT voices (e.g. "Why did you change your voice earlier?")
    if (/^(?:why|how|when|did\s+you|do\s+you|what)\b/i.test(input)) {
      continue;
    }

    const remainingPrompt = extractRemainingPrompt(input, match);

    switch (rule.kind) {
      case 'switch_boy': {
        const prev = currentState.activeVoiceId === 'Puck' ? currentState.previousVoiceId : currentState.activeVoiceId;
        const nextState: UnifiedVoiceState = {
          ...currentState,
          activeVoiceId: 'Puck',
          previousVoiceId: prev,
        };
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: 'Got it, I switched to my boy voice. What would you like to talk about?',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'switch_girl': {
        const prev = currentState.activeVoiceId === 'Kore' ? currentState.previousVoiceId : currentState.activeVoiceId;
        const nextState: UnifiedVoiceState = {
          ...currentState,
          activeVoiceId: 'Kore',
          previousVoiceId: prev,
        };
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: 'Sure thing, I switched to my girl voice. How can I help you?',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'toggle_voice': {
        const target: CanonicalVoiceId = currentState.activeVoiceId === 'Kore' ? 'Puck' : 'Kore';
        const nextState: UnifiedVoiceState = {
          ...currentState,
          activeVoiceId: target,
          previousVoiceId: currentState.activeVoiceId,
        };
        const label = target === 'Puck' ? 'boy voice' : 'girl voice';
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: `Alright, I switched to my ${label}. Ready whenever you are.`,
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'previous_voice': {
        const target =
          currentState.previousVoiceId !== currentState.activeVoiceId
            ? currentState.previousVoiceId
            : currentState.activeVoiceId === 'Kore'
              ? 'Puck'
              : 'Kore';
        const nextState: UnifiedVoiceState = {
          ...currentState,
          activeVoiceId: target,
          previousVoiceId: currentState.activeVoiceId,
        };
        const label = target === 'Puck' ? 'boy voice' : 'girl voice';
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: `Back to my ${label}. Let us pick up right where we left off.`,
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'normal_voice': {
        const nextState: UnifiedVoiceState = {
          ...currentState,
          toneModifier: 'normal',
          speechRate: 1.0,
        };
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: 'Back to my natural everyday voice.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'deeper_voice': {
        const nextState: UnifiedVoiceState = {
          ...currentState,
          toneModifier: 'deeper',
        };
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: 'Alright, speaking in a deeper, grounded tone now.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'softer_voice': {
        const nextState: UnifiedVoiceState = {
          ...currentState,
          toneModifier: 'softer',
        };
        return {
          matched: true,
          commandKind: rule.kind,
          nextState,
          confirmationReply: 'Okay, I will speak more softly and gently now.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'faster_voice': {
        const nextRate = Math.min(1.5, Math.round((currentState.speechRate + 0.2) * 100) / 100);
        return {
          matched: true,
          commandKind: rule.kind,
          nextState: { ...currentState, speechRate: nextRate },
          confirmationReply: 'Picking up the pace for you now.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'slower_voice': {
        const nextRate = Math.max(0.75, Math.round((currentState.speechRate - 0.15) * 100) / 100);
        return {
          matched: true,
          commandKind: rule.kind,
          nextState: { ...currentState, speechRate: nextRate },
          confirmationReply: 'Slowing down so every word is easy to follow.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
      case 'normal_speed': {
        return {
          matched: true,
          commandKind: rule.kind,
          nextState: { ...currentState, speechRate: 1.0 },
          confirmationReply: 'Back to normal speaking speed.',
          remainingPrompt: remainingPrompt || undefined,
        };
      }
    }
  }

  return { matched: false, nextState: currentState };
}

/**
 * Speech / Singing / Dialogue Model Router.
 * Routes singing requests to the dedicated singing-model endpoint (NEVER ordinary TTS pretending to sing),
 * dialogue performances to expressive dramatic TTS, and natural speech to conversational TTS.
 */
export function classifyVoicePerformanceRoute(rawPrompt: unknown): VoicePerformanceClassification {
  const text = safeTrim(rawPrompt);
  if (!text) return { route: 'conversation' };

  // 1. Dedicated Singing Route
  if (
    /\b(?:sing(?:\s+(?:me|us|for\s+me))?(?:\s+[\w&-]+){0,5}\s+(?:song|melody|tune|verse|chorus|lullaby|rap|track|ballad|hook)|sing\s+in\s+(?:kannada|hindi|telugu|tamil|malayalam|english)|(?:compose|create|generate|write\s+and\s+sing)(?:\s+(?:me|us))?(?:\s+[\w&-]+){0,4}\s+(?:song|rap|lullaby|ballad))\b/i.test(
      text
    )
  ) {
    const genreMatch = text.match(
      /\b(pop|rock|rap|hip[\s-]?hop|classical|folk|lofi|lo-fi|jazz|r&b|acoustic|cinematic|melody|lullaby|romantic|sad|happy|devotional|carnatic|filmi)\b/i
    );
    return {
      route: 'singing',
      expressionHint: 'singing',
      genreHint: genreMatch?.[1]?.toLowerCase() ?? 'melodic acoustic pop',
    };
  }

  // 2. Expressive Dialogue / Performance Route
  if (
    /\b(?:comedy\s+(?:dialogue|monologue|skit|bit)|funny\s+(?:dialogue|monologue)|stand[\s-]?up\s+joke|make\s+me\s+laugh)\b/i.test(
      text
    )
  ) {
    return { route: 'dialogue', expressionHint: 'comedy' };
  }
  if (
    /\b(?:emotional\s+monologue|crying\s+scene|heartbreaking\s+dialogue|sad\s+monologue)\b/i.test(text)
  ) {
    return { route: 'dialogue', expressionHint: 'sadness' };
  }
  if (/\b(?:whisper|secretly|quietly\s+tell\s+me)\b/i.test(text)) {
    return { route: 'dialogue', expressionHint: 'whisper' };
  }
  if (/\b(?:motivational\s+speech|inspire\s+me|motivate\s+me|pep\s+talk)\b/i.test(text)) {
    return { route: 'dialogue', expressionHint: 'confidence' };
  }
  if (/\b(?:narrate\s+a\s+story|tell\s+me\s+a\s+story|bedtime\s+story|storytelling)\b/i.test(text)) {
    return { route: 'dialogue', expressionHint: 'storytelling' };
  }
  if (
    /\b(?:cinematic\s+dialogue|dramatic\s+(?:dialogue|movie\s+dialogue|monologue|performance)|act\s+like|character\s+performance|movie\s+dialogue|mass\s+dialogue|deliver\s+a\s+dialogue|perform\s+a\s+dialogue)\b/i.test(
      text
    )
  ) {
    return { route: 'dialogue', expressionHint: 'dramatic_dialogue' };
  }

  return { route: 'conversation' };
}
