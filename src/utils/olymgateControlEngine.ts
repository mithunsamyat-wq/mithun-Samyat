/**
 * OMNARIS Internal OlymGate Application Control Engine — Pure Intent Recognition,
 * Command Router & Two-Tier Permission Guard.
 *
 * Understands BOTH typed and spoken user commands and routes them to real
 * OlymGate workspace sections, Settings, Portfolio Intelligence, Documents,
 * and Mentor/Investor Discovery APIs (zero brittle screen-coordinate hacks!).
 *
 * Permission Tiers:
 * - low_risk (auto-execute): Navigation, reading permitted user portfolio/projects/documents,
 *   searching verified mentors & investors.
 * - confirmation_required (explicit user approval): Editing/publishing portfolio or profile,
 *   sending connection requests, sending messages, or any externally visible/destructive change.
 */

import type { EcosystemSection } from '../types/olymgate.ts';

export type OlymGateControlIntentType =
  | 'navigate_workspace'
  | 'open_settings'
  | 'read_portfolio_summary'
  | 'summarize_latest_project'
  | 'improve_portfolio_description'
  | 'list_projects'
  | 'search_mentors'
  | 'search_investors'
  | 'show_messages'
  | 'search_documents'
  | 'prepare_connection_request'
  | 'update_portfolio_entry'
  | 'send_external_message'
  | 'unknown_app_command';

export type ControlPermissionTier = 'low_risk' | 'confirmation_required';

export interface ParsedControlCommand {
  matched: boolean;
  intent: OlymGateControlIntentType;
  permissionTier: ControlPermissionTier;
  requiresAuth: boolean;
  requiresConfirmation: boolean;
  targetSection?: EcosystemSection;
  openSettings?: boolean;
  searchQuery?: string;
  targetName?: string;
  proposedText?: string;
  spokenFeedback: string;
  actionLabel: string;
}

export interface ControlActionAuditEntry {
  id: string;
  userUid: string;
  intent: OlymGateControlIntentType;
  commandText: string;
  permissionTier: ControlPermissionTier;
  status: 'executed' | 'awaiting_confirmation' | 'confirmed_executed' | 'cancelled' | 'denied' | 'unrecognized';
  summary: string;
  timestamp: string;
}

function cleanInput(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
}

function extractFilterAfter(text: string, regex: RegExp): string {
  const m = text.match(regex);
  return (m?.[1] ?? '').replace(/[?.!]+$/, '').trim().slice(0, 100);
}

/**
 * Deterministic natural-language command parser for OlymGate app control.
 * Handles both typed chat prompts and spoken live voice commands cleanly.
 */
