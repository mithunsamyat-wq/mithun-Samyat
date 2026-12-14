import { normalizePhoneNumber, type SavedContact } from './olymgateAiConfig.ts';

export type SupportedAppId =
  | 'whatsapp'
  | 'youtube'
  | 'instagram'
  | 'x'
  | 'spotify'
  | 'maps'
  | 'gmail'
  | 'calendar'
  | 'telegram'
  | 'linkedin'
  | 'github'
  | 'meet'
  | 'google';

export type AppActionType =
  | 'open_app'
  | 'send_message'
  | 'search_app'
  | 'compose_email'
  | 'open_maps';

export interface AppActionSpec {
  appId: SupportedAppId;
  appName: string;
  actionType: AppActionType;
  launchUrl: string;
  recipientLabel?: string;
  recipientPhone?: string;
  prefilledMessage?: string;
  query?: string;
  summary: string;
  primaryButtonLabel: string;
}

export interface LiveResearchIntent {
  needsLiveSearch: boolean;
  includesSocialContext: boolean;
  isBreakingNews: boolean;
}

const RELATION_ALIASES: Record<string, string[]> = {
  Father: ['father', 'dad', 'papa', 'appa', 'baba', 'daddy'],
  Mother: ['mother', 'mom', 'mama', 'amma', 'mummy', 'mommy'],
  Brother: ['brother', 'bro', 'anna', 'bhaiya'],
  Sister: ['sister', 'sis', 'akka', 'didi'],
  Friend: ['friend', 'bestie'],
  Doctor: ['doctor', 'dr'],
  Teacher: ['teacher', 'sir', 'madam', 'professor', 'mentor'],
  Boss: ['boss', 'manager'],
};

