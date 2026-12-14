/**
 * PHASE 2 & PHASE 5 — OMNARIS Intelligent Speech Text Normalization & Pronunciation Engine.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only & ESM `.ts`-safe.
 *
 * Strictly separates VISUAL DISPLAY TEXT (untouched, keeps emojis, markdown, URLs, code)
 * from SPOKEN SPEECH TEXT sent to TTS engines.
 *
 * Handles:
 *  - Unicode emojis & pictographs (stripped cleanly; never read literally as "fire" or "rocket")
 *  - Markdown formatting, links, headings, blockquotes, lists, fenced code blocks
 *  - Raw JSON structures, internal system instructions, tool metadata
 *  - URLs, file paths, decorative Unicode symbols
 *  - Brand & acronym pronunciation ("OMNARIS" -> "Omnaris", ALL-CAPS softening)
 *  - Common abbreviations, units, currency, and contextual mathematical symbols
 *  - Multilingual script & code-switch preservation (English, Kannada, Kanglish, Hindi,
 *    Hinglish, Telugu, Tenglish, Tamil, Tanglish, Malayalam, Manglish)
 *  - Incremental sentence boundary extraction for streaming LLM -> TTS playback
 */

import { safeTrim } from './liveVoiceIdentity.ts';
import {
  detectInputLanguage,
  resolveBcp47ForLanguage,
  type DetectedInputLanguage,
} from './omnarisPersonalityCore.ts';

export interface SpeechNormalizationOptions {
  /** Only set true if the user explicitly asked to read emojis aloud */
  allowLiteralEmojis?: boolean;
  /** Preserve Gemini 3.8 Flash TTS native vocal burst tags (`<laugh>`, `<breath>`, `<gasp>`) */
  preserveVocalBurstTags?: boolean;
  /** Optional user-selected language hint */
  languageHint?: string;
}

export interface NormalizedSpeechResult {
  /** Original visual text kept completely intact for UI captions */
  displayText: string;
  /** Clean, natural spoken text ready for TTS synthesis */
  spokenText: string;
  /** Number of emoji / pictograph tokens removed */
  strippedEmojisCount: number;
  /** Whether markdown or decorative formatting was stripped */
  strippedFormatting: boolean;
  /** Whether fenced code blocks, JSON payloads, or tool metadata were omitted */
  strippedCodeOrJson: boolean;
  /** Detected spoken language */
  detectedLanguage: DetectedInputLanguage;
  /** BCP-47 locale for TTS & pronunciation guidance */
  bcp47: string;
  /** Concise pronunciation guidance hints for TTS `speechMetadata.style` */
  pronunciationHints: string[];
}

// Broad Unicode Emoji & Pictograph matcher (handles ZWJ sequences, variation selectors, skin tones, keycaps, flags)
const EMOJI_SEQUENCE_RE =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[#*0-9]\uFE0F?\u20E3|(?:\p{Extended_Pictographic}|\p{Emoji_Presentation})(?:\uFE0F|\uFE0E|[\u{1F3FB}-\u{1F3FF}]|\u200D(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}))*)/gu;

// Decorative geometric, arrow, box-drawing, and dingbat symbols never meant to be spoken aloud
const DECORATIVE_SYMBOLS_RE =
  /[\u2190-\u21FF\u2500-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2022\u2023\u2043\u2219\u25AA\u25AB\u25CF\u25CB\u25C6\u25C7\u2605\u2606\u2713\u2714\u2717\u2718\u2728\u2764\uFE0F\u200D]/gu;

// Internal system / tool / stage-direction metadata that must NEVER be spoken
const SYSTEM_OR_TOOL_META_RE =
  /\[(?:system|tool_call|tool_result|metadata|internal|thought|reasoning|debug|verse\s*\d*|chorus|bridge|outro|intro|hook|sighs?|laughs?|chuckles?|whispers?|gasps?|pause|beat|applause)[^\]]*\]/gi;

