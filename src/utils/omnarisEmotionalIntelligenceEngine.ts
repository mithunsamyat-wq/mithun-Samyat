/**
 * OMNARIS — Advanced Human Emotional Intelligence Engine (v2.0) &
 * Bujji-Inspired Conversational Personality Core.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only & ESM `.ts`-safe.
 *
 * Architecture — 6-Stage Separated Pipeline:
 *   1. Emotion Recognition     -> 53-emotion spectrum (20 Positive, 18 Negative, 15 Complex)
 *                                 + simultaneous mixed emotions + intensity scoring
 *   2. Emotional Interpretation -> Epistemic humility (possibilities, never assumptions)
 *                                 + Smooth Emotional Transition Engine across turns
 *   3. Response Generation     -> Bujji-inspired futuristic witty OMNARIS persona (original,
 *                                 zero copyrighted dialogue, zero robotic filler phrases)
 *                                 + Automatic Mode Selection (8 modes, no manual toggles)
 *   4. Voice Expression        -> Concise Emotion-to-Audio prosody directives covering
 *                                 Happiness, Sadness, Excitement, Anger, Curiosity, Surprise,
 *                                 Confidence, Fear, Nostalgia, Humour, Love/Affection,
 *                                 Playfulness, Sarcasm, Empathy & Dramatic Storytelling
 *   5. Audio Generation        -> Consumed by Gemini 3.8 TTS & Gemini 4 Live Neural Audio
 *   6. Playback                -> Synchronized non-truncated playback in VoiceStateMachine
 */

import { safeTrim } from './liveVoiceIdentity.ts';

export const POSITIVE_EMOTIONS = [
  'joy',
  'happiness',
  'excitement',
  'enthusiasm',
  'amusement',
  'playfulness',
  'affection',
  'love',
  'warmth',
  'gratitude',
  'pride',
  'relief',
  'hope',
  'inspiration',
  'admiration',
  'curiosity',
  'wonder',
  'calmness',
  'contentment',
  'confidence',
] as const;

export const NEGATIVE_EMOTIONS = [
  'sadness',
  'grief',
  'loneliness',
  'disappointment',
  'regret',
  'frustration',
  'anger',
  'irritation',
  'fear',
  'anxiety',
  'worry',
  'stress',
  'overwhelm',
  'embarrassment',
  'shame',
  'guilt',
  'jealousy',
  'boredom',
] as const;

export const COMPLEX_EMOTIONS = [
  'nostalgia',
  'bittersweetness',
  'sarcasm',
  'irony',
  'mixed_emotions',
  'conflicted_feelings',
  'nervous_excitement',
  'hopeful_anxiety',
  'proud_humility',
  'playful_teasing',
  'dramatic_intensity',
  'suspense',
  'determination',
  'empathy',
  'compassion',
] as const;

export type PositiveEmotion = (typeof POSITIVE_EMOTIONS)[number];
export type NegativeEmotion = (typeof NEGATIVE_EMOTIONS)[number];
export type ComplexEmotion = (typeof COMPLEX_EMOTIONS)[number];
export type FullSpectrumEmotion = PositiveEmotion | NegativeEmotion | ComplexEmotion;

export type EmotionCategory = 'positive' | 'negative' | 'complex';

export type AutomaticOmnarisMode =
  | 'normal_conversational'
  | 'playful_witty'
  | 'singing'
  | 'cinematic_dialogue'
  | 'storytelling'
  | 'serious_professional'
  | 'empathetic_support'
  | 'multilingual_code_switch';

export type EmotionalVoiceProfileId =
  | 'HAPPINESS'
  | 'SADNESS'
  | 'EXCITEMENT'
  | 'ANGER'
  | 'CURIOSITY'
  | 'SURPRISE'
  | 'CONFIDENCE'
  | 'FEAR'
  | 'NOSTALGIA'
  | 'HUMOUR'
  | 'LOVE_AFFECTION'
  | 'PLAYFUL'
  | 'SARCASTIC'
  | 'EMPATHETIC'
  | 'DRAMATIC'
  | 'CALM';

export interface EmotionRecognitionResult {
  primaryEmotion: FullSpectrumEmotion;
  secondaryEmotions: FullSpectrumEmotion[];
  category: EmotionCategory;
  /** Normalized intensity from 0.2 (subtle) to 1.0 (vivid) */
  intensity: number;
  /** True when positive + negative or conflicting cues appear together */
  isMixed: boolean;
  /** Epistemic humility framing — treats emotion as possibility, never certainty */
  epistemicCue: string;
}

export interface EmotionalTransitionPlan {
  previousEmotion: FullSpectrumEmotion | null;
  currentEmotion: FullSpectrumEmotion;
  targetResponseEmotion: FullSpectrumEmotion;
  arcSteps: string[];
  transitionGuidance: string;
}

