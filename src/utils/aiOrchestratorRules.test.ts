import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPECIALIZED_AI_WORKFORCE,
  buildAgeAppropriateInstruction,
  buildOrchestrationCacheKey,
  classifyAndRouteRequest,
  detectExternalActionApprovalRequired,
  estimateTokenCostUsd,
  evaluateSynthesisQuality,
  getAgentById,
  selectModelChainForSubtask,
  type AvailableModelDescriptor,
} from './aiOrchestratorRules.ts';

const MOCK_MODELS: AvailableModelDescriptor[] = [
  {
    id: 'gemini-4-hydrogen',
    providerId: 'gemini',
    providerName: 'Google Gemini',
    tier: 'reasoning',
    supportsVision: true,
    supportsSearch: true,
    inputCostPer1M: 0.3,
    outputCostPer1M: 1.2,
  },
  {
    id: 'gemini-3.1-flash-lite',
    providerId: 'gemini',
    providerName: 'Google Gemini',
    tier: 'fast',
    supportsVision: true,
    supportsSearch: false,
    inputCostPer1M: 0.08,
    outputCostPer1M: 0.3,
  },
  {
    id: 'gpt-4o-mini',
    providerId: 'openai',
    providerName: 'OpenAI',
    tier: 'fast',
    supportsVision: true,
    supportsSearch: false,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
  },
];

test('22-agent specialized AI workforce covers all 4 divisions with unique IDs', () => {
  assert.equal(SPECIALIZED_AI_WORKFORCE.length, 22);
  const uniqueIds = new Set(SPECIALIZED_AI_WORKFORCE.map((a) => a.id));
  assert.equal(uniqueIds.size, 22);

  const counts = SPECIALIZED_AI_WORKFORCE.reduce<Record<string, number>>((acc, a) => {
    acc[a.division] = (acc[a.division] ?? 0) + 1;
    return acc;
  }, {});
  assert.equal(counts['Academic Intelligence'], 6);
  assert.equal(counts['Research Intelligence'], 5);
  assert.equal(counts['Student Productivity Intelligence'], 6);
  assert.equal(counts['Innovation Intelligence'], 5);
});

test('classifyAndRouteRequest uses single agent for simple definitions and parallel agents for research', () => {
  const simple = classifyAndRouteRequest({
    prompt: 'What is osmosis?',
    mode: 'auto',
    hasDocument: false,
    hasImage: false,
  });
  assert.equal(simple.complexity, 'simple');
  assert.equal(simple.selectedAgentIds.length, 1);

  const research = classifyAndRouteRequest({
    prompt: 'Research renewable energy storage options for rural schools and compare costs and grid reliability',
    mode: 'research',
    hasDocument: false,
    hasImage: false,
  });
  assert.equal(research.complexity, 'multi_agent');
  assert.ok(research.selectedAgentIds.length >= 2);
  assert.ok(research.selectedAgentIds.includes('information_verification_agent'));
  assert.equal(research.enableVerification, true);
});

test('classifyAndRouteRequest routes coding and project modes to specialized domain agents', () => {
  const coding = classifyAndRouteRequest({
    prompt: 'Write a Dijkstra shortest path algorithm in Python and explain Big-O complexity',
    mode: 'coding',
    hasDocument: false,
    hasImage: false,
  });
  assert.equal(coding.complexity, 'multi_agent');
  assert.ok(coding.selectedAgentIds.includes('coding_agent'));
  assert.ok(coding.selectedAgentIds.includes('cs_ai'));

  const project = classifyAndRouteRequest({
    prompt: 'Design an affordable solar water quality sensor project with UI prototype and market cost estimate',
    mode: 'project',
    hasDocument: false,
    hasImage: false,
  });
  assert.equal(project.complexity, 'multi_agent');
  assert.ok(project.selectedAgentIds.includes('project_builder'));
});

test('selectModelChainForSubtask prioritizes search-capable models for verification and preserves fallbacks', () => {
  const verificationChain = selectModelChainForSubtask({
    preferredTier: 'verified_search',
    needsSearch: true,
    needsVision: false,
    availableModels: MOCK_MODELS,
    workerIndex: 0,
  });
  assert.equal(verificationChain[0].id, 'gemini-4-hydrogen');
  assert.equal(verificationChain.length, MOCK_MODELS.length);

  const fastWorkerChain = selectModelChainForSubtask({
    preferredTier: 'fast',
    needsSearch: false,
    needsVision: true,
    availableModels: MOCK_MODELS,
    workerIndex: 1,
  });
  assert.equal(fastWorkerChain[0].tier, 'fast');
  assert.equal(fastWorkerChain[0].supportsVision, true);
  // Worker index 1 prefers non-gemini provider diversity when available
  assert.equal(fastWorkerChain[0].providerId, 'openai');
});

test('detectExternalActionApprovalRequired enforces explicit student approval gate', () => {
  const safePrompt = detectExternalActionApprovalRequired(
    'Help me draft a scholarship essay outline about renewable energy.'
  );
  assert.equal(safePrompt.requiresApproval, false);

  const externalAction = detectExternalActionApprovalRequired(
    'Please submit my application automatically to the Global Youth STEM Fellowship.'
  );
  assert.equal(externalAction.requiresApproval, true);
  assert.match(externalAction.notice, /Action Agent/i);
});

test('evaluateSynthesisQuality computes calibrated scores, source grounding, and uncertainty flags', () => {
  const highQuality = evaluateSynthesisQuality({
    finalAnswer:
      'Renewable energy storage for rural schools depends on grid availability and climate. '.repeat(6) +
      'Exact regional installation costs vary and should be verified with local utilities.',
    subtasksCompleted: 3,
    subtasksTotal: 3,
    sourcesCount: 4,
    disagreementsCount: 1,
    hadFallback: false,
  });
  assert.equal(highQuality.label, 'Verified & Comprehensive');
  assert.ok(highQuality.score >= 86);
  assert.equal(highQuality.uncertaintyFlagged, true);
  assert.equal(highQuality.disagreementsFound, 1);

  const partial = evaluateSynthesisQuality({
    finalAnswer: 'Short note.',
    subtasksCompleted: 1,
    subtasksTotal: 3,
    sourcesCount: 0,
    disagreementsCount: 0,
    hadFallback: true,
  });
  assert.equal(partial.label, 'Partial (Review Recommended)');
  assert.ok(partial.score < 70);
});

test('estimateTokenCostUsd, buildOrchestrationCacheKey, age instructions, and getAgentById work reliably', () => {
  const cost = estimateTokenCostUsd('gemini-4-hydrogen', 1000, 1000);
  assert.ok(cost > 0 && cost < 0.01);

  const k1 = buildOrchestrationCacheKey({
    mode: 'research',
    learningLevel: 'intermediate',
    ageTier: 'adult_18_plus',
    prompt: '  Research   Renewable Energy ',
    hasDocument: false,
    hasImage: false,
  });
  const k2 = buildOrchestrationCacheKey({
    mode: 'research',
    learningLevel: 'intermediate',
    ageTier: 'adult_18_plus',
    prompt: 'research renewable energy',
    hasDocument: false,
    hasImage: false,
  });
  assert.equal(k1, k2);

  assert.match(buildAgeAppropriateInstruction('minor_under_13', 11), /under 13/i);
  assert.match(buildAgeAppropriateInstruction('minor_13_to_17', 16), /age 16/i);
  assert.equal(getAgentById('math_ai').name, 'Mathematics AI');
  assert.equal(getAgentById('nonexistent_agent').id, 'research_analyst');
});
