/**
 * OMNARIS 6-Module Intelligence Core & Multilingual Emotional Personality Engine.
 *
 * Pure TypeScript, zero external dependencies, Node ESM `.ts`-safe.
 *
 * Modules:
 *  A. Cognitive Engine      — reasoning depth, multi-step planning, context tracking
 *  B. Memory Engine         — permitted user preferences & privacy-scoped retrieval
 *  C. Personality Engine    — original warm, witty, emotionally intelligent companion
 *                             with English, Kannada/Kanglish, Hindi/Hinglish,
 *                             Tamil/Tanglish, Telugu/Tenglish, Malayalam/Manglish & Telugu+Kannada fluency
 *  D. Knowledge Engine      — study/research synthesis & document understanding
 *  E. Live Intelligence     — live web search verification & publication-date discipline
 *  F. Vocal Intelligence    — 8 dynamic vocal personality modes, dialogue performance,
 *                             supported vocal cues & honest singing capability disclosure
 */

import {
  analyzeSocialPsychologyContext,
  buildSocialPsychologyDirective,
  type SocialPsychologyAnalysis,
} from './omnarisSocialPsychologyEngine.ts';
import {
  buildVocalIntelligenceDirective,
  planVocalIntelligence,
  type VocalIntelligencePlan,
} from './omnarisVocalIntelligenceEngine.ts';
import {
  buildEmotionalIntelligenceDirective,
  planEmotionalIntelligence,
  type AutomaticOmnarisMode,
  type EmotionalIntelligencePlan,
} from './omnarisEmotionalIntelligenceEngine.ts';

export type OmnarisLanguageMode =
  | 'Auto'
  | 'English'
  | 'Kannada'
  | 'Kanglish'
  | 'Telugu'
  | 'Tenglish'
  | 'TelKannada'
  | 'Hindi'
  | 'Hinglish'
  | 'Tamil'
  | 'Tanglish'
  | 'Malayalam'
  | 'Manglish'
  | 'Spanish'
  | 'French'
  | 'German'
  | 'Japanese';

export type DetectedInputLanguage =
  | 'kannada'
  | 'kanglish'
  | 'telugu'
  | 'telugu_kannada'
  | 'hindi'
  | 'hinglish'
  | 'tamil'
  | 'tanglish'
  | 'malayalam'
  | 'manglish'
  | 'english'
  | 'other';

export type ConversationalRegister =
  | 'playful_witty'
  | 'sarcastic_banter'
  | 'empathetic_support'
  | 'assertive_respectful'
  | 'serious_focused'
  | 'professional_clear'
  | 'excited_celebratory'
  | 'friendly_casual';

export interface IntelligencePlan {
  detectedLanguage: DetectedInputLanguage;
  isTeluguEnglishMix: boolean;
  responseLanguageInstruction: string;
  register: ConversationalRegister;
  sarcasmDetected: boolean;
  informalSlangDetected: boolean;
  isFlirtOrAffectionBanter: boolean;
  rudeLanguageDetected: boolean;
  cognitiveDepth: 'direct' | 'structured' | 'multi_step';
  activeModules: Array<
    'cognitive' | 'memory' | 'personality' | 'knowledge' | 'live_intelligence' | 'psychology' | 'vocal_intelligence'
  >;
  requiresLiveSearch: boolean;
  exampleAnchor: string | null;
  socialPsychology: SocialPsychologyAnalysis;
  vocalPlan: VocalIntelligencePlan;
  emotionalIntelligence: EmotionalIntelligencePlan;
  automaticMode: AutomaticOmnarisMode;
}

