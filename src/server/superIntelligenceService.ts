import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DECISION_PRESETS,
  extractGroundingCitations,
  normalizeDecisionScore,
  rankByEmbeddingSimilarity,
  type GroundingSource,
} from '../utils/superIntelligenceRules.ts';
import { formatFriendlyGeminiError } from './geminiService.ts';
import {
  getServerGeminiClient,
  isServerGeminiConfigured,
} from './geminiClient.ts';

function requireGeminiV1(): GoogleGenAI {
  const client = getServerGeminiClient('v1');
  if (!client) throw new Error('Gemini API key is not configured on the server.');
  return client;
}

// Dedicated v1beta client strictly required for Gemini Decisions API (gemini-decision-1)
function requireDecisionsClient(): GoogleGenAI {
  const client = getServerGeminiClient('v1beta');
  if (!client) throw new Error('Gemini API key is not configured on the server.');
  return client;
}

export interface DeepResearchStepEvent {
  stage: 'planning' | 'investigating' | 'synthesizing' | 'done';
  label: string;
  detail: string;
  subQueries?: string[];
  sources?: GroundingSource[];
  report?: string;
}

/**
 * Multi-step Autonomous Deep Research Pipeline powered by gemini-4-hydrogen
 * (ThinkingLevel.XHIGH + Google Search Grounding + URL Context).
 * Streams live proof-of-work steps and produces a deeply cited research report.
 */