// Legitimate acronyms that should stay uppercase (TTS knows them naturally)
const PRESERVE_ACRONYMS = new Set([
  'AI',
  'API',
  'APIs',
  'NASA',
  'ISRO',
  'UI',
  'UX',
  'URL',
  'SQL',
  'HTML',
  'CSS',
  'JSON',
  'CPU',
  'GPU',
  'RAM',
  'SSD',
  'DNA',
  'RNA',
  'GDP',
  'CEO',
  'CTO',
  'CFO',
  'PDF',
  'USB',
  'LED',
  'TV',
  'GPS',
  'OTP',
  'UPI',
  'IIT',
  'MIT',
  'USA',
  'UK',
  'UN',
  'WHO',
  'RBI',
  'EMI',
  'FAQ',
  'AM',
  'PM',
  'OK',
  'ID',
  'OS',
  'IP',
  'VR',
  'AR',
  'ML',
  'LLM',
  'TTS',
  'PCM',
  'WAV',
  'BPM',
  'Hz',
  'kHz',
  'dB',
]);

/**
 * Strips raw JSON objects/arrays embedded in replies without harming normal prose.
 */
function stripEmbeddedJsonPayloads(text: string): { text: string; stripped: boolean } {
  let stripped = false;
  // Remove standalone multi-key JSON objects like {"status": "ok", "count": 3}
  const out = text.replace(/\{\s*"[^"]{1,40}"\s*:\s*[\s\S]{4,1200}?\}/g, () => {
    stripped = true;
    return ' ';
  });
  return { text: out, stripped };
}

/**
 * Normalizes shouty ALL-CAPS words ("AMAZING" -> "amazing") and brand names
 * ("OMNARIS" -> "Omnaris") so TTS never spells words letter-by-letter or shouts mechanically.
 */
function normalizeAllCapsAndBrands(text: string): string {
  // Brand pronunciations first (keeps natural word stress, never spelled letter-by-letter)
  let out = text
    .replace(/\bOMNARIS\b/g, 'Omnaris')
    .replace(/\bOLYMGATE\b/g, 'OlymGate');

  // Soften ALL-CAPS emphasis words (4+ ASCII letters not in acronym allowlist)
  out = out.replace(/\b([A-Z]{4,})\b/g, (word, _cap, offset: number, full: string) => {
    if (PRESERVE_ACRONYMS.has(word)) return word;
    const isSentenceStart =
      offset === 0 || /[.!?।॥]\s+$/.test(full.slice(Math.max(0, offset - 4), offset));
    const lower = word.toLowerCase();
    return isSentenceStart ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
  });

  return out;
}

/**
 * Expands common abbreviations, units, currencies, and contextual math symbols into natural speech.
 */
