import { authErrorResponse, requireUser } from '@/lib/auth';
import { mimeForStored, readUpload } from '@/lib/files';
import { ItemMaster } from '@/models';

/** Any signed-in officer may see item pictures (they pick items when raising a request). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const id = Number((await ctx.params).id);
    if (!Number.isSafeInteger(id) || id < 1) return new Response('Not found', { status: 404 });
    const item = await ItemMaster.findByPk(id);
    if (!item?.imagePath || item.isDeleted === 1) return new Response('Not found', { status: 404 });
    const buf = await readUpload(item.imagePath, 'image');
    if (!buf) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': mimeForStored(item.imagePath, 'image'),
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return new Response('Error', { status: 500 });
  }
}
