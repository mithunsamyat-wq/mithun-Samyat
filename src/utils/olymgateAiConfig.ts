import type { LocalMapVisualSpec } from './localOfflineMaps.ts';
import type { AppActionSpec } from './omnarisAppActions.ts';
import type { ComputeTraceSummary } from './omnarisComputeArchitecture.ts';
import type { VocalIntelligencePlan } from './omnarisVocalIntelligenceEngine.ts';
import { resolveCanonicalVoiceId } from './liveVoiceIdentity.ts';

export type AppearanceMode = 'dark' | 'light';

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
  softBg: string;
}

export interface PersonalAiPreferences {
  aiName: string;
  appearance: AppearanceMode;
  accentHex: string;
  voiceName: string;
  customInstructions: string;
}

export type CreationMode =
  | 'smart'
  | 'all'
  | 'document'
  | 'doubt'
  | 'os'
  | 'image'
  | 'video'
  | 'web';

export type StudioNavSection = 'chat' | 'os' | 'documents' | 'doubt';

export interface VideoSceneFrame {
  title: string;
  subtitle: string;
  visualPrompt: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  motionStyle: 'orbit' | 'zoom' | 'wave' | 'rise';
  durationSec: number;
}

export interface GeneratedVideoSpec {
  title: string;
  tagline: string;
  narration: string;
  aspectRatio: '16:9';
  scenes: VideoSceneFrame[];
}

export interface ReadyDocumentSpec {
  title: string;
  category: string;
  summary: string;
  markdownBody: string;
  filenameBase: string;
}

export interface OsActionStep {
  id: string;
  app: string;
  action: string;
  commandOrDetail: string;
  status: 'ready' | 'done';
  launchUrl?: string;
}

export interface MeetingBriefSpec {
  meetingTitle: string;
  joinUrl: string;
  agenda: string[];
  talkingPoints: string[];
  quickDoubtFaq: Array<{ question: string; answer: string }>;
}

export interface OsControlPlan {
  objective: string;
  targetApps: string[];
  steps: OsActionStep[];
  meetingPrep?: MeetingBriefSpec;
  macShellScript: string;
  windowsPsScript: string;
}

export interface SavedContact {
  id: string;
  label: string;
  phone: string;
}

export interface CallActionSpec {
  contactLabel: string;
  phoneNumber: string;
  telUri: string;
  smsUri: string;
  whatsappUrl: string;
  autoSaved: boolean;
}

export interface GroundingSourceItem {
  type: 'web' | 'maps';
  title: string;
  uri: string;
  snippet?: string;
}

export interface OmniGenResult {
  id: string;
  threadId?: string;
  threadTitle?: string;
  prompt: string;
  mode: CreationMode;
  aiName: string;
  modelUsed?: string;
  modelLabel?: string;
  answer: string;
  groundingSources?: GroundingSourceItem[];
  localMapSpec?: LocalMapVisualSpec | null;
  callAction?: CallActionSpec | null;
  appAction?: AppActionSpec | null;
  documentSpec: ReadyDocumentSpec | null;
  osPlan: OsControlPlan | null;
  imageSvg: string | null;
  imageTitle: string | null;
  videoSpec: GeneratedVideoSpec | null;
  webHtml: string | null;
  webTitle: string | null;
  computeTrace?: ComputeTraceSummary | null;
  vocalPlan?: VocalIntelligencePlan | null;
  visualReaction?: import('./omnarisVisualReactionEngine').VisualReactionPlan | null;
  detectedLanguage?: string | null;
  createdAt: string;
}

export interface ChatTurnRecord {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: CreationMode;
  modelLabel?: string;
  attachmentName?: string;
  result?: OmniGenResult;
  createdAt: string;
}

export interface ChatThreadSummary {
  threadId: string;
  title: string;
  preview: string;
  messageCount: number;
  updatedAt: string;
}

export const OLYMGATE_BRAND_NAME = 'OlymGate';

export const OLYMGATE_LOGO_URL = '/olymgate-logo-512.png';

export const OMNARIS_BRAND_NAME = 'Omnaris';

export const OMNARIS_LOGO_URL = '/assets/omnaris-bird-gemini.png';

export const OMNARIS_TAGLINE = 'Conversational Intelligence';

export const OLYMGATE_ATTRIBUTION = 'Powered by Morpheous Rockefeller';

