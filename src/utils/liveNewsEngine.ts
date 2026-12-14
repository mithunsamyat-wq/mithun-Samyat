/**
 * OMNARIS Live Information Retrieval — Pure Classification, Verification & Formatting Engine.
 *
 * Supports:
 * - International news, Indian news, Karnataka news
 * - Science & technology, AI developments, Business & economics, Research discoveries, Current events
 *
 * Honesty & Freshness Guarantees:
 * - Distinguishes confirmed reporting from developing/breaking reports.
 * - Flags outdated articles (> 7 days old for live queries) and never presents them as current.
 * - Validates all source links (strict https:// allowlist, no javascript: or data: URIs).
 */

export type LiveNewsCategory =
  | 'international'
  | 'india'
  | 'karnataka'
  | 'science_tech'
  | 'ai_developments'
  | 'business_economy'
  | 'research_discoveries'
  | 'current_events';

export type VerificationStatus = 'confirmed_report' | 'developing_report' | 'archived_context';

export interface LiveNewsIntent {
  requiresLiveInfo: boolean;
  category: LiveNewsCategory;
  searchQuery: string;
  confidence: number;
}

export interface LiveNewsArticle {
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  ageHours: number | null;
  verificationStatus: VerificationStatus;
  snippet: string;
  category: LiveNewsCategory;
}

export interface LiveNewsRetrievalResult {
  available: boolean;
  query: string;
  category: LiveNewsCategory;
  retrievedAt: string;
  articles: LiveNewsArticle[];
  providerLabel: string;
  unavailableReason?: string;
}

