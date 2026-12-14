export interface ModelComparisonResult {
  modelId: string;
  modelName: string;
  providerName: string;
  tier?: 'reasoning' | 'fast';
  text: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  cached: boolean;
  error?: string;
}

export interface ComparisonSummaryMetrics {
  fasterSide: 'left' | 'right' | 'tie' | 'none';
  latencyDeltaMs: number;
  leftWords: number;
  rightWords: number;
  wordDelta: number;
  leftTokens: number;
  rightTokens: number;
  lowerCostSide: 'left' | 'right' | 'tie' | 'none';
  costDeltaUsd: number;
  overlapPct: number;
  divergencePct: number;
}

export interface ContrastHighlightSummary {
  leftUniqueKeys: Set<string>;
  rightUniqueKeys: Set<string>;
  sharedBlockCount: number;
  leftUniqueCount: number;
  rightUniqueCount: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'can', 'will', 'all',
  'one', 'more', 'about', 'into', 'than', 'then', 'them', 'they', 'their',
  'what', 'when', 'where', 'which', 'while', 'also', 'such', 'each', 'other',
  'some', 'many', 'most', 'very', 'just', 'like', 'make', 'used', 'using',
  'both', 'between', 'over', 'after', 'before', 'because', 'through', 'during',
]);

const MODEL_LABEL_MAP: Record<string, string> = {
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
  'gpt-4o': 'OpenAI GPT-4o',
  'gpt-4o-mini': 'OpenAI GPT-4o Mini',
  'claude-3-5-sonnet-latest': 'Claude 3.5 Sonnet',
  'claude-3-5-haiku-latest': 'Claude 3.5 Haiku',
};

export function formatModelDisplayName(modelId: string): string {
  const trimmed = modelId.trim();
  if (!trimmed) return 'Unknown Model';
  return MODEL_LABEL_MAP[trimmed] ?? trimmed;
}