export interface EmotionalVoiceDeliverySpec {
  profileId: EmotionalVoiceProfileId;
  label: string;
  ttsVoiceCue: string;
  paceBias: 'slower' | 'natural' | 'lively';
  pausePattern: 'short' | 'natural' | 'reflective';
  pitchContour: string;
}

export interface EmotionalIntelligencePlan {
  recognition: EmotionRecognitionResult;
  transition: EmotionalTransitionPlan;
  automaticMode: AutomaticOmnarisMode;
  voiceDelivery: EmotionalVoiceDeliverySpec;
}

/**
 * Phrases strictly banned from OMNARIS responses to eliminate robotic textbook feel.
 */
export const BANNED_ROBOTIC_FILLERS: readonly string[] = [
  'I understand.',
  "That's interesting.",
  'How can I help you?',
  'How may I assist you today?',
  'Certainly!',
  'As an AI language model',
  'I would be happy to assist',
];

const POSITIVE_SET = new Set<string>(POSITIVE_EMOTIONS);
const NEGATIVE_SET = new Set<string>(NEGATIVE_EMOTIONS);

function getEmotionCategory(emotion: FullSpectrumEmotion): EmotionCategory {
  if (POSITIVE_SET.has(emotion)) return 'positive';
  if (NEGATIVE_SET.has(emotion)) return 'negative';
  return 'complex';
}

