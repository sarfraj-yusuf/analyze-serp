import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifyAdminSession, recordAdminAudit } from '@/lib/auth-admin';
import {
  createDbBlogPost,
  getDbBlogPostBySlug,
  getDbBlogPosts,
  getAdminBlogAnalyticsSummary,
  getSiteConfigurations,
  updateSiteConfigurations,
} from '@/lib/db';
import { normalizeBlogTags, slugifyBlogTitle } from '@/lib/blog-utils';
import { getFileSystemBlogPostsForAdmin } from '@/lib/blog';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const [posts, analytics, siteConfig] = await Promise.all([
      getDbBlogPosts(true),
      getAdminBlogAnalyticsSummary(),
      getSiteConfigurations(),
    ]);
    const dbSlugs = new Set(posts.map((p) => p.slug));
    const mdxPosts = getFileSystemBlogPostsForAdmin().filter((m) => !dbSlugs.has(m.slug));
    return NextResponse.json({
      success: true,
      posts,
      mdxPosts,
      analytics,
      blogAnalyticsConfig: siteConfig.blogAnalytics,
    });
  } catch (error) {
    console.error('[Admin Blogs GET Error]:', error);
    return NextResponse.json({ error: 'Failed to load blog posts.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const body = await req.json();
    const current = await getSiteConfigurations();
    const showPublicViewCount =
      typeof body.showPublicViewCount === 'boolean'
        ? body.showPublicViewCount
        : current.blogAnalytics.showPublicViewCount;
    const rawThreshold = Number(body.publicViewThreshold);
    const publicViewThreshold = Number.isFinite(rawThreshold)
      ? Math.max(0, Math.min(1000000, Math.floor(rawThreshold)))
      : current.blogAnalytics.publicViewThreshold;

    const updated = await updateSiteConfigurations({
      blogAnalytics: {
        showPublicViewCount,
        publicViewThreshold,
      },
    });

    revalidatePath('/blog');
    recordAdminAudit(
      req,
      authResult.adminEmail,
      'BLOG_ANALYTICS_CONFIG',
      'blog_analytics',
      'public_threshold',
      `Public view count: ${updated.blogAnalytics.showPublicViewCount ? 'ON' : 'OFF'}, threshold >= ${updated.blogAnalytics.publicViewThreshold} views`
    );

    return NextResponse.json({
      success: true,
      blogAnalyticsConfig: updated.blogAnalytics,
    });
  } catch (error) {
    console.error('[Admin Blogs PATCH Error]:', error);
    return NextResponse.json({ error: 'Failed to update blog analytics settings.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const body = await req.json();
    const title = String(body.title || '').trim();
    const contentMdx = String(body.content_mdx || '').trim();

    if (!title || title.length < 3) {
      return NextResponse.json({ error: 'Post title must be at least 3 characters.' }, { status: 400 });
    }
    if (!contentMdx || contentMdx.length < 20) {
      return NextResponse.json({ error: 'Post content must be at least 20 characters.' }, { status: 400 });
    }

    const slug = slugifyBlogTitle(String(body.slug || title));
    if (!slug) {
      return NextResponse.json({ error: 'Could not generate a valid URL slug.' }, { status: 400 });
    }

    const existing = await getDbBlogPostBySlug(slug, true);
    if (existing) {
      return NextResponse.json(
        { error: `A database post with slug "${slug}" already exists.` },
        { status: 409 }
      );
    }

    const status =
      body.status === 'published'
        ? 'published'
        : body.status === 'scheduled'
          ? 'scheduled'
          : 'draft';

    let scheduledAt: string | null = null;
    if (status === 'scheduled') {
      const rawSched = String(body.scheduled_at || '').trim();
      if (!rawSched || isNaN(new Date(rawSched).getTime())) {
        return NextResponse.json(
          { error: 'Please provide a valid date and time for scheduled publishing.' },
          { status: 400 }
        );
      }
      scheduledAt = new Date(rawSched).toISOString();
    }

    const created = await createDbBlogPost({
      slug,
      title: title.slice(0, 255),
      seo_title: body.seo_title ? String(body.seo_title).trim().slice(0, 255) : null,
      focus_keyword: body.focus_keyword ? String(body.focus_keyword).trim().slice(0, 180) : null,
      description: String(body.description || '').trim().slice(0, 500),
      content_mdx: contentMdx,
      category: String(body.category || 'General SEO').trim().slice(0, 100) || 'General SEO',
      tags: normalizeBlogTags(body.tags),
      image: String(body.image || '/og-image.jpg').trim().slice(0, 500) || '/og-image.jpg',
      image_alt: String(body.image_alt || '').trim().slice(0, 300),
      author: String(body.author || 'Sarfraj Yusuf').trim().slice(0, 120) || 'Sarfraj Yusuf',
      author_role:
        String(body.author_role || 'Founder & Senior SEO Strategist').trim().slice(0, 150) ||
        'Founder & Senior SEO Strategist',
      status,
      featured: Boolean(body.featured),
      scheduled_at: scheduledAt,
    });

    if (status === 'published') {
      revalidatePath('/blog');
      revalidatePath(`/blog/${created.slug}`);
      revalidatePath('/sitemap.xml');
    }

    recordAdminAudit(
      req,
      authResult.adminEmail,
      'BLOG_CREATE',
      'blog_post',
      created.slug,
      `Created ${created.status} post "${created.title}"`
    );

    return NextResponse.json({ success: true, post: created }, { status: 201 });
  } catch (error) {
    console.error('[Admin Blogs POST Error]:', error);
    return NextResponse.json({ error: 'Failed to save blog post.' }, { status: 500 });
  }
}
