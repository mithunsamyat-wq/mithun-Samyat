/**
 * OMNARIS Cloud-Orchestrated Visual Emotion, Screen Reaction & Language Lock Engine.
 *
 * Pure TypeScript, zero external dependencies, Node ESM `.ts`-safe.
 *
 * Connects:
 *   LLM Intelligence -> Context Understanding -> Emotion Classification ->
 *   Voice Expression -> Visual Emoji & Screen Reaction Engine.
 *
 * Rules:
 *  - Never claims an emotion or fires a visual reaction without genuine contextual evidence.
 *  - Parses optional LLM-emitted leading metadata tag `[[EMO:...|REACT:...|LANG:...]]`
 *    cleanly while streaming (zero extra API calls, zero latency penalty, never shown or spoken).
 *  - Supports English, Kannada/Kanglish, Telugu/Tenglish, and Hindi/Hinglish sticky language lock.
 */

import type { DetectedInputLanguage } from './omnarisPersonalityCore.ts';
import type { EmotionalIntelligencePlan } from './omnarisEmotionalIntelligenceEngine.ts';
import type { VoiceExpressionType } from './voiceExpressionEngine.ts';

export type VisualEmotionCategory =
  | 'neutral'
  | 'laughing'
  | 'happy'
  | 'excited'
  | 'angry'
  | 'surprised'
  | 'sad'
  | 'playful_dismiss';

export type ScreenReactionType = 'none' | 'shake' | 'bounce' | 'pulse' | 'pop';

export type EmojiMotionStyle = 'none' | 'fall' | 'float';

export interface VisualReactionPlan {
  emotion: VisualEmotionCategory;
  confidence: number;
  screenReaction: ScreenReactionType;
  emojiMotion: EmojiMotionStyle;
  emojis: string[];
  /** Number of lightweight GPU-animated particles (0 when neutral / low confidence) */
  particleCount: number;
  /** Playful dismissal / space-giving card with New Chat CTA */
  showDismissalCard: boolean;
  dismissalMessage: string | null;
  /** Suggested TTS expression aligned with the visual reaction */
  recommendedVoiceExpression: VoiceExpressionType;
  /** True when the cloud LLM itself emitted the metadata directive */
  source: 'llm_directive' | 'contextual_analysis' | 'none';
}

export interface ParsedLlmVisualDirective {
  emotion: VisualEmotionCategory | null;
  reaction: ScreenReactionType | null;
  language: string | null;
}

const VALID_EMOTIONS = new Set<VisualEmotionCategory>([
  'neutral',
  'laughing',
  'happy',
  'excited',
  'angry',
  'surprised',
  'sad',
  'playful_dismiss',
]);

const VALID_REACTIONS = new Set<ScreenReactionType>(['none', 'shake', 'bounce', 'pulse', 'pop']);

