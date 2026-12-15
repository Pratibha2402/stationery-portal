import ExcelJS from 'exceljs';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { buildReport, cleanFilters, isReportType, REPORTS } from '@/lib/reports';

/** Excel download of a report. Admin only, rate-limited, never cached. */
export async function GET(req: Request, ctx: { params: Promise<{ type: string }> }) {
  try {
    const u = await requireUser('ADMIN');
    rateLimit(`export:${u.empNo}`, 20);
    const { type } = await ctx.params;
    if (!isReportType(type)) return new Response('Not found', { status: 404 });
    const sp = new URL(req.url).searchParams;
    const f = cleanFilters({ from: sp.get('from') ?? '', to: sp.get('to') ?? '', status: sp.get('status') ?? '', dept: sp.get('dept') ?? '' });
    const data = await buildReport(type, f, true);

    const wb = new ExcelJS.Workbook(); wb.creator = 'Stationery Portal';
    const ws = wb.addWorksheet(REPORTS[type].title.slice(0, 30));
    const period = f.from || f.to ? `Period: ${f.from || 'start'} to ${f.to || 'today'}` : 'All dates';
    ws.addRow([`${REPORTS[type].title} report`]).font = { bold: true, size: 14, color: { argb: 'FF0B2A5B' } };
    ws.addRow([REPORTS[type].dates ? period : 'As on ' + new Date().toISOString().slice(0, 10)]);
    ws.addRow([]);
    const head = ws.addRow(data.columns);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } }; });
    // Text that starts with = + - @ would be run as a formula by Excel (CSV/formula injection), so make it plain text.
    const safe = (v: string | number) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
    for (const r of data.rows) ws.addRow(r.map(safe));
    ws.columns.forEach((c, i) => { c.width = Math.min(48, Math.max(12, (data.columns[i]?.length ?? 10) + 4)); });
    ws.views = [{ state: 'frozen', ySplit: 4 }];
    if (data.truncated) ws.addRow(['Only the first rows are shown. Narrow the dates.']);
    const buf = await wb.xlsx.writeBuffer();
    return new Response(new Uint8Array(buf as ArrayBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="stationery-${type}-report.xlsx"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    const r = authErrorResponse(e); if (r) return r;
    console.error(e); return new Response('Error', { status: 500 });
  }
}
