import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import {
  getDbBlogPostBySlug,
  getDbBlogPosts,
  getAllBlogStatsMap,
  getSiteConfigurations,
  type DbBlogPost,
} from '@/lib/db';

export interface TOCItem {
  id: string;
  text: string;
  level: number;
}

export interface BlogPostMeta {
  slug: string;
  title: string;
  seoTitle?: string;
  description: string;
  date: string;
  lastModified?: string;
  author: string;
  authorRole: string;
  authorTwitter?: string;
  authorLinkedin?: string;
  category: string;
  tags: string[];
  image: string;
  imageAlt?: string;
  featured?: boolean;
  status?: 'draft' | 'published' | 'scheduled';
  readingTimeMinutes: number;
  viewsCount?: number;
}

export interface BlogPost {
  meta: BlogPostMeta;
  content: string;
  toc: TOCItem[];
}

/**
 * Automatically extracts major H2 (##) headings for a clean, curated Table of Contents outline,
 * excluding "Table of Contents" itself and article title.
 * If a post has no H2s, falls back to H3s.
 */
export function extractTableOfContents(content: string, postTitle?: string): TOCItem[] {
  const h2Regex = /^##\s+(.+)$/gm;
  let toc: TOCItem[] = [];
  let match;

  const normalizedTitle = postTitle ? postTitle.toLowerCase().trim() : '';
  const seenIds = new Map<string, number>();

  while ((match = h2Regex.exec(content)) !== null) {
    const text = match[1].trim().replace(/[*_~`]/g, '');
    const lowerText = text.toLowerCase();

    // Ignore "Table of Contents", "Contents", "TOC", or matching post title
    if (
      lowerText === 'table of contents' ||
      lowerText === 'contents' ||
      lowerText === 'toc' ||
      (normalizedTitle && lowerText === normalizedTitle)
    ) {
      continue;
    }

    let id = text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!id) continue;

    const count = seenIds.get(id) || 0;
    seenIds.set(id, count + 1);
    if (count > 0) {
      id = `${id}-${count}`;
    }

    toc.push({ id, text, level: 2 });
  }

  // Fallback if no H2s found
  if (toc.length === 0) {
    const h3Regex = /^###\s+(.+)$/gm;
    while ((match = h3Regex.exec(content)) !== null) {
      const text = match[1].trim().replace(/[*_~`]/g, '');
      let id = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/^-+|-+$/g, '');

      if (!id) continue;
      toc.push({ id, text, level: 3 });
    }
  }

  return toc;
}

const blogsDirectory = path.join(process.cwd(), 'content/blogs');

/**
 * Calculates estimated reading time in minutes based on word count
 */
function calculateReadingTime(content: string): number {
  const words = content.trim().split(/\s+/).length;
  const wordsPerMinute = 200;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
}

/**
 * Ensures the content/blogs directory exists
 */
function ensureBlogsDirectory(): void {
  if (!fs.existsSync(blogsDirectory)) {
    fs.mkdirSync(blogsDirectory, { recursive: true });
  }
}

/**
 * Normalizes relative or local image paths to absolute public web paths
 */
export function normalizeBlogImagePath(rawImage?: string): string {
  if (!rawImage) return '/blog/images/competitor-analysis-hero-7-steps.webp';
  let cleaned = rawImage.trim().replace(/^\.\//, '');
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    return cleaned;
  }
  if (cleaned.startsWith('blog/')) {
    cleaned = '/' + cleaned;
  } else if (!cleaned.startsWith('/')) {
    cleaned = '/' + cleaned;
  }
  if (cleaned.startsWith('/uploads/blog/')) {
    const filename = cleaned.slice('/uploads/blog/'.length);
    if (filename && !filename.includes('/')) {
      return `/api/media/blog/${filename}`;
    }
  }
  return cleaned;
}

function mapDbPostToMeta(row: DbBlogPost): BlogPostMeta {
  const publishDate = row.published_at || row.scheduled_at || row.created_at;
  return {
    slug: row.slug,
    title: row.title,
    seoTitle: row.seo_title || undefined,
    description: row.description,
    date: publishDate ? publishDate.slice(0, 10) : '',
    lastModified: row.updated_at ? row.updated_at.slice(0, 10) : undefined,
    author: row.author || 'Sarfraj Yusuf',
    authorRole: row.author_role || 'Founder & Senior SEO Strategist',
    authorTwitter: 'https://twitter.com/sarfrajyusuf',
    authorLinkedin: 'https://linkedin.com/in/sarfrajyusuf',
    category: row.category || 'General SEO',
    tags: Array.isArray(row.tags) && row.tags.length > 0 ? row.tags : ['SEO'],
    image: normalizeBlogImagePath(row.image),
    imageAlt: row.image_alt || undefined,
    featured: Boolean(row.featured),
    status: row.status,
    readingTimeMinutes: calculateReadingTime(row.content_mdx || ''),
  };
}