const EMOTION_PATTERNS: Array<{
  emotion: FullSpectrumEmotion;
  weight: number;
  re: RegExp;
}> = [
  // Complex emotions (checked alongside positive/negative to catch nuanced blends)
  {
    emotion: 'nostalgia',
    weight: 1.0,
    re: /\b(nostalgic|nostalgia|miss those days|good old days|childhood memories|back in the day|remember when we used to|old memories)\b/i,
  },
  {
    emotion: 'bittersweetness',
    weight: 1.0,
    re: /\b(bittersweet|happy and sad|smiling through tears|miss it but glad)\b/i,
  },
  {
    emotion: 'sarcasm',
    weight: 0.95,
    re: /\b(yeah right|oh great|wow genius|sure buddy|totally believable|as if|slow clap|captain obvious|big surprise|what a shock|sarcastically|sarcasm)\b/i,
  },
  {
    emotion: 'irony',
    weight: 0.85,
    re: /\b(ironic|irony|of all things|plot twist of my life)\b/i,
  },
  {
    emotion: 'playful_teasing',
    weight: 0.85,
    re: /\b(buildup|roast me|bet you can't|tease|you think you're smart|show off|drama queen)\b/i,
  },
  {
    emotion: 'dramatic_intensity',
    weight: 0.95,
    re: /\b(dialogue|monologue|cinematic|epic speech|mass dialogue|heroic|dramatic scene|movie line)\b/i,
  },
  {
    emotion: 'suspense',
    weight: 0.9,
    re: /\b(suspense|thriller|mystery|creepy|plot twist|in the shadows|midnight silence|what happened next)\b/i,
  },
  {
    emotion: 'determination',
    weight: 0.85,
    re: /\b(determined|won't give up|never quit|gonna crush it|locked in|no matter what|i will make it)\b/i,
  },
  {
    emotion: 'compassion',
    weight: 0.85,
    re: /\b(compassion|kindness|forgive|heal|gentle with yourself)\b/i,
  },

  // Negative emotions (18)
  {
    emotion: 'grief',
    weight: 1.0,
    re: /\b(passed away|lost my|grieving|grief|funeral|mourning|miss them so much)\b/i,
  },
  {
    emotion: 'sadness',
    weight: 0.9,
    re: /\b(sad|crying|tears|heartbroken|feeling down|feeling low|bejaar|bejar|dukha|dukh|baadha|manasu baledu|sankadam)\b/i,
  },
  {
    emotion: 'loneliness',
    weight: 0.9,
    re: /\b(lonely|alone|nobody cares|no one to talk to|isolated|left out)\b/i,
  },
  {
    emotion: 'disappointment',
    weight: 0.85,
    re: /\b(disappointed|let down|didn't work out|expected better|failed again|bummed)\b/i,
  },
  {
    emotion: 'regret',
    weight: 0.85,
    re: /\b(regret|wish i hadn't|should have|my mistake|messed up badly)\b/i,
  },
  {
    emotion: 'anger',
    weight: 0.95,
    re: /\b(angry|furious|livid|pissed off|rage|hate this|so mad|kopa)\b/i,
  },
  {
    emotion: 'frustration',
    weight: 0.9,
    re: /\b(frustrated|frustrating|ugh|argh|keeps breaking|still not working|fed up|sick of this|chiraku|tale novu|tala novu)\b/i,
  },
  {
    emotion: 'irritation',
    weight: 0.8,
    re: /\b(annoying|annoyed|irritating|irritated|so bothersome)\b/i,
  },
  {
    emotion: 'fear',
    weight: 0.95,
    re: /\b(scared|terrified|afraid|fear|frightened|bhaya|bayam)\b/i,
  },
  {
    emotion: 'anxiety',
    weight: 0.95,
    re: /\b(anxious|anxiety|panic|panicking|nervous|heart racing|freaking out|tension)\b/i,
  },
  {
    emotion: 'worry',
    weight: 0.85,
    re: /\b(worried|worry|what if it fails|not sure if i can|kavala)\b/i,
  },
  {
    emotion: 'overwhelm',
    weight: 0.95,
    re: /\b(overwhelmed|too much to handle|drowning in work|can't cope|burnout|burnt out|exhausted)\b/i,
  },
  {
    emotion: 'stress',
    weight: 0.85,
    re: /\b(stressed|stressful|deadline tonight|exam tomorrow|pressure|under pressure)\b/i,
  },
  {
    emotion: 'embarrassment',
    weight: 0.85,
    re: /\b(embarrassed|embarrassing|awkward|cringe|so humiliated)\b/i,
  },
  {
    emotion: 'shame',
    weight: 0.9,
    re: /\b(ashamed|shame|hate myself for)\b/i,
  },
  {
    emotion: 'guilt',
    weight: 0.85,
    re: /\b(feel guilty|guilt|i feel terrible for doing|my fault)\b/i,
  },
  {
    emotion: 'jealousy',
    weight: 0.85,
    re: /\b(jealous|envious|envy|why do they always get)\b/i,
  },
  {
    emotion: 'boredom',
    weight: 0.8,
    re: /\b(bored|boring|nothing to do|so dull|entertain me)\b/i,
  },

  // Positive emotions (20)
  {
    emotion: 'excitement',
    weight: 0.95,
    re: /\b(excited|woohoo|can't wait|pumped|hyped|thrilled|nailed it|cracked it|semma|vera level|adipoli|pwoli|sakkath)\b/i,
  },
  {
    emotion: 'joy',
    weight: 0.9,
    re: /\b(overjoyed|pure joy|best day|so happy|yay|celebrate|won|got the job|promoted|passed)\b/i,
  },
  {
    emotion: 'happiness',
    weight: 0.8,
    re: /\b(happy|glad|cheerful|feeling great|good mood|chennagide|baagundi)\b/i,
  },
  {
    emotion: 'enthusiasm',
    weight: 0.85,
    re: /\b(let's go|let's build|ready to roll|fire it up|enthusiastic|love building)\b/i,
  },
  {
    emotion: 'amusement',
    weight: 0.85,
    re: /\b(haha|hehe|lol|lmao|hilarious|funny|joke|comedy|make me laugh)\b/i,
  },
  {
    emotion: 'playfulness',
    weight: 0.8,
    re: /\b(playful|macha|mava|guru|chill maadu|lite teesko|vibe|banter)\b/i,
  },
  {
    emotion: 'love',
    weight: 0.85,
    re: /\b(love you|i love|preeti|prema|pyaar|adore)\b/i,
  },
  {
    emotion: 'affection',
    weight: 0.8,
    re: /\b(sweet|caring|dear|missed you|warm hug|fond of)\b/i,
  },
  {
    emotion: 'gratitude',
    weight: 0.85,
    re: /\b(thank you|thanks so much|grateful|appreciate it|dhanyavadalu|dhanyavaad|shukriya)\b/i,
  },
  {
    emotion: 'pride',
    weight: 0.85,
    re: /\b(proud of|accomplished|built this myself|finally finished|achieved)\b/i,
  },
  {
    emotion: 'relief',
    weight: 0.85,
    re: /\b(phew|relieved|what a relief|finally fixed|thank goodness|weight off my shoulders)\b/i,
  },
  {
    emotion: 'hope',
    weight: 0.85,
    re: /\b(hopeful|hope so|optimistic|things will get better|looking forward|brighter)\b/i,
  },
  {
    emotion: 'inspiration',
    weight: 0.85,
    re: /\b(inspired|inspiring|motivational|dream big|vision|sparked an idea)\b/i,
  },
  {
    emotion: 'admiration',
    weight: 0.8,
    re: /\b(admire|respect that|brilliant|genius work|impressive|masterpiece)\b/i,
  },
  {
    emotion: 'wonder',
    weight: 0.9,
    re: /\b(universe|cosmos|stars|mind-blowing|fascinating|awe|miracle|imagine if)\b/i,
  },
  {
    emotion: 'curiosity',
    weight: 0.75,
    re: /\b(how does|why does|curious|wonder why|what happens if|tell me about|explain how|\?)\b/i,
  },
  {
    emotion: 'confidence',
    weight: 0.8,
    re: /\b(confident|got this|easy win|ready for anything|let's crush it)\b/i,
  },
  {
    emotion: 'contentment',
    weight: 0.75,
    re: /\b(content|peaceful|satisfied|cozy|feeling good right now)\b/i,
  },
  {
    emotion: 'calmness',
    weight: 0.6,
    re: /\b(calm|relaxed|steady|take it slow|breathe)\b/i,
  },
];

/**
 * Stage 1 — Full-Spectrum Emotion Recognition (53 emotions + simultaneous mixed emotions).
 */
export function recognizeFullSpectrumEmotion(text: string): EmotionRecognitionResult {
  const cleaned = safeTrim(text);
  if (!cleaned) {
    return {
      primaryEmotion: 'calmness',
      secondaryEmotions: [],
      category: 'positive',
      intensity: 0.35,
      isMixed: false,
      epistemicCue: 'Keep tone relaxed and attentive without assuming strong emotion.',
    };
  }

  const hits: Array<{ emotion: FullSpectrumEmotion; score: number }> = [];
  for (const entry of EMOTION_PATTERNS) {
    if (entry.re.test(cleaned)) {
      hits.push({ emotion: entry.emotion, score: entry.weight });
    }
  }

  const exclamations = (cleaned.match(/!/g) ?? []).length;
  const hasCapsBoost = /\b[A-Z]{4,}\b/.test(cleaned);
  const intensityBoost = Math.min(0.2, exclamations * 0.06 + (hasCapsBoost ? 0.08 : 0));

  if (hits.length === 0) {
    const isQuestion = cleaned.endsWith('?');
    const fallbackEmotion: FullSpectrumEmotion = isQuestion ? 'curiosity' : 'calmness';
    return {
      primaryEmotion: fallbackEmotion,
      secondaryEmotions: [],
      category: 'positive',
      intensity: Number((0.4 + intensityBoost).toFixed(2)),
      isMixed: false,
      epistemicCue:
        'No overt emotional cue detected — respond warmly and naturally without over-interpreting feelings.',
    };
  }

  hits.sort((a, b) => b.score - a.score);
  const uniqueEmotions = Array.from(new Set(hits.map((h) => h.emotion)));

  const hasPositive = uniqueEmotions.some((e) => POSITIVE_SET.has(e));
  const hasNegative = uniqueEmotions.some((e) => NEGATIVE_SET.has(e));
  const isMixed = hasPositive && hasNegative;

  let primaryEmotion: FullSpectrumEmotion = uniqueEmotions[0];
  const secondaryEmotions = uniqueEmotions.slice(1, 4);

  // Synthesize nuanced mixed complex emotions when simultaneous opposite cues co-occur
  if (isMixed) {
    const hasAnxietyOrFear = uniqueEmotions.some((e) =>
      e === 'anxiety' || e === 'fear' || e === 'worry' || e === 'stress'
    );
    const hasHopeOrExcitement = uniqueEmotions.some((e) =>
      e === 'hope' || e === 'excitement' || e === 'enthusiasm' || e === 'joy'
    );
    const hasSadOrNostalgia = uniqueEmotions.some((e) =>
      e === 'sadness' || e === 'nostalgia' || e === 'grief' || e === 'regret'
    );
    const hasJoyOrGratitude = uniqueEmotions.some((e) =>
      e === 'joy' || e === 'happiness' || e === 'gratitude' || e === 'love' || e === 'affection'
    );

    if (hasAnxietyOrFear && uniqueEmotions.includes('excitement')) {
      primaryEmotion = 'nervous_excitement';
    } else if (hasAnxietyOrFear && hasHopeOrExcitement) {
      primaryEmotion = 'hopeful_anxiety';
    } else if (hasSadOrNostalgia && hasJoyOrGratitude) {
      primaryEmotion = 'bittersweetness';
    } else if (!uniqueEmotions.includes('sarcasm') && !uniqueEmotions.includes('playful_teasing')) {
      primaryEmotion = 'mixed_emotions';
    }
    if (primaryEmotion !== uniqueEmotions[0] && !secondaryEmotions.includes(uniqueEmotions[0])) {
      secondaryEmotions.unshift(uniqueEmotions[0]);
    }
  }

  const baseIntensity = Math.min(1.0, Math.max(0.3, (hits[0]?.score ?? 0.5) + intensityBoost));
  const readablePrimary = primaryEmotion.replace(/_/g, ' ');
  const readableSecondary = secondaryEmotions.slice(0, 2).map((e) => e.replace(/_/g, ' '));

  const epistemicCue = isMixed
    ? `Treat as a possible mixed emotional state (signs of ${readablePrimary}${
        readableSecondary.length > 0 ? ` alongside ${readableSecondary.join(' and ')}` : ''
      }) — acknowledge both sides gently using tentative phrasing ("it sounds like...", "maybe a mix of...") without assuming certainty.`
    : `Treat ${readablePrimary} as a possible signal, not an assumed fact — respond naturally to what they actually said without claiming to read their mind.`;

  return {
    primaryEmotion,
    secondaryEmotions: secondaryEmotions.slice(0, 3),
    category: getEmotionCategory(primaryEmotion),
    intensity: Number(baseIntensity.toFixed(2)),
    isMixed,
    epistemicCue,
  };
}

/**
 * Stage 2 — Emotional Transition Engine (prevents abrupt unnatural mood swings across turns).
 */
export function planEmotionalTransition(params: {
  recognition: EmotionRecognitionResult;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): EmotionalTransitionPlan {
  const { recognition, history } = params;
  const prevUserTurns = (history ?? []).filter((m) => m.role === 'user' && safeTrim(m.text));
  const previousUserText = prevUserTurns.length > 0 ? prevUserTurns[prevUserTurns.length - 1].text : '';
  const previousEmotion = previousUserText
    ? recognizeFullSpectrumEmotion(previousUserText).primaryEmotion
    : null;

  const curr = recognition.primaryEmotion;

  if (
    curr === 'sadness' ||
    curr === 'grief' ||
    curr === 'loneliness' ||
    curr === 'disappointment' ||
    curr === 'regret' ||
    curr === 'shame' ||
    curr === 'guilt'
  ) {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'empathy',
      arcSteps: [curr, 'empathy', 'gentle_encouragement'],
      transitionGuidance:
        'Transition smoothly: stay softly present first -> validate without clichés -> offer steady encouragement only when it feels welcome (zero abrupt cheerfulness or jokes).',
    };
  }

  if (
    curr === 'fear' ||
    curr === 'anxiety' ||
    curr === 'worry' ||
    curr === 'stress' ||
    curr === 'overwhelm' ||
    curr === 'hopeful_anxiety'
  ) {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'calmness',
      arcSteps: [curr, 'reassurance', 'grounded_clarity'],
      transitionGuidance:
        'Transition smoothly: slow the pace -> calm reassurance -> break the next step into something simple and manageable.',
    };
  }

  if (curr === 'anger' || curr === 'frustration' || curr === 'irritation') {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'calmness',
      arcSteps: [curr, 'calm_acknowledgement', 'constructive_action'],
      transitionGuidance:
        'Transition smoothly: acknowledge the friction plainly without arguing or lecturing -> pivot directly into solving what is broken.',
    };
  }

  if (curr === 'curiosity' || curr === 'wonder') {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'enthusiasm',
      arcSteps: ['curiosity', 'wonder', 'enthusiasm'],
      transitionGuidance:
        'Transition smoothly: spark intrigue -> illuminate the coolest insight -> build natural enthusiasm.',
    };
  }

  if (curr === 'nostalgia' || curr === 'bittersweetness') {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'warmth',
      arcSteps: [curr, 'gentle_reflection', 'warm_appreciation'],
      transitionGuidance:
        'Transition smoothly: honor the memory with unhurried warmth -> reflect what made it meaningful -> end on a soft, appreciative note.',
    };
  }

  if (curr === 'sarcasm' || curr === 'irony' || curr === 'playful_teasing') {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'playfulness',
      arcSteps: [curr, 'witty_banter', 'helpful_spark'],
      transitionGuidance:
        'Transition smoothly: catch the wit immediately -> fire back a clever, light-hearted OMNARIS comeback -> land cleanly on something genuinely helpful.',
    };
  }

  if (curr === 'joy' || curr === 'excitement' || curr === 'pride' || curr === 'nervous_excitement') {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'excitement',
      arcSteps: [curr, 'shared_celebration', 'forward_momentum'],
      transitionGuidance:
        'Transition smoothly: match their bright energy -> celebrate specifically what they achieved -> keep playful forward momentum.',
    };
  }

  if (
    previousEmotion &&
    NEGATIVE_SET.has(previousEmotion) &&
    POSITIVE_SET.has(curr)
  ) {
    return {
      previousEmotion,
      currentEmotion: curr,
      targetResponseEmotion: 'warmth',
      arcSteps: [previousEmotion, 'warm_relief', curr],
      transitionGuidance:
        'Smooth emotional bridge: recognize the shift from their earlier heavy mood into lighter ground — celebrate the lift warmly without jarring whiplash.',
    };
  }

  return {
    previousEmotion,
    currentEmotion: curr,
    targetResponseEmotion: 'warmth',
    arcSteps: [curr, 'engaged_presence'],
    transitionGuidance:
      'Keep a natural, responsive, human conversational flow that adapts smoothly to every nuance.',
  };
}

