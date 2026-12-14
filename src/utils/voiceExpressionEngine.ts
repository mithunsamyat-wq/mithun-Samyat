/**
 * MODULE 11 — OMNARIS Emotional Voice Expression & Natural Vocal Burst Engine.
 *
 * Pure TypeScript, zero external dependencies, Node ESM `.ts`-safe.
 *
 * Pipeline:
 *   Conversation Context -> Emotion Classification (27 Expressions) ->
 *   Vocal Behaviour Detection (<laugh> / <breath> / <gasp>) ->
 *   Speech Parameter Generation -> Provider-Aware Formatting -> Voice Synthesis
 *
 * Honesty & Safety Rule:
 *   All vocal expressions, laughter, sighs, gasps, storytelling, and lyrical recitals
 *   are AI-generated speech modulations via Gemini 3.8 TTS `speechMetadata.style` and
 *   native `<laugh>` / `<breath>` / `<gasp>` tags (where supported), never genuine
 *   biological human feelings and never fake spliced audio clips.
 */

import { safeTrim } from './liveVoiceIdentity.ts';

export type VoiceExpressionType =
  | 'happiness'
  | 'excitement'
  | 'genuine_laughter'
  | 'soft_laughter'
  | 'giggles'
  | 'surprise'
  | 'curiosity'
  | 'sadness'
  | 'empathy'
  | 'compassion'
  | 'concern'
  | 'calmness'
  | 'confidence'
  | 'seriousness'
  | 'suspense'
  | 'wonder'
  | 'storytelling'
  | 'character_voice'
  | 'confusion'
  | 'sarcasm'
  | 'playfulness'
  | 'humour'
  | 'comedy'
  | 'singing'
  | 'dramatic_dialogue'
  | 'mild_frustration'
  | 'whisper';

export type LaughterFrequency = 'off' | 'subtle' | 'natural' | 'playful';
export type DeliveryEnergy = 'calm' | 'balanced' | 'energetic';
export type SpeechDeliveryMode = 'expressive' | 'neutral';
export type SupportedVocalBurstTag = '<laugh>' | '<breath>' | '<gasp>' | null;

export interface VoiceExpressionSettings {
  intensity: number; // 0 to 100
  speakingSpeed: number; // 0.75 to 1.5
  expressiveness: number; // 0 to 100
  laughterFrequency: LaughterFrequency;
  deliveryEnergy: DeliveryEnergy;
  speechMode: SpeechDeliveryMode;
}

export const VOICE_EXPRESSION_STORAGE_KEY = 'olymgate_voice_expression_settings_v1';

export const DEFAULT_VOICE_EXPRESSION_SETTINGS: VoiceExpressionSettings = {
  intensity: 72,
  speakingSpeed: 1.0,
  expressiveness: 75,
  laughterFrequency: 'natural',
  deliveryEnergy: 'balanced',
  speechMode: 'expressive',
};

