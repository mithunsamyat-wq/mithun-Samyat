import type { Express } from 'express';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  communities,
  innovationProjects,
  knowledgeResources,
  launchpadInterests,
  launchpadLaunches,
  marketplaceListings,
  messages,
  moderationReports,
  notifications,
  opportunities,
  portfolioEntries,
  socialComments,
  socialPosts,
  socialReactions,
  socialStories,
  userFollows,
  userPersonalizationPrefs,
  users,
  virtualLabRuns,
  workServiceRequests,
} from '../db/schema.ts';
import { getOrCreateUserProfile } from '../db/repository.ts';
import { sanitizePortfolioPayload } from '../utils/portfolio3dRules.ts';
import {
  simulateMaterialsReaction,
  type ChamberEnvironment,
} from '../utils/universalElementsCatalog.ts';
import { type AuthRequest, optionalAuth, requireAuth } from '../middleware/auth.ts';
import {
  canSendDirectMessage,
  isSafeExternalUrl,
  type AgeGroupTier,
} from '../utils/ecosystemRules.ts';
import { isSeedOrGuestUid, isSyntheticTestUser } from '../utils/privacyIsolationRules.ts';
import {
  extractHashtags,
  runAdaptiveInterestEngine,
  runKnowledgeConnectionEngine,
  runLaunchpadRankingEngine,
  runLearningPredictionEngine,
  runMindMatchEngine,
  runOpportunityMatchingEngine,
  runPersonalGrowthEngine,
  runProductDiscoveryEngine,
  runProductReadinessEngine,
  runSkillGraphEngine,
  runSmartWorkAllocationEngine,
  type EngineSocialPost,
  type SkillGraphPeerInput,
} from '../utils/intelligenceEngines.ts';
import { GoogleGenAI } from '@google/genai';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function sanitizeStringArray(input: unknown, maxItems = 15, maxLen = 40): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((v) => String(v ?? '').trim())
        .filter((v) => v.length > 0 && v.length <= maxLen)
    )
  ).slice(0, maxItems);
}

const MAX_CREATOR_MEDIA_DATAURL_CHARS = 4_800_000; // ~3.5 MB binary

function sanitizeCreatorMediaUrl(raw: unknown): { url: string | null; mediaType: 'image' | 'video' | null } {
  if (typeof raw !== 'string') return { url: null, mediaType: null };
  const trimmed = raw.trim();
  if (!trimmed) return { url: null, mediaType: null };

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_CREATOR_MEDIA_DATAURL_CHARS) {
      return { url: null, mediaType: null };
    }
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return { url: trimmed, mediaType: 'image' };
    }
    if (/^data:video\/(webm|mp4)(;codecs=[^;]+)?;base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return { url: trimmed, mediaType: 'video' };
    }
    return { url: null, mediaType: null };
  }

  const clipped = trimmed.slice(0, 600);
  if (isSafeExternalUrl(clipped)) {
    const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(clipped);
    return { url: clipped, mediaType: isVid ? 'video' : 'image' };
  }
  return { url: null, mediaType: null };
}

async function reverseGeocodeViaGoogle(
  lat: number,
  lng: number,
  apiKey: string
): Promise<{ formattedAddress: string; placeId: string; quotaExceeded?: boolean } | null> {
  // Modern Geocoding API v4 REST (never legacy JS google.maps.Geocoder)
  // Docs: https://developers.google.com/maps/documentation/geocoding/overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio
  const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
  url.searchParams.set('location.latitude', String(lat));
  url.searchParams.set('location.longitude', String(lng));
  url.searchParams.set('languageCode', 'en');

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'results.placeId,results.formattedAddress',
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
  });

  if (response.status === 429) {
    return { formattedAddress: '', placeId: '', quotaExceeded: true };
  }
  if (response.ok) {
    const payload = (await response.json()) as {
      results?: Array<{ formattedAddress?: string; placeId?: string }>;
    };
    const first = payload.results?.[0];
    if (first?.formattedAddress) {
      return {
        formattedAddress: first.formattedAddress,
        placeId: first.placeId ?? '',
      };
    }
  }

  // Fallback to standard Geocoding REST JSON endpoint if v4 is not enabled on key
  const legacyRestUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  legacyRestUrl.searchParams.set('latlng', `${lat},${lng}`);
  legacyRestUrl.searchParams.set('key', apiKey);
  const fallbackRes = await fetch(legacyRestUrl.toString(), {
    method: 'GET',
    headers: { 'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID },
  });
  if (fallbackRes.status === 429) {
    return { formattedAddress: '', placeId: '', quotaExceeded: true };
  }
  if (!fallbackRes.ok) return null;
  const fallbackData = (await fallbackRes.json()) as {
    status?: string;
    results?: Array<{ formatted_address?: string; place_id?: string }>;
  };
  if (fallbackData.status === 'OVER_QUERY_LIMIT') {
    return { formattedAddress: '', placeId: '', quotaExceeded: true };
  }
  const first = fallbackData.results?.[0];
  if (!first?.formatted_address) return null;
  return {
    formattedAddress: first.formatted_address,
    placeId: first.place_id ?? '',
  };
}