function expandAbbreviationsAndUnits(text: string): string {
  return text
    // Titles & Latin abbreviations
    .replace(/\bDr\.\s*/g, 'Doctor ')
    .replace(/\bMr\.\s*/g, 'Mister ')
    .replace(/\bMrs\.\s*/g, 'Missus ')
    .replace(/\bProf\.\s*/g, 'Professor ')
    .replace(/\bSt\.\s+/g, 'Saint ')
    .replace(/\be\.g\.,?\s*/gi, 'for example, ')
    .replace(/\bi\.e\.,?\s*/gi, 'that is, ')
    .replace(/\betc\.(?=\s|$|[,;])/gi, 'and so on')
    .replace(/\bvs\.?\s+/gi, 'versus ')
    .replace(/\bapprox\.\s*/gi, 'approximately ')
    .replace(/\bmin\.\s*/gi, 'minutes ')
    .replace(/\bhr\.\s*/gi, 'hour ')
    .replace(/\bhrs\.\s*/gi, 'hours ')
    // Currency & Units
    .replace(/₹\s*(\d+(?:[.,]\d+)?)/g, '$1 rupees')
    .replace(/\$\s*(\d+(?:[.,]\d+)?)/g, '$1 dollars')
    .replace(/€\s*(\d+(?:[.,]\d+)?)/g, '$1 euros')
    .replace(/£\s*(\d+(?:[.,]\d+)?)/g, '$1 pounds')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '$1 percent')
    .replace(/(\d+(?:\.\d+)?)\s*°\s*C\b/gi, '$1 degrees Celsius')
    .replace(/(\d+(?:\.\d+)?)\s*°\s*F\b/gi, '$1 degrees Fahrenheit')
    .replace(/(\d+(?:\.\d+)?)\s*km\/h\b/gi, '$1 kilometers per hour')
    .replace(/(\d+(?:\.\d+)?)\s*m\/s\b/gi, '$1 meters per second')
    .replace(/(\d+(?:\.\d+)?)\s*mph\b/gi, '$1 miles per hour')
    .replace(/(\d+(?:\.\d+)?)\s*ms\b/g, '$1 milliseconds')
    .replace(/(\d+(?:\.\d+)?)\s*GB\b/g, '$1 gigabytes')
    .replace(/(\d+(?:\.\d+)?)\s*MB\b/g, '$1 megabytes')
    // Contextual math symbols between numbers or variables
    .replace(/(\d)\s*×\s*(\d)/g, '$1 times $2')
    .replace(/(\d)\s*÷\s*(\d)/g, '$1 divided by $2')
    .replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2')
    .replace(/(\d)\s*=\s*(\d)/g, '$1 equals $2')
    .replace(/\s*≠\s*/g, ' is not equal to ')
    .replace(/\s*≤\s*/g, ' is less than or equal to ')
    .replace(/\s*≥\s*/g, ' is greater than or equal to ')
    .replace(/\s*≈\s*/g, ' is approximately ')
    .replace(/√(\d+(?:\.\d+)?)/g, 'square root of $1')
    .replace(/(\w)\s*&\s*(\w)/g, '$1 and $2');
}

/**
 * Strips emojis intelligently while preserving natural sentence cadence.
 * Example:
 *  - "Hello 😊 How are you?" -> "Hello! How are you?"
 *  - "That's incredible! 🔥🔥" -> "That's incredible!"
 *  - "OMNARIS is AMAZING 🚀" -> "Omnaris is amazing!"
 */
function stripEmojisIntelligently(text: string): {
  text: string;
  count: number;
  hadExcitementEmoji: boolean;
} {
  let count = 0;
  let hadExcitementEmoji = false;
  const excitementEmojiRe = /[🔥🚀🎉✨⚡💥🌟👏🙌🤩🥳]/u;

  // Replace emoji(s) between a word and a capitalized next sentence with a clean punctuation break
  let out = text.replace(
    new RegExp(`([A-Za-z0-9\\u0900-\\u0D7F])\\s*(${EMOJI_SEQUENCE_RE.source})+\\s+([A-Z])`, 'gu'),
    (match, prevChar: string, _em: string, nextCap: string) => {
      const emMatches = match.match(EMOJI_SEQUENCE_RE) ?? [];
      count += emMatches.length;
      if (excitementEmojiRe.test(match)) hadExcitementEmoji = true;
      return `${prevChar}! ${nextCap}`;
    }
  );

  // Replace remaining emojis cleanly
  out = out.replace(EMOJI_SEQUENCE_RE, (m) => {
    count += 1;
    if (excitementEmojiRe.test(m)) hadExcitementEmoji = true;
    return ' ';
  });

  return { text: out, count, hadExcitementEmoji };
}

/**
 * Builds concise language-specific pronunciation hints without translating the text.
 */
