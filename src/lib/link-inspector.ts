import { LinkAudit, LinkItem, AnchorCategory } from '@/types/seo';

function matchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function matchesAnyDomain(hostname: string, domains: string[]): boolean {
  return domains.some((domain) => matchesDomain(hostname, domain));
}

const AMAZON_DOMAINS = [
  'amazon.com',
  'amazon.co.uk',
  'amazon.in',
  'amazon.de',
  'amazon.fr',
  'amazon.es',
  'amazon.it',
  'amazon.ca',
  'amazon.com.au',
  'amazon.co.jp',
];

/**
 * Detects whether an outbound link is an affiliate link and identifies the affiliate network
 */
export function detectAffiliateNetwork(
  href: string,
  isExternal?: boolean
): { isAffiliate: boolean; network: string | null } {
  if (!href) return { isAffiliate: false, network: null };

  let parsed: URL;
  try {
    parsed = new URL(href, 'https://placeholder.local');
  } catch {
    return { isAffiliate: false, network: null };
  }

  const hostname = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();
  const params = new Set<string>();
  parsed.searchParams.forEach((_, key) => {
    params.add(key.toLowerCase());
  });

  // 1. Amazon Associates (global TLDs + shorteners)
  if (
    matchesAnyDomain(hostname, ['amzn.to', 'amzn.in']) ||
    (matchesAnyDomain(hostname, AMAZON_DOMAINS) && (params.has('tag') || params.has('ascsubtag')))
  ) {
    return { isAffiliate: true, network: 'Amazon Associates' };
  }

  // 2. ShareASale
  if (matchesAnyDomain(hostname, ['shareasale.com', 'shareasale-analytics.com'])) {
    return { isAffiliate: true, network: 'ShareASale' };
  }

  // 3. Impact / ImpactRadius
  if (matchesAnyDomain(hostname, ['impact.com', 'impactradius.com', 'sjv.io', 'pxf.io', 'evyy.net', '7eer.net', 'ojrq.net'])) {
    return { isAffiliate: true, network: 'Impact' };
  }

  // 4. CJ Affiliate (Commission Junction)
  if (matchesAnyDomain(hostname, ['anrdoezrs.net', 'dpbolvf.net', 'jdoqocy.com', 'tkqlhce.com', 'kqzyfj.com', 'cj.com'])) {
    return { isAffiliate: true, network: 'CJ Affiliate' };
  }

  // 5. Rakuten Advertising
  if (matchesAnyDomain(hostname, ['linksynergy.com', 'rakuten.com'])) {
    return { isAffiliate: true, network: 'Rakuten' };
  }

  // 6. ClickBank
  if (matchesAnyDomain(hostname, ['clickbank.net'])) {
    return { isAffiliate: true, network: 'ClickBank' };
  }

  // 7. Awin
  if (matchesAnyDomain(hostname, ['awin1.com', 'zenaps.com', 'tidd.ly'])) {
    return { isAffiliate: true, network: 'Awin' };
  }

  // 8. Skimlinks, VigLink, Partnerize, Geniuslink, LTK
  if (matchesAnyDomain(hostname, ['skimlinks.com', 'skimresources.com', 'fave.co'])) {
    return { isAffiliate: true, network: 'Skimlinks' };
  }
  if (matchesAnyDomain(hostname, ['viglink.com'])) {
    return { isAffiliate: true, network: 'VigLink' };
  }
  if (matchesAnyDomain(hostname, ['prf.hn', 'partnerize.com'])) {
    return { isAffiliate: true, network: 'Partnerize' };
  }
  if (matchesAnyDomain(hostname, ['geni.us'])) {
    return { isAffiliate: true, network: 'Geniuslink' };
  }
  if (matchesAnyDomain(hostname, ['rstyle.me'])) {
    return { isAffiliate: true, network: 'LTK / RewardStyle' };
  }

  // 9. SaaS & Creator Affiliate Networks
  if (matchesAnyDomain(hostname, ['partnerstack.com', 'grsm.io', 'firstpromoter.com', 'getrewardful.com', 'tapfiliate.com'])) {
    return { isAffiliate: true, network: 'SaaS Partner Network' };
  }

  // 10. Generic Affiliate URL Parameters (exact key match)
  const utmMedium = parsed.searchParams.get('utm_medium')?.toLowerCase();
  if (
    params.has('aff') ||
    params.has('affiliate') ||
    params.has('aff_id') ||
    params.has('affiliate_id') ||
    params.has('ref') ||
    params.has('via') ||
    params.has('irclickid') ||
    params.has('sscid') ||
    utmMedium === 'affiliate'
  ) {
    return { isAffiliate: true, network: 'Generic Affiliate' };
  }

  // 11. Cloaked Internal/Redirect Affiliate Paths (e.g. /go/, /recommends/, /out/)
  if (isExternal !== true && /^\/(go|out|recommends|visit|aff|deal|refer)\/[^/]+/.test(pathname)) {
    return { isAffiliate: true, network: 'Cloaked Affiliate' };
  }

  return { isAffiliate: false, network: null };
}