export const ALL_VOICE_EXPRESSIONS: Array<{
  id: VoiceExpressionType;
  label: string;
  sampleLine: string;
}> = [
  { id: 'happiness', label: 'Happiness', sampleLine: 'That turned out awesome, nice work!' },
  { id: 'excitement', label: 'Excitement', sampleLine: 'Wait, you actually cracked it? That is huge!' },
  { id: 'genuine_laughter', label: 'Genuine Laughter', sampleLine: 'Okay, that comeback actually caught me off guard!' },
  { id: 'soft_laughter', label: 'Soft Laughter', sampleLine: 'Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu.' },
  { id: 'giggles', label: 'Giggles', sampleLine: 'Honestly, that was way funnier than it had any right to be.' },
  { id: 'surprise', label: 'Surprise', sampleLine: 'Hold on, wait a second — did that really just happen?' },
  { id: 'curiosity', label: 'Curiosity', sampleLine: 'Ooh, interesting — what made you think of that angle?' },
  { id: 'sadness', label: 'Sadness', sampleLine: 'I know that hurts, and it makes complete sense to feel heavy right now.' },
  { id: 'empathy', label: 'Empathy', sampleLine: 'Take a slow breath. You do not have to carry all of this at once.' },
  { id: 'compassion', label: 'Compassion', sampleLine: 'Be gentle with yourself tonight — healing takes time, and you deserve peace.' },
  { id: 'concern', label: 'Concern', sampleLine: 'Hey, are you okay? That sounds like a lot to deal with on your own.' },
  { id: 'calmness', label: 'Calmness', sampleLine: 'Let us take this step by step, calmly and clearly.' },
  { id: 'confidence', label: 'Confidence', sampleLine: 'Here is the exact architecture and why it scales cleanly.' },
  { id: 'seriousness', label: 'Seriousness', sampleLine: 'Focus closely on this safety constraint before deploying.' },
  { id: 'suspense', label: 'Suspense', sampleLine: 'Silence fell across the corridor — and then, slowly, the locked door began to turn.' },
  { id: 'wonder', label: 'Wonder', sampleLine: 'Imagine standing beneath a billion ancient stars — every flicker older than human history.' },
  { id: 'storytelling', label: 'Storytelling', sampleLine: 'Once upon a monsoon evening in Bengaluru, a quiet lamp stayed lit until dawn.' },
  { id: 'character_voice', label: 'Character Voice', sampleLine: 'Ahoy, curious traveler — step aboard, and I will show you the compass that never lies!' },
  { id: 'confusion', label: 'Confusion', sampleLine: 'Wait, let me double-check — did you mean the first version or the updated one?' },
  { id: 'sarcasm', label: 'Sarcasm', sampleLine: 'Oh sure, skipping sleep at 3 AM is definitely a flawless master plan.' },
  { id: 'playfulness', label: 'Playfulness', sampleLine: 'Nice try dodging homework, macha — five more minutes and then you win.' },
  { id: 'humour', label: 'Humour', sampleLine: 'Honestly, even my debugger needed a coffee break after seeing that bug.' },
  { id: 'comedy', label: 'Comedy & Slang', sampleLine: 'Arey macha, alarm set at six, woke up at ten — Olympic gold medal in snoozing!' },
  { id: 'singing', label: 'Singing & Lyrics', sampleLine: 'Late night coffee, city lights glow — chill maadu macha, let the rhythm flow!' },
  { id: 'dramatic_dialogue', label: 'Cinematic Dialogue', sampleLine: 'Storms do not scare someone who learned to build in the dark — watch what comes next.' },
  { id: 'mild_frustration', label: 'Mild Frustration', sampleLine: 'Ugh, yeah — it is genuinely annoying when the same error pops up twice. Let us crush it.' },
  { id: 'whisper', label: 'Whisper', sampleLine: 'Quick secret tip — check the edge case before anyone else notices.' },
];

export interface SpeechExpressionPlan {
  expression: VoiceExpressionType;
  label: string;
  /** Provider-safe Gemini 3.8 TTS `speechMetadata.style` direction */
  stylePrompt: string;
  /** Recommended TTS model: `gemini-3.8-flash-tts` when expressive/vocal cues are active */
  recommendedTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  /** Effective playback rate multiplier */
  playbackRate: number;
  /** Browser fallback pitch (0.8 to 1.2) */
  browserPitch: number;
  /** Pause emphasis hint */
  pauseRhythm: 'short' | 'natural' | 'reflective';
  /** Whether a subtle native `<laugh>` vocal cue is appropriate for this text */
  includeNaturalLaughterCue: boolean;
  /** Native Gemini 3.8 Flash TTS vocal burst tag applied (`<laugh>`, `<breath>`, `<gasp>`, or null) */
  vocalBurstTag: SupportedVocalBurstTag;
  /** Text prepared for expressive TTS (never mutates displayed text) */
  formattedSpeechText: string;
  /** Honest AI-generated disclosure string */
  aiExpressionNotice: string;
}

export function normalizeVoiceExpressionSettings(raw: unknown): VoiceExpressionSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_VOICE_EXPRESSION_SETTINGS };
  const obj = raw as Partial<VoiceExpressionSettings>;
  const clampPct = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : fb;
  const speed =
    typeof obj.speakingSpeed === 'number' && Number.isFinite(obj.speakingSpeed)
      ? Math.min(1.5, Math.max(0.75, Math.round(obj.speakingSpeed * 100) / 100))
      : DEFAULT_VOICE_EXPRESSION_SETTINGS.speakingSpeed;
  const laughValid = new Set<LaughterFrequency>(['off', 'subtle', 'natural', 'playful']);
  const energyValid = new Set<DeliveryEnergy>(['calm', 'balanced', 'energetic']);
  const modeValid = new Set<SpeechDeliveryMode>(['expressive', 'neutral']);

  return {
    intensity: clampPct(obj.intensity, DEFAULT_VOICE_EXPRESSION_SETTINGS.intensity),
    speakingSpeed: speed,
    expressiveness: clampPct(obj.expressiveness, DEFAULT_VOICE_EXPRESSION_SETTINGS.expressiveness),
    laughterFrequency: laughValid.has(obj.laughterFrequency as LaughterFrequency)
      ? (obj.laughterFrequency as LaughterFrequency)
      : DEFAULT_VOICE_EXPRESSION_SETTINGS.laughterFrequency,
    deliveryEnergy: energyValid.has(obj.deliveryEnergy as DeliveryEnergy)
      ? (obj.deliveryEnergy as DeliveryEnergy)
      : DEFAULT_VOICE_EXPRESSION_SETTINGS.deliveryEnergy,
    speechMode: modeValid.has(obj.speechMode as SpeechDeliveryMode)
      ? (obj.speechMode as SpeechDeliveryMode)
      : DEFAULT_VOICE_EXPRESSION_SETTINGS.speechMode,
  };
}

