import { DomainAuthorityInfo } from '@/types/seo';
import { domainAuthorityCache } from './lru-cache';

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

function extractNormalizedHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return null;
  }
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

function computeHistoryMomentum(history?: RawHistoryEntry[]): {
  momentum6m: number | null;
  momentum12m: number | null;
  trendDirection: 'rising' | 'stable' | 'declining';
} {
  if (!Array.isArray(history) || history.length < 2) {
    return { momentum6m: null, momentum12m: null, trendDirection: 'stable' };
  }

  const valid = history
    .map((h) => (typeof h?.open_page_rank === 'number' && Number.isFinite(h.open_page_rank) ? h.open_page_rank : null))
    .filter((v): v is number => v !== null);

  if (valid.length < 2) {
    return { momentum6m: null, momentum12m: null, trendDirection: 'stable' };
  }

  const latest = valid[valid.length - 1];
  const idx6m = Math.max(0, valid.length - 7);
  const momentum6m = valid.length >= 4 ? Number((latest - valid[idx6m]).toFixed(2)) : null;

  const idx12m = Math.max(0, valid.length - 13);
  const momentum12m = valid.length >= 9 ? Number((latest - valid[idx12m]).toFixed(2)) : null;

  const signal = momentum6m ?? momentum12m ?? 0;
  const trendDirection: 'rising' | 'stable' | 'declining' =
    signal >= 0.15 ? 'rising' : signal <= -0.15 ? 'declining' : 'stable';

  return { momentum6m, momentum12m, trendDirection };
}

/**
 * Fetches spam-filtered Open PageRank (0-10), global rank, referring domains,
 * subdomain host scores (when applicable), and monthly authority momentum from
 * Keywords Everywhere's Open PageRank API (`/v1/domains/bulk`), with v1.0 fallback.
 * Results are cached for 7 days per evaluated hostname in domainAuthorityCache.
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
  const uncachedHosts: string[] = [];

  for (const url of urls) {
    const host = extractNormalizedHost(url);
    if (!host) continue;

    const cached = domainAuthorityCache.get(host);
    if (cached) {
      resultMap.set(url, cached);
      continue;
    }

    if (!hostToUrls.has(host)) {
      hostToUrls.set(host, []);
      uncachedHosts.push(host);
    }
    hostToUrls.get(host)!.push(url);
  }

  if (uncachedHosts.length === 0) {
    return resultMap;
  }

  const cacheAndAttach = (cacheHostKey: string, info: DomainAuthorityInfo) => {
    domainAuthorityCache.set(cacheHostKey, info);
    const matchingUrls = hostToUrls.get(cacheHostKey) || [];
    for (const u of matchingUrls) {
      resultMap.set(u, info);
    }
  };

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
        domains: uncachedHosts.slice(0, 100),
        include_history: true,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (bulkRes.ok) {
      const json = await bulkRes.json().catch(() => null);
      const rows: RawBulkResultRow[] = Array.isArray(json?.results)
        ? json.results
        : Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.response)
        ? json.response
        : [];

      if (rows.length > 0) {
        for (const row of rows) {
          const rootDomain = String(row?.domain || '').replace(/^www\./i, '').toLowerCase().trim();
          if (!rootDomain) continue;

          // First attach matching subdomain host entries (e.g. blog.example.com or project.github.io)
          if (Array.isArray(row.hosts)) {
            for (const hostItem of row.hosts) {
              const cleanHost = String(hostItem?.host || '').replace(/^www\./i, '').toLowerCase().trim();
              if (
                cleanHost &&
                hostToUrls.has(cleanHost) &&
                hostItem?.found !== false &&
                typeof hostItem?.open_page_rank === 'number' &&
                Number.isFinite(hostItem.open_page_rank)
              ) {
                const { momentum6m, momentum12m, trendDirection } = computeHistoryMomentum(hostItem.history);
                const rankNum = typeof hostItem.rank === 'number' && Number.isFinite(hostItem.rank) ? hostItem.rank : null;
                const refHosts =
                  typeof hostItem.referring_hosts === 'number' && Number.isFinite(hostItem.referring_hosts)
                    ? hostItem.referring_hosts
                    : null;

                cacheAndAttach(cleanHost, {
                  domain: rootDomain,
                  evaluatedHost: cleanHost,
                  isSubdomainScore: cleanHost !== rootDomain,
                  pageRank: Number(Math.max(0, Math.min(10, hostItem.open_page_rank)).toFixed(2)),
                  globalRank: rankNum,
                  referringDomains: refHosts,
                  momentum6m,
                  momentum12m,
                  trendDirection,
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
            const { momentum6m, momentum12m, trendDirection } = computeHistoryMomentum(row.history);
            const rankNum = typeof row.rank === 'number' && Number.isFinite(row.rank) ? row.rank : null;
            const refDomains =
              typeof row.referring_domains === 'number' && Number.isFinite(row.referring_domains)
                ? row.referring_domains
                : null;

            const rootInfo: DomainAuthorityInfo = {
              domain: rootDomain,
              evaluatedHost: rootDomain,
              isSubdomainScore: false,
              pageRank: Number(Math.max(0, Math.min(10, row.open_page_rank)).toFixed(2)),
              globalRank: rankNum,
              referringDomains: refDomains,
              momentum6m,
              momentum12m,
              trendDirection,
              source: 'openpagerank',
            };

            for (const requestedHost of uncachedHosts) {
              const belongsToRoot =
                requestedHost === rootDomain || requestedHost.endsWith(`.${rootDomain}`);
              if (belongsToRoot && !domainAuthorityCache.get(requestedHost)) {
                cacheAndAttach(requestedHost, {
                  ...rootInfo,
                  evaluatedHost: requestedHost,
                });
              }
            }
          }
        }
        return resultMap;
      }
    }

    // 2. Fallback: Legacy DomCop-compatible v1.0 getPageRank GET endpoint
    const legacyUrl = new URL('https://openpagerank.keywordseverywhere.com/api/v1.0/getPageRank');
    for (const dom of uncachedHosts.slice(0, 100)) {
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
          cacheAndAttach(dom, {
            domain: dom,
            evaluatedHost: dom,
            isSubdomainScore: false,
            pageRank: Number(Math.max(0, Math.min(10, score)).toFixed(2)),
            globalRank: Number.isFinite(rankNum) ? rankNum : null,
            source: 'openpagerank',
          });
        }
      }
    }
  } catch (err) {
    console.warn('[OpenPageRank] Authority lookup skipped:', (err as Error)?.message || err);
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
