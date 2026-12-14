import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  actionApplications,
  aiMemoryItems,
  aiUsageLogs,
  communities,
  connections,
  innovationProjects,
  knowledgeResources,
  marketplaceListings,
  mentorships,
  messages,
  moderationReports,
  notifications,
  opportunities,
  serviceOrders,
  skillExchanges,
  users,
} from './schema.ts';
import { ADMIN_EMAIL } from '../middleware/auth.ts';
import {
  filterVisibleMessagesForUser,
  isSeedOrGuestUid,
  sanitizeDirectoryUsers,
} from '../utils/privacyIsolationRules.ts';

export const EPHEMERAL_GUEST_UID = 'guest-ephemeral';

/**
 * Production safety: OlymGate never fabricates fake students, fake mentors,
 * fake connections, fake chats, or placeholder community profiles.
 */
export async function ensureSeeded(): Promise<void> {
  return;
}

/**
 * Returns an ephemeral, non-persisted profile object for unauthenticated visitors.
 * This profile is NEVER saved to PostgreSQL and NEVER shares state across devices.
 */
export function buildEphemeralGuestProfile() {
  const now = new Date();
  return {
    uid: EPHEMERAL_GUEST_UID,
    email: '',
    phoneNumber: null,
    fullName: 'Guest',
    username: 'guest',
    role: 'student',
    age: null,
    ageTier: 'adult_18_plus',
    guardianEmail: null,
    guardianConsentVerified: true,
    qualifications: '',
    aboutDetails: '',
    onboardingCompleted: true,
    bio: '',
    country: 'Global',
    learningLevel: 'intermediate',
    interests: [] as string[],
    skillsToTeach: [] as string[],
    skillsToLearn: [] as string[],
    avatarUrl: null,
    customLogoUrl: null,
    bannerUrl: null,
    dashboardBgUrl: null,
    themePreset: 'galaxy-vision',
    isVerified: false,
    allowDirectMessages: false,
    reputationPoints: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getOrCreateUserProfile(params: {
  uid: string;
  email: string;
  displayName?: string;
  phoneNumber?: string | null;
}) {
  if (isSeedOrGuestUid(params.uid)) {
    return buildEphemeralGuestProfile();
  }

  try {
    return await withDbRetry(async () => {
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.uid, params.uid))
        .limit(1);

      if (existing.length > 0) {
        return existing[0];
      }

      const baseName =
        params.displayName?.trim() ||
        (params.phoneNumber ? `Member ${params.phoneNumber.slice(-4)}` : params.email.split('@')[0]) ||
        'OlymGate Member';
      const baseUsername = `${baseName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 14)}_${params.uid.slice(-4)}`;
      const isAdmin = params.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();

      const inserted = await db
        .insert(users)
        .values({
          uid: params.uid,
          email: params.email,
          phoneNumber: params.phoneNumber ?? null,
          fullName: baseName,
          username: baseUsername,
          role: isAdmin ? 'admin' : 'student',
          age: null,
          ageTier: 'adult_18_plus',
          guardianConsentVerified: true,
          qualifications: '',
          aboutDetails: '',
          onboardingCompleted: false,
          bio: '',
          country: 'Global',
          learningLevel: 'intermediate',
          interests: [],
          skillsToTeach: [],
          skillsToLearn: [],
          themePreset: 'galaxy-vision',
          isVerified: isAdmin,
          allowDirectMessages: true,
          reputationPoints: 100,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: params.email, updatedAt: new Date() },
        })
        .returning();

      return inserted[0];
    }, 'getOrCreateUserProfile');
  } catch (error) {
    console.error('getOrCreateUserProfile failed:', error);
    throw new Error('Could not load user profile.', { cause: error });
  }
}

