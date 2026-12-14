/**
 * OMNARIS Advanced Human Expression & Vocal Intelligence Engine.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only & ESM `.ts`-safe.
 *
 * Produces a structured internal vocal performance plan for every turn without
 * breaking the locked speaker identity (`Kore` / `Puck`) or TTS pipeline:
 *   - Response Intent & Dynamic Voice Personality Mode (8 modes)
 *   - Emotional Style (mapped onto the 27-expression VoiceExpressionEngine)
 *   - Supported Vocal Behaviours (`<laugh>`, `<breath>`, `<gasp>`, sighs, whispers,
 *     dramatic pauses, crying-style softness, expressive heroic projection, storytelling,
 *     character performance)
 *   - Dialogue Performance Engine (cinematic monologues, comedy dialogues, emotional
 *     dialogues, motivational speeches, story narration, fictional character voices)
 *   - Honest Singing Mode Disclosure (original lyrics + melody/tempo/genre guide +
 *     rhythmic lyrical recital via speech TTS, explicitly disclosing that dedicated
 *     studio sung melody audio requires a paid music model such as `lyria-3-clip-preview`)
 *   - 6 Priority Languages + Regional Code-Switching:
 *     English, Kannada/Kanglish, Hindi/Hinglish, Tamil/Tanglish, Telugu/Tenglish, Malayalam/Manglish
 */

import { safeTrim } from './liveVoiceIdentity.ts';
import {
  classifyVoiceExpression,
  type SupportedVocalBurstTag,
  type VoiceExpressionType,
} from './voiceExpressionEngine.ts';

export type VoicePersonalityMode =
  | 'casual'
  | 'professional'
  | 'cinematic'
  | 'emotional'
  | 'comedy'
  | 'storytelling'
  | 'character'
  | 'singing';

export type VocalBehaviorCue =
  | 'natural_laughter'
  | 'soft_chuckle'
  | 'dramatic_laughter'
  | 'sigh'
  | 'gasp'
  | 'crying_performance'
  | 'emotional_pause'
  | 'whisper'
  | 'expressive_shout'
  | 'excited_reaction'
  | 'dramatic_dialogue'
  | 'storytelling_narration'
  | 'character_voice';

export type DialoguePerformanceType =
  | 'none'
  | 'cinematic_monologue'
  | 'comedy_dialogue'
  | 'emotional_dialogue'
  | 'motivational_speech'
  | 'story_narration'
  | 'character_roleplay'
  | 'lyrical_songwriting';

export type AudioGenerationMode =
  | 'expressive_speech'
  | 'dialogue_performance'
  | 'singing_lyrics_only_needs_music_model';

export interface SingingAudioCapability {
  dedicatedMusicModelConnected: boolean;
  requiredModel: string;
  currentSpeechModel: string;
  honestNotice: string;
}

export interface VocalLanguageProfile {
  primaryLanguage:
    | 'english'
    | 'kannada'
    | 'kanglish'
    | 'hindi'
    | 'hinglish'
    | 'tamil'
    | 'tanglish'
    | 'telugu'
    | 'tenglish'
    | 'malayalam'
    | 'manglish'
    | 'telugu_kannada';
  bcp47: string;
  isCodeSwitched: boolean;
  regionalSlangStyle: string;
}

export interface VocalIntelligencePlan {
  responseIntent:
    | 'conversation'
    | 'support'
    | 'technical_professional'
    | 'comedy_entertainment'
    | 'cinematic_dialogue'
    | 'storytelling'
    | 'character_performance'
    | 'singing_songwriting';
  speakingMode: VoicePersonalityMode;
  dialoguePerformance: DialoguePerformanceType;
  emotionalStyle: VoiceExpressionType;
  vocalBehaviors: VocalBehaviorCue[];
  audioGenerationMode: AudioGenerationMode;
  singingAudioCapability: SingingAudioCapability;
  voiceParameters: {
    pauseRhythm: 'short' | 'natural' | 'reflective';
    intensityHint: 'subtle' | 'balanced' | 'vivid';
    prosodyCue: string;
    supportedVocalBurstTag: SupportedVocalBurstTag;
  };
  deliveryInstructions: string;
  characterStyleHint: string | null;
  languageProfile: VocalLanguageProfile;
}

