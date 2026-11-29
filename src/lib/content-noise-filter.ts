import { SinglePageAudit } from '@/types/seo';
import { STOP_WORDS } from './stopwords';

const COMMON_SUBDOMAINS = new Set([
  'www',
  'm',
  'mobile',
  'blog',
  'app',
  'docs',
  'help',
  'support',
  'shop',
  'store',
  'news',
  'community',
  'portal',
  'en',
  'us',
  'uk',
]);

const TWO_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'co.in',
  'net.in',
  'org.in',
  'com.au',
  'net.au',
  'co.jp',
  'co.nz',
  'com.br',
  'co.za',
]);

/**
 * Common UI, navigation, legal, and footer boilerplate phrases
 * that should never be recommended as SEO keyword entities or subtopics.
 */
export const BOILERPLATE_PHRASES = new Set([
  'privacy policy',
  'terms of service',
  'terms and conditions',
  'terms conditions',
  'cookie policy',
  'cookie settings',
  'manage cookies',
  'accept cookies',
  'all rights reserved',
  'skip to content',
  'skip to main',
  'table of contents',
  'toggle navigation',
  'back to top',
  'sign up',
  'sign in',
  'log in',
  'create account',
  'forgot password',
  'get started',
  'learn more',
  'read more',
  'view more',
  'see more',
  'show more',
  'click here',
  'contact us',
  'about us',
  'follow us',
  'subscribe newsletter',
  'related articles',
  'related posts',
  'recent posts',
  'leave a comment',
  'share this',
]);

/**
 * Single tokens that are purely structural/UI/calendar noise when standing alone.
 */
export const UI_NOISE_TOKENS = new Set([
  'cookie',
  'cookies',
  'privacy',
  'copyright',
  'reserved',
  'navigation',
  'menu',
  'breadcrumb',
  'breadcrumbs',
  'sidebar',
  'footer',
  'navbar',
  'login',
  'signup',
  'signin',
  'logout',
  'unsubscribe',
  'january',
  'february',
  'march',
  'april',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]);

/**
 * Extracts likely brand tokens from a list of audited pages
 * (hostname root labels + title tag brand suffixes like "| BrandName").
 */
export function extractBrandTokens(audits: SinglePageAudit[]): Set<string> {
  const brandTokens = new Set<string>();

  for (const audit of audits) {
    // 1. Extract from URL hostname
    try {
      const hostname = new URL(audit.url).hostname.toLowerCase();
      const parts = hostname.split('.').filter(Boolean);

      // Strip leading common subdomains
      while (parts.length > 2 && COMMON_SUBDOMAINS.has(parts[0])) {
        parts.shift();
      }

      if (parts.length >= 2) {
        const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
        const rootIdx = TWO_PART_TLDS.has(lastTwo) && parts.length >= 3
          ? parts.length - 3
          : parts.length - 2;
        const rootLabel = parts[rootIdx];

        if (rootLabel && rootLabel.length >= 3) {
          // Exact domain label (e.g. "ahrefs", "analyzeserp", "hubspot")
          brandTokens.add(rootLabel);
          // Collapsed hyphenated label (e.g. "my-brand" -> "mybrand")
          const collapsed = rootLabel.replace(/-/g, '');
          if (collapsed.length >= 3) brandTokens.add(collapsed);
        }
      }
    } catch {
      // Ignore malformed URLs
    }

    // 2. Extract short brand suffix from page title (e.g. "Page Title | BrandName")
    const title = audit.meta?.title || '';
    const sepMatch = title.match(/\s[|\-—–·:]\s([^|\-—–·:]{2,28})$/);
    if (sepMatch) {
      const suffix = sepMatch[1].trim().toLowerCase();
      const suffixWords = suffix.split(/\s+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
      // Only treat as brand if it's a compact 1-2 word suffix (avoids stripping real topic phrases)
      if (suffixWords.length >= 1 && suffixWords.length <= 2) {
        brandTokens.add(suffix);
        if (suffixWords.length === 1) {
          brandTokens.add(suffixWords[0]);
        }
      }
    }
  }

  return brandTokens;
}

/**
 * Returns true if a keyword phrase (1-gram, 2-gram, or 3-gram) is a brand term
 * or UI/legal boilerplate noise that should be excluded from SEO suggestions.
 */
export function isNoiseOrBrandPhrase(phrase: string, brandTokens: Set<string>): boolean {
  const normalized = phrase
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized || normalized.length <= 1) return true;
  if (BOILERPLATE_PHRASES.has(normalized)) return true;

  // Check if any boilerplate phrase is contained inside a longer 3-gram
  for (const bp of BOILERPLATE_PHRASES) {
    if (normalized === bp || normalized.includes(bp)) {
      return true;
    }
  }

  if (brandTokens.has(normalized)) return true;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    if (UI_NOISE_TOKENS.has(tokens[0])) return true;
    // Filter standalone 4-digit years (e.g. "2024", "2025")
    if (/^(19|20)\d{2}$/.test(tokens[0])) return true;
  }

  // Exclude if any token matches an extracted brand token
  for (const token of tokens) {
    if (brandTokens.has(token)) {
      return true;
    }
  }

  return false;
}

/**
 * Extracts meaningful topic tokens for a single page (title + H1 + top non-brand keywords)
 * to measure whether two pages belong to the same category/topic.
 */
export function extractPageTopicTokens(
  audit: SinglePageAudit,
  brandTokens: Set<string>
): Set<string> {
  const tokens = new Set<string>();

  const addTextTokens = (text: string) => {
    const words = text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !UI_NOISE_TOKENS.has(w) && !brandTokens.has(w));
    words.forEach((w) => tokens.add(w));
  };

  if (audit.meta?.title) addTextTokens(audit.meta.title);

  (audit.headings || [])
    .filter((h) => h.level === 'h1' || h.level === 'h2')
    .slice(0, 8)
    .forEach((h) => addTextTokens(h.text));

  (audit.keywords?.oneGram || [])
    .slice(0, 20)
    .forEach((kw) => addTextTokens(kw.phrase));

  return tokens;
}

/**
 * Computes Jaccard similarity percentage (0 - 100) between two topic token sets.
 */
export function computeTopicOverlapPercent(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  setA.forEach((token) => {
    if (setB.has(token)) intersection++;
  });
  const union = setA.size + setB.size - intersection;
  if (union === 0) return 0;
  return Math.round((intersection / union) * 100);
}
