import { RobotsValidationResult } from '@/types/seo';
import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';

/**
 * Fetches and validates live robots.txt rules for a target website URL.
 * Tests if Googlebot / general crawlers are allowed or blocked for the URL path.
 */
export async function validateRobotsTxt(targetUrl: string): Promise<RobotsValidationResult> {
  try {
    const parsedUrl = new URL(targetUrl);
    const origin = parsedUrl.origin;
    const path = parsedUrl.pathname + parsedUrl.search;
    const robotsUrl = `${origin}/robots.txt`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000); // 4 second timeout

    const res = await safeFetchWithSsrf(robotsUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      },
      maxRedirects: 3,
    }).catch(() => null);

    clearTimeout(timeoutId);

    if (!res || !res.ok) {
      return {
        status: 'NO_ROBOTS_TXT',
        robotsUrl,
        sitemaps: [],
        userAgentsFound: [],
      };
    }

    const text = await res.text();
    return evaluateRobotsTxtContent(text, path, robotsUrl);
  } catch {
    return {
      status: 'NO_ROBOTS_TXT',
      robotsUrl: `${targetUrl}/robots.txt`,
      sitemaps: [],
      userAgentsFound: [],
    };
  }
}

interface RobotsGroup {
  agents: string[];
  rules: Array<{ type: 'allow' | 'disallow'; pattern: string }>;
}

/**
 * Pure RFC 9309 robots.txt evaluator: selects the most specific user-agent group
 * (Googlebot > * wildcard) rather than merging unrelated agent blocks, and applies
 * longest-path precedence where Allow wins ties over Disallow.
 */
export function evaluateRobotsTxtContent(
  text: string,
  path: string,
  robotsUrl: string
): RobotsValidationResult {
  const lines = (text || '').split(/\r?\n/);
  const sitemaps: string[] = [];
  const userAgentsFound = new Set<string>();
  const groups: RobotsGroup[] = [];

  let currentGroup: RobotsGroup | null = null;
  let lastLineWasAgent = false;

  for (let line of lines) {
    const commentIdx = line.indexOf('#');
    if (commentIdx !== -1) {
      line = line.substring(0, commentIdx);
    }
    line = line.trim();
    if (!line) {
      lastLineWasAgent = false;
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const directive = line.substring(0, colonIdx).trim().toLowerCase();
    const value = line.substring(colonIdx + 1).trim();

    if (directive === 'sitemap' && value) {
      sitemaps.push(value);
      lastLineWasAgent = false;
    } else if (directive === 'user-agent' && value) {
      userAgentsFound.add(value);
      const normAgent = value.toLowerCase();
      if (lastLineWasAgent && currentGroup) {
        currentGroup.agents.push(normAgent);
      } else {
        currentGroup = { agents: [normAgent], rules: [] };
        groups.push(currentGroup);
      }
      lastLineWasAgent = true;
    } else if (currentGroup && (directive === 'disallow' || directive === 'allow')) {
      lastLineWasAgent = false;
      if (value) {
        currentGroup.rules.push({ type: directive, pattern: value });
      }
    } else {
      lastLineWasAgent = false;
    }
  }

  // RFC 9309: Match Googlebot product token group first; fallback to wildcard * group only if no Googlebot group exists
  const googlebotRules: RobotsGroup['rules'] = [];
  const wildcardRules: RobotsGroup['rules'] = [];

  for (const grp of groups) {
    const hasGooglebot = grp.agents.some((a) => a === 'googlebot' || a.startsWith('googlebot-'));
    const hasWildcard = grp.agents.includes('*');
    if (hasGooglebot) {
      googlebotRules.push(...grp.rules);
    } else if (hasWildcard) {
      wildcardRules.push(...grp.rules);
    }
  }

  const activeRules = googlebotRules.length > 0 ? googlebotRules : wildcardRules;

  let bestAllow: string | undefined;
  let bestDisallow: string | undefined;

  for (const rule of activeRules) {
    if (!doesPathMatchPattern(path, rule.pattern)) continue;
    if (rule.type === 'allow') {
      if (!bestAllow || rule.pattern.length > bestAllow.length) {
        bestAllow = rule.pattern;
      }
    } else {
      if (!bestDisallow || rule.pattern.length > bestDisallow.length) {
        bestDisallow = rule.pattern;
      }
    }
  }

  // RFC 9309: Longest pattern wins; Allow wins ties with Disallow
  const isBlocked =
    Boolean(bestDisallow) &&
    (!bestAllow || bestDisallow!.length > bestAllow.length);

  return {
    status: isBlocked ? 'BLOCKED' : 'ALLOWED',
    robotsUrl,
    matchedRule: isBlocked
      ? `Disallow: ${bestDisallow}`
      : bestAllow
      ? `Allow: ${bestAllow}`
      : undefined,
    sitemaps: sitemaps.slice(0, 5),
    userAgentsFound: Array.from(userAgentsFound).slice(0, 8),
  };
}

/**
 * Checks if a URL path matches a robots.txt wildcard pattern (e.g. /admin/* or /*?s=)
 */
function doesPathMatchPattern(path: string, pattern: string): boolean {
  if (pattern === '/' || pattern === '/*') return true;

  // Convert robots.txt pattern to RegExp
  let regexStr = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex special chars except * and $
    .replace(/\*/g, '.*');

  if (regexStr.endsWith('$')) {
    regexStr = regexStr.slice(0, -1) + '$';
  }

  try {
    const regex = new RegExp('^' + regexStr);
    return regex.test(path);
  } catch {
    return path.startsWith(pattern);
  }
}
