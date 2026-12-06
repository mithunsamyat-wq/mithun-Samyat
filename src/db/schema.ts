import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  phoneNumber: text('phone_number'),
  fullName: text('full_name').notNull(),
  username: text('username').notNull().unique(),
  role: text('role').notNull().default('student'),
  age: integer('age'),
  ageTier: text('age_tier').notNull().default('adult_18_plus'),
  guardianEmail: text('guardian_email'),
  guardianConsentVerified: boolean('guardian_consent_verified').notNull().default(true),
  qualifications: text('qualifications').notNull().default(''),
  aboutDetails: text('about_details').notNull().default(''),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  bio: text('bio').notNull().default(''),
  country: text('country').notNull().default('Global'),
  learningLevel: text('learning_level').notNull().default('intermediate'),
  interests: jsonb('interests').$type<string[]>().notNull().default([]),
  skillsToTeach: jsonb('skills_to_teach').$type<string[]>().notNull().default([]),
  skillsToLearn: jsonb('skills_to_learn').$type<string[]>().notNull().default([]),
  avatarUrl: text('avatar_url'),
  customLogoUrl: text('custom_logo_url'),
  bannerUrl: text('banner_url'),
  dashboardBgUrl: text('dashboard_bg_url'),
  themePreset: text('theme_preset').notNull().default('olymgate-navy'),
  isVerified: boolean('is_verified').notNull().default(false),
  allowDirectMessages: boolean('allow_direct_messages').notNull().default(true),
  reputationPoints: integer('reputation_points').notNull().default(120),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const otpChallenges = pgTable('otp_challenges', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  channel: text('channel').notNull().default('phone'),
  codeHash: text('code_hash').notNull(),
  salt: text('salt').notNull(),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5),
  expiresAt: timestamp('expires_at').notNull(),
  consumed: boolean('consumed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiMemoryItems = pgTable('ai_memory_items', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull().default('learning_goal'),
  content: text('content').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiUsageLogs = pgTable('ai_usage_logs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  modelId: text('model_id').notNull(),
  mode: text('mode').notNull(),
  promptTokens: integer('prompt_tokens').notNull().default(0),
  responseTokens: integer('response_tokens').notNull().default(0),
  latencyMs: integer('latency_ms').notNull().default(0),
  cached: boolean('cached').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const connections = pgTable('connections', {
  id: serial('id').primaryKey(),
  requesterUid: text('requester_uid').notNull(),
  targetUid: text('target_uid').notNull(),
  status: text('status').notNull().default('pending'),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communities = pgTable('communities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  agePolicy: text('age_policy').notNull().default('all_ages'),
  memberCount: integer('member_count').notNull().default(1),
  creatorUid: text('creator_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  channelType: text('channel_type').notNull().default('community'),
  channelId: text('channel_id').notNull(),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const skillExchanges = pgTable('skill_exchanges', {
  id: serial('id').primaryKey(),
  proposerUid: text('proposer_uid').notNull(),
  proposerName: text('proposer_name').notNull(),
  partnerUid: text('partner_uid'),
  partnerName: text('partner_name'),
  teachSkill: text('teach_skill').notNull(),
  learnSkill: text('learn_skill').notNull(),
  exchangeType: text('exchange_type').notNull().default('free'),
  status: text('status').notNull().default('open'),
  sessionsCompleted: integer('sessions_completed').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mentorships = pgTable('mentorships', {
  id: serial('id').primaryKey(),
  mentorUid: text('mentor_uid').notNull(),
  mentorName: text('mentor_name').notNull(),
  expertise: text('expertise').notNull(),
  organization: text('organization').notNull(),
  bio: text('bio').notNull(),
  verified: boolean('verified').notNull().default(true),
  availability: text('availability').notNull(),
  sessionType: text('session_type').notNull().default('1:1'),
  bookedByUid: text('booked_by_uid'),
  bookingStatus: text('booking_status').notNull().default('available'),
  topic: text('topic').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
}

export const innovationProjects = pgTable('innovation_projects', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  field: text('field').notNull(),
  problemStatement: text('problem_statement').notNull(),
  solutionSummary: text('solution_summary').notNull(),
  stage: text('stage').notNull().default('idea'),
  creatorUid: text('creator_uid').notNull(),
  creatorName: text('creator_name').notNull(),
  teamMembers: jsonb('team_members').$type<string[]>().notNull().default([]),
  milestones: jsonb('milestones').$type<ProjectMilestone[]>().notNull().default([]),
  feedbackCount: integer('feedback_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const opportunities = pgTable('opportunities', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  organization: text('organization').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  eligibility: text('eligibility').notNull(),
  officialUrl: text('official_url').notNull(),
  deadline: text('deadline').notNull(),
  rewardOrGrant: text('reward_or_grant').notNull(),
  minAgeTier: text('min_age_tier').notNull().default('minor_13_to_17'),
  verified: boolean('verified').notNull().default(true),
  bookmarkedBy: jsonb('bookmarked_by').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface DocumentChecklistItem {
  name: string;
  ready: boolean;
}

export const actionApplications = pgTable('action_applications', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  opportunityId: integer('opportunity_id').notNull(),
  opportunityTitle: text('opportunity_title').notNull(),
  status: text('status').notNull().default('draft'),
  consentGranted: boolean('consent_granted').notNull().default(false),
  sharedFields: jsonb('shared_fields').$type<string[]>().notNull().default([]),
  documentsChecklist: jsonb('documents_checklist')
    .$type<DocumentChecklistItem[]>()
    .notNull()
    .default([]),
  draftSummary: text('draft_summary').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const marketplaceListings = pgTable('marketplace_listings', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  listingType: text('listing_type').notNull(),
  sellerUid: text('seller_uid').notNull(),
  sellerName: text('seller_name').notNull(),
  priceDisplay: text('price_display').notNull(),
  location: text('location').notNull(),
  description: text('description').notNull(),
  academicIntegrityConfirmed: boolean('academic_integrity_confirmed').notNull().default(true),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const serviceOrders = pgTable('service_orders', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id').notNull(),
  listingTitle: text('listing_title').notNull(),
  buyerUid: text('buyer_uid').notNull(),
  buyerName: text('buyer_name').notNull(),
  deliveryMode: text('delivery_mode').notNull().default('pickup'),
  status: text('status').notNull().default('quote_requested'),
  quotationNote: text('quotation_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const knowledgeResources = pgTable('knowledge_resources', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  authorName: text('author_name').notNull(),
  contributorUid: text('contributor_uid').notNull(),
  licenseNote: text('license_note').notNull().default('CC BY-NC 4.0 Educational'),
  summary: text('summary').notNull(),
  contentExcerpt: text('content_excerpt').notNull(),
  rating: integer('rating').notNull().default(5),
  bookmarkCount: integer('bookmark_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  category: text('category').notNull().default('system'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const moderationReports = pgTable('moderation_reports', {
  id: serial('id').primaryKey(),
  reporterUid: text('reporter_uid').notNull(),
  targetType: text('target_type').notNull(),
  targetLabel: text('target_label').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
