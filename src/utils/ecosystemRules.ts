export type AgeGroupTier = 'minor_under_13' | 'minor_13_to_17' | 'adult_18_plus';

export interface SkillMember {
  uid: string;
  fullName: string;
  skillsToTeach: string[];
  skillsToLearn: string[];
}

export interface SkillMatchResult {
  uid: string;
  fullName: string;
  theyTeachYou: string[];
  youTeachThem: string[];
  isMutual: boolean;
  matchScore: number;
}

export function normalizeSkill(skill: string): string {
  return skill.trim().toLowerCase();
}

export function computeSkillMatches(
  currentUser: SkillMember,
  candidates: SkillMember[]
): SkillMatchResult[] {
  const myTeach = new Set(currentUser.skillsToTeach.map(normalizeSkill).filter(Boolean));
  const myLearn = new Set(currentUser.skillsToLearn.map(normalizeSkill).filter(Boolean));

  return candidates
    .filter((c) => c.uid !== currentUser.uid)
    .map((candidate) => {
      const theyTeachYou = candidate.skillsToTeach.filter((s) =>
        myLearn.has(normalizeSkill(s))
      );
      const youTeachThem = candidate.skillsToLearn.filter((s) =>
        myTeach.has(normalizeSkill(s))
      );
      const isMutual = theyTeachYou.length > 0 && youTeachThem.length > 0;
      const matchScore =
        theyTeachYou.length * 40 + youTeachThem.length * 40 + (isMutual ? 20 : 0);

      return {
        uid: candidate.uid,
        fullName: candidate.fullName,
        theyTeachYou,
        youTeachThem,
        isMutual,
        matchScore: Math.min(100, matchScore),
      };
    })
    .filter((m) => m.matchScore > 0)
    .sort((a, b) => b.matchScore - a.matchScore);
}

export function requiresGuardianConsent(ageTier: AgeGroupTier): boolean {
  return ageTier === 'minor_under_13' || ageTier === 'minor_13_to_17';
}

export function canSendDirectMessage(
  senderAgeTier: AgeGroupTier,
  recipientAgeTier: AgeGroupTier,
  recipientAllowsDm: boolean
): { allowed: boolean; reason?: string } {
  if (!recipientAllowsDm) {
    return { allowed: false, reason: 'This member has disabled direct messages.' };
  }
  const senderIsMinor = senderAgeTier !== 'adult_18_plus';
  const recipientIsMinor = recipientAgeTier !== 'adult_18_plus';

  if (senderIsMinor !== recipientIsMinor) {
    return {
      allowed: false,
      reason:
        'Youth Safety Policy blocks unrestricted private messaging between adult accounts and minor accounts. Use moderated group spaces instead.',
    };
  }
  return { allowed: true };
}

const AGE_RANK: Record<AgeGroupTier, number> = {
  minor_under_13: 1,
  minor_13_to_17: 2,
  adult_18_plus: 3,
};