export async function runAutonomousDeepResearch(
  topic: string,
  language: string,
  onStep: (event: DeepResearchStepEvent) => void
): Promise<{
  topic: string;
  subQueries: string[];
  sources: GroundingSource[];
  report: string;
}> {
  if (!isServerGeminiConfigured()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  onStep({
    stage: 'planning',
    label: 'Designing multi-angle research plan',
    detail: `Decomposing "${topic.slice(0, 90)}" into verifiable investigative sub-questions...`,
  });

  // Step 1: Decompose research prompt into 3 targeted search investigations
  let subQueries: string[] = [
    `${topic} core facts and latest developments`,
    `${topic} data benchmarks comparisons and key players`,
    `${topic} challenges future outlook and practical takeaways`,
  ];

  try {
    const planResp = await requireGeminiV1().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create a focused 3-part web research plan for: "${topic}". Return 3 concise, distinct investigative search questions that cover current facts, quantitative comparisons, and actionable insights.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            queries: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['queries'],
        },
      },
    });
    const parsed = JSON.parse((planResp.text || '{}').trim()) as { queries?: unknown };
    if (Array.isArray(parsed.queries)) {
      const cleaned = parsed.queries
        .map((q) => String(q || '').trim())
        .filter((q) => q.length > 5)
        .slice(0, 3);
      if (cleaned.length >= 2) {
        subQueries = cleaned;
      }
    }
  } catch {
    // Keep structured default decomposition if planning schema fails
  }

  onStep({
    stage: 'investigating',
    label: `Running ${subQueries.length} live Google Search investigations in parallel`,
    detail: subQueries.join(' · '),
    subQueries,
  });

  // Step 2: Parallel Google Search grounded investigations (with resilient real-Gemini fallback on free-tier 429/503)
  const investigationResults = await Promise.allSettled(
    subQueries.map(async (q) => {
      try {
        const resp = await requireGeminiV1().models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Research thoroughly using live web search and report verified facts, dates, metrics, and key findings for: ${q}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            tools: [{ googleSearch: {} }],
          },
        });
        const sources = extractGroundingCitations(
          resp.candidates?.[0]?.groundingMetadata?.groundingChunks
        );
        return {
          query: q,
          notes: (resp.text || '').trim(),
          sources,
        };
      } catch {
        // Retry without external Search tool if free-tier search quota or 503 is hit
        try {
          const fallbackResp = await requireGeminiV1().models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Provide a thorough, structured technical brief with verified core facts, quantitative benchmarks, and key takeaways for: ${q}`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          });
          return {
            query: q,
            notes: (fallbackResp.text || '').trim(),
            sources: [] as GroundingSource[],
          };
        } catch {
          const liteResp = await requireGeminiV1().models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: `Provide a thorough, structured technical brief with key facts, comparisons, and actionable takeaways for: ${q}`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          return {
            query: q,
            notes: (liteResp.text || '').trim(),
            sources: [] as GroundingSource[],
          };
        }
      }
    })
  );

  const collectedSources: GroundingSource[] = [];
  const seenUris = new Set<string>();
  const evidenceBlocks: string[] = [];

  for (const r of investigationResults) {
    if (r.status === 'fulfilled') {
      if (r.value.notes) {
        evidenceBlocks.push(`### Sub-Investigation: ${r.value.query}\n${r.value.notes}`);
      }
      for (const src of r.value.sources) {
        if (!seenUris.has(src.uri)) {
          seenUris.add(src.uri);
          collectedSources.push(src);
        }
      }
    }
  }

  if (evidenceBlocks.length === 0) {
    throw new Error('Research investigation returned no results. Please retry.');
  }

  onStep({
    stage: 'synthesizing',
    label:
      collectedSources.length > 0
        ? `Synthesizing ${collectedSources.length} verified sources with Super XHigh reasoning`
        : `Synthesizing ${evidenceBlocks.length} parallel analyses with Super XHigh reasoning`,
    detail: 'Cross-checking claims, building comparative tables, and drafting the executive report...',
    subQueries,
    sources: collectedSources,
  });

  // Step 3: Deep XHigh synthesis into executive cited report (resilient failover to HIGH / flash-lite on 503)
  const sourceListText = collectedSources
    .map((s, idx) => `[${idx + 1}] ${s.title} — ${s.uri}`)
    .join('\n');

  const synthesisPrompt = [
    `Synthesize a comprehensive, publication-grade research report in ${language} for the topic: "${topic}".`,
    'Structure the report with:',
    '1. Executive Summary',
    '2. Key Findings & Evidence' + (collectedSources.length > 0 ? ' (cite sources inline as [1], [2], etc.)' : ''),
    '3. Comparative Analysis / Structured Markdown Table',
    '4. Risks, Open Questions & Actionable Recommendations',
    '',
    'Research Evidence:',
    evidenceBlocks.join('\n\n'),
    sourceListText ? `\nVerified Sources:\n${sourceListText}` : '',
  ].join('\n');

  const synthesisSystem =
    'You are OMNARIS Deep Research Engine. Write clear, accurate, richly structured Markdown reports strictly grounded in the provided evidence. Never fabricate citations or statistics.';

  let report = '';
  const synthesisAttempts: Array<{
    model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
    thinkingLevel: ThinkingLevel;
  }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.XHIGH },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.HIGH },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastSynthErr: unknown = null;
  for (const attempt of synthesisAttempts) {
    try {
      const synthesisClient = requireGeminiV1();
      const synthesisResp = await new Promise<
        Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>
      >((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Synthesis step timed out')), 28000);
        synthesisClient.models
          .generateContent({
              model: attempt.model,
              contents: synthesisPrompt,
              config: {
                systemInstruction: synthesisSystem,
                thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
              },
            })
            .then(
              (r) => {
                clearTimeout(timer);
                resolve(r);
              },
              (e) => {
                clearTimeout(timer);
                reject(e);
              }
            );
        }
      );
      if (synthesisResp.text?.trim()) {
        report = synthesisResp.text.trim();
        break;
      }
    } catch (err) {
      lastSynthErr = err;
    }
  }

  if (!report) {
    throw new Error(
      formatFriendlyGeminiError(lastSynthErr, 'Unable to synthesize final research report.')
    );
  }

  onStep({
    stage: 'done',
    label: 'Deep Research complete',
    detail: `Verified ${collectedSources.length} sources across ${subQueries.length} investigations.`,
    subQueries,
    sources: collectedSources,
    report,
  });

  return {
    topic,
    subQueries,
    sources: collectedSources,
    report,
  };
}

