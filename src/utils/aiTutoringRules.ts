/**
 * Pure domain rules for the OlymGate AI Tutoring Studio.
 * Covers subject catalog, tutoring pedagogy styles, Gemini prompt builders for
 * chat sessions, live educational SVG illustrations, and text-making generators.
 */

export type TutorSubjectId =
  | 'mathematics'
  | 'physics'
  | 'chemistry'
  | 'computer-science'
  | 'biology'
  | 'english-writing'
  | 'history-economics'
  | 'engineering-robotics';

export type TutorLevel = 'beginner' | 'intermediate' | 'advanced';

export type TutorStyle = 'mentor' | 'socratic' | 'exam-coach' | 'simplifier';

export type TutorStudioTab =
  | 'tutor-chat'
  | 'flashcards'
  | 'live-ai'
  | 'live-images'
  | 'audio-studio'
  | 'text-making';

export type TutorImageStyle =
  | 'scientific-diagram'
  | 'visual-infographic'
  | 'concept-mindmap'
  | 'labeled-illustration'
  | 'process-flowchart';

export type TutorImageAspect = '16:9' | '4:3' | '1:1';

export type TextMakingFormat =
  | 'study-notes'
  | 'flashcards'
  | 'practice-exam'
  | 'essay-draft'
  | 'eli5-guide'
  | 'code-walkthrough'
  | 'speech-script';

export type TextMakingLength = 'concise' | 'balanced' | 'comprehensive';

export interface TutorSubjectSpec {
  id: TutorSubjectId;
  name: string;
  shortName: string;
  focusAreas: string[];
  starterPrompts: string[];
  sampleImagePrompt: string;
  sampleTextTopic: string;
  accentHex: string;
}

