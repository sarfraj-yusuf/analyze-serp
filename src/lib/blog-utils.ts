export interface MediaPostUsage {
  id: number;
  slug: string;
  title: string;
  status: 'draft' | 'published' | 'scheduled';
  usage: 'cover' | 'inline' | 'both';
}

/**
 * Finds which blog posts reference a given media filename (as cover image or inline body image).
 */
export function findMediaUsageInPosts(
  filename: string,
  posts: Array<{
    id: number;
    slug: string;
    title: string;
    status: 'draft' | 'published' | 'scheduled';
    image: string;
    content_mdx: string;
  }>
): MediaPostUsage[] {
  const cleanName = (filename || '').trim();
  if (!cleanName) return [];

  const matchesMedia = (text: string) =>
    text.includes(`/api/media/blog/${cleanName}`) ||
    text.includes(`/uploads/blog/${cleanName}`) ||
    text.includes(cleanName);

  const usages: MediaPostUsage[] = [];
  for (const post of posts) {
    const isCover = matchesMedia(post.image || '');
    const isInline = matchesMedia(post.content_mdx || '');
    if (isCover || isInline) {
      usages.push({
        id: post.id,
        slug: post.slug,
        title: post.title,
        status: post.status,
        usage: isCover && isInline ? 'both' : isCover ? 'cover' : 'inline',
      });
    }
  }
  return usages;
}

export interface BlogSeoChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

/**
 * Generates a clean, URL-safe slug from a blog title or raw input.
 */
export function slugifyBlogTitle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/**
 * Normalizes comma-separated or array tags into a deduplicated string array.
 */
export function normalizeBlogTags(input: unknown): string[] {
  const rawList = Array.isArray(input)
    ? input.map(String)
    : typeof input === 'string'
      ? input.split(',')
      : [];

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result.length > 0 ? result.slice(0, 12) : ['SEO'];
}

function countWordSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
    .replace(/^y/, '');
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

/**
 * Computes Flesch Reading Ease and readability label for markdown/MDX draft content.
 */
export function computeBlogReadability(plainText: string, words: string[]): {
  fleschEase: number;
  readabilityGrade: string;
} {
  if (words.length < 20) {
    return { fleschEase: 0, readabilityGrade: 'Too Short' };
  }
  const sentences = Math.max(
    1,
    plainText
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean).length
  );
  let syllables = 0;
  for (const w of words) {
    syllables += countWordSyllables(w);
  }
  const rawEase =
    206.835 -
    1.015 * (words.length / sentences) -
    84.6 * (syllables / words.length);
  const fleschEase = Math.max(0, Math.min(100, Math.round(rawEase)));
  const readabilityGrade =
    fleschEase >= 70
      ? 'Very Easy'
      : fleschEase >= 55
        ? 'Clear & Ideal'
        : fleschEase >= 40
          ? 'Standard'
          : 'Dense / Academic';

  return { fleschEase, readabilityGrade };
}

/**
 * Extracts FAQ Question/Answer pairs from "## FAQ" / "## Frequently Asked Questions" sections.
 */
export function extractFaqsFromMarkdown(
  contentMdx: string
): Array<{ question: string; answer: string }> {
  const lines = (contentMdx || '').split(/\r?\n/);
  let inFaqSection = false;
  let currentQuestion = '';
  let currentAnswerLines: string[] = [];
  const faqs: Array<{ question: string; answer: string }> = [];

  const stripMd = (s: string) =>
    s
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const flush = () => {
    if (currentQuestion && currentAnswerLines.length > 0) {
      const cleanAnswer = stripMd(currentAnswerLines.join(' '));
      if (cleanAnswer.length >= 12) {
        faqs.push({ question: stripMd(currentQuestion), answer: cleanAnswer });
      }
    }
    currentQuestion = '';
    currentAnswerLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^##\s+/.test(trimmed)) {
      if (inFaqSection) {
        flush();
        break;
      }
      if (/^##\s+.*(faq|frequently asked)/i.test(trimmed)) {
        inFaqSection = true;
      }
      continue;
    }

    if (!inFaqSection) continue;

    if (/^###\s+/.test(trimmed)) {
      flush();
      currentQuestion = trimmed.replace(/^###\s+/, '');
      continue;
    }

    if (currentQuestion && trimmed && !trimmed.startsWith('<')) {
      currentAnswerLines.push(trimmed.replace(/^[-*]\s+/, ''));
    }
  }

  if (inFaqSection) flush();
  return faqs.slice(0, 12);
}

/**
 * Evaluates essential on-page SEO readiness, readability, and focus keyword optimization.
 */
