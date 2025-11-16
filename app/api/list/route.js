import { list } from '@vercel/blob';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { blobs } = await list({ prefix: 'uploads/' });
    // Normalize fields
    const items = blobs.map((b) => ({
      url: b.url,
      pathname: b.pathname,
      size: b.size,
      uploadedAt: b.uploadedAt,
      contentType: b.contentType,
    }));
    return new Response(JSON.stringify(items), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (e) {
    console.error('List error', e);
    return new Response(e.message || 'List failed', { status: 500 });
  }
}