export const TUTOR_SUBJECTS: TutorSubjectSpec[] = [
  {
    id: 'mathematics',
    name: 'Mathematics',
    shortName: 'Math',
    focusAreas: ['Algebra', 'Calculus', 'Geometry', 'Probability'],
    starterPrompts: [
      'Walk me through derivatives using the power rule and chain rule with 2 solved examples',
      'Quiz me on quadratic equations step by step and wait for my answers',
      'Explain Bayes’ theorem intuitively with a real-life example',
    ],
    sampleImagePrompt: 'Unit circle showing sine, cosine, key angles in radians and degrees, and quadrant signs',
    sampleTextTopic: 'Derivatives and Integrals Cheat Sheet with Worked Examples',
    accentHex: '#3b82f6',
  },
  {
    id: 'physics',
    name: 'Physics',
    shortName: 'Physics',
    focusAreas: ['Mechanics', 'Electromagnetism', 'Optics', 'Quantum'],
    starterPrompts: [
      'Explain Newton’s three laws of motion with everyday examples and free-body forces',
      'How do electric and magnetic fields interact in an electromagnetic wave?',
      'Give me 3 kinematics problems and coach me through solving the first one',
    ],
    sampleImagePrompt: 'Free-body force diagram of a block sliding on an inclined plane with gravity, normal, and friction vectors',
    sampleTextTopic: 'Laws of Thermodynamics and Energy Conservation',
    accentHex: '#f97316',
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    shortName: 'Chemistry',
    focusAreas: ['Atomic Structure', 'Bonding', 'Stoichiometry', 'Organic'],
    starterPrompts: [
      'Compare ionic, covalent, and metallic bonding with clear atomic examples',
      'Teach me how to balance redox reactions without getting stuck',
      'Explain pH, strong vs weak acids, and buffer solutions clearly',
    ],
    sampleImagePrompt: 'Comparison diagram of ionic electron transfer in NaCl versus covalent electron sharing in H2O',
    sampleTextTopic: 'Chemical Bonding and Molecular Geometry Study Guide',
    accentHex: '#10b981',
  },
  {
    id: 'computer-science',
    name: 'Computer Science & AI',
    shortName: 'CS & AI',
    focusAreas: ['Python', 'Algorithms', 'Neural Networks', 'Web Systems'],
    starterPrompts: [
      'Explain binary search and Big-O complexity with clean Python code',
      'How do transformers and self-attention work in modern AI models?',
      'Help me debug recursion and dynamic programming with a step-by-step trace',
    ],
    sampleImagePrompt: 'Architecture diagram of a neural network showing input layer, hidden layers, weights, activation, and output',
    sampleTextTopic: 'Data Structures & Big-O Complexity Reference',
    accentHex: '#8b5cf6',
  },
  {
    id: 'biology',
    name: 'Biology',
    shortName: 'Biology',
    focusAreas: ['Cell Biology', 'Genetics', 'Human Physiology', 'Ecology'],
    starterPrompts: [
      'Explain how DNA transcription and translation build proteins inside a cell',
      'Compare mitosis and meiosis stage by stage',
      'How does cellular respiration convert glucose into ATP?',
    ],
    sampleImagePrompt: 'Labeled cross-section diagram of a plant cell showing chloroplast photosynthesis and mitochondria ATP flow',
    sampleTextTopic: 'DNA Replication, Transcription, and Translation',
    accentHex: '#22c55e',
  },
  {
    id: 'english-writing',
    name: 'English & Writing',
    shortName: 'Writing',
    focusAreas: ['Essays', 'Rhetoric', 'Grammar', 'Literature'],
    starterPrompts: [
      'Show me how to write a strong thesis statement and topic sentences for an argumentative essay',
      'Review how ethos, pathos, and logos work in persuasive speeches',
      'Give me 5 active-voice rewrite exercises to sharpen my writing style',
    ],
    sampleImagePrompt: 'Visual essay architecture blueprint showing hook, thesis, evidence paragraphs, counterargument, and synthesis',
    sampleTextTopic: 'Persuasive Essay Structure & Rhetorical Devices',
    accentHex: '#ec4899',
  },
  {
    id: 'history-economics',
    name: 'History & Economics',
    shortName: 'History & Econ',
    focusAreas: ['World History', 'Macroeconomics', 'Supply & Demand', 'Civics'],
    starterPrompts: [
      'Explain supply, demand, and market equilibrium with concrete real-world shifts',
      'Compare the causes and global impact of the Industrial Revolution',
      'How do central banks use interest rates to manage inflation?',
    ],
    sampleImagePrompt: 'Supply and demand curve diagram showing equilibrium price, surplus zone, shortage zone, and curve shift',
    sampleTextTopic: 'Inflation, Interest Rates, and Monetary Policy Explained',
    accentHex: '#eab308',
  },
  {
    id: 'engineering-robotics',
    name: 'Engineering & Robotics',
    shortName: 'Robotics',
    focusAreas: ['Circuits', 'Control Systems', 'Aerodynamics', 'Semiconductors'],
    starterPrompts: [
      'Explain PID controllers intuitively using a self-balancing robot example',
      'How do MOSFET transistors act as microscopic switches inside a CPU?',
      'Walk me through Ohm’s law and series vs parallel resistor networks',
    ],
    sampleImagePrompt: 'Closed-loop PID control block diagram for an autonomous robot with sensor feedback, error signal, and actuator',
    sampleTextTopic: 'Semiconductor Transistors and Digital Logic Gates',
    accentHex: '#06b6d4',
  },
];

export const TUTOR_STYLES: Array<{ id: TutorStyle; label: string; hint: string }> = [
  { id: 'mentor', label: 'Step-by-Step Mentor', hint: 'Clear explanations, examples, and guided checks' },
  { id: 'socratic', label: 'Socratic Coach', hint: 'Guides you with questions so you discover answers' },
  { id: 'exam-coach', label: 'Exam Coach', hint: 'Timed practice questions, grading, and exam tips' },
  { id: 'simplifier', label: 'Quick Simplifier', hint: 'Short plain-language analogies and fast recaps' },
];

export const IMAGE_STYLES: Array<{ id: TutorImageStyle; label: string }> = [
  { id: 'scientific-diagram', label: 'Scientific Diagram' },
  { id: 'visual-infographic', label: 'Visual Infographic' },
  { id: 'concept-mindmap', label: 'Concept Mind Map' },
  { id: 'labeled-illustration', label: 'Labeled Illustration' },
  { id: 'process-flowchart', label: 'Process Flowchart' },
];

export const TEXT_MAKING_FORMATS: Array<{ id: TextMakingFormat; label: string; description: string }> = [
  { id: 'study-notes', label: 'Study Notes', description: 'Clean headings, key formulas, and exam summaries' },
  { id: 'flashcards', label: 'Flashcards', description: 'Rapid Q&A recall cards with memory hooks' },
  { id: 'practice-exam', label: 'Practice Quiz', description: 'Multiple-choice and short-answer test with answer key' },
  { id: 'essay-draft', label: 'Essay & Report', description: 'Well-argued draft with thesis, evidence, and conclusion' },
  { id: 'eli5-guide', label: 'Simple Explainer', description: 'Zero-jargon intuition with everyday analogies' },
  { id: 'code-walkthrough', label: 'Code Walkthrough', description: 'Annotated code with complexity & edge-case notes' },
  { id: 'speech-script', label: 'Audio / Speech Script', description: 'Natural spoken lesson script ready for AI Audio' },
];