const SINGING_CAPABILITY_HONEST_STATE: SingingAudioCapability = {
  dedicatedMusicModelConnected: false,
  requiredModel: 'lyria-3-clip-preview',
  currentSpeechModel: 'gemini-3.8-flash-tts',
  honestNotice:
    'OMNARIS is connected to a speech TTS model (gemini-3.8-flash-tts), which can write original lyrics, suggest melody/tempo/genre, and perform an expressive rhythmic lyrical recital, but cannot synthesize true studio-sung melodies or instrumental music tracks without connecting a dedicated paid music model (lyria-3-clip-preview).',
};

const KANNADA_SCRIPT_RE = /[\u0C80-\u0CFF]/;
const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const MALAYALAM_SCRIPT_RE = /[\u0D00-\u0D7F]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;

const KANGLISH_CUE_RE =
  /\b(macha|machaa|guru|maga|aythu|aaythu|beda|kodbeda|modalu|kelasa|mugisu|sakkath|bejaar|scene illa|chill maadu|nodona|helu|hegiddiya|chennagide|naanu|neenu|ninna)\b/i;
const TENGLISH_CUE_RE =
  /\b(mava|cheppu|cheppandi|sare|sarele|baagundi|bagundi|lite teesko|tension padaku|nijanga|kadha|aipoindi|ela unnav|nuvvu|nenu|neeku|naaku|keka|chiraku|baadha|manasu baledu|vaddhu)\b/i;
const TANGLISH_CUE_RE =
  /\b(machan|nanba|semma|vera level|epdi|irukka|enna aachu|seri|poda|vidu|kavala|romba|vanakkam|thala|machi|nalla irukku|paaru|sollu|vaanga|ponga)\b/i;
const MANGLISH_CUE_RE =
  /\b(machane|aliyan|mone|adipoli|pwoli|entha|sughamano|kidilan|chetta|chechi|kuzhappam|pinne alla|njan|sherikkum|namaskaram|poli|mwole|kollam)\b/i;
const HINGLISH_CUE_RE =
  /\b(kaise|kaisa|kya|bhai|yaar|haan|nahi|nahin|karo|karna|mera|meri|tera|teri|bahut|bohot|mast|badhiya|theek|thik|chalo|batao|samjhao|dost|abhi|kal|aaj)\b/i;

