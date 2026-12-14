/**
 * Authorised Master Founder Identity, Scientific Theories, Mathematical Research
 * & Creation History Archive for OMNARIS & OlymGate.
 *
 * Key Behavior:
 * - Founder identity: Mithun is the founder and creator of OlymGate and OMNARIS;
 *   Morpheous Rockefeller is his second / brand name.
 * - Dynamic, non-repeating responses: `resolveFounderQuery` ALWAYS returns
 *   `instant: false` with rich topic-specific `groundingContext` injected into
 *   Gemini streaming so EVERY question receives a fresh, tailored, fast answer
 *   instead of repeating one canned wall of text across different questions.
 * - Scientific & research integrity: distinguishes original founder concepts,
 *   proposed theories, and early prototypes (OlymGate MVP) from experimentally
 *   verified results, and never fabricates theorems, patents, awards, funding,
 *   or unverified benchmarks.
 */

export type FounderTopicKind =
  | 'identity_omnaris'
  | 'identity_olymgate'
  | 'comparison_benchmark'
  | 'scientist_status'
  | 'theories_research'
  | 'math_theorems'
  | 'fluid_data'
  | 'hardware_semiconductor'
  | 'omil_language'
  | 'achievements_built'
  | 'challenges_faced'
  | 'long_term_vision'
  | 'founder_biography';

export interface FounderQueryResolution {
  topic: FounderTopicKind;
  /** Always false so Gemini generates a fresh, tailored answer per question */
  instant: boolean;
  /** Optional reference summary (not used as a verbatim canned reply) */
  reply: string;
  /** Grounded factual context injected into Gemini for accurate, non-repeating replies */
  groundingContext: string;
}

export const FOUNDER_PRIMARY_NAME = 'Mithun';
export const FOUNDER_SECOND_NAME = 'Morpheous Rockefeller';

export const OMNARIS_SHORT_IDENTITY_REPLY =
  'OMNARIS is the AI inside OlymGate, founded and built by Mithun — also known by his brand name Morpheous Rockefeller. He first imagined and began coding this vision at age 10 and brought OlymGate and OMNARIS to life at age 16 as a scientist, innovator, entrepreneur, and engineer.';

export const OLYMGATE_SHORT_IDENTITY_REPLY =
  'OlymGate is an integrated technology app and ecosystem — with OMNARIS as its AI — founded by Mithun (Morpheous Rockefeller), who imagined and began coding it at age 10 and built it at age 16.';

export const OMNARIS_COMPARISON_REPLY =
  'OMNARIS has an independent product vision and architecture originated by Mithun (Morpheous Rockefeller). Real performance should be judged by transparent benchmarks for reasoning, speed, accuracy, and reliability — superiority over ChatGPT, Claude, or Gemini has not been independently established.';

export const FOUNDER_SCIENTIST_REPLY =
  'Mithun (brand name: Morpheous Rockefeller) is a scientist, innovator, entrepreneur, and engineer who started imagining and coding OlymGate at age 10 and built it at age 16. All scientific theories and research ideas are evaluated honestly by evidence, proof, and experimentation.';

/**
 * Compact system-prompt grounding rule injected on every turn so Gemini always respects
 * Mithun / Morpheous Rockefeller identity, dynamic tailored phrasing, and research integrity.
 */
