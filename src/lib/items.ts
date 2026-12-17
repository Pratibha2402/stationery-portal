import { Op, Sequelize, type Transaction } from 'sequelize';
import { checkUpload, LIMITS, removeUploads, saveUpload, type CheckedFile } from './files';
import { ci } from './search';
import { notifyItemChange, notifyLowStock } from './notify';
import type { Result } from './result';
import {
  ItemAttachment, ItemAudit, ItemCategory, ItemMaster, ItemStockBatch, StationeryRequest, StationeryRequestItem,
  StockLedger, UnitMaster, sequelize,
} from '@/models';
import type { AuditAction } from '@/models/item';

/* ------------------------------------------------------------------ validation helpers */
const clean = (v: unknown) => String(v ?? '').trim();
const intIn = (v: unknown, min: number, max: number): number | null => {
  const s = clean(v);
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
};
export const CODE_RE = /^[A-Z0-9][A-Z0-9._\-\/]{1,29}$/;
export const PO_RE = /^[A-Za-z0-9][A-Za-z0-9 ._\-\/]{0,49}$/;
export const todayIST = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export function remarksError(r: string): string | null {
  if (r.length < 3) return 'Remarks are required (at least 3 characters).';
  if (r.length > 500) return 'Remarks can be at most 500 characters.';
  return null;
}
export function dateError(d: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return 'Enter a valid received date.';
  if (d > todayIST()) return 'Received date cannot be in the future.';
  if (d < '2000-01-01') return 'Received date is too old.';
  return null;
}

/** Reads the uploaded files from a form, validating each. Returns an error string or the checked files. */
export async function readFiles(fd: FormData): Promise<{ docs: CheckedFile[]; image: CheckedFile | null } | string> {
  const docFiles = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (docFiles.length > LIMITS.maxDocs) return `You can attach at most ${LIMITS.maxDocs} files at a time.`;
  const docs: CheckedFile[] = [];
  for (const f of docFiles) {
    const c = await checkUpload(f, 'document');
    if (typeof c === 'string') return c;
    docs.push(c);
  }
  const img = fd.get('image');
  let image: CheckedFile | null = null;
  if (img instanceof File && img.size > 0) {
    const c = await checkUpload(img, 'image');
    if (typeof c === 'string') return c;
    image = c;
  }
  return { docs, image };
}