export const OLYMGATE_CHAT_DISCLAIMER =
  'OlymGate can make mistakes, but not distractions.';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'olymgate-orange', label: 'Olym Orange', hex: '#ff6b00', softBg: 'rgba(255, 107, 0, 0.14)' },
  { id: 'gemini-blue', label: 'Cobalt Blue', hex: '#4285f4', softBg: 'rgba(66, 133, 244, 0.14)' },
  { id: 'emerald', label: 'Emerald', hex: '#10a37f', softBg: 'rgba(16, 163, 127, 0.14)' },
  { id: 'violet', label: 'Indigo Violet', hex: '#8b5cf6', softBg: 'rgba(139, 92, 246, 0.14)' },
  { id: 'rose', label: 'Crimson Rose', hex: '#f43f5e', softBg: 'rgba(244, 63, 94, 0.14)' },
  { id: 'amber', label: 'Solar Amber', hex: '#f59e0b', softBg: 'rgba(245, 158, 11, 0.14)' },
  { id: 'cyber-cyan', label: 'Cyber Cyan', hex: '#06b6d4', softBg: 'rgba(6, 182, 212, 0.14)' },
  { id: 'royal-gold', label: 'Royal Gold', hex: '#eab308', softBg: 'rgba(234, 179, 8, 0.14)' },
  { id: 'neon-mint', label: 'Neon Mint', hex: '#14b8a6', softBg: 'rgba(20, 184, 166, 0.14)' },
  { id: 'plasma-magenta', label: 'Magenta', hex: '#d946ef', softBg: 'rgba(217, 70, 239, 0.14)' },
  { id: 'electric-lime', label: 'Electric Lime', hex: '#84cc16', softBg: 'rgba(132, 204, 22, 0.14)' },
  { id: 'sunset-coral', label: 'Sunset Coral', hex: '#fb7185', softBg: 'rgba(251, 113, 133, 0.14)' },
];

export const DEFAULT_AI_PREFERENCES: PersonalAiPreferences = {
  aiName: OMNARIS_BRAND_NAME,
  appearance: 'dark',
  accentHex: '#ff6b00',
  voiceName: 'Kore',
  customInstructions: '',
};



export function sanitizeAiName(raw: string | undefined | null): string {
  const cleaned = (raw ?? '')
    .replace(/[|<>]/g, '')
    .replace(/\bolymgate\s+ai\b/gi, OMNARIS_BRAND_NAME)
    .trim()
    .slice(0, 36);
  if (!cleaned || /^olymgate$/i.test(cleaned)) {
    return OMNARIS_BRAND_NAME;
  }
  return cleaned;
}

export function isValidHexColor(hex: string | undefined | null): boolean {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHexColor(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned.startsWith('#')) cleaned = `#${cleaned}`;
  if (/^#[0-9a-f]{3}$/.test(cleaned)) {
    cleaned = `#${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}${cleaned[3]}${cleaned[3]}`;
  }
  return /^#[0-9a-f]{6}$/.test(cleaned) ? cleaned : null;
}