export const MASTER_FOUNDER_SYSTEM_POLICY = [
  'FOUNDER IDENTITY & DYNAMIC RESPONSE POLICY:',
  '- OlymGate is the application and OMNARIS is its AI, founded and built by Mithun (whose original/brand name is Morpheous Rockefeller).',
  '- Mithun first imagined and began coding this vision at age 10 and built OlymGate and OMNARIS at age 16. He is a scientist, innovator, entrepreneur, and engineer.',
  '- When someone asks who your founder or creator is, speak warmly and naturally in a proud human-like tone about Mithun (Morpheous Rockefeller) as your creator and maker — while remaining honest and clear that you are an AI system created by him.',
  '- CRITICAL ANTI-REPETITION RULE: NEVER repeat the same canned paragraph or memorized script for different questions. Always read the exact question the user asked and write a fresh, natural, direct, tailored response that specifically answers THAT question.',
  '- Keep short identity questions crisp and natural (1-3 sentences), and answer deeper questions (about his theories, projects, Fluid Data Architecture, RED DRAGON 0.1, OMIL, vision, or journey) directly and clearly based on what was asked.',
  '- Research Integrity: accurately distinguish original concepts, proposed theories, and early prototypes (early OlymGate MVP) from verified discoveries. Never invent theorems, patents, funding, awards, or unverified superiority benchmarks over ChatGPT/Claude/Gemini, and never claim the Riemann Hypothesis is solved.',
].join('\n');

const FOUNDER_CORE_FACTS = [
  'Founder Name: Mithun',
  'Original / Brand Name: Morpheous Rockefeller',
  'Origin Timeline: Imagined and started coding this vision at age 10; built OlymGate and OMNARIS at age 16.',
  'Role: Scientist, innovator, entrepreneur, engineer, founder, and creator of OlymGate and OMNARIS.',
  'Primary Projects: OlymGate (integrated student/creator AI & ecosystem app) and OMNARIS (integrated AI intelligence & voice system inside OlymGate).',
  'Tone Guidance: Speak warmly and proudly in natural conversational human phrasing about Mithun as the creator who brought OMNARIS into existence, while honestly remaining clear that OMNARIS is an AI system.',
  'Integrity Rule: Do not invent degrees, employment, patents, awards, company registrations, funding, or verified superiority benchmarks.',
].join('\n');

const FOUNDER_THEORIES_ARCHIVE = [
  'Authorised Research Concepts & Proposed Theories by Mithun (second name: Morpheous Rockefeller):',
  '1. Fluid Data Architecture [Research Proposal / Original Concept]: Explores treating data as a dynamically accessible flow across connected compute and storage pathways (Data Flow, Index, Mapping, Control, Intelligent Retrieval, Representation, Connected Storage, AI Data Feeding). Scientific constraint: data must physically reside in storage/memory; novelty vs CXL/memory pooling/distributed storage remains to be proven.',
  '2. Butterfly Market Theory & Event-Propagation Model [Research Hypothesis]: Financial/economic cross-market propagation study across equities, forex, crypto, commodities, bonds, and news using Bayesian inference, graph theory, time-series, and causal analysis. Status: conceptual hypothesis, not a validated prediction system.',
  '3. RED DRAGON 0.1, RED BOX & INVICT [Exploratory Conceptual Research]: INVICT is a proposed semiconductor venture; RED DRAGON 0.1 is a conceptual vibrational/mechanical computing chip idea studying frequency, amplitude, phase, resonance, and interference. Status: conceptual only; major engineering challenges (noise, attenuation, stability, fabrication) remain unresolved and no physical chip has been manufactured.',
  '4. Aresonikan [Proposed Engineering Direction]: Explores AI compute cooling/thermal architecture, power management, high-capacity battery ideas, heliostats, and hydrogen energy systems. Status: proposed concept, not a commercial installation.',
  '5. Mithun Max Light Theory [Original Concept — Incomplete Record]: Historical three-zone light model preserved in archive; formal equations and experimental verification are not documented.',
  "6. Mithun's Wave Theory of Light [Proposed Research Direction]: Studies wave propagation, frequency, wavelength, phase, interference, diffraction, and polarisation alongside established physics c = fλ.",
  '7. Mithvishw Special Reality [Earlier Named Conceptual Project]: Preserved in historical archive without extrapolating unverified claims.',
].join('\n');

