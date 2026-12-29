import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { verifyAdminSession, recordAdminAudit } from '@/lib/auth-admin';
import { createDbBlogMedia, getDbBlogMediaList, getDbBlogPosts } from '@/lib/db';
import { findMediaUsageInPosts } from '@/lib/blog-utils';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'blog');

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

function hasValidImageMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'gif') {
    return buffer.subarray(0, 3).toString('ascii') === 'GIF';
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'avif') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  return false;
}

export async function GET(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/media');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const [mediaList, allPosts] = await Promise.all([
      getDbBlogMediaList(),
      getDbBlogPosts(true),
    ]);
    const media = mediaList.map((item) => ({
      ...item,
      usedIn: findMediaUsageInPosts(item.filename, allPosts),
    }));
    return NextResponse.json({ success: true, media });
  } catch (error) {
    console.error('[Admin Media GET Error]:', error);
    return NextResponse.json({ error: 'Failed to load media library.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/media');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please select an image file to upload.' }, { status: 400 });
    }

    const ext = ALLOWED_MIME_TO_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: 'Unsupported image format. Allowed: PNG, JPG, WebP, GIF, AVIF.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Image size must be between 1 byte and 5 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageMagicBytes(buffer, ext)) {
      return NextResponse.json(
        { error: 'File contents do not match a valid image header.' },
        { status: 400 }
      );
    }

    const baseName = path
      .basename(file.name, path.extname(file.name))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'blog-image';

    const uniqueSuffix = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const safeFilename = `${baseName}-${uniqueSuffix}.${ext}`;

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const destinationPath = path.join(UPLOAD_DIR, safeFilename);
    await fs.writeFile(destinationPath, buffer);

    const altText = String(formData.get('alt_text') || '').trim().slice(0, 300);
    const caption = String(formData.get('caption') || '').trim().slice(0, 500);
    const description = String(formData.get('description') || '').trim().slice(0, 2000);

    const created = await createDbBlogMedia({
      filename: safeFilename,
      url: `/api/media/blog/${safeFilename}`,
      alt_text: altText,
      caption,
      description,
      mime_type: file.type.toLowerCase(),
      size_bytes: file.size,
      data: buffer,
    });

    recordAdminAudit(
      req,
      authResult.adminEmail,
      'MEDIA_UPLOAD',
      'blog_media',
      safeFilename,
      `Uploaded blog image ${safeFilename} (${Math.round(file.size / 1024)} KB)`
    );

    return NextResponse.json({ success: true, media: created }, { status: 201 });
  } catch (error) {
    console.error('[Admin Media POST Error]:', error);
    return NextResponse.json({ error: 'Failed to upload image.' }, { status: 500 });
  }
}
