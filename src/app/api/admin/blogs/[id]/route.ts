import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifyAdminSession, recordAdminAudit } from '@/lib/auth-admin';
import {
  deleteDbBlogPost,
  getDbBlogPostById,
  getDbBlogPostBySlug,
  updateDbBlogPost,
} from '@/lib/db';
import { normalizeBlogTags, slugifyBlogTitle } from '@/lib/blog-utils';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs/[id]');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'Invalid post ID.' }, { status: 400 });
    }

    const existing = await getDbBlogPostById(numericId);
    if (!existing) {
      return NextResponse.json({ error: 'Blog post not found.' }, { status: 404 });
    }

    const body = await req.json();
    const updates: Parameters<typeof updateDbBlogPost>[1] = {};

    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (title.length < 3) {
        return NextResponse.json({ error: 'Post title must be at least 3 characters.' }, { status: 400 });
      }
      updates.title = title.slice(0, 255);
    }

    if (body.slug !== undefined) {
      const nextSlug = slugifyBlogTitle(String(body.slug));
      if (!nextSlug) {
        return NextResponse.json({ error: 'Invalid URL slug.' }, { status: 400 });
      }
      if (nextSlug !== existing.slug) {
        const collision = await getDbBlogPostBySlug(nextSlug, true);
        if (collision && collision.id !== numericId) {
          return NextResponse.json(
            { error: `Another post already uses slug "${nextSlug}".` },
            { status: 409 }
          );
        }
      }
      updates.slug = nextSlug;
    }

    if (body.seo_title !== undefined) {
      updates.seo_title = body.seo_title ? String(body.seo_title).trim().slice(0, 255) : null;
    }
    if (body.focus_keyword !== undefined) {
      updates.focus_keyword = body.focus_keyword ? String(body.focus_keyword).trim().slice(0, 180) : null;
    }
    if (body.description !== undefined) {
      updates.description = String(body.description).trim().slice(0, 500);
    }
    if (body.content_mdx !== undefined) {
      const contentMdx = String(body.content_mdx).trim();
      if (contentMdx.length < 20) {
        return NextResponse.json({ error: 'Post content must be at least 20 characters.' }, { status: 400 });
      }
      updates.content_mdx = contentMdx;
    }
    if (body.category !== undefined) {
      updates.category = String(body.category).trim().slice(0, 100) || 'General SEO';
    }
    if (body.tags !== undefined) {
      updates.tags = normalizeBlogTags(body.tags);
    }
    if (body.image !== undefined) {
      updates.image = String(body.image).trim().slice(0, 500) || '/og-image.jpg';
    }
    if (body.image_alt !== undefined) {
      updates.image_alt = String(body.image_alt).trim().slice(0, 300);
    }
    if (body.author !== undefined) {
      updates.author = String(body.author).trim().slice(0, 120) || 'Sarfraj Yusuf';
    }
    if (body.author_role !== undefined) {
      updates.author_role = String(body.author_role).trim().slice(0, 150) || 'Founder & Senior SEO Strategist';
    }
    if (body.status !== undefined) {
      updates.status =
        body.status === 'published'
          ? 'published'
          : body.status === 'scheduled'
            ? 'scheduled'
            : 'draft';
    }
    if (body.scheduled_at !== undefined) {
      if (body.scheduled_at) {
        const parsed = new Date(String(body.scheduled_at));
        if (isNaN(parsed.getTime())) {
          return NextResponse.json({ error: 'Invalid scheduled_at timestamp.' }, { status: 400 });
        }
        updates.scheduled_at = parsed.toISOString();
      } else {
        updates.scheduled_at = null;
      }
    }
    if (updates.status === 'scheduled' && !updates.scheduled_at && !existing.scheduled_at) {
      return NextResponse.json(
        { error: 'Please select a scheduled date & time.' },
        { status: 400 }
      );
    }
    if (body.featured !== undefined) {
      updates.featured = Boolean(body.featured);
    }

    const updated = await updateDbBlogPost(numericId, updates);
    revalidatePath('/blog');
    revalidatePath(`/blog/${existing.slug}`);
    if (updated && updated.slug !== existing.slug) {
      revalidatePath(`/blog/${updated.slug}`);
    }
    revalidatePath('/sitemap.xml');

    recordAdminAudit(
      req,
      authResult.adminEmail,
      'BLOG_UPDATE',
      'blog_post',
      updated?.slug || existing.slug,
      `Updated post #${numericId} (${updated?.status || existing.status}: "${updated?.title || existing.title}")`
    );

    return NextResponse.json({ success: true, post: updated });
  } catch (error) {
    console.error('[Admin Blogs PATCH Error]:', error);
    return NextResponse.json({ error: 'Failed to update blog post.' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs/[id]');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'Invalid post ID.' }, { status: 400 });
    }

    const existing = await getDbBlogPostById(numericId);
    if (!existing) {
      return NextResponse.json({ error: 'Blog post not found.' }, { status: 404 });
    }

    const deleted = await deleteDbBlogPost(numericId);
    if (deleted) {
      revalidatePath('/blog');
      revalidatePath(`/blog/${existing.slug}`);
      revalidatePath('/sitemap.xml');
      recordAdminAudit(
        req,
        authResult.adminEmail,
        'BLOG_DELETE',
        'blog_post',
        existing.slug,
        `Deleted post #${numericId} ("${existing.title}")`
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Admin Blogs DELETE Error]:', error);
    return NextResponse.json({ error: 'Failed to delete blog post.' }, { status: 500 });
  }
}
