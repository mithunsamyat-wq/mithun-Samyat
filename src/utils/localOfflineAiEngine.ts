/**
 * OMNARIS Local Offline AI Engine.
 *
 * Runs 100% on-device with ZERO network requests, ZERO API calls, and ZERO internet required.
 * Integrates:
 *  - Offline Local Maps & Geodesic Routing (`localOfflineMaps.ts`)
 *  - Verified Founder & OlymGate Knowledge Core (`founderKnowledgeArchive.ts`)
 *  - Deterministic Math, OCIL/OMIL, Quadratic Solver, Percentages & Unit Converter (`omnarisMathEngine.ts`)
 *  - Complete 118-Element Periodic Table & Engineering Materials (`universalElementsCatalog.ts`)
 *  - Offline Coding, Debugging, Algorithm Complexity & STEM Formula Solver
 *  - On-Device Extractive Summarizer & Offline Study Flashcard Generator
 *  - Local Notes & Saved Flashcards Recall
 */

import {
  FOUNDER_PRIMARY_NAME,
  FOUNDER_SECOND_NAME,
  resolveFounderQuery,
  type FounderTopicKind,
} from './founderKnowledgeArchive';
import {
  LOCAL_MAP_PLACES,
  parseMapQueryIntent,
  searchLocalPlaces,
  type LocalMapPlace,
  type LocalMapVisualSpec,
} from './localOfflineMaps';
import { evaluateExactMathPrompt, trySolveVerifiedPrompt } from './omnarisMathEngine';
import { trySolveOmnarisV2Math } from './omnarisV2Math';
import {
  ALL_UNIVERSAL_MATERIALS,
  searchUniversalMaterials,
  type UniversalLabMaterial,
} from './universalElementsCatalog';
import type { ReadyDocumentSpec, SavedContact } from './olymgateAiConfig';
import { detectAppActionIntent, type AppActionSpec } from './omnarisAppActions';
import {
  analyzeOfflineAttachment,
  formatKnowledgeAnswer,
  matchOfflineKnowledge,
  resolveOfflineFollowUp,
  tryOfflineComparison,
} from './localOfflineKnowledge';
import {
  tryGenerateOfflineCode,
  tryGenerateOfflineDocument,
  tryGenerateOfflineVisual,
  tryGenerateOfflineWebApp,
} from './localOfflineCreators';
import {
  runDeterministicComputeKernel,
  type ComputeTraceSummary,
} from './omnarisComputeArchitecture';

export interface LocalOfflineAiInput {
  prompt: string;
  aiName?: string;
  userName?: string;
  customPins?: LocalMapPlace[];
  savedContacts?: SavedContact[];
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  localNotesSnippets?: string[];
  attachmentName?: string;
  attachmentText?: string;
  now?: Date;
}

export type LocalOfflineCategory =
  | 'local-maps'
  | 'founder'
  | 'math-science'
  | 'chemistry'
  | 'coding-debug'
  | 'study-tools'
  | 'local-memory'
  | 'time-utility'
  | 'knowledge'
  | 'web-creation'
  | 'document'
  | 'visual'
  | 'app-action'
  | 'conversation';

export interface LocalOfflineAiResponse {
  answer: string;
  category: LocalOfflineCategory;
  modelLabel: string;
  localMapSpec: LocalMapVisualSpec | null;
  documentSpec?: ReadyDocumentSpec | null;
  webHtml?: string | null;
  webTitle?: string | null;
  imageSvg?: string | null;
  imageTitle?: string | null;
  appAction?: AppActionSpec | null;
  computeTrace?: ComputeTraceSummary | null;
  suggestions: string[];
}

const LOCAL_MODEL_LABEL = 'OMNARIS Local · Offline';

// ---------------------------------------------------------------------------
// 1. Quadratic, Percentage, Unit Conversion & STEM Solvers
// ---------------------------------------------------------------------------

function formatNum(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return Number(n.toFixed(4)).toString();
}

function trySolveQuadratic(prompt: string): string | null {
  // Supports e.g.: "x^2 - 5x + 6 = 0", "2x^2 + 3x - 2 = 0", "x² - 9 = 0", "solve x^2 + 4x + 4 = 0"
  const normalized = prompt
    .replace(/²/g, '^2')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');

  const match = normalized.match(
    /([+-]?\d*(?:\.\d+)?)x\^2(?:([+-]\d*(?:\.\d+)?)x)?([+-]\d+(?:\.\d+)?)?=0/i
  );
  if (!match) return null;

  const parseCoeff = (raw: string | undefined, defaultIfSign: number): number => {
    if (!raw || raw === '+') return defaultIfSign;
    if (raw === '-') return -defaultIfSign;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  };

  const a = parseCoeff(match[1], 1);
  const b = match[2] !== undefined ? parseCoeff(match[2], 1) : 0;
  const c = match[3] !== undefined ? Number(match[3]) : 0;
  if (a === 0 || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return null;
  }

  const d = b * b - 4 * a * c;
  const lines: string[] = [
    `### Quadratic Equation Solution (Offline Math Core)`,
    `Equation: **${formatNum(a)}x² ${b >= 0 ? '+' : '−'} ${formatNum(Math.abs(b))}x ${c >= 0 ? '+' : '−'} ${formatNum(Math.abs(c))} = 0**`,
    `- Coefficients: \`a = ${formatNum(a)}\`, \`b = ${formatNum(b)}\`, \`c = ${formatNum(c)}\``,
    `- Discriminant: \`Δ = b² − 4ac = ${formatNum(d)}\``,
  ];

  if (d > 0) {
    const sqrtD = Math.sqrt(d);
    const x1 = (-b + sqrtD) / (2 * a);
    const x2 = (-b - sqrtD) / (2 * a);
    lines.push(`- **Two real roots**: \`x₁ = ${formatNum(x1)}\` and \`x₂ = ${formatNum(x2)}\``);
  } else if (Math.abs(d) < 1e-12) {
    const x = -b / (2 * a);
    lines.push(`- **One repeated real root**: \`x = ${formatNum(x)}\``);
  } else {
    const real = -b / (2 * a);
    const imag = Math.sqrt(-d) / (2 * a);
    lines.push(
      `- **Complex conjugate roots**: \`x = ${formatNum(real)} ± ${formatNum(Math.abs(imag))}i\``
    );
  }

  return lines.join('\n');
}