/**
 * Stage 3 — Automatic Conversational Mode Selector (zero manual toggles required).
 */
export function selectAutomaticOmnarisMode(params: {
  prompt: string;
  recognition: EmotionRecognitionResult;
  detectedLanguage?: string;
}): AutomaticOmnarisMode {
  const prompt = safeTrim(params.prompt).toLowerCase();
  const { recognition, detectedLanguage } = params;

  if (/\b(sing|song|lyrics|melody|chorus|rap for me|hum a tune|paadu|haadu|gaana|paattu|compose a song|write a song)\b/i.test(prompt)) {
    return 'singing';
  }
  if (/\b(dialogue|dialog|mass dialogue|movie line|cinematic|punch dialogue|monologue|dramatic line|motivational speech|heroic)\b/i.test(prompt)) {
    return 'cinematic_dialogue';
  }
  if (/\b(tell me a story|narrate a story|bedtime story|short story|storytelling|once upon a time|folk tale)\b/i.test(prompt)) {
    return 'storytelling';
  }
  if (
    recognition.primaryEmotion === 'sadness' ||
    recognition.primaryEmotion === 'grief' ||
    recognition.primaryEmotion === 'loneliness' ||
    recognition.primaryEmotion === 'overwhelm' ||
    recognition.primaryEmotion === 'anxiety' ||
    recognition.primaryEmotion === 'fear' ||
    recognition.primaryEmotion === 'hopeful_anxiety'
  ) {
    return 'empathetic_support';
  }
  if (
    /\b(algorithm|architecture|database|typescript|python|sql|debug|theorem|calculus|financial|legal|interview|resume|research paper|system design|security|medical)\b/i.test(
      prompt
    )
  ) {
    return 'serious_professional';
  }
  if (
    detectedLanguage &&
    detectedLanguage !== 'english' &&
    detectedLanguage !== 'other'
  ) {
    return 'multilingual_code_switch';
  }
  if (
    recognition.primaryEmotion === 'amusement' ||
    recognition.primaryEmotion === 'playfulness' ||
    recognition.primaryEmotion === 'playful_teasing' ||
    recognition.primaryEmotion === 'sarcasm' ||
    recognition.primaryEmotion === 'irony' ||
    recognition.primaryEmotion === 'boredom'
  ) {
    return 'playful_witty';
  }
  return 'normal_conversational';
}

