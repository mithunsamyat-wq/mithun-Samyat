import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildLiveNewsGroundingBlock,
  classifyReportVerification,
  detectLiveNewsIntent,
  parseRssFeedXml,
} from './liveNewsEngine.ts';
import {
  parseOlymGateControlCommand,
  scoreMentorRelevance,
} from './olymgateControlEngine.ts';
import {
  buildOmnarisIntelligenceDirective,
  planOmnarisIntelligence,
} from './omnarisPersonalityCore.ts';
import {
  FOUNDER_PRIMARY_NAME,
  FOUNDER_SECOND_NAME,
  OMNARIS_SHORT_IDENTITY_REPLY,
  resolveFounderQuery,
} from './founderKnowledgeArchive.ts';
import {
  ProviderCircuitBreaker,
  validateBackupBundle,
} from '../server/aiReliabilityLayer.ts';

describe('OMNARIS Live Information Retrieval Engine', () => {
  it('classifies regional, science, AI, business, and research live queries accurately', () => {
    const ka = detectLiveNewsIntent('What is the latest Karnataka and Bengaluru tech news today?');
    assert.equal(ka.requiresLiveInfo, true);
    assert.equal(ka.category, 'karnataka');

    const india = detectLiveNewsIntent('Give me today India news and ISRO updates');
    assert.equal(india.requiresLiveInfo, true);
    assert.equal(india.category, 'india');

    const ai = detectLiveNewsIntent('Latest AI developments and NVIDIA GPU news this week');
    assert.equal(ai.requiresLiveInfo, true);
    assert.equal(ai.category, 'ai_developments');

    const biz = detectLiveNewsIntent('Current global business and economy market update');
    assert.equal(biz.requiresLiveInfo, true);
    assert.equal(biz.category, 'business_economy');

    const casual = detectLiveNewsIntent('Explain binary search trees with an example');
    assert.equal(casual.requiresLiveInfo, false);
  });

  it('distinguishes confirmed reports, developing reports, and archived (>7d) items', () => {
    const now = Date.parse('2026-06-15T12:00:00Z');

    const developing = classifyReportVerification({
      title: 'Breaking: Major solar flare live updates',
      publishedAt: '2026-06-15T10:30:00Z',
      nowMs: now,
    });
    assert.equal(developing.verificationStatus, 'developing_report');
    assert.equal(developing.isOutdatedForLive, false);

    const confirmed = classifyReportVerification({
      title: 'ISRO completes orbital docking test successfully',
      publishedAt: '2026-06-14T12:00:00Z',
      nowMs: now,
    });
    assert.equal(confirmed.verificationStatus, 'confirmed_report');
    assert.equal(confirmed.isOutdatedForLive, false);

    const archived = classifyReportVerification({
      title: 'Last year budget summary',
      publishedAt: '2026-05-01T12:00:00Z',
      nowMs: now,
    });
    assert.equal(archived.verificationStatus, 'archived_context');
    assert.equal(archived.isOutdatedForLive, true);
  });

  it('parses valid HTTPS RSS items and rejects unsafe javascript: or invalid links', () => {
    const now = Date.parse('2026-06-15T12:00:00Z');
    const xml = `
      <rss><channel>
        <item>
          <title>Karnataka launches quantum computing lab - Deccan Herald</title>
          <link>https://www.deccanherald.com/karnataka-quantum-lab</link>
          <pubDate>Mon, 15 Jun 2026 06:00:00 GMT</pubDate>
          <description><![CDATA[Bengaluru research hub expands with <b>new funding</b>.]]></description>
        </item>
        <item>
          <title>Malicious Link Attempt</title>
          <link>javascript:alert(1)</link>
          <pubDate>Mon, 15 Jun 2026 06:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;
    const parsed = parseRssFeedXml(xml, 'karnataka', 'Fallback News', now, 5);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].title, 'Karnataka launches quantum computing lab');
    assert.equal(parsed[0].source, 'Deccan Herald');
    assert.equal(parsed[0].link, 'https://www.deccanherald.com/karnataka-quantum-lab');
    assert.equal(parsed[0].verificationStatus, 'confirmed_report');
  });

  it('explicitly instructs honesty when live search is unavailable', () => {
    const block = buildLiveNewsGroundingBlock({
      available: false,
      query: 'latest AI news',
      category: 'ai_developments',
      retrievedAt: '2026-06-15T12:00:00Z',
      articles: [],
      providerLabel: 'RSS',
      unavailableReason: 'Upstream RSS timeout',
    });
    assert.match(block, /UNAVAILABLE/);
    assert.match(block, /DO NOT invent/);
  });
});

describe('OlymGate Internal Application Control & Mentor Scoring Engine', () => {
  it('recognizes all required OlymGate navigation, portfolio, mentor, investor, and confirmation commands', () => {
    const cases: Array<{ cmd: string; intent: string; section?: string; confirm?: boolean }> = [
      { cmd: 'Open my portfolio', intent: 'navigate_workspace', section: 'portfolio' },
      { cmd: 'Open my dashboard', intent: 'navigate_workspace', section: 'home' },
      { cmd: 'Show my profile', intent: 'navigate_workspace', section: 'profile' },
      { cmd: 'Open settings', intent: 'open_settings' },
      { cmd: 'Show my projects', intent: 'list_projects' },
      { cmd: 'Summarize my latest project', intent: 'summarize_latest_project' },
      { cmd: 'Improve my portfolio description', intent: 'improve_portfolio_description' },
      { cmd: 'Open the mentor section', intent: 'navigate_workspace', section: 'discover' },
      { cmd: 'Search for AI mentors', intent: 'search_mentors' },
      { cmd: 'Find relevant investors', intent: 'search_investors' },
      { cmd: 'Show my messages', intent: 'show_messages', section: 'nexus' },
      { cmd: 'Open my uploaded documents', intent: 'search_documents' },
      { cmd: 'Connect me with Dr. Priya Nair', intent: 'prepare_connection_request', confirm: true },
      { cmd: 'Update my portfolio description to AI Systems Builder', intent: 'update_portfolio_entry', confirm: true },
    ];

    for (const tc of cases) {
      const parsed = parseOlymGateControlCommand(tc.cmd);
      assert.ok(parsed, `Expected command to match: ${tc.cmd}`);
      assert.equal(parsed.intent, tc.intent, `Intent mismatch for "${tc.cmd}"`);
      if (tc.section) {
        assert.equal(parsed.targetSection, tc.section, `Section mismatch for "${tc.cmd}"`);
      }
      if (tc.confirm) {
        assert.equal(parsed.requiresConfirmation, true, `Expected confirmation for "${tc.cmd}"`);
        assert.equal(parsed.permissionTier, 'confirmation_required');
      }
    }
  });

  it('gracefully flags unrecognized OlymGate app commands without falling through blindly', () => {
    const unknown = parseOlymGateControlCommand('Open OlymGate quantum teleporter tab');
    assert.ok(unknown);
    assert.equal(unknown.intent, 'unknown_app_command');
    assert.equal(unknown.requiresConfirmation, false);
  });

  it('does not hijack normal conversational questions', () => {
    assert.equal(parseOlymGateControlCommand('What is the speed of light in vacuum?'), null);
    assert.equal(parseOlymGateControlCommand('Write a Kannada poem about rain'), null);
  });

  it('ranks mentor relevance transparently by query, user skills, and project alignment', () => {
    const aiMatch = scoreMentorRelevance({
      mentor: {
        id: 1,
        mentorName: 'Dr. Kavitha Rao',
        expertise: 'Applied AI & LLM Systems',
        organization: 'Bengaluru AI Research',
        bio: 'Guides builders on distributed inference, voice AI, and startup launches.',
        availability: 'Available',
        verified: true,
      },
      query: 'AI mentors',
      userSkills: ['TypeScript', 'Voice AI'],
      userProjectFields: ['AI'],
    });
    const unrelated = scoreMentorRelevance({
      mentor: {
        id: 2,
        mentorName: 'Chef Rohan',
        expertise: 'Culinary Arts',
        organization: 'Hospitality Guild',
        bio: 'Pastry chef mentorship.',
        availability: 'Available',
        verified: false,
      },
      query: 'AI mentors',
      userSkills: ['TypeScript', 'Voice AI'],
      userProjectFields: ['AI'],
    });
    assert.ok(aiMatch.score > unrelated.score);
    assert.ok(aiMatch.reasons.length > 0);
  });
});

describe('OMNARIS Conversational Intelligence & Founder Lore', () => {
  it('switches to assertive_respectful register on rude language without hostility or guilt', () => {
    const plan = planOmnarisIntelligence({
      prompt: 'Shut up you stupid idiot bot, you are useless',
      selectedLanguage: 'Auto',
      historyLength: 2,
      hasMemory: false,
      hasAttachment: false,
      explicitWebSearch: false,
    });
    assert.equal(plan.register, 'assertive_respectful');

    const directive = buildOmnarisIntelligenceDirective({
      aiName: 'OMNARIS',
      plan,
      isLiveVoice: true,
      hasLiveSearchAttached: false,
      currentDateStr: 'Monday, June 15, 2026',
    });
    assert.match(directive, /NEVER use guilt|zero emotional manipulation/i);
    assert.match(directive, /I don't know|honest/i);
  });

  it('preserves verified Mithun (Morpheous Rockefeller) age-10 / age-16 founder story honestly', () => {
    assert.equal(FOUNDER_PRIMARY_NAME, 'Mithun');
    assert.equal(FOUNDER_SECOND_NAME, 'Morpheous Rockefeller');
    assert.match(OMNARIS_SHORT_IDENTITY_REPLY, /Mithun/);
    assert.match(OMNARIS_SHORT_IDENTITY_REPLY, /Morpheous Rockefeller/);
    assert.match(OMNARIS_SHORT_IDENTITY_REPLY, /10/);
    assert.match(OMNARIS_SHORT_IDENTITY_REPLY, /16/);
    assert.match(OMNARIS_SHORT_IDENTITY_REPLY, /scientist|innovator|entrepreneur|engineer/i);

    const resolved = resolveFounderQuery('Who built OMNARIS and OlymGate?');
    assert.ok(resolved);
    assert.match(resolved.groundingContext, /Mithun/);
    assert.match(resolved.groundingContext, /Morpheous Rockefeller/);
  });
});

describe('AI Infrastructure Reliability — Circuit Breakers & Backup Verification', () => {
  it('transitions circuit breaker cleanly CLOSED -> OPEN -> HALF_OPEN -> CLOSED', () => {
    const breaker = new ProviderCircuitBreaker('test-provider', 2, 10_000);
    const t0 = 1_000_000;
    assert.equal(breaker.canExecute(t0), true);

    breaker.recordFailure('429 quota exceeded', t0);
    assert.equal(breaker.getSnapshot(t0).state, 'CLOSED');
    breaker.recordFailure('429 quota exceeded', t0 + 100);
    assert.equal(breaker.getSnapshot(t0 + 100).state, 'OPEN');
    assert.equal(breaker.canExecute(t0 + 5_000), false);

    // After cooldown expires -> HALF_OPEN
    assert.equal(breaker.canExecute(t0 + 11_000), true);
    assert.equal(breaker.getSnapshot(t0 + 11_000).state, 'HALF_OPEN');

    // Recovery success -> CLOSED
    breaker.recordSuccess(120);
    assert.equal(breaker.getSnapshot(t0 + 11_200).state, 'CLOSED');
    assert.equal(breaker.getSnapshot(t0 + 11_200).consecutiveFailures, 0);
  });

  it('validates portable OlymGate account backup schemas accurately', () => {
    const valid = validateBackupBundle({
      schemaVersion: 'olymgate-backup-v1',
      exportedAt: '2026-06-15T12:00:00Z',
      ownerUid: 'u1',
      storageIndependence: {
        ownedByUser: ['portfolioEntries', 'innovationProjects', 'aiMemories'],
        externalServicesCurrentlyUsed: ['Gemini API'],
      },
      profile: { uid: 'u1', email: 'builder@olymgate.app' },
      portfolioEntries: [{ id: 'p1' }],
      innovationProjects: [{ id: 'pr1' }, { id: 'pr2' }],
      aiMemories: [],
      connections: [],
      voiceProfiles: [{ id: 'vp1' }],
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.counts.projects, 2);
    assert.equal(valid.counts.voiceProfiles, 1);

    const invalid = validateBackupBundle({ schemaVersion: 'wrong' });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length >= 2);
  });
});
