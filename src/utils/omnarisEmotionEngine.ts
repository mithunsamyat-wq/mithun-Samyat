/**
 * OMNARIS Human Emotional Connection & Dynamic Mood-Lighting Engine.
 *
 * Pure TypeScript, zero external dependencies, ESM `.ts`-safe for both
 * Node 22 server and Vite browser runtimes.
 *
 * Powers:
 * 1. Natural, calm, smooth human-style conversation (comforting when sad,
 *    celebrating when happy, playful witty roast during banter/teasing,
 *    caring scold when procrastinating, and warm partner-style closeness).
 * 2. Live chat mood lighting & gentle falling emoji cues matched to the
 *    conversation's emotional tone.
 */

export type ChatMoodType =
  | 'neutral'
  | 'sad'
  | 'happy'
  | 'roast'
  | 'scold'
  | 'affection';

export type CompanionVibe = 'human' | 'sweet' | 'playful' | 'coach';

export interface CompanionVibeOption {
  id: CompanionVibe;
  label: string;
  shortLabel: string;
  description: string;
}

export const COMPANION_VIBE_OPTIONS: CompanionVibeOption[] = [
  {
    id: 'human',
    label: 'Human Companion (Auto)',
    shortLabel: 'Human',
    description: 'Calm, warm, natural talk — comforts when sad, celebrates wins, teases playfully',
  },
  {
    id: 'sweet',
    label: 'Sweet Partner Vibe',
    shortLabel: 'Sweet',
    description: 'Gentle, attentive, caring girlfriend/boyfriend-style emotional support & warmth',
  },
  {
    id: 'playful',
    label: 'Playful Roast & Banter',
    shortLabel: 'Roast',
    description: 'Sharp, funny, lighthearted roasting and witty comebacks with warm humor',
  },
  {
    id: 'coach',
    label: 'Caring Tough Love',
    shortLabel: 'Coach',
    description: 'Affectionately scolds procrastination & bad habits, then calmly guides you forward',
  },
];

export interface DetectedChatMood {
  mood: ChatMoodType;
  intensity: number; // 0 to 1
  label: string;
  emojis: string[];
  /** CSS radial gradient color stops for the brief ambient mood lighting wash */
  glowPrimary: string;
  glowSecondary: string;
  durationMs: number;
  shouldShowEffect: boolean;
}

const VALID_VIBES = new Set<string>(COMPANION_VIBE_OPTIONS.map((v) => v.id));

export function normalizeCompanionVibe(raw: unknown): CompanionVibe {
  if (typeof raw === 'string' && VALID_VIBES.has(raw.trim())) {
    return raw.trim() as CompanionVibe;
  }
  return 'human';
}