export function detectVocalLanguageProfile(
  text: string,
  selectedLanguage?: string
): VocalLanguageProfile {
  const trimmed = safeTrim(text);
  const sel = safeTrim(selectedLanguage).toLowerCase();

  if (sel && sel !== 'auto') {
    if (sel === 'tamil') {
      return {
        primaryLanguage: 'tamil',
        bcp47: 'ta-IN',
        isCodeSwitched: false,
        regionalSlangStyle: 'Natural colloquial Tamil with crisp everyday cadence',
      };
    }
    if (sel === 'tanglish' || sel === 'tamil + english') {
      return {
        primaryLanguage: 'tanglish',
        bcp47: 'ta-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Colloquial Chennai/Tamil-English (Tanglish) code-switching',
      };
    }
    if (sel === 'malayalam') {
      return {
        primaryLanguage: 'malayalam',
        bcp47: 'ml-IN',
        isCodeSwitched: false,
        regionalSlangStyle: 'Natural colloquial Malayalam with warm Kerala conversational melody',
      };
    }
    if (sel === 'manglish' || sel === 'malayalam + english') {
      return {
        primaryLanguage: 'manglish',
        bcp47: 'ml-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Colloquial Kerala Malayalam-English (Manglish) code-switching',
      };
    }
    if (sel === 'kannada') {
      return {
        primaryLanguage: 'kannada',
        bcp47: 'kn-IN',
        isCodeSwitched: false,
        regionalSlangStyle: 'Natural spoken Kannada',
      };
    }
    if (sel === 'kanglish' || sel === 'kannada + english') {
      return {
        primaryLanguage: 'kanglish',
        bcp47: 'kn-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Colloquial Bengaluru Kannada-English (Kanglish) code-switching',
      };
    }
    if (sel === 'telugu') {
      return {
        primaryLanguage: 'telugu',
        bcp47: 'te-IN',
        isCodeSwitched: false,
        regionalSlangStyle: 'Natural conversational Telugu',
      };
    }
    if (sel === 'tenglish' || sel === 'telugu + english') {
      return {
        primaryLanguage: 'tenglish',
        bcp47: 'te-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Colloquial Telugu-English (Tenglish) code-switching',
      };
    }
    if (sel === 'telkannada' || sel === 'telugu + kannada') {
      return {
        primaryLanguage: 'telugu_kannada',
        bcp47: 'kn-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Bilingual Telugu-Kannada South Indian conversational blend',
      };
    }
    if (sel === 'hindi') {
      return {
        primaryLanguage: 'hindi',
        bcp47: 'hi-IN',
        isCodeSwitched: false,
        regionalSlangStyle: 'Natural conversational Hindi',
      };
    }
    if (sel === 'hinglish' || sel === 'hindi + english') {
      return {
        primaryLanguage: 'hinglish',
        bcp47: 'hi-IN',
        isCodeSwitched: true,
        regionalSlangStyle: 'Colloquial everyday Hindi-English (Hinglish) code-switching',
      };
    }
  }

  const hasLatin = /[a-zA-Z]{3,}/.test(trimmed);
  if (TAMIL_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: hasLatin ? 'tanglish' : 'tamil',
      bcp47: 'ta-IN',
      isCodeSwitched: hasLatin,
      regionalSlangStyle: hasLatin
        ? 'Colloquial Tamil-English (Tanglish) code-switching'
        : 'Natural conversational Tamil',
    };
  }
  if (MALAYALAM_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: hasLatin ? 'manglish' : 'malayalam',
      bcp47: 'ml-IN',
      isCodeSwitched: hasLatin,
      regionalSlangStyle: hasLatin
        ? 'Colloquial Malayalam-English (Manglish) code-switching'
        : 'Natural conversational Malayalam',
    };
  }
  if (TELUGU_SCRIPT_RE.test(trimmed) && KANNADA_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: 'telugu_kannada',
      bcp47: 'kn-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Bilingual Telugu-Kannada conversational blend',
    };
  }
  if (TELUGU_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: hasLatin ? 'tenglish' : 'telugu',
      bcp47: 'te-IN',
      isCodeSwitched: hasLatin,
      regionalSlangStyle: hasLatin
        ? 'Colloquial Telugu-English (Tenglish) code-switching'
        : 'Natural conversational Telugu',
    };
  }
  if (KANNADA_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: hasLatin ? 'kanglish' : 'kannada',
      bcp47: 'kn-IN',
      isCodeSwitched: hasLatin,
      regionalSlangStyle: hasLatin
        ? 'Colloquial Bengaluru Kannada-English (Kanglish) code-switching'
        : 'Natural conversational Kannada',
    };
  }
  if (DEVANAGARI_SCRIPT_RE.test(trimmed)) {
    return {
      primaryLanguage: hasLatin ? 'hinglish' : 'hindi',
      bcp47: 'hi-IN',
      isCodeSwitched: hasLatin,
      regionalSlangStyle: hasLatin
        ? 'Colloquial everyday Hindi-English (Hinglish)'
        : 'Natural conversational Hindi',
    };
  }

  const hasMalayalamCue = MANGLISH_CUE_RE.test(trimmed);
  const hasTamilCue = TANGLISH_CUE_RE.test(trimmed);
  const hasTeluguCue = TENGLISH_CUE_RE.test(trimmed);
  const hasKannadaCue = KANGLISH_CUE_RE.test(trimmed);

  if (hasMalayalamCue) {
    return {
      primaryLanguage: 'manglish',
      bcp47: 'ml-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Colloquial Kerala Malayalam-English (Manglish) code-switching',
    };
  }
  if (hasTamilCue) {
    return {
      primaryLanguage: 'tanglish',
      bcp47: 'ta-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Colloquial Chennai Tamil-English (Tanglish) code-switching',
    };
  }
  if (hasTeluguCue && hasKannadaCue) {
    return {
      primaryLanguage: 'telugu_kannada',
      bcp47: 'kn-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Bilingual Telugu-Kannada conversational blend',
    };
  }
  if (hasTeluguCue) {
    return {
      primaryLanguage: 'tenglish',
      bcp47: 'te-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Colloquial Telugu-English (Tenglish) code-switching',
    };
  }
  if (hasKannadaCue) {
    return {
      primaryLanguage: 'kanglish',
      bcp47: 'kn-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Colloquial Bengaluru Kannada-English (Kanglish) code-switching',
    };
  }
  const hinglishHits = trimmed.match(new RegExp(HINGLISH_CUE_RE.source, 'gi')) ?? [];
  if (hinglishHits.length >= 2) {
    return {
      primaryLanguage: 'hinglish',
      bcp47: 'hi-IN',
      isCodeSwitched: true,
      regionalSlangStyle: 'Colloquial Hindi-English (Hinglish) code-switching',
    };
  }

  return {
    primaryLanguage: 'english',
    bcp47: 'en-IN',
    isCodeSwitched: false,
    regionalSlangStyle: 'Natural expressive conversational English',
  };
}