/**
 * Fetches all published blog posts (MySQL + content/blogs/*.mdx) sorted by publish date (newest first)
 */
export async function getAllBlogPosts(): Promise<BlogPostMeta[]> {
  ensureBlogsDirectory();
  const fileNames = fs.readdirSync(blogsDirectory);

  const filePosts: BlogPostMeta[] = fileNames
    .filter((fileName) => fileName.endsWith('.mdx') || fileName.endsWith('.md'))
    .map((fileName) => {
      const slug = fileName.replace(/\.mdx?$/, '');
      const fullPath = path.join(blogsDirectory, fileName);
      const fileContents = fs.readFileSync(fullPath, 'utf8');
      const { data, content } = matter(fileContents);

      return {
        slug,
        title: data.title || 'Untitled Post',
        seoTitle: data.seoTitle ? String(data.seoTitle).trim() : undefined,
        description: data.description || '',
        date: data.date ? String(data.date).trim() : '',
        lastModified: data.lastModified || data.updatedAt ? String(data.lastModified || data.updatedAt).trim() : undefined,
        author: data.author || 'Sarfraj Yusuf',
        authorRole: data.authorRole || 'Founder & Senior SEO Strategist',
        authorTwitter: data.authorTwitter || 'https://twitter.com/sarfrajyusuf',
        authorLinkedin: data.authorLinkedin || 'https://linkedin.com/in/sarfrajyusuf',
        category: data.category || 'General SEO',
        tags: Array.isArray(data.tags) ? data.tags : ['SEO'],
        image: normalizeBlogImagePath(data.image),
        imageAlt: data.imageAlt ? String(data.imageAlt).trim() : undefined,
        featured: Boolean(data.featured),
        readingTimeMinutes: calculateReadingTime(content),
      };
    });

  const [dbPostsRaw, statsMap, siteConfig] = await Promise.all([
    getDbBlogPosts(false),
    getAllBlogStatsMap(),
    getSiteConfigurations(),
  ]);
  const showViews = Boolean(siteConfig.blogAnalytics?.showPublicViewCount);
  const viewThreshold = Number(siteConfig.blogAnalytics?.publicViewThreshold ?? 50);

  const bySlug = new Map<string, BlogPostMeta>();
  for (const post of filePosts) {
    bySlug.set(post.slug, post);
  }
  for (const dbRow of dbPostsRaw) {
    bySlug.set(dbRow.slug, mapDbPostToMeta(dbRow));
  }

  for (const post of bySlug.values()) {
    const stat = statsMap[post.slug];
    if (showViews && stat && stat.views_count >= viewThreshold) {
      post.viewsCount = stat.views_count;
    }
  }

  return Array.from(bySlug.values()).sort(
    (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
  );
}

/**
 * Fetches paginated blog posts (limit = 9 per page)
 */
export async function getPaginatedBlogPosts(page: number = 1, limit: number = 9): Promise<{
  posts: BlogPostMeta[];
  totalPosts: number;
  totalPages: number;
  currentPage: number;
}> {
  const allPosts = await getAllBlogPosts();
  const totalPosts = allPosts.length;
  const totalPages = Math.ceil(totalPosts / limit) || 1;
  const currentPage = Math.max(1, Math.min(page, totalPages));

  const startIndex = (currentPage - 1) * limit;
  const posts = allPosts.slice(startIndex, startIndex + limit);

  return {
    posts,
    totalPosts,
    totalPages,
    currentPage,
  };
}

/**
 * Fetches a single blog post by slug (MySQL first, fallback to MDX file).
 * Pass `{ includeDrafts: true }` only after verifying an admin session.
 */
export async function getBlogPostBySlug(
  slug: string,
  options?: { includeDrafts?: boolean }
): Promise<BlogPost | null> {
  const includeDrafts = Boolean(options?.includeDrafts);
  try {
    const dbRow = await getDbBlogPostBySlug(slug, includeDrafts);
    if (dbRow) {
      const meta = mapDbPostToMeta(dbRow);
      const toc = extractTableOfContents(dbRow.content_mdx, meta.title);
      return { meta, content: dbRow.content_mdx, toc };
    }
  } catch (error) {
    console.error(`Error reading DB blog post ${slug}:`, error);
  }

  ensureBlogsDirectory();
  try {
    let fullPath = path.join(blogsDirectory, `${slug}.mdx`);
    if (!fs.existsSync(fullPath)) {
      fullPath = path.join(blogsDirectory, `${slug}.md`);
    }

    if (!fs.existsSync(fullPath)) {
      return null;
    }

    const fileContents = fs.readFileSync(fullPath, 'utf8');
    const { data, content } = matter(fileContents);

    const meta: BlogPostMeta = {
      slug,
      title: data.title || 'Untitled Post',
      seoTitle: data.seoTitle ? String(data.seoTitle).trim() : undefined,
      description: data.description || '',
      date: data.date ? String(data.date).trim() : '',
      lastModified: data.lastModified || data.updatedAt ? String(data.lastModified || data.updatedAt).trim() : undefined,
      author: data.author || 'Sarfraj Yusuf',
      authorRole: data.authorRole || 'Founder & Senior SEO Strategist',
      authorTwitter: data.authorTwitter || 'https://twitter.com/sarfrajyusuf',
      authorLinkedin: data.authorLinkedin || 'https://linkedin.com/in/sarfrajyusuf',
      category: data.category || 'General SEO',
      tags: Array.isArray(data.tags) ? data.tags : ['SEO'],
      image: normalizeBlogImagePath(data.image),
      imageAlt: data.imageAlt ? String(data.imageAlt).trim() : undefined,
      featured: Boolean(data.featured),
      readingTimeMinutes: calculateReadingTime(content),
    };

    const toc = extractTableOfContents(content, meta.title);

    return { meta, content, toc };
  } catch (error) {
    console.error(`Error reading blog post ${slug}:`, error);
    return null;
  }
}

/**
 * Collects all unique categories/tags
 */
export async function getAllBlogCategories(): Promise<string[]> {
  const posts = await getAllBlogPosts();
  const categories = new Set(posts.map((p) => p.category));
  return Array.from(categories);
}

/**
 * Lists raw MDX/MD files from content/blogs for Admin visibility and 1-click import into Studio.
 */
export function getFileSystemBlogPostsForAdmin(): Array<{
  slug: string;
  title: string;
  description: string;
  content_mdx: string;
  category: string;
  tags: string[];
  image: string;
  image_alt: string;
  author: string;
  author_role: string;
  date: string;
}> {
  ensureBlogsDirectory();
  const fileNames = fs.readdirSync(blogsDirectory);
  return fileNames
    .filter((fileName) => fileName.endsWith('.mdx') || fileName.endsWith('.md'))
    .map((fileName) => {
      const slug = fileName.replace(/\.mdx?$/, '');
      const fullPath = path.join(blogsDirectory, fileName);
      const fileContents = fs.readFileSync(fullPath, 'utf8');
      const { data, content } = matter(fileContents);
      return {
        slug,
        title: data.title || 'Untitled Post',
        description: data.description || '',
        content_mdx: content.trim(),
        category: data.category || 'General SEO',
        tags: Array.isArray(data.tags) ? data.tags.map(String) : ['SEO'],
        image: normalizeBlogImagePath(data.image),
        image_alt: data.imageAlt ? String(data.imageAlt).trim() : '',
        author: data.author || 'Sarfraj Yusuf',
        author_role: data.authorRole || 'Founder & Senior SEO Strategist',
        date: data.date ? String(data.date).trim() : '',
      };
    });
}

/**
 * Generates valid RSS 2.0 XML Feed string
 */
export async function generateRssFeedXml(): Promise<string> {
  const posts = await getAllBlogPosts();
  const baseUrl = 'https://analyzeserp.com';

  const itemsXml = posts
    .map((post) => `
    <item>
      <title><![CDATA[${post.title}]]></title>
      <link>${baseUrl}/blog/${post.slug}</link>
      <guid isPermaLink="true">${baseUrl}/blog/${post.slug}</guid>
      <description><![CDATA[${post.description}]]></description>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <author><![CDATA[${post.author}]]></author>
      <category><![CDATA[${post.category}]]></category>
    </item>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>AnalyzeSERP SEO Knowledge Base &amp; Guides</title>
    <link>${baseUrl}/blog</link>
    <description>Actionable competitor SEO audit guides, keyword gap strategies, Flesch readability tutorials, and Google ranking tactics by Sarfraj Yusuf.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${baseUrl}/rss.xml" rel="self" type="application/rss+xml"/>
    ${itemsXml}
  </channel>
</rss>`;
}