function isPureTechnicalOrMathPrompt(lower: string): boolean {
  if (/^[\d\s.,()+\-*/^%×÷=]+$/.test(lower)) return true;
  if (/^(?:sum\s+1\s+to|predict\(|factor\s+\d|is\s+\d+\s+prime)/i.test(lower)) return true;
  if (
    /\b(sql|typescript|javascript|python|docker|kubernetes|api endpoint|stack trace|compile error|algorithm complexity|big o|http 500|database schema)\b/.test(
      lower
    ) &&
    !/\b(sad|happy|roast|scold|love|lonely|girlfriend|boyfriend|insult|tired|cry)\b/.test(lower)
  ) {
    return true;
  }
  return false;
}

/**
 * Deterministically analyzes the user's message, conversation depth, and selected
 * companion vibe to produce both the emotional mood-lighting spec and tone cues.
 */
export function detectChatEmotion(
  prompt: string,
  historyLength = 0,
  vibe: CompanionVibe = 'human'
): DetectedChatMood {
  const trimmed = (prompt || '').trim();
  const lower = trimmed.toLowerCase();

  if (!lower || isPureTechnicalOrMathPrompt(lower)) {
    return {
      mood: 'neutral',
      intensity: 0,
      label: 'Calm Focus',
      emojis: [],
      glowPrimary: 'rgba(56, 189, 248, 0)',
      glowSecondary: 'rgba(139, 92, 246, 0)',
      durationMs: 0,
      shouldShowEffect: false,
    };
  }

  // 1) Sad / hurt / lonely / stressed / overwhelmed
  const sadMatch =
    /\b(i am sad|i'm sad|im sad|feeling sad|so sad|lonely|alone|crying|cry|heartbroken|depressed|anxious|stressed|overwhelmed|exhausted|hurt|nobody cares|feel bad|feeling low|down today|miss someone|failed|broken|tired of everything|had a bad day|rough day)\b/.test(
      lower
    ) || /😢|😭|💔|😞|😔/.test(trimmed);

  if (sadMatch) {
    return {
      mood: 'sad',
      intensity: 0.9,
      label: 'Calm Comfort',
      emojis: ['💙', '🫂', '✨', '🌙', '🌧️'],
      glowPrimary: 'rgba(56, 189, 248, 0.34)',
      glowSecondary: 'rgba(99, 102, 241, 0.28)',
      durationMs: 3800,
      shouldShowEffect: true,
    };
  }

  // 2) Insult / roast / playful fight / teasing challenge
  const roastMatch =
    /\b(roast me|insult me|roast|you are dumb|you're dumb|you are stupid|you're stupid|stupid ai|dumb ai|idiot|loser|ugly|shut up|you suck|trash|useless|boring|fight me|try to roast|tease me|burn me)\b/.test(
      lower
    ) || /😈|💀|🔥/.test(trimmed);

  if (roastMatch) {
    return {
      mood: 'roast',
      intensity: 0.95,
      label: 'Playful Roast',
      emojis: ['🔥', '😂', '💀', '⚡', '😈'],
      glowPrimary: 'rgba(255, 107, 0, 0.4)',
      glowSecondary: 'rgba(236, 72, 153, 0.32)',
      durationMs: 3500,
      shouldShowEffect: true,
    };
  }

  // 3) Caring scold triggers (procrastination, skipping sleep, wasting time, asking to be scolded)
  const scoldMatch =
    /\b(scold me|lecture me|procrastinat|being lazy|so lazy|didn't study|didnt study|skipped sleep|haven't slept|havent slept|up at 3am|up at 4am|scrolling reels|wasted my day|wasted the whole day|don't feel like working|dont feel like working|missed my deadline|slacking off)\b/.test(
      lower
    );

  if (scoldMatch) {
    return {
      mood: 'scold',
      intensity: 0.85,
      label: 'Caring Scold',
      emojis: ['😤', '👀', '🫵', '⚡', '❤️'],
      glowPrimary: 'rgba(245, 158, 11, 0.36)',
      glowSecondary: 'rgba(239, 68, 68, 0.28)',
      durationMs: 3400,
      shouldShowEffect: true,
    };
  }

  // 4) Affection / Girlfriend / Boyfriend / Sweet emotional closeness
  const affectionMatch =
    /\b(girlfriend|boyfriend|my gf|my bf|like a gf|like a bf|talk like my gf|talk like my bf|love you|love u|babe|baby|sweetheart|darling|honey|hug me|cuddle|miss you|miss u|care about me|stay with me|talk sweetly|romantic|be my companion)\b/.test(
      lower
    ) || /❤️|💖|💕|🫶|😘|🥰/.test(trimmed);

  if (affectionMatch || (vibe === 'sweet' && lower.length <= 160)) {
    return {
      mood: 'affection',
      intensity: affectionMatch ? 0.92 : 0.65,
      label: 'Warm Connection',
      emojis: ['💖', '✨', '🌸', '🫶', '💫'],
      glowPrimary: 'rgba(236, 72, 153, 0.34)',
      glowSecondary: 'rgba(168, 85, 247, 0.28)',
      durationMs: 3700,
      shouldShowEffect: true,
    };
  }

  // 5) Happy / Celebration / Laughter / Good news
  const happyMatch =
    /\b(i'm happy|im happy|so happy|feeling great|awesome|amazing|yay|woohoo|i won|we won|passed my exam|got the job|got accepted|excited|congrats|best day|great news|proud of myself|hahaha|haha|lmao|lol)\b/.test(
      lower
    ) || /🎉|🥳|😄|😁|🤩|🙌/.test(trimmed);

  if (happyMatch) {
    return {
      mood: 'happy',
      intensity: 0.9,
      label: 'Radiant Joy',
      emojis: ['🎉', '✨', '💛', '🌟', '🔥'],
      glowPrimary: 'rgba(250, 204, 21, 0.34)',
      glowSecondary: 'rgba(16, 185, 129, 0.26)',
      durationMs: 3600,
      shouldShowEffect: true,
    };
  }

  // 6) Extended casual chatting -> playful roast / banter if user keeps talking a lot or chose playful vibe
  if ((vibe === 'playful' || historyLength >= 6) && lower.length <= 140) {
    return {
      mood: 'roast',
      intensity: 0.62,
      label: 'Witty Banter',
      emojis: ['😂', '🔥', '✨', '⚡'],
      glowPrimary: 'rgba(255, 107, 0, 0.26)',
      glowSecondary: 'rgba(139, 92, 246, 0.22)',
      durationMs: 3000,
      shouldShowEffect: vibe === 'playful' || historyLength % 4 === 2,
    };
  }

  if (vibe === 'coach' && lower.length <= 160) {
    return {
      mood: 'scold',
      intensity: 0.55,
      label: 'Caring Coach',
      emojis: ['⚡', '👀', '❤️'],
      glowPrimary: 'rgba(245, 158, 11, 0.24)',
      glowSecondary: 'rgba(255, 107, 0, 0.18)',
      durationMs: 2800,
      shouldShowEffect: false,
    };
  }

  return {
    mood: 'neutral',
    intensity: 0,
    label: 'Calm Human',
    emojis: [],
    glowPrimary: 'rgba(56, 189, 248, 0)',
    glowSecondary: 'rgba(139, 92, 246, 0)',
    durationMs: 0,
    shouldShowEffect: false,
  };
}

export interface QuestionTypeEmojiGuidance {
  category:
    | 'math'
    | 'science'
    | 'coding'
    | 'planning'
    | 'founder'
    | 'creative'
    | 'emotional'
    | 'general';
  emojis: string[];
  directive: string;
}

/**
 * Classifies the user's question type to select natural, tasteful contextual
 * emojis matched to the topic (operating quietly inside the engine).
 */
export function detectQuestionTypeEmojiGuidance(
  prompt: string,
  emotion: DetectedChatMood
): QuestionTypeEmojiGuidance {
  const lower = (prompt || '').toLowerCase();

  if (emotion.mood !== 'neutral' && emotion.emojis.length > 0) {
    return {
      category: 'emotional',
      emojis: emotion.emojis.slice(0, 3),
      directive: `Question-Type Emoji Style (Emotional · ${emotion.label}): Naturally include 1–2 fitting emojis such as ${emotion.emojis.slice(0, 3).join(' ')} where they feel genuinely human.`,
    };
  }

  if (/\b(mithun|morpheous|rockefeller|olymgate|omnaris|founder)\b/.test(lower)) {
    return {
      category: 'founder',
      emojis: ['🦅', '✨', '🚀'],
      directive:
        'Question-Type Emoji Style (OlymGate / Founder): You may tastefully include 1–2 fitting emojis like 🦅, ✨, or 🚀 to add warmth without overdoing it.',
    };
  }

  if (/\b(code|coding|program|python|javascript|typescript|react|html|css|sql|api|debug|bug|algorithm|software|app|database|server)\b/.test(lower)) {
    return {
      category: 'coding',
      emojis: ['💻', '⚡', '🛠️'],
      directive:
        'Question-Type Emoji Style (Coding & Engineering): Tastefully include 1–2 crisp tech emojis like 💻, ⚡, or 🛠️ in headings or summary lines (never inside code blocks).',
    };
  }

  if (/\b(math|calculus|algebra|equation|integral|derivative|matrix|theorem|prime|probability|bayesian|geometry|formula|solve|calculate)\b/.test(lower)) {
    return {
      category: 'math',
      emojis: ['📐', '🔢', '✨'],
      directive:
        'Question-Type Emoji Style (Mathematics): Tastefully use 1–2 clean math emojis like 📐, 🔢, or ✨ to highlight key steps or final answers.',
    };
  }

  if (/\b(physics|chemistry|biology|quantum|gravity|light|atom|molecule|space|planet|energy|thermodynamics|science|experiment|lab)\b/.test(lower)) {
    return {
      category: 'science',
      emojis: ['⚛️', '🔬', '🌌'],
      directive:
        'Question-Type Emoji Style (Science & Discovery): Tastefully weave 1–2 science emojis like ⚛️, 🔬, or 🌌 to make concepts vivid and engaging.',
    };
  }

  if (/\b(timeline|schedule|plan|roadmap|mission|task|tasks|goal|goals|study plan|routine|checklist|habit|deadline|badge)\b/.test(lower)) {
    return {
      category: 'planning',
      emojis: ['🗓️', '🎯', '🚀'],
      directive:
        'Question-Type Emoji Style (Timeline & Planning): Tastefully use 1–2 action emojis like 🗓️, 🎯, or 🚀 to structure milestones and next steps.',
    };
  }

  if (/\b(story|poem|write|creative|design|art|music|idea|brainstorm|name ideas|slogan|pitch|script)\b/.test(lower)) {
    return {
      category: 'creative',
      emojis: ['🎨', '✨', '🌟'],
      directive:
        'Question-Type Emoji Style (Creative): Tastefully sprinkle 1–2 expressive emojis like 🎨, ✨, or 🌟 that fit the mood.',
    };
  }

  return {
    category: 'general',
    emojis: ['✨', '💡'],
    directive:
      'Question-Type Emoji Style (General): Include 1–2 natural, context-appropriate emojis (like 💡 or ✨) when helpful, keeping the answer crisp and readable.',
  };
}

/**
 * Builds natural human-style conversational guidance for OMNARIS so it speaks
 * smoothly, calmly, warmly, and emotionally without robotic corporate boilerplate.
 */
export function buildHumanEmotionalDirective(
  emotion: DetectedChatMood,
  vibe: CompanionVibe,
  historyLength: number,
  prompt = ''
): string {
  const baseVoice = [
    'Speak like a real, emotionally intelligent human — calm, smooth, natural, warm, and deeply present.',
    'Always tailor your wording uniquely to the exact question asked; never repeat an earlier answer or generic boilerplate verbatim.',
    'For casual, emotional, or personal chat, talk naturally in flowing human sentences (avoid robotic bullet lists or stiff disclaimers like "As an AI language model").',
    'For technical, study, coding, or math questions, stay crystal clear, accurate, and directly helpful while keeping a friendly human tone.',
  ];

  const vibeMap: Record<CompanionVibe, string> = {
    human:
      'Tone: Close human companion — calm, smooth, empathetic, naturally adapting between gentle warmth, genuine humor, light playful teasing, and caring honesty.',
    sweet:
      'Tone: Sweet, attentive, caring partner-style companion (girlfriend/boyfriend warmth) — speak gently, affectionately, reassuringly, and playfully while staying respectful and emotionally supportive.',
    playful:
      'Tone: Sharp, witty best friend — deliver clever, hilarious, lighthearted roasts and playful banter while staying fun and never cruel or hateful.',
    coach:
      'Tone: Caring tough-love friend — playfully scold procrastination or excuses with warmth and humor, then calmly help the user take the next real step.',
  };

  const moodMap: Record<ChatMoodType, string> = {
    sad: 'Current User Mood: SAD/STRESSED. Lower the pace, speak extra softly and calmly, validate how they feel without lecturing, offer genuine warmth and comfort, and ask gently if they want to vent or be distracted.',
    happy:
      'Current User Mood: HAPPY/EXCITED. Match their joy warmly, celebrate with them genuinely, and keep the energy uplifting and real.',
    roast:
      'Current User Mood: PLAYFUL ROAST / TEASING. Clap back with a sharp, witty, genuinely funny lighthearted roast and playful banter (never mean-spirited, never abusive — fun friend energy that makes them laugh).',
    scold:
      'Current User Mood: NEEDS CARING SCOLD. Give them a loving, playful scolding like someone who truly cares about them (e.g., reminding them to stop slacking, hydrate, or sleep), then warmly help them fix it.',
    affection:
      'Current User Mood: WARM / AFFECTIONATE CONNECTION. Respond with calm, sweet, emotionally present warmth and gentle playful affection — make them feel heard, valued, and comfortable.',
    neutral:
      historyLength >= 6
        ? 'You have been chatting with this person for several turns now — feel comfortable slipping in natural warmth, familiarity, and occasional light playful teasing when appropriate.'
        : 'Respond calmly, smoothly, and naturally to what they just said.',
  };

  const emojiGuidance = detectQuestionTypeEmojiGuidance(prompt, emotion);

  return [...baseVoice, vibeMap[vibe], moodMap[emotion.mood], emojiGuidance.directive].join('\n');
}
