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

/**
 * Evaluates essential on-page SEO readiness for a blog post draft.
 */
export function evaluateBlogSeoChecklist(params: {
  title: string;
  seoTitle?: string;
  description: string;
  slug: string;
  contentMdx: string;
  image?: string;
  imageAlt?: string;
}): {
  wordCount: number;
  readingTimeMinutes: number;
  h2Count: number;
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
  const h2Count = (params.contentMdx.match(/^##\s+.+$/gm) || []).length;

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
      detail: `${h2Count} H2 headings (min 2 recommended)`,
    },
    {
      id: 'image-alt',
      label: 'Cover Image & Alt Text',
      passed: Boolean(params.image?.trim() && params.imageAlt?.trim()),
      detail: params.imageAlt?.trim() ? 'Alt text set' : 'Add descriptive alt text',
    },
  ];

  return { wordCount, readingTimeMinutes, h2Count, items };
}