function buildPronunciationHints(
  spokenText: string,
  detectedLanguage: DetectedInputLanguage,
  languageHint?: string
): string[] {
  const hints: string[] = [];
  if (/\bOmnaris\b/i.test(spokenText)) {
    hints.push('Pronounce "Omnaris" smoothly as one natural word ("Om-naa-ris"), never letter by letter');
  }
  const langLower = safeTrim(languageHint).toLowerCase();
  if (
    detectedLanguage === 'kanglish' ||
    detectedLanguage === 'kannada' ||
    detectedLanguage === 'telugu_kannada' ||
    langLower.includes('kannada') ||
    langLower.includes('kanglish')
  ) {
    hints.push('Speak Kannada and Kannada-English code-switching with authentic colloquial Bengaluru rhythm');
  }
  if (
    detectedLanguage === 'telugu' ||
    detectedLanguage === 'telugu_kannada' ||
    langLower.includes('telugu') ||
    langLower.includes('tenglish')
  ) {
    hints.push('Speak Telugu and Telugu-English code-switching with authentic everyday South Indian cadence');
  }
  if (
    detectedLanguage === 'hindi' ||
    detectedLanguage === 'hinglish' ||
    langLower.includes('hindi') ||
    langLower.includes('hinglish')
  ) {
    hints.push('Speak Hindi and Hinglish words with natural conversational Indian cadence');
  }
  if (
    detectedLanguage === 'tamil' ||
    detectedLanguage === 'tanglish' ||
    langLower.includes('tamil') ||
    langLower.includes('tanglish')
  ) {
    hints.push('Speak Tamil and Tanglish code-switching with natural colloquial Chennai rhythm');
  }
  if (
    detectedLanguage === 'malayalam' ||
    detectedLanguage === 'manglish' ||
    langLower.includes('malayalam') ||
    langLower.includes('manglish')
  ) {
    hints.push('Speak Malayalam and Manglish code-switching with warm Kerala cadence');
  }
  return hints;
}

/**
 * Mandatory Text Normalization Engine before TTS.
 * Visual text stays untouched; returns clean, natural spoken text for TTS.
 */
