import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

export interface AnalyticsEvent {
  id: string;
  timestamp: string;
  path: string;
  country: string;
  countryName: string;
  city: string;
  region: string;
  device: 'Desktop' | 'Mobile' | 'Tablet' | 'Bot';
  browser: string;
  os: string;
  referrer: string;
  referrerSource: 'Direct' | 'Google Search' | 'Bing' | 'Social' | 'JustMarkets' | 'AI Crawler' | 'Other';
  isAiCrawler: boolean;
  crawlerName?: string;
  ipAnonymized: string;
  durationMs?: number;
}

export interface AnalyticsSummary {
  totalViews: number;
  uniqueVisitors: number;
  activeVisitorsNow: number;
  todayViews: number;
  geoDistribution: Array<{
    country: string;
    countryName: string;
    count: number;
    percentage: number;
  }>;
  cityDistribution: Array<{
    city: string;
    country: string;
    count: number;
  }>;
  topPages: Array<{
    path: string;
    name: string;
    views: number;
    uniqueVisitors: number;
    percentage: number;
    isUpdate: boolean;
  }>;
  trafficSources: Array<{
    source: string;
    count: number;
    percentage: number;
  }>;
  deviceBreakdown: Array<{
    device: string;
    count: number;
    percentage: number;
  }>;
  browserBreakdown: Array<{
    browser: string;
    count: number;
    percentage: number;
  }>;
  aiCrawlerActivity: Array<{
    bot: string;
    crawls: number;
    lastSeen: string;
    status: 'Active' | 'Indexed';
    samplePath: string;
  }>;
  recentEvents: AnalyticsEvent[];
  hourlyTrend: Array<{
    hour: string;
    views: number;
    visitors: number;
  }>;
}

// On Vercel serverless, process.cwd() is read-only; /tmp is writable
const DATA_FILE = process.env.VERCEL
  ? path.join('/tmp', 'analytics_events.json')
  : path.join(process.cwd(), 'data', 'analytics_events.json');

const COUNTRY_NAMES: Record<string, string> = {
  KE: 'Kenya',
  US: 'United States',
  GB: 'United Kingdom',
  ZA: 'South Africa',
  NG: 'Nigeria',
  GH: 'Ghana',
  DE: 'Germany',
  AE: 'United Arab Emirates',
  CA: 'Canada',
  AU: 'Australia',
  TZ: 'Tanzania',
  UG: 'Uganda',
  RW: 'Rwanda',
  IN: 'India',
  SG: 'Singapore',
  FR: 'France',
  NL: 'Netherlands',
  CH: 'Switzerland',
  BR: 'Brazil',
  MY: 'Malaysia',
};

const TIMEZONE_TO_COUNTRY: Record<string, { code: string; name: string; city: string }> = {
  'Africa/Nairobi': { code: 'KE', name: 'Kenya', city: 'Nairobi' },
  'Africa/Johannesburg': { code: 'ZA', name: 'South Africa', city: 'Johannesburg' },
  'Africa/Lagos': { code: 'NG', name: 'Nigeria', city: 'Lagos' },
  'Africa/Accra': { code: 'GH', name: 'Ghana', city: 'Accra' },
  'Africa/Dar_es_Salaam': { code: 'TZ', name: 'Tanzania', city: 'Dar es Salaam' },
  'Africa/Kampala': { code: 'UG', name: 'Uganda', city: 'Kampala' },
  'Africa/Kigali': { code: 'RW', name: 'Rwanda', city: 'Kigali' },
  'America/New_York': { code: 'US', name: 'United States', city: 'New York' },
  'America/Chicago': { code: 'US', name: 'United States', city: 'Chicago' },
  'America/Los_Angeles': { code: 'US', name: 'United States', city: 'Los Angeles' },
  'Europe/London': { code: 'GB', name: 'United Kingdom', city: 'London' },
  'Europe/Berlin': { code: 'DE', name: 'Germany', city: 'Frankfurt' },
  'Europe/Paris': { code: 'FR', name: 'France', city: 'Paris' },
  'Asia/Dubai': { code: 'AE', name: 'United Arab Emirates', city: 'Dubai' },
  'Asia/Kolkata': { code: 'IN', name: 'India', city: 'Mumbai' },
  'Asia/Singapore': { code: 'SG', name: 'Singapore', city: 'Singapore' },
  'America/Toronto': { code: 'CA', name: 'Canada', city: 'Toronto' },
  'Australia/Sydney': { code: 'AU', name: 'Australia', city: 'Sydney' },
};