export interface DecisionEvaluationOutput {
  presetId: string;
  presetLabel: string;
  totalOutputTokens: number;
  passGate: {
    question: string;
    probabilityYes: number;
    confidence: number;
    passed: boolean;
  };
  categoryDecision: {
    question: string;
    selected: string;
    confidence: number;
    probabilities: Record<string, number>;
  };
  rubricScore: {
    question: string;
    rawScore: number;
    normalizedPercent: number;
    confidence: number;
    topLevelLabel: string;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
}

/**
 * Calibrated zero-output-token Decisions API evaluation using gemini-decision-1.
 */
export async function runCalibratedDecisionEvaluation(params: {
  presetId: string;
  inputText: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<DecisionEvaluationOutput> {
  if (!isServerGeminiConfigured()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const trimmed = params.inputText.trim();
  if (!trimmed) {
    throw new Error('Please provide content to evaluate.');
  }

  const preset =
    DECISION_PRESETS.find((p) => p.id === params.presetId) ?? DECISION_PRESETS[0];

  const configByPreset: Record<
    string,
    {
      noulInstructions: string;
      trueDesc: string;
      falseDesc: string;
      choiceInstructions: string;
      choiceCriteria: Record<string, string>;
      scoreInstructions: string;
      scoreCriteria: string[];
    }
  > = {
    academic_evaluator: {
      noulInstructions:
        'Is this academic response factually coherent, well-structured, and ready for submission?',
      trueDesc: 'Clear reasoning, accurate core concepts, and cohesive structure.',
      falseDesc: 'Contains major logical gaps, factual errors, or incomplete arguments.',
      choiceInstructions: 'Which academic mastery level best describes this work?',
      choiceCriteria: {
        foundational: 'Introductory understanding with basic recall.',
        proficient: 'Solid conceptual grasp with clear supporting steps.',
        advanced: 'Rigorous analysis, strong synthesis, and nuanced insight.',
        needs_revision: 'Incomplete or requires substantial rewriting.',
      },
      scoreInstructions: 'Rate the overall academic quality on a 5-level rubric.',
      scoreCriteria: [
        'Very weak: off-topic, incoherent, or mostly incorrect',
        'Developing: partial understanding with notable gaps',
        'Satisfactory: meets baseline expectations with minor flaws',
        'Strong: accurate, structured, and clearly explained',
        'Exceptional: publication-grade clarity, depth, and precision',
      ],
    },
    startup_pitch_scorer: {
      noulInstructions:
        'Does this startup concept identify a concrete problem, target customer, and viable path to value?',
      trueDesc: 'Specific customer pain point, clear solution, and realistic value capture.',
      falseDesc: 'Vague audience, unclear differentiation, or unviable execution.',
      choiceInstructions: 'Which readiness stage fits this startup idea right now?',
      choiceCriteria: {
        discovery: 'Needs customer interviews and sharper problem definition.',
        prototype_ready: 'Clear enough to build an MVP and test with early users.',
        investor_ready: 'Compelling market thesis, moat, and concrete traction plan.',
        pivot_recommended: 'High risk or undifferentiated; rethink core angle.',
      },
      scoreInstructions: 'Score the overall startup viability and clarity.',
      scoreCriteria: [
        'Unformed idea lacking problem or user clarity',
        'Early concept with significant unanswered market risks',
        'Promising concept needing sharper business model',
        'Well-structured venture with clear differentiation',
        'High-conviction venture ready for immediate execution',
      ],
    },
    code_review_gate: {
      noulInstructions:
        'Is this code or architecture design safe, clean, and ready for production deployment?',
      trueDesc: 'Sound logic, secure handling of inputs, and maintainable structure.',
      falseDesc: 'Contains bugs, security risks, or severe maintainability issues.',
      choiceInstructions: 'What is the primary area that needs attention?',
      choiceCriteria: {
        security_auth: 'Authentication, authorization, injection, or data isolation risks.',
        correctness_bugs: 'Logic flaws, edge cases, or race conditions.',
        performance_scale: 'Latency, memory, database query, or concurrency bottlenecks.',
        production_ready: 'Clean, well-structured, and ready to ship.',
      },
      scoreInstructions: 'Rate the overall engineering quality of this submission.',
      scoreCriteria: [
        'Critical defects or severe security vulnerabilities',
        'Fragile implementation with multiple bugs',
        'Functional baseline needing refactoring and edge-case tests',
        'Solid production engineering with minor polish items',
        'Exemplary architecture, clarity, and defensive rigor',
      ],
    },
    study_clarity_check: {
      noulInstructions:
        'Does this scholarship or internship application clearly demonstrate impact, motivation, and fit?',
      trueDesc: 'Concrete achievements, specific motivation, and tailored alignment.',
      falseDesc: 'Generic statements lacking evidence or clear goals.',
      choiceInstructions: 'What would strengthen this application the most?',
      choiceCriteria: {
        add_metrics: 'Include quantified outcomes, projects, or measurable impact.',
        sharpen_story: 'Clarify personal motivation and future career trajectory.',
        tighten_structure: 'Improve conciseness, flow, and opening hook.',
        ready_to_submit: 'Persuasive, authentic, and well-evidenced as written.',
      },
      scoreInstructions: 'Rate the overall competitiveness of this application.',
      scoreCriteria: [
        'Generic draft unlikely to advance',
        'Below average: lacks concrete projects or specificity',
        'Competitive baseline needing stronger differentiation',
        'Strong candidate with clear evidence and voice',
        'Standout top-tier application with unmistakable impact',
      ],
    },
  };

  const spec = configByPreset[preset.id] ?? configByPreset.academic_evaluator;

  const inputPayload =
    params.imageBase64 && params.imageMimeType
      ? [
          { type: 'text' as const, text: `${trimmed}\n` },
          {
            type: 'image' as const,
            data: params.imageBase64,
            mime_type: params.imageMimeType,
            resolution: 'low' as const,
          },
        ]
      : trimmed;

  try {
    const result = await requireDecisionsClient().decisions.create({
      model: 'gemini-decision-1',
      input: inputPayload,
      questions: {
        pass_gate: {
          type: 'noul',
          instructions: spec.noulInstructions,
          criteria: {
            true_description: spec.trueDesc,
            false_description: spec.falseDesc,
          },
        },
        category_decision: {
          type: 'choice',
          instructions: spec.choiceInstructions,
          criteria: spec.choiceCriteria,
        },
        rubric_score: {
          type: 'score',
          instructions: spec.scoreInstructions,
          criteria: spec.scoreCriteria,
        },
      },
    });

    const answers = result.answers;
    if (!answers?.pass_gate || !answers?.category_decision || !answers?.rubric_score) {
      throw new Error('Decisions API did not return complete evaluation answers.');
    }

    const passAns = answers.pass_gate;
    const choiceAns = answers.category_decision;
    const scoreAns = answers.rubric_score;

    if (passAns.type !== 'noul' || choiceAns.type !== 'choice' || scoreAns.type !== 'score') {
      throw new Error('Unexpected response types from Decisions API.');
    }

    const topLevelEntry = Object.entries(scoreAns.probabilities ?? {}).sort(
      ([, a], [, b]) => b - a
    )[0];
    const topLevelKey = topLevelEntry?.[0] ?? '0';
    const topLevelLabel =
      scoreAns.legend?.[topLevelKey] ??
      spec.scoreCriteria[Number(topLevelKey)] ??
      spec.scoreCriteria[0];

    return {
      presetId: preset.id,
      presetLabel: preset.label,
      totalOutputTokens: 0,
      passGate: {
        question: spec.noulInstructions,
        probabilityYes: Number(passAns.noul.toFixed(4)),
        confidence: Number(passAns.confidence.toFixed(4)),
        passed: passAns.noul >= 0.55,
      },
      categoryDecision: {
        question: spec.choiceInstructions,
        selected: choiceAns.choice,
        confidence: Number(choiceAns.confidence.toFixed(4)),
        probabilities: choiceAns.probabilities,
      },
      rubricScore: {
        question: spec.scoreInstructions,
        rawScore: Number(scoreAns.score.toFixed(3)),
        normalizedPercent: normalizeDecisionScore(scoreAns.score, spec.scoreCriteria.length),
        confidence: Number(scoreAns.confidence.toFixed(4)),
        topLevelLabel,
        legend: scoreAns.legend,
        probabilities: scoreAns.probabilities,
      },
    };
  } catch (err) {
    throw new Error(formatFriendlyGeminiError(err, 'Unable to run Decisions API evaluation.'));
  }
}

export interface SemanticSearchCandidateItem {
  id: string;
  kind: 'opportunity' | 'project' | 'resource' | 'marketplace' | 'memory';
  title: string;
  subtitle: string;
  snippet: string;
  textForEmbedding: string;
}

/**
 * Multimodal Semantic Search & Matching powered by gemini-embedding-2 + cosine similarity.
 */
export async function runSemanticEmbeddingSearch(params: {
  query: string;
  imageBase64?: string;
  imageMimeType?: string;
  candidates: SemanticSearchCandidateItem[];
  topK?: number;
}) {
  if (!isServerGeminiConfigured()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const trimmedQuery = params.query.trim();
  if (!trimmedQuery && !params.imageBase64) {
    throw new Error('Enter a search query or attach an image to run semantic matching.');
  }

  const boundedCandidates = params.candidates.slice(0, 30);
  if (boundedCandidates.length === 0) {
    return { matches: [], model: 'gemini-embedding-2' };
  }

  try {
    const embedClient = requireGeminiV1();
    // 1. Embed the user query (text + optional image for multimodal search)
    const queryContents =
      params.imageBase64 && params.imageMimeType
        ? [
            ...(trimmedQuery ? [trimmedQuery] : []),
            {
              inlineData: {
                data: params.imageBase64,
                mimeType: params.imageMimeType,
              },
            },
          ]
        : [trimmedQuery];

    const queryEmbedResp = await embedClient.models.embedContent({
      model: 'gemini-embedding-2',
      contents: queryContents,
    });

    const queryVector = queryEmbedResp.embeddings?.[0]?.values;
    if (!queryVector || queryVector.length === 0) {
      throw new Error('Failed to generate query embedding.');
    }

    // 2. Embed workspace candidates in one batched call
    const candidateEmbedResp = await embedClient.models.embedContent({
      model: 'gemini-embedding-2',
      contents: boundedCandidates.map((c) => c.textForEmbedding.slice(0, 1200)),
    });

    const embeddedCandidates = boundedCandidates
      .map((item, idx) => {
        const vec = candidateEmbedResp.embeddings?.[idx]?.values;
        return vec && vec.length > 0 ? { item, embedding: vec } : null;
      })
      .filter((entry): entry is { item: SemanticSearchCandidateItem; embedding: number[] } =>
        Boolean(entry)
      );

    const ranked = rankByEmbeddingSimilarity(queryVector, embeddedCandidates, params.topK ?? 8);

    return {
      model: 'gemini-embedding-2',
      matches: ranked.map((r) => ({
        id: r.item.id,
        kind: r.item.kind,
        title: r.item.title,
        subtitle: r.item.subtitle,
        snippet: r.item.snippet,
        score: r.score,
        matchPercent: r.matchPercent,
      })),
    };
  } catch (err) {
    throw new Error(formatFriendlyGeminiError(err, 'Semantic search could not be completed.'));
  }
}