function capitalizeWords(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function cleanMessageDraft(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^[\s:,"'\-–—]+/, '')
    .replace(/[\s"']+$/, '')
    .replace(/^(?:that|saying|say|message|msg|text)\s+/i, '')
    .trim();

  if (!trimmed) return '';
  // Lightly polish common shorthand like "im" -> "I'm" when drafting messages
  const polished = trimmed
    .replace(/\bim\b/gi, "I'm")
    .replace(/\bi am\b/gi, 'I am')
    .replace(/\bdont\b/gi, "don't")
    .replace(/\bcant\b/gi, "can't");
  return polished.charAt(0).toUpperCase() + polished.slice(1);
}

function resolveContactFromText(
  text: string,
  savedContacts: SavedContact[]
): { label?: string; phone?: string } {
  const lower = text.toLowerCase();

  let relationLabel = '';
  for (const [canonical, aliases] of Object.entries(RELATION_ALIASES)) {
    if (aliases.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(lower))) {
      relationLabel = canonical;
      break;
    }
  }

  // Inline phone number
  const phoneMatch = text.match(/(\+?\d[\d\s\-()]{6,18}\d)/);
  const explicitPhone = phoneMatch ? normalizePhoneNumber(phoneMatch[1]) : '';

  // Saved contacts lookup
  let matchedContact: SavedContact | undefined;
  for (const c of savedContacts) {
    const labelLower = c.label.trim().toLowerCase();
    if (!labelLower) continue;
    if (lower.includes(labelLower)) {
      matchedContact = c;
      break;
    }
    if (relationLabel) {
      const aliases = RELATION_ALIASES[relationLabel] ?? [];
      if (aliases.includes(labelLower) || labelLower === relationLabel.toLowerCase()) {
        matchedContact = c;
        break;
      }
    }
  }

  return {
    label: matchedContact?.label || relationLabel || undefined,
    phone: explicitPhone || (matchedContact ? normalizePhoneNumber(matchedContact.phone) : undefined),
  };
}

/**
 * Parses natural-language app control commands such as:
 * - "open youtube"
 * - "open youtube and search calculus lectures"
 * - "open whatsapp and write message to my father im in college"
 * - "send whatsapp to mom saying I reached hostel"
 * - "open spotify and play lo-fi beats"
 * - "open google maps to Bengaluru"
 */
export function detectAppActionIntent(
  prompt: string,
  savedContacts: SavedContact[] = []
): AppActionSpec | null {
  const cleaned = (prompt || '').trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();

  // Guard against purely conceptual/informational questions mentioning an app name
  const isConceptualQuestion =
    /^(what is|how does|why does|explain|history of|compare|algorithm of|how do|who owns|who founded)\b/i.test(
      cleaned
    ) && !/\b(open|launch|start|send|write|message|text|play|navigate)\b/i.test(lower);
  if (isConceptualQuestion) return null;

  // 1. WhatsApp (with optional recipient + message)
  const mentionsWhatsapp = /\b(whats?app|whatsaap|watsapp|wa\.me)\b/i.test(lower);
  const hasWhatsappActionVerb =
    /\b(open|launch|send|write|wrute|type|text|message|msg|tell|chat)\b/i.test(lower);

  if (mentionsWhatsapp && hasWhatsappActionVerb) {
    const contact = resolveContactFromText(cleaned, savedContacts);
    let recipientLabel = contact.label;
    let draftMessage = '';

    // Pattern A: "... to (my) <recipient> <message>"
    const toPattern = cleaned.match(
      /\b(?:to|for)\s+(?:my\s+)?([a-zA-Z][a-zA-Z\s]{1,22}?)(?:\s+(?:saying|that|msg|message|text|:|-)\s+|\s+)(.+)$/i
    );

    if (toPattern) {
      const rawRecipient = toPattern[1].trim();
      const rawBody = toPattern[2].trim();

      // If recipient is a relation or short name, capture the rest as message
      const recipientWords = rawRecipient.split(/\s+/);
      if (recipientLabel) {
        // Find where the relation alias ends in the string so the entire message after it is preserved
        const aliases = RELATION_ALIASES[recipientLabel] ?? [recipientLabel.toLowerCase()];
        for (const alias of aliases) {
          const rx = new RegExp(`\\b${alias}\\b\\s*(?:saying|that|message|msg|:|-)?\\s*(.+)$`, 'i');
          const m = cleaned.match(rx);
          if (m?.[1]) {
            draftMessage = cleanMessageDraft(m[1]);
            break;
          }
        }
      } else if (recipientWords.length <= 2) {
        recipientLabel = capitalizeWords(rawRecipient);
        draftMessage = cleanMessageDraft(rawBody);
      }
    } else if (recipientLabel) {
      const aliases = RELATION_ALIASES[recipientLabel] ?? [recipientLabel.toLowerCase()];
      for (const alias of aliases) {
        const rx = new RegExp(`\\b${alias}\\b\\s*(?:saying|that|message|msg|:|-)?\\s*(.+)$`, 'i');
        const m = cleaned.match(rx);
        if (m?.[1]) {
          draftMessage = cleanMessageDraft(m[1]);
          break;
        }
      }
    }

    // Fallback: explicit quoted message or "saying ..."
    if (!draftMessage) {
      const quoted = cleaned.match(/["“]([^"”]{2,220})["”]/);
      const saying = cleaned.match(/\b(?:saying|message|msg|text|write|wrute)\s+(?:is\s+)?(.+)$/i);
      if (quoted?.[1]) {
        draftMessage = cleanMessageDraft(quoted[1]);
      } else if (saying?.[1] && !/^(?:to|a|an)\s+/i.test(saying[1])) {
        draftMessage = cleanMessageDraft(saying[1]);
      }
    }

    // Strip any stray trailing phone number from the message
    if (contact.phone && draftMessage) {
      draftMessage = draftMessage.replace(contact.phone, '').trim();
    }

    const digits = contact.phone ? contact.phone.replace(/\D/g, '') : '';
    const hasMessage = Boolean(draftMessage);
    const launchUrl = hasMessage
      ? `https://wa.me/${digits}?text=${encodeURIComponent(draftMessage)}`
      : digits
        ? `https://wa.me/${digits}`
        : 'https://web.whatsapp.com/';

    const summary = hasMessage
      ? `Send WhatsApp message${recipientLabel ? ` to ${recipientLabel}` : ''}: "${draftMessage}"`
      : recipientLabel
        ? `Open WhatsApp chat with ${recipientLabel}`
        : 'Open WhatsApp';

    return {
      appId: 'whatsapp',
      appName: 'WhatsApp',
      actionType: hasMessage ? 'send_message' : 'open_app',
      launchUrl,
      recipientLabel,
      recipientPhone: contact.phone,
      prefilledMessage: draftMessage || undefined,
      summary,
      primaryButtonLabel: hasMessage ? 'Open WhatsApp & Send' : 'Open WhatsApp',
    };
  }

  // 2. YouTube (open or search/play)
  const mentionsYoutube = /\b(youtube|yt)\b/i.test(lower);
  const hasOpenOrPlay = /\b(open|launch|go to|start|play|search|watch|find)\b/i.test(lower);
  if (mentionsYoutube && hasOpenOrPlay) {
    let query = '';
    const searchMatch =
      cleaned.match(/\b(?:search|play|watch|find|look up)\s+(?:for\s+)?(.+?)(?:\s+on\s+(?:youtube|yt))?$/i) ||
      cleaned.match(/\b(?:youtube|yt)\s+(?:and\s+)?(?:search|play|watch|find)\s+(?:for\s+)?(.+)$/i);
    if (searchMatch?.[1]) {
      const candidate = searchMatch[1]
        .replace(/\b(on\s+youtube|on\s+yt|youtube|yt|please|now)\b/gi, '')
        .trim();
      if (candidate.length >= 2 && !/^(open|launch|app|website)$/i.test(candidate)) {
        query = candidate;
      }
    }

    const launchUrl = query
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
      : 'https://www.youtube.com/';

    return {
      appId: 'youtube',
      appName: 'YouTube',
      actionType: query ? 'search_app' : 'open_app',
      launchUrl,
      query: query || undefined,
      summary: query ? `Search YouTube for "${query}"` : 'Open YouTube',
      primaryButtonLabel: query ? 'Search on YouTube' : 'Open YouTube',
    };
  }

  // 3. Spotify
  if (/\bspotify\b/i.test(lower) && hasOpenOrPlay) {
    const m = cleaned.match(/\b(?:play|search|listen to)\s+(.+?)(?:\s+on\s+spotify)?$/i);
    const query = m?.[1]?.replace(/\b(on\s+spotify|spotify|please)\b/gi, '').trim() || '';
    return {
      appId: 'spotify',
      appName: 'Spotify',
      actionType: query ? 'search_app' : 'open_app',
      launchUrl: query
        ? `https://open.spotify.com/search/${encodeURIComponent(query)}`
        : 'https://open.spotify.com/',
      query: query || undefined,
      summary: query ? `Play "${query}" on Spotify` : 'Open Spotify',
      primaryButtonLabel: query ? 'Open in Spotify' : 'Open Spotify',
    };
  }

  // 4. Google Maps (explicit open/navigate command)
  if (
    /\b(open|launch|start)\s+(?:google\s+)?maps\b/i.test(lower) ||
    /\bnavigate\s+to\s+.+/i.test(lower)
  ) {
    const destMatch = cleaned.match(/\b(?:to|for|search)\s+(.+)$/i);
    const query = destMatch?.[1]?.replace(/\b(on\s+google\s+maps|in\s+maps|please)\b/gi, '').trim() || '';
    return {
      appId: 'maps',
      appName: 'Google Maps',
      actionType: 'open_maps',
      launchUrl: query
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
        : 'https://www.google.com/maps',
      query: query || undefined,
      summary: query ? `Open Google Maps for "${query}"` : 'Open Google Maps',
      primaryButtonLabel: 'Open Google Maps',
    };
  }

  // 5. Gmail / Email compose
  if (/\b(gmail|email|mail)\b/i.test(lower) && /\b(open|launch|send|write|compose)\b/i.test(lower)) {
    const emailMatch = cleaned.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const bodyMatch = cleaned.match(/\b(?:saying|body|message|about)\s+(.+)$/i);
    const to = emailMatch?.[1] ?? '';
    const body = bodyMatch?.[1] ? cleanMessageDraft(bodyMatch[1]) : '';
    const params = new URLSearchParams();
    params.set('view', 'cm');
    if (to) params.set('to', to);
    if (body) params.set('body', body);

    const launchUrl =
      to || body ? `https://mail.google.com/mail/?${params.toString()}` : 'https://mail.google.com/';
    return {
      appId: 'gmail',
      appName: 'Gmail',
      actionType: to || body ? 'compose_email' : 'open_app',
      launchUrl,
      recipientLabel: to || undefined,
      prefilledMessage: body || undefined,
      summary: to ? `Compose Gmail to ${to}` : 'Open Gmail',
      primaryButtonLabel: to || body ? 'Compose in Gmail' : 'Open Gmail',
    };
  }

  // 6. Other quick-launch apps (only on explicit "open/launch/start/go to <app>")
  const directAppPatterns: Array<{
    appId: SupportedAppId;
    appName: string;
    regex: RegExp;
    url: string;
  }> = [
    { appId: 'instagram', appName: 'Instagram', regex: /\b(open|launch|start|go to)\s+instagram\b/i, url: 'https://www.instagram.com/' },
    { appId: 'x', appName: 'X (Twitter)', regex: /\b(open|launch|start|go to)\s+(?:x|twitter)\b/i, url: 'https://x.com/home' },
    { appId: 'telegram', appName: 'Telegram', regex: /\b(open|launch|start|go to)\s+telegram\b/i, url: 'https://web.telegram.org/' },
    { appId: 'calendar', appName: 'Google Calendar', regex: /\b(open|launch|start|go to)\s+(?:google\s+)?calendar\b/i, url: 'https://calendar.google.com/' },
    { appId: 'linkedin', appName: 'LinkedIn', regex: /\b(open|launch|start|go to)\s+linkedin\b/i, url: 'https://www.linkedin.com/' },
    { appId: 'github', appName: 'GitHub', regex: /\b(open|launch|start|go to)\s+github\b/i, url: 'https://github.com/' },
    { appId: 'meet', appName: 'Google Meet', regex: /\b(open|launch|start|go to)\s+(?:google\s+)?meet\b/i, url: 'https://meet.google.com/new' },
    { appId: 'google', appName: 'Google Search', regex: /\b(open|launch|start|go to)\s+google(?:\s+search)?\b/i, url: 'https://www.google.com/' },
  ];

  for (const app of directAppPatterns) {
    if (app.regex.test(lower)) {
      return {
        appId: app.appId,
        appName: app.appName,
        actionType: 'open_app',
        launchUrl: app.url,
        summary: `Open ${app.appName}`,
        primaryButtonLabel: `Open ${app.appName}`,
      };
    }
  }

  return null;
}

/**
 * Detects whether a prompt needs live Google Search + real-time public web/social research
 * (e.g., today's news in Karnataka, breaking headlines, YouTube/social trends, weather, live prices).
 */
export function detectLiveResearchIntent(prompt: string): LiveResearchIntent {
  const lower = (prompt || '').toLowerCase();
  if (!lower.trim()) {
    return { needsLiveSearch: false, includesSocialContext: false, isBreakingNews: false };
  }

  const isBreakingNews =
    /\b(news|headlines|breaking|happening today|today'?s|current events|latest updates?|recent news|war update|election|score|match result|weather)\b/.test(
      lower
    );

  const includesSocialContext =
    /\b(youtube|trending|viral|social media|instagram|twitter|x\.com|reddit|podcast|creator|influencer)\b/.test(
      lower
    );

  const hasTemporalOrLiveSignal =
    /\b(today|right now|currently|latest|present|live price|stock price|share price|bitcoin price|gold rate|exchange rate|nifty|sensex|search google|google search|search web|look up|who is the current|who won|what happened|2025|2026|2027|deadline for|karnataka|bengaluru|india news|world news)\b/.test(
      lower
    );

  return {
    needsLiveSearch: isBreakingNews || hasTemporalOrLiveSignal || (includesSocialContext && /\b(trend|viral|latest|today|top|popular|search|research)\b/.test(lower)),
    includesSocialContext,
    isBreakingNews,
  };
}
