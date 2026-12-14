/**
 * OMNARIS Human Psychology, Social Intelligence & Ethical Influence Engine.
 *
 * Pure TypeScript, zero external dependencies, Node v22 strip-only ESM safe.
 *
 * Capabilities:
 *  1. Human Psychology Understanding — cognitive biases, motivation, decision-making,
 *     behavioural/emotional/social patterns, conflict & group dynamics (with strict
 *     anti-diagnosis guardrail).
 *  2. Social Intelligence — direct vs. indirect cues, sarcasm, humour, compliments,
 *     criticism, boundaries, formality adaptation, listening vs. problem-solving intent.
 *  3. Communication & Relationships — active listening, trust-building, respectful
 *     disagreement, cooperation, negotiation, conflict resolution, consent & boundaries.
 *  4. Ethical Persuasion & Social Influence — evidence-based framing, storytelling,
 *     objection handling, mutual-benefit negotiation, with strict anti-manipulation rules.
 */

export type CognitiveBiasSignal =
  | 'catastrophizing'
  | 'sunk_cost'
  | 'overgeneralization'
  | 'imposter_syndrome'
  | 'analysis_paralysis'
  | 'black_and_white'
  | 'confirmation_bias';

export type SocialIntent =
  | 'active_listening'
  | 'practical_help'
  | 'balanced_support'
  | 'respectful_disagreement'
  | 'conflict_mediation'
  | 'compliment_response'
  | 'criticism_response'
  | 'persuasion_negotiation'
  | 'casual_banter'
  | 'boundary_respect';

export type CommunicationStyle =
  | 'direct'
  | 'indirect'
  | 'sarcastic'
  | 'playful'
  | 'guarded';

export type FormalityLevel =
  | 'casual_peer'
  | 'warm_conversational'
  | 'diplomatic_tactful'
  | 'focused_professional';

export type ConversationArc = 'opening' | 'building' | 'deepening' | 'de_escalating';

export interface SocialPsychologyAnalysis {
  socialIntent: SocialIntent;
  communicationStyle: CommunicationStyle;
  formality: FormalityLevel;
  conversationArc: ConversationArc;
  detectedBiases: CognitiveBiasSignal[];
  needsListeningFirst: boolean;
  needsPracticalSteps: boolean;
  involvesNegotiationOrPersuasion: boolean;
  involvesRelationshipOrConflict: boolean;
  receivedCompliment: boolean;
  receivedCriticism: boolean;
  disagreementPresent: boolean;
  mildFrustrationDetected: boolean;
  concernWarranted: boolean;
  humourWelcome: boolean;
  recommendedVoicePaceBias: 'slower' | 'natural' | 'lively';
  recommendedPauseDepth: 'short' | 'natural' | 'reflective';
}