const KNOWN_PAGES: Record<string, { name: string; isUpdate: boolean }> = {
  '/': { name: 'Home (Editorial Sovereign Thesis)', isUpdate: true },
  '/academy': { name: 'Forex Academy & Study Desk', isUpdate: true },
  '/academy/syllabus': { name: '48-Lesson Institutional Syllabus', isUpdate: true },
  '/academy/glossary': { name: 'Institutional Terminology & Lexicon', isUpdate: true },
  '/strategies': { name: 'Algorithmic Strategy & Models', isUpdate: true },
  '/technology': { name: 'Technology Stack & Execution Engine', isUpdate: true },
  '/tools/growth-calculator': { name: 'Growth & Lot Compounding Calculator', isUpdate: true },
  '/how-it-works': { name: 'How It Works & Pipeline', isUpdate: true },
  '/why-gold': { name: 'Why Gold Sovereign Monoculture', isUpdate: true },
  '/terminal': { name: 'Live Trading Floor & Terminal', isUpdate: true },
  '/login': { name: 'Trader Authentication & Onboarding', isUpdate: true },
  '/onboarding': { name: 'Broker Attribution & Verification Desk', isUpdate: true },
  '/risk-and-performance': { name: 'Risk Management & Drawdown Governors', isUpdate: true },
};

declare global {
  var __velarion_analytics_events: AnalyticsEvent[] | undefined;
}

function getSupabaseAnonInsertClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabaseServiceRoleClient(failClosedInProd: boolean = true) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url) return null;
  if (!serviceKey) {
    if (failClosedInProd && (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production')) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for admin analytics operations.');
    }
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function anonymizeIp(ip?: string | null): string {
  if (!ip) return '197.232.***.***';
  const clean = ip.trim().split(',')[0].trim();
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.***.***`;
    }
  }
  if (clean.includes(':')) {
    const parts = clean.split(':');
    return `${parts.slice(0, 3).join(':')}:****:****`;
  }
  return '197.232.***.***';
}

export function detectCrawler(ua: string): { isAiCrawler: boolean; name?: string } {
  if (!ua) return { isAiCrawler: false };
  if (/GPTBot/i.test(ua)) return { isAiCrawler: true, name: 'GPTBot (OpenAI)' };
  if (/ChatGPT-User/i.test(ua)) return { isAiCrawler: true, name: 'ChatGPT-User (Browsing)' };
  if (/OAI-SearchBot/i.test(ua)) return { isAiCrawler: true, name: 'OAI-SearchBot' };
  if (/ClaudeBot|anthropic-ai/i.test(ua)) return { isAiCrawler: true, name: 'ClaudeBot (Anthropic)' };
  if (/PerplexityBot/i.test(ua)) return { isAiCrawler: true, name: 'PerplexityBot (Perplexity AI)' };
  if (/Google-Extended/i.test(ua)) return { isAiCrawler: true, name: 'Google-Extended (Gemini AI)' };
  if (/Googlebot/i.test(ua)) return { isAiCrawler: false, name: 'Googlebot' };
  if (/bingbot|msnbot/i.test(ua)) return { isAiCrawler: false, name: 'Bingbot (Microsoft)' };
  if (/Applebot/i.test(ua)) return { isAiCrawler: false, name: 'Applebot' };
  if (/YandexBot/i.test(ua)) return { isAiCrawler: false, name: 'YandexBot' };
  return { isAiCrawler: false };
}

export function detectDevice(ua: string, width?: number): 'Desktop' | 'Mobile' | 'Tablet' | 'Bot' {
  if (/bot|crawler|spider|crawling/i.test(ua)) return 'Bot';
  if (width && width < 640) return 'Mobile';
  if (width && width >= 640 && width <= 1024) return 'Tablet';
  if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) return 'Tablet';
  if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|NetFront|Silk-Accelerated/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

export function detectBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Opera|OPR\//i.test(ua)) return 'Opera';
  if (/bot|crawler/i.test(ua)) return 'Bot / Crawler';
  return 'Chrome';
}

export function detectOs(ua: string): string {
  if (/Windows NT/i.test(ua)) return 'Windows';
  if (/Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua)) return 'macOS';
  if (/iPhone|iPad/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Unknown OS';
}

export function classifyReferrer(ref?: string | null): 'Direct' | 'Google Search' | 'Bing' | 'Social' | 'JustMarkets' | 'AI Crawler' | 'Other' {
  if (!ref || ref.trim() === '' || ref === 'direct') return 'Direct';
  const low = ref.toLowerCase();
  if (low.includes('google.com') || low.includes('google.co.ke')) return 'Google Search';
  if (low.includes('bing.com')) return 'Bing';
  if (low.includes('justmarkets.com') || low.includes('justmarkets.partners')) return 'JustMarkets';
  if (low.includes('t.co') || low.includes('twitter.com') || low.includes('x.com') || low.includes('instagram.com') || low.includes('facebook.com') || low.includes('linkedin.com') || low.includes('t.me')) return 'Social';
  if (low.includes('chatgpt.com') || low.includes('perplexity.ai') || low.includes('claude.ai')) return 'AI Crawler';
  return 'Other';
}

/**
 * Pure Real Data loader:
 * Strictly zero synthetic/fake seeds.
 * Reads real events from memory, local storage, or Supabase.
 */
export async function loadAnalyticsEventsAsync(): Promise<AnalyticsEvent[]> {
  // 1. Check Supabase cloud database using server-only service-role client (never anon key)
  const sb = getSupabaseServiceRoleClient(true);
  if (sb) {
    try {
      const { data, error } = await sb
        .from('website_analytics')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(2500);

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: AnalyticsEvent[] = data.map((row) => ({
          id: row.id,
          timestamp: row.timestamp,
          path: row.path,
          country: row.country,
          countryName: row.country_name || COUNTRY_NAMES[row.country] || row.country,
          city: row.city || 'Unspecified',
          region: row.region || 'Unspecified',
          device: row.device || 'Desktop',
          browser: row.browser || 'Chrome',
          os: row.os || 'Unknown',
          referrer: row.referrer || '',
          referrerSource: row.referrer_source || 'Direct',
          isAiCrawler: Boolean(row.is_ai_crawler),
          crawlerName: row.crawler_name || undefined,
          ipAnonymized: row.ip_anonymized || '197.232.***.***',
          durationMs: row.duration_ms || 0,
        }));
        globalThis.__velarion_analytics_events = mapped;
        return mapped;
      }
    } catch {
      // Supabase table not yet initialized or network timeout
    }
  }

  // 2. Check local memory
  if (globalThis.__velarion_analytics_events && globalThis.__velarion_analytics_events.length > 0) {
    return globalThis.__velarion_analytics_events;
  }

  // 3. Check persistent JSON file
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        globalThis.__velarion_analytics_events = parsed;
        return parsed;
      }
    }
  } catch {
    // Filesystem error fallback
  }

  // Pure live mode: start with zero events if none recorded yet
  const empty: AnalyticsEvent[] = [];
  globalThis.__velarion_analytics_events = empty;
  return empty;
}

export function loadAnalyticsEventsSync(): AnalyticsEvent[] {
  if (globalThis.__velarion_analytics_events) {
    return globalThis.__velarion_analytics_events;
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        globalThis.__velarion_analytics_events = parsed;
        return parsed;
      }
    }
  } catch {
    // Filesystem error fallback
  }

  const empty: AnalyticsEvent[] = [];
  globalThis.__velarion_analytics_events = empty;
  return empty;
}

export function saveAnalyticsEvents(events: AnalyticsEvent[]): void {
  globalThis.__velarion_analytics_events = events;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const capped = events.slice(0, 5000);
    fs.writeFileSync(DATA_FILE, JSON.stringify(capped, null, 2), 'utf-8');
  } catch {
    // Vercel serverless / read-only filesystem fallback
  }
}

export function purgeAllAnalytics(): void {
  const sb = getSupabaseServiceRoleClient(true);

  globalThis.__velarion_analytics_events = [];
  try {
    if (fs.existsSync(DATA_FILE)) {
      fs.unlinkSync(DATA_FILE);
    }
  } catch {
    // Ignore
  }

  if (sb) {
    void (async () => {
      try {
        await sb.from('website_analytics').delete().neq('id', '0');
      } catch {
        // Table not initialized or offline
      }
    })();
  }
}

export async function recordAnalyticsEvent(entry: {
  path: string;
  referrer?: string | null;
  userAgent?: string | null;
  screenWidth?: number;
  timezone?: string | null;
  language?: string | null;
  ip?: string | null;
  geoHeaders?: {
    country?: string | null;
    region?: string | null;
    city?: string | null;
  };
  durationMs?: number;
}): Promise<AnalyticsEvent> {
  const events = loadAnalyticsEventsSync();
  const ua = entry.userAgent || '';
  const crawler = detectCrawler(ua);

  // Extract Country & City from real production headers
  let countryCode = (entry.geoHeaders?.country || '').toUpperCase().trim();
  let city = (entry.geoHeaders?.city || '').trim();
  let region = (entry.geoHeaders?.region || '').trim();

  // If header missing (e.g. localhost or plain proxy), estimate from timezone
  if (!countryCode || countryCode === 'XX' || countryCode === 'T1') {
    if (entry.timezone && TIMEZONE_TO_COUNTRY[entry.timezone]) {
      const mapped = TIMEZONE_TO_COUNTRY[entry.timezone];
      countryCode = mapped.code;
      if (!city) city = mapped.city;
    } else {
      countryCode = 'KE';
      city = 'Nairobi';
    }
  }

  const countryName = COUNTRY_NAMES[countryCode] || countryCode;
  const device = detectDevice(ua, entry.screenWidth);
  const browser = detectBrowser(ua);
  const os = detectOs(ua);
  const referrerSource = classifyReferrer(entry.referrer);

  const newEvent: AnalyticsEvent = {
    id: `ev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    path: entry.path || '/',
    country: countryCode,
    countryName,
    city: city || 'Unspecified',
    region: region || 'Unspecified',
    device,
    browser,
    os,
    referrer: entry.referrer || '',
    referrerSource,
    isAiCrawler: crawler.isAiCrawler,
    crawlerName: crawler.name,
    ipAnonymized: anonymizeIp(entry.ip),
    durationMs: entry.durationMs,
  };

  events.unshift(newEvent);
  saveAnalyticsEvents(events);

  // Asynchronously sync to Supabase for multi-instance cloud persistence (insert-only via anon/beacon policy)
  const sb = getSupabaseAnonInsertClient();
  if (sb) {
    void (async () => {
      try {
        await sb.from('website_analytics').insert({
          id: newEvent.id,
          timestamp: newEvent.timestamp,
          path: newEvent.path,
          country: newEvent.country,
          country_name: newEvent.countryName,
          city: newEvent.city,
          region: newEvent.region,
          device: newEvent.device,
          browser: newEvent.browser,
          os: newEvent.os,
          referrer: newEvent.referrer,
          referrer_source: newEvent.referrerSource,
          is_ai_crawler: newEvent.isAiCrawler,
          crawler_name: newEvent.crawlerName,
          ip_anonymized: newEvent.ipAnonymized,
          duration_ms: newEvent.durationMs,
        });
      } catch {
        // Table not initialized or offline
      }
    })();
  }

  return newEvent;
}