export function loadVoiceExpressionSettings(): VoiceExpressionSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_VOICE_EXPRESSION_SETTINGS };
  try {
    const raw = localStorage.getItem(VOICE_EXPRESSION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_EXPRESSION_SETTINGS };
    return normalizeVoiceExpressionSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_VOICE_EXPRESSION_SETTINGS };
  }
}

export function saveVoiceExpressionSettings(settings: VoiceExpressionSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      VOICE_EXPRESSION_STORAGE_KEY,
      JSON.stringify(normalizeVoiceExpressionSettings(settings))
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Classifies the right emotional vocal expression from conversation context & assistant reply.
 */
export function classifyVoiceExpression(params: {
  text: string;
  userPrompt?: string;
  conversationContext?: string;
  forcedExpression?: VoiceExpressionType;
}): VoiceExpressionType {
  if (params?.forcedExpression) return params.forcedExpression;
  const text = safeTrim(params?.text);
  const prompt = safeTrim(params?.userPrompt);
  const historyCtx = safeTrim(params?.conversationContext);
  const combined = `${prompt}\n${text}`.toLowerCase();
  const replyLower = text.toLowerCase();

  if (/\b(whisper|quietly|secret tip|psst|shh)\b/.test(combined)) return 'whisper';
  if (
    /\b(compassion|be gentle with yourself|be kind to yourself|you deserve peace|healing takes time|deeply sorry for your loss|gently hold space|rest your mind)\b/.test(
      combined
    )
  ) {
    return 'compassion';
  }
  if (
    /\b(sorry to hear|here for you|take a breath|tough day|feel heavy|you are not alone|it hurts|bejaar|sad|heartbroken|overwhelmed|manasu baledu|baadha|tension ga undi|tension aagthide|stressed out|kavala padatha|sankadam)\b/.test(
      combined
    )
  ) {
    return /\b(loss|grief|miss them|heartbroken|crying|tears|sobbing)\b/.test(combined)
      ? 'sadness'
      : 'empathy';
  }
  if (
    /\b(are you okay|careful|worried|anxious|nervous|make sure you stay safe|sounds risky|tight deadline|don't burn out|take care of yourself|bhaya|bayam|pedi)\b/.test(
      combined
    )
  ) {
    return 'concern';
  }
  if (
    /\b(sing|song|lyrics|melody|chorus|rap for me|hum a tune|paadu|haadu|gaana|paattu|la la la|na na na)\b/i.test(
      prompt
    ) ||
    /🎵|🎶|♪|♫/.test(text) ||
    /\b(la la la|na na na|oh yeah, feel the beat|let the rhythm flow)\b/i.test(replyLower)
  ) {
    return 'singing';
  }
  if (
    /\b(tell me a story|narrate a story|bedtime story|short story|storytelling|narrate this|once upon a time|folk tale|story about)\b/i.test(
      prompt
    ) ||
    /\b(once upon a|long ago in|under a quiet sky|under a pale moon|in a quiet village)\b/i.test(
      replyLower
    )
  ) {
    return 'storytelling';
  }
  if (
    /\b(character voice|speak like a|talk like a|act as a|roleplay as|do a pirate|do a detective|wise elder|villain voice|superhero voice|fictional character|perform as a)\b/i.test(
      prompt
    ) ||
    /\b(ahoy,?\s|step aboard|my dear watson|behold, mortal)\b/i.test(replyLower)
  ) {
    return 'character_voice';
  }
  if (
    /\b(dialogue|dialog|mass dialogue|movie line|cinematic|punch dialogue|dramatic line|say a dialogue|shayari|heroic line|deliver a line|monologue|motivational speech)\b/i.test(
      prompt
    ) ||
    /\b(watch what comes next|remember my name|storms do not scare|when the world sleeps)\b/i.test(
      replyLower
    )
  ) {
    return 'dramatic_dialogue';
  }
  if (
    /\b(comedy|stand-up|standup|funny slang|roast me|crack a joke|tell me a joke|make me laugh|comical|slang comedy)\b/i.test(
      prompt
    ) ||
    /\b(olympic gold medal in|plot twist of the century|punchline|roast|comedy)\b/i.test(replyLower)
  ) {
    return 'comedy';
  }
  if (
    /\b(suspense|thriller|spine-chilling|mystery unfolds|silence fell|locked door|in the shadows|nobody knew what waited|heartbeat raced|creaking sound|eerie)\b/i.test(
      combined
    )
  ) {
    return 'suspense';
  }
  if (
    /\b(breathtaking|in awe|magical wonder|mind-blowing|ancient stars|imagine standing beneath|extraordinary beauty|cosmic wonder|sense of wonder)\b/i.test(
      combined
    )
  ) {
    return 'wonder';
  }
  if (
    /\b(warning|critical|security|danger|important constraint|medical|emergency|do not share|do not ignore|do not expose|do not deploy)\b/.test(
      replyLower
    )
  ) {
    return 'seriousness';
  }
  if (
    /\b(ugh|annoying|frustrating|genuinely annoying|keeps breaking|still failing|chiraku|tale novu|tala novu|sigh)\b/.test(
      replyLower
    )
  ) {
    return 'mild_frustration';
  }
  if (/\b(haha|hahaha|lmao|rofl|cracked me up|bwahaha)\b/.test(replyLower) || /😂|🤣/.test(text)) {
    return 'genuine_laughter';
  }
  if (
    /\b(buildup kodbeda|aythu aythu|modalu ninna kelasa|nice try|caught you|busted|teasing|build-up vaddhu|lite teesko)\b/.test(
      replyLower
    )
  ) {
    return 'soft_laughter';
  }
  if (/\b(hehe|giggle|cute|silly)\b/.test(replyLower)) return 'giggles';
  if (
    /\b(joke|pun|comic|hilarious|funny|plot twist of the|coffee break after seeing)\b/.test(
      replyLower
    )
  ) {
    return 'humour';
  }
  if (
    /\b(yeah right|oh sure|slow clap|definitely a flawless|captain obvious|sarcasm)\b/.test(
      combined
    )
  ) {
    return 'sarcasm';
  }
  if (
    /\b(woah|whoa|wait what|no way|plot twist|surprisingly|unexpected|nijanga|seriously\?!)\b/.test(
      replyLower
    )
  ) {
    return 'surprise';
  }
  if (
    /\b(congrats|congratulations|you nailed it|amazing news|so proud|huge win|sakkath|awesome|keka|superb|semma|adipoli|pwoli|kidilan)\b/.test(
      replyLower
    )
  ) {
    return /\!/.test(text) ? 'excitement' : 'happiness';
  }
  if (
    /\b(wait, did you mean|not quite sure|could you clarify|ambiguous|which one)\b/.test(replyLower)
  ) {
    return 'confusion';
  }
  if (
    /\b(macha|mava|guru|banter|chill maadu|playful|arey|machan|nanba|machane|aliyan|mone)\b/.test(
      combined
    )
  ) {
    return 'playfulness';
  }
  if (
    /\b(algorithm|formula|architecture|equation|step 1|function|theorem|compile|database|quantum|negotiation|strategy)\b/.test(
      replyLower
    )
  ) {
    return 'confidence';
  }
  if (
    safeTrim(text).endsWith('?') ||
    /\b(curious|wonder|what if|interesting angle|how does|tell me more)\b/.test(replyLower)
  ) {
    return 'curiosity';
  }
  if (historyCtx && /\b(sad|stressed|worried|rough day|overwhelmed)\b/i.test(historyCtx)) {
    return 'empathy';
  }
  return 'calmness';
}

const EXPRESSION_META: Record<
  VoiceExpressionType,
  {
    label: string;
    style: string;
    pitch: number;
    rateDelta: number;
    pauseRhythm: 'short' | 'natural' | 'reflective';
    laughterEligible: boolean;
  }
> = {
  happiness: {
    label: 'Happy & Warm',
    style: 'Warm, smiling, naturally happy conversational voice with bright clear phrasing',
    pitch: 1.05,
    rateDelta: 0.03,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  excitement: {
    label: 'Excited & Upbeat',
    style: 'Enthusiastic, lively, energetic human voice with natural celebratory inflection',
    pitch: 1.09,
    rateDelta: 0.07,
    pauseRhythm: 'short',
    laughterEligible: true,
  },
  genuine_laughter: {
    label: 'Warm Laughter',
    style: 'Joyful, genuinely amused conversational voice with natural light laughter and smooth timing',
    pitch: 1.07,
    rateDelta: 0.04,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  soft_laughter: {
    label: 'Playful Chuckle',
    style: 'Witty, friendly, warmly amused voice with a soft chuckle and crisp conversational delivery',
    pitch: 1.04,
    rateDelta: 0.02,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  giggles: {
    label: 'Light Giggle',
    style: 'Lighthearted, playful, smiling voice with a gentle brief giggle and relaxed pace',
    pitch: 1.08,
    rateDelta: 0.03,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  surprise: {
    label: 'Surprised',
    style: 'Expressive, intrigued, naturally surprised conversational inflection with crisp rise in tone',
    pitch: 1.08,
    rateDelta: 0.04,
    pauseRhythm: 'short',
    laughterEligible: false,
  },
  curiosity: {
    label: 'Curious',
    style: 'Engaged, inquisitive, natural questioning intonation that sounds genuinely curious',
    pitch: 1.04,
    rateDelta: 0.0,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  sadness: {
    label: 'Gentle & Somber',
    style: 'Soft, slow, comforting, tender crying-sensitive vocal cadence with gentle breathy pauses and deep respect',
    pitch: 0.93,
    rateDelta: -0.09,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  empathy: {
    label: 'Empathetic & Caring',
    style: 'Warm, calm, reassuring, unhurried supportive human voice with gentle pauses and soft falling cadence',
    pitch: 0.96,
    rateDelta: -0.06,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  compassion: {
    label: 'Deep Compassion',
    style: 'Deeply soothing, unhurried, compassionate human cadence with warm breathy softness, tender pauses, and steady comforting warmth',
    pitch: 0.95,
    rateDelta: -0.07,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  concern: {
    label: 'Attentive & Concerned',
    style: 'Gentle, attentive, genuinely concerned human voice — slightly slower, caring intonation with thoughtful pauses and zero playfulness',
    pitch: 0.95,
    rateDelta: -0.05,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  calmness: {
    label: 'Calm & Natural',
    style: 'Smooth, balanced, natural human conversational voice with realistic pitch variation, relaxed pauses, and non-robotic rhythm',
    pitch: 1.0,
    rateDelta: 0.0,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  confidence: {
    label: 'Focused & Confident',
    style: 'Clear, articulate, confident, steady conversational voice with crisp key-word emphasis and natural pacing (never announcement-like)',
    pitch: 0.99,
    rateDelta: 0.01,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  seriousness: {
    label: 'Serious & Grounded',
    style: 'Measured, grounded, serious, steady voice with deliberate emphasis, thoughtful pauses, and zero playfulness',
    pitch: 0.94,
    rateDelta: -0.04,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  suspense: {
    label: 'Suspense & Tension',
    style: 'Hushed, gripping, suspenseful storytelling cadence in the EXACT SAME locked speaker voice — slow deliberate pauses, taut low-register anticipation, and sharp reveal emphasis',
    pitch: 0.94,
    rateDelta: -0.06,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  wonder: {
    label: 'Wonder & Awe',
    style: 'Warm, luminous, awe-struck human delivery with airy lifted intonation, unhurried reflective phrasing, and vivid sense of discovery',
    pitch: 1.04,
    rateDelta: -0.03,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  storytelling: {
    label: 'Storytelling Narration',
    style: 'Immersive, atmospheric human storyteller cadence in the EXACT SAME locked speaker voice — expressive rhythm shifts, vivid imagery emphasis, natural scene-beat pauses, and warm narrative flow',
    pitch: 1.0,
    rateDelta: -0.03,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  character_voice: {
    label: 'Character Performance',
    style: 'Playful theatrical character delivery with expressive pacing, attitude, and dramatic intonation while STRICTLY keeping the EXACT SAME locked speaker voice identity',
    pitch: 1.03,
    rateDelta: 0.01,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  confusion: {
    label: 'Thoughtful & Clarifying',
    style: 'Naturally puzzled, thoughtful, friendly clarifying intonation with gentle upward inflection',
    pitch: 1.03,
    rateDelta: -0.02,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  sarcasm: {
    label: 'Dry Wit & Sarcasm',
    style: 'Dry, clever, subtly deadpan playful wit with crisp comic pause and warm undertone',
    pitch: 0.97,
    rateDelta: -0.02,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  playfulness: {
    label: 'Playful Banter',
    style: 'Lively, witty, warm best-friend banter with natural rhythmic emphasis and smiling tone',
    pitch: 1.05,
    rateDelta: 0.04,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  humour: {
    label: 'Witty Humour',
    style: 'Light, sparkling, amused conversational timing with crisp setup-to-punchline cadence and warm smile in the voice',
    pitch: 1.05,
    rateDelta: 0.03,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  comedy: {
    label: 'Comedy & Slang',
    style: 'Expressive human stand-up comedy timing in the exact same clean locked voice — cheeky colloquial slang rhythm, playful beat pause before the punchline, witty vocal inflection, and warm amused delivery',
    pitch: 1.04,
    rateDelta: 0.02,
    pauseRhythm: 'natural',
    laughterEligible: true,
  },
  singing: {
    label: 'Lyrical Recital',
    style: 'Melodic, rhythmic, lyrical vocal recital in the EXACT SAME locked speaker voice — flowing musical cadence, rhythmic syllable groove, warm breathy phrasing, and natural colloquial slang flow (expressive spoken-lyrical TTS recital, never switching speaker identity)',
    pitch: 1.04,
    rateDelta: -0.02,
    pauseRhythm: 'natural',
    laughterEligible: false,
  },
  dramatic_dialogue: {
    label: 'Cinematic Dialogue',
    style: 'Captivating, emotionally magnetic cinematic dialogue performance in the EXACT SAME locked speaker voice — rich dramatic pauses, resonant warmth, natural rising intensity on key words, and unforgettable human storytelling cadence',
    pitch: 0.99,
    rateDelta: -0.03,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
  mild_frustration: {
    label: 'Relatable Frustration',
    style: 'Relatable, mildly exasperated yet grounded human tone with realistic sighing rhythm and constructive energy (never harsh or shouting)',
    pitch: 0.96,
    rateDelta: 0.02,
    pauseRhythm: 'short',
    laughterEligible: false,
  },
  whisper: {
    label: 'Soft Whisper',
    style: 'Quiet, close, gentle whisper-like hushed delivery with soft breathy phrasing',
    pitch: 0.95,
    rateDelta: -0.08,
    pauseRhythm: 'reflective',
    laughterEligible: false,
  },
};

function buildSentenceProsodyDirective(
  rawText: string,
  language?: string,
  expression?: VoiceExpressionType,
  userPrompt?: string
): string {
  const cues: string[] = [];
  const combinedLower = `${userPrompt || ''}\n${rawText}`.toLowerCase();

  if (expression === 'singing') {
    cues.push(
      'Sing melodically with smooth musical pitch rises, rhythmic syllable bounce, gentle vocal cadence, and flowing breath phrasing while preserving the exact same single speaker voice'
    );
  } else if (expression === 'comedy') {
    cues.push(
      'Deliver with lively human comedy timing — crisp setup, brief comedic beat before the twist, playful slang bounce, and relaxed conversational charm without forcing fake laughter'
    );
  } else if (expression === 'dramatic_dialogue') {
    cues.push(
      'Deliver like a memorable cinema dialogue — resonant emotional gravity, deliberate pauses at dashes and ellipses, expressive emphasis on the clincher words, and warm human authenticity'
    );
  } else if (expression === 'storytelling') {
    cues.push(
      'Narrate with atmospheric storytelling pacing — gentle scene-setting cadence, expressive intonation on imagery, and unhurried pauses between story beats'
    );
  } else if (expression === 'suspense') {
    cues.push(
      'Hold taut suspenseful pacing — lowered hush, deliberate pauses before reveals, and crisp focused articulation'
    );
  } else if (expression === 'wonder') {
    cues.push(
      'Deliver with warm airy awe and luminous rising curiosity, letting vivid phrases breathe naturally'
    );
  } else if (expression === 'character_voice') {
    cues.push(
      'Deliver with theatrical character energy, crisp expressive timing, and playful attitude while strictly keeping the same locked speaker voice'
    );
  } else if (expression === 'compassion') {
    cues.push(
      'Speak with deeply soothing, unhurried compassionate warmth, soft falling cadences, and gentle comforting pauses'
    );
  } else {
    cues.push(
      'Use spontaneous human conversational rhythm with natural pitch variation, key-word emphasis, and breath pauses — avoid flat monotone or formal announcement cadence'
    );
  }

  // Context-aware vocal performances: crying-style emotional softness, appropriate expressive shout, dramatic laughter
  if (/\b(crying|tears|sobbing|choked up|broken voice)\b/.test(combinedLower) && (expression === 'sadness' || expression === 'dramatic_dialogue')) {
    cues.push('Use tender, slightly trembling, quiet breathy vocal softness appropriate for an emotional crying-style dramatic performance');
  }
  if (
    /\b(shout|roar|rally|charge|victory cry|heroic speech|motivational climax)\b/.test(combinedLower) &&
    (expression === 'dramatic_dialogue' || expression === 'excitement' || expression === 'character_voice')
  ) {
    cues.push('Project bold, high-energy expressive heroic volume cleanly on the climax phrase without harsh clipping');
  }
  if (/\b(dramatic laugh|evil laugh|bwahaha|triumphant laugh)\b/.test(combinedLower)) {
    cues.push('Add a brief theatrical amused laugh cue with crisp comedic poise');
  }

  const trimmed = rawText.trim();
  if (trimmed.includes('—') || trimmed.includes('...') || trimmed.includes(',')) {
    cues.push('Honor natural brief thought pauses at commas and dashes');
  }
  if (trimmed.endsWith('?')) {
    cues.push('Lift intonation naturally at the end of the question');
  } else if (trimmed.includes('!')) {
    cues.push('Deliver energetic upward emphasis cleanly without harsh clipping');
  }
  if (trimmed.length > 180) {
    cues.push('Vary cadence gently across sentences so longer explanations stay engaging');
  }

  const langLower = (language || '').toLowerCase();
  const hasTelugu =
    /[\u0C00-\u0C7F]/.test(trimmed) ||
    /\b(arey|mava|ra|cheppu|sare|sarele|baagundi|bagundi|lite teesko|tension padaku|nijanga|kadha|aipoindi|ayyo|enti|enduku)\b/i.test(
      trimmed
    );
  const hasKannada =
    /[\u0C80-\u0CFF]/.test(trimmed) ||
    /\b(macha|guru|maga|aythu|aaythu|beda|kodbeda|modalu|kelasa|mugisu|sakkath|bejaar|scene illa|chill maadu|nodona|helu)\b/i.test(
      trimmed
    );
  const hasTamil =
    /[\u0B80-\u0BFF]/.test(trimmed) ||
    /\b(machan|nanba|semma|vera level|epdi|irukka|enna aachu|seri|poda|vidu|kavala|romba|vanakkam|thala|machi|da|di)\b/i.test(
      trimmed
    );
  const hasMalayalam =
    /[\u0D00-\u0D7F]/.test(trimmed) ||
    /\b(machane|aliyan|mone|adipoli|pwoli|entha|sughamano|kidilan|chetta|chechi|kuzhappam|pinne alla|njan|sherikkum|namaskaram)\b/i.test(
      trimmed
    );

  if (langLower.includes('tenglish') || langLower.includes('telugu') || hasTelugu) {
    cues.push(
      'Pronounce Telugu words and Telugu-English code-switching with authentic colloquial South Indian rhythm and smooth transitions into English words'
    );
  }
  if (langLower.includes('kanglish') || langLower.includes('kannada') || hasKannada) {
    cues.push(
      'Pronounce Kannada words and Kannada-English code-switching with authentic colloquial Bengaluru conversational cadence and natural English blending'
    );
  }
  if (langLower.includes('tanglish') || langLower.includes('tamil') || hasTamil) {
    cues.push(
      'Pronounce Tamil words and Tamil-English (Tanglish) code-switching with authentic colloquial Chennai/Tamil conversational rhythm and crisp natural English blending'
    );
  }
  if (langLower.includes('manglish') || langLower.includes('malayalam') || hasMalayalam) {
    cues.push(
      'Pronounce Malayalam words and Malayalam-English (Manglish) code-switching with authentic colloquial Kerala conversational melody and smooth English transitions'
    );
  }
  return cues.join('. ');
}

/**
 * Generates the complete provider-aware emotional speech plan for any spoken chunk.
 */
export function buildSpeechExpressionPlan(params: {
  text: string;
  userPrompt?: string;
  conversationContext?: string;
  language?: string;
  settings?: Partial<VoiceExpressionSettings>;
  forcedExpression?: VoiceExpressionType;
  customVoiceStyleHint?: string;
}): SpeechExpressionPlan {
  const settings = normalizeVoiceExpressionSettings(params?.settings);
  const rawText = safeTrim(params?.text);

  if (settings.speechMode === 'neutral') {
    const neutralStyle = [
      'Clear, natural, steady conversational pronunciation with smooth pauses',
      params.language && params.language !== 'Auto'
        ? `Natural native ${params.language} pronunciation`
        : '',
      params.customVoiceStyleHint ? `Voice character: ${params.customVoiceStyleHint}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    return {
      expression: 'calmness',
      label: 'Neutral Natural',
      stylePrompt: neutralStyle,
      recommendedTtsModel: 'gemini-3.8-flash-lite-tts',
      playbackRate: settings.speakingSpeed,
      browserPitch: 1.0,
      pauseRhythm: 'natural',
      includeNaturalLaughterCue: false,
      vocalBurstTag: null,
      formattedSpeechText: rawText,
      aiExpressionNotice: 'AI-generated natural speech (neutral mode).',
    };
  }

  const expression = classifyVoiceExpression({
    text: rawText,
    userPrompt: params.userPrompt,
    conversationContext: params.conversationContext,
    forcedExpression: params.forcedExpression,
  });
  const meta = EXPRESSION_META[expression];
  const intensityScale = settings.intensity / 100;
  const energyRateDelta =
    settings.deliveryEnergy === 'energetic'
      ? 0.05
      : settings.deliveryEnergy === 'calm'
        ? -0.05
        : 0;

  const shouldLaugh =
    meta.laughterEligible &&
    settings.laughterFrequency !== 'off' &&
    settings.expressiveness >= 35 &&
    (expression === 'genuine_laughter' ||
      expression === 'soft_laughter' ||
      expression === 'giggles' ||
      expression === 'comedy' ||
      (settings.laughterFrequency === 'playful' &&
        (expression === 'playfulness' ||
          expression === 'humour' ||
          expression === 'excitement' ||
          expression === 'sarcasm' ||
          expression === 'character_voice')));

  const lowerText = rawText.toLowerCase();
  const shouldGasp =
    !shouldLaugh &&
    settings.expressiveness >= 50 &&
    (expression === 'surprise' || expression === 'suspense' || expression === 'wonder') &&
    /\b(wait what|no way|hold on|whoa|woah|suddenly|gasp|breathtaking|seriously\?!|locked door)\b/i.test(
      lowerText
    );

  const shouldBreath =
    !shouldLaugh &&
    !shouldGasp &&
    settings.expressiveness >= 45 &&
    (expression === 'sadness' ||
      expression === 'compassion' ||
      expression === 'empathy' ||
      expression === 'mild_frustration' ||
      expression === 'storytelling' ||
      expression === 'dramatic_dialogue') &&
    /\b(sigh|take a slow breath|take a breath|be gentle with yourself|healing takes time|heavy right now|crying|tears|ugh|once upon|storms do not scare)\b/i.test(
      lowerText
    );

  // Inject ONE real Gemini 3.8 Flash TTS vocal burst tag (`<laugh>`, `<gasp>`, or `<breath>`)
  // ONLY when contextually authentic (automatically stripped by geminiService.ts on flash-lite fallback).
  let vocalBurstTag: SupportedVocalBurstTag = null;
  let formattedSpeechText = rawText;
  const alreadyHasTag = /<(laugh|breath|gasp)>/i.test(rawText);
  if (!alreadyHasTag && rawText.length >= 12) {
    if (shouldLaugh) {
      vocalBurstTag = '<laugh>';
      formattedSpeechText = `<laugh> ${rawText}`;
    } else if (shouldGasp) {
      vocalBurstTag = '<gasp>';
      formattedSpeechText = `<gasp> ${rawText}`;
    } else if (shouldBreath) {
      vocalBurstTag = '<breath>';
      formattedSpeechText = `<breath> ${rawText}`;
    }
  }

  const energyHint =
    settings.deliveryEnergy === 'energetic'
      ? 'Lively, engaging vocal energy'
      : settings.deliveryEnergy === 'calm'
        ? 'Calm, relaxed, soothing vocal energy'
        : 'Natural balanced conversational energy';

  const intensityHint =
    settings.intensity >= 75
      ? 'Expressive, vivid natural human intonation (never robotic or exaggerated)'
      : settings.intensity <= 35
        ? 'Subtle, understated natural human inflection'
        : 'Natural everyday human intonation with clear question and sentence rhythm';

  const prosodyHint = buildSentenceProsodyDirective(
    rawText,
    params.language,
    expression,
    params.userPrompt
  );

  const langHint =
    params.language && params.language !== 'Auto'
      ? `Speak with authentic, clear ${params.language} pronunciation`
      : 'Match the text language (English, Kannada-English, Hindi-English, Tamil-English, Telugu-English, Malayalam-English, Kannada, Hindi, Tamil, Telugu, or Malayalam) with authentic natural pronunciation';

  const stylePrompt = [
    meta.style,
    prosodyHint,
    energyHint,
    intensityHint,
    langHint,
    params.customVoiceStyleHint ? `Preserve speaker character: ${params.customVoiceStyleHint}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  // Lock TTS model consistently across all sentences in expressive mode so speaker identity
  // never drifts mid-conversation between flash-tts and flash-lite-tts!
  const recommendedTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' =
    'gemini-3.8-flash-tts';

  const effectiveRate = Math.min(
    1.5,
    Math.max(
      0.75,
      Math.round((settings.speakingSpeed + (meta.rateDelta + energyRateDelta) * intensityScale) * 100) /
        100
    )
  );
  const browserPitch = Math.min(
    1.2,
    Math.max(0.82, Math.round((1 + (meta.pitch - 1) * intensityScale) * 100) / 100)
  );

  const aiExpressionNotice =
    expression === 'singing'
      ? 'AI-generated expressive lyrical recital via speech TTS (not a dedicated music/singing synthesizer; real studio sung melodies require a paid music model such as lyria-3-clip-preview).'
      : `AI-generated expressive delivery (${meta.label} · simulated vocal tone, not human feelings).`;

  return {
    expression,
    label: meta.label,
    stylePrompt,
    recommendedTtsModel,
    playbackRate: effectiveRate,
    browserPitch,
    pauseRhythm: meta.pauseRhythm,
    includeNaturalLaughterCue: shouldLaugh,
    vocalBurstTag,
    formattedSpeechText,
    aiExpressionNotice,
  };
}