export function hexToSoftBg(hex: string, alpha = 0.14): string {
  const norm = normalizeHexColor(hex) ?? DEFAULT_AI_PREFERENCES.accentHex;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Serializes user OlymGate studio preferences into users.themePreset
 * so dark/light mode, accent color, voice, and custom name persist in PostgreSQL.
 */
export function serializePersonalAiPrefs(prefs: Partial<PersonalAiPreferences>): string {
  const aiName = sanitizeAiName(prefs.aiName);
  const appearance: AppearanceMode = prefs.appearance === 'light' ? 'light' : 'dark';
  const accentHex = isValidHexColor(prefs.accentHex)
    ? prefs.accentHex!.trim().toLowerCase()
    : DEFAULT_AI_PREFERENCES.accentHex;
  const voiceName = resolveCanonicalVoiceId(prefs.voiceName, DEFAULT_AI_PREFERENCES.voiceName as 'Kore');

  return `ogv3|${appearance}|${accentHex}|${voiceName}|${aiName}`;
}

export function parsePersonalAiPrefs(raw: string | undefined | null): PersonalAiPreferences {
  if (!raw || typeof raw !== 'string') {
    return { ...DEFAULT_AI_PREFERENCES };
  }

  if (raw.startsWith('ogv3|')) {
    const parts = raw.split('|');
    const appearance: AppearanceMode = parts[1] === 'light' ? 'light' : 'dark';
    const hexPart = parts[2];
    const voicePart = parts[3];
    const namePart = parts.slice(4).join(' ');

    return {
      appearance,
      accentHex: isValidHexColor(hexPart) ? hexPart.toLowerCase() : DEFAULT_AI_PREFERENCES.accentHex,
      voiceName: resolveCanonicalVoiceId(voicePart, DEFAULT_AI_PREFERENCES.voiceName as 'Kore'),
      aiName: sanitizeAiName(namePart),
      customInstructions: '',
    };
  }

  if (raw.startsWith('ogv2|')) {
    const parts = raw.split('|');
    const hexPart = parts[2];
    const voicePart = parts[3];
    const namePart = parts.slice(4).join(' ');
    return {
      appearance: 'dark',
      accentHex: isValidHexColor(hexPart) ? hexPart.toLowerCase() : DEFAULT_AI_PREFERENCES.accentHex,
      voiceName: resolveCanonicalVoiceId(voicePart, DEFAULT_AI_PREFERENCES.voiceName as 'Kore'),
      aiName: sanitizeAiName(namePart),
      customInstructions: '',
    };
  }

  return { ...DEFAULT_AI_PREFERENCES };
}

export interface AnyAgeOnboardingInput {
  fullName: string;
  age: number;
  parentApproved: boolean;
  skills: string[];
  careerGoal: string;
  aiName: string;
}

export interface AnyAgeValidationResult {
  valid: boolean;
  error?: string;
  requiresParentApproval: boolean;
}

export function validateAnyAgeOnboarding(input: AnyAgeOnboardingInput): AnyAgeValidationResult {
  const name = input.fullName.trim();
  if (name.length < 2) {
    return {
      valid: false,
      requiresParentApproval: false,
      error: 'Please enter your name to continue.',
    };
  }

  if (!Number.isInteger(input.age) || input.age < 1 || input.age > 120) {
    return {
      valid: false,
      requiresParentApproval: false,
      error: 'Please enter a valid age.',
    };
  }

  const requiresParentApproval = input.age < 18;
  if (requiresParentApproval && !input.parentApproved) {
    return {
      valid: false,
      requiresParentApproval: true,
      error: 'Please confirm parent or guardian approval to continue.',
    };
  }

  const cleanAiName = sanitizeAiName(input.aiName);
  if (!cleanAiName) {
    return {
      valid: false,
      requiresParentApproval,
      error: 'Please choose a name.',
    };
  }

  return { valid: true, requiresParentApproval };
}

export interface ResolvedPipelines {
  text: boolean;
  document: boolean;
  os: boolean;
  image: boolean;
  video: boolean;
  web: boolean;
}

/**
 * Resolves which parallel creation pipelines run concurrently for a prompt and mode.
 */
export function resolveParallelPipelines(
  prompt: string,
  mode: CreationMode
): ResolvedPipelines {
  if (mode === 'all') {
    return { text: true, document: true, os: false, image: true, video: true, web: true };
  }
  if (mode === 'document') {
    return { text: true, document: true, os: false, image: false, video: false, web: false };
  }
  if (mode === 'os') {
    return { text: true, document: true, os: true, image: false, video: false, web: false };
  }
  if (mode === 'doubt') {
    return { text: true, document: false, os: false, image: false, video: false, web: false };
  }
  if (mode === 'image') {
    return { text: true, document: false, os: false, image: true, video: false, web: false };
  }
  if (mode === 'video') {
    return { text: true, document: false, os: false, image: false, video: true, web: false };
  }
  if (mode === 'web') {
    return { text: true, document: false, os: false, image: false, video: false, web: true };
  }

  // Smart auto-routing (Gemini + ChatGPT unified intelligence)
  const lower = prompt.toLowerCase();
  const wantsImage = /\b(image|picture|photo|poster|logo|art|illustration|draw|artwork|visual|portrait)\b/.test(lower);
  const wantsVideo = /\b(video|reel|animation|movie|clip|trailer|motion|storyboard)\b/.test(lower);
  const wantsWeb = /\b(website|web page|webpage|landing page|html|web app|portfolio site)\b/.test(lower);
  const wantsDoc = /\b(document|resume|cv|report|letter|proposal|essay|notes|deck|pdf|doc|ready)\b/.test(lower);
  const wantsOs = /\b(open app|control|launch|os|meeting|inmeet|in-meet|google meet|zoom|automate|workflow|organize files|desktop|apps)\b/.test(lower);

  return {
    text: true,
    document: wantsDoc,
    os: wantsOs,
    image: wantsImage,
    video: wantsVideo,
    web: wantsWeb,
  };
}

export function sanitizeGeneratedSvg(rawSvg: string | null | undefined): string | null {
  if (!rawSvg || typeof rawSvg !== 'string') return null;
  const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, '');
  svg = svg.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  svg = svg.replace(/javascript:/gi, '');

  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 960 600"');
  }
  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

export function buildSafeFilename(raw: string, fallback = 'olymgate-file'): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || fallback;
}

