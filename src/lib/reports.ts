import { Op, Sequelize } from 'sequelize';
import { STATUS_TEXT } from './requests';
import { REPORTS, isReportType, type ReportData, type ReportFilters, type ReportType } from './reportMeta';
import {
  EmployeeMaster, ItemCategory, ItemMaster, ItemStockBatch, RequestApprover, StationeryRequest, StationeryRequestItem, StockLedger, UnitMaster,
} from '@/models';

/* ------------------------------------------------------------------ shared */
export { REPORTS, isReportType, type ReportType, type ReportFilters, type ReportData };
export const MAX_ROWS = 50_000;
const SCREEN_ROWS = 500;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function cleanFilters(q: { from?: string; to?: string; status?: string; dept?: string }): ReportFilters {
  const ok = (d?: string) => (d && DATE_RE.test(d) && !Number.isNaN(Date.parse(d)) ? d : '');
  const status = q.status && Object.prototype.hasOwnProperty.call(STATUS_TEXT, q.status) ? q.status : '';
  return { from: ok(q.from), to: ok(q.to), status, dept: (q.dept ?? '').trim().slice(0, 60) };
}
/** IST calendar day boundaries. */
const startOf = (d: string) => new Date(`${d}T00:00:00+05:30`);
const endOf = (d: string) => new Date(new Date(`${d}T00:00:00+05:30`).getTime() + 86_400_000);
const range = (f: ReportFilters) => ({
  ...(f.from ? { [Op.gte]: startOf(f.from) } : {}), ...(f.to ? { [Op.lt]: endOf(f.to) } : {}),
});
const hasRange = (f: ReportFilters) => !!(f.from || f.to);
const chunks = <T,>(a: T[], n = 900): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const day = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');

async function employees(empNos: number[]) {
  const m = new Map<number, EmployeeMaster>();
  for (const c of chunks([...new Set(empNos)])) (await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: c } } })).forEach((e) => m.set(e.empNo, e));
  return m;
}
async function empNosOfDept(dept: string): Promise<number[]> {
  return (await EmployeeMaster.findAll({ where: { departmentCodeUnique: dept }, attributes: ['empNo'] })).map((e) => e.empNo);
}

/* Requests of the period (optionally limited to a status / requester department). */
async function requestsIn(f: ReportFilters, extra: { status?: string } = {}) {
  const where: Record<string, unknown> = {};
  if (hasRange(f)) where.createdAt = range(f);
  if (extra.status) where.status = extra.status;
  if (f.dept) { const ids = await empNosOfDept(f.dept); if (!ids.length) return []; where.requesterEmpNo = { [Op.in]: ids.slice(0, 900) }; }
  return StationeryRequest.findAll({ where, order: [['requestId', 'DESC']], limit: MAX_ROWS + 1 });
}
async function linesOf(requestIds: number[]) {
  const m = new Map<number, StationeryRequestItem[]>();
  for (const c of chunks(requestIds)) for (const l of await StationeryRequestItem.findAll({ where: { requestId: { [Op.in]: c } } })) (m.get(l.requestId) ?? m.set(l.requestId, []).get(l.requestId)!).push(l);
  return m;
}