export function evaluateBlogSeoChecklist(params: {
  title: string;
  seoTitle?: string;
  description: string;
  slug: string;
  contentMdx: string;
  image?: string;
  imageAlt?: string;
  focusKeyword?: string;
}): {
  wordCount: number;
  readingTimeMinutes: number;
  h2Count: number;
  fleschEase: number;
  readabilityGrade: string;
  keywordDensityPct: number;
  seoScore: number;
  items: BlogSeoChecklistItem[];
} {
  const effectiveTitle = (params.seoTitle || params.title || '').trim();
  const desc = (params.description || '').trim();
  const plainText = (params.contentMdx || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>\[\]()!|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = plainText ? plainText.split(' ').filter(Boolean) : [];
  const wordCount = words.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const h2Headings = (params.contentMdx.match(/^##\s+(.+)$/gm) || []).map((h) =>
    h.replace(/^##\s+/, '').trim()
  );
  const h2Count = h2Headings.length;
  const { fleschEase, readabilityGrade } = computeBlogReadability(plainText, words);

  const items: BlogSeoChecklistItem[] = [
    {
      id: 'title',
      label: 'SEO Title Length',
      passed: effectiveTitle.length >= 30 && effectiveTitle.length <= 65,
      detail: `${effectiveTitle.length}/60 chars (ideal 30–65)`,
    },
    {
      id: 'description',
      label: 'Meta Description',
      passed: desc.length >= 110 && desc.length <= 165,
      detail: `${desc.length}/160 chars (ideal 110–165)`,
    },
    {
      id: 'slug',
      label: 'Clean URL Slug',
      passed: /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug || ''),
      detail: params.slug ? `/blog/${params.slug}` : 'Missing slug',
    },
    {
      id: 'headings',
      label: 'H2 Structure (TOC)',
      passed: h2Count >= 2,
      detail: `${h2Count} H2 headings (min 2)`,
    },
    {
      id: 'word-count',
      label: 'Content Depth',
      passed: wordCount >= 600,
      detail: `${wordCount} words (600+ recommended)`,
    },
    {
      id: 'readability',
      label: 'Readability (Flesch)',
      passed: wordCount >= 20 && fleschEase >= 45,
      detail: wordCount >= 20 ? `${fleschEase}/100 (${readabilityGrade})` : 'Add content first',
    },
    {
      id: 'image-alt',
      label: 'Cover Image & Alt Text',
      passed: Boolean(params.image?.trim() && params.imageAlt?.trim()),
      detail: params.imageAlt?.trim() ? 'Alt text set' : 'Add descriptive alt text',
    },
  ];

  const kw = (params.focusKeyword || '').trim().toLowerCase();
  let keywordDensityPct = 0;

  if (kw.length >= 2) {
    const escapedKw = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const kwRegex = new RegExp(`\\b${escapedKw}\\b`, 'gi');
    const kwMatches = (plainText.toLowerCase().match(kwRegex) || []).length;
    const kwTokenLen = kw.split(/\s+/).filter(Boolean).length;
    keywordDensityPct =
      wordCount > 0 ? Number((((kwMatches * kwTokenLen) / wordCount) * 100).toFixed(2)) : 0;

    const introText = words.slice(0, 120).join(' ').toLowerCase();
    const slugTokens = kw.split(/\s+/).filter(Boolean).join('-');

    items.push(
      {
        id: 'kw-title',
        label: 'Keyword in Title',
        passed:
          effectiveTitle.toLowerCase().includes(kw) ||
          params.title.toLowerCase().includes(kw),
        detail: effectiveTitle.toLowerCase().includes(kw) ? 'Found in SEO title' : 'Missing in title',
      },
      {
        id: 'kw-desc',
        label: 'Keyword in Meta Description',
        passed: desc.toLowerCase().includes(kw),
        detail: desc.toLowerCase().includes(kw) ? 'Found in description' : 'Add to meta description',
      },
      {
        id: 'kw-slug',
        label: 'Keyword in URL Slug',
        passed: (params.slug || '').toLowerCase().includes(slugTokens),
        detail: (params.slug || '').toLowerCase().includes(slugTokens) ? 'Present in slug' : `Include "${slugTokens}"`,
      },
      {
        id: 'kw-intro',
        label: 'Keyword in Intro (First 120w)',
        passed: introText.includes(kw),
        detail: introText.includes(kw) ? `Density ${keywordDensityPct}%` : 'Mention early in intro',
      },
      {
        id: 'kw-h2',
        label: 'Keyword in H2 Heading',
        passed: h2Headings.some((h) => h.toLowerCase().includes(kw)),
        detail: h2Headings.some((h) => h.toLowerCase().includes(kw))
          ? 'Found in H2'
          : 'Add keyword to an H2',
      }
    );
  }

  const passedCount = items.filter((item) => item.passed).length;
  const seoScore = Math.round((passedCount / items.length) * 100);

  return {
    wordCount,
    readingTimeMinutes,
    h2Count,
    fleschEase,
    readabilityGrade,
    keywordDensityPct,
    seoScore,
    items,
  };
}