function trySolvePercentage(prompt: string): string | null {
  const m = prompt.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const pct = Number(m[1]);
  const base = Number(m[2]);
  if (!Number.isFinite(pct) || !Number.isFinite(base)) return null;
  const result = (pct / 100) * base;
  return `**${formatNum(pct)}% of ${formatNum(base)} = ${formatNum(result)}**\n- Formula: \`(${formatNum(pct)} / 100) × ${formatNum(base)} = ${formatNum(result)}\``;
}

function tryConvertUnits(prompt: string): string | null {
  const m = prompt.match(
    /(-?\d+(?:\.\d+)?)\s*°?\s*(celsius|fahrenheit|kelvin|km\/h|kph|m\/s|mps|mph|km|kilometers?|mi|miles?|meters?|m|feet|ft|cm|inches?|in|kg|kilograms?|lb|lbs|pounds?|g|grams?|gb|mb|kb|tb)\b(?:\s+(?:to|in|into|=)\s+°?(celsius|fahrenheit|kelvin|km\/h|kph|m\/s|mps|mph|km|kilometers?|mi|miles?|meters?|m|feet|ft|cm|inches?|in|kg|kilograms?|lb|lbs|pounds?|g|grams?|gb|mb|kb|tb|[cfk])\b)?/i
  );

  // Also support shorthand like "100 C to F" or "32 F to C"
  const tempShort = prompt.match(
    /(-?\d+(?:\.\d+)?)\s*°?\s*([cfk])\s+(?:to|in|into)\s+°?([cfk])\b/i
  );

  let val = 0;
  let fromUnit = '';
  let toUnit = '';

  if (tempShort) {
    val = Number(tempShort[1]);
    fromUnit = tempShort[2].toLowerCase();
    toUnit = tempShort[3].toLowerCase();
  } else if (m && m[3]) {
    val = Number(m[1]);
    fromUnit = m[2].toLowerCase();
    toUnit = m[3].toLowerCase();
  } else {
    return null;
  }

  if (!Number.isFinite(val)) return null;

  const norm = (u: string): string => {
    if (['c', 'celsius'].includes(u)) return 'C';
    if (['f', 'fahrenheit'].includes(u)) return 'F';
    if (['k', 'kelvin'].includes(u)) return 'K';
    if (['km', 'kilometer', 'kilometers'].includes(u)) return 'km';
    if (['mi', 'mile', 'miles'].includes(u)) return 'mi';
    if (['m', 'meter', 'meters'].includes(u)) return 'm';
    if (['ft', 'feet'].includes(u)) return 'ft';
    if (['cm'].includes(u)) return 'cm';
    if (['in', 'inch', 'inches'].includes(u)) return 'in';
    if (['kg', 'kilogram', 'kilograms'].includes(u)) return 'kg';
    if (['lb', 'lbs', 'pound', 'pounds'].includes(u)) return 'lb';
    if (['g', 'gram', 'grams'].includes(u)) return 'g';
    if (['km/h', 'kph'].includes(u)) return 'km/h';
    if (['m/s', 'mps'].includes(u)) return 'm/s';
    if (['mph'].includes(u)) return 'mph';
    if (['tb', 'gb', 'mb', 'kb'].includes(u)) return u.toUpperCase();
    return u;
  };

  const f = norm(fromUnit);
  const t = norm(toUnit);
  if (f === t) return `**${formatNum(val)} ${f} = ${formatNum(val)} ${t}**`;

  // Temperature
  if (['C', 'F', 'K'].includes(f) && ['C', 'F', 'K'].includes(t)) {
    const celsius = f === 'C' ? val : f === 'F' ? ((val - 32) * 5) / 9 : val - 273.15;
    const out = t === 'C' ? celsius : t === 'F' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    const sym = (u: string) => (u === 'K' ? 'K' : `°${u}`);
    return `### Unit Conversion (Offline)\n- **${formatNum(val)} ${sym(f)} = ${formatNum(out)} ${sym(t)}**`;
  }

  // Length (meters base)
  const lengthToM: Record<string, number> = {
    km: 1000,
    m: 1,
    cm: 0.01,
    mi: 1609.344,
    ft: 0.3048,
    in: 0.0254,
  };
  if (lengthToM[f] && lengthToM[t]) {
    const out = (val * lengthToM[f]) / lengthToM[t];
    return `### Unit Conversion (Offline)\n- **${formatNum(val)} ${f} = ${formatNum(out)} ${t}**`;
  }

  // Mass (grams base)
  const massToG: Record<string, number> = {
    kg: 1000,
    g: 1,
    lb: 453.59237,
  };
  if (massToG[f] && massToG[t]) {
    const out = (val * massToG[f]) / massToG[t];
    return `### Unit Conversion (Offline)\n- **${formatNum(val)} ${f} = ${formatNum(out)} ${t}**`;
  }

  // Speed (m/s base)
  const speedToMs: Record<string, number> = {
    'm/s': 1,
    'km/h': 1 / 3.6,
    mph: 0.44704,
  };
  if (speedToMs[f] && speedToMs[t]) {
    const out = (val * speedToMs[f]) / speedToMs[t];
    return `### Unit Conversion (Offline)\n- **${formatNum(val)} ${f} = ${formatNum(out)} ${t}**`;
  }

  // Digital storage (KB base, binary 1024)
  const dataToKb: Record<string, number> = {
    KB: 1,
    MB: 1024,
    GB: 1024 * 1024,
    TB: 1024 * 1024 * 1024,
  };
  if (dataToKb[f] && dataToKb[t]) {
    const out = (val * dataToKb[f]) / dataToKb[t];
    return `### Unit Conversion (Offline)\n- **${formatNum(val)} ${f} = ${formatNum(out)} ${t}** (binary 1024 scale)`;
  }

  return null;
}

