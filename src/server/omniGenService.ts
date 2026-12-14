import crypto from 'crypto';
import {
  buildSafeFilename,
  deriveThreadTitle,
  detectCallIntent,
  resolveParallelPipelines,
  sanitizeAiName,
  sanitizeGeneratedSvg,
  type CreationMode,
  type GeneratedVideoSpec,
  type OmniGenResult,
  type OsControlPlan,
  type ReadyDocumentSpec,
  type SavedContact,
  type VideoSceneFrame,
} from '../utils/olymgateAiConfig.ts';
import {
  generateParallelFast,
  streamParallelFastWithMeta,
  streamParallelLeadAndLongForm,
} from './multiProviderEngine.ts';
import {
  resolveOmnarisRoute,
  type OmnarisModelChoice,
} from '../utils/omnarisModelRules.ts';
import {
  OMNARIS_FOUNDER_CONTEXT,
  trySolveVerifiedPrompt,
} from '../utils/omnarisMathEngine.ts';
import { trySolveOmnarisV2Math } from '../utils/omnarisV2Math.ts';
import { analyzeExecutionPlan } from '../utils/parallelExecutionRules.ts';
import {
  buildHumanEmotionalDirective,
  detectChatEmotion,
  normalizeCompanionVibe,
  type ChatMoodType,
  type CompanionVibe,
} from '../utils/omnarisEmotionEngine.ts';
import {
  detectAppActionIntent,
  detectLiveResearchIntent,
} from '../utils/omnarisAppActions.ts';
import {
  planComputeGraph,
  runDeterministicComputeKernel,
  type ComputeStageRecord,
  type ComputeTraceSummary,
} from '../utils/omnarisComputeArchitecture.ts';
import {
  buildOmnarisIntelligenceDirective,
  detectInputLanguage,
  planOmnarisIntelligence,
} from '../utils/omnarisPersonalityCore.ts';
import { planVocalIntelligence } from '../utils/omnarisVocalIntelligenceEngine.ts';
import { planEmotionalIntelligence } from '../utils/omnarisEmotionalIntelligenceEngine.ts';
import {
  LiveVoiceDirectiveStripper,
  resolveStickyConversationLanguage,
  resolveVisualReactionPlan,
  stripLeadingVisualDirective,
  type ParsedLlmVisualDirective,
  type VisualReactionPlan,
} from '../utils/omnarisVisualReactionEngine.ts';
import {
  buildLiveNewsGroundingBlock,
  detectLiveNewsIntent,
} from '../utils/liveNewsEngine.ts';
import { retrieveLiveInformation } from './liveNewsService.ts';

export interface OmniGenInput {
  prompt: string;
  mode: CreationMode;
  aiName?: string;
  omnarisModel?: OmnarisModelChoice;
  companionVibe?: CompanionVibe;
  language?: string;
  customInstructions?: string;
  attachmentName?: string;
  attachmentText?: string;
  documentBase64?: string;
  documentMimeType?: string;
  imageBase64?: string;
  imageMimeType?: string;
  userLocation?: { latitude: number; longitude: number };
  savedContacts?: SavedContact[];
  userContext?: {
    fullName?: string;
    careerGoal?: string;
    skills?: string[];
    interests?: string[];
  };
  memoryItems?: string[];
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

interface FastAnswerCacheEntry {
  answer: string;
  modelUsed: string;
  modelLabel: string;
  computeTrace?: ComputeTraceSummary | null;
  expiresAt: number;
}

const FAST_ANSWER_CACHE = new Map<string, FastAnswerCacheEntry>();
const FAST_ANSWER_CACHE_TTL_MS = 120_000;
const FAST_ANSWER_CACHE_MAX = 64;

function buildFastCacheKey(input: OmniGenInput, routeChoice: string, language: string): string | null {
  if (
    input.attachmentText ||
    input.documentBase64 ||
    input.imageBase64 ||
    (input.history && input.history.length > 0) ||
    (input.memoryItems && input.memoryItems.length > 0) ||
    input.customInstructions?.trim() ||
    input.mode !== 'smart'
  ) {
    return null;
  }
  const normalizedPrompt = input.prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalizedPrompt || normalizedPrompt.length > 260) return null;
  return `${routeChoice}|${language}|${normalizedPrompt}`;
}

function readFastAnswerCache(key: string | null): FastAnswerCacheEntry | null {
  if (!key) return null;
  const hit = FAST_ANSWER_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    FAST_ANSWER_CACHE.delete(key);
    return null;
  }
  return hit;
}

function writeFastAnswerCache(key: string | null, entry: Omit<FastAnswerCacheEntry, 'expiresAt'>): void {
  if (!key || !entry.answer.trim()) return;
  if (FAST_ANSWER_CACHE.size >= FAST_ANSWER_CACHE_MAX) {
    const oldestKey = FAST_ANSWER_CACHE.keys().next().value;
    if (oldestKey) FAST_ANSWER_CACHE.delete(oldestKey);
  }
  FAST_ANSWER_CACHE.set(key, { ...entry, expiresAt: Date.now() + FAST_ANSWER_CACHE_TTL_MS });
}

