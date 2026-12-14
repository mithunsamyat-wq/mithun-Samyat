/**
 * OMNARIS Live Information Retrieval Service (Zero Paid APIs Required).
 *
 * Uses strictly allowlisted public HTTPS RSS endpoints (Google News RSS regional/topic feeds,
 * BBC World, arXiv/Nature science RSS) with 5-second timeout protection, 5-minute LRU cache,
 * date verification, and honest fallback reporting when offline or unreachable.
 */

import type { Express } from 'express';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  detectLiveNewsIntent,
  parseRssFeedXml,
  type LiveNewsArticle,
  type LiveNewsCategory,
  type LiveNewsRetrievalResult,
} from '../utils/liveNewsEngine.ts';
import { SlidingWindowRateLimiter } from '../utils/omnarisV2Memory.ts';

interface CachedLiveNews {
  result: LiveNewsRetrievalResult;
  expiresAt: number;
}

const LIVE_NEWS_CACHE = new Map<string, CachedLiveNews>();
const LIVE_NEWS_TTL_MS = 5 * 60_000;
const LIVE_NEWS_RATE_LIMITER = new SlidingWindowRateLimiter(30, 60_000);

// Strictly allowlisted public HTTPS RSS URLs (zero user-controlled hosts -> zero SSRF risk)
function buildAllowlistedFeedUrls(category: LiveNewsCategory, query: string): Array<{ url: string; source: string }> {
  const qEnc = encodeURIComponent(query.slice(0, 100));

  switch (category) {
    case 'karnataka':
      return [
        {
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} Karnataka Bengaluru`)}&hl=en-IN&gl=IN&ceid=IN:en`,
          source: 'Google News India (Karnataka)',
        },
        {
          url: 'https://news.google.com/rss/search?q=Karnataka+Bengaluru+news&hl=en-IN&gl=IN&ceid=IN:en',
          source: 'Google News Karnataka',
        },
      ];
    case 'india':
      return [
        {
          url: `https://news.google.com/rss/search?q=${qEnc}&hl=en-IN&gl=IN&ceid=IN:en`,
          source: 'Google News India',
        },
        {
          url: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
          source: 'Google News India Top Stories',
        },
      ];
    case 'ai_developments':
      return [
        {
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} artificial intelligence`)}&hl=en-US&gl=US&ceid=US:en`,
          source: 'Google News AI',
        },
        {
          url: 'https://export.arxiv.org/rss/cs.AI',
          source: 'arXiv cs.AI',
        },
      ];
    case 'research_discoveries':
      return [
        {
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} scientific research discovery`)}&hl=en-US&gl=US&ceid=US:en`,
          source: 'Google News Research',
        },
        {
          url: 'https://www.nature.com/nature.rss',
          source: 'Nature',
        },
      ];
    case 'science_tech':
      return [
        {
          url: `https://news.google.com/rss/search?q=${qEnc}&hl=en-US&gl=US&ceid=US:en`,
          source: 'Google News Tech & Science',
        },
        {
          url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
          source: 'BBC Science',
        },
      ];
    case 'business_economy':
      return [
        {
          url: `https://news.google.com/rss/search?q=${qEnc}&hl=en-IN&gl=IN&ceid=IN:en`,
          source: 'Google News Business',
        },
        {
          url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
          source: 'BBC Business',
        },
      ];
    case 'international':
      return [
        {
          url: `https://news.google.com/rss/search?q=${qEnc}&hl=en-US&gl=US&ceid=US:en`,
          source: 'Google News World',
        },
        {
          url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
          source: 'BBC World',
        },
      ];
    case 'current_events':
    default:
      return [
        {
          url: `https://news.google.com/rss/search?q=${qEnc}&hl=en-IN&gl=IN&ceid=IN:en`,
          source: 'Google News',
        },
        {
          url: 'https://feeds.bbci.co.uk/news/rss.xml',
          source: 'BBC News',
        },
      ];
  }
}

async function fetchSingleFeed(url: string, timeoutMs = 4500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'OlymGate-OMNARIS-LiveInfo/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 350_000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function retrieveLiveInformation(params: {
  query: string;
  category?: LiveNewsCategory;
  limit?: number;
}): Promise<LiveNewsRetrievalResult> {
  const cleanQuery = (params.query || '').trim().slice(0, 160);
  const detected = detectLiveNewsIntent(cleanQuery);
  const category = params.category ?? detected.category;
  const searchQuery = detected.searchQuery || cleanQuery || 'latest world and India news';
  const limit = Math.min(10, Math.max(1, params.limit ?? 6));

  const cacheKey = `${category}::${searchQuery.toLowerCase()}`;
  const cached = LIVE_NEWS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const feeds = buildAllowlistedFeedUrls(category, searchQuery);
  const fetched = await Promise.all(
    feeds.map(async (f) => ({
      source: f.source,
      xml: await fetchSingleFeed(f.url),
    }))
  );

  const seenLinks = new Set<string>();
  const articles: LiveNewsArticle[] = [];
  const nowMs = Date.now();

  for (const feed of fetched) {
    if (!feed.xml) continue;
    const parsed = parseRssFeedXml(feed.xml, category, feed.source, nowMs, limit);
    for (const item of parsed) {
      if (seenLinks.has(item.link)) continue;
      seenLinks.add(item.link);
      articles.push(item);
    }
  }

  // Sort freshest articles first
  articles.sort((a, b) => {
    const aMs = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const bMs = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return bMs - aMs;
  });

  const topArticles = articles.slice(0, limit);
  const result: LiveNewsRetrievalResult =
    topArticles.length > 0
      ? {
          available: true,
          query: searchQuery,
          category,
          retrievedAt: new Date().toISOString(),
          articles: topArticles,
          providerLabel: 'Public Verified RSS Feeds (Google News / BBC / Nature / arXiv)',
        }
      : {
          available: false,
          query: searchQuery,
          category,
          retrievedAt: new Date().toISOString(),
          articles: [],
          providerLabel: 'Public RSS Feeds',
          unavailableReason:
            'Live news feeds could not be reached right now. OMNARIS will not guess or fabricate current events.',
        };

  if (LIVE_NEWS_CACHE.size > 60) {
    const oldest = LIVE_NEWS_CACHE.keys().next().value;
    if (oldest) LIVE_NEWS_CACHE.delete(oldest);
  }
  LIVE_NEWS_CACHE.set(cacheKey, {
    result,
    expiresAt: Date.now() + (result.available ? LIVE_NEWS_TTL_MS : 45_000),
  });

  return result;
}

export function registerLiveNewsRoutes(app: Express): void {
  app.get('/api/live-info/search', optionalAuth, async (req: AuthRequest, res) => {
    const limitKey = req.user?.uid || req.ip || 'anon';
    const rateCheck = LIVE_NEWS_RATE_LIMITER.check(limitKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: 'Live information search rate limit reached. Please retry shortly.',
        retryAfterMs: rateCheck.retryAfterMs,
      });
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
    const rawCat = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const validCategories = new Set<LiveNewsCategory>([
      'international',
      'india',
      'karnataka',
      'science_tech',
      'ai_developments',
      'business_economy',
      'research_discoveries',
      'current_events',
    ]);
    const category = validCategories.has(rawCat as LiveNewsCategory)
      ? (rawCat as LiveNewsCategory)
      : undefined;

    const result = await retrieveLiveInformation({
      query: q || 'latest news today',
      category,
      limit: Number(req.query.limit) || 6,
    });

    return res.json(result);
  });
}