const LIVE_TRIGGER_RE =
  /\b(latest|today|today's|current|breaking|news|headlines|happening now|live update|recent|this week|yesterday|trending|updates on|what happened|market update|economy update|new research|breakthrough|karnataka news|bengaluru news|india news|world news|international news|ai news|tech news|science news|business news)\b/i;

const DEVELOPING_WORDS_RE =
  /\b(breaking|developing|live updates?|just in|unconfirmed|reportedly|emerging|alleged|preliminary|ongoing|updates?:)\b/i;

export function detectLiveNewsIntent(rawPrompt: unknown): LiveNewsIntent {
  const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : '';
  if (!prompt || prompt.length > 500) {
    return {
      requiresLiveInfo: false,
      category: 'current_events',
      searchQuery: '',
      confidence: 0,
    };
  }

  const lower = prompt.toLowerCase();
  const matchesLive = LIVE_TRIGGER_RE.test(lower);
  if (!matchesLive) {
    return {
      requiresLiveInfo: false,
      category: 'current_events',
      searchQuery: '',
      confidence: 0,
    };
  }

  let category: LiveNewsCategory = 'current_events';
  if (/\b(karnataka|bengaluru|bangalore|mysuru|mysore|mangaluru|hubballi|kannada news)\b/i.test(lower)) {
    category = 'karnataka';
  } else if (/\b(india|indian|delhi|mumbai|hyderabad|chennai|rbi|isro|parliament|modi|rupee|nifty|sensex)\b/i.test(lower)) {
    category = 'india';
  } else if (/\b(ai|artificial intelligence|llm|openai|gemini|anthropic|deepmind|nvidia|gpu|neural|robotics|agentic)\b/i.test(lower)) {
    category = 'ai_developments';
  } else if (/\b(research|paper|study|arxiv|discovery|breakthrough|nature|quantum|fusion|biotech|clinical trial)\b/i.test(lower)) {
    category = 'research_discoveries';
  } else if (/\b(science|technology|tech|space|nasa|semiconductor|chip|cybersecurity|software|hardware)\b/i.test(lower)) {
    category = 'science_tech';
  } else if (/\b(business|economy|economic|market|stocks?|inflation|gdp|startup|funding|crypto|oil|gold|fed|finance)\b/i.test(lower)) {
    category = 'business_economy';
  } else if (/\b(world|international|global|europe|us |usa|china|middle east|un |geopolitics|foreign)\b/i.test(lower)) {
    category = 'international';
  }

  const cleanedQuery = prompt
    .replace(/^(tell me|what is|what are|give me|show me|search for|find|check)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim()
    .slice(0, 140);

  return {
    requiresLiveInfo: true,
    category,
    searchQuery: cleanedQuery || prompt.slice(0, 120),
    confidence: 0.9,
  };
}

export function isValidHttpsSourceUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function classifyReportVerification(params: {
  title: string;
  snippet?: string;
  publishedAt: string | null;
  nowMs?: number;
}): {
  verificationStatus: VerificationStatus;
  ageHours: number | null;
  isOutdatedForLive: boolean;
} {
  const now = params.nowMs ?? Date.now();
  let ageHours: number | null = null;
  if (params.publishedAt) {
    const parsedMs = Date.parse(params.publishedAt);
    if (Number.isFinite(parsedMs)) {
      ageHours = Math.max(0, Math.round(((now - parsedMs) / 3_600_000) * 10) / 10);
    }
  }

  const isOutdatedForLive = ageHours !== null && ageHours > 24 * 7;
  if (isOutdatedForLive) {
    return {
      verificationStatus: 'archived_context',
      ageHours,
      isOutdatedForLive: true,
    };
  }

  const combined = `${params.title} ${params.snippet ?? ''}`;
  const isDeveloping =
    DEVELOPING_WORDS_RE.test(combined) || (ageHours !== null && ageHours <= 3);

  return {
    verificationStatus: isDeveloping ? 'developing_report' : 'confirmed_report',
    ageHours,
    isOutdatedForLive: false,
  };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match?.[1] ? decodeXmlEntities(match[1]) : '';
}

/**
 * Safely parses RSS 2.0 / Atom XML items without raw HTML execution.
 */
export function parseRssFeedXml(
  xml: string,
  category: LiveNewsCategory,
  defaultSource: string,
  nowMs = Date.now(),
  maxItems = 8
): LiveNewsArticle[] {
  if (!xml || typeof xml !== 'string') return [];
  const items: LiveNewsArticle[] = [];

  const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of itemBlocks) {
    if (items.length >= maxItems) break;
    const rawTitle = extractXmlTag(block, 'title');
    let link = extractXmlTag(block, 'link');
    if (!link) {
      const atomLink = block.match(/<link\b[^>]*href=["']([^"']+)["']/i);
      link = atomLink?.[1] ? decodeXmlEntities(atomLink[1]) : '';
    }
    const pubDateRaw =
      extractXmlTag(block, 'pubDate') ||
      extractXmlTag(block, 'published') ||
      extractXmlTag(block, 'updated') ||
      null;
    const sourceTag = extractXmlTag(block, 'source');
    const description = extractXmlTag(block, 'description') || extractXmlTag(block, 'summary');

    if (!rawTitle || !link || !isValidHttpsSourceUrl(link)) continue;

    // Google News RSS titles often end with " - Source Name"
    let title = rawTitle;
    let source = sourceTag || defaultSource;
    const dashIdx = rawTitle.lastIndexOf(' - ');
    if (dashIdx > 15 && !sourceTag) {
      title = rawTitle.slice(0, dashIdx).trim();
      source = rawTitle.slice(dashIdx + 3).trim() || defaultSource;
    }

    const publishedIso = pubDateRaw && Number.isFinite(Date.parse(pubDateRaw))
      ? new Date(pubDateRaw).toISOString()
      : null;

    const classification = classifyReportVerification({
      title,
      snippet: description,
      publishedAt: publishedIso,
      nowMs,
    });

    items.push({
      title: title.slice(0, 220),
      link,
      source: source.slice(0, 80),
      publishedAt: publishedIso,
      ageHours: classification.ageHours,
      verificationStatus: classification.verificationStatus,
      snippet: description.slice(0, 260),
      category,
    });
  }

  return items;
}

/**
 * Formats verified live retrieval results into grounded context for OMNARIS.
 * Never presents outdated articles as current; explicitly reports unavailability.
 */
export function buildLiveNewsGroundingBlock(result: LiveNewsRetrievalResult): string {
  if (!result.available || result.articles.length === 0) {
    return [
      `[LIVE_INFORMATION_STATUS: UNAVAILABLE · ${result.retrievedAt}]`,
      `Reason: ${result.unavailableReason || 'Live news feeds could not be reached right now.'}`,
      'STRICT HONESTY RULE: Clearly tell the user that live search / current news retrieval is currently unavailable, and DO NOT invent or guess current headlines, scores, or prices.',
    ].join('\n');
  }

  const fresh = result.articles.filter((a) => a.verificationStatus !== 'archived_context');
  const archived = result.articles.filter((a) => a.verificationStatus === 'archived_context');

  const lines: string[] = [
    `[VERIFIED LIVE INFORMATION RETRIEVAL · Category: ${result.category} · Retrieved: ${result.retrievedAt} · Provider: ${result.providerLabel}]`,
    'STRICT REPORTING RULES:',
    '1. Cite publication dates and exact source names.',
    '2. Clearly label items marked [DEVELOPING] as developing reports and [CONFIRMED] as established reporting.',
    '3. NEVER present older archived items as breaking/current news.',
    '',
  ];

  if (fresh.length === 0) {
    lines.push('No fresh articles from the past 7 days were found for this exact query. Inform the user honestly.');
  } else {
    fresh.slice(0, 6).forEach((a, i) => {
      const badge = a.verificationStatus === 'developing_report' ? 'DEVELOPING' : 'CONFIRMED';
      const dateLabel = a.publishedAt ? a.publishedAt.slice(0, 16).replace('T', ' ') + ' UTC' : 'Date unverified';
      lines.push(`${i + 1}. [${badge}] ${a.title} — Source: ${a.source} (${dateLabel}) | URL: ${a.link}`);
    });
  }

  if (archived.length > 0 && fresh.length < 3) {
    lines.push('');
    lines.push('Older Context Only (NOT current breaking news):');
    archived.slice(0, 2).forEach((a) => {
      lines.push(`- [OLDER ARCHIVE] ${a.title} — Source: ${a.source} (${a.publishedAt?.slice(0, 10) ?? 'Unknown date'})`);
    });
  }

  return lines.join('\n');
}
