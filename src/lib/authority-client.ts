import { DomainAuthorityInfo, DomainAuthorityPoint } from '@/types/seo';
import { domainAuthorityCache } from './lru-cache';
import { isValidUrl, normalizeUrl } from './url-utils';
import {
  getPersistentCachedDomainAuthorities,
  setPersistentCachedDomainAuthorities,
} from './db';

export interface OpenPageRankUsage {
  tier: string;
  monthlyDomainLimit: number;
  domainsUsed: number;
  domainsRemaining: number;
  resetsAt: string;
  requestsPerMinute: number;
}

interface RawHistoryEntry {
  date?: string;
  open_page_rank?: number | null;
  estimated?: boolean;
}

interface RawHostEntry {
  host?: string;
  found?: boolean;
  open_page_rank?: number | null;
  rank?: number | null;
  referring_hosts?: number | null;
  history?: RawHistoryEntry[];
}

interface RawBulkResultRow {
  domain?: string;
  found?: boolean;
  open_page_rank?: number | null;
  rank?: number | null;
  referring_domains?: number | null;
  history?: RawHistoryEntry[];
  hosts?: RawHostEntry[];
}

export function extractAuthorityHost(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || !isValidUrl(trimmed)) return null;
  try {
    const parsed = new URL(normalizeUrl(trimmed));
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

function extractNormalizedHost(rawUrl: string): string | null {
  return extractAuthorityHost(rawUrl);
}

function getOpenPageRankApiKey(): string {
  return (
    process.env.OPENPAGERANK_API_KEY?.trim() ||
    process.env.PAGERANK_API_KEY?.trim() ||
    process.env.OPR_API_KEY?.trim() ||
    ''
  );
}

export function isAuthorityLookupConfigured(): boolean {
  return Boolean(getOpenPageRankApiKey());
}

function extractHistoryPoints(history?: RawHistoryEntry[]): DomainAuthorityPoint[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const points: DomainAuthorityPoint[] = [];
  for (const h of history) {
    if (typeof h?.open_page_rank === 'number' && Number.isFinite(h.open_page_rank)) {
      points.push({
        date: typeof h.date === 'string' && h.date.trim() ? h.date.trim() : `M${points.length + 1}`,
        score: Number(Math.max(0, Math.min(10, h.open_page_rank)).toFixed(2)),
      });
    }
  }
  return points.slice(-12);
}

function computeHistoryMomentum(history?: RawHistoryEntry[]): {
  momentum6m: number | null;
  momentum12m: number | null;
  trendDirection: 'rising' | 'stable' | 'declining';
  historyPoints: DomainAuthorityPoint[];
} {
  const historyPoints = extractHistoryPoints(history);
  if (historyPoints.length < 2) {
    return { momentum6m: null, momentum12m: null, trendDirection: 'stable', historyPoints };
  }

  const latest = historyPoints[historyPoints.length - 1].score;
  const idx6m = Math.max(0, historyPoints.length - 7);
  const momentum6m =
    historyPoints.length >= 4 ? Number((latest - historyPoints[idx6m].score).toFixed(2)) : null;

  const idx12m = Math.max(0, historyPoints.length - 13);
  const momentum12m =
    historyPoints.length >= 9 ? Number((latest - historyPoints[idx12m].score).toFixed(2)) : null;

  const signal = momentum6m ?? momentum12m ?? 0;
  const trendDirection: 'rising' | 'stable' | 'declining' =
    signal >= 0.15 ? 'rising' : signal <= -0.15 ? 'declining' : 'stable';

  return { momentum6m, momentum12m, trendDirection, historyPoints };
}

export async function resolveCachedAuthorityMap(
  hosts: string[],
  forceRefresh: boolean = false
): Promise<{
  cachedByHost: Map<string, DomainAuthorityInfo>;
  uncachedHosts: string[];
}> {
  const cachedByHost = new Map<string, DomainAuthorityInfo>();
  const uniqueHosts = Array.from(
    new Set(hosts.map((h) => h.replace(/^www\./i, '').toLowerCase().trim()).filter(Boolean))
  );

  if (forceRefresh) {
    return { cachedByHost, uncachedHosts: uniqueHosts };
  }

  const ramMisses: string[] = [];
  for (const host of uniqueHosts) {
    const ramHit = domainAuthorityCache.get(host);
    if (ramHit) {
      cachedByHost.set(host, ramHit);
    } else {
      ramMisses.push(host);
    }
  }

  if (ramMisses.length > 0) {
    const dbHits = await getPersistentCachedDomainAuthorities(ramMisses);
    for (const [host, rawInfo] of dbHits.entries()) {
      if (rawInfo && typeof rawInfo === 'object' && typeof rawInfo.pageRank === 'number') {
        const info = rawInfo as DomainAuthorityInfo;
        domainAuthorityCache.set(host, info);
        cachedByHost.set(host, info);
      }
    }
  }

  const uncachedHosts = uniqueHosts.filter((h) => !cachedByHost.has(h));
  return { cachedByHost, uncachedHosts };
}

async function fetchFreshAuthorityHosts(
  uncachedHosts: string[],
  apiKey: string
): Promise<Map<string, DomainAuthorityInfo>> {
  const fetched = new Map<string, DomainAuthorityInfo>();
  if (!apiKey || uncachedHosts.length === 0) return fetched;

  const targetHosts = uncachedHosts.slice(0, 100);
  const toPersist: Array<{ host: string; info: DomainAuthorityInfo }> = [];

  const recordHost = (hostKey: string, info: DomainAuthorityInfo) => {
    domainAuthorityCache.set(hostKey, info);
    fetched.set(hostKey, info);
    toPersist.push({ host: hostKey, info });
  };

  let gotSuccessResponse = false;

  try {
    // 1. Primary: Official Keywords Everywhere Bulk Endpoint (no /api prefix)
    // Pass full hostnames so subdomains (e.g. blog.hubspot.com, project.github.io)
    // automatically receive free host-level scores in `hosts[]`, and history costs 0 extra credits.
    const bulkRes = await fetch('https://openpagerank.keywordseverywhere.com/v1/domains/bulk', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        domains: targetHosts,
        include_history: true,
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (bulkRes.ok) {
      gotSuccessResponse = true;
      const json = await bulkRes.json().catch(() => null);
      const rows: RawBulkResultRow[] = Array.isArray(json?.results)
        ? json.results
        : Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.response)
        ? json.response
        : [];

      for (const row of rows) {
        const rootDomain = String(row?.domain || '').replace(/^www\./i, '').toLowerCase().trim();
        if (!rootDomain) continue;

        // First attach matching subdomain host entries (e.g. blog.example.com or project.github.io)
        if (Array.isArray(row.hosts)) {
          for (const hostItem of row.hosts) {
            const cleanHost = String(hostItem?.host || '').replace(/^www\./i, '').toLowerCase().trim();
            if (
              cleanHost &&
              targetHosts.includes(cleanHost) &&
              hostItem?.found !== false &&
              typeof hostItem?.open_page_rank === 'number' &&
              Number.isFinite(hostItem.open_page_rank)
            ) {
              const { momentum6m, momentum12m, trendDirection, historyPoints } = computeHistoryMomentum(
                hostItem.history
              );
              const rankNum =
                typeof hostItem.rank === 'number' && Number.isFinite(hostItem.rank) ? hostItem.rank : null;
              const refHosts =
                typeof hostItem.referring_hosts === 'number' && Number.isFinite(hostItem.referring_hosts)
                  ? hostItem.referring_hosts
                  : null;

              recordHost(cleanHost, {
                domain: rootDomain,
                evaluatedHost: cleanHost,
                isSubdomainScore: cleanHost !== rootDomain,
                found: true,
                pageRank: Number(Math.max(0, Math.min(10, hostItem.open_page_rank)).toFixed(2)),
                globalRank: rankNum,
                referringDomains: refHosts,
                momentum6m,
                momentum12m,
                trendDirection,
                historyPoints,
                source: 'openpagerank',
              });
            }
          }
        }

        // Then attach root domain data for exact root host requests or unpopulated subdomain fallbacks
        if (
          row?.found !== false &&
          typeof row?.open_page_rank === 'number' &&
          Number.isFinite(row.open_page_rank)
        ) {
          const { momentum6m, momentum12m, trendDirection, historyPoints } = computeHistoryMomentum(
            row.history
          );
          const rankNum = typeof row.rank === 'number' && Number.isFinite(row.rank) ? row.rank : null;
          const refDomains =
            typeof row.referring_domains === 'number' && Number.isFinite(row.referring_domains)
              ? row.referring_domains
              : null;

          const rootInfo: DomainAuthorityInfo = {
            domain: rootDomain,
            evaluatedHost: rootDomain,
            isSubdomainScore: false,
            found: true,
            pageRank: Number(Math.max(0, Math.min(10, row.open_page_rank)).toFixed(2)),
            globalRank: rankNum,
            referringDomains: refDomains,
            momentum6m,
            momentum12m,
            trendDirection,
            historyPoints,
            source: 'openpagerank',
          };

          for (const requestedHost of targetHosts) {
            const belongsToRoot =
              requestedHost === rootDomain || requestedHost.endsWith(`.${rootDomain}`);
            if (belongsToRoot && !fetched.has(requestedHost)) {
              recordHost(requestedHost, {
                ...rootInfo,
                evaluatedHost: requestedHost,
              });
            }
          }
        }
      }
    }

    // 2. Fallback: Legacy DomCop-compatible v1.0 getPageRank GET endpoint
    if (!gotSuccessResponse) {
      const legacyUrl = new URL('https://openpagerank.keywordseverywhere.com/api/v1.0/getPageRank');
      for (const dom of targetHosts) {
        legacyUrl.searchParams.append('domains[]', dom);
      }

      const legacyRes = await fetch(legacyUrl.toString(), {
        method: 'GET',
        headers: {
          'API-OPR': apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (legacyRes.ok) {
        gotSuccessResponse = true;
        const json = await legacyRes.json().catch(() => null);
        const rows = Array.isArray(json?.response) ? json.response : [];
        for (const item of rows) {
          const dom = String(item?.domain || '').replace(/^www\./i, '').toLowerCase().trim();
          const rawScore = item?.page_rank_decimal ?? item?.open_page_rank;
          const score = Number(rawScore);
          const rankNum =
            item?.rank !== undefined && item?.rank !== null && String(item.rank).trim() !== ''
              ? Number(item.rank)
              : null;
          if (dom && rawScore !== null && rawScore !== undefined && Number.isFinite(score) && score > 0) {
            recordHost(dom, {
              domain: dom,
              evaluatedHost: dom,
              isSubdomainScore: false,
              found: true,
              pageRank: Number(Math.max(0, Math.min(10, score)).toFixed(2)),
              globalRank: Number.isFinite(rankNum) ? rankNum : null,
              source: 'openpagerank',
            });
          }
        }
      }
    }

    // Only cache genuine unranked misses if the upstream API succeeded
    if (gotSuccessResponse) {
      for (const host of targetHosts) {
        if (!fetched.has(host)) {
          recordHost(host, {
            domain: host,
            evaluatedHost: host,
            isSubdomainScore: false,
            found: false,
            pageRank: 0,
            globalRank: null,
            referringDomains: null,
            momentum6m: null,
            momentum12m: null,
            trendDirection: 'stable',
            historyPoints: [],
            source: 'openpagerank',
          });
        }
      }
    }
  } catch (err) {
    console.warn('[OpenPageRank] Authority lookup skipped:', (err as Error)?.message || err);
  }

  if (toPersist.length > 0) {
    await setPersistentCachedDomainAuthorities(toPersist).catch(() => {});
  }

  return fetched;
}

export async function fetchUncachedAuthorityHosts(
  uncachedHosts: string[],
  apiKey?: string
): Promise<Map<string, DomainAuthorityInfo>> {
  const resolvedKey = apiKey || getOpenPageRankApiKey();
  return fetchFreshAuthorityHosts(uncachedHosts, resolvedKey);
}

/**
 * Inspects clean normalized hosts for standalone Bulk Domain Authority Checker,
 * returning both ranked and unranked states plus cache/fresh provenance.
 */
export async function inspectDomainAuthorityHosts(
  hosts: string[],
  options?: {
    forceRefresh?: boolean;
    preResolved?: {
      cachedByHost: Map<string, DomainAuthorityInfo>;
      uncachedHosts: string[];
    };
  }
): Promise<{
  resultsByHost: Map<string, DomainAuthorityInfo>;
  cachedHosts: Set<string>;
  freshHosts: Set<string>;
  apiConfigured: boolean;
}> {
  const apiKey = getOpenPageRankApiKey();
  const cleanHosts = Array.from(
    new Set(hosts.map((h) => h.replace(/^www\./i, '').toLowerCase().trim()).filter(Boolean))
  );

  const { cachedByHost, uncachedHosts } =
    options?.preResolved ??
    (await resolveCachedAuthorityMap(cleanHosts, Boolean(options?.forceRefresh)));
  const resultsByHost = new Map<string, DomainAuthorityInfo>(cachedByHost);
  const cachedHosts = new Set<string>(cachedByHost.keys());
  const freshHosts = new Set<string>();

  if (apiKey && uncachedHosts.length > 0) {
    const freshMap = await fetchFreshAuthorityHosts(uncachedHosts, apiKey);
    for (const [host, info] of freshMap.entries()) {
      resultsByHost.set(host, info);
      freshHosts.add(host);
    }
  }

  return {
    resultsByHost,
    cachedHosts,
    freshHosts,
    apiConfigured: Boolean(apiKey),
  };
}

/**
 * Fetches spam-filtered Open PageRank (0-10), global rank, referring domains,
 * subdomain host scores (when applicable), and monthly authority momentum from
 * Keywords Everywhere's Open PageRank API (`/v1/domains/bulk`), with v1.0 fallback.
 * Results are cached for 7 days per evaluated hostname in RAM + MySQL.
 */
export async function fetchDomainAuthorityBatch(
  urls: string[]
): Promise<Map<string, DomainAuthorityInfo>> {
  const resultMap = new Map<string, DomainAuthorityInfo>();
  const apiKey = getOpenPageRankApiKey();
  if (!apiKey || urls.length === 0) {
    return resultMap;
  }

  const hostToUrls = new Map<string, string[]>();
  for (const url of urls) {
    const host = extractNormalizedHost(url);
    if (!host) continue;
    if (!hostToUrls.has(host)) {
      hostToUrls.set(host, []);
    }
    hostToUrls.get(host)!.push(url);
  }

  const allHosts = Array.from(hostToUrls.keys());
  if (allHosts.length === 0) return resultMap;

  const { cachedByHost, uncachedHosts } = await resolveCachedAuthorityMap(allHosts, false);

  for (const [host, info] of cachedByHost.entries()) {
    if (info.found !== false && info.pageRank > 0) {
      for (const u of hostToUrls.get(host) || []) {
        resultMap.set(u, info);
      }
    }
  }

  if (uncachedHosts.length > 0) {
    const freshMap = await fetchFreshAuthorityHosts(uncachedHosts, apiKey);
    for (const [host, info] of freshMap.entries()) {
      if (info.found !== false && info.pageRank > 0) {
        for (const u of hostToUrls.get(host) || []) {
          resultMap.set(u, info);
        }
      }
    }
  }

  return resultMap;
}

/**
 * Fetches current Open PageRank monthly quota usage without consuming credits.
 */
export async function fetchOpenPageRankUsage(): Promise<OpenPageRankUsage | null> {
  const apiKey = getOpenPageRankApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch('https://openpagerank.keywordseverywhere.com/v1/usage', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || typeof data.domains_remaining !== 'number') return null;
    return {
      tier: String(data.tier || 'free'),
      monthlyDomainLimit: Number(data.monthly_domain_limit || 0),
      domainsUsed: Number(data.domains_used || 0),
      domainsRemaining: Number(data.domains_remaining || 0),
      resetsAt: String(data.resets_at || ''),
      requestsPerMinute: Number(data.requests_per_minute || 60),
    };
  } catch {
    return null;
  }
}
