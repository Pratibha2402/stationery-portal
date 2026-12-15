import { authErrorResponse, requireUser } from '@/lib/auth';
import { buildTemplate } from '@/lib/template';

export async function GET() {
  try {
    await requireUser('ADMIN');
    const buf = await buildTemplate();
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="stationery-stock-upload-template.xlsx"',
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