function trySolveStemFormulas(prompt: string): string | null {
  const lower = prompt.toLowerCase();
  if (/\bohm'?s\s+law\b|\bv\s*=\s*i\s*\*?\s*r\b/.test(lower)) {
    return [
      '### Ohm’s Law (Offline Physics Reference)',
      '- **Formula**: `V = I × R` (Voltage in Volts = Current in Amps × Resistance in Ohms)',
      '- Rearrangements: `I = V / R` · `R = V / I` · Power `P = V × I = I²R = V²/R`',
    ].join('\n');
  }
  if (/\bnewton'?s\s+(second|2nd)\s+law\b|\bf\s*=\s*m\s*\*?\s*a\b/.test(lower)) {
    return [
      '### Newton’s Second Law (Offline Physics Reference)',
      '- **Formula**: `F = m × a` (Force in Newtons = mass in kg × acceleration in m/s²)',
      '- Momentum form: `F = dp/dt` where `p = m × v`.',
    ].join('\n');
  }
  if (/\bkinetic\s+energy\b/.test(lower)) {
    return [
      '### Kinetic Energy (Offline Physics Reference)',
      '- **Formula**: `KE = ½ m v²` (Joules = 0.5 × mass in kg × velocity² in m²/s²)',
      '- Work-Energy Theorem: `W_net = ΔKE = KE_final − KE_initial`.',
    ].join('\n');
  }
  if (/\bideal\s+gas\s+law\b|\bpv\s*=\s*nrt\b/.test(lower)) {
    return [
      '### Ideal Gas Law (Offline Chemistry/Physics Reference)',
      '- **Formula**: `PV = nRT`',
      '- `R = 8.314 J/(mol·K)` or `0.08206 L·atm/(mol·K)`.',
    ].join('\n');
  }
  if (/\bpythagorean\s+theorem\b|\ba\^2\s*\+\s*b\^2\s*=\s*c\^2\b/.test(lower)) {
    return [
      '### Pythagorean Theorem (Offline Geometry)',
      '- **Formula**: `a² + b² = c²` for a right triangle with hypotenuse `c`.',
      '- Distance in 2D: `d = √((x₂ − x₁)² + (y₂ − y₁)²)`.',
    ].join('\n');
  }
  return null;
}

// ---------------------------------------------------------------------------
// 2. Offline Chemistry & Periodic Table Lookup
// ---------------------------------------------------------------------------

