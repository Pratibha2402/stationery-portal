import { Op, QueryTypes, Sequelize, type Transaction } from 'sequelize';
import { approversOf, describePool, isActiveEmployee, requesterNeedsHod, resolveApprovers } from './approvers';
import type { CurrentUser } from './auth';
import { needsHodApproval } from './grade';
import { notifyLowStock } from './notify';
import { UserError, remarksError, userError } from './items';
import { adminRecipients, queueMail, recipientsFor, type MailContent, type Recipient } from './mail';
import { ci } from './search';
import {
  EmployeeMaster, ItemMaster, ItemStockBatch, RequestApprover, RequestHistory, StationeryRequest, StationeryRequestItem, StockLedger, UnitMaster, sequelize,
} from '@/models';
import type { HistoryAction, RequestStatus } from '@/models/request';

export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const clean = (v: unknown) => String(v ?? '').trim();
const intIn = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null);
const path = (id: number) => `/requests/${id}`;

export const STATUS_TEXT: Record<string, string> = {
  PENDING_HOD: 'Pending HOD approval', PENDING_ADMIN: 'Pending admin approval', ISSUED: 'Issued', REJECTED_HOD: 'Rejected by HOD',
  REJECTED_ADMIN: 'Rejected by admin', CANCELLED: 'Cancelled',
};

/* ------------------------------------------------------------------ small helpers */
async function lockRequest(id: number, t: Transaction) {
  const r = await StationeryRequest.findByPk(id, { transaction: t, lock: true });
  if (!r) throw new UserError('Request not found.');
  return r;
}
async function history(t: Transaction, requestId: number, action: HistoryAction, from: string | null, to: string, by: number, remarks: string | null) {
  await RequestHistory.create({ requestId, action, fromStatus: from, toStatus: to, actionBy: by, remarks: remarks || null }, { transaction: t });
}

type LineView = { itemId: number; code: string; name: string; unit: string; qty: number; approved: number | null; remarks: string; available: number; hasImage: boolean; v: number };

async function loadLines(requestId: number, t?: Transaction): Promise<LineView[]> {
  const lines = await StationeryRequestItem.findAll({ where: { requestId }, order: [['requestItemId', 'ASC']], transaction: t });
  if (!lines.length) return [];
  const items = await ItemMaster.findAll({ where: { itemId: { [Op.in]: lines.map((l) => l.itemId) } }, transaction: t });
  const units = await UnitMaster.findAll({ where: { unitId: { [Op.in]: [...new Set(items.map((i) => i.unitId))] } }, transaction: t });
  const im = new Map(items.map((i) => [i.itemId, i])); const um = new Map(units.map((u) => [u.unitId, u.unitCode]));
  return lines.map((l) => {
    const i = im.get(l.itemId);
    return { itemId: l.itemId, code: i?.itemCode ?? '?', name: i?.itemName ?? '?', unit: i ? um.get(i.unitId) ?? '' : '', qty: l.requestedQty, approved: l.approvedQty, remarks: l.remarks ?? '', available: i?.availableQty ?? 0, hasImage: !!i?.imagePath, v: i?.updatedAt ? new Date(i.updatedAt).getTime() : 0 };
  });
}

type Ctx = { req: StationeryRequest; requester: EmployeeMaster | null; lines: LineView[] };
async function ctxOf(req: StationeryRequest, t: Transaction): Promise<Ctx> {
  return { req, requester: await EmployeeMaster.findByPk(req.requesterEmpNo, { transaction: t }), lines: await loadLines(req.requestId, t) };
}
function content(c: Ctx, subject: string, heading: string, intro: string, extra: { label: string; value: string }[] = [], linkText = 'Open request', style: Pick<MailContent, 'tone' | 'badge' | 'progress'> = {}): MailContent {
  return {
    ...style, subject: `[Stationery] ${subject} - ${c.req.requestNo}`, heading, intro,
    lines: [
      { label: 'Request no.', value: c.req.requestNo },
      { label: 'Requested by', value: `${c.requester?.name ?? c.req.requesterEmpNo} (${c.req.requesterEmpNo}), ${c.requester?.dept ?? ''}` },
      { label: 'Status', value: STATUS_TEXT[c.req.status] ?? c.req.status },
      ...(c.req.purpose ? [{ label: 'Purpose', value: c.req.purpose }] : []),
      ...extra,
    ],
    table: { head: ['Item', 'Requested', 'Unit'], rows: c.lines.map((l) => [`${l.code} - ${l.name}`, String(l.qty), l.unit]) },
    linkPath: path(c.req.requestId), linkText,
  };
}
const toMe = async (empNo: number, t: Transaction): Promise<Recipient[]> => recipientsFor([empNo], t);