function extractCharacterHint(prompt: string): string | null {
  const match = prompt.match(
    /\b(?:speak like|talk like|act as|roleplay as|perform as|voice of|do a)\s+(?:a|an|the)?\s*([a-zA-Z0-9\s-]{2,36})/i
  );
  if (!match?.[1]) return null;
  const cleaned = match[1].replace(/\b(for me|please|right now|and say.*|saying.*)$/i, '').trim();
  return cleaned.length >= 2 ? cleaned : null;
}

/**
 * Produces the structured VocalIntelligencePlan for any user turn & optional reply draft.
 */
export function planVocalIntelligence(params: {
  prompt: string;
  replyText?: string;
  selectedLanguage?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  forcedMode?: VoicePersonalityMode;
}): VocalIntelligencePlan {
  const prompt = safeTrim(params.prompt);
  const replyText = safeTrim(params.replyText);
  const combined = `${prompt}\n${replyText}`.toLowerCase();
  const promptLower = prompt.toLowerCase();
  const languageProfile = detectVocalLanguageProfile(
    replyText ? `${prompt} ${replyText}` : prompt,
    params.selectedLanguage
  );

  const isSinging =
    params.forcedMode === 'singing' ||
    /\b(sing|song|lyrics|melody|chorus|rap for me|hum a tune|paadu|haadu|gaana|paattu|compose a song|write a song)\b/i.test(
      promptLower
    );

  const isStorytelling =
    params.forcedMode === 'storytelling' ||
    /\b(tell me a story|narrate a story|bedtime story|short story|storytelling|narrate this|once upon a time|folk tale|story about)\b/i.test(
      promptLower
    );

  const isCharacter =
    params.forcedMode === 'character' ||
    /\b(character voice|speak like a|talk like a|act as a|roleplay as|do a pirate|do a detective|wise elder|villain voice|superhero voice|fictional character|perform as a)\b/i.test(
      promptLower
    );

  const isMotivational =
    /\b(motivational speech|inspire me|pep talk|give a speech|rally speech|hype me up)\b/i.test(
      promptLower
    );

  const isCinematic =
    params.forcedMode === 'cinematic' ||
    isMotivational ||
    /\b(dialogue|dialog|mass dialogue|movie line|cinematic|punch dialogue|dramatic line|say a dialogue|shayari|heroic line|deliver a line|monologue|dramatic monologue|emotional dialogue)\b/i.test(
      promptLower
    );

  const isComedy =
    params.forcedMode === 'comedy' ||
    /\b(comedy|stand-up|standup|funny slang|roast me|crack a joke|tell me a joke|make me laugh|comical|slang comedy|comedy dialogue)\b/i.test(
      promptLower
    );

  const isEmotionalSupport =
    params.forcedMode === 'emotional' ||
    /\b(sad|heartbroken|crying|tears|lonely|overwhelmed|stressed|anxious|worried|bejaar|baadha|manasu baledu|kavala|sankadam|tough day|rough day|comfort me|compassion)\b/i.test(
      promptLower
    );

  const isProfessional =
    params.forcedMode === 'professional' ||
    /\b(algorithm|architecture|database|typescript|python|sql|debug|theorem|calculus|financial|legal|interview|resume|executive brief|security audit|quarterly report|research paper|system design)\b/i.test(
      promptLower
    );

  let speakingMode: VoicePersonalityMode = 'casual';
  let responseIntent: VocalIntelligencePlan['responseIntent'] = 'conversation';
  let dialoguePerformance: DialoguePerformanceType = 'none';
  let audioGenerationMode: AudioGenerationMode = 'expressive_speech';

  if (isSinging) {
    speakingMode = 'singing';
    responseIntent = 'singing_songwriting';
    dialoguePerformance = 'lyrical_songwriting';
    audioGenerationMode = 'singing_lyrics_only_needs_music_model';
  } else if (isCharacter) {
    speakingMode = 'character';
    responseIntent = 'character_performance';
    dialoguePerformance = 'character_roleplay';
    audioGenerationMode = 'dialogue_performance';
  } else if (isStorytelling) {
    speakingMode = 'storytelling';
    responseIntent = 'storytelling';
    dialoguePerformance = 'story_narration';
    audioGenerationMode = 'dialogue_performance';
  } else if (isCinematic) {
    speakingMode = 'cinematic';
    responseIntent = 'cinematic_dialogue';
    dialoguePerformance = isMotivational
      ? 'motivational_speech'
      : /\b(emotional dialogue|heartbreak dialogue|sad scene)\b/i.test(promptLower)
        ? 'emotional_dialogue'
        : 'cinematic_monologue';
    audioGenerationMode = 'dialogue_performance';
  } else if (isComedy) {
    speakingMode = 'comedy';
    responseIntent = 'comedy_entertainment';
    dialoguePerformance = 'comedy_dialogue';
    audioGenerationMode = 'dialogue_performance';
  } else if (isEmotionalSupport) {
    speakingMode = 'emotional';
    responseIntent = 'support';
  } else if (isProfessional) {
    speakingMode = 'professional';
    responseIntent = 'technical_professional';
  }

  const emotionalStyle = classifyVoiceExpression({
    text: replyText || prompt,
    userPrompt: prompt,
    conversationContext: params.history
      ?.slice(-3)
      .map((h) => h.text)
      .join(' '),
  });

  const vocalBehaviors: VocalBehaviorCue[] = [];
  if (emotionalStyle === 'whisper' || /\b(whisper|quietly|psst|shh)\b/i.test(combined)) {
    vocalBehaviors.push('whisper');
  }
  if (
    emotionalStyle === 'genuine_laughter' ||
    emotionalStyle === 'comedy' ||
    /\b(haha|hahaha|roast|stand-up)\b/i.test(combined)
  ) {
    vocalBehaviors.push(
      /\b(dramatic laugh|evil laugh|bwahaha|triumphant laugh)\b/i.test(combined)
        ? 'dramatic_laughter'
        : 'natural_laughter'
    );
  } else if (
    emotionalStyle === 'soft_laughter' ||
    emotionalStyle === 'giggles' ||
    emotionalStyle === 'humour' ||
    emotionalStyle === 'playfulness'
  ) {
    vocalBehaviors.push('soft_chuckle');
  }
  if (
    emotionalStyle === 'surprise' ||
    emotionalStyle === 'suspense' ||
    emotionalStyle === 'wonder' ||
    /\b(gasp|whoa|woah|no way|wait what|suddenly)\b/i.test(combined)
  ) {
    vocalBehaviors.push('gasp');
  }
  if (/\b(crying|tears|sobbing|heartbroken|choked up)\b/i.test(combined)) {
    vocalBehaviors.push('crying_performance');
  }
  if (
    emotionalStyle === 'sadness' ||
    emotionalStyle === 'empathy' ||
    emotionalStyle === 'compassion' ||
    emotionalStyle === 'mild_frustration' ||
    /\b(sigh|heavy|exhausted|burnout)\b/i.test(combined)
  ) {
    vocalBehaviors.push('sigh');
    vocalBehaviors.push('emotional_pause');
  }
  if (
    (isMotivational || /\b(shout|roar|rally|charge|victory cry)\b/i.test(combined)) &&
    speakingMode !== 'emotional' &&
    speakingMode !== 'professional'
  ) {
    vocalBehaviors.push('expressive_shout');
  }
  if (emotionalStyle === 'excitement') {
    vocalBehaviors.push('excited_reaction');
  }
  if (speakingMode === 'cinematic') vocalBehaviors.push('dramatic_dialogue');
  if (speakingMode === 'storytelling') vocalBehaviors.push('storytelling_narration');
  if (speakingMode === 'character') vocalBehaviors.push('character_voice');

  const uniqueBehaviors = Array.from(new Set(vocalBehaviors));

  let supportedVocalBurstTag: SupportedVocalBurstTag = null;
  if (
    uniqueBehaviors.includes('natural_laughter') ||
    uniqueBehaviors.includes('dramatic_laughter') ||
    uniqueBehaviors.includes('soft_chuckle')
  ) {
    supportedVocalBurstTag = '<laugh>';
  } else if (uniqueBehaviors.includes('gasp')) {
    supportedVocalBurstTag = '<gasp>';
  } else if (
    uniqueBehaviors.includes('sigh') ||
    uniqueBehaviors.includes('crying_performance') ||
    uniqueBehaviors.includes('emotional_pause')
  ) {
    supportedVocalBurstTag = '<breath>';
  }

  const pauseRhythm: 'short' | 'natural' | 'reflective' =
    speakingMode === 'emotional' ||
    speakingMode === 'cinematic' ||
    speakingMode === 'storytelling' ||
    emotionalStyle === 'suspense' ||
    emotionalStyle === 'compassion' ||
    emotionalStyle === 'sadness'
      ? 'reflective'
      : emotionalStyle === 'excitement' || emotionalStyle === 'surprise'
        ? 'short'
        : 'natural';

  const intensityHint: 'subtle' | 'balanced' | 'vivid' =
    speakingMode === 'professional'
      ? 'subtle'
      : speakingMode === 'cinematic' ||
          speakingMode === 'comedy' ||
          speakingMode === 'character' ||
          speakingMode === 'storytelling' ||
          speakingMode === 'singing'
        ? 'vivid'
        : 'balanced';

  const characterStyleHint = isCharacter ? extractCharacterHint(prompt) || 'theatrical narrator' : null;

  const modeProsodyMap: Record<VoicePersonalityMode, string> = {
    casual: 'Warm, relaxed everyday human cadence with crisp contractions and natural micro-pauses',
    professional: 'Clear, articulate, confident pacing with sharp key-point emphasis and zero filler',
    cinematic: 'Resonant cinematic pacing with deliberate dramatic pauses (— / ...) and rising climax weight',
    emotional: 'Tender, unhurried, deeply supportive human warmth with gentle breath pauses and zero jokes',
    comedy: 'Crisp stand-up comic timing with rhythmic slang setup, beat pause, and witty punchline landing',
    storytelling: 'Atmospheric narrator cadence with vivid imagery rhythm and unhurried scene-beat pauses',
    character: `Expressive theatrical character delivery (${characterStyleHint || 'playful persona'}) while keeping ONE locked speaker voice`,
    singing: 'Rhythmic, lyrical vocal recital cadence (speech TTS — NOT pretending to be a full studio sung track)',
  };

  const deliveryInstructions =
    speakingMode === 'singing'
      ? `Write original rhythmic lyrics in ${languageProfile.regionalSlangStyle} with a brief melody/tempo/genre suggestion, perform them cleanly with flowing rhythmic cadence, and transparently mention once that OMNARIS currently uses speech TTS (so full studio sung melody/music generation needs a dedicated music model like lyria-3-clip-preview).`
      : `${modeProsodyMap[speakingMode]}. Mirror ${languageProfile.regionalSlangStyle}. Active behaviours: ${
          uniqueBehaviors.length > 0 ? uniqueBehaviors.join(', ') : 'natural conversational rhythm'
        }.`;

  return {
    responseIntent,
    speakingMode,
    dialoguePerformance,
    emotionalStyle,
    vocalBehaviors: uniqueBehaviors,
    audioGenerationMode,
    singingAudioCapability: { ...SINGING_CAPABILITY_HONEST_STATE },
    voiceParameters: {
      pauseRhythm,
      intensityHint,
      prosodyCue: modeProsodyMap[speakingMode],
      supportedVocalBurstTag,
    },
    deliveryInstructions,
    characterStyleHint,
    languageProfile,
  };
}

