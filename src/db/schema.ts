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

export interface OrchestratorSubtaskRecord {
  id: string;
  agentId: string;
  agentName: string;
  division: string;
  question: string;
  assignedModel: string;
  assignedProvider: string;
  status: 'pending' | 'running' | 'completed' | 'fallback' | 'failed';
  output: string;
  latencyMs: number;
  promptTokens: number;
  responseTokens: number;
  attempts: number;
  usedSearchGrounding?: boolean;
  errorMessage?: string;
}

export interface OrchestratorSourceRecord {
  title: string;
  url: string;
}

export interface OrchestratorQualityRecord {
  score: number;
  label: 'Verified & Comprehensive' | 'Strong' | 'Partial (Review Recommended)';
  notes: string[];
  disagreementsFound: number;
  uncertaintyFlagged: boolean;
}

export const aiOrchestrationJobs = pgTable('ai_orchestration_jobs', {
  id: text('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  mode: text('mode').notNull().default('auto'),
  prompt: text('prompt').notNull(),
  status: text('status').notNull().default('queued'),
  progressPct: integer('progress_pct').notNull().default(0),
  stageLabel: text('stage_label').notNull().default('Queued'),
  intentSummary: text('intent_summary').notNull().default(''),
  subtasksJson: jsonb('subtasks_json').$type<OrchestratorSubtaskRecord[]>().notNull().default([]),
  disagreementsJson: jsonb('disagreements_json').$type<string[]>().notNull().default([]),
  sourcesJson: jsonb('sources_json').$type<OrchestratorSourceRecord[]>().notNull().default([]),
  qualityReportJson: jsonb('quality_report_json').$type<OrchestratorQualityRecord | null>(),
  finalAnswer: text('final_answer').notNull().default(''),
  totalTokens: integer('total_tokens').notNull().default(0),
  estimatedCostUsd: text('estimated_cost_usd').notNull().default('0.0000'),
  totalLatencyMs: integer('total_latency_ms').notNull().default(0),
  cached: boolean('cached').notNull().default(false),
  requiresExternalApproval: boolean('requires_external_approval').notNull().default(false),
  approvalNotice: text('approval_notice').notNull().default(''),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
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
  pickupAddress: text('pickup_address').notNull().default(''),
  pickupPlaceId: text('pickup_place_id').notNull().default(''),
  dropoffAddress: text('dropoff_address').notNull().default(''),
  dropoffPlaceId: text('dropoff_place_id').notNull().default(''),
  travelMode: text('travel_mode').notNull().default('DRIVING'),
  estimatedDistanceText: text('estimated_distance_text').notNull().default(''),
  estimatedDurationText: text('estimated_duration_text').notNull().default(''),
  deliveryStatus: text('delivery_status').notNull().default('pending_pickup'),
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

// --- OlymGate Social, Personalization, Work & Virtual Labs Tables ---

export const socialPosts = pgTable('social_posts', {
  id: serial('id').primaryKey(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull().default('student'),
  postType: text('post_type').notNull().default('article'),
  title: text('title').notNull().default(''),
  body: text('body').notNull(),
  mediaUrl: text('media_url'),
  mediaType: text('media_type'),
  hashtags: jsonb('hashtags').$type<string[]>().notNull().default([]),
  category: text('category').notNull().default('general'),
  visibility: text('visibility').notNull().default('public'),
  communityId: integer('community_id'),
  likeCount: integer('like_count').notNull().default(0),
  commentCount: integer('comment_count').notNull().default(0),
  saveCount: integer('save_count').notNull().default(0),
  shareCount: integer('share_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const socialComments = pgTable('social_comments', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => socialPosts.id, { onDelete: 'cascade' })
    .notNull(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const socialReactions = pgTable('social_reactions', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => socialPosts.id, { onDelete: 'cascade' })
    .notNull(),
  userUid: text('user_uid').notNull(),
  reactionType: text('reaction_type').notNull().default('like'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const socialStories = pgTable('social_stories', {
  id: serial('id').primaryKey(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  mediaUrl: text('media_url'),
  caption: text('caption').notNull(),
  accentTag: text('accent_tag').notNull().default('Update'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userFollows = pgTable('user_follows', {
  id: serial('id').primaryKey(),
  followerUid: text('follower_uid').notNull(),
  followingUid: text('following_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userPersonalizationPrefs = pgTable('user_personalization_prefs', {
  userUid: text('user_uid').primaryKey(),
  selectedInterests: jsonb('selected_interests').$type<string[]>().notNull().default([]),
  learningGoals: jsonb('learning_goals').$type<string[]>().notNull().default([]),
  personalizationEnabled: boolean('personalization_enabled').notNull().default(true),
  hiddenPostIds: jsonb('hidden_post_ids').$type<number[]>().notNull().default([]),
  hiddenCategories: jsonb('hidden_categories').$type<string[]>().notNull().default([]),
  blockedUids: jsonb('blocked_uids').$type<string[]>().notNull().default([]),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workServiceRequests = pgTable('work_service_requests', {
  id: serial('id').primaryKey(),
  customerUid: text('customer_uid').notNull(),
  customerName: text('customer_name').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('tutoring'),
  description: text('description').notNull(),
  budgetDisplay: text('budget_display').notNull(),
  locationLabel: text('location_label').notNull().default('Remote / Campus'),
  status: text('status').notNull().default('open'),
  providerUid: text('provider_uid'),
  providerName: text('provider_name'),
  platformFeePct: integer('platform_fee_pct').notNull().default(5),
  academicIntegrityConfirmed: boolean('academic_integrity_confirmed').notNull().default(true),
  deliverableNote: text('deliverable_note').notNull().default(''),
  rating: integer('rating'),
  reviewText: text('review_text').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const virtualLabRuns = pgTable('virtual_lab_runs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  subject: text('subject').notNull(),
  experimentId: text('experiment_id').notNull(),
  title: text('title').notNull(),
  variablesJson: jsonb('variables_json').$type<Record<string, number | string>>().notNull().default({}),
  resultsJson: jsonb('results_json').$type<Record<string, number | string>>().notNull().default({}),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- OlymGate Launchpad: Product, AI Model & Startup Showcase ---

export const launchpadLaunches = pgTable('launchpad_launches', {
  id: serial('id').primaryKey(),
  creatorUid: text('creator_uid').notNull(),
  creatorName: text('creator_name').notNull(),
  creatorRole: text('creator_role').notNull().default('builder'),
  title: text('title').notNull(),
  tagline: text('tagline').notNull().default(''),
  category: text('category').notNull().default('ai_model'),
  stage: text('stage').notNull().default('prototype'),
  description: text('description').notNull(),
  problemSolved: text('problem_solved').notNull().default(''),
  demoUrl: text('demo_url'),
  videoUrl: text('video_url'),
  repoOrDocsUrl: text('repo_or_docs_url'),
  priceDisplay: text('price_display').notNull().default('Open / Free'),
  fundingGoalDisplay: text('funding_goal_display').notNull().default(''),
  supportNeeded: jsonb('support_needed').$type<string[]>().notNull().default([]),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  upvoteCount: integer('upvote_count').notNull().default(0),
  interestCount: integer('interest_count').notNull().default(0),
  aiPolishReport: text('ai_polish_report').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const launchpadInterests = pgTable('launchpad_interests', {
  id: serial('id').primaryKey(),
  launchId: integer('launch_id')
    .references(() => launchpadLaunches.id, { onDelete: 'cascade' })
    .notNull(),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').notNull().default('member'),
  intentType: text('intent_type').notNull().default('upvote'), // upvote | buy | invest | mentor | collaborate
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- NEXUS: OlymGate Global Communication Network Tables ---

export const nexusRooms = pgTable('nexus_rooms', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  topic: text('topic').notNull().default('General'),
  country: text('country').notNull().default('Global'),
  language: text('language').notNull().default('en'),
  roomType: text('room_type').notNull().default('global_room'), // global_room | meet_collab | community
  description: text('description').notNull().default(''),
  agenda: text('agenda').notNull().default(''),
  creatorUid: text('creator_uid').notNull(),
  creatorName: text('creator_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nexusMessages = pgTable('nexus_messages', {
  id: serial('id').primaryKey(),
  channelType: text('channel_type').notNull().default('room'), // direct | room
  channelId: text('channel_id').notNull(),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  content: text('content').notNull().default(''),
  mediaType: text('media_type').notNull().default('text'), // text | image | document | voice
  mediaName: text('media_name').notNull().default(''),
  mediaDataUrl: text('media_data_url'),
  sourceLanguage: text('source_language').notNull().default('auto'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nexusMeetingNotes = pgTable('nexus_meeting_notes', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id').references(() => nexusRooms.id, { onDelete: 'cascade' }),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull().default('Member'),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  decisions: jsonb('decisions').$type<string[]>().notNull().default([]),
  actionItems: jsonb('action_items').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nexusUserBlocks = pgTable('nexus_user_blocks', {
  id: serial('id').primaryKey(),
  blockerUid: text('blocker_uid').notNull(),
  blockedUid: text('blocked_uid').notNull(),
  reason: text('reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nexusCommPrefs = pgTable('nexus_comm_prefs', {
  userUid: text('user_uid').primaryKey(),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  country: text('country').notNull().default('Global'),
  spokenLanguages: jsonb('spoken_languages').$type<string[]>().notNull().default(['en']),
  allowCalls: boolean('allow_calls').notNull().default(true),
  allowGlobalConnect: boolean('allow_global_connect').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- 3D Interactive Personal Portfolio Showcase Table ---

export const portfolioEntries = pgTable('portfolio_entries', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  entryType: text('entry_type').notNull().default('project'), // project | achievement | earning | talent
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  description: text('description').notNull().default(''),
  amountUsd: integer('amount_usd').notNull().default(0),
  metricLabel: text('metric_label').notNull().default(''),
  accentHex: text('accent_hex').notNull().default('#ff6b00'),
  linkUrl: text('link_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});



