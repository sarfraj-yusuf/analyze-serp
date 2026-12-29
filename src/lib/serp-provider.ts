import { SerpOrganicItem, SerpPaaItem, SerpProviderName } from '@/types/seo';

export interface FetchSerpParams {
  keyword: string;
  gl?: string;
  hl?: string;
}

export interface FetchSerpResult {
  keyword: string;
  gl: string;
  providerUsed: SerpProviderName;
  organic: SerpOrganicItem[];
  peopleAlsoAsk: SerpPaaItem[];
}

export class SerpProviderError extends Error {
  statusCode: number;
  isQuotaError: boolean;
  provider: SerpProviderName | 'none';

  constructor(
    message: string,
    statusCode: number = 500,
    isQuotaError: boolean = false,
    provider: SerpProviderName | 'none' = 'none'
  ) {
    super(message);
    this.name = 'SerpProviderError';
    this.statusCode = statusCode;
    this.isQuotaError = isQuotaError;
    this.provider = provider;
  }
}

const FORUM_OR_SOCIAL_DOMAINS = new Set([
  'reddit.com',
  'quora.com',
  'youtube.com',
  'youtu.be',
  'pinterest.com',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'medium.com',
]);

const ALLOWED_GL_CODES = new Set([
  'us',
  'in',
  'gb',
  'uk',
  'ca',
  'au',
  'de',
  'fr',
  'es',
  'br',
  'sg',
  'ae',
]);

export function normalizeSerpCountry(gl?: string): string {
  const cleaned = (gl || 'us').trim().toLowerCase();
  if (cleaned === 'uk') return 'gb';
  return ALLOWED_GL_CODES.has(cleaned) ? cleaned : 'us';
}

function extractDisplayDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return rawUrl;
  }
}

function isForumOrSocialHost(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  if (FORUM_OR_SOCIAL_DOMAINS.has(clean)) return true;
  for (const domain of FORUM_OR_SOCIAL_DOMAINS) {
    if (clean.endsWith(`.${domain}`)) return true;
  }
  return false;
}

function isValidHttpLink(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchFromSerpApi(
  keyword: string,
  gl: string,
  hl: string,
  apiKey: string
): Promise<FetchSerpResult> {
  const endpoint = new URL('https://serpapi.com/search.json');
  endpoint.searchParams.set('engine', 'google');
  endpoint.searchParams.set('q', keyword);
  endpoint.searchParams.set('gl', gl);
  endpoint.searchParams.set('hl', hl);
  endpoint.searchParams.set('num', '10');
  endpoint.searchParams.set('api_key', apiKey);

  const res = await fetch(endpoint.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  const data = await res.json().catch(() => null);

  if (!res.ok || data?.error) {
    const errText = String(data?.error || res.statusText || 'SerpApi request failed');
    const isQuota =
      res.status === 429 ||
      /run out of searches|quota|limit|exceeded|too many requests/i.test(errText);
    throw new SerpProviderError(
      `SerpApi error: ${errText}`,
      res.status || 502,
      isQuota,
      'serpapi'
    );
  }

  const rawOrganic = Array.isArray(data?.organic_results) ? data.organic_results : [];
  const organic: SerpOrganicItem[] = [];

  for (const item of rawOrganic) {
    if (!isValidHttpLink(item?.link)) continue;
    const displayDomain = extractDisplayDomain(item.link);
    organic.push({
      position: Number(item.position) || organic.length + 1,
      title: String(item.title || displayDomain).trim(),
      link: item.link.trim(),
      displayDomain,
      snippet: String(item.snippet || '').trim(),
      isForumOrSocial: isForumOrSocialHost(displayDomain),
    });
    if (organic.length >= 10) break;
  }

  const rawPaa = Array.isArray(data?.related_questions) ? data.related_questions : [];
  const peopleAlsoAsk: SerpPaaItem[] = rawPaa
    .filter((q: any) => typeof q?.question === 'string' && q.question.trim().length > 3)
    .slice(0, 8)
    .map((q: any) => ({
      question: q.question.trim(),
      snippet: typeof q.snippet === 'string' ? q.snippet.trim() : undefined,
      link: isValidHttpLink(q.link) ? q.link.trim() : undefined,
      title: typeof q.title === 'string' ? q.title.trim() : undefined,
    }));

  return {
    keyword,
    gl,
    providerUsed: 'serpapi',
    organic,
    peopleAlsoAsk,
  };
}

async function fetchFromSerperDev(
  keyword: string,
  gl: string,
  hl: string,
  apiKey: string
): Promise<FetchSerpResult> {
  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      q: keyword,
      gl,
      hl,
      num: 10,
    }),
    signal: AbortSignal.timeout(12000),
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const errText = String(data?.message || data?.error || res.statusText || 'Serper request failed');
    const isQuota =
      res.status === 429 ||
      res.status === 402 ||
      /credit|quota|limit|exceeded|too many requests/i.test(errText);
    throw new SerpProviderError(
      `Serper.dev error: ${errText}`,
      res.status || 502,
      isQuota,
      'serper'
    );
  }

  const rawOrganic = Array.isArray(data?.organic) ? data.organic : [];
  const organic: SerpOrganicItem[] = [];

  for (const item of rawOrganic) {
    if (!isValidHttpLink(item?.link)) continue;
    const displayDomain = extractDisplayDomain(item.link);
    organic.push({
      position: Number(item.position) || organic.length + 1,
      title: String(item.title || displayDomain).trim(),
      link: item.link.trim(),
      displayDomain,
      snippet: String(item.snippet || '').trim(),
      isForumOrSocial: isForumOrSocialHost(displayDomain),
    });
    if (organic.length >= 10) break;
  }

  const rawPaa = Array.isArray(data?.peopleAlsoAsk) ? data.peopleAlsoAsk : [];
  const peopleAlsoAsk: SerpPaaItem[] = rawPaa
    .filter((q: any) => typeof q?.question === 'string' && q.question.trim().length > 3)
    .slice(0, 8)
    .map((q: any) => ({
      question: q.question.trim(),
      snippet: typeof q.snippet === 'string' ? q.snippet.trim() : undefined,
      link: isValidHttpLink(q.link) ? q.link.trim() : undefined,
      title: typeof q.title === 'string' ? q.title.trim() : undefined,
    }));

  return {
    keyword,
    gl,
    providerUsed: 'serper',
    organic,
    peopleAlsoAsk,
  };
}