export function parseOlymGateControlCommand(rawText: unknown): ParsedControlCommand | null {
  const text = cleanInput(rawText);
  if (!text || text.length > 260) return null;
  const lower = text.toLowerCase();

  // --- Confirmation-Required / Externally Visible or Mutating Actions ---

  // 1) Prepare / send mentor or investor connection request
  if (
    /\b(connect me with|send (?:a )?connection request|request mentorship from|message mentor|reach out to investor)\b/i.test(
      lower
    )
  ) {
    const targetName = extractFilterAfter(
      text,
      /(?:connect me with|connection request to|mentorship from|message mentor|reach out to investor)\s+(.+)$/i
    );
    return {
      matched: true,
      intent: 'prepare_connection_request',
      permissionTier: 'confirmation_required',
      requiresAuth: true,
      requiresConfirmation: true,
      targetSection: 'discover',
      targetName: targetName || undefined,
      spokenFeedback: targetName
        ? `I prepared a connection request for ${targetName}. Please confirm before I send it.`
        : 'I can prepare a connection request for you. Please confirm who you want to connect with before I send anything.',
      actionLabel: 'Prepare Connection Request (Approval Required)',
    };
  }

  // 2) Update / publish portfolio or project description
  if (
    /\b(update|edit|change|publish|delete|remove)\b.*\b(my portfolio|portfolio description|my project|project description)\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      intent: 'update_portfolio_entry',
      permissionTier: 'confirmation_required',
      requiresAuth: true,
      requiresConfirmation: true,
      targetSection: 'portfolio',
      proposedText: text,
      spokenFeedback:
        'Updating or modifying your portfolio requires your confirmation first. Review the proposed change and tap Confirm to apply it.',
      actionLabel: 'Modify Portfolio (Approval Required)',
    };
  }

  // 3) Send direct message inside OlymGate (externally visible)
  if (/\b(send (?:a )?(?:direct )?message to|post publicly|publish (?:a )?post)\b/i.test(lower)) {
    const targetName = extractFilterAfter(text, /(?:message to)\s+([a-zA-Z0-9 _-]{2,40})/i);
    return {
      matched: true,
      intent: 'send_external_message',
      permissionTier: 'confirmation_required',
      requiresAuth: true,
      requiresConfirmation: true,
      targetSection: 'nexus',
      targetName: targetName || undefined,
      proposedText: text,
      spokenFeedback:
        'Sending messages or publishing content is externally visible, so please review and confirm before I send it.',
      actionLabel: 'Send Message / Publish (Approval Required)',
    };
  }

  // --- Low-Risk Portfolio, Project, Document, Mentor & Investor Intelligence ---

  // 4) Summarize latest project or explain projects
  if (
    /\b(summari[sz]e|explain|review|read)\b.*\b(my latest project|my projects?|my portfolio|portfolio projects?)\b/i.test(
      lower
    )
  ) {
    const isLatest = /\blatest\b/i.test(lower);
    return {
      matched: true,
      intent: isLatest ? 'summarize_latest_project' : 'read_portfolio_summary',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'portfolio',
      spokenFeedback: isLatest
        ? 'Checking your latest project in OlymGate now.'
        : 'Reading your OlymGate portfolio and project summary.',
      actionLabel: isLatest ? 'Summarize Latest Project' : 'Read Portfolio Summary',
    };
  }

  // 5) Help improve portfolio description (read + suggestion, no auto-mutation)
  if (/\b(improve|polish|rewrite|strengthen|help with)\b.*\b(portfolio|project description|bio)\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'improve_portfolio_description',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'portfolio',
      spokenFeedback: 'Reviewing your portfolio entries so I can suggest sharper descriptions for your approval.',
      actionLabel: 'Suggest Portfolio Improvements',
    };
  }

  // 6) Search / Find AI, technology, or startup mentors
  if (
    /\b(search|find|match|recommend|suggest|show)\b.*\b(mentors?|advisors?)\b/i.test(lower) &&
    !/\bopen (?:the )?mentor(?:s|ship)? section\b/i.test(lower)
  ) {
    const specialty =
      extractFilterAfter(text, /(?:for|matching)\s+(.+?)\s+mentors?/i) ||
      extractFilterAfter(text, /\b(ai|artificial intelligence|technology|tech|startup|engineering|robotics|finance|design|biology|physics)\s+mentors?/i) ||
      extractFilterAfter(text, /mentors?\s+(?:in|for|about|who know)\s+(.+)$/i);
    return {
      matched: true,
      intent: 'search_mentors',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'discover',
      searchQuery: specialty || '',
      spokenFeedback: specialty
        ? `Searching OlymGate for ${specialty} mentors and matching them to your profile.`
        : 'Searching verified mentors in OlymGate for you.',
      actionLabel: specialty ? `Search Mentors: ${specialty}` : 'Search OlymGate Mentors',
    };
  }

  // 7) Search / Find relevant investors
  if (/\b(search|find|discover|show|match|recommend)\b.*\b(investors?|angels?|vcs?|funding partners?)\b/i.test(lower)) {
    const query =
      extractFilterAfter(text, /(?:investors?\s+(?:for|in))\s+(.+)$/i) ||
      extractFilterAfter(text, /(?:for)\s+(.+?)\s+investors?/i);
    return {
      matched: true,
      intent: 'search_investors',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'launchpad',
      searchQuery: query || '',
      spokenFeedback: 'Checking OlymGate Launchpad and verified investor profiles for relevant matches.',
      actionLabel: 'Discover Relevant Investors',
    };
  }

  // 8) Find / open uploaded documents or resources
  if (/\b(open|show|find|search|list)\b.*\b(my )?(uploaded )?(documents?|files?|notes?|resources?)\b/i.test(lower)) {
    const query = extractFilterAfter(text, /(?:documents?|files?|notes?)\s+(?:about|for|named)\s+(.+)$/i);
    return {
      matched: true,
      intent: 'search_documents',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'learning',
      searchQuery: query || '',
      spokenFeedback: 'Checking your OlymGate documents and knowledge resources.',
      actionLabel: 'Find Uploaded Documents',
    };
  }

  // --- Low-Risk Direct OlymGate Workspace Navigation ---

  // 9) Open Settings
  if (/^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:my\s+|app\s+)?settings\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'open_settings',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      openSettings: true,
      spokenFeedback: 'Opening your OlymGate settings.',
      actionLabel: 'Open Settings',
    };
  }

  // 10) Open Portfolio
  if (/^(?:please\s+)?(?:open|show|go to|take me to|view)\s+(?:my\s+)?(?:3d\s+)?portfolio\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'navigate_workspace',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'portfolio',
      spokenFeedback: 'Opening your portfolio.',
      actionLabel: 'Open Portfolio',
    };
  }

  // 11) Open Dashboard / Home
  if (/^(?:please\s+)?(?:open|show|go to|take me to|view)\s+(?:my\s+)?(?:dashboard|home(?:\s+page)?)\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'navigate_workspace',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'home',
      spokenFeedback: 'Taking you to your OlymGate dashboard.',
      actionLabel: 'Open Dashboard',
    };
  }

  // 12) Show Profile
  if (/^(?:please\s+)?(?:open|show|go to|take me to|view)\s+(?:my\s+)?profile\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'navigate_workspace',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'profile',
      spokenFeedback: 'Opening your profile.',
      actionLabel: 'Show Profile',
    };
  }

  // 13) Show Projects
  if (/^(?:please\s+)?(?:open|show|go to|take me to|list|view)\s+(?:my\s+)?projects?\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'list_projects',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'create',
      spokenFeedback: 'Opening your projects and retrieving your saved project list.',
      actionLabel: 'Show Projects',
    };
  }

  // 14) Open Mentor Section
  if (/^(?:please\s+)?(?:open|show|go to|take me to|view)\s+(?:the\s+)?mentor(?:s|ship)?(?:\s+section|\s+hub|\s+page)?\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'navigate_workspace',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'discover',
      spokenFeedback: 'Opening the OlymGate mentor and discovery section.',
      actionLabel: 'Open Mentor Section',
    };
  }

  // 15) Show Messages / NEXUS
  if (/^(?:please\s+)?(?:open|show|go to|take me to|check)\s+(?:my\s+)?(?:messages?|inbox|chats?|nexus)\b/i.test(lower)) {
    return {
      matched: true,
      intent: 'show_messages',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      targetSection: 'nexus',
      spokenFeedback: 'Opening your OlymGate NEXUS messages.',
      actionLabel: 'Show Messages',
    };
  }

  // 16) Other OlymGate workspaces (Launchpad, Universal Lab, Study Rooms, Skills Arena, Missions, Marketplace, Learn, Connect)
  const workspacePairs: Array<{ re: RegExp; section: EcosystemSection; label: string }> = [
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?launchpad\b/i, section: 'launchpad', label: 'Launchpad' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?(?:3d\s+)?(?:universal\s+)?lab\b/i, section: 'universal-lab', label: 'Universal 3D Lab' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?study\s+rooms?\b/i, section: 'study-rooms', label: 'Study Rooms' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?skills?\s+arena\b/i, section: 'skills-arena', label: 'Skills Arena' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:my\s+)?missions?\b/i, section: 'missions', label: 'Missions' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?marketplace\b/i, section: 'marketplace', label: 'Marketplace' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?ai\s+tutor(?:ing)?\b/i, section: 'ai-tutoring', label: 'AI Tutoring' },
    { re: /^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:the\s+)?connect(?:ions?)?\b/i, section: 'connections', label: 'Connect' },
  ];

  for (const wp of workspacePairs) {
    if (wp.re.test(lower)) {
      return {
        matched: true,
        intent: 'navigate_workspace',
        permissionTier: 'low_risk',
        requiresAuth: false,
        requiresConfirmation: false,
        targetSection: wp.section,
        spokenFeedback: `Opening ${wp.label} in OlymGate.`,
        actionLabel: `Open ${wp.label}`,
      };
    }
  }

  // 17) Graceful unknown internal OlymGate command detector (e.g. "open olymgate billing vault")
  if (/^(?:please\s+)?(?:open|show|go to|take me to)\s+(?:my\s+|the\s+)?olymgate\s+.+/i.test(lower)) {
    return {
      matched: true,
      intent: 'unknown_app_command',
      permissionTier: 'low_risk',
      requiresAuth: false,
      requiresConfirmation: false,
      spokenFeedback:
        'I did not recognize that specific OlymGate section. You can ask me to open your portfolio, dashboard, profile, settings, projects, mentors, investors, messages, or uploaded documents.',
      actionLabel: 'Unrecognized App Command',
    };
  }

  return null;
}