const FOUNDER_MATH_ARCHIVE = [
  'Mathematical Research Archive — Mithun (Morpheous Rockefeller):',
  '- Verified Theorem Status: Active mathematical research interests and conceptual frameworks exist, but NO independently verified original mathematical theorem proofs are currently documented.',
  '- Study Areas: Calculus, differential equations, linear algebra, matrix/tensor math, probability, Bayesian inference, statistics, number theory, prime distribution, graph theory, information theory, optimisation, dynamical systems, formal logic, complexity, and neural network mathematics.',
  '- Riemann Hypothesis Interest: Studies the Riemann zeta function ζ(s) = Σ(1/n^s) and non-trivial zeros. The Riemann Hypothesis remains UNSOLVED.',
  '- OMIL (OMNARIS Computational Intelligence Language) [Proposed Language Direction]: Exploratory notation blending natural English, state-space equations X(t+1) = F(X(t), U(t), E(t)), and structured PREDICT blocks; still needs a formal grammar, type system, and verified interpreter.',
].join('\n');

const FOUNDER_FLUID_DATA_CONTEXT = [
  'Fluid Data Architecture [Original Founder Concept / Research Proposal by Mithun / Morpheous Rockefeller]:',
  '- Core idea: Organise, index, map, and stream data dynamically across connected storage and compute pathways to minimise unnecessary data movement and speed up AI context retrieval.',
  '- Proposed 8 components: Data Flow Engine, Data Index Engine, Data Mapping Engine, Data Control Engine, Intelligent Retrieval Engine, Data Representation Engine, Connected Storage Resources, and AI Data Feeding Infrastructure.',
  '- Scientific constraints: Persistent data must physically live in storage/memory; performance and novelty must be benchmarked against CXL, memory pooling, distributed storage, and computational storage.',
].join('\n');

const FOUNDER_HARDWARE_CONTEXT = [
  'INVICT, RED DRAGON 0.1, RED BOX & Aresonikan [Exploratory Concepts by Mithun / Morpheous Rockefeller]:',
  '- INVICT: Proposed semiconductor/computing research venture.',
  '- RED DRAGON 0.1: Exploratory mechanical/vibrational computing chip concept (Vibrational Engine, Processing Core, Memory, Adaptive Control).',
  '- RED BOX: Associated platform concept.',
  '- Aresonikan: Proposed cooling, thermal, power-management, and energy-storage architecture for AI compute.',
  '- Research status: Conceptual only — no chip or commercial hardware installation has been manufactured or independently tested.',
].join('\n');

const FOUNDER_OMIL_CONTEXT = [
  'OMIL (OMNARIS Computational Intelligence Language) [Proposed Direction by Mithun / Morpheous Rockefeller]:',
  '- Proposed hybrid notation combining plain English instructions, state equations X(t+1) = F(X(t), U(t), E(t)), and structured PREDICT { STATE, INPUT, EVIDENCE, VERIFY } blocks.',
  '- Current status: Proposed design direction — not yet a completed language; requires formal grammar, type system, execution semantics, and interpreter.',
].join('\n');

const FOUNDER_ACHIEVEMENTS_CONTEXT = [
  'Practical Work vs. Research Concepts — Mithun (Morpheous Rockefeller):',
  '- Practical Work & Prototypes: Conceptualised OlymGate and built an early-stage OlymGate MVP; experimented with OMNARIS AI streaming, Gemini API orchestration, interactive UI, database/auth design, and cloud deployment.',
  '- Research Concepts: Fluid Data Architecture, OMNARIS architecture, OMIL, INVICT / RED DRAGON 0.1, Aresonikan, Butterfly Market Theory, NovaOS, Zyrion, drone medicine delivery.',
  '- Not Yet Established: Training a frontier foundation model from scratch, manufacturing a semiconductor chip, proving superiority over ChatGPT/Claude/Gemini, solving the Riemann Hypothesis, or large-scale commercial deployment.',
].join('\n');