export function registerPlatformExpansionRoutes(app: Express): void {
  // =========================================================================
  // 1. GOOGLE MAPS PLATFORM LOCATION & REVERSE GEOCODING SERVER PROXIES
  // =========================================================================

  /**
   * Resolves approximate user location using Google Maps Platform Geolocation API
   * when browser HTML5 geolocation permission is declined or unavailable (e.g. iframe).
   * Only invoked on explicit user click ("Use My Location").
   */
  app.post('/api/maps/geolocate', optionalAuth, async (_req: AuthRequest, res) => {
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Google Maps API key is not configured on the server.',
      });
    }

    try {
      // Google Maps Platform Geolocation API (HTTPS POST with considerIp: true)
      // Docs: https://developers.google.com/maps/documentation/geolocation/overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      const geoResponse = await fetch(
        `https://www.googleapis.com/geolocation/v1/geolocate?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          },
          body: JSON.stringify({ considerIp: true }),
        }
      );

      if (geoResponse.status === 429) {
        return res.status(429).json({
          error: 'Google Maps quota reached.',
          quotaExceeded: true,
        });
      }

      if (!geoResponse.ok) {
        const errBody = await geoResponse.text().catch(() => '');
        if (errBody.includes('RESOURCE_EXHAUSTED') || errBody.includes('dailyLimitExceeded')) {
          return res.status(429).json({ error: 'Google Maps quota reached.', quotaExceeded: true });
        }
        return res.status(502).json({
          error: 'Google Geolocation service could not estimate location for this network. Search or tap the map to set your pin.',
        });
      }

      const geoData = (await geoResponse.json()) as {
        location?: { lat?: number; lng?: number };
        accuracy?: number;
      };

      const lat = geoData.location?.lat;
      const lng = geoData.location?.lng;
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        return res.status(404).json({
          error: 'No coordinates returned by Google Geolocation. Search any address or click on the map.',
        });
      }

      let formattedAddress = `Located Area (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      let placeId = '';
      const rev = await reverseGeocodeViaGoogle(lat, lng, apiKey).catch(() => null);
      if (rev?.quotaExceeded) {
        return res.status(429).json({ error: 'Google Maps quota reached.', quotaExceeded: true });
      }
      if (rev?.formattedAddress) {
        formattedAddress = rev.formattedAddress;
        placeId = rev.placeId;
      }

      res.json({
        location: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
        accuracyMeters: typeof geoData.accuracy === 'number' ? Math.round(geoData.accuracy) : null,
        formattedAddress,
        placeId,
        source: 'google_geolocation_api',
      });
    } catch (error) {
      console.error('Google Geolocation proxy error:', error);
      res.status(502).json({
        error: 'Unable to reach Google Geolocation right now. You can search an address or click on the map.',
      });
    }
  });

  /**
   * Reverse geocodes coordinates (from browser GPS or map click-to-pin) into a human-readable address.
   */
  app.post('/api/maps/reverse-geocode', optionalAuth, async (req: AuthRequest, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      return res.json({
        formattedAddress: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        placeId: '',
      });
    }

    try {
      const rev = await reverseGeocodeViaGoogle(lat, lng, apiKey);
      if (rev?.quotaExceeded) {
        return res.status(429).json({ error: 'Google Maps quota reached.', quotaExceeded: true });
      }
      res.json({
        formattedAddress:
          rev?.formattedAddress || `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        placeId: rev?.placeId || '',
      });
    } catch (error) {
      console.error('Google Reverse Geocode proxy error:', error);
      res.json({
        formattedAddress: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        placeId: '',
      });
    }
  });

  // =========================================================================
  // 2. OLYMGATE SOCIAL FEED, STORIES, REACTIONS, COMMENTS, FOLLOWS & OAIE
  // =========================================================================

  app.get('/api/social/feed', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = !req.isGuest && req.user?.uid ? req.user.uid : null;
      const filterTab = typeof req.query.tab === 'string' ? req.query.tab : 'for_you';
      const hashtagFilter =
        typeof req.query.hashtag === 'string'
          ? req.query.hashtag.replace(/^#/, '').trim().toLowerCase()
          : '';
      const searchQuery =
        typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const [rawPosts, rawStories, prefRow, followRows, myReactionRows, meRow] = await Promise.all([
        db.select().from(socialPosts).orderBy(desc(socialPosts.createdAt)).limit(100),
        db
          .select()
          .from(socialStories)
          .where(gt(socialStories.expiresAt, new Date()))
          .orderBy(desc(socialStories.createdAt))
          .limit(30),
        uid
          ? db
              .select()
              .from(userPersonalizationPrefs)
              .where(eq(userPersonalizationPrefs.userUid, uid))
              .limit(1)
          : Promise.resolve([]),
        uid
          ? db.select().from(userFollows).where(eq(userFollows.followerUid, uid))
          : Promise.resolve([]),
        uid
          ? db.select().from(socialReactions).where(eq(socialReactions.userUid, uid))
          : Promise.resolve([]),
        uid
          ? db.select().from(users).where(eq(users.uid, uid)).limit(1)
          : Promise.resolve([]),
      ]);

      const prefs = prefRow[0] ?? {
        userUid: uid ?? 'guest',
        selectedInterests: meRow[0]?.interests ?? [],
        learningGoals: meRow[0]?.skillsToLearn ?? [],
        personalizationEnabled: true,
        hiddenPostIds: [] as number[],
        hiddenCategories: [] as string[],
        blockedUids: [] as string[],
      };

      const followingUids = followRows.map((f) => f.followingUid);
      const likedPostIds = myReactionRows
        .filter((r) => r.reactionType === 'like' || r.reactionType === 'insightful' || r.reactionType === 'celebrate')
        .map((r) => r.postId);
      const savedPostIds = myReactionRows
        .filter((r) => r.reactionType === 'save')
        .map((r) => r.postId);

      const enginePosts: EngineSocialPost[] = rawPosts.map((p) => ({
        id: p.id,
        authorUid: p.authorUid,
        authorName: p.authorName,
        authorRole: p.authorRole,
        postType: p.postType,
        title: p.title,
        body: p.body,
        mediaUrl: p.mediaUrl ?? null,
        mediaType: p.mediaType ?? null,
        hashtags: Array.isArray(p.hashtags) ? p.hashtags : [],
        category: p.category,
        visibility: p.visibility,
        likeCount: p.likeCount,
        commentCount: p.commentCount,
        saveCount: p.saveCount,
        shareCount: p.shareCount,
        createdAt: p.createdAt.toISOString(),
      }));

      let ranked = runAdaptiveInterestEngine(enginePosts, {
        userUid: uid,
        selectedInterests:
          prefs.selectedInterests.length > 0
            ? prefs.selectedInterests
            : meRow[0]?.interests ?? [],
        learningGoals:
          prefs.learningGoals.length > 0
            ? prefs.learningGoals
            : meRow[0]?.skillsToLearn ?? [],
        followingUids,
        savedPostIds,
        hiddenPostIds: prefs.hiddenPostIds ?? [],
        hiddenCategories: prefs.hiddenCategories ?? [],
        blockedUids: prefs.blockedUids ?? [],
        personalizationEnabled: prefs.personalizationEnabled,
        searchTopics: searchQuery ? [searchQuery] : [],
      });

      if (filterTab === 'reels') {
        ranked = ranked.filter((p) => p.postType === 'reel' || p.postType === 'video');
      } else if (filterTab === 'projects') {
        ranked = ranked.filter(
          (p) => p.postType === 'project_demo' || p.postType === 'startup_launch'
        );
      } else if (filterTab === 'education') {
        ranked = ranked.filter(
          (p) => p.postType === 'education' || p.category.toLowerCase() === 'education'
        );
      } else if (filterTab === 'following') {
        const fSet = new Set(followingUids);
        ranked = ranked.filter((p) => fSet.has(p.authorUid) || p.authorUid === uid);
      } else if (filterTab === 'saved') {
        const sSet = new Set(savedPostIds);
        ranked = ranked.filter((p) => sSet.has(p.id));
      }

      if (hashtagFilter) {
        ranked = ranked.filter((p) =>
          p.hashtags.some((h) => h.toLowerCase() === hashtagFilter)
        );
      }
      if (searchQuery) {
        ranked = ranked.filter((p) =>
          `${p.title} ${p.body} ${p.authorName} ${p.category} ${p.hashtags.join(' ')}`
            .toLowerCase()
            .includes(searchQuery)
        );
      }

      // Compute trending hashtags from real visible posts
      const tagCounts = new Map<string, number>();
      for (const p of enginePosts) {
        for (const tag of p.hashtags) {
          tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
        }
      }
      const trendingHashtags = Array.from(tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([tag, count]) => ({ tag, count }));

      const blockedSet = new Set(prefs.blockedUids ?? []);
      const visibleStories = rawStories
        .filter((s) => !blockedSet.has(s.authorUid))
        .map((s) => ({
          id: s.id,
          authorUid: s.authorUid,
          authorName: s.authorName,
          mediaUrl: s.mediaUrl,
          caption: s.caption,
          accentTag: s.accentTag,
          expiresAt: s.expiresAt.toISOString(),
          createdAt: s.createdAt.toISOString(),
        }));

      // Fetch recent comments for visible posts
      const postIds = ranked.slice(0, 40).map((p) => p.id);
      const commentRows =
        postIds.length > 0
          ? await db
              .select()
              .from(socialComments)
              .where(inArray(socialComments.postId, postIds))
              .orderBy(desc(socialComments.createdAt))
              .limit(120)
          : [];

      const commentsByPostId: Record<
        number,
        Array<{ id: number; authorUid: string; authorName: string; content: string; createdAt: string }>
      > = {};
      for (const c of commentRows) {
        if (blockedSet.has(c.authorUid)) continue;
        if (!commentsByPostId[c.postId]) commentsByPostId[c.postId] = [];
        commentsByPostId[c.postId].push({
          id: c.id,
          authorUid: c.authorUid,
          authorName: c.authorName,
          content: c.content,
          createdAt: c.createdAt.toISOString(),
        });
      }

      res.json({
        posts: ranked.slice(0, 40).map((p) => ({
          ...p,
          likedByMe: likedPostIds.includes(p.id),
          savedByMe: savedPostIds.includes(p.id),
          followingAuthor: followingUids.includes(p.authorUid),
          comments: (commentsByPostId[p.id] ?? []).reverse(),
        })),
        stories: visibleStories,
        trendingHashtags,
        personalization: {
          selectedInterests: prefs.selectedInterests,
          learningGoals: prefs.learningGoals,
          personalizationEnabled: prefs.personalizationEnabled,
          hiddenCount: (prefs.hiddenPostIds ?? []).length,
          blockedCount: (prefs.blockedUids ?? []).length,
        },
      });
    } catch (error) {
      console.error('Social feed error:', error);
      res.status(500).json({ error: 'Unable to load OlymGate Social feed right now.' });
    }
  });

  app.post('/api/social/posts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 4000) : '';
      const postTypeRaw = typeof req.body?.postType === 'string' ? req.body.postType.trim() : 'article';
      const allowedTypes = [
        'photo',
        'video',
        'reel',
        'article',
        'project_demo',
        'startup_launch',
        'education',
      ];
      const postType = allowedTypes.includes(postTypeRaw) ? postTypeRaw : 'article';
      const category =
        typeof req.body?.category === 'string' && req.body.category.trim()
          ? req.body.category.trim().slice(0, 40)
          : 'general';
      const visibility =
        req.body?.visibility === 'private' || req.body?.visibility === 'community'
          ? req.body.visibility
          : 'public';
      const sanitizedMedia = sanitizeCreatorMediaUrl(req.body?.mediaUrl);
      const mediaUrl = sanitizedMedia.url;
      const mediaType = mediaUrl
        ? sanitizedMedia.mediaType ??
          (postType === 'video' || postType === 'reel' ? 'video' : 'image')
        : null;

      if (!body || body.length < 3) {
        return res.status(400).json({ error: 'Post content must be at least 3 characters.' });
      }

      const explicitTags = sanitizeStringArray(req.body?.hashtags, 8, 32);
      const hashtags = extractHashtags(`${title} ${body}`, explicitTags);

      const [created] = await db
        .insert(socialPosts)
        .values({
          authorUid: profile.uid,
          authorName: profile.fullName,
          authorRole: profile.role,
          postType,
          title,
          body,
          mediaUrl,
          mediaType,
          hashtags,
          category,
          visibility,
        })
        .returning();

      res.status(201).json({ post: created });
    } catch (error) {
      console.error('Create social post error:', error);
      res.status(500).json({ error: 'Unable to publish post right now.' });
    }
  });

  app.patch('/api/social/posts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const postId = Number(req.params.id);
      if (!Number.isInteger(postId) || postId <= 0) {
        return res.status(400).json({ error: 'Invalid post ID.' });
      }
      const existing = await db
        .select()
        .from(socialPosts)
        .where(eq(socialPosts.id, postId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Post not found.' });
      }
      if (existing[0].authorUid !== req.user!.uid) {
        return res.status(403).json({ error: 'You can only edit your own posts.' });
      }

      const body =
        typeof req.body?.body === 'string' && req.body.body.trim().length >= 3
          ? req.body.body.trim().slice(0, 4000)
          : existing[0].body;
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : existing[0].title;
      const hashtags = extractHashtags(`${title} ${body}`, existing[0].hashtags);

      const [updated] = await db
        .update(socialPosts)
        .set({ title, body, hashtags, updatedAt: new Date() })
        .where(eq(socialPosts.id, postId))
        .returning();

      res.json({ post: updated });
    } catch (error) {
      console.error('Edit social post error:', error);
      res.status(500).json({ error: 'Unable to update post.' });
    }
  });

  app.delete('/api/social/posts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const postId = Number(req.params.id);
      if (!Number.isInteger(postId) || postId <= 0) {
        return res.status(400).json({ error: 'Invalid post ID.' });
      }
      const existing = await db
        .select()
        .from(socialPosts)
        .where(eq(socialPosts.id, postId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Post not found.' });
      }
      if (existing[0].authorUid !== req.user!.uid) {
        return res.status(403).json({ error: 'You can only delete your own posts.' });
      }
      await db.delete(socialPosts).where(eq(socialPosts.id, postId));
      res.json({ deleted: true, id: postId });
    } catch (error) {
      console.error('Delete social post error:', error);
      res.status(500).json({ error: 'Unable to delete post.' });
    }
  });

  app.post('/api/social/posts/:id/react', requireAuth, async (req: AuthRequest, res) => {
    try {
      const postId = Number(req.params.id);
      const reactionType =
        typeof req.body?.reactionType === 'string' ? req.body.reactionType.trim() : 'like';
      if (!Number.isInteger(postId) || postId <= 0) {
        return res.status(400).json({ error: 'Invalid post ID.' });
      }
      if (!['like', 'save', 'share', 'hide'].includes(reactionType)) {
        return res.status(400).json({ error: 'Unsupported reaction type.' });
      }

      const [post] = await db
        .select()
        .from(socialPosts)
        .where(eq(socialPosts.id, postId))
        .limit(1);
      if (!post) {
        return res.status(404).json({ error: 'Post not found.' });
      }

      const uid = req.user!.uid;

      if (reactionType === 'hide') {
        const [pref] = await db
          .select()
          .from(userPersonalizationPrefs)
          .where(eq(userPersonalizationPrefs.userUid, uid))
          .limit(1);
        const hiddenPostIds = Array.from(new Set([...(pref?.hiddenPostIds ?? []), postId]));
        if (pref) {
          await db
            .update(userPersonalizationPrefs)
            .set({ hiddenPostIds, updatedAt: new Date() })
            .where(eq(userPersonalizationPrefs.userUid, uid));
        } else {
          await db.insert(userPersonalizationPrefs).values({
            userUid: uid,
            hiddenPostIds,
          });
        }
        return res.json({ hidden: true, postId });
      }

      if (reactionType === 'share') {
        const [updated] = await db
          .update(socialPosts)
          .set({ shareCount: post.shareCount + 1 })
          .where(eq(socialPosts.id, postId))
          .returning();
        return res.json({ post: updated, shared: true });
      }

      const existing = await db
        .select()
        .from(socialReactions)
        .where(
          and(
            eq(socialReactions.postId, postId),
            eq(socialReactions.userUid, uid),
            eq(socialReactions.reactionType, reactionType)
          )
        )
        .limit(1);

      let active = false;
      if (existing.length > 0) {
        await db.delete(socialReactions).where(eq(socialReactions.id, existing[0].id));
        active = false;
      } else {
        await db.insert(socialReactions).values({ postId, userUid: uid, reactionType });
        active = true;
      }

      const delta = active ? 1 : -1;
      const [updated] = await db
        .update(socialPosts)
        .set(
          reactionType === 'save'
            ? { saveCount: Math.max(0, post.saveCount + delta) }
            : { likeCount: Math.max(0, post.likeCount + delta) }
        )
        .where(eq(socialPosts.id, postId))
        .returning();

      res.json({ post: updated, active, reactionType });
    } catch (error) {
      console.error('React to post error:', error);
      res.status(500).json({ error: 'Unable to update reaction.' });
    }
  });

  app.post('/api/social/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const postId = Number(req.params.id);
      const content =
        typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 1200) : '';
      if (!Number.isInteger(postId) || postId <= 0 || content.length < 1) {
        return res.status(400).json({ error: 'Comment text is required.' });
      }

      const [post] = await db
        .select()
        .from(socialPosts)
        .where(eq(socialPosts.id, postId))
        .limit(1);
      if (!post) {
        return res.status(404).json({ error: 'Post not found.' });
      }

      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      const [comment] = await db
        .insert(socialComments)
        .values({
          postId,
          authorUid: profile.uid,
          authorName: profile.fullName,
          content,
        })
        .returning();

      await db
        .update(socialPosts)
        .set({ commentCount: post.commentCount + 1 })
        .where(eq(socialPosts.id, postId));

      res.status(201).json({
        comment: {
          id: comment.id,
          authorUid: comment.authorUid,
          authorName: comment.authorName,
          content: comment.content,
          createdAt: comment.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error('Create social comment error:', error);
      res.status(500).json({ error: 'Unable to add comment.' });
    }
  });

  app.post('/api/social/stories', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });
      const caption =
        typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 220) : '';
      const accentTag =
        typeof req.body?.accentTag === 'string' && req.body.accentTag.trim()
          ? req.body.accentTag.trim().slice(0, 24)
          : 'Update';
      const sanitizedStoryMedia = sanitizeCreatorMediaUrl(req.body?.mediaUrl);
      const mediaUrl = sanitizedStoryMedia.url;

      if (caption.length < 2) {
        return res.status(400).json({ error: 'Story caption is required.' });
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const [story] = await db
        .insert(socialStories)
        .values({
          authorUid: profile.uid,
          authorName: profile.fullName,
          mediaUrl,
          caption,
          accentTag,
          expiresAt,
        })
        .returning();

      res.status(201).json({ story });
    } catch (error) {
      console.error('Create story error:', error);
      res.status(500).json({ error: 'Unable to publish story.' });
    }
  });

  app.post('/api/social/follow/:targetUid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const targetUid = String(req.params.targetUid || '').trim();
      const followerUid = req.user!.uid;
      if (!targetUid || targetUid === followerUid) {
        return res.status(400).json({ error: 'Invalid follow target.' });
      }

      const existing = await db
        .select()
        .from(userFollows)
        .where(
          and(
            eq(userFollows.followerUid, followerUid),
            eq(userFollows.followingUid, targetUid)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await db.delete(userFollows).where(eq(userFollows.id, existing[0].id));
        return res.json({ following: false, targetUid });
      }

      await db.insert(userFollows).values({ followerUid, followingUid: targetUid });
      res.json({ following: true, targetUid });
    } catch (error) {
      console.error('Toggle follow error:', error);
      res.status(500).json({ error: 'Unable to update follow status.' });
    }
  });

  app.get('/api/personalization', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const [pref] = await db
        .select()
        .from(userPersonalizationPrefs)
        .where(eq(userPersonalizationPrefs.userUid, uid))
        .limit(1);
      res.json({
        preferences: pref ?? {
          userUid: uid,
          selectedInterests: [],
          learningGoals: [],
          personalizationEnabled: true,
          hiddenPostIds: [],
          hiddenCategories: [],
          blockedUids: [],
        },
      });
    } catch (error) {
      console.error('Get personalization prefs error:', error);
      res.status(500).json({ error: 'Unable to load personalization settings.' });
    }
  });

  app.put('/api/personalization', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const [existing] = await db
        .select()
        .from(userPersonalizationPrefs)
        .where(eq(userPersonalizationPrefs.userUid, uid))
        .limit(1);

      const resetAll = req.body?.resetRecommendations === true;
      const selectedInterests = resetAll
        ? []
        : Array.isArray(req.body?.selectedInterests)
          ? sanitizeStringArray(req.body.selectedInterests, 20, 40)
          : existing?.selectedInterests ?? [];
      const learningGoals = resetAll
        ? []
        : Array.isArray(req.body?.learningGoals)
          ? sanitizeStringArray(req.body.learningGoals, 20, 48)
          : existing?.learningGoals ?? [];
      const personalizationEnabled =
        typeof req.body?.personalizationEnabled === 'boolean'
          ? req.body.personalizationEnabled
          : existing?.personalizationEnabled ?? true;
      const hiddenPostIds = resetAll ? [] : existing?.hiddenPostIds ?? [];
      const hiddenCategories = resetAll
        ? []
        : Array.isArray(req.body?.hiddenCategories)
          ? sanitizeStringArray(req.body.hiddenCategories, 12, 32)
          : existing?.hiddenCategories ?? [];

      let blockedUids = existing?.blockedUids ?? [];
      if (typeof req.body?.blockUid === 'string' && req.body.blockUid.trim() && req.body.blockUid !== uid) {
        blockedUids = Array.from(new Set([...blockedUids, req.body.blockUid.trim()])).slice(0, 100);
      }

      if (existing) {
        const [updated] = await db
          .update(userPersonalizationPrefs)
          .set({
            selectedInterests,
            learningGoals,
            personalizationEnabled,
            hiddenPostIds,
            hiddenCategories,
            blockedUids,
            updatedAt: new Date(),
          })
          .where(eq(userPersonalizationPrefs.userUid, uid))
          .returning();
        return res.json({ preferences: updated });
      }

      const [created] = await db
        .insert(userPersonalizationPrefs)
        .values({
          userUid: uid,
          selectedInterests,
          learningGoals,
          personalizationEnabled,
          hiddenPostIds,
          hiddenCategories,
          blockedUids,
        })
        .returning();
      res.json({ preferences: created });
    } catch (error) {
      console.error('Update personalization prefs error:', error);
      res.status(500).json({ error: 'Unable to save personalization settings.' });
    }
  });

  app.post('/api/safety/report', requireAuth, async (req: AuthRequest, res) => {
    try {
      const targetType =
        typeof req.body?.targetType === 'string' ? req.body.targetType.trim().slice(0, 40) : 'social_post';
      const targetLabel =
        typeof req.body?.targetLabel === 'string' ? req.body.targetLabel.trim().slice(0, 140) : 'Item';
      const reason =
        typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
      if (reason.length < 4) {
        return res.status(400).json({ error: 'Please include a brief reason for your report.' });
      }
      const [report] = await db
        .insert(moderationReports)
        .values({
          reporterUid: req.user!.uid,
          targetType,
          targetLabel,
          reason,
          status: 'open',
        })
        .returning();
      res.status(201).json({ report });
    } catch (error) {
      console.error('Safety report error:', error);
      res.status(500).json({ error: 'Unable to submit safety report.' });
    }
  });

  // =========================================================================
  // 3. OLYMGATE 10 INTELLIGENCE ENGINES OVERVIEW & PRODUCT READINESS API
  // =========================================================================

  app.get('/api/engines/overview', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = !req.isGuest && req.user?.uid ? req.user.uid : null;
      const [allUsers, allOpps, allListings, allProjects, allResources, allCommunities, prefRows, labRunRows, postRows] =
        await Promise.all([
          db.select().from(users).limit(50),
          db.select().from(opportunities).limit(30),
          db.select().from(marketplaceListings).limit(30),
          db.select().from(innovationProjects).limit(30),
          db.select().from(knowledgeResources).limit(30),
          db.select().from(communities).limit(30),
          uid
            ? db
                .select()
                .from(userPersonalizationPrefs)
                .where(eq(userPersonalizationPrefs.userUid, uid))
                .limit(1)
            : Promise.resolve([]),
          uid
            ? db.select().from(virtualLabRuns).where(eq(virtualLabRuns.userUid, uid)).limit(50)
            : Promise.resolve([]),
          uid
            ? db.select().from(socialPosts).where(eq(socialPosts.authorUid, uid)).limit(50)
            : Promise.resolve([]),
        ]);

      const realUsers = allUsers.filter((u) => !isSeedOrGuestUid(u.uid) && !isSyntheticTestUser(u));
      const me = realUsers.find((u) => u.uid === uid) ?? null;
      const prefs = prefRows[0];

      const interests = Array.from(
        new Set([...(me?.interests ?? []), ...(prefs?.selectedInterests ?? [])])
      );
      const learningGoals = Array.from(
        new Set([...(me?.skillsToLearn ?? []), ...(prefs?.learningGoals ?? [])])
      );
      const learningLevel =
        me?.learningLevel === 'beginner' || me?.learningLevel === 'advanced'
          ? me.learningLevel
          : 'intermediate';

      const olpe = runLearningPredictionEngine({
        interests,
        learningGoals,
        learningLevel,
      });

      const peerInputs: SkillGraphPeerInput[] = realUsers.map((u) => ({
        uid: u.uid,
        fullName: u.fullName,
        username: u.username,
        country: u.country,
        learningLevel: u.learningLevel,
        interests: u.interests ?? [],
        skillsToTeach: u.skillsToTeach ?? [],
        skillsToLearn: u.skillsToLearn ?? [],
      }));

      const skillMatches = me
        ? runSkillGraphEngine(
            {
              uid: me.uid,
              fullName: me.fullName,
              username: me.username,
              country: me.country,
              learningLevel: me.learningLevel,
              interests,
              skillsToTeach: me.skillsToTeach ?? [],
              skillsToLearn: learningGoals,
            },
            peerInputs
          ).slice(0, 6)
        : [];

      const rankedOpportunities = runOpportunityMatchingEngine(
        allOpps.map((o) => ({
          id: o.id,
          title: o.title,
          organization: o.organization,
          category: o.category,
          description: o.description,
          eligibility: o.eligibility,
          deadline: o.deadline,
          rewardOrGrant: o.rewardOrGrant,
        })),
        interests,
        learningGoals
      ).slice(0, 6);

      const rankedProducts = runProductDiscoveryEngine(
        allListings.map((l) => ({
          id: l.id,
          title: l.title,
          listingType: l.listingType,
          sellerName: l.sellerName,
          priceDisplay: l.priceDisplay,
          location: l.location,
          description: l.description,
          academicIntegrityConfirmed: l.academicIntegrityConfirmed,
        })),
        interests
      ).slice(0, 6);

      const knowledgeNodes = [
        ...allProjects.map((p) => ({
          id: `project-${p.id}`,
          kind: 'project' as const,
          title: p.title,
          tags: [p.field, p.stage],
        })),
        ...allResources.map((r) => ({
          id: `resource-${r.id}`,
          kind: 'resource' as const,
          title: r.title,
          tags: [r.subject],
        })),
        ...allCommunities.map((c) => ({
          id: `community-${c.id}`,
          kind: 'community' as const,
          title: c.name,
          tags: [c.category],
        })),
      ];
      const knowledgeLinks =
        knowledgeNodes.length >= 2
          ? runKnowledgeConnectionEngine(knowledgeNodes, knowledgeNodes[0].id)
          : [];

      const personalGrowth = runPersonalGrowthEngine({
        skillsToTeach: me?.skillsToTeach ?? [],
        skillsToLearn: learningGoals,
        completedLabRuns: labRunRows.length,
        projectsCount: allProjects.filter((p) => p.creatorUid === uid).length,
        postsPublished: postRows.length,
        reputationPoints: me?.reputationPoints ?? 120,
      });

      res.json({
        olpe,
        skillMatches,
        rankedOpportunities,
        rankedProducts,
        knowledgeLinks,
        personalGrowth,
      });
    } catch (error) {
      console.error('Intelligence engines overview error:', error);
      res.status(500).json({ error: 'Unable to compute intelligence recommendations.' });
    }
  });

  app.post('/api/engines/product-readiness', optionalAuth, (req: AuthRequest, res) => {
    const body = req.body ?? {};
    const assessment = runProductReadinessEngine({
      productName: typeof body.productName === 'string' ? body.productName.slice(0, 120) : '',
      problemClear: Boolean(body.problemClear),
      targetUsersInterviewed: Math.max(0, Math.min(500, Number(body.targetUsersInterviewed) || 0)),
      prototypeBuilt: Boolean(body.prototypeBuilt),
      technicalTestsPassing: Boolean(body.technicalTestsPassing),
      pricingTransparent: Boolean(body.pricingTransparent),
      legalAgeChecked: Boolean(body.legalAgeChecked),
      privacySecurityReviewed: Boolean(body.privacySecurityReviewed),
      supportDisputePlan: Boolean(body.supportDisputePlan),
      analyticsFeedbackReady: Boolean(body.analyticsFeedbackReady),
      launchAnnouncementDrafted: Boolean(body.launchAnnouncementDrafted),
    });
    res.json({ assessment });
  });

  // =========================================================================
  // 4. OLYMGATE WORK (RAPIDO-INSPIRED SERVICE REQUESTS & ALLOCATION)
  // =========================================================================

  app.get('/api/work/requests', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const [rows, allUsers] = await Promise.all([
        db
          .select()
          .from(workServiceRequests)
          .orderBy(desc(workServiceRequests.createdAt))
          .limit(50),
        db.select().from(users).limit(50),
      ]);

      const realProviders: SkillGraphPeerInput[] = allUsers
        .filter((u) => !isSeedOrGuestUid(u.uid) && !isSyntheticTestUser(u))
        .map((u) => ({
          uid: u.uid,
          fullName: u.fullName,
          username: u.username,
          country: u.country,
          learningLevel: u.learningLevel,
          interests: u.interests ?? [],
          skillsToTeach: u.skillsToTeach ?? [],
          skillsToLearn: u.skillsToLearn ?? [],
        }));

      const enriched = rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        suggestedProviders: runSmartWorkAllocationEngine(
          {
            id: r.id,
            title: r.title,
            category: r.category,
            description: r.description,
            budgetDisplay: r.budgetDisplay,
            locationLabel: r.locationLabel,
            status: r.status,
            platformFeePct: r.platformFeePct,
          },
          realProviders.filter((p) => p.uid !== r.customerUid)
        ).slice(0, 3),
      }));

      res.json({ requests: enriched });
    } catch (error) {
      console.error('List work requests error:', error);
      res.status(500).json({ error: 'Unable to load OlymGate Work requests.' });
    }
  });

  app.post('/api/work/requests', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const category =
        typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 40) : 'tutoring';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1500) : '';
      const budgetDisplay =
        typeof req.body?.budgetDisplay === 'string'
          ? req.body.budgetDisplay.trim().slice(0, 40)
          : '$15';
      const locationLabel =
        typeof req.body?.locationLabel === 'string' && req.body.locationLabel.trim()
          ? req.body.locationLabel.trim().slice(0, 120)
          : 'Remote / Campus';
      const academicIntegrityConfirmed = req.body?.academicIntegrityConfirmed === true;

      if (!academicIntegrityConfirmed) {
        return res.status(400).json({
          error:
            'You must confirm academic integrity (no paid cheating or assessed exam completion).',
        });
      }
      if (title.length < 4 || description.length < 8) {
        return res
          .status(400)
          .json({ error: 'Please provide a clear task title and description.' });
      }

      const [created] = await db
        .insert(workServiceRequests)
        .values({
          customerUid: profile.uid,
          customerName: profile.fullName,
          title,
          category,
          description,
          budgetDisplay,
          locationLabel,
          status: 'open',
          platformFeePct: 5,
          academicIntegrityConfirmed: true,
        })
        .returning();

      res.status(201).json({ request: created });
    } catch (error) {
      console.error('Create work request error:', error);
      res.status(500).json({ error: 'Unable to post service request.' });
    }
  });

  app.patch('/api/work/requests/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const requestId = Number(req.params.id);
      if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ error: 'Invalid work request ID.' });
      }
      const [existing] = await db
        .select()
        .from(workServiceRequests)
        .where(eq(workServiceRequests.id, requestId))
        .limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'Service request not found.' });
      }

      const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';
      const uid = req.user!.uid;
      const profile = await getOrCreateUserProfile({
        uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      if (action === 'accept') {
        if (existing.status !== 'open') {
          return res.status(400).json({ error: 'Only open requests can be accepted.' });
        }
        const [updated] = await db
          .update(workServiceRequests)
          .set({
            status: 'in_progress',
            providerUid: profile.uid,
            providerName: profile.fullName,
            updatedAt: new Date(),
          })
          .where(eq(workServiceRequests.id, requestId))
          .returning();
        return res.json({ request: updated });
      }

      if (action === 'deliver') {
        if (existing.providerUid !== uid) {
          return res.status(403).json({ error: 'Only the assigned provider can mark delivery.' });
        }
        const deliverableNote =
          typeof req.body?.deliverableNote === 'string'
            ? req.body.deliverableNote.trim().slice(0, 600)
            : 'Work delivered';
        const [updated] = await db
          .update(workServiceRequests)
          .set({ status: 'delivered', deliverableNote, updatedAt: new Date() })
          .where(eq(workServiceRequests.id, requestId))
          .returning();
        return res.json({ request: updated });
      }

      if (action === 'complete') {
        if (existing.customerUid !== uid) {
          return res.status(403).json({ error: 'Only the requester can confirm completion.' });
        }
        const ratingVal = Number(req.body?.rating);
        const rating = Number.isInteger(ratingVal) && ratingVal >= 1 && ratingVal <= 5 ? ratingVal : 5;
        const reviewText =
          typeof req.body?.reviewText === 'string' ? req.body.reviewText.trim().slice(0, 400) : '';
        const [updated] = await db
          .update(workServiceRequests)
          .set({ status: 'completed', rating, reviewText, updatedAt: new Date() })
          .where(eq(workServiceRequests.id, requestId))
          .returning();
        return res.json({ request: updated });
      }

      if (action === 'dispute') {
        if (existing.customerUid !== uid && existing.providerUid !== uid) {
          return res.status(403).json({ error: 'Only request participants can open a dispute.' });
        }
        const reason =
          typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 400) : 'Dispute opened';
        const [updated] = await db
          .update(workServiceRequests)
          .set({ status: 'disputed', deliverableNote: reason, updatedAt: new Date() })
          .where(eq(workServiceRequests.id, requestId))
          .returning();
        return res.json({ request: updated });
      }

      res.status(400).json({ error: 'Unsupported action. Use accept, deliver, complete, or dispute.' });
    } catch (error) {
      console.error('Update work request error:', error);
      res.status(500).json({ error: 'Unable to update service request.' });
    }
  });

  // =========================================================================
  // 5. OLYMGATE VIRTUAL LABS PERSISTENCE (STRICTLY USER-SCOPED)
  // =========================================================================

  app.get('/api/virtual-labs/runs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const runs = await db
        .select()
        .from(virtualLabRuns)
        .where(eq(virtualLabRuns.userUid, req.user!.uid))
        .orderBy(desc(virtualLabRuns.createdAt))
        .limit(40);
      res.json({
        runs: runs.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      });
    } catch (error) {
      console.error('List virtual lab runs error:', error);
      res.status(500).json({ error: 'Unable to load saved virtual lab runs.' });
    }
  });

  app.post('/api/virtual-labs/runs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const subject =
        typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 32) : 'physics';
      const experimentId =
        typeof req.body?.experimentId === 'string'
          ? req.body.experimentId.trim().slice(0, 48)
          : 'projectile';
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 120)
          : 'Virtual Lab Experiment';
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 800) : '';
      const variablesJson =
        req.body?.variablesJson && typeof req.body.variablesJson === 'object'
          ? (req.body.variablesJson as Record<string, number | string>)
          : {};
      const resultsJson =
        req.body?.resultsJson && typeof req.body.resultsJson === 'object'
          ? (req.body.resultsJson as Record<string, number | string>)
          : {};

      const [created] = await db
        .insert(virtualLabRuns)
        .values({
          userUid: req.user!.uid,
          subject,
          experimentId,
          title,
          variablesJson,
          resultsJson,
          notes,
        })
        .returning();

      res.status(201).json({
        run: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Save virtual lab run error:', error);
      res.status(500).json({ error: 'Unable to save experiment run.' });
    }
  });

  // =========================================================================
  // 6. OLYMGATE LAUNCHPAD: GEN-Z PRODUCT, AI MODEL & STARTUP SHOWCASE
  // =========================================================================

  app.get('/api/launchpad', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid ?? null;
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const limit = Math.min(60, Math.max(10, Number(req.query.limit) || 30));

      const rows = await db
        .select()
        .from(launchpadLaunches)
        .orderBy(desc(launchpadLaunches.createdAt))
        .limit(limit);

      const filteredRows =
        category && category !== 'all' ? rows.filter((r) => r.category === category) : rows;

      const userInterests: string[] = [];
      if (uid) {
        const [u] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
        if (u) userInterests.push(...(u.interests ?? []), ...(u.skillsToLearn ?? []));
      }

      const ranked = runLaunchpadRankingEngine(
        filteredRows.map((r) => ({
          id: r.id,
          title: r.title,
          tagline: r.tagline,
          category: r.category,
          stage: r.stage,
          description: r.description,
          demoUrl: r.demoUrl,
          videoUrl: r.videoUrl,
          tags: r.tags ?? [],
          supportNeeded: r.supportNeeded ?? [],
          upvoteCount: r.upvoteCount,
          interestCount: r.interestCount,
          createdAt: r.createdAt.toISOString(),
        })),
        userInterests,
        search
      );

      const launchIds = ranked.map((r) => r.id);
      const interestRows =
        launchIds.length > 0
          ? await db
              .select()
              .from(launchpadInterests)
              .where(inArray(launchpadInterests.launchId, launchIds))
              .orderBy(desc(launchpadInterests.createdAt))
              .limit(200)
          : [];

      const byId = new Map(filteredRows.map((r) => [r.id, r]));

      res.json({
        launches: ranked.map((item) => {
          const full = byId.get(item.id)!;
          const relInterests = interestRows.filter((i) => i.launchId === item.id);
          const upvotedByMe = uid
            ? relInterests.some((i) => i.senderUid === uid && i.intentType === 'upvote')
            : false;
          const inquiries = relInterests
            .filter((i) => i.intentType !== 'upvote')
            .slice(0, 6)
            .map((i) => ({
              id: i.id,
              senderUid: i.senderUid,
              senderName: i.senderName,
              senderRole: i.senderRole,
              intentType: i.intentType,
              note: i.note,
              createdAt: i.createdAt.toISOString(),
            }));

          return {
            ...item,
            creatorUid: full.creatorUid,
            creatorName: full.creatorName,
            creatorRole: full.creatorRole,
            problemSolved: full.problemSolved,
            repoOrDocsUrl: full.repoOrDocsUrl,
            priceDisplay: full.priceDisplay,
            fundingGoalDisplay: full.fundingGoalDisplay,
            aiPolishReport: full.aiPolishReport,
            upvotedByMe,
            inquiries,
          };
        }),
      });
    } catch (error) {
      console.error('List launchpad error:', error);
      res.status(500).json({ error: 'Unable to load OlymGate Launchpad right now.' });
    }
  });

  app.post('/api/launchpad', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const tagline =
        typeof req.body?.tagline === 'string' ? req.body.tagline.trim().slice(0, 160) : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 3500) : '';
      const problemSolved =
        typeof req.body?.problemSolved === 'string'
          ? req.body.problemSolved.trim().slice(0, 1200)
          : '';
      const allowedCategories = [
        'ai_model',
        'saas_app',
        'hardware_robotics',
        'physical_product',
        'research_tool',
        'social_venture',
      ];
      const category = allowedCategories.includes(req.body?.category)
        ? String(req.body.category)
        : 'ai_model';
      const allowedStages = ['idea', 'prototype', 'deployed_beta', 'live_product'];
      const stage = allowedStages.includes(req.body?.stage) ? String(req.body.stage) : 'prototype';

      const demoUrlRaw =
        typeof req.body?.demoUrl === 'string' ? req.body.demoUrl.trim().slice(0, 400) : '';
      const videoUrlRaw =
        typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim().slice(0, 400) : '';
      const repoUrlRaw =
        typeof req.body?.repoOrDocsUrl === 'string'
          ? req.body.repoOrDocsUrl.trim().slice(0, 400)
          : '';

      const demoUrl = demoUrlRaw && isSafeExternalUrl(demoUrlRaw) ? demoUrlRaw : null;
      const videoUrl = videoUrlRaw && isSafeExternalUrl(videoUrlRaw) ? videoUrlRaw : null;
      const repoOrDocsUrl = repoUrlRaw && isSafeExternalUrl(repoUrlRaw) ? repoUrlRaw : null;

      const priceDisplay =
        typeof req.body?.priceDisplay === 'string' && req.body.priceDisplay.trim()
          ? req.body.priceDisplay.trim().slice(0, 50)
          : 'Open / Free';
      const fundingGoalDisplay =
        typeof req.body?.fundingGoalDisplay === 'string'
          ? req.body.fundingGoalDisplay.trim().slice(0, 60)
          : '';
      const supportNeeded = sanitizeStringArray(req.body?.supportNeeded, 6, 40);
      const tags = extractHashtags(
        `${title} ${tagline} ${description}`,
        sanitizeStringArray(req.body?.tags, 8, 32)
      );

      if (title.length < 3 || description.length < 10) {
        return res
          .status(400)
          .json({ error: 'Please include a clear product title and description (10+ characters).' });
      }

      const [created] = await db
        .insert(launchpadLaunches)
        .values({
          creatorUid: profile.uid,
          creatorName: profile.fullName,
          creatorRole: profile.role,
          title,
          tagline,
          category,
          stage,
          description,
          problemSolved,
          demoUrl,
          videoUrl,
          repoOrDocsUrl,
          priceDisplay,
          fundingGoalDisplay,
          supportNeeded,
          tags,
        })
        .returning();

      res.status(201).json({
        launch: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Create launchpad item error:', error);
      res.status(500).json({ error: 'Unable to publish launch right now.' });
    }
  });

  app.delete('/api/launchpad/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid launch ID.' });
      }
      const [existing] = await db
        .select()
        .from(launchpadLaunches)
        .where(eq(launchpadLaunches.id, id))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Launch not found.' });
      if (existing.creatorUid !== req.user!.uid) {
        return res.status(403).json({ error: 'You can only delete your own launch.' });
      }
      await db.delete(launchpadLaunches).where(eq(launchpadLaunches.id, id));
      res.json({ deleted: true, id });
    } catch (error) {
      console.error('Delete launchpad item error:', error);
      res.status(500).json({ error: 'Unable to delete launch.' });
    }
  });

  app.post('/api/launchpad/:id/engage', requireAuth, async (req: AuthRequest, res) => {
    try {
      const launchId = Number(req.params.id);
      if (!Number.isInteger(launchId) || launchId <= 0) {
        return res.status(400).json({ error: 'Invalid launch ID.' });
      }
      const intentType =
        typeof req.body?.intentType === 'string' ? req.body.intentType.trim() : 'upvote';
      if (!['upvote', 'buy', 'invest', 'mentor', 'collaborate'].includes(intentType)) {
        return res.status(400).json({ error: 'Unsupported engagement intent.' });
      }
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 600) : '';

      const [launch] = await db
        .select()
        .from(launchpadLaunches)
        .where(eq(launchpadLaunches.id, launchId))
        .limit(1);
      if (!launch) return res.status(404).json({ error: 'Launch not found.' });

      const profile = await getOrCreateUserProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        displayName: req.user!.name,
      });

      if (intentType === 'upvote') {
        const existing = await db
          .select()
          .from(launchpadInterests)
          .where(
            and(
              eq(launchpadInterests.launchId, launchId),
              eq(launchpadInterests.senderUid, profile.uid),
              eq(launchpadInterests.intentType, 'upvote')
            )
          )
          .limit(1);

        if (existing.length > 0) {
          await db.delete(launchpadInterests).where(eq(launchpadInterests.id, existing[0].id));
          const [updated] = await db
            .update(launchpadLaunches)
            .set({ upvoteCount: Math.max(0, launch.upvoteCount - 1) })
            .where(eq(launchpadLaunches.id, launchId))
            .returning();
          return res.json({ active: false, upvoteCount: updated.upvoteCount });
        }

        await db.insert(launchpadInterests).values({
          launchId,
          senderUid: profile.uid,
          senderName: profile.fullName,
          senderRole: profile.role,
          intentType: 'upvote',
          note: '',
        });
        const [updated] = await db
          .update(launchpadLaunches)
          .set({ upvoteCount: launch.upvoteCount + 1 })
          .where(eq(launchpadLaunches.id, launchId))
          .returning();
        return res.json({ active: true, upvoteCount: updated.upvoteCount });
      }

      const [interest] = await db
        .insert(launchpadInterests)
        .values({
          launchId,
          senderUid: profile.uid,
          senderName: profile.fullName,
          senderRole: profile.role,
          intentType,
          note: note || `Interested to ${intentType} on "${launch.title}".`,
        })
        .returning();

      await db
        .update(launchpadLaunches)
        .set({ interestCount: launch.interestCount + 1 })
        .where(eq(launchpadLaunches.id, launchId));

      if (launch.creatorUid !== profile.uid) {
        await db.insert(notifications).values({
          userUid: launch.creatorUid,
          title: `New Launchpad ${intentType.toUpperCase()} Interest`,
          message: `${profile.fullName} expressed ${intentType} interest in "${launch.title}". Open Lightning Chat to connect.`,
          category: 'launchpad',
        });
      }

      res.status(201).json({
        interest: { ...interest, createdAt: interest.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Launchpad engage error:', error);
      res.status(500).json({ error: 'Unable to record engagement right now.' });
    }
  });

  app.post('/api/launchpad/:id/ai-polish', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const launchId = Number(req.params.id);
      if (!Number.isInteger(launchId) || launchId <= 0) {
        return res.status(400).json({ error: 'Invalid launch ID.' });
      }
      const [launch] = await db
        .select()
        .from(launchpadLaunches)
        .where(eq(launchpadLaunches.id, launchId))
        .limit(1);
      if (!launch) return res.status(404).json({ error: 'Launch not found.' });

      let report = '';
      const ai = createGeminiClient();
      if (ai) {
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash',
            contents: `You are OMNARIS Product & Deployment Architect on OlymGate.
Review this real builder launch concisely (max 220 words, structured bullets):
Title: ${launch.title}
Tagline: ${launch.tagline}
Category: ${launch.category} | Stage: ${launch.stage}
Problem Solved: ${launch.problemSolved || 'Not specified'}
Description: ${launch.description}
Demo URL: ${launch.demoUrl || 'None yet'}
Video URL: ${launch.videoUrl || 'None yet'}
Support Needed: ${(launch.supportNeeded ?? []).join(', ') || 'General feedback'}

Provide:
1. Core Strengths (2 bullets)
2. Critical Gaps & Risks Found (2–3 concrete issues)
3. Recommended Deployment & Scaling Path (practical cloud/model deployment + validation step)
4. Suggested Pitch Polish (1 sharp headline).
Keep it honest and actionable without guaranteeing commercial success.`,
          });
          report = response.text?.trim() ?? '';
        } catch (aiErr) {
          console.warn('Launchpad AI polish fallback:', aiErr);
        }
      }

      if (!report) {
        report = [
          `**OMNARIS Architecture & Pitch Review — ${launch.title}**`,
          `• **Strengths**: Clear ${launch.category.replace('_', ' ')} focus at ${launch.stage.replace('_', ' ')} stage${launch.demoUrl ? ' with a live demo URL' : ''}.`,
          `• **Gaps to Close**: ${!launch.demoUrl ? 'Publish a hosted interactive demo or API endpoint so mentors/buyers can test it directly. ' : ''}${!launch.videoUrl ? 'Record a 60–90s walkthrough video explaining the real problem and live proof. ' : ''}Document unit economics, safety/privacy review, and first 10 real user testimonials.`,
          `• **Deployment Path**: Containerize your model/API (Cloud Run / serverless GPU), add rate limiting & caching, and run a 10-Stage Product Readiness Audit in Create → Build Your Business before seeking funding.`,
        ].join('\n');
      }

      if (req.user?.uid && req.user.uid === launch.creatorUid) {
        await db
          .update(launchpadLaunches)
          .set({ aiPolishReport: report, updatedAt: new Date() })
          .where(eq(launchpadLaunches.id, launchId));
      }

      res.json({ report });
    } catch (error) {
      console.error('Launchpad AI polish error:', error);
      res.status(500).json({ error: 'Unable to run AI polish review.' });
    }
  });

  // =========================================================================
  // 7. LIGHTNING PERSONAL CHAT + VOLUNTARY CONTACT SHARE (MINOR-PROTECTED)
  // =========================================================================

  function buildDmChannelId(uidA: string, uidB: string): string {
    return `dm:${[uidA, uidB].sort().join(':')}`;
  }

  app.get('/api/chat/direct/:peerUid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const peerUid = String(req.params.peerUid || '').trim();
      const myUid = req.user!.uid;
      if (!peerUid || peerUid === myUid || isSeedOrGuestUid(peerUid)) {
        return res.status(400).json({ error: 'Valid recipient member is required.' });
      }

      const [me, peer] = await Promise.all([
        getOrCreateUserProfile({
          uid: myUid,
          email: req.user!.email ?? '',
          displayName: req.user!.name,
        }),
        db.select().from(users).where(eq(users.uid, peerUid)).limit(1).then((r) => r[0] ?? null),
      ]);

      if (!peer) {
        return res.status(404).json({ error: 'Member not found.' });
      }

      const dmPolicy = canSendDirectMessage(
        (me.ageTier as AgeGroupTier) || 'adult_18_plus',
        (peer.ageTier as AgeGroupTier) || 'adult_18_plus',
        peer.allowDirectMessages
      );

      const channelId = buildDmChannelId(myUid, peerUid);
      const rows = await db
        .select()
        .from(messages)
        .where(and(eq(messages.channelType, 'direct'), eq(messages.channelId, channelId)))
        .orderBy(messages.createdAt)
        .limit(80);

      res.json({
        channelId,
        peer: {
          uid: peer.uid,
          fullName: peer.fullName,
          username: peer.username,
          role: peer.role,
          country: peer.country,
        },
        dmAllowed: dmPolicy.allowed,
        dmBlockedReason: dmPolicy.reason ?? null,
        myPhoneAvailable: Boolean(me.phoneNumber),
        messages: rows.map((m) => ({
          id: m.id,
          senderUid: m.senderUid,
          senderName: m.senderName,
          content: m.content,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Load direct chat error:', error);
      res.status(500).json({ error: 'Unable to open direct chat.' });
    }
  });

  app.post('/api/chat/direct', requireAuth, async (req: AuthRequest, res) => {
    try {
      const peerUid = typeof req.body?.peerUid === 'string' ? req.body.peerUid.trim() : '';
      const rawContent =
        typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 1500) : '';
      const shareContact = req.body?.shareContact === true;
      const customPhone =
        typeof req.body?.contactNumber === 'string'
          ? req.body.contactNumber.trim().slice(0, 32)
          : '';
      const myUid = req.user!.uid;

      if (!peerUid || peerUid === myUid || isSeedOrGuestUid(peerUid)) {
        return res.status(400).json({ error: 'Valid recipient member is required.' });
      }

      const [me, peer] = await Promise.all([
        getOrCreateUserProfile({
          uid: myUid,
          email: req.user!.email ?? '',
          displayName: req.user!.name,
        }),
        db.select().from(users).where(eq(users.uid, peerUid)).limit(1).then((r) => r[0] ?? null),
      ]);

      if (!peer) return res.status(404).json({ error: 'Recipient not found.' });

      const dmPolicy = canSendDirectMessage(
        (me.ageTier as AgeGroupTier) || 'adult_18_plus',
        (peer.ageTier as AgeGroupTier) || 'adult_18_plus',
        peer.allowDirectMessages
      );
      if (!dmPolicy.allowed) {
        return res.status(403).json({ error: dmPolicy.reason || 'Direct messaging not permitted.' });
      }

      let finalContent = rawContent;
      if (shareContact) {
        const myAge = (me.ageTier as AgeGroupTier) || 'adult_18_plus';
        if (myAge !== 'adult_18_plus') {
          return res.status(403).json({
            error:
              'Youth Safety Policy prevents sharing personal phone numbers for accounts under 18. Continue safely inside OlymGate Chat.',
          });
        }
        const numberToShare = customPhone || me.phoneNumber || '';
        if (!numberToShare || !/^[+\d][\d\s()-]{6,24}$/.test(numberToShare)) {
          return res
            .status(400)
            .json({ error: 'Enter a valid phone number to share voluntarily.' });
        }
        finalContent = `[Voluntary Contact Card] ${me.fullName} shared their phone number: ${numberToShare}`;
      }

      if (!finalContent) {
        return res.status(400).json({ error: 'Message text is required.' });
      }

      const channelId = buildDmChannelId(myUid, peerUid);
      const [created] = await db
        .insert(messages)
        .values({
          channelType: 'direct',
          channelId,
          senderUid: me.uid,
          senderName: me.fullName,
          content: finalContent,
        })
        .returning();

      await db.insert(notifications).values({
        userUid: peer.uid,
        title: `Lightning Chat from ${me.fullName}`,
        message: finalContent.slice(0, 120),
        category: 'direct_chat',
      });

      res.status(201).json({
        message: {
          id: created.id,
          senderUid: created.senderUid,
          senderName: created.senderName,
          content: created.content,
          createdAt: created.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error('Send direct chat error:', error);
      res.status(500).json({ error: 'Unable to send direct message.' });
    }
  });

  // =========================================================================
  // 8. AI MIND-MATCH COMPATIBILITY ENGINE (REAL MEMBERS ONLY)
  // =========================================================================

  app.get('/api/connect/mind-match', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid ?? null;
      const allUsers = await db.select().from(users).limit(100);
      const realUsers = allUsers.filter((u) => !isSeedOrGuestUid(u.uid) && !isSyntheticTestUser(u));

      const selfRow = uid ? realUsers.find((u) => u.uid === uid) : null;
      const selfProfile = selfRow
        ? {
            uid: selfRow.uid,
            fullName: selfRow.fullName,
            username: selfRow.username,
            role: selfRow.role,
            country: selfRow.country,
            learningLevel: selfRow.learningLevel,
            bio: selfRow.bio,
            interests: selfRow.interests ?? [],
            skillsToTeach: selfRow.skillsToTeach ?? [],
            skillsToLearn: selfRow.skillsToLearn ?? [],
          }
        : {
            uid: 'guest-ephemeral',
            fullName: 'Guest',
            username: 'guest',
            role: 'student',
            country: 'Global',
            learningLevel: 'intermediate',
            bio: '',
            interests: ['AI', 'Physics', 'Startups'],
            skillsToTeach: [],
            skillsToLearn: ['Python', 'Product Design'],
          };

      const matches = runMindMatchEngine(
        selfProfile,
        realUsers.map((u) => ({
          uid: u.uid,
          fullName: u.fullName,
          username: u.username,
          role: u.role,
          country: u.country,
          learningLevel: u.learningLevel,
          bio: u.bio,
          interests: u.interests ?? [],
          skillsToTeach: u.skillsToTeach ?? [],
          skillsToLearn: u.skillsToLearn ?? [],
        }))
      );

      res.json({ matches: matches.slice(0, 24) });
    } catch (error) {
      console.error('Mind-match error:', error);
      res.status(500).json({ error: 'Unable to compute AI Mind-Match right now.' });
    }
  });

  // =========================================================================
  // 8. OMNARIS UNIVERSAL LAB EXPERIMENT SYNTHESIZER (ALL 118 ELEMENTS & MATERIALS)
  // =========================================================================

  app.post('/api/virtual-labs/omnaris-experiment', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const materialIds = Array.isArray(req.body?.materialIds)
        ? req.body.materialIds.map((v: unknown) => String(v)).slice(0, 8)
        : [];
      const temperatureK = Number(req.body?.temperatureK ?? 298);
      const pressureAtm = Number(req.body?.pressureAtm ?? 1);
      const electricFieldKvM = Number(req.body?.electricFieldKvM ?? 0);
      const envCandidate = String(req.body?.environment ?? 'air');
      const allowedEnv: ChamberEnvironment[] = ['vacuum', 'air', 'aqueous', 'cryogenic', 'plasma'];
      const environment: ChamberEnvironment = allowedEnv.includes(envCandidate as ChamberEnvironment)
        ? (envCandidate as ChamberEnvironment)
        : 'air';
      const experimentGoal =
        typeof req.body?.experimentGoal === 'string'
          ? req.body.experimentGoal.trim().slice(0, 500)
          : '';

      if (materialIds.length === 0) {
        return res.status(400).json({ error: 'Select at least one element or material to run an experiment.' });
      }

      const physics = simulateMaterialsReaction({
        materialIds,
        temperatureK,
        pressureAtm,
        electricFieldKvM,
        environment,
      });

      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({ error: 'OMNARIS AI service is not configured on this server.' });
      }

      const materialListText = physics.selectedMaterials
        .map(
          (m) =>
            `${m.name} (${m.symbol}${m.atomicNumber ? `, Z=${m.atomicNumber}` : ''}, melt=${m.meltingPointK}K, boil=${m.boilingPointK}K, density=${m.densityGcm3} g/cm3)`
        )
        .join('; ');

      const prompt = [
        'You are OMNARIS Universal Scientific Laboratory Engine (inspired by PhET interactive simulations and university research labs).',
        'Analyze the exact virtual chamber experiment below and return strictly valid JSON with these keys:',
        '{',
        '  "experimentTitle": "string",',
        '  "balancedEquationOrMechanism": "string (chemical formula or physical/materials governing law)",',
        '  "physicalOutcome": "string (2-3 crisp sentences on exact observable 3D result)",',
        '  "energyChange": "string (e.g., Exothermic ΔH ≈ -286 kJ/mol or Endothermic phase transition)",',
        '  "observations": ["string", "string", "string"],',
        '  "stepByStepProcedure": ["string", "string", "string", "string"],',
        '  "realWorldApplications": ["string", "string"]',
        '}',
        '',
        `Selected Materials: ${materialListText}`,
        `Chamber Conditions: Temperature = ${temperatureK} K, Pressure = ${pressureAtm} atm, Electric Field = ${electricFieldKvM} kV/m, Environment = ${environment}`,
        `Computed States: Dominant Phase = ${physics.dominantPhase}, Predicted Interaction = ${physics.predictedBondType}, Reactivity Index = ${physics.reactivityIndex}/100, Thermal Energy kT = ${physics.thermalEnergyEv} eV`,
        experimentGoal ? `Student Experiment Goal: ${experimentGoal}` : 'Student Experiment Goal: Explore phase behavior, bonding, and real engineering uses.',
        'Be scientifically rigorous, honest if materials are inert or non-reactive under these conditions, and safe for virtual software simulation.',
      ].join('\n');

      const models = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
      let parsed: Record<string, unknown> | null = null;
      let modelUsed = models[0];
      let lastErr: unknown = null;

      for (const model of models) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          });
          const rawText = (response.text ?? '').trim();
          if (rawText) {
            parsed = JSON.parse(rawText) as Record<string, unknown>;
            modelUsed = model;
            break;
          }
        } catch (err) {
          lastErr = err;
        }
      }

      if (!parsed) {
        throw lastErr ?? new Error('Unable to synthesize OMNARIS lab report.');
      }

      res.json({
        physics,
        modelUsed,
        report: {
          experimentTitle: String(parsed.experimentTitle || 'Universal Materials Experiment'),
          balancedEquationOrMechanism: String(parsed.balancedEquationOrMechanism || ''),
          physicalOutcome: String(parsed.physicalOutcome || ''),
          energyChange: String(parsed.energyChange || ''),
          observations: Array.isArray(parsed.observations)
            ? parsed.observations.map((x) => String(x)).slice(0, 6)
            : [],
          stepByStepProcedure: Array.isArray(parsed.stepByStepProcedure)
            ? parsed.stepByStepProcedure.map((x) => String(x)).slice(0, 6)
            : [],
          realWorldApplications: Array.isArray(parsed.realWorldApplications)
            ? parsed.realWorldApplications.map((x) => String(x)).slice(0, 5)
            : [],
        },
      });
    } catch (error) {
      console.error('OMNARIS Universal Lab synthesis error:', error);
      res.status(502).json({
        error: 'Unable to synthesize OMNARIS lab simulation right now. Please try again.',
      });
    }
  });

  // =========================================================================
  // 9. 3D INTERACTIVE PERSONAL PORTFOLIO SHOWCASE (CLOUD SQL PERSISTENCE)
  // =========================================================================

  app.get('/api/portfolio', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const targetUid =
        typeof req.query?.uid === 'string' && req.query.uid.trim()
          ? req.query.uid.trim()
          : req.user?.uid ?? null;

      if (!targetUid) {
        return res.json({ entries: [], labRunsCount: 0 });
      }

      const [entries, labRuns] = await Promise.all([
        db
          .select()
          .from(portfolioEntries)
          .where(eq(portfolioEntries.userUid, targetUid))
          .orderBy(desc(portfolioEntries.createdAt))
          .limit(60),
        db
          .select()
          .from(virtualLabRuns)
          .where(eq(virtualLabRuns.userUid, targetUid))
          .limit(60),
      ]);

      res.json({
        entries: entries.map((e) => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
        })),
        labRunsCount: labRuns.length,
      });
    } catch (error) {
      console.error('Load portfolio entries error:', error);
      res.status(500).json({ error: 'Unable to load portfolio showcase data.' });
    }
  });

  app.post('/api/portfolio', requireAuth, async (req: AuthRequest, res) => {
    try {
      const validated = sanitizePortfolioPayload(req.body ?? {});
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const [created] = await db
        .insert(portfolioEntries)
        .values({
          userUid: req.user!.uid,
          ...validated.data,
        })
        .returning();

      res.status(201).json({
        entry: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Create portfolio entry error:', error);
      res.status(500).json({ error: 'Unable to save portfolio entry.' });
    }
  });

  app.delete('/api/portfolio/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid portfolio entry ID.' });
      }

      const deleted = await db
        .delete(portfolioEntries)
        .where(and(eq(portfolioEntries.id, id), eq(portfolioEntries.userUid, req.user!.uid)))
        .returning();

      if (deleted.length === 0) {
        return res.status(404).json({ error: 'Portfolio entry not found.' });
      }

      res.json({ deleted: true, id });
    } catch (error) {
      console.error('Delete portfolio entry error:', error);
      res.status(500).json({ error: 'Unable to delete portfolio entry.' });
    }
  });
}