/**
 * Generates the compact system prompt directive from a VocalIntelligencePlan.
 */
export function buildVocalIntelligenceDirective(plan: VocalIntelligencePlan): string {
  const lines = [
    `Vocal Intelligence Engine (Mode: ${plan.speakingMode} | Emotion: ${plan.emotionalStyle} | Performance: ${plan.dialoguePerformance}):`,
    `- Delivery Direction: ${plan.deliveryInstructions}`,
    `- Dynamic Voice Personality: Adapt seamlessly across Casual, Professional, Cinematic, Emotional, Comedy, Storytelling, Character, and Singing modes while strictly keeping ONE consistent locked OMNARIS voice.`,
  ];

  if (plan.speakingMode === 'singing') {
    lines.push(
      `- Honest Singing Capability Rule: Generate original, catchy, rhythmic lyrics in the user's language/slang (4-8 flowing lines with commas and em-dashes, no stiff "[Verse 1]" brackets) plus a brief melody/tempo/genre note. Be 100% honest: DO NOT claim you synthesized a studio-sung vocal track with music — briefly note that this voice uses speech TTS for an expressive lyrical recital, and true sung melody/music audio requires connecting a dedicated music model (lyria-3-clip-preview).`
    );
  } else if (plan.dialoguePerformance !== 'none') {
    lines.push(
      `- Dialogue Performance Engine (${plan.dialoguePerformance}): Deliver natural spoken phrasing with authentic dramatic pauses ("—", "..."), vivid emotional texture, and zero stiff stage-direction brackets like "[sighs]" or "[laughs]" that sound awkward read aloud.`
    );
  }

  if (plan.characterStyleHint) {
    lines.push(
      `- Character Performance Hint: Adopt the playful phrasing and attitude of "${plan.characterStyleHint}" naturally while keeping OMNARIS's clean voice.`
    );
  }

  return lines.join('\n');
}
