import crypto from 'crypto';
import { getUserGscToken, saveUserGscToken, deleteUserGscToken } from './db';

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
}

export interface GscUrlInspectionResult {
  inspectionUrl: string;
  verdict: string;
  coverageState: string;
  indexingState?: string;
  robotsTxtState?: string;
  pageFetchState?: string;
  googleCanonical?: string;
  userCanonical?: string;
  lastCrawlTime?: string;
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

export async function fetchGscPerformance(
  accessToken: string,
  siteUrl: string,
  days: number = 28
): Promise<GscPerformanceReport> {
  const end = new Date();
  const start = new Date(Date.now() - Math.max(7, Math.min(90, days)) * 24 * 60 * 60 * 1000);
  const endDate = end.toISOString().split('T')[0];
  const startDate = start.toISOString().split('T')[0];

  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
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
    }
  );

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || 'Failed to query Search Console performance.');
  }

  const rows: GscQueryRow[] = (Array.isArray(json.rows) ? json.rows : []).map((r: any) => ({
    query: r.keys?.[0] || '',
    page: r.keys?.[1] || '',
    clicks: Number(r.clicks) || 0,
    impressions: Number(r.impressions) || 0,
    ctr: parseFloat(((Number(r.ctr) || 0) * 100).toFixed(2)),
    position: parseFloat((Number(r.position) || 0).toFixed(1)),
  }));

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
  };
}

export async function inspectGscUrl(
  accessToken: string,
  siteUrl: string,
  inspectionUrl: string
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
  return {
    inspectionUrl,
    verdict: idx.verdict || 'VERDICT_UNSPECIFIED',
    coverageState: idx.coverageState || 'Unknown',
    indexingState: idx.indexingState,
    robotsTxtState: idx.robotsTxtState,
    pageFetchState: idx.pageFetchState,
    googleCanonical: idx.googleCanonical,
    userCanonical: idx.userCanonical,
    lastCrawlTime: idx.lastCrawlTime,
  };
}