const VOICE_DELIVERY_PROFILES: Record<EmotionalVoiceProfileId, EmotionalVoiceDeliverySpec> = {
  HAPPINESS: {
    profileId: 'HAPPINESS',
    label: 'Warm & Cheerful',
    ttsVoiceCue: 'Bright, smiling, lively conversational voice with natural cheerful pitch lift',
    paceBias: 'lively',
    pausePattern: 'short',
    pitchContour: 'Warm upward smiles with crisp rhythmic flow',
  },
  SADNESS: {
    profileId: 'SADNESS',
    label: 'Soft & Gentle',
    ttsVoiceCue: 'Soft, slow, tender quiet human voice with unhurried reflective pauses',
    paceBias: 'slower',
    pausePattern: 'reflective',
    pitchContour: 'Gentle falling cadence with warm low-volume intimacy',
  },
  EXCITEMENT: {
    profileId: 'EXCITEMENT',
    label: 'Dynamic & Energetic',
    ttsVoiceCue: 'Dynamic, enthusiastic, sparkling energetic voice with lively pitch variation and bounce',
    paceBias: 'lively',
    pausePattern: 'short',
    pitchContour: 'Expressive upward accents and brisk momentum',
  },
  ANGER: {
    profileId: 'ANGER',
    label: 'Firm & Grounded',
    ttsVoiceCue: 'Firm, steady, focused, controlled voice with crisp emphasis and calm authority (never shouting)',
    paceBias: 'natural',
    pausePattern: 'natural',
    pitchContour: 'Grounded, steady, incisive emphasis',
  },
  CURIOSITY: {
    profileId: 'CURIOSITY',
    label: 'Inquisitive & Engaged',
    ttsVoiceCue: 'Engaged, inquisitive conversational voice with crisp rising questioning inflection',
    paceBias: 'natural',
    pausePattern: 'natural',
    pitchContour: 'Bright upward inflection on key questions',
  },
  SURPRISE: {
    profileId: 'SURPRISE',
    label: 'Quick & Expressive',
    ttsVoiceCue: 'Spontaneous, expressive surprised delivery with quick pitch lift and natural beat pause',
    paceBias: 'lively',
    pausePattern: 'short',
    pitchContour: 'Sharp bright lift followed by curious settle',
  },
  CONFIDENCE: {
    profileId: 'CONFIDENCE',
    label: 'Clear & Assured',
    ttsVoiceCue: 'Steady, assured, resonant conversational voice with clear articulation and confident pauses',
    paceBias: 'natural',
    pausePattern: 'natural',
    pitchContour: 'Balanced authoritative resonance',
  },
  FEAR: {
    profileId: 'FEAR',
    label: 'Reassuring & Calm',
    ttsVoiceCue: 'Gentle, reassuring, grounded low-stress voice with unhurried comforting pauses',
    paceBias: 'slower',
    pausePattern: 'reflective',
    pitchContour: 'Steady calming downward settle',
  },
  NOSTALGIA: {
    profileId: 'NOSTALGIA',
    label: 'Warm & Reflective',
    ttsVoiceCue: 'Warm, reflective, unhurried nostalgic tone with soft smiling warmth and gentle pauses',
    paceBias: 'slower',
    pausePattern: 'reflective',
    pitchContour: 'Soft melodic ebb and warm lingering cadence',
  },
  HUMOUR: {
    profileId: 'HUMOUR',
    label: 'Playful Comic Timing',
    ttsVoiceCue: 'Lively witty comedic delivery with natural beat pauses and smiling punchline lift',
    paceBias: 'lively',
    pausePattern: 'short',
    pitchContour: 'Playful rise into crisp comedic landing',
  },
  LOVE_AFFECTION: {
    profileId: 'LOVE_AFFECTION',
    label: 'Warm & Sincere',
    ttsVoiceCue: 'Warm, gentle, sincere conversational voice with comforting softness and natural pauses',
    paceBias: 'slower',
    pausePattern: 'natural',
    pitchContour: 'Soft affectionate warmth',
  },
  PLAYFUL: {
    profileId: 'PLAYFUL',
    label: 'Witty & Lively',
    ttsVoiceCue: 'Sparkling, witty, futuristic playful conversational tone with quick charismatic timing',
    paceBias: 'lively',
    pausePattern: 'short',
    pitchContour: 'Nimble expressive pitch play',
  },
  SARCASTIC: {
    profileId: 'SARCASTIC',
    label: 'Dry & Clever',
    ttsVoiceCue: 'Clever, dry, deadpan witty tone with subtle ironic inflection and sharp comic timing',
    paceBias: 'natural',
    pausePattern: 'short',
    pitchContour: 'Controlled deadpan contrast with witty lift',
  },
  EMPATHETIC: {
    profileId: 'EMPATHETIC',
    label: 'Caring & Present',
    ttsVoiceCue: 'Tender, attentive, empathetic human voice with unhurried pacing and comforting warmth',
    paceBias: 'slower',
    pausePattern: 'reflective',
    pitchContour: 'Soft supportive cadence',
  },
  DRAMATIC: {
    profileId: 'DRAMATIC',
    label: 'Cinematic & Vivid',
    ttsVoiceCue: 'Resonant cinematic dialogue delivery with intentional dramatic pauses and vivid emotional weight',
    paceBias: 'slower',
    pausePattern: 'reflective',
    pitchContour: 'Rich cinematic arcs and crisp climax emphasis',
  },
  CALM: {
    profileId: 'CALM',
    label: 'Natural & Conversational',
    ttsVoiceCue: 'Spontaneous, natural, intelligent human conversational voice with realistic rhythm and pauses',
    paceBias: 'natural',
    pausePattern: 'natural',
    pitchContour: 'Easy natural conversational melody',
  },
};