export async function getAllWorkspaceData(uid: string) {
  try {
    const isGuest = isSeedOrGuestUid(uid);

    // SQL-level isolation: private tables & private message channels are strictly filtered by uid in SQL
    // and NEVER fetched for unauthenticated guests.
    const [
      allUsers,
      memory,
      usage,
      allConnections,
      allCommunities,
      scopedMessages,
      allSkills,
      allMentors,
      allProjects,
      allOpportunities,
      allApplications,
      allListings,
      allOrders,
      allResources,
      userNotifications,
      reports,
    ] = await withDbRetry(
      () =>
        Promise.all([
          db.select().from(users).orderBy(desc(users.reputationPoints)),
          isGuest
            ? Promise.resolve([])
            : db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)).orderBy(desc(aiMemoryItems.createdAt)),
          isGuest
            ? Promise.resolve([])
            : db.select().from(aiUsageLogs).where(eq(aiUsageLogs.userUid, uid)).orderBy(desc(aiUsageLogs.createdAt)).limit(30),
          isGuest
            ? Promise.resolve([])
            : db
                .select()
                .from(connections)
                .where(or(eq(connections.requesterUid, uid), eq(connections.targetUid, uid)))
                .orderBy(desc(connections.createdAt)),
          db.select().from(communities).orderBy(desc(communities.memberCount)),
          isGuest
            ? db
                .select()
                .from(messages)
                .where(eq(messages.channelType, 'community'))
                .orderBy(messages.createdAt)
            : db
                .select()
                .from(messages)
                .where(
                  or(
                    eq(messages.channelType, 'community'),
                    and(
                      inArray(messages.channelType, ['olymgate_chat_thread', 'olymgate_chat', 'olymgate_mission']),
                      eq(messages.senderUid, uid)
                    ),
                    and(
                      inArray(messages.channelType, ['direct', 'dm']),
                      or(eq(messages.senderUid, uid), eq(messages.channelId, uid))
                    )
                  )
                )
                .orderBy(messages.createdAt),
          db.select().from(skillExchanges).orderBy(desc(skillExchanges.createdAt)),
          db.select().from(mentorships).orderBy(desc(mentorships.verified)),
          db.select().from(innovationProjects).orderBy(desc(innovationProjects.createdAt)),
          db.select().from(opportunities).orderBy(opportunities.deadline),
          isGuest
            ? Promise.resolve([])
            : db.select().from(actionApplications).where(eq(actionApplications.userUid, uid)).orderBy(desc(actionApplications.updatedAt)),
          db.select().from(marketplaceListings).orderBy(desc(marketplaceListings.createdAt)),
          isGuest
            ? Promise.resolve([])
            : db.select().from(serviceOrders).where(eq(serviceOrders.buyerUid, uid)).orderBy(desc(serviceOrders.createdAt)),
          db.select().from(knowledgeResources).orderBy(desc(knowledgeResources.bookmarkCount)),
          isGuest
            ? Promise.resolve([])
            : db.select().from(notifications).where(eq(notifications.userUid, uid)).orderBy(desc(notifications.createdAt)),
          isGuest
            ? Promise.resolve([])
            : db.select().from(moderationReports).orderBy(desc(moderationReports.createdAt)),
        ]),
      'getAllWorkspaceData'
    );

    const viewerRow = isGuest ? undefined : allUsers.find((u) => u.uid === uid);
    const isAdminViewer =
      !isGuest &&
      (viewerRow?.role === 'admin' ||
        viewerRow?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase());

    const genuineUsers = sanitizeDirectoryUsers(allUsers, uid);
    const genuineMentorships = allMentors.filter((m) => !isSeedOrGuestUid(m.mentorUid));

    return {
      users: genuineUsers,
      memory,
      usage,
      connections: allConnections,
      communities: allCommunities.filter((c) => !isSeedOrGuestUid(c.creatorUid)),
      messages: filterVisibleMessagesForUser(scopedMessages, uid),
      skillExchanges: allSkills.filter((s) => !isSeedOrGuestUid(s.proposerUid)),
      mentorships: genuineMentorships,
      projects: allProjects.filter((p) => !isSeedOrGuestUid(p.creatorUid)),
      opportunities: allOpportunities,
      applications: allApplications,
      marketplaceListings: allListings.filter((l) => !isSeedOrGuestUid(l.sellerUid)),
      serviceOrders: allOrders,
      knowledgeResources: allResources.filter((r) => !isSeedOrGuestUid(r.contributorUid)),
      notifications: userNotifications,
      moderationReports: isAdminViewer
        ? reports
        : reports.filter((r) => r.reporterUid === uid),
    };
  } catch (error) {
    console.error('getAllWorkspaceData failed:', error);
    throw new Error('Failed to load ecosystem data.', { cause: error });
  }
}