/* ------------------------------------------------------------------ the reports */
export async function buildReport(type: ReportType, f: ReportFilters, forExport: boolean): Promise<ReportData> {
  const cap = forExport ? MAX_ROWS : SCREEN_ROWS;
  let columns: string[]; let rows: (string | number)[][];

  if (type === 'requests') {
    columns = ['Request no.', 'Raised on', 'Requester', 'Emp no.', 'Department', 'Grade', 'Approver (HOD)', 'Status', 'Lines', 'Qty requested', 'Qty issued', 'Closed on', 'Reason / remarks'];
    const reqs = await requestsIn(f, { status: f.status });
    const lines = await linesOf(reqs.map((r) => r.requestId));
    const emp = await employees([...reqs.map((r) => r.requesterEmpNo), ...reqs.map((r) => r.hodEmpNo).filter((x): x is number => !!x)]);
    rows = reqs.map((r) => {
      const ls = lines.get(r.requestId) ?? []; const e = emp.get(r.requesterEmpNo);
      return [
        r.requestNo, day(r.createdAt), e?.name ?? '', r.requesterEmpNo, e?.dept ?? '', e?.grade ?? '',
        r.isAutoApproved ? 'Auto-approved (HOD)' : r.hodEmpNo ? (emp.get(r.hodEmpNo)?.name ?? String(r.hodEmpNo)) : '',
        STATUS_TEXT[r.status] ?? r.status, ls.length, ls.reduce((s, l) => s + l.requestedQty, 0), r.status === 'ISSUED' ? ls.reduce((s, l) => s + (l.approvedQty ?? 0), 0) : '',
        ['ISSUED', 'REJECTED_HOD', 'REJECTED_ADMIN', 'CANCELLED'].includes(r.status) ? day(r.adminActionAt ?? r.hodActionAt ?? r.updatedAt) : '', r.closeReason ?? '',
      ];
    });
  } else if (type === 'items' || type === 'departments') {
    const reqs = await requestsIn(f);
    const issued = reqs.filter((r) => r.status === 'ISSUED');
    const lines = await linesOf(issued.map((r) => r.requestId));
    const emp = await employees(reqs.map((r) => r.requesterEmpNo));
    if (type === 'items') {
      columns = ['Item code', 'Item name', 'Category', 'Unit', 'Qty issued', 'Issued on requests', 'In stock now'];
      const agg = new Map<number, { qty: number; n: number }>();
      for (const r of issued) for (const l of lines.get(r.requestId) ?? []) { if (!l.approvedQty) continue; const a = agg.get(l.itemId) ?? { qty: 0, n: 0 }; a.qty += l.approvedQty; a.n++; agg.set(l.itemId, a); }
      const items = await ItemMaster.findAll({ where: { itemId: { [Op.in]: [...agg.keys()].slice(0, 900).concat(-1) } } });
      const [cats, units] = await Promise.all([ItemCategory.findAll(), UnitMaster.findAll()]);
      const cn = new Map(cats.map((c) => [c.categoryId, c.categoryName])); const un = new Map(units.map((u) => [u.unitId, u.unitCode]));
      rows = items.map((i) => [i.itemCode, i.itemName, cn.get(i.categoryId ?? -1) ?? '', un.get(i.unitId) ?? '', agg.get(i.itemId)!.qty, agg.get(i.itemId)!.n, i.availableQty])
        .sort((a, b) => Number(b[4]) - Number(a[4]));
    } else {
      columns = ['Department', 'Requests raised', 'Issued', 'Rejected', 'Cancelled', 'Still open', 'Units issued'];
      const agg = new Map<string, { raised: number; issued: number; rej: number; can: number; open: number; units: number }>();
      for (const r of reqs) {
        const e = emp.get(r.requesterEmpNo); const k = e?.dept || e?.departmentCodeUnique || 'Unknown';
        const a = agg.get(k) ?? { raised: 0, issued: 0, rej: 0, can: 0, open: 0, units: 0 }; a.raised++;
        if (r.status === 'ISSUED') { a.issued++; a.units += (lines.get(r.requestId) ?? []).reduce((s, l) => s + (l.approvedQty ?? 0), 0); }
        else if (r.status === 'REJECTED_HOD' || r.status === 'REJECTED_ADMIN') a.rej++;
        else if (r.status === 'CANCELLED') a.can++; else a.open++;
        agg.set(k, a);
      }
      rows = [...agg.entries()].map(([k, a]) => [k, a.raised, a.issued, a.rej, a.can, a.open, a.units]).sort((a, b) => Number(b[6]) - Number(a[6]));
    }
  } else if (type === 'stock') {
    columns = ['Item code', 'Item name', 'Category', 'Unit', 'Available', 'Reorder level', 'Status', 'PO batches (oldest first)'];
    const [items, cats, units, batches] = await Promise.all([
      ItemMaster.findAll({ where: { isDeleted: 0 }, order: [['itemCode', 'ASC']], limit: MAX_ROWS }), ItemCategory.findAll(), UnitMaster.findAll(),
      ItemStockBatch.findAll({ where: { remainingQty: { [Op.gt]: 0 } }, order: [['receivedDate', 'ASC'], ['stockBatchId', 'ASC']] }),
    ]);
    const cn = new Map(cats.map((c) => [c.categoryId, c.categoryName])); const un = new Map(units.map((u) => [u.unitId, u.unitCode]));
    const bm = new Map<number, string[]>(); for (const b of batches) (bm.get(b.itemId) ?? bm.set(b.itemId, []).get(b.itemId)!).push(`${b.poNo}: ${b.remainingQty}`);
    rows = items.map((i) => [i.itemCode, i.itemName, cn.get(i.categoryId ?? -1) ?? '', un.get(i.unitId) ?? '', i.availableQty, i.reorderLevel,
      i.isActive !== 1 ? 'Inactive' : i.availableQty <= 0 ? 'Out of stock' : i.availableQty <= i.reorderLevel ? 'Low' : 'OK', (bm.get(i.itemId) ?? []).join('; ')]);
  } else {
    columns = ['PO no.', 'Item code', 'Item name', 'Received on', 'Received qty', 'Issued / adjusted', 'Remaining', 'Source'];
    const batches = await ItemStockBatch.findAll({ order: [['receivedDate', 'DESC'], ['stockBatchId', 'DESC']], limit: MAX_ROWS });
    const items = new Map<number, ItemMaster>();
    for (const c of chunks([...new Set(batches.map((b) => b.itemId))])) (await ItemMaster.findAll({ where: { itemId: { [Op.in]: c } } })).forEach((i) => items.set(i.itemId, i));
    rows = batches.map((b) => [b.poNo, items.get(b.itemId)?.itemCode ?? '', items.get(b.itemId)?.itemName ?? '', day(b.receivedDate), b.receivedQty, b.receivedQty - b.remainingQty, b.remainingQty, b.source === 'UPLOAD' ? 'Excel upload' : 'Manual']);
  }
  return { columns, rows: rows.slice(0, cap), truncated: rows.length > cap };
}

