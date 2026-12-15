'use server';
import { after } from 'next/server';
import { requireUser } from '@/lib/auth';
import { flushOutbox } from '@/lib/mail';
import { fail } from '@/lib/fail';
import type { Result } from '@/lib/result';
import { rateLimit } from '@/lib/ratelimit';
import { addStock, adjustBatch, createItem, deleteItem, suggestNextCode, updateItem } from '@/lib/items';

/** Every action re-checks the ADMIN role on the server. Never trust that a button was hidden in the browser. */
async function admin() {
  const u = await requireUser('ADMIN');
  rateLimit(`write:${u.empNo}`);
  after(() => flushOutbox().then(() => undefined, () => undefined)); // send the admin e-mails queued by this action
  return u;
}
const id = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };

export async function createItemAction(fd: FormData): Promise<Result> {
  try { const u = await admin(); return await createItem(u.empNo, fd); } catch (e) { return fail(e); }
}
export async function updateItemAction(itemId: number, fd: FormData): Promise<Result> {
  try { const u = await admin(); const i = id(itemId); return i ? await updateItem(u.empNo, i, fd) : { ok: false, error: 'Invalid item.' }; } catch (e) { return fail(e); }
}
export async function deleteItemAction(itemId: number, remarks: string): Promise<Result> {
  try { const u = await admin(); const i = id(itemId); return i ? await deleteItem(u.empNo, i, String(remarks ?? '')) : { ok: false, error: 'Invalid item.' }; } catch (e) { return fail(e); }
}
export async function addStockAction(itemId: number, fd: FormData): Promise<Result> {
  try { const u = await admin(); const i = id(itemId); return i ? await addStock(u.empNo, i, fd) : { ok: false, error: 'Invalid item.' }; } catch (e) { return fail(e); }
}
export async function adjustBatchAction(batchId: number, fd: FormData): Promise<Result> {
  try { const u = await admin(); const i = id(batchId); return i ? await adjustBatch(u.empNo, i, fd) : { ok: false, error: 'Invalid batch.' }; } catch (e) { return fail(e); }
}
export async function nextCodeAction(categoryId: number | null): Promise<string> {
  await requireUser('ADMIN');
  return suggestNextCode(categoryId && Number.isSafeInteger(categoryId) && categoryId > 0 ? categoryId : null);
}
