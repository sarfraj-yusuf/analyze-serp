import crypto from 'crypto';
import { getUserGscToken, saveUserGscToken, deleteUserGscToken } from './db';
import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';
import { parseSitemapXmlContent } from './sitemap-validator';

const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

export function getGoogleOAuthCredentials(): { clientId?: string; clientSecret?: string } {
  return {
    clientId:
      process.env.AUTH_GOOGLE_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_ID,
    clientSecret:
      process.env.AUTH_GOOGLE_SECRET ||
      process.env.GOOGLE_CLIENT_SECRET ||
      process.env.GOOGLE_SECRET,
  };
}

function getEncryptionSecret(): string {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    (process.env.NODE_ENV !== 'production'
      ? 'analyzeserp-dev-fallback-secret-at-least-32-chars-long'
      : '');
  if (!secret) {
    throw new Error('AUTH_SECRET / NEXTAUTH_SECRET must be set to encrypt Search Console tokens.');
  }
  return secret;
}

function getAesKey(): Buffer {
  return crypto.createHash('sha256').update(getEncryptionSecret()).digest();
}

export function encryptToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptToken(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted token format');
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function signGscState(email: string): string {
  const exp = Date.now() + 10 * 60 * 1000;
  const nonce = crypto.randomBytes(12).toString('hex');
  const data = Buffer.from(JSON.stringify({ email, exp, nonce }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEncryptionSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyGscState(stateToken: string): { email: string } | null {
  try {
    const parts = stateToken.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getEncryptionSecret())
      .update(data)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return { email: String(parsed.email) };
  } catch {
    return null;
  }
}

export function buildGscAuthUrl(params: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GSC_SCOPE);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('state', params.state);
  return url.toString();
}

export async function exchangeGscCode(code: string, redirectUri: string): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope?: string;
}> {
  const { clientId, clientSecret } = getGoogleOAuthCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth client credentials are not configured.');
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(10000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || 'Failed to exchange Google Search Console auth code.');
  }

  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresIn: Number(json.expires_in) || 3500,
    scope: json.scope,
  };
}

export async function getValidGscAccessToken(email: string): Promise<string | null> {
  const record = await getUserGscToken(email);
  if (!record) return null;

  // Return cached access token if still valid (> 60s margin)
  if (record.encrypted_access_token && record.expires_at > Date.now() + 60_000) {
    try {
      return decryptToken(record.encrypted_access_token);
    } catch {}
  }

  // Refresh using refresh token
  let refreshToken = '';
  try {
    refreshToken = decryptToken(record.encrypted_refresh_token);
  } catch {
    return null;
  }

  const { clientId, clientSecret } = getGoogleOAuthCredentials();
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(10000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    if (res.status === 400 || res.status === 401) {
      await deleteUserGscToken(email).catch(() => {});
    }
    return null;
  }

  const nextExpiresAt = Date.now() + (Number(json.expires_in) || 3500) * 1000;
  await saveUserGscToken({
    user_email: email,
    encrypted_refresh_token: record.encrypted_refresh_token,
    encrypted_access_token: encryptToken(json.access_token),
    expires_at: nextExpiresAt,
    scope: json.scope || record.scope,
  }).catch(() => {});

  return json.access_token;
}

export interface GscSiteEntry {
  siteUrl: string;
  permissionLevel: string;
}