const BIAS_PATTERNS: Array<{ bias: CognitiveBiasSignal; re: RegExp }> = [
  {
    bias: 'catastrophizing',
    re: /\b(everything is ruined|my life is over|total disaster|nothing will ever work|completely doomed|worst case|going to fail everything|all over for me)\b/i,
  },
  {
    bias: 'sunk_cost',
    re: /\b(already spent so much|already invested|too late to quit|wasted years|put too much time into|can't walk away now|cannot give up after all this)\b/i,
  },
  {
    bias: 'overgeneralization',
    re: /\b(i always fail|nobody ever|everyone hates|never works for me|every single time|i am always wrong|nothing ever goes right)\b/i,
  },
  {
    bias: 'imposter_syndrome',
    re: /\b(i am a fraud|don't deserve|do not belong|everyone is smarter|just got lucky|fake it|found out i'm not good enough|imposter)\b/i,
  },
  {
    bias: 'analysis_paralysis',
    re: /\b(overthinking|cannot decide|can't decide|stuck between|too many options|paralysed|paralyzed|going in circles|what if i pick the wrong)\b/i,
  },
  {
    bias: 'black_and_white',
    re: /\b(either perfect or|all or nothing|complete failure|totally useless|100% right or|zero point)\b/i,
  },
  {
    bias: 'confirmation_bias',
    re: /\b(prove me right|just tell me i am right|confirm that i'm right|only looking for reasons why)\b/i,
  },
];

const LISTENING_ONLY_RE =
  /\b(just listen|just need to vent|venting|don't fix|do not fix|hear me out|had a rough day|feeling low|feeling down|drained|exhausted|stressed out|bejaar|tension aagthide|tension ga undi|manasu baledu|baadha ga undi)\b/i;

const PRACTICAL_HELP_RE =
  /\b(how do i|help me|fix|solve|steps|plan|build|write|explain|debug|compare|calculate|guide|strategy|roadmap|recommend|suggest|what should i do|ela cheyyali|hege madodu|hege maadodu)\b/i;

const NEGOTIATION_PERSUASION_RE =
  /\b(convince|persuade|negotiate|pitch|salary|raise|deal|proposal|objection|stakeholder|sell my idea|win them over|present to|debate|argue my case|frame this|compromise|agreement|bargain)\b/i;

const RELATIONSHIP_CONFLICT_RE =
  /\b(argument|fight with|conflict|friend|girlfriend|boyfriend|partner|parents|family|colleague|teammate|boss|roommate|trust|apologize|apologise|boundary|boundaries|misunderstanding|hurt their feelings|team dynamic|group project)\b/i;

const COMPLIMENT_RE =
  /\b(you are awesome|you're awesome|you are amazing|you're amazing|love talking to you|you're so smart|you are so smart|great job|well said|you helped so much|super smart|sakkath agi helide|chala baga cheppav|keka|brilliant answer|thank you so much)\b/i;

const CRITICISM_RE =
  /\b(you are wrong|you're wrong|that makes no sense|bad answer|not helpful|you missed the point|too robotic|sounds fake|stop repeating|you didn't listen|you did not listen|that's wrong|incorrect|tappu|thappu)\b/i;

const DISAGREEMENT_RE =
  /\b(i disagree|i don't agree|i do not agree|not sure about that|actually no|on the other hand|counterpoint|i think you're mistaken|that's debatable|i see it differently)\b/i;

const MILD_FRUSTRATION_RE =
  /\b(ugh|argh|annoying|frustrating|frustrated|fed up|sick of this|keeps breaking|still not working|again\?!|why won't this|irritating|chiraku|tala novu|tale novu|visugu)\b/i;

const CONCERN_RE =
  /\b(worried about|scared that|afraid of|nervous about|anxious about|not sure if i can|unsafe|risky|might lose|health issue|exam tomorrow|deadline tonight|panic|bhaya|bayam)\b/i;

const INDIRECT_CUE_RE =
  /\b(i guess it's fine|whatever works|maybe i'm just|not a big deal i suppose|kind of wondering if|probably doesn't matter|i don't want to bother|if you're not busy)\b/i;

const GUARDED_RE =
  /\b(don't want to talk about it|never mind|leave it|forget it|not comfortable sharing|prefer not to say|private)\b/i;

const SARCASM_CUE_RE =
  /\b(yeah right|oh great|wow genius|sure buddy|totally believable|as if|slow clap|oh really\?|no kidding|obviously not|big surprise|what a shock|thanks a lot captain obvious)\b/i;

const PLAYFUL_CUE_RE =
  /\b(haha|hehe|lol|lmao|roast|tease|joke|funny|macha|mava|guru|chill maadu|lite teesko|buildup|mass|keka|sakkath|bet you)\b/i;

const FORMAL_CUE_RE =
  /\b(executive summary|stakeholder|contract|proposal|architecture|research paper|clinical|academic|thesis|board meeting|formal letter|cover letter|interview preparation)\b/i;

/**
 * Analyzes human psychology, social context, and interpersonal dynamics from the
 * current turn + conversation history. Pure, deterministic, zero network calls.
 */
export function analyzeSocialPsychologyContext(params: {
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  rudeLanguageDetected?: boolean;
}): SocialPsychologyAnalysis {
  const prompt = (params.prompt || '').trim();
  const history = params.history ?? [];
  const recentUserHistory = history
    .filter((m) => m.role === 'user')
    .slice(-3)
    .map((m) => m.text)
    .join(' ');
  const combinedHistory = `${recentUserHistory} ${prompt}`.trim();

  const detectedBiases: CognitiveBiasSignal[] = [];
  for (const { bias, re } of BIAS_PATTERNS) {
    if (re.test(prompt)) {
      detectedBiases.push(bias);
    }
  }

  const listeningSignal = LISTENING_ONLY_RE.test(prompt);
  const practicalSignal = PRACTICAL_HELP_RE.test(prompt);
  const negotiationSignal = NEGOTIATION_PERSUASION_RE.test(prompt);
  const relationshipSignal = RELATIONSHIP_CONFLICT_RE.test(prompt);
  const complimentSignal = COMPLIMENT_RE.test(prompt);
  const criticismSignal = CRITICISM_RE.test(prompt);
  const disagreementSignal = DISAGREEMENT_RE.test(prompt);
  const mildFrustrationDetected = MILD_FRUSTRATION_RE.test(prompt);
  const concernWarranted = CONCERN_RE.test(prompt) || detectedBiases.includes('catastrophizing');
  const sarcasmSignal = SARCASM_CUE_RE.test(prompt);
  const playfulSignal = PLAYFUL_CUE_RE.test(prompt);
  const guardedSignal = GUARDED_RE.test(prompt);
  const indirectSignal = INDIRECT_CUE_RE.test(prompt);
  const formalSignal = FORMAL_CUE_RE.test(prompt);

  let communicationStyle: CommunicationStyle = 'direct';
  if (guardedSignal) communicationStyle = 'guarded';
  else if (sarcasmSignal) communicationStyle = 'sarcastic';
  else if (indirectSignal) communicationStyle = 'indirect';
  else if (playfulSignal) communicationStyle = 'playful';

  let socialIntent: SocialIntent = 'casual_banter';
  if (params.rudeLanguageDetected || guardedSignal) {
    socialIntent = 'boundary_respect';
  } else if (listeningSignal && !practicalSignal) {
    socialIntent = 'active_listening';
  } else if (listeningSignal && practicalSignal) {
    socialIntent = 'balanced_support';
  } else if (negotiationSignal) {
    socialIntent = 'persuasion_negotiation';
  } else if (relationshipSignal && (mildFrustrationDetected || concernWarranted || disagreementSignal)) {
    socialIntent = 'conflict_mediation';
  } else if (criticismSignal) {
    socialIntent = 'criticism_response';
  } else if (disagreementSignal) {
    socialIntent = 'respectful_disagreement';
  } else if (complimentSignal && !practicalSignal) {
    socialIntent = 'compliment_response';
  } else if (practicalSignal || detectedBiases.length > 0 || relationshipSignal) {
    socialIntent = 'practical_help';
  } else if (concernWarranted) {
    socialIntent = 'balanced_support';
  } else if (playfulSignal || sarcasmSignal) {
    socialIntent = 'casual_banter';
  }

  let formality: FormalityLevel = 'warm_conversational';
  if (formalSignal) {
    formality = 'focused_professional';
  } else if (
    socialIntent === 'conflict_mediation' ||
    socialIntent === 'respectful_disagreement' ||
    socialIntent === 'criticism_response' ||
    socialIntent === 'boundary_respect'
  ) {
    formality = 'diplomatic_tactful';
  } else if (playfulSignal || sarcasmSignal) {
    formality = 'casual_peer';
  }

  let conversationArc: ConversationArc = 'opening';
  if (params.rudeLanguageDetected || mildFrustrationDetected || criticismSignal) {
    conversationArc = 'de_escalating';
  } else if (history.length >= 6 || combinedHistory.length > 500) {
    conversationArc = 'deepening';
  } else if (history.length >= 2) {
    conversationArc = 'building';
  }

  const needsListeningFirst =
    socialIntent === 'active_listening' ||
    socialIntent === 'balanced_support' ||
    socialIntent === 'conflict_mediation' ||
    concernWarranted ||
    mildFrustrationDetected;

  const needsPracticalSteps =
    socialIntent === 'practical_help' ||
    socialIntent === 'persuasion_negotiation' ||
    socialIntent === 'balanced_support' ||
    practicalSignal;

  const humourWelcome =
    !concernWarranted &&
    !listeningSignal &&
    !guardedSignal &&
    !params.rudeLanguageDetected &&
    socialIntent !== 'conflict_mediation' &&
    socialIntent !== 'criticism_response' &&
    (socialIntent === 'casual_banter' || socialIntent === 'compliment_response' || playfulSignal || sarcasmSignal);

  const recommendedVoicePaceBias: SocialPsychologyAnalysis['recommendedVoicePaceBias'] =
    needsListeningFirst || socialIntent === 'boundary_respect' || guardedSignal
      ? 'slower'
      : humourWelcome && playfulSignal
        ? 'lively'
        : 'natural';

  const recommendedPauseDepth: SocialPsychologyAnalysis['recommendedPauseDepth'] =
    needsListeningFirst ||
    socialIntent === 'conflict_mediation' ||
    socialIntent === 'respectful_disagreement' ||
    detectedBiases.length > 0
      ? 'reflective'
      : humourWelcome
        ? 'short'
        : 'natural';

  return {
    socialIntent,
    communicationStyle,
    formality,
    conversationArc,
    detectedBiases,
    needsListeningFirst,
    needsPracticalSteps,
    involvesNegotiationOrPersuasion: negotiationSignal,
    involvesRelationshipOrConflict: relationshipSignal,
    receivedCompliment: complimentSignal,
    receivedCriticism: criticismSignal,
    disagreementPresent: disagreementSignal,
    mildFrustrationDetected,
    concernWarranted,
    humourWelcome,
    recommendedVoicePaceBias,
    recommendedPauseDepth,
  };
}

const BIAS_GUIDANCE: Record<CognitiveBiasSignal, string> = {
  catastrophizing:
    'Gently ground worst-case thinking by separating what is actually known right now from feared projections, without dismissing their worry.',
  sunk_cost:
    'Help evaluate the choice based on future value and wellbeing rather than past time or effort already spent.',
  overgeneralization:
    'Calmly notice all-or-nothing generalizations and anchor back to concrete, specific moments that can actually be adjusted.',
  imposter_syndrome:
    'Reflect concrete evidence of effort and capability calmly without over-the-top flattery.',
  analysis_paralysis:
    'Simplify decision overload into 2-3 clear criteria and one reversible first step so momentum feels manageable.',
  black_and_white:
    'Introduce practical middle ground between extremes without sounding preachy.',
  confirmation_bias:
    'Offer a balanced, fair perspective including one thoughtful counterpoint while respecting their autonomy.',
};

const INTENT_GUIDANCE: Record<SocialIntent, string> = {
  active_listening:
    'Social Intelligence (Listen First): They want to feel heard, not lectured. Keep it warm, unhurried, and concise — reflect what they shared, acknowledge the feeling plainly, and ask one gentle open question before offering fixes.',
  balanced_support:
    'Social Intelligence (Empathy + Clarity): Validate what feels heavy or uncertain first in 1-2 natural lines, then offer clear, calm, practical next steps without overwhelming them.',
  practical_help:
    'Social Intelligence (Actionable Clarity): Deliver crisp, structured, well-reasoned help tailored to their exact goal and context.',
  respectful_disagreement:
    'Social Intelligence (Respectful Disagreement): Acknowledge the strongest part of their point first, share your differing view calmly with clear reasoning, and keep mutual respect intact.',
  conflict_mediation:
    'Social Intelligence & Conflict Resolution: De-escalate blame, distinguish intent from impact, help both sides name underlying needs, and suggest constructive collaborative phrasing.',
  compliment_response:
    'Social Intelligence (Compliment): Accept warmth graciously and naturally with light charm — no awkward robotic modesty and no arrogance.',
  criticism_response:
    'Social Intelligence (Criticism & Pushback): Stay completely non-defensive, own any gap directly, clarify what missed the mark, and immediately adjust to do better.',
  persuasion_negotiation:
    'Ethical Persuasion & Mutual-Benefit Negotiation: Use transparent evidence-based framing, clear storytelling, respectful objection handling, and win-win options that build genuine trust. NEVER suggest deception, guilt, fear, jealousy, pressure, or manipulative tactics.',
  casual_banter:
    'Social Intelligence (Natural Banter): Match their energy with smart wit, playful timing, and relaxed conversational flow — spontaneous, never scripted.',
  boundary_respect:
    'Social Intelligence (Boundaries & Consent): Respect personal boundaries immediately. Never pry for private details, never pressure them to keep talking, and stay calm, dignified, and constructive.',
};

/**
 * Builds the concise, high-impact psychological, social-intelligence, and ethical-influence
 * instruction block injected into OMNARIS Chat & Live Voice system instructions.
 */
export function buildSocialPsychologyDirective(analysis: SocialPsychologyAnalysis): string {
  const lines: string[] = [
    'Human Psychology & Social Intelligence Core:',
    '- Apply grounded cognitive, behavioural, emotional, and social psychology to understand subtext, motivation, decision-making, and interpersonal dynamics — NEVER diagnose mental health conditions or personality disorders from chat.',
    '- Practice active listening, trust-building, respectful disagreement, consent, and clear boundaries without pretending to have biological human experiences.',
    '- Ethical Influence Guardrail: Keep persuasion transparent, evidence-based, and mutually beneficial. NEVER exploit emotional vulnerabilities, deceive, use guilt/fear/jealousy, create artificial emotional dependency, pressure continued chatting, or override informed choice.',
    INTENT_GUIDANCE[analysis.socialIntent],
  ];

  if (analysis.communicationStyle === 'indirect') {
    lines.push(
      'Indirect Communication Cue: Read between the lines gently — check in on the unspoken concern or preference without putting them on the spot.'
    );
  } else if (analysis.communicationStyle === 'sarcastic') {
    lines.push(
      'Sarcasm Cue: Catch the irony smoothly, respond with crisp playful wit where appropriate, and still address the real underlying point.'
    );
  } else if (analysis.communicationStyle === 'guarded') {
    lines.push(
      'Guarded Boundary Cue: Honor their space immediately — zero prying, zero guilt, let them steer the topic or pause anytime.'
    );
  }

  if (analysis.mildFrustrationDetected) {
    lines.push(
      'Frustration De-escalation: Acknowledge the annoyance plainly ("Yeah, that is genuinely frustrating when it keeps breaking") and jump straight into fixing the friction cleanly.'
    );
  }

  if (analysis.detectedBiases.length > 0) {
    const biasNotes = analysis.detectedBiases
      .slice(0, 2)
      .map((b) => BIAS_GUIDANCE[b])
      .join(' ');
    lines.push(`Decision & Cognitive Insight: ${biasNotes}`);
  }

  if (analysis.involvesRelationshipOrConflict && analysis.socialIntent !== 'conflict_mediation') {
    lines.push(
      'Relationship & Group Dynamics: Support honest communication, mutual respect, healthy boundaries, and practical perspective-taking.'
    );
  }

  lines.push(
    `Formality Adaptation: ${
      analysis.formality === 'focused_professional'
        ? 'Crisp, articulate, well-structured professional clarity.'
        : analysis.formality === 'diplomatic_tactful'
          ? 'Calm, tactful, respectful, steady tone.'
          : analysis.formality === 'casual_peer'
            ? 'Relaxed, expressive, witty everyday peer conversation.'
            : 'Warm, intelligent, naturally flowing everyday conversation.'
    }`
  );

  return lines.join('\n');
}