/**
 * Extracts the brand-relevant portion of a hostname.
 * Handles multi-part TLDs like .co.uk, .com.au, .co.in, etc.
 * Returns the registrable domain name (e.g., "ahrefs" from "www.ahrefs.com").
 */
function extractBrandName(hostname: string): string {
  const clean = hostname.replace(/^www\./, '');
  const parts = clean.split('.');

  // Common two-part TLDs that should NOT be treated as the brand name
  const multiPartTlds = new Set([
    'co.uk', 'co.in', 'co.jp', 'co.kr', 'co.nz', 'co.za', 'co.id',
    'com.au', 'com.br', 'com.mx', 'com.sg', 'com.tw', 'com.hk',
    'org.uk', 'org.au', 'net.au', 'ac.uk', 'gov.uk',
  ]);

  if (parts.length >= 3) {
    const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    if (multiPartTlds.has(lastTwo)) {
      // e.g., "site.co.uk" → brand is "site"
      return parts[parts.length - 3];
    }
  }

  if (parts.length >= 2) {
    // e.g., "ahrefs.com" → brand is "ahrefs"
    return parts[parts.length - 2];
  }

  return parts[0] || '';
}

/**
 * Classifies anchor text into Keyword-Rich, Branded, or Generic
 */
export function classifyAnchorText(anchorText: string, targetHref: string, sourceUrl: string): AnchorCategory {
  const cleanText = anchorText.trim().toLowerCase();

  if (!cleanText || cleanText === '(no text)') {
    return 'Generic';
  }

  // Generic Anchor Matcher
  const genericRegex = /^(click here|read more|source|link|website|here|learn more|visit website|this article|more info|view more|details|info|page|url|check out|site)$/i;
  if (genericRegex.test(cleanText)) {
    return 'Generic';
  }

  // Branded Matcher — extract brand names from resolved absolute URLs
  let sourceBrand = '';
  let targetBrand = '';
  try {
    sourceBrand = extractBrandName(new URL(sourceUrl).hostname);
  } catch {}
  try {
    targetBrand = extractBrandName(new URL(targetHref).hostname);
  } catch {}

  // Only match brands that are at least 3 chars to avoid trivial false positives
  if (sourceBrand.length >= 3 && cleanText.includes(sourceBrand)) {
    return 'Branded';
  }
  if (targetBrand.length >= 3 && cleanText.includes(targetBrand)) {
    return 'Branded';
  }

  // Keyword-Rich Default for descriptive anchors
  return 'Keyword-Rich';
}

/**
 * Enhances raw link array into a full LinkAudit with anchor categorization and affiliate footprint detection
 */
export function enhanceLinkAudit(
  rawLinks: {
    href: string;
    text: string;
    isExternal: boolean;
    isNofollow: boolean;
    isSponsored?: boolean;
    isUgc?: boolean;
    rel?: string;
  }[],
  sourceUrl: string
): LinkAudit {
  const totalLinks = rawLinks.length;
  let internalCount = 0;
  let externalCount = 0;
  let nofollowCount = 0;
  let sponsoredCount = 0;
  let untaggedAffiliateCount = 0;
  let affiliateCount = 0;

  let keywordRichCount = 0;
  let brandedCount = 0;
  let genericCount = 0;

  const networksSet = new Set<string>();

  const enhancedLinks: LinkItem[] = rawLinks.map((link) => {
    if (link.isExternal) externalCount++;
    else internalCount++;

    if (link.isNofollow) nofollowCount++;
    if (link.isSponsored) sponsoredCount++;

    // Anchor Classification
    const anchorCategory = classifyAnchorText(link.text, link.href, sourceUrl);
    if (anchorCategory === 'Keyword-Rich') keywordRichCount++;
    else if (anchorCategory === 'Branded') brandedCount++;
    else genericCount++;

    // Affiliate Detection
    const { isAffiliate, network } = detectAffiliateNetwork(link.href, link.isExternal);
    if (isAffiliate) {
      affiliateCount++;
      if (!link.isSponsored && !link.isNofollow) {
        untaggedAffiliateCount++;
      }
      if (network) networksSet.add(network);
    }

    return {
      ...link,
      anchorCategory,
      isAffiliate,
      affiliateNetwork: network,
    };
  });

  return {
    totalLinks,
    internalCount,
    externalCount,
    nofollowCount,
    sponsoredCount,
    untaggedAffiliateCount,
    affiliateCount,
    anchorBreakdown: {
      keywordRichCount,
      brandedCount,
      genericCount,
    },
    affiliateNetworksDetected: Array.from(networksSet),
    links: enhancedLinks,
  };
}
