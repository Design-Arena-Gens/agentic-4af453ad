import { put } from '@vercel/blob';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const { searchParams } = new URL(req.url);
    const filename = searchParams.get('filename') || 'file';
    const contentType = req.headers.get('content-type') || undefined;

    // Prefix uploads for organization
    const key = `uploads/${Date.now()}-${filename}`;

    const blob = await put(key, req.body, {
      access: 'public',
      contentType,
    });

    return new Response(JSON.stringify(blob), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (e) {
    console.error('Upload error', e);
    return new Response(e.message || 'Upload failed', { status: 500 });
  }
}