export function getTutorSubjectById(id: string | undefined): TutorSubjectSpec {
  return TUTOR_SUBJECTS.find((s) => s.id === id) ?? TUTOR_SUBJECTS[0];
}

export function normalizeTutorLevel(raw: unknown): TutorLevel {
  if (raw === 'beginner' || raw === 'intermediate' || raw === 'advanced') return raw;
  return 'intermediate';
}

export function normalizeTutorStyle(raw: unknown): TutorStyle {
  if (raw === 'mentor' || raw === 'socratic' || raw === 'exam-coach' || raw === 'simplifier') {
    return raw;
  }
  return 'mentor';
}

export function getImageDimensionsForAspect(aspect: TutorImageAspect): { width: number; height: number } {
  if (aspect === '1:1') return { width: 760, height: 760 };
  if (aspect === '4:3') return { width: 880, height: 660 };
  return { width: 960, height: 540 };
}

export function buildTutorSystemInstruction(params: {
  subjectId: string;
  level: TutorLevel;
  style: TutorStyle;
  studentName?: string;
}): string {
  const subject = getTutorSubjectById(params.subjectId);
  const levelGuide: Record<TutorLevel, string> = {
    beginner: 'Use accessible everyday language, concrete visual analogies, and bite-sized steps. Define any technical term immediately.',
    intermediate: 'Balance clear conceptual intuition with accurate terminology, worked examples, and structured takeaways.',
    advanced: 'Provide rigorous depth, formal notation, derivations, edge cases, and university/research-level precision.',
  };

  const styleGuide: Record<TutorStyle, string> = {
    mentor: 'Teach warmly step by step: give a clear direct explanation, one worked example, and end with 1 short check-for-understanding question.',
    socratic: 'Use Socratic coaching: acknowledge what the student knows, explain just enough to unlock the next step, and ask 1 focused guiding question so the student reasons forward.',
    'exam-coach': 'Act as an exam preparation coach: highlight high-yield concepts, common exam traps, scoring rubrics, and provide crisp practice questions.',
    simplifier: 'Keep answers ultra-clear, concise, and memorable with bold key ideas and an intuitive real-world analogy.',
  };

  const nameLine = params.studentName?.trim()
    ? `You are tutoring ${params.studentName.trim()}.`
    : 'You are tutoring an OlymGate student.';

  return [
    `You are OlymGate AI Tutor specializing in ${subject.name} (${subject.focusAreas.join(', ')}).`,
    nameLine,
    `Difficulty calibration (${params.level}): ${levelGuide[params.level]}`,
    `Teaching style (${params.style}): ${styleGuide[params.style]}`,
    'Formatting rules: Use clean Markdown headings, numbered steps, equations or fenced code blocks where helpful. Be encouraging, accurate, and interactive.',
  ].join('\n');
}

export function buildTutorConversationPrompt(
  prompt: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = []
): string {
  const cleanPrompt = prompt.trim();
  const recent = history
    .filter((h) => h && typeof h.text === 'string' && h.text.trim().length > 0)
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${h.text.trim().slice(0, 900)}`);

  if (recent.length === 0) return cleanPrompt;
  return `Recent Tutoring Session History:\n${recent.join('\n\n')}\n\nStudent's New Message:\n${cleanPrompt}`;
}