const DISMISSAL_OR_SPACE_RE =
  /\b(don'?t want to talk|dont want to talk|stop talking to me|leave me alone|go away|not in the mood|don'?t talk to me|dont talk to me|shut up|muchu bayi|muchubayi|bayi muchu|baayi muchu|buildup kodbeda|loafer|laofer|get lost|bye forever|i hate talking to you|talk later bye|don'?t like you|dont like you)\b/i;

const PLAYFUL_DISMISSAL_SIGNALS_RE =
  /\b(muchu bayi|muchubayi|bayi muchu|baayi muchu|buildup kodbeda|loafer|laofer|shut up|don'?t want to talk|dont want to talk|don'?t talk to me|dont talk to me|not in the mood|don'?t like you|dont like you)\b/i;

const LAUGHTER_TEXT_RE =
  /\b(haha|hahaha|hehe|hehehe|lmao|rofl|hilarious|cracking up|so funny|made me laugh|dead laughing)\b|😂|🤣|😆|<laugh>/i;

const ANGER_TEXT_RE =
  /\b(furious|so angry|pissed off|annoying|fed up|idiotic|hate this|stupid|frustrated|mad at|kopa|chiraku|gussa)\b|😠|😤|💢/i;

const SURPRISE_TEXT_RE =
  /\b(wait,?\s*what|no way|seriously\?!|whoa|unbelievable|mind blown|plot twist|shocking|oh my god|omg|actually\?!)\b|😮|🤯|<gasp>/i;

const EXCITED_TEXT_RE =
  /\b(woohoo|let'?s go|lets go|amazing news|awesome|crushed it|nailed it|so excited|incredible|sakkath|semma|adipoli|keka|super happy|celebrate)\b|🔥|🚀|🎉/i;

const SAD_TEXT_RE =
  /\b(i'?m sorry you'?re going through|that hurts|heartbreaking|feeling down|crying|tears|lonely|exhausted|rough day|bejaar|bejar|baadha|dukha|dukh|manasu baledu|here for you)\b|🥺|💧/i;

const HAPPY_TEXT_RE =
  /\b(glad to hear|love that|wonderful|that'?s awesome|happy for you|cheers|great job|brilliant|chennagide|baagundi|badhiya|mast)\b|😄|😊|💛/i;

/**
 * Streaming parser that cleanly strips an optional leading `[[EMO:...|REACT:...|LANG:...]]`
 * cloud-intelligence directive from LLM token deltas so it NEVER flickers in captions
 * and NEVER reaches TTS.
 */
export class LiveVoiceDirectiveStripper {
  private decided = false;
  private buffer = '';
  private parsed: ParsedLlmVisualDirective | null = null;
  private readonly maxHeaderChars = 96;

  push(delta: string): { text: string; directive: ParsedLlmVisualDirective | null } {
    if (!delta) return { text: '', directive: null };
    if (this.decided) {
      return { text: delta, directive: null };
    }

    this.buffer += delta;
    const trimmedStart = this.buffer.trimStart();

    // If the very first non-whitespace character is not '[', flush immediately with 0 delay!
    if (trimmedStart.length > 0 && !trimmedStart.startsWith('[')) {
      this.decided = true;
      const out = this.buffer;
      this.buffer = '';
      return { text: out, directive: null };
    }

    // If we have at least 2 non-space chars and it's not '[[', flush immediately
    if (trimmedStart.length >= 2 && !trimmedStart.startsWith('[[')) {
      this.decided = true;
      const out = this.buffer;
      this.buffer = '';
      return { text: out, directive: null };
    }

    const closeIdx = this.buffer.indexOf(']]');
    if (closeIdx !== -1) {
      const openIdx = this.buffer.indexOf('[[');
      const tagContent = this.buffer.slice(openIdx + 2, closeIdx);
      this.parsed = parseDirectiveTagBody(tagContent);
      const remainder = this.buffer.slice(closeIdx + 2).replace(/^\s+/, '');
      this.decided = true;
      this.buffer = '';
      return { text: remainder, directive: this.parsed };
    }

    // Safety cap: if malformed bracket runs past 96 chars without closing, release immediately
    if (this.buffer.length >= this.maxHeaderChars) {
      this.decided = true;
      const out = this.buffer;
      this.buffer = '';
      return { text: out, directive: null };
    }

    return { text: '', directive: null };
  }

  flush(): { text: string; directive: ParsedLlmVisualDirective | null } {
    if (this.decided) return { text: '', directive: null };
    this.decided = true;
    const out = this.buffer;
    this.buffer = '';
    return { text: out, directive: this.parsed };
  }

  getParsedDirective(): ParsedLlmVisualDirective | null {
    return this.parsed;
  }
}

export function stripLeadingVisualDirective(text: string): {
  cleanText: string;
  directive: ParsedLlmVisualDirective | null;
} {
  const stripper = new LiveVoiceDirectiveStripper();
  const a = stripper.push(text || '');
  const b = stripper.flush();
  return {
    cleanText: (a.text + b.text).trim(),
    directive: a.directive ?? b.directive ?? stripper.getParsedDirective(),
  };
}

function parseDirectiveTagBody(body: string): ParsedLlmVisualDirective {
  let emotion: VisualEmotionCategory | null = null;
  let reaction: ScreenReactionType | null = null;
  let language: string | null = null;

  const parts = body.split('|');
  for (const part of parts) {
    const [rawKey, rawVal] = part.split(':').map((s) => (s || '').trim());
    if (!rawKey || !rawVal) continue;
    const key = rawKey.toUpperCase();
    const val = rawVal.toLowerCase();
    if (key === 'EMO' && VALID_EMOTIONS.has(val as VisualEmotionCategory)) {
      emotion = val as VisualEmotionCategory;
    } else if (key === 'REACT' && VALID_REACTIONS.has(val as ScreenReactionType)) {
      reaction = val as ScreenReactionType;
    } else if (key === 'LANG') {
      language = val;
    }
  }
  return { emotion, reaction, language };
}

function buildVisualSpecForEmotion(
  emotion: VisualEmotionCategory,
  confidence: number,
  source: VisualReactionPlan['source'],
  explicitReaction?: ScreenReactionType | null,
  isPlayfulUserPushback = false
): VisualReactionPlan {
  if (emotion === 'neutral' || confidence < 0.45) {
    return {
      emotion: 'neutral',
      confidence,
      screenReaction: 'none',
      emojiMotion: 'none',
      emojis: [],
      particleCount: 0,
      showDismissalCard: false,
      dismissalMessage: null,
      recommendedVoiceExpression: 'calmness',
      source: 'none',
    };
  }

  switch (emotion) {
    case 'playful_dismiss':
      return {
        emotion: 'playful_dismiss',
        confidence,
        screenReaction: explicitReaction && explicitReaction !== 'none' ? explicitReaction : 'shake',
        emojiMotion: 'fall',
        emojis: ['😂', '😤', '👋', '✨'],
        particleCount: 10,
        showDismissalCard: true,
        dismissalMessage: isPlayfulUserPushback
          ? "Okay, I'll give you some space. Start a new chat whenever you're ready!"
          : "Hey! I'm not in the mood for this conversation right now. Let's start fresh! 😂",
        recommendedVoiceExpression: 'playfulness',
        source,
      };
    case 'laughing':
      return {
        emotion: 'laughing',
        confidence,
        screenReaction: explicitReaction ?? 'bounce',
        emojiMotion: 'float',
        emojis: ['😂', '🤣', '😆'],
        particleCount: 12,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'genuine_laughter',
        source,
      };
    case 'happy':
      return {
        emotion: 'happy',
        confidence,
        screenReaction: explicitReaction ?? 'none',
        emojiMotion: 'float',
        emojis: ['😄', '✨', '🎉', '💛'],
        particleCount: 10,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'happiness',
        source,
      };
    case 'excited':
      return {
        emotion: 'excited',
        confidence,
        screenReaction: explicitReaction ?? 'pulse',
        emojiMotion: 'float',
        emojis: ['🔥', '⚡', '🚀', '✨'],
        particleCount: 12,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'excitement',
        source,
      };
    case 'angry':
      return {
        emotion: 'angry',
        confidence,
        screenReaction: explicitReaction ?? 'shake',
        emojiMotion: 'fall',
        emojis: ['😠', '😤', '💢'],
        particleCount: 12,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'mild_frustration',
        source,
      };
    case 'surprised':
      return {
        emotion: 'surprised',
        confidence,
        screenReaction: explicitReaction ?? 'pop',
        emojiMotion: 'float',
        emojis: ['😮', '🤯', '✨'],
        particleCount: 10,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'surprise',
        source,
      };
    case 'sad':
      return {
        emotion: 'sad',
        confidence,
        screenReaction: 'none',
        emojiMotion: 'fall',
        emojis: ['🥺', '💙', '💧'],
        particleCount: 8,
        showDismissalCard: false,
        dismissalMessage: null,
        recommendedVoiceExpression: 'empathy',
        source,
      };
  }
}

/**
 * Combines cloud LLM directive (primary) with contextual emotional intelligence
 * (secondary verification) so visual emotions and screen reactions are genuinely
 * grounded in conversational context and never fire randomly.
 */
export function resolveVisualReactionPlan(params: {
  userPrompt: string;
  replyText?: string;
  llmDirective?: ParsedLlmVisualDirective | null;
  emotionalPlan?: EmotionalIntelligencePlan | null;
}): VisualReactionPlan {
  const prompt = (params.userPrompt || '').trim();
  const reply = (params.replyText || '').trim();
  const combined = `${prompt} ${reply}`.trim();
  const isDismissalContext = DISMISSAL_OR_SPACE_RE.test(prompt);
  const isPlayfulPushback = PLAYFUL_DISMISSAL_SIGNALS_RE.test(prompt);

  // 1. Cloud LLM directive takes priority when valid and specific
  if (params.llmDirective?.emotion) {
    if (params.llmDirective.emotion === 'playful_dismiss' || isDismissalContext) {
      return buildVisualSpecForEmotion(
        'playful_dismiss',
        0.92,
        params.llmDirective.emotion === 'playful_dismiss' ? 'llm_directive' : 'contextual_analysis',
        params.llmDirective.reaction ?? 'shake',
        isPlayfulPushback
      );
    }
    return buildVisualSpecForEmotion(
      params.llmDirective.emotion,
      params.llmDirective.emotion === 'neutral' ? 0.2 : 0.88,
      'llm_directive',
      params.llmDirective.reaction,
      isPlayfulPushback
    );
  }

  // 2. Explicit playful dismissal / user asking for space
  if (isDismissalContext) {
    return buildVisualSpecForEmotion('playful_dismiss', 0.9, 'contextual_analysis', 'shake', isPlayfulPushback);
  }

  // 3. Contextual analysis using EmotionalIntelligencePlan + prompt/reply evidence
  const primaryEmo = params.emotionalPlan?.recognition.primaryEmotion;
  const emoConfidence = params.emotionalPlan?.recognition.intensity ?? 0;

  if (LAUGHTER_TEXT_RE.test(reply) || (LAUGHTER_TEXT_RE.test(prompt) && emoConfidence >= 0.5)) {
    return buildVisualSpecForEmotion('laughing', 0.86, 'contextual_analysis', 'bounce');
  }

  if (
    ANGER_TEXT_RE.test(prompt) ||
    (emoConfidence >= 0.65 && (primaryEmo === 'anger' || primaryEmo === 'frustration' || primaryEmo === 'irritation'))
  ) {
    return buildVisualSpecForEmotion('angry', Math.max(0.75, emoConfidence), 'contextual_analysis', 'shake');
  }

  if (
    SURPRISE_TEXT_RE.test(combined) ||
    (emoConfidence >= 0.65 && (primaryEmo === 'wonder' || primaryEmo === 'suspense'))
  ) {
    return buildVisualSpecForEmotion('surprised', Math.max(0.72, emoConfidence), 'contextual_analysis', 'pop');
  }

  if (
    EXCITED_TEXT_RE.test(combined) ||
    (emoConfidence >= 0.65 && (primaryEmo === 'excitement' || primaryEmo === 'enthusiasm' || primaryEmo === 'pride'))
  ) {
    return buildVisualSpecForEmotion('excited', Math.max(0.76, emoConfidence), 'contextual_analysis', 'pulse');
  }

  if (
    SAD_TEXT_RE.test(combined) ||
    (emoConfidence >= 0.65 &&
      (primaryEmo === 'sadness' || primaryEmo === 'grief' || primaryEmo === 'loneliness' || primaryEmo === 'disappointment'))
  ) {
    return buildVisualSpecForEmotion('sad', Math.max(0.74, emoConfidence), 'contextual_analysis', 'none');
  }

  if (
    HAPPY_TEXT_RE.test(combined) ||
    (emoConfidence >= 0.65 &&
      (primaryEmo === 'joy' || primaryEmo === 'happiness' || primaryEmo === 'warmth' || primaryEmo === 'gratitude' || primaryEmo === 'amusement' || primaryEmo === 'playfulness'))
  ) {
    return buildVisualSpecForEmotion('happy', Math.max(0.7, emoConfidence), 'contextual_analysis', 'none');
  }

  // Insufficient contextual evidence -> remain cleanly neutral
  return buildVisualSpecForEmotion('neutral', 0.15, 'none');
}

/**
 * Sticky language resolver for automatic English / Kannada / Kanglish / Telugu / Hindi switching.
 * Keeps the active conversation language consistent on short ambiguous follow-ups ("yes", "okay", "why?")
 * and switches cleanly the moment the user speaks in another language.
 */
export function resolveStickyConversationLanguage(params: {
  detected: DetectedInputLanguage;
  prompt: string;
  previousLanguage?: string | null;
  explicitSelectedLanguage?: string | null;
}): string {
  const explicit = (params.explicitSelectedLanguage || '').trim();
  if (explicit && explicit !== 'Auto') {
    return explicit;
  }

  const mapDetected = (d: DetectedInputLanguage): string => {
    switch (d) {
      case 'kannada':
        return 'Kannada';
      case 'kanglish':
        return 'Kanglish';
      case 'telugu':
        return 'Telugu';
      case 'telugu_kannada':
        return 'Kannada';
      case 'hindi':
        return 'Hindi';
      case 'hinglish':
        return 'Hinglish';
      case 'tamil':
        return 'Tamil';
      case 'tanglish':
        return 'Tanglish';
      case 'malayalam':
        return 'Malayalam';
      case 'manglish':
        return 'Manglish';
      default:
        return 'English';
    }
  };

  // Non-English detection always switches cleanly immediately
  if (params.detected !== 'english' && params.detected !== 'other') {
    return mapDetected(params.detected);
  }

  // On very short ambiguous follow-ups ("ok", "hmm", "yes", "haha", "why?"), keep the previous conversation language
  const words = (params.prompt || '').trim().split(/\s+/).filter(Boolean);
  const isAmbiguousShortFollowUp =
    words.length <= 2 && /^(ok|okay|hmm|hm|yes|yeah|no|haha|hehe|why|what|really|nice|cool|fine|sure|bye)\W*$/i.test(words[0] || '');

  if (isAmbiguousShortFollowUp && params.previousLanguage && params.previousLanguage !== 'Auto') {
    return params.previousLanguage;
  }

  return 'English';
}