/* ------------------------------------------------------------------ dashboard numbers */
export type Stats = {
  mine: { total: number; open: number; issued: number; rejected: number };
  approvals: number | null;
  admin: null | { pendingIssue: number; pendingHod: number; lowStock: number; outOfStock: number; issuedThisMonth: number; items: number; months: { label: string; requests: number; issued: number }[]; top: { name: string; qty: number }[] };
};

export async function dashboardStats(user: { empNo: number; isAdmin: boolean; isHod: boolean }): Promise<Stats> {
  const my = await StationeryRequest.findAll({ where: { requesterEmpNo: user.empNo }, attributes: ['status'] });
  const mine = {
    total: my.length, open: my.filter((r) => r.status === 'PENDING_HOD' || r.status === 'PENDING_ADMIN').length,
    issued: my.filter((r) => r.status === 'ISSUED').length, rejected: my.filter((r) => r.status.startsWith('REJECTED')).length,
  };
  const approvals = user.isHod
    ? await StationeryRequest.count({ where: { status: 'PENDING_HOD', requestId: { [Op.in]: Sequelize.literal(`(SELECT "REQUEST_ID" FROM "REQUEST_APPROVER" WHERE "EMPNO" = ${Number(user.empNo)})`) } } as never })
    : null;
  if (!user.isAdmin) return { mine, approvals, admin: null };

  // Month buckets for the last 6 months (IST).
  const now = new Date(Date.now() + 5.5 * 3600_000);
  const buckets = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1)); return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }), requests: 0, issued: 0 }; });
  const since = new Date(`${buckets[0]!.key}-01T00:00:00+05:30`);
  const recent = await StationeryRequest.findAll({ where: { createdAt: { [Op.gte]: since } }, attributes: ['requestId', 'status', 'createdAt', 'adminActionAt'] });
  for (const r of recent) {
    const b = buckets.find((x) => x.key === new Date(r.createdAt.getTime() + 5.5 * 3600_000).toISOString().slice(0, 7)); if (b) { b.requests++; if (r.status === 'ISSUED') b.issued++; }
  }
  const monthKey = buckets[5]!.key;
  const issuedThisMonth = recent.filter((r) => r.status === 'ISSUED' && r.adminActionAt && new Date(r.adminActionAt.getTime() + 5.5 * 3600_000).toISOString().slice(0, 7) === monthKey).length;

  const items = await ItemMaster.findAll({ where: { isDeleted: 0, isActive: 1 }, attributes: ['itemId', 'availableQty', 'reorderLevel'] });
  const since90 = new Date(Date.now() - 90 * 86_400_000);
  const ledger = await StockLedger.findAll({ where: { txnType: 'ISSUE', createdAt: { [Op.gte]: since90 } }, attributes: ['itemId', 'qtyChange'], limit: MAX_ROWS });
  const per = new Map<number, number>(); for (const l of ledger) per.set(l.itemId, (per.get(l.itemId) ?? 0) - l.qtyChange);
  const topIds = [...per.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const names = new Map((topIds.length ? await ItemMaster.findAll({ where: { itemId: { [Op.in]: topIds.map(([id]) => id) } } }) : []).map((i) => [i.itemId, `${i.itemCode} ${i.itemName}`]));
  return {
    mine, approvals,
    admin: {
      pendingIssue: await StationeryRequest.count({ where: { status: 'PENDING_ADMIN' } }), pendingHod: await StationeryRequest.count({ where: { status: 'PENDING_HOD' } }),
      lowStock: items.filter((i) => i.availableQty > 0 && i.availableQty <= i.reorderLevel).length, outOfStock: items.filter((i) => i.availableQty <= 0).length,
      issuedThisMonth, items: items.length, months: buckets.map(({ label, requests, issued }) => ({ label, requests, issued })),
      top: topIds.map(([id, qty]) => ({ name: names.get(id) ?? String(id), qty })),
    },
  };
}
export { RequestApprover };
