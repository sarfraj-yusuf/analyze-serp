import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getDbBlogMediaBinaryByFilename } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'blog');

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const decoded = decodeURIComponent(filename || '');
    const safeFilename = path.basename(decoded);
    if (!safeFilename || safeFilename !== decoded || decoded.includes('/') || decoded.includes('\\')) {
      return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    const defaultMime = EXT_TO_MIME[ext];
    if (!defaultMime) {
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
    }

    const filePath = path.join(UPLOAD_DIR, safeFilename);
    if (!filePath.startsWith(UPLOAD_DIR)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // 1. Try fast local disk cache first
    try {
      const fileBuffer = await fs.readFile(filePath);
      return new NextResponse(new Uint8Array(fileBuffer), {
        status: 200,
        headers: {
          'Content-Type': defaultMime,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      // 2. Fallback to MySQL LONGBLOB (persists across redeploys/container restarts)
      const dbMedia = await getDbBlogMediaBinaryByFilename(safeFilename);
      if (dbMedia) {
        // Re-warm local disk cache asynchronously
        fs.mkdir(UPLOAD_DIR, { recursive: true })
          .then(() => fs.writeFile(filePath, dbMedia.data))
          .catch(() => {});

        return new NextResponse(new Uint8Array(dbMedia.data), {
          status: 200,
          headers: {
            'Content-Type': dbMedia.mime_type || defaultMime,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    }

    return NextResponse.json({ error: 'Image not found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'Image not found' }, { status: 404 });
  }
}
