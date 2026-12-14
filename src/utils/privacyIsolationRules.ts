export interface RawUserRecord {
  uid: string;
  email: string;
  phoneNumber?: string | null;
  guardianEmail?: string | null;
  fullName: string;
  username: string;
  role: string;
  bio: string;
  country: string;
  learningLevel: string;
  interests: string[];
  skillsToTeach: string[];
  skillsToLearn: string[];
  isVerified: boolean;
  allowDirectMessages: boolean;
  reputationPoints: number;
  [key: string]: unknown;
}

export interface RawMessageRecord {
  id: number;
  channelType: string;
  channelId: string;
  senderUid: string;
  senderName: string;
  content: string;
  createdAt?: Date | string | null;
}

const PRIVATE_OWNER_CHANNELS = new Set([
  'olymgate_chat',
  'olymgate_chat_thread',
  'olymgate_mission',
]);

const DIRECT_MESSAGE_CHANNELS = new Set(['dm', 'direct']);

/**
 * Identifies fabricated seed or shared-guest accounts that must never appear
 * as real registered students or mentors in production.
 */
export function isSeedOrGuestUid(uid: string): boolean {
  const normalized = (uid || '').trim().toLowerCase();
  return (
    !normalized ||
    normalized === 'olymgate-explorer-guest' ||
    normalized === 'guest-ephemeral' ||
    normalized.startsWith('seed-')
  );
}

/**
 * Identifies automated/synthetic test accounts (e.g. @example.com, @olymgate.test,
 * timestamped launch/audit handles) that must never appear in Connect or public directories.
 */
export function isSyntheticTestUser(
  user: Pick<RawUserRecord, 'uid' | 'email' | 'username' | 'fullName'>
): boolean {
  if (isSeedOrGuestUid(user.uid)) return true;
  const email = (user.email || '').trim().toLowerCase();
  const username = (user.username || '').trim().toLowerCase();
  const fullName = (user.fullName || '').trim().toLowerCase();

  if (
    email.endsWith('@example.com') ||
    email.endsWith('@olymgate.test') ||
    email.endsWith('@phone.olymgate.org') ||
    /^launch\.\d+/.test(email) ||
    /^mithun\.r4/.test(email) ||
    /^(audit_user_|verify_alpha|verify_beta|final_check)/.test(email)
  ) {
    return true;
  }

  if (
    /^launch[._]\d+/.test(username) ||
    /^mithun[._]r4/.test(username) ||
    /^(audit_user_|verify_alpha|verify_beta|final_check)/.test(username) ||
    /^member_\d{4}_/.test(username) ||
    /^launch\.\d+/.test(fullName) ||
    /^mithun\.r4\./.test(fullName) ||
    /^(audit_user_|verify_alpha|verify_beta|final_check)/.test(fullName) ||
    /^member \d{4}$/.test(fullName)
  ) {
    return true;
  }

  return false;
}

/**
 * Strips private PII (email, phoneNumber, guardianEmail) from directory user records
 * belonging to anyone other than the requesting user, and filters out fabricated seed/guest/test records.
 */
export function sanitizeDirectoryUsers<T extends RawUserRecord>(
  allUsers: T[],
  viewerUid: string
): T[] {
  return allUsers
    .filter((u) => u.uid === viewerUid || !isSyntheticTestUser(u))
    .map((u) => {
      if (u.uid === viewerUid) return u;
      return {
        ...u,
        email: '',
        phoneNumber: null,
        guardianEmail: null,
      };
    });
}

/**
 * Enforces strict message isolation across all channel types:
 * - Private AI chat threads ('olymgate_chat_thread', 'olymgate_chat') and private missions ('olymgate_mission')
 *   are ONLY visible to their authenticated owner (senderUid === viewerUid, never for guests).
 * - Direct messages ('direct', 'dm') are ONLY visible when viewerUid is the sender or recipient
 *   (senderUid === viewerUid, channelId === viewerUid, or viewerUid is in a composite channelId).
 * - Community study room messages ('community') are visible to workspace members.
 * - Unknown channel types fail closed (hidden unless owned by viewerUid).
 */
export function filterVisibleMessagesForUser<T extends RawMessageRecord>(
  allMessages: T[],
  viewerUid: string
): T[] {
  const isGuestViewer = isSeedOrGuestUid(viewerUid);

  return allMessages.filter((msg) => {
    if (PRIVATE_OWNER_CHANNELS.has(msg.channelType)) {
      if (isGuestViewer) return false;
      return msg.senderUid === viewerUid;
    }
    if (DIRECT_MESSAGE_CHANNELS.has(msg.channelType)) {
      if (isGuestViewer) return false;
      if (msg.senderUid === viewerUid) return true;
      if (msg.channelId === viewerUid) return true;
      const tokens = msg.channelId.split(/[:|]/).flatMap((p) => p.split('__'));
      return tokens.includes(viewerUid);
    }
    if (msg.channelType === 'community') {
      return true;
    }
    if (isGuestViewer) return false;
    return msg.senderUid === viewerUid;
  });
}

/**
 * Builds a strictly public-safe student profile payload for permission-controlled share URLs.
 * Never exposes email, phone number, guardian email, private conversations, or private orders.
 */
export function buildPublicShareProfile(user: RawUserRecord) {
  return {
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    bio: user.bio,
    country: user.country,
    learningLevel: user.learningLevel,
    interests: Array.isArray(user.interests) ? user.interests : [],
    skillsToTeach: Array.isArray(user.skillsToTeach) ? user.skillsToTeach : [],
    skillsToLearn: Array.isArray(user.skillsToLearn) ? user.skillsToLearn : [],
    isVerified: Boolean(user.isVerified),
    reputationPoints: Number(user.reputationPoints) || 0,
  };
}
