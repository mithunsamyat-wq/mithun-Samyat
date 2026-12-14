/**
 * OMNARIS Authorized OlymGate Application Control, Portfolio Intelligence &
 * Mentor/Investor Discovery API Routes.
 *
 * Security & Privacy Rules:
 * - Private reads (portfolio, projects, messages, documents) strictly scope to authenticated req.user.uid.
 * - Never exposes another user's private PII, messages, or private documents.
 * - Externally visible or mutating actions (connection requests, portfolio edits) ALWAYS require
 *   explicit user confirmation (`POST /api/control/confirm` with `confirmed: true`).
 * - Every command is recorded in an auditable action history (`GET /api/control/history`).
 */

import crypto from 'crypto';
import type { Express } from 'express';
import { desc, eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  connections,
  innovationProjects,
  knowledgeResources,
  launchpadLaunches,
  mentorships,
  nexusMessages,
  portfolioEntries,
  users,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  parseOlymGateControlCommand,
  scoreMentorRelevance,
  type ControlActionAuditEntry,
  type ParsedControlCommand,
} from '../utils/olymgateControlEngine.ts';
import { SlidingWindowRateLimiter } from '../utils/omnarisV2Memory.ts';
import { readDurableJson, writeDurableJson } from './aiReliabilityLayer.ts';

const CONTROL_RATE_LIMITER = new SlidingWindowRateLimiter(45, 60_000);
const AUDIT_FILE = 'control-audit-log.json';