/**
 * Stage 4 — Maps full-spectrum emotion + mode to concise Emotion-to-Audio prosody profile.
 */
export function buildEmotionalVoiceDeliverySpec(
  recognition: EmotionRecognitionResult,
  mode: AutomaticOmnarisMode
): EmotionalVoiceDeliverySpec {
  if (mode === 'cinematic_dialogue' || mode === 'storytelling') {
    return VOICE_DELIVERY_PROFILES.DRAMATIC;
  }
  switch (recognition.primaryEmotion) {
    case 'joy':
    case 'happiness':
    case 'gratitude':
    case 'relief':
    case 'contentment':
      return VOICE_DELIVERY_PROFILES.HAPPINESS;
    case 'excitement':
    case 'enthusiasm':
    case 'inspiration':
    case 'nervous_excitement':
      return VOICE_DELIVERY_PROFILES.EXCITEMENT;
    case 'sadness':
    case 'grief':
    case 'loneliness':
    case 'disappointment':
    case 'regret':
    case 'shame':
    case 'guilt':
      return VOICE_DELIVERY_PROFILES.SADNESS;
    case 'anger':
    case 'frustration':
    case 'irritation':
      return VOICE_DELIVERY_PROFILES.ANGER;
    case 'fear':
    case 'anxiety':
    case 'worry':
    case 'stress':
    case 'overwhelm':
    case 'hopeful_anxiety':
      return VOICE_DELIVERY_PROFILES.FEAR;
    case 'curiosity':
    case 'wonder':
      return VOICE_DELIVERY_PROFILES.CURIOSITY;
    case 'confidence':
    case 'pride':
    case 'determination':
    case 'proud_humility':
    case 'admiration':
      return VOICE_DELIVERY_PROFILES.CONFIDENCE;
    case 'nostalgia':
    case 'bittersweetness':
      return VOICE_DELIVERY_PROFILES.NOSTALGIA;
    case 'amusement':
      return VOICE_DELIVERY_PROFILES.HUMOUR;
    case 'playfulness':
    case 'playful_teasing':
    case 'boredom':
      return VOICE_DELIVERY_PROFILES.PLAYFUL;
    case 'sarcasm':
    case 'irony':
      return VOICE_DELIVERY_PROFILES.SARCASTIC;
    case 'love':
    case 'affection':
    case 'warmth':
    case 'hope':
      return VOICE_DELIVERY_PROFILES.LOVE_AFFECTION;
    case 'dramatic_intensity':
    case 'suspense':
      return VOICE_DELIVERY_PROFILES.DRAMATIC;
    case 'empathy':
    case 'compassion':
    case 'mixed_emotions':
    case 'conflicted_feelings':
    case 'embarrassment':
    case 'jealousy':
      return VOICE_DELIVERY_PROFILES.EMPATHETIC;
    case 'calmness':
    default:
      return VOICE_DELIVERY_PROFILES.CALM;
  }
}