/**
 * Unified SERP Provider Adapter.
 * Controlled via env:
 *   SERP_PROVIDER = 'serpapi' | 'serper' | 'auto' (default 'auto')
 *   SERPAPI_KEY   = SerpApi key (250/mo free tier)
 *   SERPER_API_KEY = Serper.dev key (50k/$50 pack)
 * Automatically falls back from SerpApi to Serper.dev on quota/429 errors if SERPER_API_KEY is present.
 */
export async function fetchSerpResults(params: FetchSerpParams): Promise<FetchSerpResult> {
  const keyword = params.keyword.trim();
  const gl = normalizeSerpCountry(params.gl);
  const hl = (params.hl || 'en').trim().toLowerCase();

  const serpApiKey = process.env.SERPAPI_KEY?.trim() || '';
  const serperApiKey = process.env.SERPER_API_KEY?.trim() || '';
  const configuredMode = (process.env.SERP_PROVIDER || 'auto').trim().toLowerCase();

  if (!serpApiKey && !serperApiKey) {
    throw new SerpProviderError(
      'Keyword SERP search is not configured on the server yet (missing SERPAPI_KEY or SERPER_API_KEY). Use "By URLs" mode or configure a SERP API key.',
      503,
      false,
      'none'
    );
  }

  // Direct Serper mode
  if (configuredMode === 'serper') {
    if (!serperApiKey) {
      throw new SerpProviderError('SERP_PROVIDER is set to "serper" but SERPER_API_KEY is missing.', 503, false, 'serper');
    }
    return await fetchFromSerperDev(keyword, gl, hl, serperApiKey);
  }

  // SerpApi primary (with automatic Serper fallback on quota/rate-limit if configured)
  if (serpApiKey) {
    try {
      return await fetchFromSerpApi(keyword, gl, hl, serpApiKey);
    } catch (err) {
      if (err instanceof SerpProviderError && err.isQuotaError && serperApiKey) {
        console.warn('[SERP Provider] SerpApi quota reached, falling back to Serper.dev');
        return await fetchFromSerperDev(keyword, gl, hl, serperApiKey);
      }
      throw err;
    }
  }

  // Fallback when only SERPER_API_KEY is provided under SERP_PROVIDER=auto
  return await fetchFromSerperDev(keyword, gl, hl, serperApiKey);
}