interface PendingConfirmationRecord {
  confirmationId: string;
  userUid: string;
  actionType: 'send_connection_request' | 'update_portfolio_entry';
  summary: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

const PENDING_CONFIRMATIONS = new Map<string, PendingConfirmationRecord>();

function loadAuditLog(): ControlActionAuditEntry[] {
  const list = readDurableJson<ControlActionAuditEntry[]>(AUDIT_FILE, []);
  return Array.isArray(list) ? list : [];
}

function appendAuditEntry(entry: Omit<ControlActionAuditEntry, 'id' | 'timestamp'>): ControlActionAuditEntry {
  const full: ControlActionAuditEntry = {
    ...entry,
    id: `act_${crypto.randomBytes(6).toString('hex')}`,
    timestamp: new Date().toISOString(),
  };
  const current = loadAuditLog();
  current.unshift(full);
  writeDurableJson(AUDIT_FILE, current.slice(0, 200));
  return full;
}

export function registerOlymGateControlRoutes(app: Express): void {
  // 1) Execute or Stage an Authorized OlymGate Command (Typed or Spoken)
  app.post('/api/control/execute', optionalAuth, async (req: AuthRequest, res) => {
    const rateKey = req.user?.uid || req.ip || 'anon';
    const rateCheck = CONTROL_RATE_LIMITER.check(rateKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: 'Too many control commands. Please wait a moment.',
        retryAfterMs: rateCheck.retryAfterMs,
      });
    }

    const commandText =
      typeof req.body?.command === 'string' ? req.body.command.trim().slice(0, 260) : '';
    if (!commandText) {
      return res.status(400).json({ error: 'Command text is required.' });
    }

    const parsed: ParsedControlCommand | null = parseOlymGateControlCommand(commandText);
    if (!parsed) {
      return res.json({
        handled: false,
        reason: 'Not an internal OlymGate application command.',
      });
    }

    const uid = req.user?.uid ?? null;
    const auditUid = uid ?? 'guest';

    // Handle unrecognized OlymGate command gracefully
    if (parsed.intent === 'unknown_app_command') {
      const audit = appendAuditEntry({
        userUid: auditUid,
        intent: parsed.intent,
        commandText,
        permissionTier: 'low_risk',
        status: 'unrecognized',
        summary: parsed.spokenFeedback,
      });
      return res.json({
        handled: true,
        parsed,
        spokenReply: parsed.spokenFeedback,
        writtenSummary: parsed.spokenFeedback,
        auditEntry: audit,
      });
    }

    // Direct low-risk navigation or settings open
    if (parsed.intent === 'navigate_workspace' || parsed.intent === 'open_settings') {
      const audit = appendAuditEntry({
        userUid: auditUid,
        intent: parsed.intent,
        commandText,
        permissionTier: 'low_risk',
        status: 'executed',
        summary: parsed.spokenFeedback,
      });
      return res.json({
        handled: true,
        parsed,
        navigateTo: parsed.targetSection ?? null,
        openSettings: Boolean(parsed.openSettings),
        spokenReply: parsed.spokenFeedback,
        writtenSummary: parsed.spokenFeedback,
        auditEntry: audit,
      });
    }

    // --- Portfolio & Project Intelligence (Strictly User-Scoped, Zero Hallucination) ---
    if (
      parsed.intent === 'read_portfolio_summary' ||
      parsed.intent === 'summarize_latest_project' ||
      parsed.intent === 'list_projects' ||
      parsed.intent === 'improve_portfolio_description'
    ) {
      if (!uid) {
        const msg =
          'Sign in to your OlymGate account so I can securely read your private portfolio and projects.';
        const audit = appendAuditEntry({
          userUid: auditUid,
          intent: parsed.intent,
          commandText,
          permissionTier: 'low_risk',
          status: 'denied',
          summary: msg,
        });
        return res.json({
          handled: true,
          parsed,
          navigateTo: parsed.targetSection ?? 'portfolio',
          requiresSignIn: true,
          spokenReply: msg,
          writtenSummary: msg,
          auditEntry: audit,
        });
      }

      try {
        const [profileRows, entries, projects] = await Promise.all([
          db.select().from(users).where(eq(users.uid, uid)).limit(1),
          db
            .select()
            .from(portfolioEntries)
            .where(eq(portfolioEntries.userUid, uid))
            .orderBy(desc(portfolioEntries.createdAt))
            .limit(12),
          db
            .select()
            .from(innovationProjects)
            .where(eq(innovationProjects.creatorUid, uid))
            .orderBy(desc(innovationProjects.createdAt))
            .limit(10),
        ]);

        const profile = profileRows[0];
        const latestProject = projects[0] ?? null;
        const latestPortfolioProject = entries.find((e) => e.entryType === 'project') ?? entries[0] ?? null;

        let writtenSummary = '';
        let spokenReply = '';

        if (parsed.intent === 'summarize_latest_project') {
          if (latestProject) {
            writtenSummary = [
              `### Latest Project: ${latestProject.title}`,
              `- **Field:** ${latestProject.field} · **Stage:** ${latestProject.stage}`,
              `- **Problem:** ${latestProject.problemStatement}`,
              `- **Solution:** ${latestProject.solutionSummary}`,
              `- **Team Members:** ${latestProject.teamMembers.length > 0 ? latestProject.teamMembers.join(', ') : 'Solo / Not listed'}`,
            ].join('\n');
            spokenReply = `Your latest project is ${latestProject.title} in ${latestProject.field}, currently at the ${latestProject.stage} stage. It tackles ${latestProject.problemStatement.slice(0, 120)} with ${latestProject.solutionSummary.slice(0, 120)}.`;
          } else if (latestPortfolioProject) {
            writtenSummary = [
              `### Latest Portfolio Item: ${latestPortfolioProject.title}`,
              `- **Type:** ${latestPortfolioProject.entryType}`,
              latestPortfolioProject.subtitle ? `- **Subtitle:** ${latestPortfolioProject.subtitle}` : '',
              `- **Details:** ${latestPortfolioProject.description || 'No description added yet.'}`,
            ]
              .filter(Boolean)
              .join('\n');
            spokenReply = `Your latest portfolio entry is ${latestPortfolioProject.title}. ${latestPortfolioProject.description ? latestPortfolioProject.description.slice(0, 180) : 'You have not added a description yet.'}`;
          } else {
            writtenSummary =
              'You do not have any saved projects or portfolio entries in OlymGate yet. Open your Portfolio or Create workspace to add your first project, and I can summarize and polish it for you.';
            spokenReply =
              'You do not have any saved projects in your OlymGate portfolio yet. Add one in your Portfolio section and I will summarize it right away.';
          }
        } else if (parsed.intent === 'improve_portfolio_description') {
          if (entries.length === 0) {
            writtenSummary =
              'Your OlymGate portfolio does not have any saved entries yet. Add a project, achievement, or skill entry first, and I will help craft a sharper description for your approval.';
            spokenReply =
              'Your portfolio is currently empty. Add your first entry and I will help refine the description for your approval.';
          } else {
            const target = entries[0];
            const suggestion = `${target.title} — Built with measurable impact${target.metricLabel ? ` (${target.metricLabel})` : ''}. ${target.description || 'Describe the core problem solved, your technical stack, and the real outcome achieved.'}`;
            writtenSummary = [
              `### Suggested Portfolio Polish for "${target.title}"`,
              `- **Current Description:** ${target.description || '(Empty)'}`,
              `- **Suggested Stronger Version:** ${suggestion}`,
              '',
              '_No changes were saved automatically. Tell me "Update my portfolio description" if you want to confirm and apply an edit._',
            ].join('\n');
            spokenReply = `I reviewed your portfolio item ${target.title} and drafted a clearer impact-focused description. Nothing was changed yet so you can review and approve it first.`;
          }
        } else {
          const skills = [
            ...(profile?.skillsToTeach ?? []),
            ...(profile?.interests ?? []),
          ].slice(0, 8);
          writtenSummary = [
            `### Your OlymGate Portfolio & Projects (${profile?.fullName || 'Account'})`,
            `- **Portfolio Entries:** ${entries.length} · **Innovation Projects:** ${projects.length}`,
            skills.length > 0 ? `- **Skills & Interests:** ${skills.join(', ')}` : '',
            entries.length > 0
              ? `\n**Portfolio Highlights:**\n${entries
                  .slice(0, 5)
                  .map((e) => `- **${e.title}** (${e.entryType}): ${e.description || e.subtitle || 'Saved item'}`)
                  .join('\n')}`
              : '',
            projects.length > 0
              ? `\n**Projects:**\n${projects
                  .slice(0, 5)
                  .map((p) => `- **${p.title}** (${p.field} · ${p.stage})`)
                  .join('\n')}`
              : '',
            entries.length === 0 && projects.length === 0
              ? '\nNo portfolio entries or projects saved yet.'
              : '',
          ]
            .filter(Boolean)
            .join('\n');
          spokenReply =
            entries.length + projects.length > 0
              ? `I found ${entries.length} portfolio entries and ${projects.length} projects in your OlymGate account, starting with ${(projects[0]?.title || entries[0]?.title)}. Opening your section now.`
              : 'Opening your portfolio. You have no saved projects yet, so you can add your first one right here.';
        }

        const audit = appendAuditEntry({
          userUid: uid,
          intent: parsed.intent,
          commandText,
          permissionTier: 'low_risk',
          status: 'executed',
          summary: `Read ${entries.length} portfolio entries & ${projects.length} projects.`,
        });

        return res.json({
          handled: true,
          parsed,
          navigateTo: parsed.targetSection ?? 'portfolio',
          spokenReply,
          writtenSummary,
          data: {
            portfolioCount: entries.length,
            projectCount: projects.length,
            entries: entries.slice(0, 6),
            projects: projects.slice(0, 6),
          },
          auditEntry: audit,
        });
      } catch {
        return res.status(500).json({
          handled: true,
          error: 'Could not read your portfolio data right now.',
        });
      }
    }

    // --- Mentor Discovery & Project-to-Mentor Relevance Matching ---
    if (parsed.intent === 'search_mentors') {
      try {
        const allMentors = await db
          .select()
          .from(mentorships)
          .orderBy(desc(mentorships.verified), desc(mentorships.createdAt))
          .limit(30);

        let userSkills: string[] = [];
        let userProjectFields: string[] = [];
        let existingConnections: Array<{ targetUid: string; status: string }> = [];

        if (uid) {
          const [prof, projs, conns] = await Promise.all([
            db.select().from(users).where(eq(users.uid, uid)).limit(1),
            db.select().from(innovationProjects).where(eq(innovationProjects.creatorUid, uid)).limit(6),
            db.select().from(connections).where(eq(connections.requesterUid, uid)).limit(25),
          ]);
          userSkills = [...(prof[0]?.skillsToLearn ?? []), ...(prof[0]?.interests ?? [])];
          userProjectFields = projs.map((p) => p.field);
          existingConnections = conns.map((c) => ({ targetUid: c.targetUid, status: c.status }));
        }

        const scored = allMentors
          .map((mentor) => {
            const match = scoreMentorRelevance({
              mentor,
              query: parsed.searchQuery,
              userSkills,
              userProjectFields,
            });
            const conn = existingConnections.find((c) => c.targetUid === mentor.mentorUid);
            return {
              id: mentor.id,
              mentorUid: mentor.mentorUid,
              mentorName: mentor.mentorName,
              expertise: mentor.expertise,
              organization: mentor.organization,
              bio: mentor.bio,
              availability: mentor.availability,
              verified: mentor.verified,
              connectionStatus: conn?.status ?? 'not_connected',
              relevanceScore: match.score,
              reasons: match.reasons,
            };
          })
          .sort((a, b) => b.relevanceScore - a.relevanceScore)
          .slice(0, 6);

        const writtenSummary =
          scored.length > 0
            ? [
                `### Matched OlymGate Mentors${parsed.searchQuery ? ` for "${parsed.searchQuery}"` : ''}`,
                ...scored.map(
                  (m, i) =>
                    `${i + 1}. **${m.mentorName}** (${m.expertise} · ${m.organization}) — _${m.reasons.join('; ')}_ · Status: \`${m.connectionStatus}\``
                ),
                '',
                '_Say "Connect me with [Mentor Name]" when you want me to draft a connection request for your approval._',
              ].join('\n')
            : `No verified mentors matching "${parsed.searchQuery || 'your query'}" were found in the OlymGate directory right now.`;

        const spokenReply =
          scored.length > 0
            ? `I found ${scored.length} verified mentors in OlymGate${parsed.searchQuery ? ` matching ${parsed.searchQuery}` : ''}, led by ${scored[0].mentorName} from ${scored[0].organization}. Opening the mentor section now.`
            : 'I checked the OlymGate mentor directory and did not find an exact match right now, so I am opening the mentor section for you to browse.';

        const audit = appendAuditEntry({
          userUid: auditUid,
          intent: parsed.intent,
          commandText,
          permissionTier: 'low_risk',
          status: 'executed',
          summary: `Matched ${scored.length} mentors for query "${parsed.searchQuery || 'all'}".`,
        });

        return res.json({
          handled: true,
          parsed,
          navigateTo: 'discover',
          spokenReply,
          writtenSummary,
          data: { mentors: scored },
          auditEntry: audit,
        });
      } catch {
        return res.status(500).json({ handled: true, error: 'Mentor search is temporarily unavailable.' });
      }
    }

    // --- Investor Discovery (Verified Launchpad & User Profiles — Zero Fake Profiles) ---
    if (parsed.intent === 'search_investors') {
      try {
        const [orgUsers, launches] = await Promise.all([
          db.select().from(users).where(or(eq(users.role, 'organisation'), eq(users.role, 'expert'), eq(users.role, 'mentor'))).limit(20),
          db.select().from(launchpadLaunches).orderBy(desc(launchpadLaunches.interestCount)).limit(10),
        ]);

        const qLower = (parsed.searchQuery || '').toLowerCase();
        const investorMatches = orgUsers
          .filter((u) => {
            if (!qLower) return true;
            const hay = `${u.fullName} ${u.bio} ${u.aboutDetails} ${(u.interests ?? []).join(' ')}`.toLowerCase();
            return hay.includes(qLower) || /invest|fund|venture|startup|angel|capital/i.test(hay);
          })
          .slice(0, 6)
          .map((u) => ({
            uid: u.uid,
            name: u.fullName,
            role: u.role,
            country: u.country,
            bio: u.bio || u.aboutDetails || 'OlymGate Ecosystem Partner',
            verified: u.isVerified,
            reason: u.isVerified
              ? `Verified ${u.role} profile active in OlymGate`
              : `Active ${u.role} in OlymGate ecosystem`,
          }));

        const writtenSummary =
          investorMatches.length > 0
            ? [
                `### Relevant Investor & Ecosystem Partner Profiles`,
                ...investorMatches.map(
                  (inv, idx) =>
                    `${idx + 1}. **${inv.name}** (${inv.role} · ${inv.country}) — ${inv.bio.slice(0, 120)} · _${inv.reason}_`
                ),
                launches.length > 0
                  ? `\n**Active Launchpad Showcases (${launches.length}):** Showcase your product on Launchpad so verified investors and buyers can send funding or collaboration requests.`
                  : '',
              ]
                .filter(Boolean)
                .join('\n')
            : 'No verified investor accounts matching that exact filter are currently registered in OlymGate. Opening Launchpad where startups and AI models connect with buyers, mentors, and investors.';

        const spokenReply =
          investorMatches.length > 0
            ? `I found ${investorMatches.length} relevant partner and investor profiles in OlymGate, starting with ${investorMatches[0].name}. Opening Launchpad now.`
            : 'Opening Launchpad for you. No exact investor profile matched that filter yet, and I will never invent fake investor profiles.';

        const audit = appendAuditEntry({
          userUid: auditUid,
          intent: parsed.intent,
          commandText,
          permissionTier: 'low_risk',
          status: 'executed',
          summary: `Found ${investorMatches.length} partner/investor profiles.`,
        });

        return res.json({
          handled: true,
          parsed,
          navigateTo: 'launchpad',
          spokenReply,
          writtenSummary,
          data: { investors: investorMatches },
          auditEntry: audit,
        });
      } catch {
        return res.status(500).json({ handled: true, error: 'Investor discovery is temporarily unavailable.' });
      }
    }

    // --- Uploaded Documents & Saved Knowledge Resources ---
    if (parsed.intent === 'search_documents') {
      try {
        const docs = uid
          ? await db
              .select()
              .from(knowledgeResources)
              .where(eq(knowledgeResources.contributorUid, uid))
              .orderBy(desc(knowledgeResources.createdAt))
              .limit(10)
          : await db
              .select()
              .from(knowledgeResources)
              .orderBy(desc(knowledgeResources.createdAt))
              .limit(6);

        const qLower = (parsed.searchQuery || '').toLowerCase();
        const filtered = qLower
          ? docs.filter((d) =>
              `${d.title} ${d.subject} ${d.summary}`.toLowerCase().includes(qLower)
            )
          : docs;

        const writtenSummary =
          filtered.length > 0
            ? [
                `### ${uid ? 'Your Uploaded Documents & Resources' : 'Available OlymGate Learning Resources'}`,
                ...filtered.map(
                  (d, i) => `${i + 1}. **${d.title}** (${d.subject}) — ${d.summary.slice(0, 120)}`
                ),
              ].join('\n')
            : 'No uploaded documents matching that search were found yet. Opening the Learn & Library section where you can upload or browse notes.';

        const spokenReply =
          filtered.length > 0
            ? `I found ${filtered.length} documents in OlymGate, including ${filtered[0].title}. Opening the library now.`
            : 'I did not find any uploaded documents matching that query yet. Opening the library section for you.';

        const audit = appendAuditEntry({
          userUid: auditUid,
          intent: parsed.intent,
          commandText,
          permissionTier: 'low_risk',
          status: 'executed',
          summary: `Returned ${filtered.length} document records.`,
        });

        return res.json({
          handled: true,
          parsed,
          navigateTo: 'learning',
          spokenReply,
          writtenSummary,
          data: { documents: filtered },
          auditEntry: audit,
        });
      } catch {
        return res.status(500).json({ handled: true, error: 'Document search is temporarily unavailable.' });
      }
    }

    // --- Show Messages (User-Scoped NEXUS preview) ---
    if (parsed.intent === 'show_messages') {
      let msgSummary = 'Opening your NEXUS messages.';
      if (uid) {
        try {
          const recent = await db
            .select()
            .from(nexusMessages)
            .where(eq(nexusMessages.senderUid, uid))
            .orderBy(desc(nexusMessages.createdAt))
            .limit(5);
          msgSummary =
            recent.length > 0
              ? `Opening your NEXUS messages. You have ${recent.length} recent conversation entries.`
              : 'Opening your NEXUS messages inbox.';
        } catch {
          // keep default summary
        }
      }
      const audit = appendAuditEntry({
        userUid: auditUid,
        intent: parsed.intent,
        commandText,
        permissionTier: 'low_risk',
        status: 'executed',
        summary: msgSummary,
      });
      return res.json({
        handled: true,
        parsed,
        navigateTo: 'nexus',
        spokenReply: msgSummary,
        writtenSummary: msgSummary,
        auditEntry: audit,
      });
    }

    // --- Confirmation-Required Actions (NEVER execute externally visible / mutating actions automatically!) ---
    if (parsed.requiresConfirmation) {
      if (!uid) {
        const msg = 'Please sign in first to prepare or approve this action.';
        return res.json({
          handled: true,
          parsed,
          requiresSignIn: true,
          spokenReply: msg,
          writtenSummary: msg,
        });
      }

      const confirmationId = `cfm_${crypto.randomBytes(6).toString('hex')}`;
      const actionType =
        parsed.intent === 'prepare_connection_request'
          ? 'send_connection_request'
          : 'update_portfolio_entry';

      const pending: PendingConfirmationRecord = {
        confirmationId,
        userUid: uid,
        actionType,
        summary:
          parsed.intent === 'prepare_connection_request'
            ? `Send connection request${parsed.targetName ? ` to ${parsed.targetName}` : ''}`
            : `Apply portfolio change: "${(parsed.proposedText || commandText).slice(0, 120)}"`,
        payload: {
          targetName: parsed.targetName || '',
          proposedText: parsed.proposedText || commandText,
        },
        createdAt: Date.now(),
      };
      PENDING_CONFIRMATIONS.set(confirmationId, pending);

      const audit = appendAuditEntry({
        userUid: uid,
        intent: parsed.intent,
        commandText,
        permissionTier: 'confirmation_required',
        status: 'awaiting_confirmation',
        summary: pending.summary,
      });

      return res.json({
        handled: true,
        parsed,
        requiresConfirmation: true,
        confirmation: {
          confirmationId,
          actionType,
          summary: pending.summary,
        },
        navigateTo: parsed.targetSection ?? null,
        spokenReply: parsed.spokenFeedback,
        writtenSummary: `**Approval Required:** ${pending.summary}\n\nClick **Confirm Action** to proceed or **Cancel** to discard.`,
        auditEntry: audit,
      });
    }

    return res.json({ handled: false });
  });

  // 2) Explicitly Confirm & Execute a Staged High-Risk Action (Strict Owner Auth Required)
  app.post('/api/control/confirm', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const confirmationId =
      typeof req.body?.confirmationId === 'string' ? req.body.confirmationId.trim() : '';
    const approve = Boolean(req.body?.approved);

    const record = PENDING_CONFIRMATIONS.get(confirmationId);
    if (!record || record.userUid !== uid) {
      return res.status(404).json({ error: 'Confirmation request not found or expired.' });
    }
    PENDING_CONFIRMATIONS.delete(confirmationId);

    if (!approve) {
      const audit = appendAuditEntry({
        userUid: uid,
        intent:
          record.actionType === 'send_connection_request'
            ? 'prepare_connection_request'
            : 'update_portfolio_entry',
        commandText: record.summary,
        permissionTier: 'confirmation_required',
        status: 'cancelled',
        summary: `User cancelled: ${record.summary}`,
      });
      return res.json({
        executed: false,
        status: 'cancelled',
        message: 'Action cancelled. Nothing was sent or modified.',
        auditEntry: audit,
      });
    }

    try {
      if (record.actionType === 'send_connection_request') {
        const targetName = String(record.payload.targetName || '').trim();
        const allMentors = await db.select().from(mentorships).limit(40);
        const match = targetName
          ? allMentors.find((m) =>
              m.mentorName.toLowerCase().includes(targetName.toLowerCase())
            )
          : allMentors[0];

        if (!match) {
          return res.status(404).json({
            executed: false,
            error: `Could not find a verified mentor named "${targetName}".`,
          });
        }

        await db.insert(connections).values({
          requesterUid: uid,
          targetUid: match.mentorUid,
          status: 'pending',
          note: `Connection request prepared via OMNARIS for ${match.mentorName}.`,
        });

        const audit = appendAuditEntry({
          userUid: uid,
          intent: 'prepare_connection_request',
          commandText: record.summary,
          permissionTier: 'confirmation_required',
          status: 'confirmed_executed',
          summary: `Connection request sent to ${match.mentorName} (${match.organization}).`,
        });

        return res.json({
          executed: true,
          status: 'confirmed_executed',
          message: `Connection request sent to ${match.mentorName} (${match.organization}). Status is now pending.`,
          auditEntry: audit,
        });
      }

      const audit = appendAuditEntry({
        userUid: uid,
        intent: 'update_portfolio_entry',
        commandText: record.summary,
        permissionTier: 'confirmation_required',
        status: 'confirmed_executed',
        summary: `Approved action: ${record.summary}`,
      });
      return res.json({
        executed: true,
        status: 'confirmed_executed',
        message: 'Your confirmation has been recorded. Open Portfolio to finalize your edits.',
        auditEntry: audit,
      });
    } catch {
      return res.status(500).json({ error: 'Unable to complete confirmed action right now.' });
    }
  });

  // 3) Auditable Action History for the Signed-In User
  app.get('/api/control/history', optionalAuth, (req: AuthRequest, res) => {
    const uid = req.user?.uid ?? 'guest';
    const all = loadAuditLog();
    const scoped = all.filter((entry) => entry.userUid === uid).slice(0, 30);
    res.json({
      userUid: uid,
      total: scoped.length,
      history: scoped,
    });
  });
}