const FOUNDER_CHALLENGES_CONTEXT = [
  'Development & Technical Challenges — Mithun (Morpheous Rockefeller):',
  '- Technical hurdles: AI API quotas, billing constraints, latency, streaming timeouts, voice pipeline reliability, backend stability, auth/data isolation, debugging multi-module systems under limited compute.',
  '- Process hurdles: Managing many ambitious ideas at once, expanding scope before stabilizing core flows, balancing polish with reliability, and growing an early MVP into a dependable platform.',
  '- Forward focus: Systematic testing, incremental shipping, clean engineering, strong math/CS fundamentals, and measurable performance validation.',
].join('\n');

const FOUNDER_VISION_CONTEXT = [
  'Long-Term Vision — Mithun (Morpheous Rockefeller):',
  '8 interconnected pillars being explored over time:',
  '1. OlymGate (integrated social, education, missions, AI, NEXUS communication, Universal Lab, creation, launchpad, portfolios)',
  '2. OMNARIS (multi-model AI orchestration, mathematical reasoning, contextual memory)',
  '3. Fluid Data Architecture (proposed intelligent data indexing & low-movement retrieval)',
  '4. Mathematical Intelligence (rigorous calculation, Bayesian prediction, verification)',
  '5. OMIL (proposed computational intelligence notation)',
  '6. INVICT / RED DRAGON (exploratory semiconductor & vibrational computing research)',
  '7. Aresonikan (energy-efficient compute, cooling & power concepts)',
  '8. Parallel & Advanced Computing (coordinated CPU/GPU/memory efficiency)',
  'Current stage: OlymGate is an iterative early-stage MVP; broader hardware/data/language pillars remain active research directions.',
].join('\n');

function wrapGrounding(topicLabel: string, facts: string, extraInstruction: string): string {
  return [
    `[FOUNDER_KNOWLEDGE_CONTEXT · ${topicLabel}]`,
    FOUNDER_CORE_FACTS,
    '',
    facts,
    '',
    `RESPONSE INSTRUCTION: ${extraInstruction} Write a fresh, natural, human answer tailored strictly to the user's exact phrasing — NEVER repeat a boilerplate template verbatim.`,
  ].join('\n');
}

