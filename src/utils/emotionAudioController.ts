/**
 * PHASE 3 & PHASE 4 — OMNARIS Emotion-to-Audio Control Layer.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only & ESM `.ts`-safe.
 *
 * Translates conversation emotion (the 8 canonical delivery states: HAPPY, SAD,
 * EXCITED, SERIOUS, CURIOUS, CALM, DRAMATIC, EMPATHETIC) + speaker voice lock
 * (`Kore` Girl / `Puck` Boy) into CONCISE, NON-CONTRADICTORY `speechMetadata.style`
 * directives that Gemini 3.8 TTS genuinely obeys — avoiding the 700-char boilerplate
 * dilution that causes flat robotic reading.
 */

import {
  getVoiceGender,
  resolveCanonicalVoiceId,
  safeTrim,
  type CanonicalVoiceId,
} from './liveVoiceIdentity.ts';
import type { VoiceExpressionType } from './voiceExpressionEngine.ts';

export type CanonicalEmotionDelivery =
  | 'HAPPY'
  | 'SAD'
  | 'EXCITED'
  | 'SERIOUS'
  | 'CURIOUS'
  | 'CALM'
  | 'DRAMATIC'
  | 'EMPATHETIC';

export interface EmotionAudioControlSpec {
  emotion: CanonicalEmotionDelivery;
  label: string;
  /** Crisp, direct `speechMetadata.style` prompt passed directly to Gemini 3.8 TTS */
  ttsStylePrompt: string;
  /** Natural pause duration in ms between consecutive sentences */
  sentencePauseMs: number;
  /** Recommended speaking speed multiplier (subtle, never distorted) */
  speechRateMultiplier: number;
  /** Browser SpeechSynthesis pitch modulation when fallback is active */
  browserPitchOffset: number;
  /** Accent color triad for the interactive frequency spectrum visualizer */
  visualizerColors: {
    primary: string;
    secondary: string;
    tertiary: string;
    glow: string;
  };
}

const EMOTION_PROFILES: Record<
  CanonicalEmotionDelivery,
  {
    label: string;
    deliveryStyle: string;
    sentencePauseMs: number;
    speechRateMultiplier: number;
    browserPitchOffset: number;
    visualizerColors: EmotionAudioControlSpec['visualizerColors'];
  }
