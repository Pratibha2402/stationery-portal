import { authErrorResponse, requireUser } from '@/lib/auth';
import { mimeForStored, readUpload } from '@/lib/files';
import { ItemAttachment } from '@/models';

/** Attachments (PO copies, invoices ...) are for administrators only. Always sent as a download, never rendered. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser('ADMIN');
    const id = Number((await ctx.params).id);
    if (!Number.isSafeInteger(id) || id < 1) return new Response('Not found', { status: 404 });
    const att = await ItemAttachment.findByPk(id);
    if (!att) return new Response('Not found', { status: 404 });
    const buf = await readUpload(att.storedName, 'document');
    if (!buf) return new Response('File is missing on the server', { status: 404 });
    const safeName = att.fileName.replace(/[^\w.\- ]/g, '_');
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': mimeForStored(att.storedName, 'document'),
        'Content-Disposition': `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(att.fileName)}`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return new Response('Error', { status: 500 });
  }
}
