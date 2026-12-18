import { Op, type Transaction } from 'sequelize';
import { adminRecipients, queueMail, recipientsFor, type MailContent } from './mail';
import { EmployeeMaster, ItemMaster, StationeryRequest, UnitMaster } from '@/models';
import type { AuditAction } from '@/models/item';

/**
 * Module 8: e-mails for the stock side of the portal. Every call writes to the e-mail outbox inside the
 * caller's transaction, so an action and its e-mails succeed or fail together.
 */
const ACTION_TEXT: Record<string, string> = {
  ITEM_ADD: 'Item added', ITEM_UPDATE: 'Item updated', ITEM_DELETE: 'Item deleted', STOCK_ADD: 'Stock added', STOCK_ADJUST: 'Stock adjusted',
};

/** Tell every admin that an admin changed the item list or the stock. */
export async function notifyItemChange(t: Transaction, a: { itemId: number; action: AuditAction; poNo?: string | null; remarks: string; by: number; newValues?: unknown }) {
  if (a.action === 'BULK_UPLOAD') return; // one summary mail per upload instead (notifyBulkUpload)
  const [item, actor, to] = await Promise.all([ItemMaster.findByPk(a.itemId, { transaction: t }), EmployeeMaster.findByPk(a.by, { transaction: t }), adminRecipients(t)]);
  if (!item || !to.length) return;
  const unit = item.unitId ? (await UnitMaster.findByPk(item.unitId, { transaction: t }))?.unitCode ?? '' : '';
  const label = ACTION_TEXT[a.action] ?? a.action;
  const nv = (a.newValues ?? {}) as Record<string, unknown>;
  const lines = [
    { label: 'Item', value: `${item.itemCode} - ${item.itemName}` },
    { label: 'Done by', value: `${actor?.name ?? a.by} (${a.by})` },
    ...(a.poNo ? [{ label: 'PO no.', value: a.poNo }] : []),
    ...(nv.qty !== undefined ? [{ label: 'Quantity', value: `${nv.qty} ${unit}`.trim() }] : []),
    ...(nv.balance !== undefined ? [{ label: 'Stock now', value: `${nv.balance} ${unit}`.trim() }] : []),
    { label: 'Remarks', value: a.remarks },
  ];
  const c: MailContent = { subject: `[Stationery] ${label} - ${item.itemCode}`, heading: label, intro: 'A change has been made to the stationery stock list. The details are given below for your information.', tone: 'info', badge: 'Stock update', lines, linkPath: `/admin/items/${item.itemId}`, linkText: 'Open item' };
  await queueMail(t, null, a.action, to, c);
}

/** One summary mail to every admin after a bulk upload is imported. */
export async function notifyBulkUpload(t: Transaction, by: number, a: { rows: number; newItems: number; remarks: string }) {
  const [actor, to] = await Promise.all([EmployeeMaster.findByPk(by, { transaction: t }), adminRecipients(t)]);
  if (!to.length) return;
  await queueMail(t, null, 'BULK_UPLOAD', to, {
    subject: '[Stationery] Bulk upload imported', heading: 'Bulk upload imported', intro: 'An Excel upload has been imported into the stationery stock list. The details are given below for your information.', tone: 'info', badge: 'Bulk upload',
    lines: [{ label: 'Done by', value: `${actor?.name ?? by} (${by})` }, { label: 'Rows imported', value: String(a.rows) }, { label: 'New items', value: String(a.newItems) }, { label: 'Remarks', value: a.remarks }],
    linkPath: '/admin/items', linkText: 'Open items',
  });
}

/**
 * Alert the admins when an item has just fallen to or below its reorder level.
 * `before` is the stock before the change; only a crossing (above -> at or below) raises an alert, so nobody is mailed on every issue.
 */
export async function notifyLowStock(t: Transaction, changes: { itemId: number; before: number }[]) {
  if (!changes.length) return;
  const items = await ItemMaster.findAll({ where: { itemId: { [Op.in]: changes.map((c) => c.itemId) } }, transaction: t });
  const before = new Map(changes.map((c) => [c.itemId, c.before]));
  const low = items.filter((i) => i.isActive === 1 && i.isDeleted === 0 && i.availableQty <= i.reorderLevel && (before.get(i.itemId) ?? 0) > i.reorderLevel);
  if (!low.length) return;
  const to = await adminRecipients(t);
  if (!to.length) return;
  const units = new Map((await UnitMaster.findAll({ transaction: t })).map((u) => [u.unitId, u.unitCode]));
  await queueMail(t, null, 'LOW_STOCK', to, {
    subject: `[Stationery] Low stock: ${low.map((i) => i.itemCode).slice(0, 3).join(', ')}${low.length > 3 ? ' ...' : ''}`,
    heading: 'Low stock alert', intro: 'The items listed below have reached or fallen below their reorder level. You are requested to kindly arrange fresh stock.', tone: 'pending', badge: 'Low stock',
    table: { head: ['Item', 'In stock', 'Reorder level'], rows: low.map((i) => [`${i.itemCode} - ${i.itemName}`, `${i.availableQty} ${units.get(i.unitId) ?? ''}`.trim(), String(i.reorderLevel)]) },
    linkPath: '/admin/items?status=low', linkText: 'Open low-stock items',
  });
}

/** Used by reminders: who to tell about requests that have waited too long. */
export { recipientsFor, StationeryRequest };