export function countWords(text: string): number {
  const cleaned = text.replace(/[`*_#>-]/g, ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function computeModelEstimatedCostUsd(
  promptTokens: number,
  responseTokens: number,
  inputCostPer1M: number,
  outputCostPer1M: number
): number {
  const safePrompt = Math.max(0, promptTokens);
  const safeResp = Math.max(0, responseTokens);
  const usd =
    (safePrompt / 1_000_000) * Math.max(0, inputCostPer1M) +
    (safeResp / 1_000_000) * Math.max(0, outputCostPer1M);
  return Number(usd.toFixed(6));
}

function extractMeaningfulWordSet(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

function jaccardRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function normalizeContrastBlockKey(rawText: string): string {
  return rawText
    .toLowerCase()
    .replace(/[*`_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTextUnits(markdown: string): string[] {
  const units: string[] = [];
  const lines = markdown.split('\n');
  let inCode = false;
  let paraBuffer: string[] = [];

  const flushPara = () => {
    if (paraBuffer.length > 0) {
      const joined = paraBuffer.join(' ').trim();
      if (joined) units.push(joined);
      paraBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      flushPara();
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (!trimmed || /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushPara();
      continue;
    }
    if (/^#{1,3}\s+/.test(trimmed)) {
      flushPara();
      continue;
    }
    if (trimmed.includes('|') && /^\|.*\|$/.test(trimmed)) {
      flushPara();
      continue;
    }
    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      flushPara();
      units.push(bulletMatch[1].trim());
      continue;
    }
    paraBuffer.push(trimmed);
  }
  flushPara();
  return units;
}

/**
 * Identifies paragraphs and list items that express distinct points introduced
 * primarily by one model compared against the opposite model's response.
 */
export function extractContrastHighlights(
  leftText: string,
  rightText: string,
  similarityThreshold = 0.22
): ContrastHighlightSummary {
  const leftUnits = extractTextUnits(leftText);
  const rightUnits = extractTextUnits(rightText);

  const leftSets = leftUnits.map((u) => ({
    key: normalizeContrastBlockKey(u),
    words: extractMeaningfulWordSet(u),
  }));
  const rightSets = rightUnits.map((u) => ({
    key: normalizeContrastBlockKey(u),
    words: extractMeaningfulWordSet(u),
  }));

  const leftUniqueKeys = new Set<string>();
  const rightUniqueKeys = new Set<string>();
  let sharedBlockCount = 0;

  for (const item of leftSets) {
    if (item.words.size < 3) continue;
    let maxSim = 0;
    for (const other of rightSets) {
      const sim = jaccardRatio(item.words, other.words);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim < similarityThreshold) {
      leftUniqueKeys.add(item.key);
    } else {
      sharedBlockCount++;
    }
  }

  for (const item of rightSets) {
    if (item.words.size < 3) continue;
    let maxSim = 0;
    for (const other of leftSets) {
      const sim = jaccardRatio(item.words, other.words);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim < similarityThreshold) {
      rightUniqueKeys.add(item.key);
    }
  }

  return {
    leftUniqueKeys,
    rightUniqueKeys,
    sharedBlockCount,
    leftUniqueCount: leftUniqueKeys.size,
    rightUniqueCount: rightUniqueKeys.size,
  };
}

export function computeComparisonMetrics(
  left: ModelComparisonResult,
  right: ModelComparisonResult
): ComparisonSummaryMetrics {
  const leftOk = !left.error && Boolean(left.text.trim());
  const rightOk = !right.error && Boolean(right.text.trim());

  const leftWords = leftOk ? countWords(left.text) : 0;
  const rightWords = rightOk ? countWords(right.text) : 0;
  const leftTokens = Math.max(0, left.promptTokens + left.responseTokens);
  const rightTokens = Math.max(0, right.promptTokens + right.responseTokens);

  let fasterSide: ComparisonSummaryMetrics['fasterSide'] = 'none';
  let latencyDeltaMs = 0;
  if (leftOk && rightOk) {
    latencyDeltaMs = Math.abs(left.latencyMs - right.latencyMs);
    if (latencyDeltaMs <= 75) {
      fasterSide = 'tie';
    } else {
      fasterSide = left.latencyMs < right.latencyMs ? 'left' : 'right';
    }
  } else if (leftOk) {
    fasterSide = 'left';
  } else if (rightOk) {
    fasterSide = 'right';
  }

  let lowerCostSide: ComparisonSummaryMetrics['lowerCostSide'] = 'none';
  let costDeltaUsd = 0;
  if (leftOk && rightOk) {
    costDeltaUsd = Number(Math.abs(left.estimatedCostUsd - right.estimatedCostUsd).toFixed(6));
    if (costDeltaUsd < 0.000005) {
      lowerCostSide = 'tie';
    } else {
      lowerCostSide = left.estimatedCostUsd < right.estimatedCostUsd ? 'left' : 'right';
    }
  }

  let overlapPct = 0;
  if (leftOk && rightOk) {
    const leftSet = extractMeaningfulWordSet(left.text);
    const rightSet = extractMeaningfulWordSet(right.text);
    overlapPct = Math.round(jaccardRatio(leftSet, rightSet) * 100);
  }

  return {
    fasterSide,
    latencyDeltaMs,
    leftWords,
    rightWords,
    wordDelta: Math.abs(leftWords - rightWords),
    leftTokens,
    rightTokens,
    lowerCostSide,
    costDeltaUsd,
    overlapPct,
    divergencePct: leftOk && rightOk ? Math.max(0, 100 - overlapPct) : 0,
  };
}

export function pickDefaultComparePair(availableModelIds: string[]): [string, string] {
  const unique = Array.from(new Set(availableModelIds.map((id) => id.trim()).filter(Boolean)));
  if (unique.length === 0) return ['', ''];
  if (unique.length === 1) return [unique[0], unique[0]];

  if (unique.includes('gemini-4-hydrogen') && unique.includes('gemini-3.1-flash-lite')) {
    return ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  }
  return [unique[0], unique[1]];
}
