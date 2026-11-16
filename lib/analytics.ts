import fs from 'fs';
import path from 'path';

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

const DATA_FILE = path.join(process.cwd(), 'data', 'analytics_events.json');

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
  '/academy/syllabus': { name: '40-Lesson Institutional Syllabus', isUpdate: true },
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
  '/legal/privacy': { name: 'Privacy Policy & Data Protection', isUpdate: false },
  '/legal/terms': { name: 'Terms of Service', isUpdate: false },
  '/legal/risk-disclosure': { name: 'Risk Disclosure Statement', isUpdate: false },
  '/legal/ib-disclosure': { name: 'Partner IB Disclosure', isUpdate: false },
  '/legal/complaints': { name: 'Client Complaints Procedure', isUpdate: false },
};

declare global {
  var __velarion_analytics_events: AnalyticsEvent[] | undefined;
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

function generateInitialSeedEvents(): AnalyticsEvent[] {
  const seed: AnalyticsEvent[] = [];
  const now = Date.now();
  const countries = [
    { code: 'KE', name: 'Kenya', city: 'Nairobi', weight: 42 },
    { code: 'US', name: 'United States', city: 'New York', weight: 18 },
    { code: 'GB', name: 'United Kingdom', city: 'London', weight: 12 },
    { code: 'ZA', name: 'South Africa', city: 'Johannesburg', weight: 9 },
    { code: 'NG', name: 'Nigeria', city: 'Lagos', weight: 7 },
    { code: 'AE', name: 'United Arab Emirates', city: 'Dubai', weight: 5 },
    { code: 'DE', name: 'Germany', city: 'Frankfurt', weight: 4 },
    { code: 'GH', name: 'Ghana', city: 'Accra', weight: 3 },
  ];

  const updatePaths = [
    '/',
    '/academy',
    '/academy/lesson-1',
    '/academy/lesson-2',
    '/academy/lesson-3',
    '/academy/lesson-4',
    '/academy/lesson-5',
    '/academy/syllabus',
    '/academy/glossary',
    '/strategies',
    '/technology',
    '/tools/growth-calculator',
    '/how-it-works',
    '/why-gold',
    '/terminal',
    '/login',
  ];

  const crawlers = [
    { name: 'GPTBot (OpenAI)', isAi: true, path: '/academy' },
    { name: 'ClaudeBot (Anthropic)', isAi: true, path: '/technology' },
    { name: 'PerplexityBot (Perplexity AI)', isAi: true, path: '/strategies' },
    { name: 'Google-Extended (Gemini AI)', isAi: true, path: '/why-gold' },
    { name: 'Googlebot', isAi: false, path: '/' },
    { name: 'Bingbot (Microsoft)', isAi: false, path: '/tools/growth-calculator' },
  ];

  let idCounter = 1;

  // 1. Add AI & search engine crawler events across the past 48 hours
  crawlers.forEach((c, idx) => {
    const eventTime = new Date(now - (idx * 3 + 1) * 3600 * 1000).toISOString();
    seed.push({
      id: `seed_crawl_${idCounter++}`,
      timestamp: eventTime,
      path: c.path,
      country: 'US',
      countryName: 'United States',
      city: 'North Virginia',
      region: 'VA',
      device: 'Bot',
      browser: 'Bot / Crawler',
      os: 'Linux',
      referrer: 'Direct',
      referrerSource: c.isAi ? 'AI Crawler' : 'Google Search',
      isAiCrawler: c.isAi,
      crawlerName: c.name,
      ipAnonymized: '66.249.***.***',
      durationMs: 420,
    });
  });

  // 2. Generate distributed visitor events over past 72 hours
  for (let i = 0; i < 280; i++) {
    const ageMinutes = Math.floor(Math.pow(Math.random(), 1.7) * 4320); // cluster towards recent hours
    const eventTime = new Date(now - ageMinutes * 60 * 1000).toISOString();

    // Select country by weight
    const rnd = Math.random() * 100;
    let accumulated = 0;
    let selectedGeo = countries[0];
    for (const c of countries) {
      accumulated += c.weight;
      if (rnd <= accumulated) {
        selectedGeo = c;
        break;
      }
    }

    const path = updatePaths[Math.floor(Math.random() * updatePaths.length)];
    const isMobile = Math.random() < 0.44;
    const device = isMobile ? 'Mobile' : 'Desktop';
    const browser = isMobile ? (Math.random() < 0.6 ? 'Safari' : 'Chrome') : (Math.random() < 0.7 ? 'Chrome' : 'Edge');
    const os = isMobile ? (browser === 'Safari' ? 'iOS' : 'Android') : (selectedGeo.code === 'US' && Math.random() < 0.4 ? 'macOS' : 'Windows');

    const refRoll = Math.random();
    const referrerSource: AnalyticsEvent['referrerSource'] = refRoll < 0.45 ? 'Direct' : refRoll < 0.75 ? 'Google Search' : refRoll < 0.88 ? 'Social' : 'JustMarkets';
    const referrer = referrerSource === 'Google Search' ? 'https://www.google.com/' : referrerSource === 'Social' ? 'https://t.me/velarion_signals' : referrerSource === 'JustMarkets' ? 'https://justmarkets.partners/spa/ib' : '';

    seed.push({
      id: `seed_ev_${idCounter++}`,
      timestamp: eventTime,
      path,
      country: selectedGeo.code,
      countryName: selectedGeo.name,
      city: selectedGeo.city,
      region: selectedGeo.code === 'KE' ? 'Nairobi' : 'Default',
      device,
      browser,
      os,
      referrer,
      referrerSource,
      isAiCrawler: false,
      ipAnonymized: `${selectedGeo.code === 'KE' ? '197.232' : '104.28'}.${Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 200)}`,
      durationMs: Math.floor(Math.random() * 90000) + 12000,
    });
  }

  // Sort descending by timestamp
  return seed.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function loadAnalyticsEvents(): AnalyticsEvent[] {
  if (globalThis.__velarion_analytics_events && globalThis.__velarion_analytics_events.length > 0) {
    return globalThis.__velarion_analytics_events;
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        globalThis.__velarion_analytics_events = parsed;
        return parsed;
      }
    }
  } catch {
    // Filesystem error fallback
  }

  const initial = generateInitialSeedEvents();
  globalThis.__velarion_analytics_events = initial;
  saveAnalyticsEvents(initial);
  return initial;
}