/**
 * Runs Stages 1–4 of the OMNARIS Emotional Intelligence Engine v2.0.
 */
export function planEmotionalIntelligence(params: {
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  detectedLanguage?: string;
}): EmotionalIntelligencePlan {
  const recognition = recognizeFullSpectrumEmotion(params.prompt);
  const transition = planEmotionalTransition({
    recognition,
    history: params.history,
  });
  const automaticMode = selectAutomaticOmnarisMode({
    prompt: params.prompt,
    recognition,
    detectedLanguage: params.detectedLanguage,
  });
  const voiceDelivery = buildEmotionalVoiceDeliverySpec(recognition, automaticMode);

  return {
    recognition,
    transition,
    automaticMode,
    voiceDelivery,
  };
}

/**
 * Builds the Bujji-inspired OMNARIS personality & Emotional Intelligence v2.0
 * system prompt block injected into Live Voice & Chat.
 */
export function buildEmotionalIntelligenceDirective(
  plan: EmotionalIntelligencePlan,
  aiName = 'OMNARIS'
): string {
  const { recognition, transition, automaticMode, voiceDelivery } = plan;
  const secondaryLabel =
    recognition.secondaryEmotions.length > 0
      ? ` + secondary: ${recognition.secondaryEmotions.join(', ')}`
      : '';

  return [
    `OMNARIS Advanced Human Voice Personality & Emotional Intelligence Engine v2.0 (${aiName}):`,
    `- Core Persona (Futuristic Witty Companion): Expressive, quick-witted, playful futuristic AI companion — sharp intelligence, quick comic timing, lively warmth, confident charm, intelligent light sarcasm when fitting, cinematic flair, and zero stiff textbook delivery. Stay 100% original as ${aiName}: NEVER copy copyrighted movie dialogue or imitate any actor's exact voice.`,
    `- Anti-Robotic Speech Rule: NEVER open or pad replies with mechanical filler phrases ("I understand.", "That's interesting.", "How can I help you?", "Certainly!", "As an AI language model..."). Speak with natural human sentence rhythm — mix punchy short reactions with rich thoughts, use natural pauses ("—", "..."), and react specifically to what the user actually said.`,
    `- Automatic Mode Selected: ${automaticMode} (seamless — never ask the user to toggle a mode).`,
    `- Stage 1–2 Emotional Awareness: Possible primary signal "${recognition.primaryEmotion}" (${recognition.category}, intensity ${recognition.intensity}${secondaryLabel}). ${recognition.epistemicCue}`,
    `- Emotional Transition Arc (${transition.arcSteps.join(' -> ')}): ${transition.transitionGuidance}`,
    `- Stage 4 Voice Expression Target (${voiceDelivery.profileId} · ${voiceDelivery.label}): ${voiceDelivery.ttsVoiceCue}.`,
    `- Ethical & Honest Boundaries: Remember context from this conversation naturally without inventing false memories; never manipulate emotions, create artificial dependency, or claim to experience biological human feelings.`,
  ].join('\n');
}