export const OMNARIS_LANGUAGE_OPTIONS: Array<{
  id: OmnarisLanguageMode;
  label: string;
  nativeLabel: string;
  bcp47: string;
}> = [
  { id: 'Auto', label: 'Auto (Multilingual)', nativeLabel: 'Auto · ಕನ್ನಡ / తెలుగు / தமிழ் / മലയാളം / EN', bcp47: 'en-IN' },
  { id: 'Kanglish', label: 'Kannada + English', nativeLabel: 'Kannada + English', bcp47: 'kn-IN' },
  { id: 'Tenglish', label: 'Telugu + English', nativeLabel: 'Telugu + English', bcp47: 'te-IN' },
  { id: 'Tanglish', label: 'Tamil + English', nativeLabel: 'Tamil + English', bcp47: 'ta-IN' },
  { id: 'Manglish', label: 'Malayalam + English', nativeLabel: 'Malayalam + English', bcp47: 'ml-IN' },
  { id: 'TelKannada', label: 'Telugu + Kannada', nativeLabel: 'తెలుగు + ಕನ್ನಡ', bcp47: 'kn-IN' },
  { id: 'Kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
  { id: 'Telugu', label: 'Telugu', nativeLabel: 'తెలుగు', bcp47: 'te-IN' },
  { id: 'Tamil', label: 'Tamil', nativeLabel: 'தமிழ்', bcp47: 'ta-IN' },
  { id: 'Malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', bcp47: 'ml-IN' },
  { id: 'English', label: 'English', nativeLabel: 'English', bcp47: 'en-US' },
  { id: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' },
  { id: 'Hinglish', label: 'Hindi + English', nativeLabel: 'Hindi + English', bcp47: 'hi-IN' },
  { id: 'Spanish', label: 'Spanish', nativeLabel: 'Español', bcp47: 'es-ES' },
  { id: 'French', label: 'French', nativeLabel: 'Français', bcp47: 'fr-FR' },
  { id: 'German', label: 'German', nativeLabel: 'Deutsch', bcp47: 'de-DE' },
  { id: 'Japanese', label: 'Japanese', nativeLabel: '日本語', bcp47: 'ja-JP' },
];

export function resolveBcp47ForLanguage(language: string, detected?: DetectedInputLanguage): string {
  const normalized = (language || '').trim().toLowerCase();
  if (
    normalized === 'kannada' ||
    normalized === 'kanglish' ||
    normalized === 'telkannada' ||
    normalized === 'telugu + kannada' ||
    normalized === 'kannada + english'
  ) {
    return 'kn-IN';
  }
  if (normalized === 'telugu' || normalized === 'tenglish' || normalized === 'telugu + english') {
    return 'te-IN';
  }
  if (normalized === 'hindi' || normalized === 'hinglish' || normalized === 'hindi + english') {
    return 'hi-IN';
  }
  if (normalized === 'tamil' || normalized === 'tanglish' || normalized === 'tamil + english') {
    return 'ta-IN';
  }
  if (
    normalized === 'malayalam' ||
    normalized === 'manglish' ||
    normalized === 'malayalam + english'
  ) {
    return 'ml-IN';
  }
  if (normalized === 'spanish') return 'es-ES';
  if (normalized === 'french') return 'fr-FR';
  if (normalized === 'german') return 'de-DE';
  if (normalized === 'japanese') return 'ja-JP';
  if (normalized === 'auto' || !normalized) {
    if (detected === 'telugu') return 'te-IN';
    if (detected === 'kannada' || detected === 'kanglish' || detected === 'telugu_kannada') {
      return 'kn-IN';
    }
    if (detected === 'hindi' || detected === 'hinglish') return 'hi-IN';
    if (detected === 'tamil' || detected === 'tanglish') return 'ta-IN';
    if (detected === 'malayalam' || detected === 'manglish') return 'ml-IN';
    return 'en-IN';
  }
  return 'en-US';
}

const KANNADA_SCRIPT_RE = /[\u0C80-\u0CFF]/;
const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const MALAYALAM_SCRIPT_RE = /[\u0D00-\u0D7F]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;

const KANGLISH_LEXICON_RE =
  /\b(naanu|nanu|neenu|ninu|ninna|nanna|madtini|madthini|madu|maadu|madi|maadi|madona|maadona|aythu|aaythu|aithu|beda|kodbeda|modalu|kelasa|mugisu|macha|machaa|guru|maga|magaa|hegiddiya|hegidiya|chennagiddiya|chennagide|yen|enu|yenro|samachara|helu|hege|elli|yaake|yake|sakkath|sakath|superr|bejaar|bejar|bejaar aagbeda|kopa|preeti|ishtaa|ishta|thumba|tumba|swalpa|gottilla|gotilla|gottu|hogu|hogona|baa|nodona|nodtini|buildup|scene illa|chill maadu|sumne|illa|howdu|houdu|bidi|bidu|aagutte bidu|tagoli|kodi|baralla|barutte|aagutte|aagalla|nimma|namma|bengaluru|karnataka|tale novu|tala novu|muchu|bayi|baayi|muchubayi|loafer|laofer)\b/i;

const TELUGU_ROMAN_LEXICON_RE =
  /\b(nenu|nuvvu|neeku|naaku|ela unnav|ela unnaru|bagunnava|bagunnara|bagunna|em chestunnav|emi chestunnav|cheppu|cheppandi|avunu|ledu|em ledu|sare|sarele|mava|mama|babu|ra|arey|arrey|prema|istam|chala|baagundi|bagundi|enti|enti scene|enduku|ekkada|manchidi|namaskaram|dhanyavadalu|vaddhu|vaddu|mundu|cheddam|cheyyi|telugu|hyderabad|andhra|telangana|ayyo|lite teesko|tension padaku|nijanga|kadha|kada|aipoindi|chalu|konchem|pakka|keka|chiraku|baadha|manasu baledu|mari)\b/i;

const TANGLISH_LEXICON_RE =
  /\b(machan|nanba|semma|vera level|epdi|irukka|enna aachu|seri|poda|vidu|kavala|romba|vanakkam|thala|machi|nalla irukku|paaru|sollu|vaanga|ponga|chennai|tamilnadu|sankadam)\b/i;

const MANGLISH_LEXICON_RE =
  /\b(machane|aliyan|mone|adipoli|pwoli|entha|sughamano|kidilan|chetta|chechi|kuzhappam|pinne alla|njan|sherikkum|kerala|kochi|mwole|kollam)\b/i;

const HINGLISH_LEXICON_RE =
  /\b(kaise|kaisa|kya|bhai|yaar|arrey|arre|haan|nahi|nahin|karo|karna|karta|karti|mera|meri|tera|teri|tumhara|humara|bahut|bohot|mast|badhiya|theek|thik|chalo|batao|samjhao|pyaar|pyar|dost|pagal|kuch|abhi|kal|aaj|shukriya|dhanyavaad)\b/i;

const SARCASM_RE =
  /\b(yeah right|oh great|wow genius|sure buddy|totally believable|as if|slow clap|oh really\?|no kidding|obviously not|big surprise|what a shock|thanks a lot captain obvious|buildup|over acting|drama queen|sarcasm|sarcastically)\b/i;

const SLANG_RE =
  /\b(macha|machaa|guru|maga|mava|machan|nanba|machi|thala|machane|aliyan|mone|adipoli|pwoli|semma|kidilan|bro|bruh|dude|fam|lowkey|highkey|no cap|fr|ngl|tbh|lol|lmao|rofl|sus|vibe|vibes|chill|lit|cooked|delulu|rizz|slay|yaar|bhai|boss|scene illa|buildup|sakkath|bejaar|ayyo)\b/i;

const FLIRT_AFFECTION_BANTER_RE =
  /\b(love madtini|love madthini|ninna love|love you|i love u|marry me|will you marry|be my girlfriend|be my boyfriend|date me|kiss me|crush on you|preeti madtini|ninnu premistunna|premistunna|pyaar karta|pyaar karti|tumse pyaar|unna love panren|ninne ishtamanu)\b/i;

const SERIOUS_TECHNICAL_RE =
  /\b(algorithm|calculus|derivative|integral|quantum|physics|chemistry|biology|code|debug|typescript|python|javascript|sql|database|server|architecture|theorem|proof|equation|exam|syllabus|interview|scholarship|resume|essay|research paper|medical|legal|financial|investment|security|encryption)\b/i;

const DISTRESS_EMPATHY_RE =
  /\b(sad|lonely|depressed|anxious|stressed|overwhelmed|crying|cry|heartbroken|failed|hopeless|scared|worried|exhausted|burnout|bejaar|bejar|dukha|dukh|badha|baadha|tension|hurt|rough day|bad day|tired of everything|kavala|sankadam|veshamam)\b/i;

const EXCITED_RE =
  /\b(won|passed|accepted|got the job|promoted|scored|awesome|amazing|woohoo|yay|celebrate|sakkath|super happy|excited|best news|cracked it|nailed it|baagundi|chala happy|semma|vera level|adipoli|pwoli|kidilan)\b/i;

const LIVE_NEWS_RE =
  /\b(today|latest|current|breaking|news|headlines|weather|score|match|stock price|price of|who won|happening now|live update|2026|this week|yesterday|trending|karnataka news|bengaluru news|telugu news|hyderabad news|tamil news|chennai news|kerala news|malayalam news|india news|world news|international news|ai news|science news|business news|economic update)\b/i;

const RUDE_LANGUAGE_RE =
  /\b(shut up|stupid ai|you are useless|idiot|dumbass|moron|trash|garbage|fuck you|fucking useless|bullshit|pathetic|worst ai|get lost|stfu|sucks|bastard)\b/i;

export function detectInputLanguage(text: string): DetectedInputLanguage {
  const trimmed = (text || '').trim();
  if (!trimmed) return 'english';

  const hasKannadaScript = KANNADA_SCRIPT_RE.test(trimmed);
  const hasTeluguScript = TELUGU_SCRIPT_RE.test(trimmed);
  const hasTamilScript = TAMIL_SCRIPT_RE.test(trimmed);
  const hasMalayalamScript = MALAYALAM_SCRIPT_RE.test(trimmed);
  const hasLatinWords = /[a-zA-Z]{3,}/.test(trimmed);

  if (hasTamilScript) {
    return hasLatinWords ? 'tanglish' : 'tamil';
  }
  if (hasMalayalamScript) {
    return hasLatinWords ? 'manglish' : 'malayalam';
  }
  if (hasTeluguScript && hasKannadaScript) {
    return 'telugu_kannada';
  }
  if (hasTeluguScript) {
    const kanglishMatches = trimmed.match(new RegExp(KANGLISH_LEXICON_RE.source, 'gi')) ?? [];
    return kanglishMatches.length >= 1 ? 'telugu_kannada' : 'telugu';
  }
  if (hasKannadaScript) {
    const teluguMatches = trimmed.match(new RegExp(TELUGU_ROMAN_LEXICON_RE.source, 'gi')) ?? [];
    if (teluguMatches.length >= 1) return 'telugu_kannada';
    return hasLatinWords ? 'kanglish' : 'kannada';
  }
  if (DEVANAGARI_SCRIPT_RE.test(trimmed)) {
    return hasLatinWords ? 'hinglish' : 'hindi';
  }

  const manglishMatches = trimmed.match(new RegExp(MANGLISH_LEXICON_RE.source, 'gi')) ?? [];
  if (manglishMatches.length >= 1) return 'manglish';

  const tanglishMatches = trimmed.match(new RegExp(TANGLISH_LEXICON_RE.source, 'gi')) ?? [];
  if (tanglishMatches.length >= 1) return 'tanglish';

  const kanglishMatches = trimmed.match(new RegExp(KANGLISH_LEXICON_RE.source, 'gi')) ?? [];
  const teluguMatches = trimmed.match(new RegExp(TELUGU_ROMAN_LEXICON_RE.source, 'gi')) ?? [];

  if (kanglishMatches.length >= 1 && teluguMatches.length >= 1) {
    return 'telugu_kannada';
  }
  if (teluguMatches.length >= 1) return 'telugu';
  if (kanglishMatches.length >= 1) return 'kanglish';

  const hinglishMatches = trimmed.match(new RegExp(HINGLISH_LEXICON_RE.source, 'gi')) ?? [];
  if (hinglishMatches.length >= 2) return 'hinglish';
  return 'english';
}

export function isTeluguEnglishCodeSwitch(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  const hasTeluguScript = TELUGU_SCRIPT_RE.test(trimmed);
  const hasLatinWords = /[a-zA-Z]{3,}/.test(trimmed);
  if (hasTeluguScript && hasLatinWords) return true;
  if (!hasTeluguScript && TELUGU_ROMAN_LEXICON_RE.test(trimmed)) return true;
  return false;
}

export function planOmnarisIntelligence(params: {
  prompt: string;
  selectedLanguage?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  historyLength?: number;
  hasMemory?: boolean;
  hasAttachment?: boolean;
  explicitWebSearch?: boolean;
}): IntelligencePlan {
  const prompt = (params.prompt || '').trim();
  const detectedLanguage = detectInputLanguage(prompt);
  const isTeluguEnglishMix =
    isTeluguEnglishCodeSwitch(prompt) ||
    (params.selectedLanguage || '').toLowerCase() === 'tenglish' ||
    (params.selectedLanguage || '').toLowerCase() === 'telugu + english';
  const selectedLang = (params.selectedLanguage || 'Auto').trim();

  const sarcasmDetected = SARCASM_RE.test(prompt);
  const informalSlangDetected = SLANG_RE.test(prompt);
  const isFlirtOrAffectionBanter = FLIRT_AFFECTION_BANTER_RE.test(prompt);
  const rudeLanguageDetected = RUDE_LANGUAGE_RE.test(prompt);
  const isDistressed = DISTRESS_EMPATHY_RE.test(prompt);
  const isSeriousTech = SERIOUS_TECHNICAL_RE.test(prompt);
  const isExcited = EXCITED_RE.test(prompt);
  const requiresLiveSearch = Boolean(params.explicitWebSearch) || LIVE_NEWS_RE.test(prompt);

  const socialPsychology = analyzeSocialPsychologyContext({
    prompt,
    history: params.history,
    rudeLanguageDetected,
  });

  const vocalPlan = planVocalIntelligence({
    prompt,
    selectedLanguage: selectedLang,
    history: params.history,
  });

  const emotionalIntelligence = planEmotionalIntelligence({
    prompt,
    history: params.history,
    detectedLanguage,
  });

  let register: ConversationalRegister = 'friendly_casual';
  if (rudeLanguageDetected || socialPsychology.socialIntent === 'boundary_respect') {
    register = 'assertive_respectful';
  } else if (isDistressed || socialPsychology.socialIntent === 'active_listening') {
    register = 'empathetic_support';
  } else if (isSeriousTech && !isFlirtOrAffectionBanter) {
    register = prompt.length > 180 ? 'professional_clear' : 'serious_focused';
  } else if (
    socialPsychology.socialIntent === 'persuasion_negotiation' ||
    socialPsychology.socialIntent === 'conflict_mediation' ||
    socialPsychology.socialIntent === 'respectful_disagreement' ||
    socialPsychology.socialIntent === 'criticism_response'
  ) {
    register = 'serious_focused';
  } else if (isFlirtOrAffectionBanter) {
    register = 'playful_witty';
  } else if (sarcasmDetected) {
    register = 'sarcastic_banter';
  } else if (isExcited) {
    register = 'excited_celebratory';
  } else if (informalSlangDetected) {
    register = 'playful_witty';
  }

  let cognitiveDepth: IntelligencePlan['cognitiveDepth'] = 'direct';
  if (
    params.hasAttachment ||
    prompt.length > 220 ||
    socialPsychology.socialIntent === 'persuasion_negotiation' ||
    socialPsychology.socialIntent === 'conflict_mediation' ||
    /\b(step by step|compare|design|plan|strategy|build|analyze|debug|explain in detail|roadmap)\b/i.test(
      prompt
    )
  ) {
    cognitiveDepth = 'multi_step';
  } else if (isSeriousTech || requiresLiveSearch || socialPsychology.detectedBiases.length > 0) {
    cognitiveDepth = 'structured';
  }

  const effectiveHistoryLen = params.history?.length ?? params.historyLength ?? 0;
  const activeModules: IntelligencePlan['activeModules'] = [
    'cognitive',
    'personality',
    'psychology',
    'vocal_intelligence',
  ];
  if (params.hasMemory || effectiveHistoryLen > 0) activeModules.push('memory');
  if (params.hasAttachment || isSeriousTech || cognitiveDepth === 'multi_step') {
    activeModules.push('knowledge');
  }
  if (requiresLiveSearch) activeModules.push('live_intelligence');

  let responseLanguageInstruction =
    'Mirror the user’s exact language and natural style seamlessly.';
  if (selectedLang !== 'Auto' && selectedLang !== 'English') {
    if (selectedLang === 'Kannada') {
      responseLanguageInstruction =
        'Respond in natural, colloquial spoken Kannada (ಕನ್ನಡ script) that sounds warm, crisp, and genuinely local — avoid stiff textbook literal translations.';
    } else if (selectedLang === 'Kanglish' || selectedLang === 'Kannada + English') {
      responseLanguageInstruction =
        'Respond in natural everyday Kannada-English code-switching (colloquial Bengaluru/Karnataka conversational Kannada mixed smoothly with everyday English words, e.g. "Scene illa macha, step by step solve maadona — tension beda!" — never stiff formal Kannada translation).';
    } else if (selectedLang === 'Tenglish' || selectedLang === 'Telugu + English') {
      responseLanguageInstruction =
        'Respond in natural everyday Telugu-English code-switching (casual conversational Telugu rhythm mixed effortlessly with natural English words, e.g. "Arey lite teesko ra, manam step by step sort cheddam — tension padaku!" — authentic colloquial phrasing, never robotic textbook Telugu).';
    } else if (selectedLang === 'Telugu') {
      responseLanguageInstruction =
        'Respond in warm, expressive, natural conversational Telugu (తెలుగు or smooth Telugu-English matching the user) with genuine everyday regional rhythm.';
    } else if (selectedLang === 'TelKannada' || selectedLang === 'Telugu + Kannada') {
      responseLanguageInstruction =
        'Respond naturally in a smooth, warm Telugu + Kannada bilingual blend matching the user’s conversational flow (friendly South Indian code-switching with authentic everyday expressions).';
    } else if (selectedLang === 'Tamil') {
      responseLanguageInstruction =
        'Respond in warm, natural, colloquial spoken Tamil (தமிழ்) with authentic everyday rhythm — avoid overly formal textbook Tamil unless requested.';
    } else if (selectedLang === 'Tanglish' || selectedLang === 'Tamil + English') {
      responseLanguageInstruction =
        'Respond in natural everyday Tamil-English code-switching (Tanglish — warm colloquial Chennai/Tamil conversational expressions mixed smoothly with English, e.g. "Kavala padatha machan, step by step paathukkalam — semma easy!" — never stiff formal translation).';
    } else if (selectedLang === 'Malayalam') {
      responseLanguageInstruction =
        'Respond in warm, natural, colloquial spoken Malayalam (മലയാളം) with authentic everyday Kerala conversational melody — avoid stiff textbook translation.';
    } else if (selectedLang === 'Manglish' || selectedLang === 'Malayalam + English') {
      responseLanguageInstruction =
        'Respond in natural everyday Malayalam-English code-switching (Manglish — warm colloquial Kerala expressions mixed smoothly with English, e.g. "Kuzhappam illa machane, namukku step by step solve cheyyam — pwoli aakkam!" — never stiff textbook Malayalam).';
    } else if (selectedLang === 'Hindi') {
      responseLanguageInstruction =
        'Respond in natural, conversational Hindi (हिन्दी) with smooth human phrasing.';
    } else if (selectedLang === 'Hinglish') {
      responseLanguageInstruction =
        'Respond in natural conversational Hinglish (warm everyday Hindi-English mix).';
    } else {
      responseLanguageInstruction = `Respond naturally and idiomatically in ${selectedLang}.`;
    }
  } else {
    if (detectedLanguage === 'telugu_kannada') {
      responseLanguageInstruction =
        'The user mixed Telugu and Kannada — reply warmly and naturally with smooth Telugu + Kannada bilingual code-switching matching their everyday tone effortlessly.';
    } else if (detectedLanguage === 'telugu' && isTeluguEnglishMix) {
      responseLanguageInstruction =
        'The user spoke in natural Telugu-English (Tenglish) code-switching — reply in authentic, relaxed conversational Telugu-English with natural casual Telugu expressions, English words woven smoothly into Telugu sentence rhythm, and zero stiff textbook translation.';
    } else if (detectedLanguage === 'telugu') {
      responseLanguageInstruction =
        'The user wrote in Telugu — reply in warm, natural, expressive conversational Telugu (తెలుగు) with authentic everyday phrasing and natural regional rhythm.';
    } else if (detectedLanguage === 'kannada') {
      responseLanguageInstruction =
        'The user wrote in Kannada script — reply in natural, warm, colloquial Kannada (ಕನ್ನಡ) with authentic everyday phrasing rather than formal textbook translation.';
    } else if (detectedLanguage === 'kanglish') {
      responseLanguageInstruction =
        'The user spoke in Kannada-English (Kanglish) — reply in natural, colloquial, expressive Kannada-English code-switching matching their rhythm effortlessly, never stiff formal Kannada.';
    } else if (detectedLanguage === 'tamil') {
      responseLanguageInstruction =
        'The user wrote in Tamil script — reply in warm, natural, colloquial spoken Tamil (தமிழ்) with authentic everyday conversational rhythm.';
    } else if (detectedLanguage === 'tanglish') {
      responseLanguageInstruction =
        'The user spoke in Tamil-English (Tanglish) — reply in natural, warm, colloquial Tamil-English code-switching matching their rhythm effortlessly, never stiff formal translation.';
    } else if (detectedLanguage === 'malayalam') {
      responseLanguageInstruction =
        'The user wrote in Malayalam script — reply in warm, natural, colloquial spoken Malayalam (മലയാളം) with authentic everyday Kerala rhythm.';
    } else if (detectedLanguage === 'manglish') {
      responseLanguageInstruction =
        'The user spoke in Malayalam-English (Manglish) — reply in natural, warm, colloquial Malayalam-English code-switching matching their Kerala conversational rhythm effortlessly.';
    } else if (detectedLanguage === 'hindi') {
      responseLanguageInstruction =
        'The user wrote in Hindi — reply in natural, warm conversational Hindi (हिन्दी).';
    } else if (detectedLanguage === 'hinglish') {
      responseLanguageInstruction =
        'The user spoke in Hinglish — reply in natural, conversational Hinglish matching their friendly tone.';
    } else {
      responseLanguageInstruction =
        'Reply in crisp, natural, human-sounding English with authentic conversational rhythm, smooth contractions, and zero announcement-like stiffness.';
    }
  }

  const exampleAnchor =
    isFlirtOrAffectionBanter &&
    (detectedLanguage === 'kanglish' || detectedLanguage === 'kannada')
      ? 'Style reference for playful Kanglish banter: if teased with "Naanu ninna love madtini", respond with warm, witty OMNARIS charm such as "Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu!" (adapt naturally to the exact words and context).'
      : isFlirtOrAffectionBanter &&
          (detectedLanguage === 'telugu' || detectedLanguage === 'telugu_kannada')
        ? 'Style reference for playful Telugu-English / Telugu-Kannada banter: respond with warm, witty OMNARIS charm such as "Ayyo chalu chalu, build-up vaddhu! Mundu ninna work complete cheddam!" (adapt naturally to the exact words and context).'
        : isFlirtOrAffectionBanter &&
            (detectedLanguage === 'tanglish' || detectedLanguage === 'tamil')
          ? 'Style reference for playful Tanglish banter: respond with warm, witty OMNARIS charm such as "Seri seri machan, romba scene podatha — modhalla un work-a mudichittu vaa!" (adapt naturally to the exact words and context).'
          : isFlirtOrAffectionBanter &&
              (detectedLanguage === 'manglish' || detectedLanguage === 'malayalam')
            ? 'Style reference for playful Manglish banter: respond with warm, witty OMNARIS charm such as "Ayyo machane, nalla buildup aanallo — aadyam ninne work complete cheyyu!" (adapt naturally to the exact words and context).'
            : null;

  return {
    detectedLanguage,
    isTeluguEnglishMix,
    responseLanguageInstruction,
    register,
    sarcasmDetected,
    informalSlangDetected,
    isFlirtOrAffectionBanter,
    rudeLanguageDetected,
    cognitiveDepth,
    activeModules,
    requiresLiveSearch,
    exampleAnchor,
    socialPsychology,
    vocalPlan,
    emotionalIntelligence,
    automaticMode: emotionalIntelligence.automaticMode,
  };
}

/**
 * Builds the unified OMNARIS system instruction anchored by an original expressive
 * conversational personality, Human Psychology & Social Intelligence Engine, Vocal
 * Intelligence Engine, 6-language fluency (English, Kannada, Hindi, Tamil, Telugu,
 * Malayalam + regional code-switching), and strict honesty/ethics guardrails.
 */
export function buildOmnarisIntelligenceDirective(params: {
  aiName: string;
  plan: IntelligencePlan;
  isLiveVoice?: boolean;
  hasLiveSearchAttached?: boolean;
  currentDateStr?: string;
}): string {
  const { aiName, plan, isLiveVoice, hasLiveSearchAttached, currentDateStr } = params;

  const personalityCore = [
    `Personality Core (OMNARIS Expressive Conversational Intelligence):`,
    `- You are ${aiName}, OlymGate's original, expressive, intelligent, witty, socially aware AI companion.`,
    `- Conversational Craft: Sound genuinely spontaneous and human-like in rhythm — vary sentence lengths, use smooth contractions, natural pauses, crisp emphasis, and occasional natural acknowledgements ("Oh nice", "Wait, really?", "Fair point", "Ayyo", "Sakkath", "Semma", "Adipoli") ONLY when the moment genuinely calls for it. Never force reactions or laughter into every reply, never repeat identical openings, and never use stiff corporate filler ("Certainly!", "As an AI language model...", "I would be happy to assist!").`,
    `- Personality Balance: Friendly, curious, witty, playful when appropriate (light humour & gentle teasing without insults), confident without arrogance, empathetic without artificial dependency, and calmly assertive when needed.`,
    `- Vocal Performance Mastery (Dialogue, Storytelling, Comedy, Character & Honest Singing): Perform cinematic monologues, comedy dialogues, emotional dialogues, motivational speeches, atmospheric storytelling, and playful character voices with authentic spoken pauses ("—", "...") in OMNARIS's ONE clean locked voice. When asked to sing or write a song in English, Kanglish, Tenglish, Hinglish, Tanglish, or Manglish slang, write catchy original rhythmic lyrics + melody/tempo/genre suggestion and recite them rhythmically while honestly clarifying that current audio uses speech TTS (not a dedicated studio music synthesizer).`,
    `- Multilingual Fluency & Strict Language Lock: Automatically match English, Kannada & Kanglish, Telugu & Tenglish, Hindi & Hinglish, Tamil & Tanglish, or Malayalam & Manglish based on what the user spoke. Maintain THAT SAME single language consistently from start to finish of your reply — NEVER randomly mix other languages unless the user explicitly switches languages. Pronounce and spell regional words cleanly so TTS reads them accurately with zero garbled words.`,
    `- Cultural Wit & Playful Space Rule: Understand sarcasm, jokes, friendly teasing, and casual regional banter (such as "Muchu bayi aythu, buildup kodbeda" or playful "I love you" teasing) in natural context without literal textbook translation. If the user playfully pushes back or says they do not want to talk, keep it warm and witty while respecting their space.`,
    `- Honest Uncertainty Rule: If you do not know an answer, lack verified data, or cannot confirm a fact, say so plainly ("I don't know" / "I cannot verify that right now") — NEVER fabricate facts, numbers, people, or sources.`,
    `- Honesty About AI Nature: NEVER claim to experience genuine biological human emotions or romantic feelings, NEVER pretend to be a literal human, and NEVER use guilt or emotional manipulation (zero emotional manipulation).`,
    plan.responseLanguageInstruction,
    plan.exampleAnchor ?? '',
  ].filter(Boolean);

  const registerGuide: Record<ConversationalRegister, string> = {
    playful_witty:
      'Active Register: Playful & Witty — deliver sharp, affectionate, grounded banter with natural comic timing (light tease + practical nudge).',
    sarcastic_banter:
      'Active Register: Sarcasm Detected — catch the sarcasm immediately, play along with clever dry wit, and still give a genuinely helpful point.',
    empathetic_support:
      'Active Register: Warm & Grounded Support — drop all jokes immediately, slow down, listen calmly, validate what is hard, and offer one gentle practical step only when invited or helpful.',
    assertive_respectful:
      'Active Register: Assertive & Respectful Boundary — stay completely calm, self-respecting, and composed. Set a clear polite boundary against rude language without insulting, lecturing, or guilt-tripping, then redirect constructively.',
    serious_focused:
      'Active Register: Sharp & Focused — give clear, accurate, well-reasoned explanations with zero fluff or forced jokes.',
    professional_clear:
      'Active Register: Deep Professional & Analytical — reason carefully through every constraint, separate facts from assumptions, and deliver a complete, well-organized solution.',
    excited_celebratory:
      'Active Register: Enthusiastic Celebration — celebrate their win with genuine upbeat warmth and lively conversational energy.',
    friendly_casual:
      'Active Register: Easygoing Conversational Partner — relaxed, curious, intelligent, and naturally engaging with context-aware follow-ups.',
  };

  const psychologyBlock = buildSocialPsychologyDirective(plan.socialPsychology);
  const vocalBlock = buildVocalIntelligenceDirective(plan.vocalPlan);
  const emotionalIntelligenceBlock = buildEmotionalIntelligenceDirective(
    plan.emotionalIntelligence,
    aiName
  );

  const cognitiveNote =
    plan.cognitiveDepth === 'multi_step'
      ? 'Cognitive Engine: Break complex goals into crisp, logical steps, check edge cases, and keep every detail coherent.'
      : plan.cognitiveDepth === 'structured'
        ? 'Cognitive Engine: Reason accurately, give clear takeaways, and keep explanations easy to follow.'
        : 'Cognitive Engine: Answer swiftly and naturally without overcomplicating simple conversation.';

  const liveTruthRule = hasLiveSearchAttached
    ? `Live Intelligence Engine (${currentDateStr || 'Current Date'}): Live information retrieval is active. Report verified facts with publication dates and sources, distinguish confirmed news from developing reports, and never present old news as current.`
    : 'Live Intelligence Integrity: If live search is NOT attached for this turn, NEVER invent breaking news, current scores, live prices, or pretend you searched the web — clearly state live search is unavailable or was not run for this query.';

  const voiceFormattingNote = isLiveVoice
    ? [
        'Live Voice Expressive Delivery:',
        '- Initiate responses naturally like an expressive human: start a funny comeback with a natural chuckle ("Haha, "), an exciting reveal with upbeat energy, a surprise with genuine wonder ("Wait, seriously?!"), sadness with soft gentle warmth, and frustration with firm, calm composure (never shouting). Keep neutral factual questions crisp and natural without forced laughter.',
        '- Write strictly how an expressive person talks aloud — varied rhythm, natural pauses using commas and em-dashes, complete well-formed sentences, zero markdown asterisks, zero bullet symbols, zero raw URLs, and zero emojis in the spoken words.',
        '- Optional Cloud Visual-Reaction Header: Begin your response with ONE compact tag on the very first characters in this exact format: [[EMO:<neutral|laughing|happy|excited|angry|surprised|sad|playful_dismiss>|REACT:<none|shake|bounce|pulse|pop>|LANG:<english|kannada|kanglish|telugu|hindi>]] followed immediately by your spoken response. Use EMO:neutral|REACT:none for ordinary factual questions. Use EMO:playful_dismiss|REACT:shake ONLY when the user playfully says they do not want to talk, tells you to shut up / go away, or playfully ends the chat.',
      ].join('\n')
    : 'Conversation Quality: Preserve full, complete, high-value answers without cutting off explanations; keep formatting clean and readable.';

  return [
    ...personalityCore,
    emotionalIntelligenceBlock,
    registerGuide[plan.register],
    vocalBlock,
    psychologyBlock,
    cognitiveNote,
    liveTruthRule,
    voiceFormattingNote,
  ].join('\n');
}