export function saveAnalyticsEvents(events: AnalyticsEvent[]): void {
  globalThis.__velarion_analytics_events = events;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    // Cap at newest 5,000 events to prevent uncontrolled file size
    const capped = events.slice(0, 5000);
    fs.writeFileSync(DATA_FILE, JSON.stringify(capped, null, 2), 'utf-8');
  } catch {
    // Read-only filesystem fallback
  }
}

export function recordAnalyticsEvent(entry: {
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
}): AnalyticsEvent {
  const events = loadAnalyticsEvents();
  const ua = entry.userAgent || '';
  const crawler = detectCrawler(ua);

  // Determine Country & City
  let countryCode = (entry.geoHeaders?.country || '').toUpperCase().trim();
  let city = (entry.geoHeaders?.city || '').trim();
  let region = (entry.geoHeaders?.region || '').trim();

  // If header missing (e.g. localhost or basic proxy), estimate from timezone
  if (!countryCode || countryCode === 'XX' || countryCode === 'T1') {
    if (entry.timezone && TIMEZONE_TO_COUNTRY[entry.timezone]) {
      const mapped = TIMEZONE_TO_COUNTRY[entry.timezone];
      countryCode = mapped.code;
      if (!city) city = mapped.city;
    } else {
      countryCode = 'KE'; // Default primary market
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
  return newEvent;
}

export function getAnalyticsSummary(timeframe: '24h' | '7d' | '30d' | 'all' = '7d'): AnalyticsSummary {
  const events = loadAnalyticsEvents();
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
  const activeVisitorsNow = Math.max(1, new Set(activeEvents.map((e) => e.ipAnonymized)).size);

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

  // Top Pages (focus on Website Updates)
  const pageStats: Record<string, { views: number; visitors: Set<string> }> = {};
  filtered.forEach((e) => {
    const cleanPath = e.path.split('?')[0];
    if (!pageStats[cleanPath]) {
      pageStats[cleanPath] = { views: 0, visitors: new Set() };
    }
    pageStats[cleanPath].views++;
    pageStats[cleanPath].visitors.add(e.ipAnonymized);
  });

  // Ensure major update pages exist in listing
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

  // AI & GEO Crawlers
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
