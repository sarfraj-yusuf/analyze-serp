import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { verifyAdminSession, recordAdminAudit } from '@/lib/auth-admin';
import { deleteDbBlogMedia, updateDbBlogMedia } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'blog');

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyAdminSession(req, '/api/admin/media/[id]');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'Invalid media ID.' }, { status: 400 });
    }

    const body = await req.json();
    const updated = await updateDbBlogMedia(numericId, {
      alt_text: body.alt_text !== undefined ? String(body.alt_text).trim().slice(0, 300) : undefined,
      caption: body.caption !== undefined ? String(body.caption).trim().slice(0, 500) : undefined,
      description:
        body.description !== undefined ? String(body.description).trim().slice(0, 2000) : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Media item not found.' }, { status: 404 });
    }

    recordAdminAudit(
      req,
      authResult.adminEmail,
      'MEDIA_UPDATE',
      'blog_media',
      updated.filename || numericId,
      `Updated image metadata #${numericId}`
    );

    return NextResponse.json({ success: true, media: updated });
  } catch (error) {
    console.error('[Admin Media PATCH Error]:', error);
    return NextResponse.json({ error: 'Failed to update image metadata.' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyAdminSession(req, '/api/admin/media/[id]');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'Invalid media ID.' }, { status: 400 });
    }

    const deleted = await deleteDbBlogMedia(numericId);
    if (!deleted) {
      return NextResponse.json({ error: 'Media item not found.' }, { status: 404 });
    }

    const safeBase = path.basename(deleted.filename);
    const targetPath = path.join(UPLOAD_DIR, safeBase);
    if (targetPath.startsWith(UPLOAD_DIR)) {
      await fs.unlink(targetPath).catch(() => {});
    }

    recordAdminAudit(
      req,
      authResult.adminEmail,
      'MEDIA_DELETE',
      'blog_media',
      safeBase,
      `Deleted media item #${numericId} (${safeBase})`
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Admin Media DELETE Error]:', error);
    return NextResponse.json({ error: 'Failed to delete media item.' }, { status: 500 });
  }
}