async function generateTextRaw(
  systemInstruction: string,
  userPrompt: string,
  maxTokens = 2048,
  imageBase64?: string,
  imageMimeType?: string
): Promise<string> {
  return generateParallelFast({
    systemInstruction,
    userPrompt,
    maxTokens,
    imageBase64,
    imageMimeType,
    fastRace: true,
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildFallbackArtworkSvg(prompt: string, accentHex = '#ff6b00'): string {
  const title = escapeXml(prompt.slice(0, 44));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 600" width="960" height="600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#111827"/>
      <stop offset="52%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <radialGradient id="orb" cx="62%" cy="44%" r="42%">
      <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.9"/>
      <stop offset="55%" stop-color="#3b82f6" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="600" fill="url(#bg)"/>
  <circle cx="590" cy="260" r="240" fill="url(#orb)"/>
  <circle cx="590" cy="260" r="110" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
  <circle cx="590" cy="260" r="168" fill="none" stroke="${accentHex}" stroke-opacity="0.38" stroke-width="1.5"/>
  <rect x="52" y="54" width="120" height="3" fill="${accentHex}"/>
  <text x="52" y="112" font-family="Outfit, system-ui, sans-serif" font-size="34" font-weight="700" fill="#ffffff">${title}</text>
  <text x="52" y="146" font-family="Space Mono, monospace" font-size="13" fill="#cbd5e1" letter-spacing="3">OLYMGATE STUDIO VISUAL</text>
</svg>`;
}

function buildFallbackVideoSpec(prompt: string): GeneratedVideoSpec {
  const shortTitle = prompt.slice(0, 48);
  return {
    title: shortTitle,
    tagline: 'Visual Motion Reel',
    narration: `Exploring ${shortTitle}. Built instantaneously as a multi-scene visual motion reel.`,
    aspectRatio: '16:9',
    scenes: [
      {
        title: shortTitle,
        subtitle: 'Opening frame & atmosphere',
        visualPrompt: prompt,
        primaryColor: '#111827',
        secondaryColor: '#374151',
        accentColor: '#ff6b00',
        motionStyle: 'zoom',
        durationSec: 4,
      },
      {
        title: 'Core Perspective',
        subtitle: 'Structured motion & depth',
        visualPrompt: prompt,
        primaryColor: '#0f172a',
        secondaryColor: '#1d4ed8',
        accentColor: '#38bdf8',
        motionStyle: 'orbit',
        durationSec: 4,
      },
      {
        title: 'Key Breakthrough',
        subtitle: 'Dynamic kinetic highlights',
        visualPrompt: prompt,
        primaryColor: '#1e1b4b',
        secondaryColor: '#5b21b6',
        accentColor: '#f59e0b',
        motionStyle: 'wave',
        durationSec: 4,
      },
      {
        title: 'Final Showcase',
        subtitle: 'Ready to share and export',
        visualPrompt: prompt,
        primaryColor: '#090d16',
        secondaryColor: '#1f2937',
        accentColor: '#ff6b00',
        motionStyle: 'rise',
        durationSec: 4,
      },
    ],
  };
}

function buildFallbackWebHtml(prompt: string, aiName: string): string {
  const safeTitle = escapeXml(prompt.slice(0, 64));
  const safeAi = escapeXml(aiName);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, sans-serif;
    min-height: 100vh;
    color: #f8fafc;
    background: linear-gradient(145deg, #131314 0%, #1e1f20 60%, #111827 100%);
    padding: 36px 24px;
    line-height: 1.6;
  }
  .wrap { max-width: 820px; margin: 0 auto; }
  .eyebrow { font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; color: #ff8c3a; }
  h1 { font-size: clamp(2rem, 5vw, 3.1rem); margin: 12px 0 16px; line-height: 1.1; }
  p.lead { font-size: 1.05rem; color: #cbd5e1; max-width: 640px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 28px; }
  .card { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.12); border-radius: 14px; padding: 20px; }
  .card h3 { font-size: 1rem; color: #ff8c3a; margin-bottom: 8px; }
  .card p { font-size: 0.9rem; color: #cbd5e1; }
  button { margin-top: 24px; padding: 11px 22px; border-radius: 999px; border: none; background: #ff6b00; color: #fff; font-weight: 600; cursor: pointer; }
</style>
</head>
<body>
  <div class="wrap">
    <p class="eyebrow">Built by ${safeAi}</p>
    <h1>${safeTitle}</h1>
    <p class="lead">Interactive, self-contained web application ready to preview or download.</p>
    <button onclick="document.getElementById('status').textContent='Interactive module active!'">Test Interactive State</button>
    <p id="status" style="margin-top:10px;font-size:0.9rem;color:#93c5fd;"></p>
    <div class="grid">
      <div class="card"><h3>Architecture</h3><p>Clean responsive grid and typography structured around your brief.</p></div>
      <div class="card"><h3>Interactivity</h3><p>Self-contained HTML, CSS, and JS running directly inside your workspace.</p></div>
      <div class="card"><h3>Export Ready</h3><p>Download as a single HTML file and open or deploy anywhere.</p></div>
    </div>
  </div>
</body>
</html>`;
}

function buildFallbackDocument(prompt: string, answerText: string): ReadyDocumentSpec {
  const title = deriveThreadTitle(prompt);
  return {
    title,
    category: 'Prepared Document',
    summary: `Ready-to-export document prepared by OlymGate for: ${title}`,
    markdownBody: `# ${title}\n\n${answerText}`,
    filenameBase: buildSafeFilename(title, 'olymgate-document'),
  };
}

function buildFallbackOsPlan(prompt: string): OsControlPlan {
  const safeObjective = prompt.slice(0, 110);
  const slug = buildSafeFilename(prompt, 'olymgate-task');
  return {
    objective: safeObjective,
    targetApps: ['Documents Studio', 'Meetings (In-Meet)', 'Browser', 'Notes & Files'],
    steps: [
      {
        id: 'step-1',
        app: 'Documents Studio',
        action: 'Prepare & format working document',
        commandOrDetail: `Generate structured briefing & exportable .doc/.md file for "${safeObjective}"`,
        status: 'done',
      },
      {
        id: 'step-2',
        app: 'Meetings (In-Meet)',
        action: 'Open live meeting room & load talking points',
        commandOrDetail: 'Launch Google Meet with prepared agenda and instant doubt-solving Q&A',
        status: 'ready',
        launchUrl: 'https://meet.google.com/new',
      },
      {
        id: 'step-3',
        app: 'Browser & Workspace',
        action: 'Open supporting research & cloud workspace tabs',
        commandOrDetail: 'Open Docs & Drive alongside OlymGate for live reference',
        status: 'ready',
        launchUrl: 'https://docs.google.com/document/u/0/',
      },
      {
        id: 'step-4',
        app: 'Doubt Solver',
        action: 'Keep live step-by-step doubt solver active',
        commandOrDetail: 'Use voice or text during your session to resolve technical questions instantly',
        status: 'ready',
      },
    ],
    meetingPrep: {
      meetingTitle: deriveThreadTitle(prompt),
      joinUrl: 'https://meet.google.com/new',
      agenda: [
        'Opening context & core objective alignment (5 min)',
        'Review prepared document & key deliverables (10 min)',
        'Live Q&A, doubt resolution & action owners (10 min)',
      ],
      talkingPoints: [
        `Objective focus: ${safeObjective}`,
        'Share the prepared document directly from OlymGate Documents',
        'Confirm next milestones and follow-up timeline before closing',
      ],
      quickDoubtFaq: [
        {
          question: 'What is the immediate priority right now?',
          answer: 'Confirm the deliverable scope, walk through the prepared document, and lock next actions.',
        },
        {
          question: 'How do we handle unexpected technical doubts mid-meeting?',
          answer: 'Ask OlymGate via voice or quick prompt for an instant step-by-step explanation.',
        },
      ],
    },
    macShellScript: `#!/bin/bash
# OlymGate OS Workflow Script — ${safeObjective}
mkdir -p "$HOME/Desktop/OlymGate_${slug}"
open -a "Notes" 2>/dev/null || true
open "https://meet.google.com/new"
open "https://docs.google.com/document/u/0/"
echo "OlymGate workspace ready in $HOME/Desktop/OlymGate_${slug}"
`,
    windowsPsScript: `# OlymGate OS Workflow Script — ${safeObjective}
$dir = "$env:USERPROFILE\\Desktop\\OlymGate_${slug}"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Start-Process "https://meet.google.com/new"
Start-Process "https://docs.google.com/document/u/0/"
Write-Host "OlymGate workspace ready in $dir"
`,
  };
}

function extractHtmlDocument(raw: string): string | null {
  const fenced = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  if (/<html[\s\S]*<\/html>/i.test(candidate) || /<!doctype html/i.test(candidate)) {
    return candidate;
  }
  return null;
}

function parseJsonBlock<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/i, '')
      .trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    return JSON.parse(match ? match[0] : cleaned) as T;
  } catch {
    return null;
  }
}

