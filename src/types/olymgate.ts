import type { AgeGroupTier } from '../utils/ecosystemRules';

export type WorkspaceSection =
  | 'dashboard'
  | 'ai-engine'
  | 'voice-ai'
  | 'action-agent'
  | 'mindlink'
  | 'skills'
  | 'mentors'
  | 'innovation'
  | 'opportunities'
  | 'marketplace'
  | 'library'
  | 'studio'
  | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  phoneNumber: string | null;
  fullName: string;
  username: string;
  role: string;
  age: number | null;
  ageTier: AgeGroupTier;
  guardianEmail: string | null;
  guardianConsentVerified: boolean;
  qualifications: string;
  aboutDetails: string;
  onboardingCompleted: boolean;
  bio: string;
  country: string;
  learningLevel: 'beginner' | 'intermediate' | 'advanced';
  interests: string[];
  skillsToTeach: string[];
  skillsToLearn: string[];
  avatarUrl: string | null;
  customLogoUrl: string | null;
  bannerUrl: string | null;
  dashboardBgUrl: string | null;
  themePreset: string;
  isVerified: boolean;
  allowDirectMessages: boolean;
  reputationPoints: number;
  createdAt: string;
}

export interface ConnectedModel {
  id: string;
  name: string;
  provider: string;
  specialty: string;
  connected: boolean;
  modality: 'text' | 'voice_tts' | 'voice_stt';
}

export interface ProviderStatus {
  provider: string;
  connected: boolean;
  models: string[];
}

export interface AiMemoryItem {
  id: number;
  userUid: string;
  category: string;
  content: string;
  isActive: boolean;
  createdAt: string;
}

export interface AiUsageLog {
  id: number;
  userUid: string;
  modelId: string;
  mode: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  cached: boolean;
  createdAt: string;
}

export interface ConnectionRecord {
  id: number;
  requesterUid: string;
  targetUid: string;
  status: string;
  note: string;
  createdAt: string;
}

export interface CommunityRecord {
  id: number;
  name: string;
  category: string;
  description: string;
  agePolicy: string;
  memberCount: number;
  creatorUid: string;
}

export interface MessageRecord {
  id: number;
  channelType: string;
  channelId: string;
  senderUid: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface SkillExchangeRecord {
  id: number;
  proposerUid: string;
  proposerName: string;
  partnerUid: string | null;
  partnerName: string | null;
  teachSkill: string;
  learnSkill: string;
  exchangeType: string;
  status: string;
  sessionsCompleted: number;
  notes: string;
}

export interface MentorRecord {
  id: number;
  mentorUid: string;
  mentorName: string;
  expertise: string;
  organization: string;
  bio: string;
  verified: boolean;
  availability: string;
  sessionType: string;
  bookedByUid: string | null;
  bookingStatus: string;
  topic: string;
}

export interface ProjectRecord {
  id: number;
  title: string;
  field: string;
  problemStatement: string;
  solutionSummary: string;
  stage: string;
  creatorUid: string;
  creatorName: string;
  teamMembers: string[];
  milestones: { id: string; title: string; done: boolean }[];
  feedbackCount: number;
}

export interface OpportunityRecord {
  id: number;
  title: string;
  organization: string;
  category: string;
  description: string;
  eligibility: string;
  officialUrl: string;
  deadline: string;
  rewardOrGrant: string;
  minAgeTier: AgeGroupTier;
  verified: boolean;
  bookmarkedBy: string[];
}

export interface ActionApplicationRecord {
  id: number;
  userUid: string;
  opportunityId: number;
  opportunityTitle: string;
  status: string;
  consentGranted: boolean;
  sharedFields: string[];
  documentsChecklist: { name: string; ready: boolean }[];
  draftSummary: string;
  updatedAt: string;
}

export interface MarketplaceListingRecord {
  id: number;
  title: string;
  listingType: string;
  sellerUid: string;
  sellerName: string;
  priceDisplay: string;
  location: string;
  description: string;
  academicIntegrityConfirmed: boolean;
  status: string;
}

export interface ServiceOrderRecord {
  id: number;
  listingId: number;
  listingTitle: string;
  buyerUid: string;
  buyerName: string;
  deliveryMode: string;
  status: string;
  quotationNote: string;
  createdAt: string;
}

export interface KnowledgeResourceRecord {
  id: number;
  title: string;
  subject: string;
  authorName: string;
  contributorUid: string;
  licenseNote: string;
  summary: string;
  contentExcerpt: string;
  rating: number;
  bookmarkCount: number;
}

export interface NotificationRecord {
  id: number;
  userUid: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface ModerationReportRecord {
  id: number;
  reporterUid: string;
  targetType: string;
  targetLabel: string;
  reason: string;
  status: string;
  createdAt: string;
}

export interface WorkspaceBootstrapData {
  isAuthenticated: boolean;
  isAdmin: boolean;
  profile: UserProfile;
  connectedModels: ConnectedModel[];
  providerStatus: ProviderStatus[];
  paymentsEnabled: boolean;
  users: UserProfile[];
  memory: AiMemoryItem[];
  usage: AiUsageLog[];
  connections: ConnectionRecord[];
  communities: CommunityRecord[];
  messages: MessageRecord[];
  skillExchanges: SkillExchangeRecord[];
  mentorships: MentorRecord[];
  projects: ProjectRecord[];
  opportunities: OpportunityRecord[];
  applications: ActionApplicationRecord[];
  marketplaceListings: MarketplaceListingRecord[];
  serviceOrders: ServiceOrderRecord[];
  knowledgeResources: KnowledgeResourceRecord[];
  notifications: NotificationRecord[];
  moderationReports: ModerationReportRecord[];
}