/* ------------------------------------------------------------------ raise a request */
export async function createRequest(user: CurrentUser, input: { lines: { itemId: number; qty: number }[]; purpose: string; approverEmpNo?: number | null }): Promise<Outcome<{ id: number; requestNo: string; auto: boolean; approvers: number }>> {
  const purpose = clean(input.purpose);
  if (purpose.length > 500) return { ok: false, error: 'Purpose can be at most 500 characters.' };
  if (!Array.isArray(input.lines) || input.lines.length < 1) return { ok: false, error: 'Add at least one item.' };
  if (input.lines.length > 30) return { ok: false, error: 'A request can have at most 30 items.' };
  const seen = new Set<number>();
  const lines: { itemId: number; qty: number }[] = [];
  for (const l of input.lines) {
    const itemId = intIn(l?.itemId, 1, 999_999_999); const qty = intIn(l?.qty, 1, 99_999);
    if (!itemId) return { ok: false, error: 'Select an item on every row.' };
    if (!qty) return { ok: false, error: 'Quantity must be a whole number from 1 to 99,999.' };
    if (seen.has(itemId)) return { ok: false, error: 'The same item is listed twice. Combine the quantities.' };
    seen.add(itemId); lines.push({ itemId, qty });
  }
  const items = await ItemMaster.findAll({ where: { itemId: { [Op.in]: lines.map((l) => l.itemId) } } });
  const im = new Map(items.map((i) => [i.itemId, i]));
  for (const l of lines) {
    const i = im.get(l.itemId);
    if (!i || i.isDeleted === 1 || i.isActive !== 1) return { ok: false, error: 'One of the items is not available for request.' };
    if (l.qty > i.availableQty) return { ok: false, error: `${i.itemCode} - ${i.itemName}: the quantity asked for is not available. Reduce it, or contact the stationery admin.` };
  }
  const emp = await EmployeeMaster.findByPk(user.empNo);
  if (!emp || !isActiveEmployee(emp)) return { ok: false, error: 'Your employee record is not active.' };

  const needsHod = await requesterNeedsHod(emp);
  const fullPool = needsHod ? await resolveApprovers(emp) : [];
  // The requester picks exactly one approver from the pool (checked here again on the server).
  let pool = fullPool;
  if (needsHod && fullPool.length) {
    const pick = intIn(input.approverEmpNo, 1, 999_999_999);
    if (!pick) return { ok: false, error: 'Select the HOD who should approve this request.' };
    const chosen = fullPool.find((p) => p.empNo === pick);
    if (!chosen) return { ok: false, error: 'The selected approver is not allowed for your request. Please choose again.' };
    pool = [chosen];
  }

  try {
    return await sequelize.transaction(async (t) => {
      const [seq] = await sequelize.query('SELECT request_no_seq.NEXTVAL AS N FROM dual', { type: QueryTypes.SELECT, transaction: t }) as { N: number }[];
      const requestNo = `STN-${new Date().getFullYear()}-${String(seq!.N).padStart(6, '0')}`;
      const status: RequestStatus = needsHod ? 'PENDING_HOD' : 'PENDING_ADMIN';
      const req = await StationeryRequest.create({
        requestNo, requesterEmpNo: emp.empNo, hodEmpNo: null, isAutoApproved: needsHod ? 0 : 1, status, purpose: purpose || null,
        hodActionAt: null, adminEmpNo: null, adminActionAt: null, closeReason: null,
      }, { transaction: t });
      for (const l of lines) await StationeryRequestItem.create({ requestId: req.requestId, itemId: l.itemId, requestedQty: l.qty, approvedQty: null, remarks: null }, { transaction: t });
      for (const a of pool) await RequestApprover.create({ requestId: req.requestId, empNo: a.empNo, source: a.source }, { transaction: t });
      await history(t, req.requestId, 'SUBMIT', null, 'PENDING_HOD', emp.empNo, purpose || null);
      if (!needsHod) await history(t, req.requestId, 'AUTO_APPROVE', 'PENDING_HOD', 'PENDING_ADMIN', emp.empNo, !(await needsHodApproval(emp.grade)) ? `Grade ${emp.grade}: HOD approval not required` : 'Named HOD approver: HOD approval not required');

      const c = await ctxOf(req, t);
      await queueMail(t, req.requestId, 'SUBMIT', await toMe(emp.empNo, t), content(c, 'Request submitted', 'Your request has been submitted',
        needsHod ? 'Your stationery request has been submitted and is pending approval from the Head of Department. You will be notified of every further action on it.' : 'Your stationery request has been submitted. As HOD approval is not required in your case, it has been forwarded to the Stationery Admin for approval and issue.',
        [], 'Track request', { tone: 'info', badge: 'Submitted', progress: needsHod ? { stage: 2 } : { stage: 3, skipHod: true } }));
      if (needsHod && pool.length) {
        await queueMail(t, req.requestId, 'APPROVAL_NEEDED', await recipientsFor(pool.map((p) => p.empNo), t), content(c, 'Approval required', 'Stationery request pending your approval',
          `A stationery request has been submitted by ${emp.name ?? emp.empNo} and is pending your approval. You are requested to kindly review it and approve or reject it at the earliest.`, [], 'Review request', { tone: 'pending', badge: 'Approval required', progress: { stage: 2 } }));
      } else if (needsHod) {
        await queueMail(t, req.requestId, 'NO_APPROVER', await adminRecipients(t), content(c, 'No approver found', 'No HOD approver found for a request',
          'No approver could be identified for the request below (there is no officer of grade F or above in the requester\'s department or reporting hierarchy, and none is named under Dept approvers). You are requested to kindly add a department approver and assign the request, or take the necessary action.', [], 'Open request', { tone: 'pending', badge: 'Attention required' }));
      } else {
        await queueMail(t, req.requestId, 'ADMIN_ACTION', await adminRecipients(t), content(c, 'Awaiting issue', 'Stationery request pending your approval and issue',
          `A stationery request has been submitted by ${emp.name ?? emp.empNo}, for which HOD approval is not required. You are requested to kindly review it, and approve and issue the items.`, [], 'Open request', { tone: 'pending', badge: 'Approval required', progress: { stage: 3, skipHod: true } }));
      }
      return { ok: true as const, id: req.requestId, requestNo, auto: !needsHod, approvers: pool.length };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/* ------------------------------------------------------------------ HOD decision (also used by the admin for stuck requests) */
async function activeApproverCount(requestId: number, t: Transaction) {
  return (await approversOf(requestId, t)).filter((a) => a.active).length;
}

export async function decide(actor: { empNo: number; isAdmin: boolean }, requestId: number, decision: 'APPROVE' | 'REJECT', remarksIn: string): Promise<Outcome> {
  const remarks = clean(remarksIn);
  if (decision === 'REJECT' || remarks) { const bad = remarksError(remarks); if (bad && (decision === 'REJECT' || remarks.length > 500)) return { ok: false, error: decision === 'REJECT' ? 'Please give a reason for rejecting (at least 3 characters).' : bad }; }
  try {
    return await sequelize.transaction(async (t) => {
      const req = await lockRequest(requestId, t);
      if (req.status !== 'PENDING_HOD') throw new UserError(`This request is no longer waiting for HOD approval (${STATUS_TEXT[req.status] ?? req.status}).`);
      const isPool = !!(await RequestApprover.findOne({ where: { requestId, empNo: actor.empNo }, transaction: t }));
      let onBehalf = false;
      if (!isPool || actor.empNo === req.requesterEmpNo) {
        if (!actor.isAdmin) throw new UserError('Only the HOD selected for this request can approve or reject it.');
        if (await activeApproverCount(requestId, t)) throw new UserError('The selected approver is still active. The admin can act on a HOD stage only when that approver is no longer available.');
        const bad = remarksError(remarks);
        if (bad) throw new UserError('Remarks are required when acting on behalf of an approver.');
        onBehalf = true;
      }
      const requester = await EmployeeMaster.findByPk(req.requesterEmpNo, { transaction: t });
      if (decision === 'APPROVE' && (!requester || !isActiveEmployee(requester))) throw new UserError('The requester is no longer an active employee. Cancel the request instead.');
      const from = req.status;
      const to: RequestStatus = decision === 'APPROVE' ? 'PENDING_ADMIN' : 'REJECTED_HOD';
      await req.update({ status: to, hodEmpNo: onBehalf ? null : actor.empNo, hodActionAt: new Date(), closeReason: decision === 'REJECT' ? remarks : null, updatedAt: new Date() }, { transaction: t });
      const action: HistoryAction = onBehalf ? (decision === 'APPROVE' ? 'ADMIN_HOD_APPROVE' : 'ADMIN_HOD_REJECT') : decision === 'APPROVE' ? 'HOD_APPROVE' : 'HOD_REJECT';
      await history(t, requestId, action, from, to, actor.empNo, remarks || null);

      const who = await EmployeeMaster.findByPk(actor.empNo, { transaction: t });
      const by = `${who?.name ?? actor.empNo}${onBehalf ? ' (admin, on behalf of the HOD)' : ' (HOD)'}`;
      const c = await ctxOf(req, t);
      const extra = [{ label: decision === 'APPROVE' ? 'Approved by' : 'Rejected by', value: by }, ...(remarks ? [{ label: 'Remarks', value: remarks }] : [])];
      if (decision === 'APPROVE') {
        if (requester) await queueMail(t, requestId, 'HOD_APPROVED', await toMe(requester.empNo, t), content(c, 'Approved by HOD', 'Your request has been approved by the HOD', 'Your stationery request has been approved by the Head of Department and forwarded to the Stationery Admin for approval and issue.', extra, 'Track request', { tone: 'success', badge: 'Approved by HOD', progress: { stage: 3 } }));
        await queueMail(t, requestId, 'ADMIN_ACTION', await adminRecipients(t), content(c, 'Awaiting issue', 'Stationery request pending your approval and issue', 'The request below has been approved by the Head of Department. You are requested to kindly review it, and approve and issue the items.', extra, 'Open request', { tone: 'pending', badge: 'Approval required', progress: { stage: 3 } }));
      } else if (requester) {
        await queueMail(t, requestId, 'HOD_REJECTED', await toMe(requester.empNo, t), content(c, 'Rejected by HOD', 'Your request has been rejected by the HOD', 'Your stationery request has been rejected by the Head of Department. Please refer to the remarks below. The request is now closed.', extra, 'View request', { tone: 'danger', badge: 'Rejected' }));
      }
      return { ok: true as const };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/* ------------------------------------------------------------------ cancel */
export async function cancelRequest(actor: { empNo: number; isAdmin: boolean }, requestId: number, remarksIn: string): Promise<Outcome> {
  const remarks = clean(remarksIn);
  if (remarks.length > 500) return { ok: false, error: 'Remarks can be at most 500 characters.' };
  try {
    return await sequelize.transaction(async (t) => {
      const req = await lockRequest(requestId, t);
      const owner = req.requesterEmpNo === actor.empNo;
      if (!['PENDING_HOD', 'PENDING_ADMIN'].includes(req.status)) throw new UserError(`This request is already ${(STATUS_TEXT[req.status] ?? req.status).toLowerCase()} and cannot be cancelled.`);
      let byAdmin = false;
      if (owner) {
        if (req.status === 'PENDING_ADMIN' && req.isAutoApproved !== 1) throw new UserError('The HOD has already approved this request, so it can no longer be cancelled. Please contact the stationery admin.');
      } else {
        if (!actor.isAdmin) throw new UserError('Only the requester can cancel a request.');
        const requester = await EmployeeMaster.findByPk(req.requesterEmpNo, { transaction: t });
        const requesterGone = !requester || !isActiveEmployee(requester);
        const stuck = req.status === 'PENDING_HOD' && (await activeApproverCount(requestId, t)) === 0;
        if (!requesterGone && !stuck) throw new UserError('The admin can cancel a request only when the requester has left or the selected approver is not available.');
        const bad = remarksError(remarks);
        if (bad) throw new UserError('Remarks are required when cancelling on behalf of someone.');
        byAdmin = true;
      }
      const from = req.status;
      await req.update({ status: 'CANCELLED', closeReason: remarks || null, updatedAt: new Date() }, { transaction: t });
      await history(t, requestId, byAdmin ? 'ADMIN_CANCEL' : 'CANCEL', from, 'CANCELLED', actor.empNo, remarks || null);

      const who = await EmployeeMaster.findByPk(actor.empNo, { transaction: t });
      const c = await ctxOf(req, t);
      const extra = [{ label: 'Cancelled by', value: `${who?.name ?? actor.empNo}${byAdmin ? ' (admin)' : ''}` }, ...(remarks ? [{ label: 'Remarks', value: remarks }] : [])];
      await queueMail(t, requestId, 'CANCELLED', await toMe(req.requesterEmpNo, t), content(c, 'Request cancelled', 'Your request has been cancelled', 'Your stationery request has been cancelled and is now closed.', extra, 'View request', { tone: 'neutral', badge: 'Cancelled' }));
      if (from === 'PENDING_HOD') {
        const pool = (await approversOf(requestId, t)).filter((a) => a.active).map((a) => a.empNo);
        await queueMail(t, requestId, 'CANCELLED', await recipientsFor(pool, t), content(c, 'Request cancelled', 'A request pending your approval has been cancelled', 'The request below, which was pending your approval, has been cancelled by the requester. No further action is required from you.', extra, 'View request', { tone: 'neutral', badge: 'Cancelled' }));
      } else {
        await queueMail(t, requestId, 'CANCELLED', await adminRecipients(t), content(c, 'Request cancelled', 'A request pending with the Stationery Admin has been cancelled', 'The request below has been cancelled. No further action is required.', extra, 'View request', { tone: 'neutral', badge: 'Cancelled' }));
      }
      return { ok: true as const };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/* ------------------------------------------------------------------ admin: issue stock (FIFO by PO batch) or reject */
const MAX_LINE_QTY = 99_999;

/**
 * Admin approves and issues a request that has passed the HOD stage.
 * For every line the admin gives the quantity to issue (0 .. requested). Stock is taken from the oldest PO batch first;
 * each batch touched gets a STOCK_LEDGER row, so every issued unit can be traced to its PO. All-or-nothing in one transaction.
 */
export async function issueRequest(actor: { empNo: number; isAdmin: boolean }, requestId: number, input: { itemId: number; qty: number }[], remarksIn: string): Promise<Outcome<{ issued: number }>> {
  if (!actor.isAdmin) return { ok: false, error: 'Only the stationery admin can issue stock.' };
  const remarks = clean(remarksIn);
  if (remarks.length > 500) return { ok: false, error: 'Remarks can be at most 500 characters.' };
  if (!Array.isArray(input) || input.length < 1 || input.length > 30) return { ok: false, error: 'Invalid quantities.' };
  const want = new Map<number, number>();
  for (const l of input) {
    const itemId = intIn(l?.itemId, 1, 999_999_999); const qty = intIn(l?.qty, 0, MAX_LINE_QTY);
    if (!itemId || qty === null || want.has(itemId)) return { ok: false, error: 'Quantities must be whole numbers, 0 or more.' };
    want.set(itemId, qty);
  }
  try {
    return await sequelize.transaction(async (t) => {
      const req = await lockRequest(requestId, t);
      if (req.status !== 'PENDING_ADMIN') throw new UserError(`This request is not waiting for the admin (${STATUS_TEXT[req.status] ?? req.status}).`);
      if (req.requesterEmpNo === actor.empNo) throw new UserError('You cannot issue your own request. Another admin must do it.');
      const requester = await EmployeeMaster.findByPk(req.requesterEmpNo, { transaction: t });
      if (!requester || !isActiveEmployee(requester)) throw new UserError('The requester is no longer an active employee. Cancel or reject the request instead.');

      const lines = await StationeryRequestItem.findAll({ where: { requestId }, order: [['requestItemId', 'ASC']], transaction: t });
      if (lines.length !== want.size || lines.some((l) => !want.has(l.itemId))) throw new UserError('The quantities do not match the items of this request. Please reload the page.');
      let total = 0; let reduced = false;
      for (const l of lines) {
        const q = want.get(l.itemId)!;
        if (q > l.requestedQty) throw new UserError('You cannot issue more than was requested.');
        if (q < l.requestedQty) reduced = true;
        total += q;
      }
      if (total === 0) throw new UserError('Nothing to issue. Use Reject if the request cannot be met.');
      if (reduced && remarksError(remarks)) throw new UserError('Please explain in remarks why fewer items are being issued (at least 3 characters).');

      // Lock items in a fixed order (by id) so two admins issuing at once cannot deadlock.
      const itemIds = [...new Set(lines.filter((l) => want.get(l.itemId)! > 0).map((l) => l.itemId))].sort((a, b) => a - b);
      const items = await ItemMaster.findAll({ where: { itemId: { [Op.in]: itemIds } }, order: [['itemId', 'ASC']], transaction: t, lock: true });
      const im = new Map(items.map((i) => [i.itemId, i]));
      const from = new Map<number, string[]>();
      const lowCheck: { itemId: number; before: number }[] = [];
      const now = new Date();
      for (const id of itemIds) {
        const item = im.get(id); const qty = want.get(id)!;
        if (!item || item.isDeleted === 1) throw new UserError('One of the items has been removed from the stock list. Set its quantity to 0 or reject the request.');
        if (item.availableQty < qty) throw new UserError(`${item.itemCode} - ${item.itemName}: only ${item.availableQty} in stock, ${qty} asked.`);
        const batches = await ItemStockBatch.findAll({ where: { itemId: id, remainingQty: { [Op.gt]: 0 } }, order: [['receivedDate', 'ASC'], ['stockBatchId', 'ASC']], transaction: t, lock: true });
        if (batches.reduce((s, b) => s + b.remainingQty, 0) < qty) throw new UserError(`${item.itemCode}: the PO batches hold less stock than the item total. Please correct the stock first (Items > Adjust).`);
        lowCheck.push({ itemId: id, before: item.availableQty });
        let need = qty; let bal = item.availableQty; const pos: string[] = [];
        for (const b of batches) {
          if (need === 0) break;
          const take = Math.min(need, b.remainingQty);
          await b.update({ remainingQty: b.remainingQty - take }, { transaction: t });
          need -= take; bal -= take; pos.push(`${b.poNo} (${take})`);
          await StockLedger.create({
            itemId: id, stockBatchId: b.stockBatchId, poNo: b.poNo, txnType: 'ISSUE', qtyChange: -take, balanceQty: bal,
            requestId, uploadId: null, auditId: null, remarks: `Issued on ${req.requestNo}`, createdBy: actor.empNo,
          }, { transaction: t });
        }
        await item.update({ availableQty: bal, updatedBy: actor.empNo, updatedAt: now }, { transaction: t });
        from.set(id, pos);
      }
      for (const l of lines) await l.update({ approvedQty: want.get(l.itemId)! }, { transaction: t });
      await notifyLowStock(t, lowCheck);
      const prev = req.status;
      await req.update({ status: 'ISSUED', adminEmpNo: actor.empNo, adminActionAt: now, closeReason: null, updatedAt: now }, { transaction: t });
      await history(t, requestId, 'ADMIN_ISSUE', prev, 'ISSUED', actor.empNo, remarks || (reduced ? 'Partly issued' : null));

      const who = await EmployeeMaster.findByPk(actor.empNo, { transaction: t });
      const c = await ctxOf(req, t);
      const mc = content(c, 'Issued', reduced ? 'Your request has been issued in part' : 'Your request has been issued',
        reduced ? 'Your stationery request has been issued in part, as shown below. You are requested to kindly collect the items from the stationery store.' : 'Your stationery request has been approved and issued. You are requested to kindly collect the items from the stationery store.', [{ label: 'Issued by', value: who?.name ?? String(actor.empNo) }, ...(remarks ? [{ label: 'Remarks', value: remarks }] : [])], 'View request', { tone: 'success', badge: reduced ? 'Issued in part' : 'Issued', progress: { stage: 5, skipHod: !!req.isAutoApproved } });
      mc.table = { head: ['Item', 'Requested', 'Issued', 'Unit', 'From PO'], rows: c.lines.map((l) => [`${l.code} - ${l.name}`, String(l.qty), String(l.approved ?? 0), l.unit, (from.get(l.itemId) ?? []).join(', ') || '-']) };
      await queueMail(t, requestId, 'ISSUED', await toMe(req.requesterEmpNo, t), mc);
      if (req.hodEmpNo && req.hodEmpNo !== req.requesterEmpNo) {
        await queueMail(t, requestId, 'ISSUED', await recipientsFor([req.hodEmpNo], t), { ...mc, heading: 'A request approved by you has been issued', intro: 'The Stationery Admin has issued the request approved by you. This is for your information.' });
      }
      return { ok: true as const, issued: total };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/** Admin rejects a request that passed the HOD stage (for example the item cannot be supplied). */
export async function rejectAtAdmin(actor: { empNo: number; isAdmin: boolean }, requestId: number, reasonIn: string): Promise<Outcome> {
  if (!actor.isAdmin) return { ok: false, error: 'Only the stationery admin can reject here.' };
  const reason = clean(reasonIn);
  const bad = remarksError(reason);
  if (bad) return { ok: false, error: 'Please give a reason for rejecting (at least 3 characters).' };
  try {
    return await sequelize.transaction(async (t) => {
      const req = await lockRequest(requestId, t);
      if (req.status !== 'PENDING_ADMIN') throw new UserError(`This request is not waiting for the admin (${STATUS_TEXT[req.status] ?? req.status}).`);
      const now = new Date();
      await req.update({ status: 'REJECTED_ADMIN', adminEmpNo: actor.empNo, adminActionAt: now, closeReason: reason, updatedAt: now }, { transaction: t });
      await history(t, requestId, 'ADMIN_REJECT', 'PENDING_ADMIN', 'REJECTED_ADMIN', actor.empNo, reason);
      const who = await EmployeeMaster.findByPk(actor.empNo, { transaction: t });
      const c = await ctxOf(req, t);
      const extra = [{ label: 'Rejected by', value: `${who?.name ?? actor.empNo} (admin)` }, { label: 'Reason', value: reason }];
      await queueMail(t, requestId, 'ADMIN_REJECTED', await toMe(req.requesterEmpNo, t), content(c, 'Rejected by admin', 'Your request has been rejected by the Stationery Admin', 'Your stationery request has been rejected by the Stationery Admin. Please refer to the reason below. The request is now closed.', extra, 'View request', { tone: 'danger', badge: 'Rejected' }));
      if (req.hodEmpNo && req.hodEmpNo !== req.requesterEmpNo) {
        await queueMail(t, requestId, 'ADMIN_REJECTED', await recipientsFor([req.hodEmpNo], t), content(c, 'Rejected by admin', 'A request approved by you has been rejected by the Stationery Admin', 'The Stationery Admin has rejected the request approved by you. Please refer to the reason below. This is for your information.', extra, 'View request', { tone: 'danger', badge: 'Rejected' }));
      }
      return { ok: true as const };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/* ------------------------------------------------------------------ change the selected approver */
/** Hand a request that waits for HOD approval to another allowed approver. Used when the selected HOD left, or none was found. */
export async function reassignApprover(actor: { empNo: number; isAdmin: boolean }, requestId: number, newEmpNo: number): Promise<Outcome> {
  const pick = intIn(newEmpNo, 1, 999_999_999);
  if (!pick) return { ok: false, error: 'Select an approver.' };
  try {
    return await sequelize.transaction(async (t) => {
      const req = await lockRequest(requestId, t);
      if (req.status !== 'PENDING_HOD') throw new UserError('Only requests waiting for HOD approval have an approver.');
      const owner = req.requesterEmpNo === actor.empNo;
      if (!owner && !actor.isAdmin) throw new UserError('Only the requester or the admin can change the approver.');
      const current = await approversOf(requestId, t);
      if (current.some((a) => a.active)) throw new UserError('The selected approver is still active, so the approver cannot be changed.');
      const requester = await EmployeeMaster.findByPk(req.requesterEmpNo, { transaction: t });
      if (!requester || !isActiveEmployee(requester)) throw new UserError('The requester is no longer an active employee. Cancel the request instead.');
      const chosen = (await resolveApprovers(requester, t)).find((p) => p.empNo === pick);
      if (!chosen) throw new UserError('That person is not allowed to approve this request.');
      await RequestApprover.destroy({ where: { requestId }, transaction: t });
      await RequestApprover.create({ requestId, empNo: chosen.empNo, source: chosen.source }, { transaction: t });
      const who = await EmployeeMaster.findByPk(chosen.empNo, { transaction: t });
      await history(t, requestId, 'APPROVER_ADDED', req.status, req.status, actor.empNo, `Approver changed to ${who?.name ?? chosen.empNo}`);
      await req.update({ updatedAt: new Date() }, { transaction: t });
      const c = await ctxOf(req, t);
      await queueMail(t, requestId, 'APPROVAL_NEEDED', await recipientsFor([chosen.empNo], t), content(c, 'Approval required', 'Stationery request pending your approval',
        'The request below has been assigned to you for approval. You are requested to kindly review it and approve or reject it at the earliest.', [], 'Review request', { tone: 'pending', badge: 'Approval required', progress: { stage: 2 } }));
      await queueMail(t, requestId, 'APPROVER_CHANGED', await toMe(req.requesterEmpNo, t), content(c, 'Approver changed', 'The approver of your request has been changed',
        `The approver for your stationery request has been changed. Your request is now pending approval from ${who?.name ?? 'the new approver'}.`, [], 'Track request', { tone: 'info', badge: 'Approver changed', progress: { stage: 2 } }));
      return { ok: true as const };
    });
  } catch (e) { const r = userError(e); if (r && !r.ok) return r; throw e; }
}

/** Allowed approvers for a request's requester, for the "change approver" dialog. */
export async function poolFor(requesterEmpNo: number) {
  const requester = await EmployeeMaster.findByPk(requesterEmpNo);
  if (!requester || !isActiveEmployee(requester)) return [];
  return describePool(await resolveApprovers(requester));
}

/* ------------------------------------------------------------------ reads */
/** Stock quantities are confidential: `showStock` (admins only) decides whether the lines carry them. */
export async function getRequestView(requestId: number, showStock = false) {
  const req = await StationeryRequest.findByPk(requestId);
  if (!req) return null;
  const [requester, lines, hist, approvers, ledger] = await Promise.all([
    EmployeeMaster.findByPk(req.requesterEmpNo), loadLines(requestId),
    RequestHistory.findAll({ where: { requestId }, order: [['historyId', 'ASC']] }), approversOf(requestId),
    StockLedger.findAll({ where: { requestId, txnType: 'ISSUE' }, order: [['ledgerId', 'ASC']] }),
  ]);
  const empNos = [...new Set([...hist.map((h) => h.actionBy), ...(req.hodEmpNo ? [req.hodEmpNo] : [])])];
  const emps = empNos.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: empNos } }, attributes: ['empNo', 'name'] }) : [];
  const nm = new Map(emps.map((e) => [e.empNo, e.name ?? String(e.empNo)]));
  const requesterActive = !!requester && isActiveEmployee(requester);
  const activeApprovers = approvers.filter((a) => a.active).length;
  return {
    req: {
      id: req.requestId, no: req.requestNo, status: req.status as string, purpose: req.purpose ?? '', auto: req.isAutoApproved === 1, closeReason: req.closeReason ?? '',
      createdAt: req.createdAt ? new Date(req.createdAt).toISOString() : null, hodEmpNo: req.hodEmpNo, requesterEmpNo: req.requesterEmpNo,
      requester: { name: requester?.name ?? String(req.requesterEmpNo), desig: requester?.desig ?? '', dept: requester?.dept ?? '', grade: requester?.grade ?? '', active: requesterActive },
    },
    lines: showStock ? lines : lines.map((l) => ({ ...l, available: 0 })),
    issued: ledger.map((l) => ({ itemId: l.itemId, po: l.poNo ?? '', qty: -l.qtyChange })),
    history: hist.map((h) => ({ id: h.historyId, action: h.action as string, from: h.fromStatus, to: h.toStatus, by: nm.get(h.actionBy) ?? String(h.actionBy), remarks: h.remarks ?? '', at: h.actionAt ? new Date(h.actionAt).toISOString() : null })),
    approvers: approvers.map((a) => ({ empNo: a.empNo, name: a.name, grade: a.grade ?? '', source: a.source as string, active: a.active })),
    stuck: req.status === 'PENDING_HOD' && activeApprovers === 0,
    requesterGone: !requesterActive,
  };
}
export type RequestView = NonNullable<Awaited<ReturnType<typeof getRequestView>>>;

export const LIST_CAP = 5000;
export const PAGE_SIZE = 15;
export type Scope = 'mine' | 'approvals' | 'decided' | 'admin';
export type ListParams = { scope: Scope; empNo: number; status: string; q: string; attention: boolean; page: number };
const STATUSES = ['PENDING_HOD', 'PENDING_ADMIN', 'ISSUED', 'REJECTED_HOD', 'REJECTED_ADMIN', 'CANCELLED'];

/** Why a pending request needs the admin: requester left, or nobody can approve. */
export async function attentionFor(reqs: StationeryRequest[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  const open = reqs.filter((r) => r.status === 'PENDING_HOD' || r.status === 'PENDING_ADMIN');
  if (!open.length) return out;
  const reqEmps = await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: [...new Set(open.map((r) => r.requesterEmpNo))] } } });
  const gone = new Set(reqEmps.filter((e) => !isActiveEmployee(e)).map((e) => e.empNo));
  const hod = open.filter((r) => r.status === 'PENDING_HOD');
  const activeCount = new Map<number, number>();
  if (hod.length) {
    const rows = await RequestApprover.findAll({ where: { requestId: { [Op.in]: hod.map((r) => r.requestId) } } });
    const emps = rows.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: [...new Set(rows.map((r) => r.empNo))] } } }) : [];
    const ok = new Set(emps.filter(isActiveEmployee).map((e) => e.empNo));
    for (const r of rows) if (ok.has(r.empNo)) activeCount.set(r.requestId, (activeCount.get(r.requestId) ?? 0) + 1);
  }
  for (const r of open) {
    if (gone.has(r.requesterEmpNo)) out.set(r.requestId, 'Requester is no longer active');
    else if (r.status === 'PENDING_HOD' && !(activeCount.get(r.requestId) ?? 0)) out.set(r.requestId, 'No active approver');
  }
  return out;
}

export async function listRequests(p: ListParams) {
  const parts: unknown[] = [];
  if (p.scope === 'mine') parts.push({ requesterEmpNo: p.empNo });
  if (p.scope === 'approvals') {
    parts.push({ status: 'PENDING_HOD' });
    parts.push(Sequelize.literal(`"REQUEST_ID" IN (SELECT "REQUEST_ID" FROM "REQUEST_APPROVER" WHERE "EMPNO" = ${Number(p.empNo)})`));
  }
  if (p.scope === 'decided') parts.push({ hodEmpNo: p.empNo });
  if (STATUSES.includes(p.status) && p.scope !== 'approvals') parts.push({ status: p.status });
  if (p.q) parts.push(ci('REQUEST_NO', p.q));
  if (p.scope === 'admin' && p.attention) {
    const open = await StationeryRequest.findAll({ where: { status: { [Op.in]: ['PENDING_HOD', 'PENDING_ADMIN'] } }, limit: 2000 });
    const ids = [...(await attentionFor(open)).keys()];
    parts.push(ids.length ? { requestId: { [Op.in]: ids } } : { requestId: -1 });
  }
  const where = (parts.length ? { [Op.and]: parts } : {}) as never;
  const total = await StationeryRequest.count({ where });
  // The grid sorts and filters in the browser, so it gets all rows up to a cap (newest first).
  const rows = await StationeryRequest.findAll({ where, order: [['requestId', 'DESC']], limit: LIST_CAP });
  const ids = rows.map((r) => r.requestId);
  const apprs = ids.length ? await RequestApprover.findAll({ where: { requestId: { [Op.in]: ids } } }) : [];
  const apprEmps = apprs.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: [...new Set(apprs.map((a) => a.empNo))] } }, attributes: ['empNo', 'name'] }) : [];
  const apprName = new Map<number, string>(); const an = new Map(apprEmps.map((e) => [e.empNo, e.name ?? String(e.empNo)]));
  apprs.forEach((a) => apprName.set(a.requestId, [apprName.get(a.requestId), an.get(a.empNo) ?? String(a.empNo)].filter(Boolean).join(', ')));
  const [lines, emps, attention] = await Promise.all([
    ids.length ? StationeryRequestItem.findAll({ where: { requestId: { [Op.in]: ids } }, attributes: ['requestId'] }) : [],
    rows.length ? EmployeeMaster.findAll({ where: { empNo: { [Op.in]: [...new Set(rows.map((r) => r.requesterEmpNo))] } }, attributes: ['empNo', 'name', 'dept'] }) : [],
    p.scope === 'admin' ? attentionFor(rows) : Promise.resolve(new Map<number, string>()),
  ]);
  const cnt = new Map<number, number>(); lines.forEach((l) => cnt.set(l.requestId, (cnt.get(l.requestId) ?? 0) + 1));
  const nm = new Map(emps.map((e) => [e.empNo, `${e.name ?? e.empNo}`]));
  const dm = new Map(emps.map((e) => [e.empNo, e.dept ?? '']));
  return {
    total,
    capped: total > rows.length,
    rows: rows.map((r) => ({
      dept: dm.get(r.requesterEmpNo) ?? '', approver: apprName.get(r.requestId) ?? '', updated: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      id: r.requestId, no: r.requestNo, status: r.status as string, requester: nm.get(r.requesterEmpNo) ?? String(r.requesterEmpNo), items: cnt.get(r.requestId) ?? 0,
      at: r.createdAt ? new Date(r.createdAt).toISOString() : null, auto: r.isAutoApproved === 1, attention: attention.get(r.requestId) ?? '',
    })),
  };
}