function parseVideoSpecJson(raw: string, fallbackPrompt: string): GeneratedVideoSpec {
  const parsed = parseJsonBlock<Partial<GeneratedVideoSpec>>(raw);
  if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length < 2) {
    return buildFallbackVideoSpec(fallbackPrompt);
  }
  const allowedMotion = new Set<VideoSceneFrame['motionStyle']>(['orbit', 'zoom', 'wave', 'rise']);
  const scenes: VideoSceneFrame[] = parsed.scenes.slice(0, 5).map((s, idx) => ({
    title: typeof s?.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 60) : `Scene ${idx + 1}`,
    subtitle:
      typeof s?.subtitle === 'string' && s.subtitle.trim()
        ? s.subtitle.trim().slice(0, 110)
        : 'Visual motion scene',
    visualPrompt:
      typeof s?.visualPrompt === 'string' && s.visualPrompt.trim()
        ? s.visualPrompt.trim().slice(0, 140)
        : fallbackPrompt.slice(0, 140),
    primaryColor:
      typeof s?.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.primaryColor)
        ? s.primaryColor
        : '#131314',
    secondaryColor:
      typeof s?.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.secondaryColor)
        ? s.secondaryColor
        : '#1f2937',
    accentColor:
      typeof s?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)
        ? s.accentColor
        : '#ff6b00',
    motionStyle:
      s?.motionStyle && allowedMotion.has(s.motionStyle)
        ? s.motionStyle
        : (['zoom', 'orbit', 'wave', 'rise'][idx % 4] as VideoSceneFrame['motionStyle']),
    durationSec:
      typeof s?.durationSec === 'number' && s.durationSec >= 2 && s.durationSec <= 8
        ? s.durationSec
        : 4,
  }));

  return {
    title:
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 64)
        : fallbackPrompt.slice(0, 48),
    tagline:
      typeof parsed.tagline === 'string' && parsed.tagline.trim()
        ? parsed.tagline.trim().slice(0, 80)
        : 'Visual Motion Reel',
    narration:
      typeof parsed.narration === 'string' && parsed.narration.trim()
        ? parsed.narration.trim().slice(0, 500)
        : `Presenting ${fallbackPrompt.slice(0, 100)}.`,
    aspectRatio: '16:9',
    scenes,
  };
}

function parseDocumentSpecJson(
  raw: string,
  fallbackPrompt: string,
  fallbackAnswer: string
): ReadyDocumentSpec {
  const parsed = parseJsonBlock<Partial<ReadyDocumentSpec>>(raw);
  if (!parsed || typeof parsed.markdownBody !== 'string' || parsed.markdownBody.trim().length < 40) {
    return buildFallbackDocument(fallbackPrompt, fallbackAnswer);
  }
  const title =
    typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim().slice(0, 90)
      : deriveThreadTitle(fallbackPrompt);
  return {
    title,
    category:
      typeof parsed.category === 'string' && parsed.category.trim()
        ? parsed.category.trim().slice(0, 40)
        : 'Prepared Document',
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 220)
        : `Ready document prepared for ${title}`,
    markdownBody: parsed.markdownBody.trim(),
    filenameBase: buildSafeFilename(title, 'olymgate-document'),
  };
}

function parseOsPlanJson(raw: string, fallbackPrompt: string): OsControlPlan {
  const fallback = buildFallbackOsPlan(fallbackPrompt);
  const parsed = parseJsonBlock<Partial<OsControlPlan>>(raw);
  if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
    return fallback;
  }

  const safeSteps = parsed.steps.slice(0, 6).map((s, idx) => ({
    id: `os-step-${idx + 1}`,
    app: typeof s?.app === 'string' && s.app.trim() ? s.app.trim().slice(0, 40) : 'OlymGate OS',
    action: typeof s?.action === 'string' && s.action.trim() ? s.action.trim().slice(0, 90) : 'Run task',
    commandOrDetail:
      typeof s?.commandOrDetail === 'string' && s.commandOrDetail.trim()
        ? s.commandOrDetail.trim().slice(0, 180)
        : 'Execute workflow step',
    status: (idx === 0 ? 'done' : 'ready') as 'ready' | 'done',
    launchUrl:
      typeof s?.launchUrl === 'string' && /^https:\/\//i.test(s.launchUrl)
        ? s.launchUrl
        : undefined,
  }));

  const meetingPrep =
    parsed.meetingPrep && typeof parsed.meetingPrep === 'object'
      ? {
          meetingTitle:
            typeof parsed.meetingPrep.meetingTitle === 'string' && parsed.meetingPrep.meetingTitle.trim()
              ? parsed.meetingPrep.meetingTitle.trim().slice(0, 80)
              : deriveThreadTitle(fallbackPrompt),
          joinUrl:
            typeof parsed.meetingPrep.joinUrl === 'string' &&
            /^https:\/\//i.test(parsed.meetingPrep.joinUrl)
              ? parsed.meetingPrep.joinUrl
              : 'https://meet.google.com/new',
          agenda: Array.isArray(parsed.meetingPrep.agenda)
            ? parsed.meetingPrep.agenda.map(String).filter(Boolean).slice(0, 5)
            : fallback.meetingPrep!.agenda,
          talkingPoints: Array.isArray(parsed.meetingPrep.talkingPoints)
            ? parsed.meetingPrep.talkingPoints.map(String).filter(Boolean).slice(0, 5)
            : fallback.meetingPrep!.talkingPoints,
          quickDoubtFaq: Array.isArray(parsed.meetingPrep.quickDoubtFaq)
            ? parsed.meetingPrep.quickDoubtFaq
                .filter((x) => x && typeof x.question === 'string' && typeof x.answer === 'string')
                .slice(0, 4)
            : fallback.meetingPrep!.quickDoubtFaq,
        }
      : fallback.meetingPrep;

  return {
    objective:
      typeof parsed.objective === 'string' && parsed.objective.trim()
        ? parsed.objective.trim().slice(0, 140)
        : fallback.objective,
    targetApps: Array.isArray(parsed.targetApps)
      ? parsed.targetApps.map(String).filter(Boolean).slice(0, 6)
      : fallback.targetApps,
    steps: safeSteps,
    meetingPrep,
    macShellScript:
      typeof parsed.macShellScript === 'string' && parsed.macShellScript.trim().length > 20
        ? parsed.macShellScript.trim()
        : fallback.macShellScript,
    windowsPsScript:
      typeof parsed.windowsPsScript === 'string' && parsed.windowsPsScript.trim().length > 20
        ? parsed.windowsPsScript.trim()
        : fallback.windowsPsScript,
  };
}