/**
 * Pure relevance scorer matching a user's project/skills/query against real OlymGate mentors.
 */
export function scoreMentorRelevance(params: {
  mentor: {
    id: number;
    mentorName: string;
    expertise: string;
    organization: string;
    bio: string;
    availability: string;
    verified: boolean;
  };
  query?: string;
  userSkills?: string[];
  userProjectFields?: string[];
}): { score: number; reasons: string[] } {
  const haystack = `${params.mentor.expertise} ${params.mentor.organization} ${params.mentor.bio}`.toLowerCase();
  let score = params.mentor.verified ? 25 : 10;
  const reasons: string[] = [];

  if (params.mentor.verified) {
    reasons.push('Verified OlymGate mentor');
  }

  const queryTerms = (params.query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  const matchedQuery: string[] = [];
  for (const term of queryTerms) {
    if (haystack.includes(term)) {
      score += 30;
      matchedQuery.push(term);
    }
  }
  if (matchedQuery.length > 0) {
    reasons.push(`Matches your search (${matchedQuery.slice(0, 3).join(', ')})`);
  }

  const projectMatches = (params.userProjectFields ?? []).filter((f) =>
    f.trim().length >= 2 && haystack.includes(f.toLowerCase().trim())
  );
  if (projectMatches.length > 0) {
    score += 25;
    reasons.push(`Aligned with your project domain (${projectMatches[0]})`);
  }

  const skillMatches = (params.userSkills ?? []).filter((s) =>
    s.trim().length >= 2 && haystack.includes(s.toLowerCase().trim())
  );
  if (skillMatches.length > 0) {
    score += 15;
    reasons.push(`Relevant to your skills (${skillMatches.slice(0, 2).join(', ')})`);
  }

  if (reasons.length === 0) {
    reasons.push(`Expertise in ${params.mentor.expertise}`);
  }

  return { score, reasons };
}