export interface GscQueryRow {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscPerformanceReport {
  siteUrl: string;
  startDate: string;
  endDate: string;
  totals: {
    clicks: number;
    impressions: number;
    avgCtr: number;
    avgPosition: number;
  };
  topQueries: GscQueryRow[];
  strikingDistance: GscQueryRow[];
  pagesWithImpressions: string[];
}

export interface GscSitemapSummary {
  path: string;
  lastSubmitted?: string;
  isPending?: boolean;
  isSitemapsIndex?: boolean;
  lastDownloaded?: string;
  warnings: number;
  errors: number;
  submittedCount: number;
  indexedCount: number;
}

export type GscIndexStatusCategory = 'indexed' | 'not_indexed' | 'error';

export interface GscUrlInspectionResult {
  inspectionUrl: string;
  verdict: string;
  coverageState: string;
  statusCategory: GscIndexStatusCategory;
  indexingState?: string;
  robotsTxtState?: string;
  pageFetchState?: string;
  googleCanonical?: string;
  userCanonical?: string;
  lastCrawlTime?: string;
  crawledAs?: string;
  referringUrls?: string[];
  sitemap?: string[];
  hasZeroImpressions?: boolean;
  error?: string;
}

export interface GscCoverageScanReport {
  siteUrl: string;
  baseOrigin: string;
  sitemaps: GscSitemapSummary[];
  totalSitemapUrls: number;
  zeroImpressionCandidates: number;
  scannedCount: number;
  indexedCount: number;
  notIndexedCount: number;
  errorCount: number;
  byCoverageState: Record<string, number>;
  inspected: GscUrlInspectionResult[];
  scannedAt: string;
  sourceNote: string;
}

/**
 * Converts either a URL-prefix GSC property (https://example.com/) or a Domain property
 * (sc-domain:example.com) into a normalized HTTPS origin for sitemap & URL checks.
 */
export function siteUrlToBaseOrigin(siteUrl: string): string {
  const trimmed = siteUrl.trim();
  if (trimmed.startsWith('sc-domain:')) {
    const domain = trimmed.slice('sc-domain:'.length).replace(/^\/+|\/+$/g, '');
    return `https://${domain}`;
  }
  try {
    return new URL(trimmed).origin;
  } catch {
    return `https://${trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
  }
}

export function isUrlMatchingGscProperty(targetUrl: string, siteUrl: string): boolean {
  try {
    const target = new URL(targetUrl);
    if (siteUrl.startsWith('sc-domain:')) {
      const rootDomain = siteUrl.slice('sc-domain:'.length).toLowerCase().replace(/^\*\./, '');
      const host = target.hostname.toLowerCase();
      return host === rootDomain || host.endsWith(`.${rootDomain}`);
    }
    const prop = new URL(siteUrl);
    return target.origin === prop.origin && target.pathname.startsWith(prop.pathname.replace(/\/$/, '') || '/');
  } catch {
    return false;
  }
}

export function classifyGscInspectionStatus(
  verdict?: string,
  coverageState?: string
): GscIndexStatusCategory {
  const v = (verdict || '').toUpperCase();
  const c = (coverageState || '').toLowerCase();

  if (v === 'FAIL' || c.includes('error') || c.includes('404') || c.includes('not found') || c.includes('blocked')) {
    return 'error';
  }
  if (v === 'PASS' || c === 'submitted and indexed' || c.startsWith('indexed')) {
    return 'indexed';
  }
  return 'not_indexed';
}

export async function fetchGscSites(accessToken: string): Promise<GscSiteEntry[]> {
  const res = await fetch('https://www.googleapis.com/webmasters/v3/sites', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `Google Search Console API returned ${res.status}`);
  }
  return Array.isArray(json.siteEntry) ? json.siteEntry : [];
}

export async function fetchGscSitemaps(
  accessToken: string,
  siteUrl: string
): Promise<GscSitemapSummary[]> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(json.sitemap)) {
      return [];
    }

    return json.sitemap.map((sm: any) => {
      const contents = Array.isArray(sm.contents) ? sm.contents : [];
      const submittedCount = contents.reduce(
        (sum: number, c: any) => sum + (Number(c.submitted) || 0),
        0
      );
      const indexedCount = contents.reduce(
        (sum: number, c: any) => sum + (Number(c.indexed) || 0),
        0
      );
      return {
        path: String(sm.path || ''),
        lastSubmitted: sm.lastSubmitted,
        isPending: Boolean(sm.isPending),
        isSitemapsIndex: Boolean(sm.isSitemapsIndex),
        lastDownloaded: sm.lastDownloaded,
        warnings: Number(sm.warnings) || 0,
        errors: Number(sm.errors) || 0,
        submittedCount,
        indexedCount,
      };
    });
  } catch {
    return [];
  }
}

export async function fetchGscPerformance(
  accessToken: string,
  siteUrl: string,
  days: number = 28
): Promise<GscPerformanceReport> {
  const end = new Date();
  const start = new Date(Date.now() - Math.max(7, Math.min(90, days)) * 24 * 60 * 60 * 1000);
  const endDate = end.toISOString().split('T')[0];
  const startDate = start.toISOString().split('T')[0];

  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;

  const [queryRes, pageRes] = await Promise.all([
    fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions: ['query', 'page'],
        rowLimit: 50,
      }),
      signal: AbortSignal.timeout(10000),
    }),
    fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions: ['page'],
        rowLimit: 250,
      }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => null),
  ]);

  const json = await queryRes.json().catch(() => ({}));
  if (!queryRes.ok) {
    throw new Error(json?.error?.message || 'Failed to query Search Console performance.');
  }

  let pagesWithImpressions: string[] = [];
  if (pageRes && pageRes.ok) {
    const pageJson = await pageRes.json().catch(() => ({}));
    pagesWithImpressions = (Array.isArray(pageJson.rows) ? pageJson.rows : [])
      .map((r: any) => String(r.keys?.[0] || '').trim())
      .filter(Boolean);
  }

  const rows: GscQueryRow[] = (Array.isArray(json.rows) ? json.rows : []).map((r: any) => ({
    query: r.keys?.[0] || '',
    page: r.keys?.[1] || '',
    clicks: Number(r.clicks) || 0,
    impressions: Number(r.impressions) || 0,
    ctr: parseFloat(((Number(r.ctr) || 0) * 100).toFixed(2)),
    position: parseFloat((Number(r.position) || 0).toFixed(1)),
  }));

  if (pagesWithImpressions.length === 0) {
    pagesWithImpressions = Array.from(new Set(rows.map((r) => r.page).filter(Boolean)));
  }

  const clicks = rows.reduce((s, r) => s + r.clicks, 0);
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const avgCtr = impressions > 0 ? parseFloat(((clicks / impressions) * 100).toFixed(2)) : 0;
  const avgPosition =
    rows.length > 0
      ? parseFloat((rows.reduce((s, r) => s + r.position, 0) / rows.length).toFixed(1))
      : 0;

  const topQueries = [...rows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 15);
  const strikingDistance = rows
    .filter((r) => r.position >= 7 && r.position <= 22)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 12);

  return {
    siteUrl,
    startDate,
    endDate,
    totals: { clicks, impressions, avgCtr, avgPosition },
    topQueries,
    strikingDistance,
    pagesWithImpressions,
  };
}

export async function inspectGscUrl(
  accessToken: string,
  siteUrl: string,
  inspectionUrl: string,
  hasZeroImpressions?: boolean
): Promise<GscUrlInspectionResult> {
  const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ inspectionUrl, siteUrl }),
    signal: AbortSignal.timeout(10000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || 'URL Inspection API request failed.');
  }

  const idx = json?.inspectionResult?.indexStatusResult || {};
  const verdict = idx.verdict || 'VERDICT_UNSPECIFIED';
  const coverageState = idx.coverageState || 'Unknown';

  return {
    inspectionUrl,
    verdict,
    coverageState,
    statusCategory: classifyGscInspectionStatus(verdict, coverageState),
    indexingState: idx.indexingState,
    robotsTxtState: idx.robotsTxtState,
    pageFetchState: idx.pageFetchState,
    googleCanonical: idx.googleCanonical,
    userCanonical: idx.userCanonical,
    lastCrawlTime: idx.lastCrawlTime,
    crawledAs: idx.crawledAs,
    referringUrls: Array.isArray(idx.referringUrls) ? idx.referringUrls.slice(0, 5) : undefined,
    sitemap: Array.isArray(idx.sitemap) ? idx.sitemap.slice(0, 5) : undefined,
    hasZeroImpressions,
  };
}

async function safeFetchSitemapXml(url: string): Promise<string | null> {
  try {
    await validateUrlSafety(url);
    const res = await safeFetchWithSsrf(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AnalyzeSERPSitemapBot/1.0)',
        Accept: 'application/xml, text/xml, text/plain, */*',
      },
      maxRedirects: 3,
    });
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const text = await res.text();
    return text.slice(0, 2 * 1024 * 1024);
  } catch {
    return null;
  }
}

function normalizePageComparisonKey(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    const path = u.pathname.length > 1 && u.pathname.endsWith('/') ? u.pathname.slice(0, -1) : u.pathname;
    return `${u.origin.toLowerCase()}${path}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

/**
 * Discovers real candidate URLs from GSC-registered sitemaps (or /sitemap.xml fallback)
 * and ranks URLs with 0 Search Analytics impressions FIRST to maximize discovery of Not Indexed pages.
 */
export async function discoverCandidateUrlsForInspection(params: {
  siteUrl: string;
  sitemaps: GscSitemapSummary[];
  pagesWithImpressions: string[];
  customUrls?: string[];
  limit?: number;
}): Promise<{
  candidateUrls: string[];
  zeroImpressionSet: Set<string>;
  totalSitemapUrls: number;
  zeroImpressionCount: number;
  sourceNote: string;
}> {
  const baseOrigin = siteUrlToBaseOrigin(params.siteUrl);
  const limit = Math.max(1, Math.min(15, params.limit ?? 10));

  const impressionKeys = new Set(params.pagesWithImpressions.map(normalizePageComparisonKey));
  const sitemapSources = Array.from(
    new Set([
      ...params.sitemaps.map((s) => s.path).filter((p) => /^https?:\/\//i.test(p)),
      `${baseOrigin}/sitemap.xml`,
      `${baseOrigin}/sitemap_index.xml`,
    ])
  ).slice(0, 3);

  const collected = new Set<string>();
  for (const smUrl of sitemapSources) {
    const xml = await safeFetchSitemapXml(smUrl);
    if (!xml || (!xml.includes('<urlset') && !xml.includes('<sitemapindex') && !xml.includes('<loc>'))) {
      continue;
    }
    const parsed = parseSitemapXmlContent(xml, baseOrigin);
    for (const u of parsed.urls) {
      if (isUrlMatchingGscProperty(u.loc, params.siteUrl)) {
        collected.add(u.loc);
      }
    }
    if (parsed.isIndex && parsed.childSitemaps.length > 0) {
      const childXmls = await Promise.all(parsed.childSitemaps.slice(0, 3).map(safeFetchSitemapXml));
      for (const cXml of childXmls) {
        if (!cXml) continue;
        const cParsed = parseSitemapXmlContent(cXml, baseOrigin);
        for (const u of cParsed.urls) {
          if (isUrlMatchingGscProperty(u.loc, params.siteUrl)) {
            collected.add(u.loc);
          }
        }
      }
    }
    if (collected.size > 0) break;
  }

  // Merge custom URLs safely matched to this property
  const customValid: string[] = [];
  for (const raw of params.customUrls || []) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const resolved = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed).href
        : new URL(trimmed.startsWith('/') ? trimmed : `/${trimmed}`, baseOrigin).href;
      if (isUrlMatchingGscProperty(resolved, params.siteUrl)) {
        customValid.push(resolved);
        collected.add(resolved);
      }
    } catch {}
  }

  // Also ensure homepage & top analytics pages are available as fallback if no sitemap existed
  if (collected.size === 0) {
    collected.add(`${baseOrigin}/`);
    for (const p of params.pagesWithImpressions.slice(0, 10)) {
      collected.add(p);
    }
  }

  const allUrls = Array.from(collected);
  const zeroImpressionSet = new Set<string>();
  const zeroImpressionList: string[] = [];
  const withImpressionsList: string[] = [];

  for (const u of allUrls) {
    if (!impressionKeys.has(normalizePageComparisonKey(u))) {
      zeroImpressionSet.add(u);
      zeroImpressionList.push(u);
    } else {
      withImpressionsList.push(u);
    }
  }

  // Prioritize custom URLs first, then 0-impression sitemap URLs, then impression URLs
  const ordered = Array.from(
    new Set([...customValid, ...zeroImpressionList, ...withImpressionsList])
  ).slice(0, limit);

  const sourceNote =
    customValid.length > 0
      ? `Inspected ${ordered.length} URL(s) including custom entries via Google URL Inspection API.`
      : zeroImpressionList.length > 0
      ? `Discovered ${allUrls.length} XML sitemap URL(s); prioritized ${Math.min(limit, zeroImpressionList.length)} zero-impression URL(s) most likely to be Not Indexed.`
      : `Discovered ${allUrls.length} URL(s) on property and verified live index status via Google URL Inspection API.`;

  return {
    candidateUrls: ordered,
    zeroImpressionSet,
    totalSitemapUrls: allUrls.length,
    zeroImpressionCount: zeroImpressionList.length,
    sourceNote,
  };
}

export async function inspectGscUrlBatch(params: {
  accessToken: string;
  siteUrl: string;
  urls: string[];
  zeroImpressionSet?: Set<string>;
  concurrency?: number;
}): Promise<GscUrlInspectionResult[]> {
  const uniqueUrls = Array.from(new Set(params.urls)).slice(0, 15);
  const concurrency = Math.max(1, Math.min(5, params.concurrency ?? 4));
  const results: GscUrlInspectionResult[] = [];

  for (let i = 0; i < uniqueUrls.length; i += concurrency) {
    const chunk = uniqueUrls.slice(i, i + concurrency);
    const chunkRes = await Promise.all(
      chunk.map(async (u): Promise<GscUrlInspectionResult> => {
        const hasZero = params.zeroImpressionSet ? params.zeroImpressionSet.has(u) : undefined;
        try {
          return await inspectGscUrl(params.accessToken, params.siteUrl, u, hasZero);
        } catch (err: any) {
          return {
            inspectionUrl: u,
            verdict: 'VERDICT_UNSPECIFIED',
            coverageState: 'Inspection Failed',
            statusCategory: 'error',
            hasZeroImpressions: hasZero,
            error: err?.message || 'URL Inspection API request failed.',
          };
        }
      })
    );
    results.push(...chunkRes);
  }

  // Sort Not Indexed & Errors to the top for instant visibility
  const rank = (c: GscIndexStatusCategory) => (c === 'error' ? 0 : c === 'not_indexed' ? 1 : 2);
  return results.sort((a, b) => rank(a.statusCategory) - rank(b.statusCategory));
}