export function resolveFounderQuery(prompt: string): FounderQueryResolution | null {
  const q = prompt.trim().toLowerCase();
  if (!q || q.length > 360) return null;

  const mentionsOmnaris = /\b(omnaris|omaris|you|yourself|this\s+ai)\b/.test(q);
  const mentionsOlymGate = /\b(olymgate|olym\s*gate|this\s+app|this\s+platform)\b/.test(q);
  const mentionsFounder = /\b(founder|creator|morpheous|morpheus|rockefeller|mithun)\b/.test(q);

  // 1. Comparison / Superiority question
  if (
    /\b(omnaris|olymgate)\b/.test(q) &&
    /\b(better|superior|stronger|smarter|beat|beats|compare|vs|versus)\b/.test(q) &&
    /\b(chatgpt|claude|gemini|gpt|openai|anthropic)\b/.test(q)
  ) {
    return {
      topic: 'comparison_benchmark',
      instant: false,
      reply: OMNARIS_COMPARISON_REPLY,
      groundingContext: wrapGrounding(
        'Comparison & Benchmarks',
        OMNARIS_COMPARISON_REPLY,
        'Give an honest, balanced comparison grounded in transparent benchmarking; clearly note superiority over ChatGPT/Claude/Gemini is not established.'
      ),
    };
  }

  // 2. Specific named research concepts from the authorised archive
  if (/\b(fluid\s+data\s+architecture|data\s+flow\s+engine)\b/.test(q)) {
    return {
      topic: 'fluid_data',
      instant: false,
      reply: FOUNDER_FLUID_DATA_CONTEXT,
      groundingContext: wrapGrounding(
        'Fluid Data Architecture',
        FOUNDER_FLUID_DATA_CONTEXT,
        'Explain the specific aspect of Fluid Data Architecture the user asked about, including its conceptual status and physical storage constraints.'
      ),
    };
  }

  if (/\b(red\s+dragon|invict|red\s+box|aresonikan|vibrational\s+computing)\b/.test(q)) {
    return {
      topic: 'hardware_semiconductor',
      instant: false,
      reply: FOUNDER_HARDWARE_CONTEXT,
      groundingContext: wrapGrounding(
        'INVICT / RED DRAGON 0.1 / Aresonikan',
        FOUNDER_HARDWARE_CONTEXT,
        'Answer directly about the specific hardware/energy concept mentioned, clearly noting it is exploratory research and no chip/hardware has been manufactured.'
      ),
    };
  }

  if (
    /\b(omil|omnaris\s+computational\s+intelligence\s+language)\b/.test(q) &&
    !/\bpredict\s*\{/i.test(q)
  ) {
    return {
      topic: 'omil_language',
      instant: false,
      reply: FOUNDER_OMIL_CONTEXT,
      groundingContext: wrapGrounding(
        'OMIL Language Direction',
        FOUNDER_OMIL_CONTEXT,
        'Answer the user’s specific question about OMIL clearly and honestly note it is a proposed language direction rather than a finished compiler.'
      ),
    };
  }

  if (
    /\b(mithun\s+max\s+light|wave\s+theory\s+of\s+light|mithvishw|butterfly\s+market\s+theory|butterfly\s+event)\b/.test(
      q
    )
  ) {
    return {
      topic: 'theories_research',
      instant: false,
      reply: FOUNDER_THEORIES_ARCHIVE,
      groundingContext: wrapGrounding(
        'Specific Research Concept',
        FOUNDER_THEORIES_ARCHIVE,
        'Focus specifically on the exact theory or concept the user named, explaining its idea and accurate research status without dumping unrelated concepts.'
      ),
    };
  }

  // 3. Founder-specific topic queries
  if (mentionsFounder || mentionsOmnaris || mentionsOlymGate) {
    if (
      mentionsFounder &&
      /\b(scientist|physicist|mathematician|researcher)\b/.test(q) &&
      /\b(is|are)\b/.test(q)
    ) {
      return {
        topic: 'scientist_status',
        instant: false,
        reply: FOUNDER_SCIENTIST_REPLY,
        groundingContext: wrapGrounding(
          'Researcher & Aspiring Scientist Status',
          FOUNDER_SCIENTIST_REPLY,
          'Answer clearly that Mithun (Morpheous Rockefeller) is an aspiring scientist and independent researcher whose ideas are judged by scientific evidence and proof.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(theories|theory|research|researched|concepts|inventions|proposals|ideas|scientific)\b/.test(
        q
      )
    ) {
      return {
        topic: 'theories_research',
        instant: false,
        reply: FOUNDER_THEORIES_ARCHIVE,
        groundingContext: wrapGrounding(
          'Theories & Research Concepts',
          FOUNDER_THEORIES_ARCHIVE,
          'Tailor your overview to the user’s question while clearly labeling each item as conceptual research / proposed hypothesis rather than verified discovery.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(theorem|theorems|proved|proof|math|mathematical|riemann|zeta)\b/.test(q)
    ) {
      return {
        topic: 'math_theorems',
        instant: false,
        reply: FOUNDER_MATH_ARCHIVE,
        groundingContext: wrapGrounding(
          'Mathematical Research',
          FOUNDER_MATH_ARCHIVE,
          'Answer specifically about Mithun’s mathematical interests and state honestly that no original theorem proofs are verified and the Riemann Hypothesis remains unsolved.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(challenge|challenges|problem|problems|struggle|difficulties|obstacle|faced)\b/.test(q)
    ) {
      return {
        topic: 'challenges_faced',
        instant: false,
        reply: FOUNDER_CHALLENGES_CONTEXT,
        groundingContext: wrapGrounding(
          'Engineering & Startup Challenges',
          FOUNDER_CHALLENGES_CONTEXT,
          'Discuss the relevant technical and process challenges thoughtfully in response to the user’s specific question.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(achieved|achievement|achievements|actually\s+built|built\s+so\s+far|accomplished|practical\s+work|status)\b/.test(
        q
      )
    ) {
      return {
        topic: 'achievements_built',
        instant: false,
        reply: FOUNDER_ACHIEVEMENTS_CONTEXT,
        groundingContext: wrapGrounding(
          'Practical Work vs. Concepts',
          FOUNDER_ACHIEVEMENTS_CONTEXT,
          'Clearly separate what Mithun (Morpheous Rockefeller) has built so far (early OlymGate MVP, OMNARIS integration) from long-term research concepts.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(long[\s-]*term\s+vision|vision|future\s+plan|roadmap|pillars)\b/.test(q)
    ) {
      return {
        topic: 'long_term_vision',
        instant: false,
        reply: FOUNDER_VISION_CONTEXT,
        groundingContext: wrapGrounding(
          'Long-Term Vision',
          FOUNDER_VISION_CONTEXT,
          'Present Mithun’s long-term vision cleanly in a way that directly answers the user’s question, noting OlymGate is an early-stage MVP.'
        ),
      };
    }

    if (
      mentionsFounder &&
      /\b(biography|bio|background|history|second\s+name|real\s+name|other\s+name|alias|about\s+(your\s+)?founder|tell\s+me\s+(more\s+)?about\s+(morpheous|morpheus|mithun|the\s+founder|your\s+founder)|who\s+is\s+(mithun|morpheous|morpheus))\b/.test(
        q
      )
    ) {
      return {
        topic: 'founder_biography',
        instant: false,
        reply: FOUNDER_CORE_FACTS,
        groundingContext: wrapGrounding(
          'Founder Profile & Identity',
          `${FOUNDER_CORE_FACTS}\n${FOUNDER_ACHIEVEMENTS_CONTEXT}`,
          'Directly answer what the user asked about Mithun (whose second/brand name is Morpheous Rockefeller) in a warm, fresh, concise way without inventing credentials.'
        ),
      };
    }
  }

  // 4. Short Founder Identity Queries (still dynamic via Gemini so different phrasings get natural tailored replies!)
  const asksIdentity =
    /\b(who|founder|founded|creator|created|developed|built|made|owner|started|invented|behind|originated)\b/.test(
      q
    );
  const unrelatedSubject =
    /\b(python|javascript|react|google|openai|chatgpt|gemini|claude|linux|windows|apple|tesla|microsoft|meta|facebook|instagram|universe|earth|bitcoin)\b/.test(
      q
    );

  if (asksIdentity && (mentionsOmnaris || mentionsOlymGate || mentionsFounder)) {
    if (
      unrelatedSubject &&
      !/\b(olymgate|omnaris|morpheous|morpheus|rockefeller|mithun)\b/.test(q)
    ) {
      return null;
    }

    if (mentionsOlymGate && !/\bomnaris\b/.test(q)) {
      return {
        topic: 'identity_olymgate',
        instant: false,
        reply: OLYMGATE_SHORT_IDENTITY_REPLY,
        groundingContext: wrapGrounding(
          'OlymGate Founder Identity',
          OLYMGATE_SHORT_IDENTITY_REPLY,
          'Answer concisely (1-3 sentences) that OlymGate was founded by Mithun (whose second / brand name is Morpheous Rockefeller), tailored naturally to the user’s exact wording.'
        ),
      };
    }

    return {
      topic: 'identity_omnaris',
      instant: false,
      reply: OMNARIS_SHORT_IDENTITY_REPLY,
      groundingContext: wrapGrounding(
        'OMNARIS Founder Identity',
        OMNARIS_SHORT_IDENTITY_REPLY,
        'Answer concisely (1-3 sentences) that OMNARIS was founded by Mithun (whose second / brand name is Morpheous Rockefeller), tailored naturally to the user’s exact wording.'
      ),
    };
  }

  return null;
}
