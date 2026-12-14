import crypto from 'crypto';
import { Type } from '@google/genai';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiMemoryItems,
  aiOrchestrationJobs,
  aiUsageLogs,
  users,
  type OrchestratorQualityRecord,
  type OrchestratorSourceRecord,
  type OrchestratorSubtaskRecord,
} from '../db/schema.ts';
import {
  buildAgeAppropriateInstruction,
  buildOrchestrationCacheKey,
  classifyAndRouteRequest,
  detectExternalActionApprovalRequired,
  estimateTokenCostUsd,
  evaluateSynthesisQuality,
  getAgentById,
  selectModelChainForSubtask,
  type WorkspaceAiMode,
} from '../utils/aiOrchestratorRules.ts';
import type { AgeGroupTier } from '../utils/ecosystemRules.ts';
import {
  executeWithRetryAndFallback,
  getAvailableTextModels,
  type ProviderSourceLink,
} from './aiProviders.ts';

export interface StartOrchestrationInput {
  userUid: string;
  prompt: string;
  mode: WorkspaceAiMode;
  learningLevel: 'beginner' | 'intermediate' | 'advanced';
  documentText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  priority?: 'high' | 'normal';
  bypassCache?: boolean;
}

export interface OrchestrationJobState {
  id: string;
  userUid: string;
  mode: WorkspaceAiMode;
  prompt: string;
  status:
    | 'queued'
    | 'decomposing'
    | 'executing'
    | 'verifying'
    | 'synthesizing'
    | 'completed'
    | 'failed';
  progressPct: number;
  stageLabel: string;
  intentSummary: string;
  subtasks: OrchestratorSubtaskRecord[];
  disagreements: string[];
  sources: OrchestratorSourceRecord[];
  qualityReport: OrchestratorQualityRecord | null;
  finalAnswer: string;
  totalTokens: number;
  estimatedCostUsd: string;
  totalLatencyMs: number;
  cached: boolean;
  requiresExternalApproval: boolean;
  approvalNotice: string;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

interface OrchestrationCacheEntry {
  intentSummary: string;
  subtasks: OrchestratorSubtaskRecord[];
  disagreements: string[];
  sources: OrchestratorSourceRecord[];
  qualityReport: OrchestratorQualityRecord | null;
  finalAnswer: string;
  totalTokens: number;
  estimatedCostUsd: string;
  createdAt: number;
}

const ORCHESTRATION_CACHE = new Map<string, OrchestrationCacheEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_JOBS_PER_WINDOW = 14;
const USER_RATE_MAP = new Map<string, number[]>();

// Live in-memory view of in-flight jobs for sub-second polling without hammering PostgreSQL
const ACTIVE_JOBS = new Map<string, OrchestrationJobState>();

function enforceRateLimit(userUid: string) {
  const now = Date.now();
  const timestamps = (USER_RATE_MAP.get(userUid) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= MAX_JOBS_PER_WINDOW) {
    throw new Error(
      'Rate limit reached: please wait a moment before starting another multi-agent orchestration run.'
    );
  }
  timestamps.push(now);
  USER_RATE_MAP.set(userUid, timestamps);
}

function mapDbRowToState(row: typeof aiOrchestrationJobs.$inferSelect): OrchestrationJobState {
  return {
    id: row.id,
    userUid: row.userUid,
    mode: (row.mode as WorkspaceAiMode) || 'auto',
    prompt: row.prompt,
    status: row.status as OrchestrationJobState['status'],
    progressPct: row.progressPct,
    stageLabel: row.stageLabel,
    intentSummary: row.intentSummary,
    subtasks: row.subtasksJson ?? [],
    disagreements: row.disagreementsJson ?? [],
    sources: row.sourcesJson ?? [],
    qualityReport: row.qualityReportJson ?? null,
    finalAnswer: row.finalAnswer,
    totalTokens: row.totalTokens,
    estimatedCostUsd: row.estimatedCostUsd,
    totalLatencyMs: row.totalLatencyMs,
    cached: row.cached,
    requiresExternalApproval: row.requiresExternalApproval,
    approvalNotice: row.approvalNotice,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

async function persistJobState(state: OrchestrationJobState) {
  ACTIVE_JOBS.set(state.id, { ...state, subtasks: state.subtasks.map((s) => ({ ...s })) });
  await db
    .update(aiOrchestrationJobs)
    .set({
      status: state.status,
      progressPct: state.progressPct,
      stageLabel: state.stageLabel,
      intentSummary: state.intentSummary,
      subtasksJson: state.subtasks,
      disagreementsJson: state.disagreements,
      sourcesJson: state.sources,
      qualityReportJson: state.qualityReport,
      finalAnswer: state.finalAnswer,
      totalTokens: state.totalTokens,
      estimatedCostUsd: state.estimatedCostUsd,
      totalLatencyMs: state.totalLatencyMs,
      cached: state.cached,
      requiresExternalApproval: state.requiresExternalApproval,
      approvalNotice: state.approvalNotice,
      errorMessage: state.errorMessage ?? null,
      completedAt: state.completedAt ? new Date(state.completedAt) : null,
    })
    .where(eq(aiOrchestrationJobs.id, state.id));
}

interface DecomposedPlan {
  intentSummary: string;
  subtasks: {
    agentId: string;
    question: string;
  }[];
}

async function decomposeWithPlanner(params: {
  prompt: string;
  mode: WorkspaceAiMode;
  selectedAgentIds: string[];
  hasDocument: boolean;
  hasImage: boolean;
}): Promise<DecomposedPlan> {
  const availableModels = getAvailableTextModels();
  const agentCatalog = params.selectedAgentIds.map((id) => {
    const a = getAgentById(id);
    return `- ${a.id} (${a.name}, ${a.division}): ${a.roleSummary}`;
  });

  // Single-agent fast route does not waste an extra LLM planning round-trip
  if (params.selectedAgentIds.length === 1) {
    const onlyAgent = getAgentById(params.selectedAgentIds[0]);
    return {
      intentSummary: `Direct inquiry handled by ${onlyAgent.name}`,
      subtasks: [{ agentId: onlyAgent.id, question: params.prompt }],
    };
  }

  const plannerModels = selectModelChainForSubtask({
    preferredTier: 'fast',
    needsSearch: false,
    needsVision: false,
    availableModels,
    workerIndex: 0,
  });

  try {
    const { result } = await executeWithRetryAndFallback({
      modelChain: plannerModels,
      maxRetriesPerModel: 1,
      request: {
        systemInstruction:
          'You are the OlymGate Central AI Orchestrator Planner. Divide a student request into distinct, non-overlapping subtasks—one tailored question per listed specialist agent—so parallel execution produces complementary, high-value insights.',
        prompt: `Student Request: "${params.prompt}"
Mode: ${params.mode}
Attached document: ${params.hasDocument ? 'Yes' : 'No'} | Attached image: ${params.hasImage ? 'Yes' : 'No'}

Assigned Specialists (create exactly one focused subtask question for each):
${agentCatalog.join('\n')}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intentSummary: {
              type: Type.STRING,
              description: 'One concise sentence describing what the student wants to accomplish.',
            },
            subtasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  agentId: { type: Type.STRING },
                  question: {
                    type: Type.STRING,
                    description: 'Distinct, concrete research or execution question for this specialist.',
                  },
                },
                required: ['agentId', 'question'],
              },
            },
          },
          required: ['intentSummary', 'subtasks'],
        },
        timeoutMs: 16_000,
      },
    });

    const parsed = JSON.parse(result.text) as DecomposedPlan;
    if (Array.isArray(parsed.subtasks) && parsed.subtasks.length > 0) {
      // Ensure every agentId belongs to our planned set
      const validIds = new Set(params.selectedAgentIds);
      const cleaned = parsed.subtasks
        .filter((s) => validIds.has(s.agentId) && typeof s.question === 'string' && s.question.trim())
        .slice(0, params.selectedAgentIds.length);
      if (cleaned.length > 0) {
        return {
          intentSummary: parsed.intentSummary?.trim() || `Coordinated ${params.mode} workflow`,
          subtasks: cleaned,
        };
      }
    }
  } catch (err) {
    console.warn('Planner JSON fallback engaged:', err instanceof Error ? err.message : err);
  }

  // Deterministic angle-differentiated decomposition if structured JSON parsing fails
  const fallbackSubtasks = params.selectedAgentIds.map((agentId) => {
    const spec = getAgentById(agentId);
    const angle =
      agentId === 'information_verification_agent'
        ? `Verify key factual claims, statistics, recent benchmarks, and uncertainties regarding: ${params.prompt}`
        : agentId === 'scientific_research_assistant'
          ? `Examine the underlying scientific principles, experimental evidence, and technical limitations of: ${params.prompt}`
          : agentId === 'coding_agent'
            ? `Provide clean implementation architecture, code examples, and edge-case tests for: ${params.prompt}`
            : agentId === 'study_planner'
              ? `Create an actionable study schedule, milestones, and active recall checkpoints for: ${params.prompt}`
              : agentId === 'notes_organiser'
                ? `Synthesize structured study notes, core definitions, and self-test questions for: ${params.prompt}`
                : agentId === 'document_analysis_agent'
                  ? `Extract the core facts, formulas, and takeaways from the student's uploaded material related to: ${params.prompt}`
                  : `From the perspective of ${spec.name} (${spec.roleSummary}), thoroughly address: ${params.prompt}`;
    return { agentId, question: angle };
  });

  return {
    intentSummary: `Coordinated ${params.selectedAgentIds.length}-specialist ${params.mode} workflow`,
    subtasks: fallbackSubtasks,
  };
}

async function runOrchestrationPipeline(
  job: OrchestrationJobState,
  input: StartOrchestrationInput,
  userContext: {
    ageTier: AgeGroupTier;
    age: number | null;
    qualifications: string;
    memoryItems: string[];
  },
  cacheKey: string
) {
  const pipelineStart = Date.now();
  const availableModels = getAvailableTextModels();

  try {
    if (availableModels.length === 0) {
      throw new Error(
        'No AI model providers are currently configured on the server. Configure GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY.'
      );
    }

    // Stage 1: Intent Analysis & Task Decomposition
    job.status = 'decomposing';
    job.progressPct = 15;
    job.stageLabel = 'Understanding your request & assigning specialists...';
    await persistJobState(job);

    const routing = classifyAndRouteRequest({
      prompt: input.prompt,
      mode: input.mode,
      hasDocument: Boolean(input.documentText?.trim()),
      hasImage: Boolean(input.imageBase64),
    });

    const plan = await decomposeWithPlanner({
      prompt: input.prompt,
      mode: input.mode,
      selectedAgentIds: routing.selectedAgentIds,
      hasDocument: Boolean(input.documentText?.trim()),
      hasImage: Boolean(input.imageBase64),
    });

    job.intentSummary = plan.intentSummary;

    // Assign models intelligently to each subtask
    const subtasks: OrchestratorSubtaskRecord[] = plan.subtasks.map((st, idx) => {
      const spec = getAgentById(st.agentId);
      const chain = selectModelChainForSubtask({
        preferredTier: spec.preferredTier,
        needsSearch: Boolean(spec.usesWebSearch),
        needsVision: Boolean(input.imageBase64) && (idx === 0 || spec.id === 'document_analysis_agent'),
        availableModels,
        workerIndex: idx,
      });
      const primary = chain[0];
      return {
        id: `st_${idx + 1}`,
        agentId: spec.id,
        agentName: spec.name,
        division: spec.division,
        question: st.question,
        assignedModel: primary.id,
        assignedProvider: primary.providerName,
        status: 'running',
        output: '',
        latencyMs: 0,
        promptTokens: 0,
        responseTokens: 0,
        attempts: 0,
        usedSearchGrounding: false,
      };
    });

    job.subtasks = subtasks;
    job.status = 'executing';
    job.progressPct = 32;
    job.stageLabel =
      subtasks.length > 1
        ? `Running ${subtasks.length} specialized agents in parallel...`
        : `Running ${subtasks[0].agentName}...`;
    await persistJobState(job);

    const ageDirective = buildAgeAppropriateInstruction(userContext.ageTier, userContext.age);
    const levelDirective =
      input.learningLevel === 'beginner'
        ? 'Explain clearly in accessible step-by-step language.'
        : input.learningLevel === 'advanced'
          ? 'Provide rigorous research-grade depth with technical nuance and edge cases.'
          : 'Provide structured intermediate depth with concrete examples.';
    const memoryBlock =
      userContext.memoryItems.length > 0
        ? `\nStudent context from user-controlled AI Memory:\n- ${userContext.memoryItems.slice(0, 6).join('\n- ')}`
        : '';
    const qualBlock = userContext.qualifications
      ? `\nStudent background: ${userContext.qualifications}`
      : '';
    const docBlock = input.documentText?.trim()
      ? `\n\n--- Attached Student Document ---\n${input.documentText.slice(0, 12_000)}`
      : '';

    const collectedSources: ProviderSourceLink[] = [];
    const seenUrls = new Set<string>();
    let totalPromptTokens = 0;
    let totalResponseTokens = 0;
    let totalCost = 0;
    let hadFallback = false;

    // Stage 2: TRUE CONCURRENT PARALLEL EXECUTION across all selected specialists & models
    let completedWorkers = 0;
    await Promise.allSettled(
      subtasks.map(async (subtask, idx) => {
        const spec = getAgentById(subtask.agentId);
        const includeImage =
          Boolean(input.imageBase64) && (idx === 0 || spec.id === 'document_analysis_agent');
        const chain = selectModelChainForSubtask({
          preferredTier: spec.preferredTier,
          needsSearch: Boolean(spec.usesWebSearch),
          needsVision: includeImage,
          availableModels,
          workerIndex: idx,
        });

        try {
          const { result, attempts, usedFallback } = await executeWithRetryAndFallback({
            modelChain: chain,
            maxRetriesPerModel: 1,
            request: {
              systemInstruction: `${spec.systemDirective}\n${ageDirective}\n${levelDirective}${qualBlock}${memoryBlock}\nBe concise, factual, and well-structured (200–350 words). Explicitly state if any figure or claim is uncertain.`,
              prompt: `${subtask.question}${docBlock}`,
              imageBase64: includeImage ? input.imageBase64 : undefined,
              imageMimeType: includeImage ? input.imageMimeType : undefined,
              enableWebSearch: Boolean(spec.usesWebSearch),
              timeoutMs: 28_000,
            },
          });

          subtask.assignedModel = result.modelId;
          subtask.assignedProvider = result.providerName;
          subtask.output = result.text;
          subtask.latencyMs = result.latencyMs;
          subtask.promptTokens = result.promptTokens;
          subtask.responseTokens = result.responseTokens;
          subtask.attempts = attempts;
          subtask.usedSearchGrounding = result.usedSearchGrounding;
          subtask.status = usedFallback ? 'fallback' : 'completed';
          if (usedFallback) hadFallback = true;

          totalPromptTokens += result.promptTokens;
          totalResponseTokens += result.responseTokens;
          totalCost += estimateTokenCostUsd(result.modelId, result.promptTokens, result.responseTokens);

          for (const src of result.sources) {
            if (!seenUrls.has(src.url)) {
              seenUrls.add(src.url);
              collectedSources.push(src);
            }
          }

          await db.insert(aiUsageLogs).values({
            userUid: input.userUid,
            modelId: result.modelId,
            mode: `orchestrator:${spec.id}`,
            promptTokens: result.promptTokens,
            responseTokens: result.responseTokens,
            latencyMs: result.latencyMs,
            cached: false,
          });
        } catch (err) {
          subtask.status = 'failed';
          subtask.errorMessage = err instanceof Error ? err.message : 'Subtask execution failed.';
        } finally {
          completedWorkers++;
          job.progressPct = 32 + Math.round((completedWorkers / subtasks.length) * 38);
          job.stageLabel = `Completed ${completedWorkers} of ${subtasks.length} parallel specialists...`;
          await persistJobState(job);
        }
      })
    );

    const successfulSubtasks = subtasks.filter(
      (s) => s.status === 'completed' || s.status === 'fallback'
    );
    if (successfulSubtasks.length === 0) {
      throw new Error(
        subtasks[0]?.errorMessage || 'All parallel AI specialists failed to complete the request.'
      );
    }

    // Stage 3 & 4: Comparison, Disagreement Detection & Automatic Result Synthesis
    let finalAnswer = '';
    let disagreements: string[] = [];

    if (successfulSubtasks.length === 1) {
      finalAnswer = successfulSubtasks[0].output;
    } else {
      job.status = 'verifying';
      job.progressPct = 78;
      job.stageLabel = 'Comparing specialist findings, checking disagreements & synthesizing...';
      await persistJobState(job);

      const synthChain = selectModelChainForSubtask({
        preferredTier: 'reasoning',
        needsSearch: false,
        needsVision: false,
        availableModels,
        workerIndex: 0,
      });

      const specialistBundle = successfulSubtasks
        .map(
          (st) =>
            `### Specialist: ${st.agentName} (${st.division} · Model: ${st.assignedModel})\nAssigned Focus: ${st.question}\nFindings:\n${st.output}`
        )
        .join('\n\n---\n\n');

      const { result: synthRes } = await executeWithRetryAndFallback({
        modelChain: synthChain,
        maxRetriesPerModel: 1,
        request: {
          systemInstruction: `You are the OlymGate Central AI Synthesis Engine. Combine the parallel specialist reports into ONE cohesive, crystal-clear, student-friendly final report.
Rules:
1. Eliminate duplication and organize with clear headings, bullet points, and concrete takeaways.
2. Compare findings across specialists and identify any genuine disagreements, trade-offs, or uncertain claims explicitly in the disagreements array.
3. Never present unverified or uncertain figures as guaranteed facts.
4. ${ageDirective}
5. ${levelDirective}${qualBlock}`,
          prompt: `Original Student Request: "${input.prompt}"

Parallel Specialist Outputs:
${specialistBundle}

Return JSON with:
- finalReport: the unified, beautifully organized Markdown report for the student.
- disagreements: array of 0 to 3 concise strings noting any contradictions, nuances, or areas requiring further verification found across the specialists.`,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              finalReport: { type: Type.STRING },
              disagreements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['finalReport', 'disagreements'],
          },
          timeoutMs: 28_000,
        },
      });

      totalPromptTokens += synthRes.promptTokens;
      totalResponseTokens += synthRes.responseTokens;
      totalCost += estimateTokenCostUsd(
        synthRes.modelId,
        synthRes.promptTokens,
        synthRes.responseTokens
      );

      await db.insert(aiUsageLogs).values({
        userUid: input.userUid,
        modelId: synthRes.modelId,
        mode: 'orchestrator:synthesis',
        promptTokens: synthRes.promptTokens,
        responseTokens: synthRes.responseTokens,
        latencyMs: synthRes.latencyMs,
        cached: false,
      });

      try {
        const parsed = JSON.parse(synthRes.text) as {
          finalReport?: string;
          disagreements?: string[];
        };
        finalAnswer = (parsed.finalReport ?? '').trim() || successfulSubtasks.map((s) => s.output).join('\n\n');
        disagreements = Array.isArray(parsed.disagreements)
          ? parsed.disagreements.map(String).filter(Boolean).slice(0, 4)
          : [];
      } catch {
        finalAnswer = synthRes.text;
      }
    }

    // Stage 5: Quality Evaluation & Final Persistence
    const qualityReport = evaluateSynthesisQuality({
      finalAnswer,
      subtasksCompleted: successfulSubtasks.length,
      subtasksTotal: subtasks.length,
      sourcesCount: collectedSources.length,
      disagreementsCount: disagreements.length,
      hadFallback,
    });

    const totalTokens = totalPromptTokens + totalResponseTokens;
    const totalLatencyMs = Date.now() - pipelineStart;

    job.status = 'completed';
    job.progressPct = 100;
    job.stageLabel = 'Completed';
    job.disagreements = disagreements;
    job.sources = collectedSources.slice(0, 8);
    job.qualityReport = qualityReport;
    job.finalAnswer = finalAnswer;
    job.totalTokens = totalTokens;
    job.estimatedCostUsd = totalCost.toFixed(5);
    job.totalLatencyMs = totalLatencyMs;
    job.completedAt = new Date().toISOString();

    await persistJobState(job);

    // Cache text-only orchestration runs for instant cost-free reuse
    if (!input.documentText?.trim() && !input.imageBase64) {
      ORCHESTRATION_CACHE.set(cacheKey, {
        intentSummary: job.intentSummary,
        subtasks: job.subtasks,
        disagreements: job.disagreements,
        sources: job.sources,
        qualityReport: job.qualityReport,
        finalAnswer: job.finalAnswer,
        totalTokens: job.totalTokens,
        estimatedCostUsd: job.estimatedCostUsd,
        createdAt: Date.now(),
      });
    }
  } catch (err) {
    console.error('Orchestration pipeline failed:', err);
    job.status = 'failed';
    job.progressPct = 100;
    job.stageLabel = 'Failed';
    job.errorMessage =
      err instanceof Error ? err.message : 'The AI orchestrator encountered an unexpected error.';
    job.totalLatencyMs = Date.now() - pipelineStart;
    job.completedAt = new Date().toISOString();
    await persistJobState(job);
  }
}

export async function startOrchestrationJob(
  input: StartOrchestrationInput
): Promise<OrchestrationJobState> {
  const cleanPrompt = input.prompt.trim();
  if (!cleanPrompt) {
    throw new Error('Enter a question, research topic, study request, or coding task.');
  }
  if (cleanPrompt.length > 4000) {
    throw new Error('Request is too long (maximum 4,000 characters).');
  }

  enforceRateLimit(input.userUid);

  const [userRow] = await db.select().from(users).where(eq(users.uid, input.userUid)).limit(1);
  const memories = await db
    .select()
    .from(aiMemoryItems)
    .where(eq(aiMemoryItems.userUid, input.userUid));

  const ageTier = (userRow?.ageTier as AgeGroupTier) || 'adult_18_plus';
  const safetyGate = detectExternalActionApprovalRequired(cleanPrompt);

  const cacheKey = `${input.userUid}::${buildOrchestrationCacheKey({
    mode: input.mode,
    learningLevel: input.learningLevel,
    ageTier,
    prompt: cleanPrompt,
    hasDocument: Boolean(input.documentText?.trim()),
    hasImage: Boolean(input.imageBase64),
  })}`;

  const jobId = `job_${crypto.randomBytes(10).toString('hex')}`;
  const now = new Date();

  // Check cache first (skip when user attached custom docs/images or requested bypass)
  if (!input.bypassCache && !input.documentText?.trim() && !input.imageBase64) {
    const cachedHit = ORCHESTRATION_CACHE.get(cacheKey);
    if (cachedHit && Date.now() - cachedHit.createdAt < CACHE_TTL_MS) {
      const [inserted] = await db
        .insert(aiOrchestrationJobs)
        .values({
          id: jobId,
          userUid: input.userUid,
          mode: input.mode,
          prompt: cleanPrompt,
          status: 'completed',
          progressPct: 100,
          stageLabel: 'Served from Cache',
          intentSummary: cachedHit.intentSummary,
          subtasksJson: cachedHit.subtasks,
          disagreementsJson: cachedHit.disagreements,
          sourcesJson: cachedHit.sources,
          qualityReportJson: cachedHit.qualityReport,
          finalAnswer: cachedHit.finalAnswer,
          totalTokens: cachedHit.totalTokens,
          estimatedCostUsd: '0.00000',
          totalLatencyMs: 8,
          cached: true,
          requiresExternalApproval: safetyGate.requiresApproval,
          approvalNotice: safetyGate.notice,
          completedAt: now,
        })
        .returning();

      await db.insert(aiUsageLogs).values({
        userUid: input.userUid,
        modelId: 'orchestrator-cache',
        mode: `orchestrator:${input.mode}`,
        promptTokens: 0,
        responseTokens: 0,
        latencyMs: 8,
        cached: true,
      });

      return mapDbRowToState(inserted);
    }
  }

  const [inserted] = await db
    .insert(aiOrchestrationJobs)
    .values({
      id: jobId,
      userUid: input.userUid,
      mode: input.mode,
      prompt: cleanPrompt,
      status: 'queued',
      progressPct: 5,
      stageLabel: 'Starting OlymGate AI Orchestrator...',
      intentSummary: '',
      subtasksJson: [],
      disagreementsJson: [],
      sourcesJson: [],
      qualityReportJson: null,
      finalAnswer: '',
      totalTokens: 0,
      estimatedCostUsd: '0.00000',
      totalLatencyMs: 0,
      cached: false,
      requiresExternalApproval: safetyGate.requiresApproval,
      approvalNotice: safetyGate.notice,
    })
    .returning();

  const initialState = mapDbRowToState(inserted);
  ACTIVE_JOBS.set(jobId, initialState);

  // Launch background concurrent pipeline without blocking the HTTP response
  void runOrchestrationPipeline(
    initialState,
    input,
    {
      ageTier,
      age: userRow?.age ?? null,
      qualifications: userRow?.qualifications ?? '',
      memoryItems: memories.filter((m) => m.isActive).map((m) => `[${m.category}] ${m.content}`),
    },
    cacheKey
  );

  return initialState;
}

export async function getOrchestrationJobById(
  jobId: string,
  userUid: string
): Promise<OrchestrationJobState | null> {
  const active = ACTIVE_JOBS.get(jobId);
  if (active && active.userUid === userUid) {
    return active;
  }

  const rows = await db
    .select()
    .from(aiOrchestrationJobs)
    .where(and(eq(aiOrchestrationJobs.id, jobId), eq(aiOrchestrationJobs.userUid, userUid)))
    .limit(1);

  if (rows.length === 0) return null;
  return mapDbRowToState(rows[0]);
}

export async function getOrchestrationHistory(
  userUid: string,
  limit = 15
): Promise<OrchestrationJobState[]> {
  const rows = await db
    .select()
    .from(aiOrchestrationJobs)
    .where(eq(aiOrchestrationJobs.userUid, userUid))
    .orderBy(desc(aiOrchestrationJobs.createdAt))
    .limit(limit);

  return rows.map(mapDbRowToState);
}