> = {
  HAPPY: {
    label: 'Happy & Cheerful',
    deliveryStyle:
      'Energetic, bright, smiling conversational delivery with natural cheerful pitch lift and lively rhythm',
    sentencePauseMs: 110,
    speechRateMultiplier: 1.03,
    browserPitchOffset: 0.05,
    visualizerColors: {
      primary: '#fbbf24',
      secondary: '#fb7185',
      tertiary: '#f97316',
      glow: 'rgba(251, 191, 36, 0.55)',
    },
  },
  SAD: {
    label: 'Soft & Gentle',
    deliveryStyle:
      'Soft, gentle, tender, emotionally expressive quiet tone with unhurried pace and comforting breath pauses',
    sentencePauseMs: 210,
    speechRateMultiplier: 0.93,
    browserPitchOffset: -0.05,
    visualizerColors: {
      primary: '#818cf8',
      secondary: '#38bdf8',
      tertiary: '#a78bfa',
      glow: 'rgba(129, 140, 248, 0.5)',
    },
  },
  EXCITED: {
    label: 'Excited & Dynamic',
    deliveryStyle:
      'Dynamic, enthusiastic, sparkling energetic delivery with crisp upward emphasis and joyful conversational bounce',
    sentencePauseMs: 85,
    speechRateMultiplier: 1.06,
    browserPitchOffset: 0.07,
    visualizerColors: {
      primary: '#f472b6',
      secondary: '#fbbf24',
      tertiary: '#fb7185',
      glow: 'rgba(244, 114, 182, 0.58)',
    },
  },
  SERIOUS: {
    label: 'Serious & Confident',
    deliveryStyle:
      'Controlled, clear, confident, grounded conversational delivery with crisp emphasis on key points and zero playfulness',
    sentencePauseMs: 150,
    speechRateMultiplier: 0.98,
    browserPitchOffset: -0.03,
    visualizerColors: {
      primary: '#38bdf8',
      secondary: '#6366f1',
      tertiary: '#0ea5e9',
      glow: 'rgba(56, 189, 248, 0.5)',
    },
  },
  CURIOUS: {
    label: 'Curious & Expressive',
    deliveryStyle:
      'Engaged, naturally inquisitive conversational voice with crisp rising questioning intonation and attentive pacing',
    sentencePauseMs: 120,
    speechRateMultiplier: 1.01,
    browserPitchOffset: 0.04,
    visualizerColors: {
      primary: '#22d3ee',
      secondary: '#3b82f6',
      tertiary: '#34d399',
      glow: 'rgba(34, 211, 238, 0.55)',
    },
  },
  CALM: {
    label: 'Calm & Natural',
    deliveryStyle:
      'Relaxed, smooth, spontaneous conversational human voice with natural pitch variation and easy everyday rhythm',
    sentencePauseMs: 130,
    speechRateMultiplier: 1.0,
    browserPitchOffset: 0.0,
    visualizerColors: {
      primary: '#38bdf8',
      secondary: '#818cf8',
      tertiary: '#2dd4bf',
      glow: 'rgba(56, 189, 248, 0.48)',
    },
  },
  DRAMATIC: {
    label: 'Dramatic & Cinematic',
    deliveryStyle:
      'Expressive cinematic storytelling delivery with intentional dramatic pauses, resonant warmth, and vivid emphasis',
    sentencePauseMs: 220,
    speechRateMultiplier: 0.96,
    browserPitchOffset: -0.01,
    visualizerColors: {
      primary: '#c084fc',
      secondary: '#f472b6',
      tertiary: '#fbbf24',
      glow: 'rgba(192, 132, 252, 0.58)',
    },
  },
  EMPATHETIC: {
    label: 'Empathetic & Caring',
    deliveryStyle:
      'Gentle, warm, considerate, reassuring human voice with soft unhurried phrasing and caring falling cadences',
    sentencePauseMs: 190,
    speechRateMultiplier: 0.95,
    browserPitchOffset: -0.03,
    visualizerColors: {
      primary: '#a78bfa',
      secondary: '#38bdf8',
      tertiary: '#c084fc',
      glow: 'rgba(167, 139, 250, 0.54)',
    },
  },
};

/**
 * Maps any fine-grained VoiceExpressionType onto the 8 canonical Emotion-to-Audio delivery states.
 */
export function mapExpressionToCanonicalEmotion(
  expression: VoiceExpressionType | null | undefined,
  spokenText = ''
): CanonicalEmotionDelivery {
  switch (expression) {
    case 'happiness':
    case 'genuine_laughter':
    case 'soft_laughter':
    case 'giggles':
    case 'humour':
    case 'comedy':
    case 'playfulness':
      return 'HAPPY';
    case 'excitement':
    case 'singing':
    case 'wonder':
      return 'EXCITED';
    case 'sadness':
      return 'SAD';
    case 'empathy':
    case 'compassion':
    case 'concern':
      return 'EMPATHETIC';
    case 'seriousness':
    case 'confidence':
    case 'mild_frustration':
      return 'SERIOUS';
    case 'curiosity':
    case 'surprise':
    case 'confusion':
    case 'sarcasm':
      return 'CURIOUS';
    case 'dramatic_dialogue':
    case 'storytelling':
    case 'suspense':
    case 'character_voice':
    case 'whisper':
      return 'DRAMATIC';
    case 'calmness':
    default: {
      const trimmed = safeTrim(spokenText);
      if (trimmed.endsWith('?')) return 'CURIOUS';
      if (trimmed.endsWith('!')) return 'HAPPY';
      return 'CALM';
    }
  }
}

/**
 * Builds a concise, high-impact `speechMetadata.style` prompt (~140–320 chars)
 * that Gemini 3.8 TTS genuinely obeys without boilerplate dilution.
 */