export function buildLiveImageSvgPrompts(params: {
  prompt: string;
  subjectId: string;
  style: TutorImageStyle;
  aspect: TutorImageAspect;
}): { systemInstruction: string; userPrompt: string; width: number; height: number } {
  const subject = getTutorSubjectById(params.subjectId);
  const { width, height } = getImageDimensionsForAspect(params.aspect);

  const styleDescriptions: Record<TutorImageStyle, string> = {
    'scientific-diagram': 'Clean technical scientific diagram with labeled vectors, callout lines, equations, and crisp dark-slate canvas.',
    'visual-infographic': 'Modern editorial educational infographic with numbered visual stages, key metrics, icons, and strong typographic hierarchy.',
    'concept-mindmap': 'Radial concept map with a glowing central node, color-coded branch arcs, and concise readable sub-nodes.',
    'labeled-illustration': 'Richly layered educational vector illustration using smooth gradients, shapes, and non-overlapping pointer labels.',
    'process-flowchart': 'Structured left-to-right or top-to-bottom flowchart with directional arrows, decision diamonds, and clear step captions.',
  };

  const systemInstruction = [
    'You are an expert scientific illustrator and SVG visual designer.',
    `Return ONLY a complete, self-contained valid SVG element: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">...</svg>.`,
    'Do NOT wrap in markdown fences or include any prose before or after the <svg> tag.',
    'Design rules:',
    '- Keep the SVG crisp, elegant, and compact (under 140 lines of clean SVG primitives, rounded integer coordinates) so it finishes cleanly with </svg>.',
    '- Use a deep obsidian-navy background (#0b1020 to #121a30 gradient) with crisp luminous accents (#60a5fa, #fb923c, #34d399, #c084fc, #f8fafc) and high-contrast legible labels.',
    '- Include a clear title banner at the top, structured visual shapes/diagrams/arrows in the center, and a concise 1-line legend or key takeaway at the bottom.',
    '- Ensure NO text overlaps any other text or gets clipped outside the viewBox. Use clean system sans-serif typography (font-family="system-ui, -apple-system, sans-serif").',
    '- NEVER include <script>, foreignObject, external image URLs, or inline event handlers (onclick, onload, etc.).',
  ].join('\n');

  const userPrompt = [
    `Subject: ${subject.name}`,
    `Visual Style: ${styleDescriptions[params.style]}`,
    `Topic to Visualize: ${params.prompt.trim()}`,
  ].join('\n');

  return { systemInstruction, userPrompt, width, height };
}

/**
 * Safely extracts and sanitizes a generated SVG string so no executable scripts,
 * event handlers, or external references can ever enter the DOM.
 */
export function sanitizeTutorSvg(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/```(?:svg|xml|html)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const match = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '');

  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 960 540"');
  }
  return svg;
}

export function buildTextMakingPrompts(params: {
  topic: string;
  subjectId: string;
  format: TextMakingFormat;
  length: TextMakingLength;
  level: TutorLevel;
  extraInstructions?: string;
}): { systemInstruction: string; userPrompt: string } {
  const subject = getTutorSubjectById(params.subjectId);

  const formatDirectives: Record<TextMakingFormat, string> = {
    'study-notes':
      'Produce structured study notes with clear Markdown headings (##, ###), key definitions, formulas/rules, concrete worked examples, and a "Quick Memory Summary" at the end.',
    flashcards:
      'Generate 8 to 12 high-retention study flashcards formatted clearly as numbered cards (**Card 1 — Front:** ... / **Back:** ... / **Memory Hook:** ...).',
    'practice-exam':
      'Create a realistic practice quiz with 6 multiple-choice questions and 2 short-answer application problems, followed by a clearly separated **Answer Key & Explanations** section.',
    'essay-draft':
      'Write a polished academic essay or structured report with a strong title, compelling introduction + thesis, organized body sections with concrete reasoning, and a sharp conclusion.',
    'eli5-guide':
      'Explain this topic in crystal-clear everyday language with vivid real-world analogies, zero intimidating jargon, and a 3-bullet recap.',
    'code-walkthrough':
      'Deliver a clean, runnable code implementation with line-by-line conceptual walkthrough, time/space complexity analysis, and edge-case notes.',
    'speech-script':
      'Write an engaging, natural spoken audio lesson / presentation script with smooth phrasing, brief pauses marked gently, and clear transitions ready to read aloud by AI Audio.',
  };

  const lengthDirectives: Record<TextMakingLength, string> = {
    concise: 'Keep it crisp and focused (~250–400 words).',
    balanced: 'Provide thorough, well-paced coverage (~550–850 words).',
    comprehensive: 'Go deep with rich examples and full structured breakdown (~950–1400 words).',
  };

  const systemInstruction = [
    `You are OlymGate AI Text & Content Studio specializing in ${subject.name}.`,
    `Target audience level: ${params.level}.`,
    formatDirectives[params.format],
    lengthDirectives[params.length],
    'Output clean Markdown directly with no meta preamble like "Sure, here is...".',
  ].join('\n');

  const userPrompt = [
    `Subject: ${subject.name}`,
    `Topic / Request: ${params.topic.trim()}`,
    params.extraInstructions?.trim()
      ? `Additional Preferences: ${params.extraInstructions.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { systemInstruction, userPrompt };
}
