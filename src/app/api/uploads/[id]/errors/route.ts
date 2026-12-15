import { authErrorResponse, requireUser } from '@/lib/auth';
import { buildErrorReport } from '@/lib/template';
import { BulkUpload, BulkUploadError } from '@/models';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const u = await requireUser('ADMIN');
    const id = Number((await ctx.params).id);
    if (!Number.isSafeInteger(id) || id < 1) return new Response('Not found', { status: 404 });
    const up = await BulkUpload.findByPk(id);
    if (!up || up.uploadedBy !== u.empNo) return new Response('Not found', { status: 404 });
    const errs = await BulkUploadError.findAll({ where: { uploadId: id }, order: [['rowNo', 'ASC'], ['errorId', 'ASC']] });
    const buf = await buildErrorReport(errs.map((e) => ({ row: e.rowNo, column: e.columnName, message: e.message })));
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="upload-${id}-errors.xlsx"`,
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return new Response('Error', { status: 500 });
  }
}
