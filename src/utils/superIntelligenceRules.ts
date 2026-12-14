export interface GroundingSource {
  type: 'web' | 'maps';
  title: string;
  uri: string;
  snippet?: string;
}

export interface BinaryDocumentAttachment {
  name: string;
  mimeType: string;
  base64: string;
  sizeBytes?: number;
}

export const SUPPORTED_INLINE_DOCUMENT_MIMES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
};

const ALLOWED_BINARY_MIME_SET = new Set<string>(Object.values(SUPPORTED_INLINE_DOCUMENT_MIMES));

export const MAX_INLINE_DOCUMENT_BYTES = 12 * 1024 * 1024; // 12 MB safe limit

export function inferDocumentMimeType(filename: string, providedMime?: string): string | null {
  const cleanMime = (providedMime || '').split(';')[0].trim().toLowerCase();
  if (cleanMime && ALLOWED_BINARY_MIME_SET.has(cleanMime)) {
    return cleanMime;
  }
  const lower = (filename || '').trim().toLowerCase();
  for (const [ext, mime] of Object.entries(SUPPORTED_INLINE_DOCUMENT_MIMES)) {
    if (lower.endsWith(ext)) {
      return mime;
    }
  }
  return null;
}

export function isSupportedBinaryDocument(filename: string, providedMime?: string): boolean {
  return inferDocumentMimeType(filename, providedMime) !== null;
}

export function extractUrlsFromPrompt(prompt: string): string[] {
  if (!prompt || typeof prompt !== 'string') return [];
  const matches = prompt.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) ?? [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const trimmed = raw.replace(/[.,;!?)]+$/, '');
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      unique.push(trimmed);
    }
    if (unique.length >= 20) break;
  }
  return unique;
}

/**
 * Extracts deduplicated Web Search and Google Maps grounding sources
 * from Gemini GenerateContentResponse groundingChunks.
 */
export function extractGroundingCitations(groundingChunks: unknown): GroundingSource[] {
  if (!Array.isArray(groundingChunks)) return [];
  const results: GroundingSource[] = [];
  const seen = new Set<string>();

  for (const rawChunk of groundingChunks) {
    if (!rawChunk || typeof rawChunk !== 'object') continue;
    const chunk = rawChunk as {
      web?: { uri?: string; title?: string };
      maps?: {
        uri?: string;
        title?: string;
        placeAnswerSources?: {
          reviewSnippets?: Array<{ content?: string; text?: string; uri?: string }>;
        };
      };
    };

    if (chunk.web?.uri && /^https?:\/\//i.test(chunk.web.uri)) {
      const uri = chunk.web.uri.trim();
      if (!seen.has(uri)) {
        seen.add(uri);
        results.push({
          type: 'web',
          title: (chunk.web.title || uri).trim().slice(0, 140),
          uri,
        });
      }
    }

    if (chunk.maps?.uri && /^https?:\/\//i.test(chunk.maps.uri)) {
      const uri = chunk.maps.uri.trim();
      const firstReview = chunk.maps.placeAnswerSources?.reviewSnippets?.[0];
      const snippet = (firstReview?.content || firstReview?.text || '').trim().slice(0, 180) || undefined;
      if (!seen.has(uri)) {
        seen.add(uri);
        results.push({
          type: 'maps',
          title: (chunk.maps.title || 'Google Maps Place').trim().slice(0, 140),
          uri,
          snippet,
        });
      }
    }
  }

  return results.slice(0, 16);
}

/**
 * Computes exact cosine similarity in [-1, 1] between two numeric embedding vectors.
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) return 0;
  return Math.max(-1, Math.min(1, dot / denom));
}

export interface SemanticCandidate<T> {
  item: T;
  embedding: number[];
}

export interface RankedSemanticMatch<T> {
  item: T;
  score: number;
  matchPercent: number;
}

export function rankByEmbeddingSimilarity<T>(
  queryEmbedding: readonly number[],
  candidates: ReadonlyArray<SemanticCandidate<T>>,
  topK = 8
): Array<RankedSemanticMatch<T>> {
  return candidates
    .map((candidate) => {
      const score = cosineSimilarity(queryEmbedding, candidate.embedding);
      const matchPercent = Math.round(Math.max(0, Math.min(1, score)) * 100);
      return {
        item: candidate.item,
        score: Number(score.toFixed(4)),
        matchPercent,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, topK));
}

/**
 * Normalizes a Gemini Decisions API rubric score into [0, 100].
 */
export function normalizeDecisionScore(score: number, criteriaCount: number): number {
  if (!Number.isFinite(score) || criteriaCount < 2) return 0;
  const ratio = score / (criteriaCount - 1);
  return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
}

export interface DecisionPresetSpec {
  id: 'academic_evaluator' | 'startup_pitch_scorer' | 'code_review_gate' | 'study_clarity_check';
  label: string;
  description: string;
  placeholder: string;
}

export const DECISION_PRESETS: DecisionPresetSpec[] = [
  {
    id: 'academic_evaluator',
    label: 'Answer & Essay Grader',
    description: 'Calibrated yes/no accuracy gate, level classification, and 5-point rubric score',
    placeholder: 'Paste a student essay, homework solution, or research abstract to evaluate...',
  },
  {
    id: 'startup_pitch_scorer',
    label: 'Startup Idea Scorer',
    description: 'Evaluates market clarity, readiness stage, and venture execution potential',
    placeholder: 'Describe your startup concept, target customer, and revenue model...',
  },
  {
    id: 'code_review_gate',
    label: 'Code & Architecture Gate',
    description: 'Checks production readiness, defect category, and engineering quality score',
    placeholder: 'Paste a code snippet, API design, or architecture specification to audit...',
  },
  {
    id: 'study_clarity_check',
    label: 'Scholarship & Application Fit',
    description: 'Scores clarity, impact evidence, and readiness for submission',
    placeholder: 'Paste a scholarship statement of purpose, grant pitch, or internship cover letter...',
  },
];

export const LIVE_TRANSLATE_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'es', label: 'Spanish' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Mandarin Chinese' },
  { code: 'ar', label: 'Arabic' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'en', label: 'English' },
];