export function isEligibleForOpportunity(
  userAgeTier: AgeGroupTier,
  minAgeTier: AgeGroupTier
): boolean {
  return (AGE_RANK[userAgeTier] ?? 1) >= (AGE_RANK[minAgeTier] ?? 1);
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateActionConsent(payload: {
  consentGranted: boolean;
  sharedFields: string[];
  ageTier: AgeGroupTier;
  guardianConsentVerified: boolean;
}): { valid: boolean; error?: string } {
  if (!payload.consentGranted) {
    return {
      valid: false,
      error: 'Explicit user permission is required before preparing or sharing application fields.',
    };
  }
  if (payload.sharedFields.length === 0) {
    return {
      valid: false,
      error: 'Select at least one profile field to include in your application preparation.',
    };
  }
  if (requiresGuardianConsent(payload.ageTier) && !payload.guardianConsentVerified) {
    return {
      valid: false,
      error:
        'Guardian consent must be verified before minor accounts can prepare external applications.',
    };
  }
  return { valid: true };
}

export interface SearchableItem {
  id: string;
  type:
    | 'person'
    | 'mentor'
    | 'skill'
    | 'community'
    | 'project'
    | 'opportunity'
    | 'marketplace'
    | 'resource';
  title: string;
  subtitle: string;
  tags: string[];
}

export function rankUniversalSearch(items: SearchableItem[], rawQuery: string): SearchableItem[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return items.slice(0, 12);

  const terms = query.split(/\s+/).filter(Boolean);

  return items
    .map((item) => {
      const titleLower = item.title.toLowerCase();
      const subLower = item.subtitle.toLowerCase();
      const tagsLower = item.tags.join(' ').toLowerCase();
      let score = 0;

      for (const term of terms) {
        if (titleLower.includes(term)) score += 10;
        if (titleLower.startsWith(term)) score += 6;
        if (tagsLower.includes(term)) score += 7;
        if (subLower.includes(term)) score += 4;
      }

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

export function buildAiCacheKey(
  modelId: string,
  mode: string,
  learningLevel: string,
  prompt: string
): string {
  const normalizedPrompt = prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${modelId}::${mode}::${learningLevel}::${normalizedPrompt}`;
}

export type OtpChannel = 'phone' | 'email';

export function normalizeOtpIdentifier(
  rawIdentifier: string,
  channel: OtpChannel
): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: channel === 'phone' ? 'Please enter a valid phone number.' : 'Please enter a valid Gmail or email address.',
    };
  }

  if (channel === 'email') {
    const email = trimmed.toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email) || email.length > 254) {
      return { valid: false, error: 'Enter a valid email address (e.g., you@gmail.com).' };
    }
    return { valid: true, normalized: email };
  }

  // Phone number normalization (E.164-friendly)
  const stripped = trimmed.replace(/[\s\-().]/g, '');
  const hasPlus = stripped.startsWith('+');
  const digitsOnly = hasPlus ? stripped.slice(1) : stripped;
  if (!/^\d{7,15}$/.test(digitsOnly)) {
    return {
      valid: false,
      error: 'Enter a valid phone number with 7–15 digits (include country code like +91 or +1).',
    };
  }
  return { valid: true, normalized: `+${digitsOnly}` };
}

export function deriveAgeTierFromAge(age: number): AgeGroupTier {
  if (age < 13) return 'minor_under_13';
  if (age < 18) return 'minor_13_to_17';
  return 'adult_18_plus';
}

export interface WhoAreYouPayload {
  fullName: string;
  age: number;
  qualifications: string;
  skillsToTeach: string[];
  skillsToLearn: string[];
  aboutDetails: string;
  guardianEmail?: string | null;
}

export function validateWhoAreYouPayload(
  payload: WhoAreYouPayload
): { valid: boolean; ageTier?: AgeGroupTier; error?: string } {
  const name = payload.fullName.trim();
  if (name.length < 2 || name.length > 80) {
    return { valid: false, error: 'Please enter your full name (2–80 characters).' };
  }
  if (!Number.isInteger(payload.age) || payload.age < 8 || payload.age > 110) {
    return { valid: false, error: 'Please enter a valid age between 8 and 110.' };
  }
  const ageTier = deriveAgeTierFromAge(payload.age);
  if (requiresGuardianConsent(ageTier)) {
    const gEmail = (payload.guardianEmail ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(gEmail)) {
      return {
        valid: false,
        error: 'A parent or guardian email is required for learners under 18.',
      };
    }
  }
  if (payload.qualifications.trim().length < 2) {
    return {
      valid: false,
      error: 'Please share your current qualification or education level.',
    };
  }
  if (payload.skillsToTeach.length === 0 && payload.skillsToLearn.length === 0) {
    return {
      valid: false,
      error: 'Add at least one skill you know or want to learn.',
    };
  }
  if (payload.aboutDetails.trim().length < 10) {
    return {
      valid: false,
      error: 'Tell us a little about yourself and your goals (at least 10 characters).',
    };
  }
  return { valid: true, ageTier };
}