/* ------------------------------------------------------------------ code suggestion */
export async function suggestNextCode(categoryId: number | null): Promise<string> {
  let prefix = 'ITM';
  if (categoryId) {
    const cat = await ItemCategory.findByPk(categoryId);
    if (cat?.codePrefix) prefix = cat.codePrefix;
  }
  const rows = await ItemMaster.findAll({ attributes: ['itemCode'], where: ci('ITEM_CODE', `${prefix}-`) }); // includes deleted items: codes are never reused
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  for (const r of rows) { const m = re.exec(r.itemCode); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

/* ------------------------------------------------------------------ shared write plumbing */
type Saved = { docs: { f: CheckedFile; stored: string }[]; image: string | null };

/**
 * Files are written first, the database transaction second. If the transaction fails, the files are removed,
 * so a failed save never leaves orphan files behind. All writes of one action are atomic.
 */
async function withUploads(
  docs: CheckedFile[], image: CheckedFile | null,
  work: (saved: Saved, t: Transaction) => Promise<void>,
  afterCommit?: () => Promise<void>,
): Promise<void> {
  const written: { name: string; kind: 'image' | 'document' }[] = [];
  try {
    const saved: Saved = { docs: [], image: null };
    for (const f of docs) { const stored = await saveUpload(f, 'document'); written.push({ name: stored, kind: 'document' }); saved.docs.push({ f, stored }); }
    if (image) { saved.image = await saveUpload(image, 'image'); written.push({ name: saved.image, kind: 'image' }); }
    await sequelize.transaction(async (t) => { await work(saved, t); });
  } catch (e) {
    await removeUploads(written);
    throw e;
  }
  if (afterCommit) await afterCommit().catch((e) => console.error('post-commit cleanup failed', e));
}

export async function audit(t: Transaction, a: { itemId: number; action: AuditAction; poNo?: string | null; remarks: string; oldValues?: unknown; newValues?: unknown; by: number; uploadId?: number | null }) {
  const row = await ItemAudit.create({
    itemId: a.itemId, action: a.action, poNo: a.poNo ?? null, remarks: a.remarks,
    oldValues: a.oldValues === undefined ? null : JSON.stringify(a.oldValues),
    newValues: a.newValues === undefined ? null : JSON.stringify(a.newValues),
    uploadId: a.uploadId ?? null, actionBy: a.by,
  }, { transaction: t });
  await notifyItemChange(t, a); // e-mail the admins (skipped for BULK_UPLOAD, which sends one summary)
  return row;
}

async function attach(t: Transaction, saved: Saved, auditId: number, itemId: number, stockBatchId: number | null, by: number) {
  for (const { f, stored } of saved.docs) {
    await ItemAttachment.create({
      auditId, itemId, stockBatchId, uploadId: null, fileName: f.originalName, storedName: stored, mimeType: f.mime, fileSize: f.size, uploadedBy: by,
    }, { transaction: t });
  }
}

export async function lockItem(id: number, t: Transaction) {
  const item = await ItemMaster.findByPk(id, { transaction: t, lock: true });
  if (!item || item.isDeleted === 1) throw new UserError('Item not found.');
  return item;
}
export class UserError extends Error {}
export const userError = (e: unknown): Result | null => (e instanceof UserError ? { ok: false, error: e.message } : null);

/* ------------------------------------------------------------------ create / update / delete item */
export async function createItem(by: number, fd: FormData): Promise<Result> {
  const itemCode = clean(fd.get('itemCode')).toUpperCase();
  const itemName = clean(fd.get('itemName'));
  const description = clean(fd.get('description'));
  const categoryId = fd.get('categoryId') ? intIn(fd.get('categoryId'), 1, 999999999) : null;
  const unitId = intIn(fd.get('unitId'), 1, 999999999);
  const reorderLevel = intIn(fd.get('reorderLevel') || '0', 0, 9_999_999);
  const openingQty = intIn(fd.get('openingQty') || '0', 0, 9_999_999);
  const poNo = clean(fd.get('poNo'));
  const receivedDate = clean(fd.get('receivedDate')) || todayIST();
  const remarks = clean(fd.get('remarks'));

  if (!CODE_RE.test(itemCode)) return { ok: false, error: 'Item code: 2 to 30 capital letters, digits or . _ - / (for example PEN-0001).' };
  if (!itemName || itemName.length > 150) return { ok: false, error: 'Item name is required (up to 150 characters).' };
  if (description.length > 500) return { ok: false, error: 'Description can be at most 500 characters.' };
  if (!unitId) return { ok: false, error: 'Select a unit.' };
  if (fd.get('categoryId') && !categoryId) return { ok: false, error: 'Invalid category.' };
  if (reorderLevel === null) return { ok: false, error: 'Reorder level must be a whole number (0 or more).' };
  if (openingQty === null) return { ok: false, error: 'Opening quantity must be a whole number (0 or more).' };
  if (openingQty > 0) {
    if (!PO_RE.test(poNo)) return { ok: false, error: 'PO number is required when an opening quantity is entered.' };
    const bad = dateError(receivedDate);
    if (bad) return { ok: false, error: bad };
  }
  const badR = remarksError(remarks);
  if (badR) return { ok: false, error: badR };

  const files = await readFiles(fd);
  if (typeof files === 'string') return { ok: false, error: files };

  const [unit, cat, existing] = await Promise.all([
    UnitMaster.findByPk(unitId), categoryId ? ItemCategory.findByPk(categoryId) : null, ItemMaster.findOne({ where: { itemCode } }),
  ]);
  if (!unit || unit.isActive !== 1) return { ok: false, error: 'Select an active unit.' };
  if (categoryId && (!cat || cat.isActive !== 1)) return { ok: false, error: 'Select an active category.' };
  if (existing) return { ok: false, error: `Item code ${itemCode} already exists.` };

  await withUploads(files.docs, files.image, async (saved, t) => {
    const item = await ItemMaster.create({
      itemCode, itemName, description: description || null, categoryId, unitId, availableQty: openingQty, reorderLevel,
      imagePath: saved.image, createdBy: by,
    }, { transaction: t });
    const a = await audit(t, {
      itemId: item.itemId, action: 'ITEM_ADD', poNo: openingQty > 0 ? poNo : null, remarks, by,
      newValues: { itemName, description, category: cat?.categoryName ?? '', unit: unit.unitCode, reorderLevel, ...(openingQty ? { openingQty } : {}), ...(saved.image ? { image: 'added' } : {}) },
    });
    let batchId: number | null = null;
    if (openingQty > 0) {
      const b = await ItemStockBatch.create({
        itemId: item.itemId, poNo, receivedQty: openingQty, remainingQty: openingQty, receivedDate, source: 'MANUAL', uploadId: null, remarks, createdBy: by,
      }, { transaction: t });
      batchId = b.stockBatchId;
      await StockLedger.create({
        itemId: item.itemId, stockBatchId: batchId, poNo, txnType: 'ADD', qtyChange: openingQty, balanceQty: openingQty,
        requestId: null, uploadId: null, auditId: a.auditId, remarks, createdBy: by,
      }, { transaction: t });
    }
    await attach(t, saved, a.auditId, item.itemId, batchId, by);
  });
  return { ok: true };
}

export async function updateItem(by: number, itemId: number, fd: FormData): Promise<Result> {
  const itemName = clean(fd.get('itemName'));
  const description = clean(fd.get('description'));
  const categoryId = fd.get('categoryId') ? intIn(fd.get('categoryId'), 1, 999999999) : null;
  const unitId = intIn(fd.get('unitId'), 1, 999999999);
  const reorderLevel = intIn(fd.get('reorderLevel') || '0', 0, 9_999_999);
  const isActive = clean(fd.get('isActive')) === '0' ? 0 : 1;
  const remarks = clean(fd.get('remarks'));

  if (!itemName || itemName.length > 150) return { ok: false, error: 'Item name is required (up to 150 characters).' };
  if (description.length > 500) return { ok: false, error: 'Description can be at most 500 characters.' };
  if (!unitId) return { ok: false, error: 'Select a unit.' };
  if (fd.get('categoryId') && !categoryId) return { ok: false, error: 'Invalid category.' };
  if (reorderLevel === null) return { ok: false, error: 'Reorder level must be a whole number (0 or more).' };
  const badR = remarksError(remarks);
  if (badR) return { ok: false, error: badR };
  const files = await readFiles(fd);
  if (typeof files === 'string') return { ok: false, error: files };

  let oldImage: string | null = null;
  try {
    await withUploads(files.docs, files.image, async (saved, t) => {
      const item = await lockItem(itemId, t);
      const oldV = { itemName: item.itemName, description: item.description ?? '', categoryId: item.categoryId, unitId: item.unitId, reorderLevel: item.reorderLevel, isActive: item.isActive };
      const newV = { itemName, description, categoryId, unitId, reorderLevel, isActive };
      const changed = (Object.keys(newV) as (keyof typeof newV)[]).filter((k) => newV[k] !== oldV[k]);
      if (!changed.length && !saved.image && !saved.docs.length) throw new UserError('Nothing was changed.');

      if (changed.includes('unitId')) {
        if (await ItemStockBatch.count({ where: { itemId }, transaction: t })) throw new UserError('The unit cannot be changed once stock has been received for this item.');
        const u = await UnitMaster.findByPk(unitId, { transaction: t });
        if (!u || u.isActive !== 1) throw new UserError('Select an active unit.');
      }
      if (changed.includes('categoryId') && categoryId) {
        const c = await ItemCategory.findByPk(categoryId, { transaction: t });
        if (!c || c.isActive !== 1) throw new UserError('Select an active category.');
      }
      oldImage = saved.image ? item.imagePath : null;
      await item.update({
        itemName, description: description || null, categoryId, unitId, reorderLevel, isActive,
        ...(saved.image ? { imagePath: saved.image } : {}), updatedBy: by, updatedAt: new Date(),
      }, { transaction: t });

      const o: Record<string, unknown> = {}; const n: Record<string, unknown> = {};
      for (const k of changed) { o[k] = oldV[k]; n[k] = newV[k]; }
      // store readable names in the history, not numeric ids
      if (changed.includes('categoryId')) {
        const ids = [oldV.categoryId, categoryId].filter((x): x is number => !!x);
        const cs = ids.length ? await ItemCategory.findAll({ where: { categoryId: { [Op.in]: ids } }, transaction: t }) : [];
        const nm = (id: number | null) => cs.find((c) => c.categoryId === id)?.categoryName ?? '';
        o.category = nm(oldV.categoryId); n.category = nm(categoryId); delete o.categoryId; delete n.categoryId;
      }
      if (changed.includes('unitId')) {
        const us = await UnitMaster.findAll({ where: { unitId: { [Op.in]: [oldV.unitId, unitId] } }, transaction: t });
        const nm = (id: number) => us.find((u) => u.unitId === id)?.unitCode ?? '';
        o.unit = nm(oldV.unitId); n.unit = nm(unitId); delete o.unitId; delete n.unitId;
      }
      if (saved.image) n.image = 'replaced';
      const a = await audit(t, { itemId, action: 'ITEM_UPDATE', remarks, oldValues: o, newValues: n, by });
      await attach(t, saved, a.auditId, itemId, null, by);
    }, async () => { if (oldImage) await removeUploads([{ name: oldImage, kind: 'image' }]); });
  } catch (e) { const r = userError(e); if (r) return r; throw e; }
  return { ok: true };
}

export async function deleteItem(by: number, itemId: number, remarks: string): Promise<Result> {
  remarks = clean(remarks);
  const badR = remarksError(remarks);
  if (badR) return { ok: false, error: badR };
  try {
    await sequelize.transaction(async (t) => {
      const item = await lockItem(itemId, t);
      const lines = await StationeryRequestItem.findAll({ where: { itemId }, attributes: ['requestId'], transaction: t });
      if (lines.length) {
        const pending = await StationeryRequest.count({
          where: { requestId: { [Op.in]: lines.map((l) => l.requestId) }, status: { [Op.in]: ['PENDING_HOD', 'PENDING_ADMIN'] } }, transaction: t,
        });
        if (pending) throw new UserError(`This item is on ${pending} pending request(s). Finish or reject those requests first.`);
      }
      await item.update({ isDeleted: 1, isActive: 0, updatedBy: by, updatedAt: new Date() }, { transaction: t });
      await audit(t, { itemId, action: 'ITEM_DELETE', remarks, by, oldValues: { itemCode: item.itemCode, itemName: item.itemName, availableQty: item.availableQty }, newValues: { isDeleted: 1 } });
    });
  } catch (e) { const r = userError(e); if (r) return r; throw e; }
  return { ok: true };
}

/* ------------------------------------------------------------------ stock (PO batches) */
export async function addStock(by: number, itemId: number, fd: FormData): Promise<Result> {
  const poNo = clean(fd.get('poNo'));
  const qty = intIn(fd.get('qty'), 1, 9_999_999);
  const receivedDate = clean(fd.get('receivedDate')) || todayIST();
  const remarks = clean(fd.get('remarks'));
  if (!PO_RE.test(poNo)) return { ok: false, error: 'PO number is required (letters, digits, space . _ - /).' };
  if (!qty) return { ok: false, error: 'Quantity must be a whole number between 1 and 9,999,999.' };
  const bad = dateError(receivedDate) ?? remarksError(remarks);
  if (bad) return { ok: false, error: bad };
  const files = await readFiles(fd);
  if (typeof files === 'string') return { ok: false, error: files };

  try {
    await withUploads(files.docs, null, async (saved, t) => {
      const item = await lockItem(itemId, t);
      const balance = item.availableQty + qty;
      if (balance > 2_000_000_000) throw new UserError('Resulting stock is too large.');
      const b = await ItemStockBatch.create({ itemId, poNo, receivedQty: qty, remainingQty: qty, receivedDate, source: 'MANUAL', uploadId: null, remarks, createdBy: by }, { transaction: t });
      await item.update({ availableQty: balance, updatedBy: by, updatedAt: new Date() }, { transaction: t });
      const a = await audit(t, { itemId, action: 'STOCK_ADD', poNo, remarks, by, newValues: { qty, receivedDate, balance } });
      await StockLedger.create({ itemId, stockBatchId: b.stockBatchId, poNo, txnType: 'ADD', qtyChange: qty, balanceQty: balance, requestId: null, uploadId: null, auditId: a.auditId, remarks, createdBy: by }, { transaction: t });
      await attach(t, saved, a.auditId, itemId, b.stockBatchId, by);
    });
  } catch (e) { const r = userError(e); if (r) return r; throw e; }
  return { ok: true };
}

/** Correct what is left in one PO batch (damage, loss, recount). Never above what was received. */
export async function adjustBatch(by: number, batchId: number, fd: FormData): Promise<Result> {
  const newRemaining = intIn(fd.get('newRemaining'), 0, 9_999_999);
  const remarks = clean(fd.get('remarks'));
  if (newRemaining === null) return { ok: false, error: 'Enter the correct remaining quantity (0 or more).' };
  const badR = remarksError(remarks);
  if (badR) return { ok: false, error: badR };
  const files = await readFiles(fd);
  if (typeof files === 'string') return { ok: false, error: files };

  try {
    await withUploads(files.docs, null, async (saved, t) => {
      const probe = await ItemStockBatch.findByPk(batchId, { transaction: t });
      if (!probe) throw new UserError('Stock batch not found.');
      const item = await lockItem(probe.itemId, t);            // lock the item first, then re-read the batch
      const batch = await ItemStockBatch.findByPk(batchId, { transaction: t, lock: true });
      if (!batch) throw new UserError('Stock batch not found.');
      if (newRemaining > batch.receivedQty) throw new UserError(`Remaining cannot exceed the quantity received (${batch.receivedQty}). To record extra stock, add a new PO batch.`);
      const before = batch.remainingQty;
      const diff = newRemaining - before;
      if (diff === 0) throw new UserError('Nothing was changed.');
      const balance = item.availableQty + diff;
      if (balance < 0) throw new UserError('Resulting stock cannot be negative.');
      await batch.update({ remainingQty: newRemaining }, { transaction: t });
      await item.update({ availableQty: balance, updatedBy: by, updatedAt: new Date() }, { transaction: t });
      const a = await audit(t, { itemId: item.itemId, action: 'STOCK_ADJUST', poNo: batch.poNo, remarks, by, oldValues: { remaining: before }, newValues: { remaining: newRemaining, balance } });
      await StockLedger.create({ itemId: item.itemId, stockBatchId: batchId, poNo: batch.poNo, txnType: 'ADJUST', qtyChange: diff, balanceQty: balance, requestId: null, uploadId: null, auditId: a.auditId, remarks, createdBy: by }, { transaction: t });
      await notifyLowStock(t, [{ itemId: item.itemId, before: balance - diff }]);
      await attach(t, saved, a.auditId, item.itemId, batchId, by);
    });
  } catch (e) { const r = userError(e); if (r) return r; throw e; }
  return { ok: true };
}

/* ------------------------------------------------------------------ reads */
export const PAGE_SIZE = 15;
export type ListParams = { q: string; categoryId: number | null; status: 'all' | 'active' | 'inactive' | 'out' | 'low'; page: number };

export async function listItems(p: ListParams) {
  const parts: unknown[] = [{ isDeleted: 0 }];
  if (p.q) parts.push({ [Op.or]: [ci('ITEM_CODE', p.q), ci('ITEM_NAME', p.q)] });
  if (p.categoryId) parts.push({ categoryId: p.categoryId });
  if (p.status === 'active') parts.push({ isActive: 1 });
  if (p.status === 'inactive') parts.push({ isActive: 0 });
  if (p.status === 'out') parts.push({ availableQty: 0 });
  if (p.status === 'low') parts.push(Sequelize.literal('"AVAILABLE_QTY" > 0 AND "AVAILABLE_QTY" <= "REORDER_LEVEL"'));
  const where = { [Op.and]: parts } as never;
  const total = await ItemMaster.count({ where });
  const rows = await ItemMaster.findAll({ where, order: [['itemCode', 'ASC']], limit: 5000 });
  const [units, cats] = await Promise.all([
    rows.length ? UnitMaster.findAll({ where: { unitId: { [Op.in]: [...new Set(rows.map((r) => r.unitId))] } } }) : Promise.resolve([]),
    rows.some((r) => r.categoryId) ? ItemCategory.findAll({ where: { categoryId: { [Op.in]: [...new Set(rows.map((r) => r.categoryId).filter((x): x is number => !!x))] } } }) : Promise.resolve([]),
  ]);
  const um = new Map(units.map((u) => [u.unitId, u.unitCode]));
  const cm = new Map(cats.map((c) => [c.categoryId, c.categoryName]));
  return {
    total,
    capped: total > rows.length,
    rows: rows.map((r) => ({
      updated: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      id: r.itemId, code: r.itemCode, name: r.itemName, category: r.categoryId ? cm.get(r.categoryId) ?? '' : '', unit: um.get(r.unitId) ?? '',
      qty: r.availableQty, reorder: r.reorderLevel, active: r.isActive === 1, hasImage: !!r.imagePath, v: r.updatedAt ? new Date(r.updatedAt).getTime() : 0,
    })),
  };
}

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

export async function getItemDetail(itemId: number) {
  const item = await ItemMaster.findByPk(itemId);
  if (!item || item.isDeleted === 1) return null;
  const [unit, cat, batches, audits] = await Promise.all([
    UnitMaster.findByPk(item.unitId),
    item.categoryId ? ItemCategory.findByPk(item.categoryId) : null,
    ItemStockBatch.findAll({ where: { itemId }, order: [['receivedDate', 'DESC'], ['stockBatchId', 'DESC']] }),
    ItemAudit.findAll({ where: { itemId }, order: [['actionAt', 'DESC'], ['auditId', 'DESC']], limit: 100 }),
  ]);
  const atts = audits.length ? await ItemAttachment.findAll({ where: { auditId: { [Op.in]: audits.map((a) => a.auditId) } } }) : [];
  return {
    item: {
      id: item.itemId, code: item.itemCode, name: item.itemName, description: item.description ?? '', categoryId: item.categoryId, categoryName: cat?.categoryName ?? '',
      unitId: item.unitId, unitLabel: unit ? `${unit.unitCode} - ${unit.unitName}` : '', unitCode: unit?.unitCode ?? '', qty: item.availableQty, reorder: item.reorderLevel,
      active: item.isActive === 1, hasImage: !!item.imagePath, v: item.updatedAt ? new Date(item.updatedAt).getTime() : 0,
    },
    batches: batches.map((b) => ({ id: b.stockBatchId, poNo: b.poNo, received: b.receivedQty, remaining: b.remainingQty, date: String(b.receivedDate ?? '').slice(0, 10), source: b.source, remarks: b.remarks ?? '' })),
    audits: audits.map((a) => ({
      id: a.auditId, uploadId: a.uploadId, action: a.action, poNo: a.poNo, remarks: a.remarks, oldValues: a.oldValues, newValues: a.newValues, by: a.actionBy, at: iso(a.actionAt),
      files: atts.filter((x) => x.auditId === a.auditId).map((x) => ({ id: x.attachmentId, name: x.fileName, size: x.fileSize })),
    })),
  };
}