function tryLookupChemistry(prompt: string): string | null {
  const lower = prompt.toLowerCase();
  const isChemContext =
    /\b(element|periodic\s+table|atomic\s+number|atomic\s+mass|melting\s+point|boiling\s+point|electronegativity|valence|chemistry|symbol\s+for)\b/.test(
      lower
    );

  // Match "element 79" or "atomic number 14"
  const numMatch = lower.match(/\b(?:element|atomic\s+number|z\s*=)\s*#?\s*(\d{1,3})\b/);
  let match: UniversalLabMaterial | undefined;

  if (numMatch) {
    const z = Number(numMatch[1]);
    match = ALL_UNIVERSAL_MATERIALS.find((m) => m.atomicNumber === z);
  } else if (isChemContext) {
    // Check if any element name appears in the prompt
    match = ALL_UNIVERSAL_MATERIALS.find((m) => {
      const nameEsc = m.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${nameEsc}\\b`, 'i').test(lower);
    });
    if (!match) {
      const symMatch = prompt.match(/\b([A-Z][a-z]?)\b/);
      if (symMatch) {
        match = ALL_UNIVERSAL_MATERIALS.find(
          (m) => m.symbol.toLowerCase() === symMatch[1].toLowerCase()
        );
      }
    }
  } else {
    // Allow direct "what is silicon" / "tell me about titanium" if it's clearly an element query
    const direct = lower.match(
      /^(?:what\s+is|tell\s+me\s+about|info\s+on|properties\s+of)\s+([a-z]{3,16})\??$/
    );
    if (direct) {
      const hits = searchUniversalMaterials(direct[1], 'elements');
      match = hits.find((h) => h.name.toLowerCase() === direct[1]);
    }
  }

  if (!match) return null;

  const meltC = Math.round((match.meltingPointK - 273.15) * 10) / 10;
  const boilC = Math.round((match.boilingPointK - 273.15) * 10) / 10;

  return [
    `### ${match.name} (${match.symbol}) — Offline Periodic Table`,
    match.atomicNumber !== null ? `- **Atomic Number (Z)**: \`${match.atomicNumber}\`` : `- **Type**: Engineered Material`,
    `- **Atomic / Molar Mass**: \`${match.atomicMass} g/mol\``,
    `- **Category**: \`${match.category}\` · **Valence Electrons**: \`${match.valenceElectrons}\``,
    `- **Melting Point**: \`${match.meltingPointK} K\` (\`${meltC} °C\`) · **Boiling Point**: \`${match.boilingPointK} K\` (\`${boilC} °C\`)`,
    `- **Density**: \`${match.densityGcm3} g/cm³\` · **Electronegativity**: \`${match.electronegativity || 'N/A'}\``,
    `- **Key Applications**: ${match.keyUse}`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// 3. Offline Founder & OlymGate Knowledge Formatter (non-repeating per topic)
// ---------------------------------------------------------------------------

function formatOfflineFounderReply(topic: FounderTopicKind, rawReply: string, prompt: string): string {
  const lower = prompt.toLowerCase();
  if (topic === 'identity_omnaris' || topic === 'identity_olymgate') {
    if (/\bsecond\s+name|other\s+name|alias\b/.test(lower)) {
      return `**${FOUNDER_PRIMARY_NAME}** is the founder of OlymGate and OMNARIS, and his second / brand name is **${FOUNDER_SECOND_NAME}**.`;
    }
    return rawReply;
  }
  if (topic === 'founder_biography') {
    return [
      `### About ${FOUNDER_PRIMARY_NAME} (${FOUNDER_SECOND_NAME})`,
      `- **Founder**: ${FOUNDER_PRIMARY_NAME} (second / brand name: **${FOUNDER_SECOND_NAME}**).`,
      `- **Built**: Conceptualised **OlymGate** (student & creator AI ecosystem MVP) and **OMNARIS** (AI intelligence & reasoning workspace, now including this 100% offline Local AI & Local Maps engine).`,
      `- **Research Interests**: Mathematics, physics, chemistry, AI orchestration, Fluid Data Architecture, OMIL, and exploratory hardware concepts (clearly separated from verified breakthroughs).`,
    ].join('\n');
  }
  return rawReply;
}

// ---------------------------------------------------------------------------
// 4. Offline Coding, Debugging & CS Advisor
// ---------------------------------------------------------------------------

function tryCodingDebugAdvisor(prompt: string): string | null {
  const lower = prompt.toLowerCase();

  if (/\bcannot\s+read\s+properties\s+of\s+(undefined|null)\b|\btypeerror\b/.test(lower)) {
    return [
      '### Debugging `TypeError: Cannot read properties of undefined/null` (Offline)',
      '1. **Root cause**: You accessed a nested property (e.g., `user.profile.uid`) before the parent object was initialized or loaded.',
      '2. **Quick fix**: Use optional chaining (`user?.profile?.uid ?? ""`) and guard arrays with `Array.isArray(list) ? list : []`.',
      '3. **State safety**: In React `useMemo` / `useEffect`, verify data exists before destructuring and check API/cache response shapes before setting state.',
    ].join('\n');
  }

  if (/\b(503|502|504|429|timeout|service\s+unavailable|overload)\b/.test(lower)) {
    return [
      '### Debugging HTTP 503 / 429 / Upstream Overload (Offline)',
      '- **503 Service Unavailable**: Upstream server is temporarily overloaded or restarting. Implement exponential backoff, multi-lane fallback, and partial-stream recovery.',
      '- **429 Too Many Requests**: Rate limit hit. Throttle requests, cache repeatable queries locally, or switch to **OMNARIS Local** mode for instant zero-network tools.',
    ].join('\n');
  }

  if (/\bcors\b/.test(lower)) {
    return [
      '### Fixing CORS Errors (Offline)',
      '- Browser blocks cross-origin requests missing `Access-Control-Allow-Origin`.',
      '- **Best fix**: Proxy third-party API calls through your own Express backend route (`/api/*`) so the browser stays same-origin and API keys remain private.',
    ].join('\n');
  }

  if (/\bbig[\s-]?o\b|\btime\s+complexity\b|\bsorting\b|\bbinary\s+search\b/.test(lower)) {
    return [
      '### Algorithms & Big-O Quick Reference (Offline CS Core)',
      '- **Binary Search**: `O(log n)` time, `O(1)` space (requires sorted array).',
      '- **Merge Sort / Timsort**: `O(n log n)` worst-case time, `O(n)` space, stable.',
      '- **Quick Sort**: `O(n log n)` average, `O(n²)` worst-case, `O(log n)` stack space.',
      '- **Hash Map lookup/insert**: `O(1)` average, `O(n)` worst-case.',
      '- **BFS / DFS on Graph (V, E)**: `O(V + E)` time.',
    ].join('\n');
  }

  if (/\b(react\s+hook|useeffect|usememo|usestate|infinite\s+loop)\b/.test(lower)) {
    return [
      '### React Hooks & Re-render Debugging (Offline)',
      '- **Infinite loop in `useEffect`**: Never put a newly recreated object/array/function in the dependency array without `useMemo`/`useCallback`, and avoid unconditionally calling `setState` inside an effect that depends on that same state.',
      '- **Stale closures**: Use functional updates `setItems(prev => [...prev, next])` inside async handlers and timers.',
    ].join('\n');
  }

  return null;
}

// ---------------------------------------------------------------------------
// 5. Offline Study Tools: Summarizer, Flashcards & Checklist Generator
// ---------------------------------------------------------------------------

function tryOfflineStudyTools(prompt: string): string | null {
  const lower = prompt.toLowerCase();

  // Summarize pasted notes
  const wantsSummary = /\b(summarize|summary|tldr|tl;dr|key\s+points|bullet\s+points)\b/.test(lower);
  const wantsFlashcards = /\b(flashcard|flashcards|quiz\s+me|study\s+cards|revision\s+cards)\b/.test(lower);

  if (!wantsSummary && !wantsFlashcards) return null;

  // Strip command prefix to get source text
  const stripped = prompt
    .replace(
      /^(?:please\s+)?(?:summarize|give\s+me\s+a\s+summary\s+of|make\s+flashcards\s+(?:from|for|about)|create\s+flashcards\s+(?:from|for|about)|generate\s+flashcards\s+(?:from|for|about)|key\s+points\s+(?:of|from))\s*:?\s*/i,
      ''
    )
    .trim();

  const sentences = stripped
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  if (wantsFlashcards) {
    if (sentences.length >= 2) {
      const cards = sentences.slice(0, 5).map((s, idx) => {
        const words = s.split(/\s+/);
        const pivot = Math.max(2, Math.min(6, Math.floor(words.length / 3)));
        const topicHint = words.slice(0, pivot).join(' ').replace(/[,:;]$/, '');
        return `${idx + 1}. **Q**: Explain the concept starting with *"${topicHint}..."*?\n   **A**: ${s}`;
      });
      return [
        '### Offline Study Flashcards (Generated On-Device)',
        ...cards,
        '',
        '*Tip: Paste longer notes to extract up to 5 instant offline revision cards.*',
      ].join('\n');
    }

    const topic = stripped || 'your study topic';
    return [
      `### Offline Study Flashcard Template — ${topic}`,
      `1. **Q**: What is the core definition and purpose of **${topic}**?\n   **A**: Write a 1-sentence plain-English definition in your own words.`,
      `2. **Q**: What are the 3 key components or rules of **${topic}**?\n   **A**: List each component and how they interact.`,
      `3. **Q**: Give one real-world example or edge case for **${topic}**.\n   **A**: Note where it succeeds and where it breaks.`,
      '',
      '*Paste a paragraph of your notes right after `"make flashcards from:"` and I will automatically turn your exact sentences into offline Q&A cards!*',
    ].join('\n');
  }

  if (wantsSummary && sentences.length >= 2) {
    const top = sentences.slice(0, 4);
    const wordCount = stripped.split(/\s+/).filter(Boolean).length;
    return [
      `### Offline Extractive Summary (${wordCount} words → ${top.length} key points)`,
      ...top.map((s) => `- ${s}`),
    ].join('\n');
  }

  return null;
}

// ---------------------------------------------------------------------------
// 6. Local Notes & Saved Flashcards Recall
// ---------------------------------------------------------------------------

function tryRecallLocalNotes(prompt: string, snippets: string[] = []): string | null {
  if (snippets.length === 0) return null;
  const lower = prompt.toLowerCase();
  const asksMemory = /\b(my\s+notes|saved\s+notes|my\s+flashcards|saved\s+flashcards|offline\s+notes|search\s+notes|recall)\b/.test(
    lower
  );

  const keywords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['my', 'the', 'and', 'for', 'from', 'notes', 'saved', 'search', 'recall', 'show', 'find', 'flashcards'].includes(w));

  const matched =
    keywords.length > 0
      ? snippets.filter((s) => keywords.some((k) => s.toLowerCase().includes(k)))
      : asksMemory
        ? snippets
        : [];

  if (!asksMemory && matched.length === 0) return null;
  if (matched.length === 0) {
    return [
      '### Local Device Notes Recall',
      `I checked your **${snippets.length}** locally cached items on this device, and none matched those exact keywords.`,
      ...snippets.slice(0, 4).map((s) => `- ${s}`),
    ].join('\n');
  }

  return [
    `### Local Device Memory (${matched.length} match${matched.length === 1 ? '' : 'es'})`,
    ...matched.slice(0, 6).map((s) => `- ${s}`),
  ].join('\n');
}

// ---------------------------------------------------------------------------
// 7. Offline Local Maps Response Builder
// ---------------------------------------------------------------------------

function buildLocalMapsAnswer(
  prompt: string,
  customPins: LocalMapPlace[]
): { answer: string; visualSpec: LocalMapVisualSpec } | null {
  const intent = parseMapQueryIntent(prompt, customPins);
  if (!intent.isMapQuery || !intent.visualSpec) return null;

  if (intent.route) {
    const r = intent.route;
    const lines = [
      `### Offline Route: ${r.origin.name} → ${r.destination.name}`,
      `- **Straight-Line (Geodesic) Distance**: **${r.distanceKm} km** (${r.distanceMiles} mi)`,
      `- **Estimated Road Distance**: ~**${r.roadEstimateKm} km**`,
      `- **Compass Bearing**: **${r.bearingDeg}° (${r.compassDirection})**`,
      `- **Estimated Travel Times**:`,
      `  - Drive: **${r.travelTimes.drive}** · Train: **${r.travelTimes.train}**`,
      `  - Cycle: **${r.travelTimes.cycle}** · Walk: **${r.travelTimes.walk}**${
        r.travelTimes.flight ? ` · Flight: **${r.travelTimes.flight}**` : ''
      }`,
      `- **Coordinates**: ${r.origin.name} (\`${r.origin.lat.toFixed(4)}°, ${r.origin.lng.toFixed(4)}°\`) → ${r.destination.name} (\`${r.destination.lat.toFixed(4)}°, ${r.destination.lng.toFixed(4)}°\`)`,
      '',
      `*Computed 100% offline with Haversine geodesic math — interactive Local Map attached below.*`,
    ];
    return { answer: lines.join('\n'), visualSpec: intent.visualSpec };
  }

  if (intent.focusPlace) {
    const p = intent.focusPlace;
    const nearby = [...customPins, ...LOCAL_MAP_PLACES]
      .filter((other) => other.id !== p.id)
      .map((other) => ({
        place: other,
        km: Math.round(
          Math.hypot((other.lat - p.lat) * 111, (other.lng - p.lng) * 111 * Math.cos((p.lat * Math.PI) / 180))
        ),
      }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);

    const lines = [
      `### ${p.name} — Offline Local Map`,
      `- **Region**: ${p.region}, ${p.country} (\`${p.category}\`)`,
      `- **Coordinates**: \`${p.lat.toFixed(4)}° N, ${p.lng.toFixed(4)}° E\``,
      p.elevationM !== undefined ? `- **Elevation**: \`${p.elevationM} m\`` : null,
      p.populationLabel ? `- **Population**: \`${p.populationLabel}\`` : null,
      `- **Overview**: ${p.highlights}`,
      nearby.length > 0
        ? `- **Nearest Mapped Hubs**: ${nearby.map((n) => `${n.place.name} (~${n.km} km)`).join(', ')}`
        : null,
      '',
      `*Rendered 100% offline — tap **Expand Full Map** below to measure routes or drop custom offline pins.*`,
    ].filter(Boolean) as string[];

    return { answer: lines.join('\n'), visualSpec: intent.visualSpec };
  }

  // General offline map overview (e.g., "open offline map of Karnataka" or "local maps")
  const samplePlaces = searchLocalPlaces(intent.region === 'world' ? '' : intent.region, customPins).slice(0, 6);
  const lines = [
    `### Offline Local Map — ${intent.region.charAt(0).toUpperCase() + intent.region.slice(1)}`,
    `- **Mapped Offline Locations Available**: ${LOCAL_MAP_PLACES.length + customPins.length} bundled cities, campuses & custom pins (zero internet required).`,
    samplePlaces.length > 0
      ? `- **Key Places**: ${samplePlaces.map((p) => p.name).join(', ')}`
      : null,
    `- Try asking: *"Distance from Bengaluru to Mysuru"*, *"Route from Delhi to Mumbai"*, or tap **Expand Full Map** below to search places & save offline GPS pins.`,
  ].filter(Boolean) as string[];

  return { answer: lines.join('\n'), visualSpec: intent.visualSpec };
}

// ---------------------------------------------------------------------------
// 8. Main Entry Point: 100% Offline Local AI Router
// ---------------------------------------------------------------------------

export function runLocalOfflineAi(input: LocalOfflineAiInput): LocalOfflineAiResponse {
  const prompt = (input.prompt ?? '').trim();
  const aiName = input.aiName?.trim() || 'OMNARIS';
  const customPins = input.customPins ?? [];
  const now = input.now ?? new Date();

  if (!prompt) {
    return {
      answer: `${aiName} Local Mode is ready with zero internet. Ask for offline maps & routes, exact math, unit conversions, periodic table elements, code debugging, or study flashcards.`,
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: [
        'Route from Bengaluru to Mysuru',
        'Solve x^2 - 5x + 6 = 0',
        'Tell me about Silicon element',
      ],
    };
  }

  const lower = prompt.toLowerCase();
  const userName = input.userName?.trim() || '';

  // 0a) Attached File / Document Analysis (100% on-device)
  if (input.attachmentName && input.attachmentText && input.attachmentText.trim().length > 0) {
    const fileRes = analyzeOfflineAttachment(prompt, input.attachmentName, input.attachmentText);
    return {
      answer: fileRes.answer,
      category: 'study-tools',
      modelLabel: `${LOCAL_MODEL_LABEL} File`,
      localMapSpec: null,
      suggestions: fileRes.suggestions,
    };
  }

  // 0b) App Launch & Messaging Actions ("Open YouTube", "WhatsApp message Dad", etc.)
  const appAction = detectAppActionIntent(prompt, input.savedContacts ?? []);
  if (appAction) {
    return {
      answer: [
        `### Ready: ${appAction.summary}`,
        appAction.recipientLabel ? `- **Recipient**: ${appAction.recipientLabel}` : null,
        appAction.prefilledMessage ? `- **Prepared Message**: *"${appAction.prefilledMessage}"*` : null,
        `- Tap the action button below to launch **${appAction.appName}** directly.`,
      ]
        .filter(Boolean)
        .join('\n'),
      category: 'app-action',
      modelLabel: `${LOCAL_MODEL_LABEL} Actions`,
      localMapSpec: null,
      appAction,
      suggestions: ['Route from Bengaluru to Mysuru', 'Build a Pomodoro timer app'],
    };
  }

  // 0c) Multi-turn conversational follow-ups ("explain simpler", "give an example", "quiz me")
  const followUp = resolveOfflineFollowUp(prompt, input.history ?? []);
  if (followUp) {
    return {
      answer: followUp.answer,
      category: 'conversation',
      modelLabel: `${LOCAL_MODEL_LABEL} Context`,
      localMapSpec: null,
      suggestions: followUp.suggestions,
    };
  }

  // 1) Offline Local Maps & Geodesic Routing
  const mapsHit = buildLocalMapsAnswer(prompt, customPins);
  if (mapsHit) {
    return {
      answer: mapsHit.answer,
      category: 'local-maps',
      modelLabel: `${LOCAL_MODEL_LABEL} Maps`,
      localMapSpec: mapsHit.visualSpec,
      suggestions: [
        'Distance from Bengaluru to Mangaluru',
        'Open offline map of India',
        'Route from Mumbai to Tokyo',
      ],
    };
  }

  // 2) Compound / Exact Math + Quadratic + Percentage + Unit Conversions
  const mathParts: string[] = [];
  const quad = trySolveQuadratic(prompt);
  if (quad) mathParts.push(quad);

  const unitConv = tryConvertUnits(prompt);
  if (unitConv) mathParts.push(unitConv);

  const pct = trySolvePercentage(prompt);
  if (pct) mathParts.push(pct);

  if (mathParts.length > 0) {
    return {
      answer: mathParts.join('\n\n'),
      category: 'math-science',
      modelLabel: `${LOCAL_MODEL_LABEL} Math`,
      localMapSpec: null,
      suggestions: [
        'Sum 1 to 1000',
        'Convert 72 km/h to m/s',
        'What is 15% of 480?',
      ],
    };
  }

  // 2b) OMNARIS V2 Modular Math & Independent Verification (Calculus, Matrices, Systems, Polynomials, Stats)
  const v2Math = trySolveOmnarisV2Math(prompt);
  if (v2Math?.solved) {
    return {
      answer: v2Math.answerMarkdown,
      category: 'math-science',
      modelLabel: `${LOCAL_MODEL_LABEL} V2 Math`,
      localMapSpec: null,
      suggestions: [
        'Differentiate 3x^3 - 2x^2 + 5x',
        'Integrate x^2 + 2x from 0 to 3',
        'Determinant of [[4, 7], [2, 6]]',
      ],
    };
  }

  // 3) Verified OMNARIS Math Engine (BigInt arithmetic, Gauss series, factorial, primes, OCIL/OMIL, Founder)
  const verified = trySolveVerifiedPrompt(prompt);
  if (verified) {
    if (verified.kind === 'founder') {
      const founderMatch = resolveFounderQuery(prompt);
      const formatted = formatOfflineFounderReply(
        founderMatch?.topic ?? 'identity_omnaris',
        verified.reply ?? '',
        prompt
      );
      return {
        answer: formatted,
        category: 'founder',
        modelLabel: `${LOCAL_MODEL_LABEL} Core`,
        localMapSpec: null,
        suggestions: [
          'What is Fluid Data Architecture?',
          'Tell me about OlymGate vision',
          'Route from Bengaluru to Mysuru',
        ],
      };
    }

    if (verified.reply) {
      return {
        answer: verified.reply,
        category: 'math-science',
        modelLabel: `${LOCAL_MODEL_LABEL} Math`,
        localMapSpec: null,
        suggestions: [
          'Solve 2x^2 - 7x + 3 = 0',
          'Convert 100 C to F',
          'Is 997 prime?',
        ],
      };
    }

    if (verified.verificationContext) {
      const clean = verified.verificationContext.replace('[VERIFIED_COMPUTATION] ', '');
      return {
        answer: `### Offline Verified Computation\n- **Result**: \`${clean}\``,
        category: 'math-science',
        modelLabel: `${LOCAL_MODEL_LABEL} Math`,
        localMapSpec: null,
        suggestions: ['25! factorial', 'Convert 10 km to miles'],
      };
    }
  }

  // Try raw embedded math expression fallback (e.g., "calculate 45 * 19 + 12")
  const rawExprMatch = prompt.match(/(?:calculate|compute|what\s+is|eval(?:uate)?)\s+([0-9+\-*/^×÷().\s]{3,})/i);
  if (rawExprMatch) {
    const exact = evaluateExactMathPrompt(rawExprMatch[1].trim());
    if (exact) {
      return {
        answer: `**${exact.exactValue}**\n- Computed offline in \`${exact.durationMs.toFixed(2)} ms\``,
        category: 'math-science',
        modelLabel: `${LOCAL_MODEL_LABEL} Math`,
        localMapSpec: null,
        suggestions: ['Solve x^2 - 9 = 0', 'Convert 37 C to F'],
      };
    }
  }

  // 3b) OMNARIS Neuro-Symbolic Deterministic Compute Kernel (Physics, Trading/Finance, Base Conversions, Transfer Speed, Combinatorics)
  const kernelStart = Date.now();
  const computeKernelHit = runDeterministicComputeKernel(prompt);
  if (computeKernelHit) {
    const elapsedMs = Math.max(1, Date.now() - kernelStart);
    return {
      answer: computeKernelHit.verifiedMarkdown,
      category: 'math-science',
      modelLabel: 'OMNARIS Compute Kernel · Offline Verified',
      localMapSpec: null,
      computeTrace: {
        architecture: 'OMNARIS Neuro-Symbolic Compute',
        track: 'quantitative-compute',
        trackLabel: `${computeKernelHit.domain} Deterministic Kernel`,
        verifiedDeterministically: true,
        verificationPassed: true,
        totalDurationMs: elapsedMs,
        stages: [
          {
            id: 'kernel',
            label: 'Deterministic Compute Kernel',
            engine: 'deterministic-kernel',
            status: 'completed',
            detail: `${computeKernelHit.formulaUsed} · ${computeKernelHit.verificationCheck}`,
            durationMs: elapsedMs,
          },
        ],
      },
      suggestions: [
        'Convert 255 to binary',
        'Calculate kinetic energy for mass 4 kg and velocity 10 m/s',
        'Calculate risk-reward: entry 100, stop loss 95, target 115, account 10000, risk 2%',
      ],
    };
  }

  // 4) Interactive Web App Builder (`webHtml` live preview)
  const webHit = tryGenerateOfflineWebApp(prompt);
  if (webHit) {
    return {
      answer: webHit.answer,
      category: 'web-creation',
      modelLabel: `${LOCAL_MODEL_LABEL} Web`,
      localMapSpec: null,
      webHtml: webHit.webHtml,
      webTitle: webHit.webTitle,
      suggestions: webHit.suggestions,
    };
  }

  // 5) Downloadable Document Generator (`documentSpec` -> .doc & .md)
  const docHit = tryGenerateOfflineDocument(prompt);
  if (docHit) {
    return {
      answer: docHit.answer,
      category: 'document',
      modelLabel: `${LOCAL_MODEL_LABEL} Docs`,
      localMapSpec: null,
      documentSpec: docHit.documentSpec,
      suggestions: docHit.suggestions,
    };
  }

  // 6) Vector Diagram & Visual Generator (`imageSvg` -> PNG download)
  const visualHit = tryGenerateOfflineVisual(prompt);
  if (visualHit) {
    return {
      answer: visualHit.answer,
      category: 'visual',
      modelLabel: `${LOCAL_MODEL_LABEL} Visual`,
      localMapSpec: null,
      imageSvg: visualHit.imageSvg,
      imageTitle: visualHit.imageTitle,
      suggestions: visualHit.suggestions,
    };
  }

  // 7) Offline Periodic Table & Chemistry Catalog
  const chemHit = tryLookupChemistry(prompt);
  if (chemHit) {
    return {
      answer: chemHit,
      category: 'chemistry',
      modelLabel: `${LOCAL_MODEL_LABEL} Lab`,
      localMapSpec: null,
      suggestions: ['Element 79', 'Properties of Titanium', 'Atomic mass of Carbon'],
    };
  }

  // 8) Offline Coding Generator & Debugging Advisor
  const debugHit = tryCodingDebugAdvisor(prompt);
  if (debugHit) {
    return {
      answer: debugHit,
      category: 'coding-debug',
      modelLabel: `${LOCAL_MODEL_LABEL} Code`,
      localMapSpec: null,
      suggestions: ['Big-O time complexity', 'Fix CORS error', 'React useEffect infinite loop'],
    };
  }

  const codeGenHit = tryGenerateOfflineCode(prompt);
  if (codeGenHit) {
    return {
      answer: codeGenHit.answer,
      category: 'coding-debug',
      modelLabel: `${LOCAL_MODEL_LABEL} Code`,
      localMapSpec: null,
      suggestions: codeGenHit.suggestions,
    };
  }

  // 9) Offline Study Summarizer & Flashcards Generator
  const studyHit = tryOfflineStudyTools(prompt);
  if (studyHit) {
    return {
      answer: studyHit,
      category: 'study-tools',
      modelLabel: `${LOCAL_MODEL_LABEL} Study`,
      localMapSpec: null,
      suggestions: ['Route from Bengaluru to Mysuru', 'Tell me about Hydrogen element'],
    };
  }

  // 10) Local Notes & Flashcards Recall
  const memoryHit = tryRecallLocalNotes(prompt, input.localNotesSnippets);
  if (memoryHit) {
    return {
      answer: memoryHit,
      category: 'local-memory',
      modelLabel: `${LOCAL_MODEL_LABEL} Memory`,
      localMapSpec: null,
      suggestions: ['Open offline map of Karnataka', 'Make flashcards about photosynthesis'],
    };
  }

  // 11) Side-by-Side Comparison Engine ("Compare X vs Y")
  const compareHit = tryOfflineComparison(prompt);
  if (compareHit) {
    return {
      answer: compareHit.answer,
      category: 'knowledge',
      modelLabel: `${LOCAL_MODEL_LABEL} Reasoning`,
      localMapSpec: null,
      suggestions: compareHit.suggestions,
    };
  }

  // 12) Rich On-Device Encyclopedia (Physics, Bio, Chem, CS, AI, Trading, India, Study, Leadership)
  const knowledgeHit = matchOfflineKnowledge(prompt);
  if (knowledgeHit) {
    return {
      answer: formatKnowledgeAnswer(knowledgeHit, prompt),
      category: 'knowledge',
      modelLabel: `${LOCAL_MODEL_LABEL} ${knowledgeHit.domain}`,
      localMapSpec: null,
      suggestions: knowledgeHit.followUps,
    };
  }

  // 13) STEM Physics / Geometry Formulas (fallback for concise formula queries)
  const stemFormula = trySolveStemFormulas(prompt);
  if (stemFormula) {
    return {
      answer: stemFormula,
      category: 'math-science',
      modelLabel: `${LOCAL_MODEL_LABEL} STEM`,
      localMapSpec: null,
      suggestions: ['Tell me about Copper element', 'Solve x^2 - 5x + 6 = 0'],
    };
  }

  // 14) Device Local Time & Date
  if (/\b(what\s+time|current\s+time|today'?s\s+date|what\s+date|what\s+day\s+is\s+it)\b/.test(lower)) {
    const dateStr = now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      answer: `### Device Local Clock (Offline)\n- **Date**: ${dateStr}\n- **Time**: ${timeStr}`,
      category: 'time-utility',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: ['Open offline map of India', 'Solve x^2 - 5x + 6 = 0'],
    };
  }

  // 15) Natural Social Conversation (greetings, thanks, identity, motivation, jokes)
  if (/^(thanks|thank\s+you|thx|awesome|great|nice|cool|ok|okay|got\s+it|bye|goodbye|see\s+you)\b/.test(lower)) {
    const reply = /\b(bye|goodbye|see\s+you)\b/.test(lower)
      ? `See you soon${userName ? `, ${userName}` : ''}! **${aiName} Local** is always right here on your device whenever you need help—online or offline.`
      : `You’re welcome${userName ? `, ${userName}` : ''}! Ask me anything next—explanations, code, live web apps, downloadable docs, math, or offline maps.`;
    return {
      answer: reply,
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: ['Explain Newton’s laws of motion', 'Build a calculator web app', 'Route from Bengaluru to Mysuru'],
    };
  }

  if (/^(who\s+are\s+you|what\s+are\s+you|introduce\s+yourself|your\s+name)\b/.test(lower)) {
    return {
      answer: `I’m **${aiName}** running in **Local On-Device Mode**—your full-capability offline AI inside OlymGate. Even with zero internet, I can explain STEM & CS concepts, solve exact math & calculus, write code, build interactive web apps, draft downloadable documents, draw vector diagrams, and calculate offline map routes.`,
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: ['Explain machine learning', 'Build a Pomodoro timer app', 'Write a 7-day study plan'],
    };
  }

  if (/\b(joke|funny|riddle)\b/.test(lower)) {
    return {
      answer: [
        '### Quick Tech Joke',
        'Why do programmers prefer dark mode?',
        '',
        'Because **light attracts bugs**! 🐛',
      ].join('\n'),
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: ['Explain Newton’s laws of motion', 'Build a calculator web app'],
    };
  }

  if (/^(hi|hello|hey|namaste|good\s+(morning|afternoon|evening)|yo|sup|how\s+are\s+you|help|what\s+can\s+you\s+do)\b/.test(lower)) {
    return {
      answer: [
        `Hello${userName ? `, **${userName}**` : ''}! **${aiName} Local AI** is ready right on your device (zero internet needed).`,
        '',
        'Ask me naturally just like normal AI:',
        '- **Explain & Learn**: *"Explain Newton’s laws of motion"*, *"How does photosynthesis work?"*, *"Compare Python vs JavaScript"*',
        '- **Build & Create**: *"Build a calculator web app"*, *"Write a 7-day study plan"*, *"Draw a diagram of the Solar System"*',
        '- **Code & Math**: *"Write Python Fibonacci code"*, *"Differentiate 3x^3 - 2x^2 + 5x"*, *"Solve x^2 - 5x + 6 = 0"*',
        '- **Offline Local Maps & Periodic Table**: *"Route from Bengaluru to Mysuru"*, *"Tell me about Silicon"*',
      ].join('\n'),
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: [
        'Explain Newton’s laws of motion with clear real-world examples',
        'Build a calculator web app',
        'Route from Bengaluru to Mysuru',
      ],
    };
  }

  // 16) Smart First-Principles Offline Synthesis for ANY arbitrary topic (never a dead-end wall!)
  const isLiveRealtimeQuery =
    /\b(today'?s\s+news|latest\s+news|live\s+score|weather\s+now|current\s+stock\s+price|breaking\s+news|price\s+today)\b/.test(
      lower
    );

  const cleanTopic = prompt
    .replace(/^(?:please\s+)?(?:can\s+you\s+)?(?:explain|tell\s+me\s+about|what\s+is|what\s+are|how\s+does|how\s+to|why\s+is|describe|help\s+me\s+with)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim();
  const displayTopic = cleanTopic.length >= 2 ? cleanTopic : prompt;

  if (isLiveRealtimeQuery) {
    return {
      answer: [
        `### ${displayTopic}`,
        `Because your device is currently in **Offline Local Mode**, live real-time feeds (today’s breaking news, live weather, or minute-by-minute market prices) cannot be fetched until internet reconnects.`,
        '',
        '#### What I Can Help You Do Right Now Offline',
        `- **Analyze & Prepare**: Paste any headline, article, or notes here and I will summarize key points or build flashcards instantly.`,
        `- **Strategy & Models**: Ask about underlying fundamentals (e.g., *macroeconomics*, *stock risk management*, *Karnataka geography*, or *geopolitical leadership frameworks*).`,
        `- **Reconnect Anytime**: Once online, switch **Local** off in the top bar for live Google Search grounding.`,
      ].join('\n'),
      category: 'conversation',
      modelLabel: LOCAL_MODEL_LABEL,
      localMapSpec: null,
      suggestions: ['Explain stock market risk management', 'Open offline map of Karnataka', 'Write a 7-day study plan'],
    };
  }

  // General structured first-principles breakdown for any open-ended user query
  return {
    answer: [
      `### ${displayTopic}`,
      `Here is a structured on-device breakdown to help you think through **${displayTopic}** clearly:`,
      '',
      '#### 1. Core Definition & Goal',
      `- Clarify what **${displayTopic}** is trying to achieve, the main inputs/actors involved, and how success is measured.`,
      '',
      '#### 2. Step-by-Step Approach',
      `1. **Break it down**: Split *${displayTopic}* into 2–3 smaller sub-problems you can verify independently.`,
      `2. **Check fundamentals**: Identify the governing rules, constraints, or trade-offs (cost, speed, accuracy, or risk).`,
      `3. **Test on a concrete example**: Apply your idea to one small real-world case before scaling up.`,
      '',
      '#### 3. Instant Offline Actions You Can Ask Next',
      `- *"Write a detailed document on ${displayTopic}"* (generates downloadable \`.doc\` & \`.md\`)`,
      `- *"Draw a diagram of ${displayTopic}"* (generates exportable SVG/PNG flowchart)`,
      `- *"Make flashcards about ${displayTopic}"* or *"Build a web page for ${displayTopic}"*`,
    ].join('\n'),
    category: 'knowledge',
    modelLabel: `${LOCAL_MODEL_LABEL} Reasoning`,
    localMapSpec: null,
    suggestions: [
      `Write a guide document on ${displayTopic.slice(0, 36)}`,
      `Draw a diagram of ${displayTopic.slice(0, 36)}`,
      `Make flashcards about ${displayTopic.slice(0, 36)}`,
    ],
  };
}