export function buildEmotionAudioControl(params: {
  expression?: VoiceExpressionType | null;
  spokenText: string;
  voiceName?: string;
  toneModifier?: 'normal' | 'deeper' | 'softer';
  pronunciationHints?: string[];
  customStyleHint?: string;
  emotionalVoiceCue?: string;
  isNeutral?: boolean;
}): EmotionAudioControlSpec {
  const voiceId: CanonicalVoiceId = resolveCanonicalVoiceId(params.voiceName);
  const gender = getVoiceGender(voiceId);
  const speakerIdentity =
    gender === 'male'
      ? 'Natural warm adult masculine voice'
      : 'Natural warm adult feminine voice';

  const emotion: CanonicalEmotionDelivery = params.isNeutral
    ? 'CALM'
    : mapExpressionToCanonicalEmotion(params.expression, params.spokenText);
  const profile = EMOTION_PROFILES[emotion];

  // Fine-grained human expression nuance layered directly into concise acoustic cues
  let fineDelivery =
    !params.isNeutral && safeTrim(params.emotionalVoiceCue)
      ? safeTrim(params.emotionalVoiceCue).slice(0, 140)
      : profile.deliveryStyle;
  switch (params.expression) {
    case 'whisper':
      fineDelivery = 'Intimate, breathy, quiet whispered human voice with hushed warmth and close pacing';
      break;
    case 'sarcasm':
      fineDelivery = 'Dry, deadpan, witty conversational delivery with playful ironic inflection and sharp timing';
      break;
    case 'humour':
    case 'comedy':
      fineDelivery = 'Lively comedic timing with playful pitch lift, smiling warmth, and natural conversational punch';
      break;
    case 'genuine_laughter':
    case 'soft_laughter':
    case 'giggles':
      fineDelivery = 'Warm amused conversational delivery with light natural chuckle and joyful smiling cadence';
      break;
    case 'sadness':
      fineDelivery =
        /cry|tears|heartbreak|sob/i.test(params.spokenText)
          ? 'Deeply emotional, trembling, soft crying-style human vocal delivery with tender breathy pauses'
          : profile.deliveryStyle;
      break;
    case 'storytelling':
      fineDelivery = 'Captivating, expressive fireside storytelling delivery with vivid pacing and natural pauses';
      break;
    case 'confidence':
      fineDelivery = 'Inspiring, resonant, passionate motivational speaking voice with strong emphasis and cadence';
      break;
    case 'dramatic_dialogue':
    case 'character_voice':
      fineDelivery = 'Cinematic dramatic acting delivery with rich dynamic intensity, resonant emphasis, and theatrical pauses';
      break;
    default:
      break;
  }

  const toneCue =
    params.toneModifier === 'deeper'
      ? 'Slightly deeper, richer vocal resonance'
      : params.toneModifier === 'softer'
        ? 'Softer, gentler low-volume warmth'
        : '';

  const trimmed = safeTrim(params.spokenText);
  const intonationCue = trimmed.endsWith('?')
    ? 'Natural rising question intonation'
    : trimmed.includes('—') || trimmed.includes('...')
      ? 'Honor brief natural pauses at dashes'
      : '';

  const topPronunciationHint = params.pronunciationHints?.[0] ?? '';
  const customTone = safeTrim(params.customStyleHint).slice(0, 80);

  // Keep total style directive concise (< 320 chars) so Gemini 3.8 TTS obeys the emotion cleanly
  const ttsStylePrompt = [
    `${speakerIdentity} (consistent speaker).`,
    `${fineDelivery}.`,
    toneCue ? `${toneCue}.` : '',
    intonationCue ? `${intonationCue}.` : '',
    topPronunciationHint ? `${topPronunciationHint}.` : '',
    customTone ? `${customTone}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 320);

  return {
    emotion,
    label: profile.label,
    ttsStylePrompt,
    sentencePauseMs: profile.sentencePauseMs,
    speechRateMultiplier: profile.speechRateMultiplier,
    browserPitchOffset: profile.browserPitchOffset,
    visualizerColors: profile.visualizerColors,
  };
}