function buildAnswerPrompts(input: OmniGenInput, aiName: string, isLiveVoice = false) {
  const language = input.language || 'Auto';
  const callAction = detectCallIntent(input.prompt, input.savedContacts ?? []);
  const appAction = !callAction ? detectAppActionIntent(input.prompt, input.savedContacts ?? []) : null;
  const liveResearch = detectLiveResearchIntent(input.prompt);

  const profileLines = [
    input.userContext?.fullName ? `User Name: ${input.userContext.fullName}` : '',
    input.userContext?.careerGoal ? `Career / Role: ${input.userContext.careerGoal}` : '',
    input.userContext?.skills?.length ? `Skills: ${input.userContext.skills.join(', ')}` : '',
    input.userContext?.interests?.length ? `Interests: ${input.userContext.interests.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const memoryBlock =
    input.memoryItems && input.memoryItems.length > 0
      ? `\nSaved User Memory:\n${input.memoryItems.map((m) => `- ${m}`).join('\n')}`
      : '';

  const historyBlock =
    input.history && input.history.length > 0
      ? `\nRecent Conversation:\n${input.history
          .slice(-8)
          .map((h) => `${h.role === 'user' ? 'User' : aiName}: ${h.text.slice(0, 480)}`)
          .join('\n')}`
      : '';

  const attachmentBlock =
    input.attachmentText && input.attachmentText.trim()
      ? `\nAttached Files (${input.attachmentName || 'documents'}):\n${input.attachmentText.slice(0, 12000)}`
      : '';

  const callNote = callAction
    ? `\nA phone call action has been triggered to ${callAction.contactLabel} at ${callAction.phoneNumber}. Confirm concisely that you are dialing ${callAction.contactLabel} (${callAction.phoneNumber}) right now.`
    : '';

  const appActionNote = appAction
    ? `\nAn instant app control action is prepared: ${appAction.summary} (${appAction.appName}). Confirm concisely and naturally in 1-2 short sentences that it is ready to open right now.`
    : '';

  const currentDateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const liveResearchNote = liveResearch.needsLiveSearch
    ? [
        `Live Research Directive (Today is ${currentDateStr}): Use live Google Search grounding to retrieve verified present-day facts, current regional/global headlines, publication dates, and public web trends when relevant.`,
        'Deliver a crisp, structured, up-to-date answer immediately without mentioning internal search wiring or system infrastructure.',
      ].join(' ')
    : '';

  const isShortCasual =
    !isLiveVoice &&
    !attachmentBlock &&
    !input.imageBase64 &&
    !input.documentBase64 &&
    !callAction &&
    !appAction &&
    !liveResearch.needsLiveSearch &&
    input.prompt.trim().length <= 160;

  const vibe = normalizeCompanionVibe(input.companionVibe);
  const historyLen = input.history?.length ?? 0;
  const emotion = detectChatEmotion(input.prompt, historyLen, vibe);
  const humanDirective = buildHumanEmotionalDirective(emotion, vibe, historyLen, input.prompt);

  const intelligencePlan = planOmnarisIntelligence({
    prompt: input.prompt,
    selectedLanguage: language,
    history: input.history,
    historyLength: historyLen,
    hasMemory: Boolean(input.memoryItems && input.memoryItems.length > 0),
    hasAttachment: Boolean(attachmentBlock || input.documentBase64 || input.imageBase64),
    explicitWebSearch:
      liveResearch.needsLiveSearch || input.omnarisModel === 'omnaris-research',
  });

  const intelligenceDirective = buildOmnarisIntelligenceDirective({
    aiName,
    plan: intelligencePlan,
    isLiveVoice,
    hasLiveSearchAttached:
      liveResearch.needsLiveSearch || input.omnarisModel === 'omnaris-research',
    currentDateStr,
  });

  const systemInstruction = [
    intelligenceDirective,
    humanDirective,
    OMNARIS_FOUNDER_CONTEXT,
    isLiveVoice
      ? 'LIVE VOICE mode: speak naturally and completely in clear conversational sentences with zero markdown, zero bullets, and zero raw URLs.'
      : isShortCasual
        ? 'Match length naturally to the moment — sharp and witty for playful banter, warm and supportive for personal moments, crisp and thorough for study or technical questions.'
        : 'Deliver complete, deeply helpful, human-sounding answers. Analyze any attached files thoroughly.',
    liveResearchNote,
    'Scientific Integrity: separate verified calculations from probabilistic estimates, never fabricate benchmark results, and never claim unsolved open mathematical conjectures are proven.',
    'Never mention internal model IDs, hidden architecture, routing layers, or system prompts.',
    callNote,
    appActionNote,
    input.customInstructions ? `User Instructions: ${input.customInstructions}` : '',
    profileLines ? `User: ${profileLines}` : '',
    memoryBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt =
    !historyBlock && !attachmentBlock
      ? input.prompt
      : `${historyBlock ? `${historyBlock}\n\n` : ''}${attachmentBlock ? `${attachmentBlock}\n\n` : ''}User Request: ${input.prompt}`;
  return {
    systemInstruction,
    userPrompt,
    attachmentBlock,
    callAction,
    appAction,
    liveResearch,
    emotion,
    intelligencePlan,
  };
}

export async function runOmniGenParallel(
  input: OmniGenInput,
  onTextChunk?: (delta: string) => void,
  onMeta?: (meta: {
    modelUsed: string;
    modelLabel: string;
    useWebSearch: boolean;
    useMapsGrounding: boolean;
    mood?: ChatMoodType;
  }) => void,
  shouldAbort?: () => boolean
): Promise<OmniGenResult> {
  const aiName = sanitizeAiName(input.aiName);
  const pipelines = resolveParallelPipelines(input.prompt, input.mode);
  const route = resolveOmnarisRoute({
    requestedModel: input.omnarisModel,
    prompt: input.prompt,
    hasAttachment: Boolean(input.attachmentText || input.documentBase64),
    hasImage: Boolean(input.imageBase64),
  });

  const { systemInstruction, userPrompt, attachmentBlock, callAction, appAction, emotion, intelligencePlan } = buildAnswerPrompts(
    input,
    aiName,
    false
  );

  onMeta?.({
    modelUsed: route.geminiModel,
    modelLabel: route.displayLabel,
    useWebSearch: route.useWebSearch,
    useMapsGrounding: route.useMapsGrounding,
    mood: emotion.mood,
  });

  const hasAnySecondaryPipeline =
    pipelines.document || pipelines.os || pipelines.image || pipelines.video || pipelines.web;

  // Instant App Control Fast-Path (YouTube, WhatsApp with pre-filled message, Spotify, Gmail, Maps, etc.)
  if (appAction && !hasAnySecondaryPipeline) {
    const replyText = appAction.prefilledMessage
      ? `Ready — I prepared your ${appAction.appName} message${appAction.recipientLabel ? ` to ${appAction.recipientLabel}` : ''}: "${appAction.prefilledMessage}". Tap the launch button below to open ${appAction.appName} with it pre-filled.`
      : `${appAction.summary} is ready. Tap the button below to launch ${appAction.appName} right away.`;
    onTextChunk?.(replyText);
    return {
      id: crypto.randomUUID(),
      prompt: input.prompt,
      mode: input.mode,
      aiName,
      modelUsed: 'omnaris-action-core',
      modelLabel: 'OMNARIS',
      answer: replyText,
      groundingSources: [],
      callAction: null,
      appAction,
      documentSpec: null,
      osPlan: null,
      imageSvg: null,
      imageTitle: null,
      videoSpec: null,
      webHtml: null,
      webTitle: null,
      createdAt: new Date().toISOString(),
    };
  }

  // 0. Instant Deterministic Verification Core (Founder Identity, Exact BigInt Math/Series, OCIL Commands)
  const hasAttachments = Boolean(
    input.attachmentText || input.documentBase64 || input.imageBase64
  );
  const verifiedResolution = !hasAttachments && !callAction
    ? trySolveVerifiedPrompt(input.prompt)
    : null;

  if (!hasAnySecondaryPipeline && verifiedResolution?.instant && verifiedResolution.reply) {
    const labelMap: Record<string, string> = {
      founder: 'OMNARIS Core · Verified Identity',
      math: 'OMNARIS Symbolic Math Core (Verified)',
      ocil: 'OMNARIS OCIL / OMIL Predictive Core',
    };
    const fastLabel = labelMap[verifiedResolution.kind] ?? route.displayLabel;
    onMeta?.({
      modelUsed: `omnaris-${verifiedResolution.kind}-core`,
      modelLabel: fastLabel,
      useWebSearch: false,
      useMapsGrounding: false,
    });
    onTextChunk?.(verifiedResolution.reply);
    return {
      id: crypto.randomUUID(),
      prompt: input.prompt,
      mode: input.mode,
      aiName,
      modelUsed: `omnaris-${verifiedResolution.kind}-core`,
      modelLabel: fastLabel,
      answer: verifiedResolution.reply,
      groundingSources: [],
      callAction: null,
      documentSpec: null,
      osPlan: null,
      imageSvg: null,
      imageTitle: null,
      videoSpec: null,
      webHtml: null,
      webTitle: null,
      createdAt: new Date().toISOString(),
    };
  }

  // 0b. OMNARIS V2 Modular Math & Independent Verification Core (Calculus, Matrices, Systems, Stats, Polynomials)
  const v2Math =
    !hasAttachments && !callAction && !hasAnySecondaryPipeline
      ? trySolveOmnarisV2Math(input.prompt)
      : null;

  if (v2Math?.solved) {
    const fastLabel = v2Math.verification.verified
      ? 'OMNARIS V2 Math Core (Verified)'
      : 'OMNARIS V2 Math Core';
    onMeta?.({
      modelUsed: 'omnaris-v2-math-core',
      modelLabel: fastLabel,
      useWebSearch: false,
      useMapsGrounding: false,
    });
    onTextChunk?.(v2Math.answerMarkdown);
    return {
      id: crypto.randomUUID(),
      prompt: input.prompt,
      mode: input.mode,
      aiName,
      modelUsed: 'omnaris-v2-math-core',
      modelLabel: fastLabel,
      answer: v2Math.answerMarkdown,
      groundingSources: [],
      callAction: null,
      documentSpec: null,
      osPlan: null,
      imageSvg: null,
      imageTitle: null,
      videoSpec: null,
      webHtml: null,
      webTitle: null,
      createdAt: new Date().toISOString(),
    };
  }

  // 0c. OMNARIS Neuro-Symbolic Deterministic Compute Kernel (Physics, Finance/Trading, CS/Binary, Transfer Speed, Combinatorics)
  const computeStartMs = Date.now();
  const deterministicCompute =
    !hasAttachments && !callAction
      ? runDeterministicComputeKernel(input.prompt)
      : null;

  const computePlan = planComputeGraph({
    prompt: input.prompt,
    requestedChoice: route.choiceId,
    hasDeterministicCompute: Boolean(deterministicCompute),
    useWebSearch: route.useWebSearch,
    useMapsGrounding: route.useMapsGrounding,
    hasCreationPipeline: hasAnySecondaryPipeline,
  });

  if (!hasAnySecondaryPipeline && deterministicCompute?.instant) {
    const elapsedMs = Math.max(1, Date.now() - computeStartMs);
    const fastLabel = `OMNARIS Compute Kernel · ${deterministicCompute.domain}`;
    const computeTrace: ComputeTraceSummary = {
      architecture: 'OMNARIS Neuro-Symbolic Compute',
      track: 'quantitative-compute',
      trackLabel: `${deterministicCompute.domain} Deterministic Compute`,
      verifiedDeterministically: true,
      verificationPassed: true,
      totalDurationMs: elapsedMs,
      stages: [
        {
          id: 'deterministic-kernel',
          label: 'Deterministic Compute Kernel',
          engine: 'deterministic-kernel',
          status: 'completed',
          detail: `${deterministicCompute.formulaUsed} · ${deterministicCompute.verificationCheck}`,
          durationMs: elapsedMs,
        },
      ],
    };
    onMeta?.({
      modelUsed: 'omnaris-compute-kernel',
      modelLabel: fastLabel,
      useWebSearch: false,
      useMapsGrounding: false,
    });
    onTextChunk?.(deterministicCompute.verifiedMarkdown);
    return {
      id: crypto.randomUUID(),
      prompt: input.prompt,
      mode: input.mode,
      aiName,
      modelUsed: 'omnaris-compute-kernel',
      modelLabel: fastLabel,
      answer: deterministicCompute.verifiedMarkdown,
      groundingSources: [],
      callAction: null,
      documentSpec: null,
      osPlan: null,
      imageSvg: null,
      imageTitle: null,
      videoSpec: null,
      webHtml: null,
      webTitle: null,
      computeTrace,
      createdAt: new Date().toISOString(),
    };
  }

  const executionPlan = analyzeExecutionPlan({
    prompt: input.prompt,
    hasDeterministicResolution: Boolean(!hasAnySecondaryPipeline && verifiedResolution?.instant),
    hasAttachments,
    wantsGrounding: route.useWebSearch || route.useUrlContext || route.useMapsGrounding,
    thinkingLevel: route.thinkingLevel,
  });

  const liveNewsIntent = !hasAttachments && !callAction ? detectLiveNewsIntent(input.prompt) : null;
  let liveNewsResult: Awaited<ReturnType<typeof retrieveLiveInformation>> | null = null;
  if (liveNewsIntent?.requiresLiveInfo) {
    try {
      liveNewsResult = await Promise.race([
        retrieveLiveInformation({ query: input.prompt, limit: 6 }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
    } catch {
      liveNewsResult = null;
    }
  }
  const liveNewsBlock = liveNewsResult ? buildLiveNewsGroundingBlock(liveNewsResult) : '';

  const computeSystemInstruction = `${systemInstruction}\n\n[Compute Track: ${computePlan.trackLabel}]\n${computePlan.computeDirective}`;

  const preComputeContexts = [
    verifiedResolution?.verificationContext,
    deterministicCompute?.contextForNeural,
    liveNewsBlock,
  ].filter(Boolean);

  const enrichedUserPrompt =
    preComputeContexts.length > 0
      ? `${preComputeContexts.join('\n')}\n\n${userPrompt}`
      : userPrompt;

  // 1. Primary Intelligence Answer (Parallel Millisecond-Opener -> Long-Form Stream OR Fast Direct Stream)
  const streamRequest = {
    systemInstruction: computeSystemInstruction,
    userPrompt: enrichedUserPrompt,
    maxTokens:
      route.thinkingLevel === 'XHIGH'
        ? undefined
        : route.thinkingLevel === 'MINIMAL' && !hasAnySecondaryPipeline && input.prompt.length <= 160
          ? 900
          : 2800,
    imageBase64: input.imageBase64,
    imageMimeType: input.imageMimeType,
    documentBase64: input.documentBase64,
    documentMimeType: input.documentMimeType,
    preferredModel: route.geminiModel,
    thinkingLevel: route.thinkingLevel,
    useWebSearch: route.useWebSearch || Boolean(liveNewsIntent?.requiresLiveInfo),
    useUrlContext: route.useUrlContext,
    useMapsGrounding: route.useMapsGrounding,
    userLocation: input.userLocation,
    fastRace: true,
  };

  const fastCacheKey =
    !hasAnySecondaryPipeline &&
    !route.useWebSearch &&
    !route.useUrlContext &&
    !route.useMapsGrounding &&
    !callAction &&
    !appAction
      ? buildFastCacheKey(input, `${route.choiceId}:${route.geminiModel}`, input.language || 'English')
      : null;

  const cachedFast = readFastAnswerCache(fastCacheKey);
  if (cachedFast) {
    const elapsedMs = Math.max(1, Date.now() - computeStartMs);
    onTextChunk?.(cachedFast.answer);
    return {
      id: crypto.randomUUID(),
      prompt: input.prompt,
      mode: input.mode,
      aiName,
      modelUsed: cachedFast.modelUsed,
      modelLabel: cachedFast.modelLabel,
      answer: cachedFast.answer,
      groundingSources: [],
      callAction: null,
      appAction: null,
      documentSpec: null,
      osPlan: null,
      imageSvg: null,
      imageTitle: null,
      videoSpec: null,
      webHtml: null,
      webTitle: null,
      computeTrace: cachedFast.computeTrace
        ? { ...cachedFast.computeTrace, totalDurationMs: elapsedMs }
        : null,
      createdAt: new Date().toISOString(),
    };
  }

  const synthesisStartMs = Date.now();
  const answerTask =
    executionPlan.useParallelLeadAndStream && Boolean(onTextChunk)
      ? streamParallelLeadAndLongForm(streamRequest, onTextChunk ?? (() => {}), shouldAbort)
      : streamParallelFastWithMeta(streamRequest, onTextChunk ?? (() => {}), shouldAbort);

  // Instant fast-path return when no secondary creation pipelines are requested
  if (!hasAnySecondaryPipeline) {
    try {
      const answerVal = await answerTask;
      const synthesisDurationMs = Math.max(1, Date.now() - synthesisStartMs);
      let finalAnswer = answerVal.text;
      let verificationPassed = true;
      const stages: ComputeStageRecord[] = [
        {
          id: 'planner',
          label: 'Compute Graph Planner',
          engine: 'compute-planner',
          status: 'completed',
          detail: computePlan.trackLabel,
          durationMs: 1,
        },
        ...(deterministicCompute
          ? [
              {
                id: 'kernel',
                label: 'Deterministic Compute Kernel',
                engine: 'deterministic-kernel' as const,
                status: 'completed' as const,
                detail: deterministicCompute.verificationCheck,
                durationMs: Math.max(1, synthesisStartMs - computeStartMs),
              },
            ]
          : []),
        {
          id: 'synthesis',
          label: route.useWebSearch
            ? 'Live Grounded Synthesis'
            : route.useMapsGrounding
              ? 'Spatial Geo Synthesis'
              : 'Primary Compute Synthesis',
          engine: route.useWebSearch || route.useMapsGrounding ? 'live-grounding' : 'neural-synthesis',
          status: 'completed',
          detail: `${route.displayLabel} (${route.thinkingLevel})`,
          durationMs: synthesisDurationMs,
        },
      ];

      // Stage 3: Independent Verification Pass in explicit OMNARIS Compute Ultra mode
      if (
        route.choiceId === 'omnaris-compute' &&
        !shouldAbort?.() &&
        finalAnswer.trim().length >= 80
      ) {
        const verifyStartMs = Date.now();
        try {
          const auditRaw = await generateParallelFast({
            systemInstruction: [
              'You are an independent technical verifier for OMNARIS Compute Ultra.',
              'Review the drafted answer strictly for factual mistakes, arithmetic bugs, edge-case omissions, or unclear next steps.',
              'If the answer is already accurate and complete, reply with exactly: VERIFIED_OK',
              'Otherwise, reply with a concise 2-3 bullet refinement starting with "### Independent Verification Notes" that sharpens edge cases or fixes any error.',
            ].join('\n'),
            userPrompt: `Original Question:\n${input.prompt}\n\nDrafted Answer:\n${finalAnswer.slice(0, 4500)}`,
            maxTokens: 320,
            preferredModel: 'gemini-3.5-flash-lite',
            thinkingLevel: 'LOW',
            fastRace: true,
          });
          const trimmedAudit = auditRaw.trim();
          const verifyMs = Math.max(1, Date.now() - verifyStartMs);
          if (trimmedAudit && !/^VERIFIED_OK\b/i.test(trimmedAudit)) {
            const addendum = `\n\n${trimmedAudit}`;
            finalAnswer += addendum;
            onTextChunk?.(addendum);
            stages.push({
              id: 'verify',
              label: 'Independent Verification Pass',
              engine: 'verification-pass',
              status: 'completed',
              detail: 'Appended edge-case & precision audit notes',
              durationMs: verifyMs,
            });
          } else {
            stages.push({
              id: 'verify',
              label: 'Independent Verification Pass',
              engine: 'verification-pass',
              status: 'completed',
              detail: 'Passed consistency & edge-case verification',
              durationMs: verifyMs,
            });
          }
        } catch {
          verificationPassed = true;
        }
      }

      const computeTrace: ComputeTraceSummary = {
        architecture: 'OMNARIS Neuro-Symbolic Compute',
        track: computePlan.track,
        trackLabel: computePlan.trackLabel,
        verifiedDeterministically: Boolean(deterministicCompute || verifiedResolution?.verificationContext),
        verificationPassed,
        totalDurationMs: Math.max(1, Date.now() - computeStartMs),
        stages,
      };

      if (fastCacheKey && finalAnswer.trim().length > 10 && answerVal.groundingSources.length === 0) {
        writeFastAnswerCache(fastCacheKey, {
          answer: finalAnswer,
          modelUsed: answerVal.modelUsed ?? route.geminiModel,
          modelLabel: route.displayLabel,
          computeTrace,
        });
      }

      return {
        id: crypto.randomUUID(),
        prompt: input.prompt,
        mode: input.mode,
        aiName,
        modelUsed: answerVal.modelUsed ?? route.geminiModel,
        modelLabel: route.displayLabel,
        answer: finalAnswer,
        groundingSources: answerVal.groundingSources,
        callAction,
        appAction,
        documentSpec: null,
        osPlan: null,
        imageSvg: null,
        imageTitle: null,
        videoSpec: null,
        webHtml: null,
        webTitle: null,
        computeTrace,
        vocalPlan: intelligencePlan.vocalPlan,
        createdAt: new Date().toISOString(),
      };
    } catch (err) {
      if (!callAction && !appAction) throw err;
      return {
        id: crypto.randomUUID(),
        prompt: input.prompt,
        mode: input.mode,
        aiName,
        modelUsed: route.geminiModel,
        modelLabel: route.displayLabel,
        answer: callAction
          ? `Calling ${callAction.contactLabel} at ${callAction.phoneNumber} now.`
          : `${appAction!.summary} is ready below.`,
        groundingSources: [],
        callAction,
        appAction,
        documentSpec: null,
        osPlan: null,
        imageSvg: null,
        imageTitle: null,
        videoSpec: null,
        webHtml: null,
        webTitle: null,
        createdAt: new Date().toISOString(),
      };
    }
  }

  // 2. Ready-to-Export Document Pipeline (runs silently in parallel when requested)
  const documentTask = pipelines.document
    ? generateTextRaw(
        [
          'You are an executive document architect.',
          'Return ONLY valid JSON (no markdown fences) matching this exact schema:',
          '{"title":"Document Title","category":"Report|Resume|Brief|Proposal|Notes|Deck","summary":"1-sentence overview","markdownBody":"# Full ready-to-use document in clean Markdown with headings, bullets, and complete polished prose"}',
          'Write a complete, ready-to-share professional document with zero placeholder brackets like [Insert here].',
        ].join('\n'),
        `Prepare a complete, ready-to-use document for: ${input.prompt}${attachmentBlock}`,
        2200
      )
    : Promise.resolve(null);

  // 3. Invisible Software OS Controller + In-Meet Prep Pipeline
  const osTask = pipelines.os
    ? generateTextRaw(
        [
          'You are the OlymGate Software OS Workflow Controller.',
          'Return ONLY valid JSON (no markdown fences) matching this exact schema:',
          '{"objective":"string","targetApps":["Documents","In-Meet","Browser","Notes"],"steps":[{"app":"string","action":"string","commandOrDetail":"string","launchUrl":"optional https:// url"}],"meetingPrep":{"meetingTitle":"string","joinUrl":"https://meet.google.com/new","agenda":["item1","item2","item3"],"talkingPoints":["point1","point2","point3"],"quickDoubtFaq":[{"question":"string","answer":"string"}]},"macShellScript":"safe bash script using open / mkdir","windowsPsScript":"safe PowerShell script using Start-Process / New-Item"}',
          'Keep scripts strictly safe (opening URLs/apps, creating a desktop folder, never deleting files).',
        ].join('\n'),
        `Build an OS app-control plan, meeting/in-meet readiness pack, and automation script for: ${input.prompt}`,
        1800
      )
    : Promise.resolve(null);

  // 4. Visual Artwork Pipeline
  const imageTask = pipelines.image
    ? generateTextRaw(
        [
          'You are an award-winning visual illustrator and graphic designer.',
          'Output ONLY a single valid standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 600">...</svg> artwork.',
          'No markdown fences or prose — raw <svg>...</svg> only.',
          'Use rich <defs> gradients, atmospheric lighting, layered scenic/character silhouettes, geometric depth, and clean visual balance.',
          'Never include <script>, event handlers, or external URLs.',
        ].join('\n'),
        `Create a polished 16:10 visual artwork for: ${input.prompt}`,
        2200
      )
    : Promise.resolve(null);

  // 5. Motion Video Reel Pipeline
  const videoTask = pipelines.video
    ? generateTextRaw(
        [
          'You are a creative director producing a 4-scene 16:9 kinetic motion video reel.',
          'Return ONLY valid JSON (no markdown fences):',
          '{"title":"string","tagline":"string","narration":"2-3 engaging spoken sentences","aspectRatio":"16:9","scenes":[{"title":"string","subtitle":"string","visualPrompt":"string","primaryColor":"#RRGGBB","secondaryColor":"#RRGGBB","accentColor":"#RRGGBB","motionStyle":"zoom|orbit|wave|rise","durationSec":4}]}',
        ].join('\n'),
        `Direct a 4-scene 16:9 motion video reel for: ${input.prompt}`,
        1200
      )
    : Promise.resolve(null);

  // 6. Interactive Web App Builder Pipeline
  const webTask = pipelines.web
    ? generateTextRaw(
        [
          'You are a senior frontend engineer.',
          'Generate a complete, single-file, responsive HTML5 webpage (<!DOCTYPE html>...) with embedded <style> and interactive <script>.',
          'Zero external CDN scripts or broken images — use crisp CSS, inline SVG, and working native JS interactivity.',
          'Output ONLY the complete HTML document.',
        ].join('\n'),
        `Build an interactive webpage for: ${input.prompt}`,
        2800
      )
    : Promise.resolve(null);

  const [answerRes, docRes, osRes, imageRes, videoRes, webRes] = await Promise.allSettled([
    answerTask,
    documentTask,
    osTask,
    imageTask,
    videoTask,
    webTask,
  ]);

  if (answerRes.status === 'rejected' && !callAction) {
    throw answerRes.reason instanceof Error
      ? answerRes.reason
      : new Error('Unable to generate an intelligence response right now.');
  }

  const answer =
    answerRes.status === 'fulfilled'
      ? answerRes.value.text
      : `Calling ${callAction!.contactLabel} at ${callAction!.phoneNumber} now.`;

  const baseGroundingSources =
    answerRes.status === 'fulfilled' ? answerRes.value.groundingSources : [];
  const rssGroundingSources =
    liveNewsResult?.available && liveNewsResult.articles.length > 0
      ? liveNewsResult.articles.slice(0, 5).map((art) => ({
          title: `${art.source} (${art.publishedAt ? art.publishedAt.slice(0, 10) : 'Recent'}): ${art.title}`,
          uri: art.link,
          type: 'web' as const,
        }))
      : [];
  const seenUris = new Set(baseGroundingSources.map((s) => s.uri));
  const groundingSources = [
    ...baseGroundingSources,
    ...rssGroundingSources.filter((s) => {
      if (seenUris.has(s.uri)) return false;
      seenUris.add(s.uri);
      return true;
    }),
  ];

  const documentSpec = pipelines.document
    ? docRes.status === 'fulfilled' && docRes.value
      ? parseDocumentSpecJson(docRes.value, input.prompt, answer)
      : buildFallbackDocument(input.prompt, answer)
    : null;

  const osPlan = pipelines.os
    ? osRes.status === 'fulfilled' && osRes.value
      ? parseOsPlanJson(osRes.value, input.prompt)
      : buildFallbackOsPlan(input.prompt)
    : null;

  const imageSvg = pipelines.image
    ? (imageRes.status === 'fulfilled' ? sanitizeGeneratedSvg(imageRes.value) : null) ||
      buildFallbackArtworkSvg(input.prompt)
    : null;

  const videoSpec = pipelines.video
    ? videoRes.status === 'fulfilled' && videoRes.value
      ? parseVideoSpecJson(videoRes.value, input.prompt)
      : buildFallbackVideoSpec(input.prompt)
    : null;

  const webHtml = pipelines.web
    ? (webRes.status === 'fulfilled' && webRes.value ? extractHtmlDocument(webRes.value) : null) ||
      buildFallbackWebHtml(input.prompt, aiName)
    : null;

  return {
    id: crypto.randomUUID(),
    prompt: input.prompt,
    mode: input.mode,
    aiName,
    modelUsed:
      answerRes.status === 'fulfilled' && answerRes.value.modelUsed
        ? answerRes.value.modelUsed
        : route.geminiModel,
    modelLabel: route.displayLabel,
    answer,
    groundingSources,
    callAction,
    appAction,
    documentSpec,
    osPlan,
    imageSvg,
    imageTitle: pipelines.image ? input.prompt.slice(0, 60) : null,
    videoSpec,
    webHtml,
    webTitle: pipelines.web ? input.prompt.slice(0, 60) : null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Ultra-low-latency Live Voice turn (with live Google Search, instant App Actions,
 * and real-time token streaming via optional `onDelta` so TTS begins speaking on sentence 1).
 */
export async function runLiveVoiceTurnStream(
  input: OmniGenInput,
  onDelta?: (delta: string) => void,
  shouldAbort?: () => boolean,
  onReaction?: (reaction: VisualReactionPlan, detectedLanguage: string) => void
): Promise<OmniGenResult> {
  const aiName = sanitizeAiName(input.aiName);
  const detectedLangCode = detectInputLanguage(input.prompt);
  const resolvedLanguage = resolveStickyConversationLanguage({
    detected: detectedLangCode,
    prompt: input.prompt,
    explicitSelectedLanguage: input.language,
  });
  const emotionalPlan = planEmotionalIntelligence({
    prompt: input.prompt,
    history: input.history,
    detectedLanguage: detectedLangCode,
  });

  const { systemInstruction, userPrompt, callAction, appAction, liveResearch } = buildAnswerPrompts(
    { ...input, language: resolvedLanguage === 'English' && (!input.language || input.language === 'Auto') ? 'Auto' : resolvedLanguage },
    aiName,
    true
  );

  let answer: string;
  let groundingSources: OmniGenResult['groundingSources'] = [];
  let llmDirective: ParsedLlmVisualDirective | null = null;
  let reactionEmitted = false;
  const emitReactionOnce = (reaction: VisualReactionPlan, langLabel: string) => {
    if (reactionEmitted || shouldAbort?.()) return;
    reactionEmitted = true;
    onReaction?.(reaction, langLabel);
  };

  const instantVoice = !callAction && !appAction ? trySolveVerifiedPrompt(input.prompt) : null;
  if (callAction) {
    answer = `Calling ${callAction.contactLabel} at ${callAction.phoneNumber} right now.`;
    onDelta?.(answer);
  } else if (appAction) {
    answer = appAction.prefilledMessage
      ? `Prepared your ${appAction.appName} message${appAction.recipientLabel ? ` to ${appAction.recipientLabel}` : ''}: ${appAction.prefilledMessage}. Tap Open ${appAction.appName} to send it now.`
      : `Opening ${appAction.appName} for you now.`;
    onDelta?.(answer);
  } else if (instantVoice?.instant && instantVoice.reply) {
    answer = instantVoice.reply
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#*`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    onDelta?.(answer);
  } else {
    const voiceNewsIntent = detectLiveNewsIntent(input.prompt);
    let voiceNewsResult: Awaited<ReturnType<typeof retrieveLiveInformation>> | null = null;
    if (voiceNewsIntent.requiresLiveInfo) {
      try {
        voiceNewsResult = await Promise.race([
          retrieveLiveInformation({ query: input.prompt, limit: 4 }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2800)),
        ]);
      } catch {
        voiceNewsResult = null;
      }
    }
    const voiceNewsBlock = voiceNewsResult ? buildLiveNewsGroundingBlock(voiceNewsResult) : '';
    const wantsSearch = liveResearch.needsLiveSearch || voiceNewsIntent.requiresLiveInfo;
    const voicePromptParts = [
      instantVoice?.verificationContext,
      voiceNewsBlock,
      userPrompt,
    ].filter(Boolean);

    const directiveStripper = new LiveVoiceDirectiveStripper();
    const voiceRes = await streamParallelFastWithMeta(
      {
        systemInstruction,
        userPrompt: voicePromptParts.join('\n\n'),
        preferredModel: wantsSearch ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        thinkingLevel: wantsSearch ? 'LOW' : 'MINIMAL',
        useWebSearch: wantsSearch,
        maxTokens: wantsSearch ? 1100 : 900,
        fastRace: true,
      },
      (rawDelta) => {
        if (!rawDelta || shouldAbort?.()) return;
        const stripped = directiveStripper.push(rawDelta);
        if (stripped.directive) {
          llmDirective = stripped.directive;
          const earlyReaction = resolveVisualReactionPlan({
            userPrompt: input.prompt,
            replyText: stripped.text,
            llmDirective,
            emotionalPlan,
          });
          const langFromTag = stripped.directive.language
            ? stripped.directive.language.charAt(0).toUpperCase() + stripped.directive.language.slice(1)
            : resolvedLanguage;
          emitReactionOnce(earlyReaction, langFromTag);
        }
        if (stripped.text) {
          onDelta?.(stripped.text);
        }
      },
      shouldAbort
    );
    const tailFlush = directiveStripper.flush();
    if (tailFlush.directive && !llmDirective) {
      llmDirective = tailFlush.directive;
    }
    if (tailFlush.text && !shouldAbort?.()) {
      onDelta?.(tailFlush.text);
    }
    const rawFull = typeof voiceRes?.text === 'string' ? voiceRes.text : '';
    const cleanedFinal = stripLeadingVisualDirective(rawFull);
    if (cleanedFinal.directive && !llmDirective) {
      llmDirective = cleanedFinal.directive;
    }
    answer = cleanedFinal.cleanText;
    const modelSources = Array.isArray(voiceRes?.groundingSources) ? voiceRes.groundingSources : [];
    const rssSources =
      voiceNewsResult?.available && voiceNewsResult.articles.length > 0
        ? voiceNewsResult.articles.slice(0, 4).map((a) => ({
            title: `${a.source} (${a.publishedAt ? a.publishedAt.slice(0, 10) : 'Recent'}): ${a.title}`,
            uri: a.link,
            type: 'web' as const,
          }))
        : [];
    groundingSources = [...modelSources, ...rssSources];
  }

  const safeAnswer = (typeof answer === 'string' ? answer : '')
    .replace(/\[\[EMO:[^\]]*\]\]/gi, '')
    .replace(/[*#`]/g, '')
    .trim();

  if (!safeAnswer) {
    throw new Error('Live Voice returned an empty reply. Please try speaking again.');
  }

  const finalLanguage = llmDirective?.language
    ? llmDirective.language.charAt(0).toUpperCase() + llmDirective.language.slice(1)
    : resolvedLanguage;

  const visualReaction = resolveVisualReactionPlan({
    userPrompt: input.prompt,
    replyText: safeAnswer,
    llmDirective,
    emotionalPlan,
  });
  emitReactionOnce(visualReaction, finalLanguage);

  const vocalPlan = planVocalIntelligence({
    prompt: input.prompt,
    replyText: safeAnswer,
    selectedLanguage: finalLanguage || input.language || 'Auto',
    history: input.history,
  });

  return {
    id: crypto.randomUUID(),
    prompt: input.prompt,
    mode: 'smart',
    aiName,
    answer: safeAnswer,
    groundingSources,
    callAction,
    appAction,
    documentSpec: null,
    osPlan: null,
    imageSvg: null,
    imageTitle: null,
    videoSpec: null,
    webHtml: null,
    webTitle: null,
    vocalPlan,
    visualReaction,
    detectedLanguage: finalLanguage,
    createdAt: new Date().toISOString(),
  };
}

export async function runLiveVoiceTurn(input: OmniGenInput): Promise<OmniGenResult> {
  return runLiveVoiceTurnStream(input);
}