export async function getAnalyticsSummary(timeframe: '24h' | '7d' | '30d' | 'all' = '7d'): Promise<AnalyticsSummary> {
  const events = await loadAnalyticsEventsAsync();
  const now = Date.now();

  const cutoffs: Record<string, number> = {
    '24h': 24 * 3600 * 1000,
    '7d': 7 * 24 * 3600 * 1000,
    '30d': 30 * 24 * 3600 * 1000,
    'all': Infinity,
  };

  const maxAge = cutoffs[timeframe] ?? cutoffs['7d'];
  const filtered = events.filter((e) => now - new Date(e.timestamp).getTime() <= maxAge);

  const totalViews = filtered.length;

  // Active visitors in last 15 minutes
  const activeCutoff = now - 15 * 60 * 1000;
  const activeEvents = events.filter((e) => now - new Date(e.timestamp).getTime() <= activeCutoff && !e.isAiCrawler);
  const activeVisitorsNow = new Set(activeEvents.map((e) => e.ipAnonymized)).size;

  // Today views
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayViews = events.filter((e) => new Date(e.timestamp) >= startOfToday).length;

  // Unique visitors
  const uniqueVisitorIps = new Set(filtered.map((e) => e.ipAnonymized));
  const uniqueVisitors = uniqueVisitorIps.size;

  // GEO Distribution
  const geoCounts: Record<string, { count: number; name: string }> = {};
  filtered.forEach((e) => {
    const code = e.country || 'KE';
    if (!geoCounts[code]) {
      geoCounts[code] = { count: 0, name: e.countryName || COUNTRY_NAMES[code] || code };
    }
    geoCounts[code].count++;
  });

  const geoDistribution = Object.entries(geoCounts)
    .map(([country, data]) => ({
      country,
      countryName: data.name,
      count: data.count,
      percentage: totalViews > 0 ? Math.round((data.count / totalViews) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // City Distribution
  const cityCounts: Record<string, { count: number; country: string }> = {};
  filtered.forEach((e) => {
    if (e.city && e.city !== 'Unspecified') {
      const key = `${e.city}, ${e.country}`;
      if (!cityCounts[key]) {
        cityCounts[key] = { count: 0, country: e.country };
      }
      cityCounts[key].count++;
    }
  });

  const cityDistribution = Object.entries(cityCounts)
    .map(([key, data]) => {
      const city = key.split(',')[0].trim();
      return { city, country: data.country, count: data.count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Top Pages
  const pageStats: Record<string, { views: number; visitors: Set<string> }> = {};
  filtered.forEach((e) => {
    const cleanPath = e.path.split('?')[0];
    if (!pageStats[cleanPath]) {
      pageStats[cleanPath] = { views: 0, visitors: new Set() };
    }
    pageStats[cleanPath].views++;
    pageStats[cleanPath].visitors.add(e.ipAnonymized);
  });

  // Ensure major known update pages exist in listing
  Object.keys(KNOWN_PAGES).forEach((p) => {
    if (!pageStats[p]) {
      pageStats[p] = { views: 0, visitors: new Set() };
    }
  });

  const topPages = Object.entries(pageStats)
    .map(([p, data]) => {
      const meta = KNOWN_PAGES[p] || {
        name: p.startsWith('/academy/lesson-') ? `Lesson ${p.replace('/academy/lesson-', '')} Reader` : p,
        isUpdate: true,
      };
      return {
        path: p,
        name: meta.name,
        views: data.views,
        uniqueVisitors: data.visitors.size,
        percentage: totalViews > 0 ? Math.round((data.views / totalViews) * 100) : 0,
        isUpdate: meta.isUpdate,
      };
    })
    .sort((a, b) => b.views - a.views)
    .slice(0, 16);

  // Traffic Sources
  const sourceCounts: Record<string, number> = {};
  filtered.forEach((e) => {
    const s = e.referrerSource || 'Direct';
    sourceCounts[s] = (sourceCounts[s] || 0) + 1;
  });

  const trafficSources = Object.entries(sourceCounts)
    .map(([source, count]) => ({
      source,
      count,
      percentage: totalViews > 0 ? Math.round((count / totalViews) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Device Breakdown
  const devCounts: Record<string, number> = {};
  filtered.forEach((e) => {
    const d = e.device || 'Desktop';
    devCounts[d] = (devCounts[d] || 0) + 1;
  });

  const deviceBreakdown = Object.entries(devCounts)
    .map(([device, count]) => ({
      device,
      count,
      percentage: totalViews > 0 ? Math.round((count / totalViews) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Browser Breakdown
  const browserCounts: Record<string, number> = {};
  filtered.forEach((e) => {
    const b = e.browser || 'Chrome';
    browserCounts[b] = (browserCounts[b] || 0) + 1;
  });

  const browserBreakdown = Object.entries(browserCounts)
    .map(([browser, count]) => ({
      browser,
      count,
      percentage: totalViews > 0 ? Math.round((count / totalViews) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // AI & Search Crawlers
  const crawlerRecords: Record<string, { crawls: number; lastSeen: string; samplePath: string }> = {
    'GPTBot (OpenAI)': { crawls: 0, lastSeen: 'Never', samplePath: '/academy' },
    'ClaudeBot (Anthropic)': { crawls: 0, lastSeen: 'Never', samplePath: '/technology' },
    'PerplexityBot (Perplexity AI)': { crawls: 0, lastSeen: 'Never', samplePath: '/strategies' },
    'Google-Extended (Gemini AI)': { crawls: 0, lastSeen: 'Never', samplePath: '/why-gold' },
    'Googlebot': { crawls: 0, lastSeen: 'Never', samplePath: '/' },
    'Bingbot (Microsoft)': { crawls: 0, lastSeen: 'Never', samplePath: '/tools/growth-calculator' },
  };

  events.forEach((e) => {
    if (e.crawlerName) {
      if (!crawlerRecords[e.crawlerName]) {
        crawlerRecords[e.crawlerName] = { crawls: 0, lastSeen: e.timestamp, samplePath: e.path };
      }
      crawlerRecords[e.crawlerName].crawls++;
      if (new Date(e.timestamp) > new Date(crawlerRecords[e.crawlerName].lastSeen)) {
        crawlerRecords[e.crawlerName].lastSeen = e.timestamp;
        crawlerRecords[e.crawlerName].samplePath = e.path;
      }
    }
  });

  const aiCrawlerActivity = Object.entries(crawlerRecords).map(([bot, d]) => ({
    bot,
    crawls: d.crawls,
    lastSeen: d.lastSeen,
    status: (d.crawls > 0 ? 'Indexed' : 'Active') as 'Active' | 'Indexed',
    samplePath: d.samplePath,
  }));

  // Hourly trend (past 24h)
  const hourlyBuckets: Record<string, { views: number; visitors: Set<string> }> = {};
  for (let h = 23; h >= 0; h--) {
    const d = new Date(now - h * 3600 * 1000);
    const label = `${d.getHours()}:00`;
    hourlyBuckets[label] = { views: 0, visitors: new Set() };
  }

  events.filter((e) => now - new Date(e.timestamp).getTime() <= 24 * 3600 * 1000).forEach((e) => {
    const d = new Date(e.timestamp);
    const label = `${d.getHours()}:00`;
    if (hourlyBuckets[label]) {
      hourlyBuckets[label].views++;
      hourlyBuckets[label].visitors.add(e.ipAnonymized);
    }
  });

  const hourlyTrend = Object.entries(hourlyBuckets).map(([hour, d]) => ({
    hour,
    views: d.views,
    visitors: d.visitors.size,
  }));

  return {
    totalViews,
    uniqueVisitors,
    activeVisitorsNow,
    todayViews,
    geoDistribution,
    cityDistribution,
    topPages,
    trafficSources,
    deviceBreakdown,
    browserBreakdown,
    aiCrawlerActivity,
    recentEvents: filtered.slice(0, 30),
    hourlyTrend,
  };
}

export const getAnalyticsStats = getAnalyticsSummary;