export function normalizeTextForSpeech(
  raw: unknown,
  options: SpeechNormalizationOptions = {}
): NormalizedSpeechResult {
  const displayText = safeTrim(raw);
  if (!displayText) {
    return {
      displayText: '',
      spokenText: '',
      strippedEmojisCount: 0,
      strippedFormatting: false,
      strippedCodeOrJson: false,
      detectedLanguage: 'english',
      bcp47: 'en-IN',
      pronunciationHints: [],
    };
  }

  let working = displayText;
  let strippedFormatting = false;
  let strippedCodeOrJson = false;

  // 1. Protect supported Gemini 3.8 Flash TTS vocal burst tags if explicitly requested
  const protectedTags: string[] = [];
  if (options.preserveVocalBurstTags) {
    working = working.replace(/<(laugh|breath|gasp)>/gi, (m) => {
      const idx = protectedTags.push(m.toLowerCase()) - 1;
      return `__VOCALTAG_${idx}__`;
    });
  }

  // 2. Strip fenced code blocks, inline programming syntax, and raw JSON payloads
  if (/```[\s\S]*?```/.test(working)) {
    strippedCodeOrJson = true;
    working = working.replace(/```[\s\S]*?```/g, ' ');
  }
  const jsonClean = stripEmbeddedJsonPayloads(working);
  if (jsonClean.stripped) {
    strippedCodeOrJson = true;
    working = jsonClean.text;
  }

  // 3. Strip internal system / tool / stage-direction bracket metadata
  if (SYSTEM_OR_TOOL_META_RE.test(working)) {
    strippedFormatting = true;
    working = working.replace(SYSTEM_OR_TOOL_META_RE, ' ');
  }

  // 4. Strip HTML tags, Markdown links/images, URLs, and Markdown punctuation
  const beforeMd = working;
  working = working
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, ' ') // markdown images
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // markdown links -> keep anchor label only
    .replace(/<[^>]+>/g, ' ') // raw HTML tags
    .replace(/https?:\/\/\S+|www\.\S+/gi, ' ') // raw URLs
    .replace(/`([^`]+)`/g, (_m, inner: string) => {
      // Keep short spoken identifiers, skip long syntax snippets
      return inner.length <= 36 && !/[{}();=>]/.test(inner) ? inner : ' ';
    })
    .replace(/^\s{0,3}#{1,6}\s+/gm, '') // markdown headings
    .replace(/^\s*[-*+•]\s+/gm, '') // bullet markers
    .replace(/^\s*>\s?/gm, '') // blockquotes
    .replace(/[*_~|]/g, '') // bold/italic/strikethrough/table pipes
    .replace(/(\r\n|\r)/g, '\n');

  if (working !== beforeMd) strippedFormatting = true;

  // 5. Strip emojis intelligently unless explicitly requested
  let strippedEmojisCount = 0;
  let hadExcitementEmoji = false;
  if (!options.allowLiteralEmojis) {
    const emojiRes = stripEmojisIntelligently(working);
    working = emojiRes.text;
    strippedEmojisCount = emojiRes.count;
    hadExcitementEmoji = emojiRes.hadExcitementEmoji;
  }

  // 6. Strip decorative Unicode symbols
  const beforeDeco = working;
  working = working.replace(DECORATIVE_SYMBOLS_RE, ' ');
  if (working !== beforeDeco) strippedFormatting = true;

  // 7. Expand abbreviations, currencies, units & contextual math symbols
  working = expandAbbreviationsAndUnits(working);

  // 8. Normalize brand pronunciation ("OMNARIS" -> "Omnaris") and soften shouty ALL-CAPS
  working = normalizeAllCapsAndBrands(working);

  // 9. Clean whitespace & paragraph pauses (no excessive pause chains)
  working = working
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([!?]){2,}/g, '$1')
    .replace(/\.{4,}/g, '...')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If the original message ended with an excitement emoji and had no terminal punctuation, add '!'
  if (
    hadExcitementEmoji &&
    working.length > 0 &&
    !/[.!?।॥]$/.test(working)
  ) {
    working = `${working}!`;
  }

  // 10. Restore protected vocal burst tags
  if (protectedTags.length > 0) {
    working = working.replace(/__VOCALTAG_(\d+)__/g, (_m, idxStr: string) => {
      return protectedTags[Number(idxStr)] ?? '';
    });
  }

  const detectedLanguage = detectInputLanguage(working || displayText);
  const bcp47 = resolveBcp47ForLanguage(options.languageHint || 'Auto', detectedLanguage);
  const pronunciationHints = buildPronunciationHints(working, detectedLanguage, options.languageHint);

  return {
    displayText,
    spokenText: working,
    strippedEmojisCount,
    strippedFormatting,
    strippedCodeOrJson,
    detectedLanguage,
    bcp47,
    pronunciationHints,
  };
}

/**
 * Extracts the next complete, meaningful sentence from a streaming LLM text buffer
 * so TTS can start speaking sentence 1 immediately while sentences 2+ are still generating.
 */
export function extractNextSpeakableSentence(
  buffer: string,
  minChars = 18
): { sentence: string; remainder: string } | null {
  if (!buffer || buffer.length < minChars) return null;

  // Match sentence terminator (. ! ? । ॥) followed by whitespace (avoid breaking on "Dr. ", "e.g. ", "3.14")
  const re = /([.!?।॥]+)(?:\s+|$)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(buffer)) !== null) {
    const endIdx = match.index + match[1].length;
    const candidate = buffer.slice(0, endIdx).trim();
    const afterChar = buffer.slice(endIdx, endIdx + 1);
    // Do not split mid-buffer unless followed by whitespace (so streaming decimal "3." doesn't split prematurely)
    if (endIdx >= buffer.length && !/\s/.test(afterChar)) {
      continue;
    }
    if (/\b(?:Dr|Mr|Mrs|Ms|Prof|St|vs|e\.g|i\.e|etc|approx)\.$/i.test(candidate)) {
      continue;
    }
    if (candidate.length >= minChars) {
      return {
        sentence: candidate,
        remainder: buffer.slice(match.index + match[0].length),
      };
    }
  }

  // Lower-latency early clause flush when a long opening clause exceeds 95 chars without terminal punctuation
  if (buffer.length >= 95) {
    const clauseIdx = buffer.search(/[,;:\u2014]\s+(?=\S{5,})/);
    if (clauseIdx >= 42) {
      return {
        sentence: buffer.slice(0, clauseIdx + 1).trim(),
        remainder: buffer.slice(clauseIdx + 1).trimStart(),
      };
    }
  }

  return null;
}
