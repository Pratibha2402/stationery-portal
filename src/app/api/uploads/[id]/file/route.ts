import { authErrorResponse, requireUser } from '@/lib/auth';
import { mimeForStored, readUpload } from '@/lib/files';
import { BulkUpload } from '@/models';

/** The Excel file of a committed upload, for audit. Admin only. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser('ADMIN');
    const id = Number((await ctx.params).id);
    if (!Number.isSafeInteger(id) || id < 1) return new Response('Not found', { status: 404 });
    const up = await BulkUpload.findByPk(id);
    if (!up?.storedName) return new Response('Not found', { status: 404 });
    const buf = await readUpload(up.storedName, 'document');
    if (!buf) return new Response('File is missing on the server', { status: 404 });
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': mimeForStored(up.storedName, 'document'),
        'Content-Disposition': `attachment; filename="upload-${id}.xlsx"`,
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return new Response('Error', { status: 500 });
  }
}