export function buildWordDocHtml(doc: ReadyDocumentSpec): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlBody = doc.markdownBody
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('### ')) return `<h3>${esc(trimmed.slice(4))}</h3>`;
      if (trimmed.startsWith('## ')) return `<h2>${esc(trimmed.slice(3))}</h2>`;
      if (trimmed.startsWith('# ')) return `<h1>${esc(trimmed.slice(2))}</h1>`;
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        return `<p style="margin-left:18px;">&#8226; ${esc(trimmed.slice(2))}</p>`;
      }
      if (!trimmed) return '<br/>';
      return `<p>${esc(trimmed)}</p>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(doc.title)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #111827; line-height: 1.55; max-width: 780px; margin: 36px auto; }
  h1 { font-size: 24pt; color: #0f172a; border-bottom: 2px solid #ff6b00; padding-bottom: 6px; }
  h2 { font-size: 16pt; color: #1e293b; margin-top: 22px; }
  h3 { font-size: 13pt; color: #334155; margin-top: 16px; }
  .meta { font-size: 10pt; color: #64748b; margin-bottom: 18px; }
</style>
</head>
<body>
  <h1>${esc(doc.title)}</h1>
  <div class="meta">${esc(doc.category)} · Prepared by OlymGate</div>
  ${htmlBody}
</body>
</html>`;
}

export function deriveThreadTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  return cleaned.length > 48 ? `${cleaned.slice(0, 45)}...` : cleaned;
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return hasPlus ? `+${digits}` : digits;
}

const RELATION_ALIASES: Record<string, string[]> = {
  Father: ['father', 'dad', 'papa', 'appa', 'baba'],
  Mother: ['mother', 'mom', 'mama', 'amma', 'mummy'],
  Brother: ['brother', 'bro'],
  Sister: ['sister', 'sis'],
  Doctor: ['doctor', 'dr'],
  Boss: ['boss', 'manager'],
};

/**
 * Detects natural-language phone calling commands such as:
 * - "call my father +91 9876543210"
 * - "dial 98765 43210"
 * - "call dad" (resolves against saved contacts)
 */
export function detectCallIntent(
  prompt: string,
  savedContacts: SavedContact[] = []
): CallActionSpec | null {
  const cleaned = prompt.trim();
  if (!cleaned) return null;

  const isCallRequest = /\b(call|dial|ring|phone)\b/i.test(cleaned);
  if (!isCallRequest) return null;

  // Match an explicit phone number (7 to 15 digits with optional +, spaces, hyphens, parens)
  const phoneMatch = cleaned.match(/(\+?\d[\d\s\-()]{6,18}\d)/);
  const explicitPhone = phoneMatch ? normalizePhoneNumber(phoneMatch[1]) : '';

  // Try to detect contact label from the prompt (e.g., "my father", "mom", or named contact)
  let detectedLabel = '';
  const lower = cleaned.toLowerCase();

  for (const [canonical, aliases] of Object.entries(RELATION_ALIASES)) {
    if (aliases.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(lower))) {
      detectedLabel = canonical;
      break;
    }
  }

  // Check if prompt mentions any saved contact by name
  let matchedContact: SavedContact | undefined;
  for (const c of savedContacts) {
    const labelLower = c.label.trim().toLowerCase();
    if (!labelLower) continue;
    if (lower.includes(labelLower)) {
      matchedContact = c;
      break;
    }
    // Also match relation aliases (e.g. saved contact "Dad" when user says "father")
    if (detectedLabel) {
      const aliases = RELATION_ALIASES[detectedLabel] ?? [];
      if (aliases.includes(labelLower) || labelLower === detectedLabel.toLowerCase()) {
        matchedContact = c;
        break;
      }
    }
  }

  if (!detectedLabel && !matchedContact) {
    const namedMatch = cleaned.match(
      /\b(?:call|dial|ring|phone)\s+(?:my\s+)?([a-zA-Z][a-zA-Z\s]{1,24}?)(?:\s+(?:at|on|number|no\.?|\+?\d)|$)/i
    );
    if (namedMatch?.[1]) {
      const candidate = namedMatch[1]
        .replace(/\b(this|the|number|phone|now|please|immediately)\b/gi, '')
        .trim();
      if (candidate.length >= 2) {
        detectedLabel = candidate.replace(/\b\w/g, (ch) => ch.toUpperCase());
      }
    }
  }

  const finalPhone = explicitPhone || (matchedContact ? normalizePhoneNumber(matchedContact.phone) : '');
  if (!finalPhone) return null;

  const contactLabel = matchedContact?.label || detectedLabel || 'Phone Call';
  const waDigits = finalPhone.replace(/\D/g, '');

  return {
    contactLabel,
    phoneNumber: finalPhone,
    telUri: `tel:${finalPhone}`,
    smsUri: `sms:${finalPhone}`,
    whatsappUrl: `https://wa.me/${waDigits}`,
    autoSaved: Boolean(explicitPhone && contactLabel !== 'Phone Call' && !matchedContact),
  };
}

