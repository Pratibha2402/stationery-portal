'use server';
import { after } from 'next/server';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { flushOutbox } from '@/lib/mail';
import { rateLimit } from '@/lib/ratelimit';
import { cancelRequest, createRequest, decide, issueRequest, reassignApprover, rejectAtAdmin, type Outcome } from '@/lib/requests';

const id = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
/** E-mails are written inside the action's transaction; this just tries to send them right after the response. */
const sendSoon = () => after(() => { flushOutbox().catch((e) => console.error('mail flush failed', e)); });
const wrap = async <T extends object>(fn: () => Promise<Outcome<T>>): Promise<Outcome<T>> => {
  try { const r = await fn(); if (r.ok) sendSoon(); return r; } catch (e) { return fail(e) as Outcome<T>; }
};

export async function createRequestAction(input: { lines: { itemId: number; qty: number }[]; purpose: string; approverEmpNo?: number | null }) {
  return wrap(async () => { const u = await requireUser(); rateLimit(`req:${u.empNo}`, 20); return createRequest(u, { lines: input?.lines ?? [], purpose: String(input?.purpose ?? ''), approverEmpNo: input?.approverEmpNo == null ? null : Number(input.approverEmpNo) }); });
}
export async function cancelRequestAction(requestId: number, remarks: string) {
  return wrap(async () => { const u = await requireUser(); rateLimit(`req:${u.empNo}`, 30); const i = id(requestId); return i ? cancelRequest(u, i, String(remarks ?? '')) : { ok: false as const, error: 'Invalid request.' }; });
}
export async function decideAction(requestId: number, decision: string, remarks: string) {
  return wrap(async () => {
    const u = await requireUser();
    if (!u.isHod && !u.isAdmin) return { ok: false as const, error: 'You are not an approver.' };
    rateLimit(`req:${u.empNo}`, 60);
    const i = id(requestId);
    if (!i || (decision !== 'APPROVE' && decision !== 'REJECT')) return { ok: false as const, error: 'Invalid request.' };
    return decide(u, i, decision, String(remarks ?? ''));
  });
}
export async function reassignApproverAction(requestId: number, approverEmpNo: number) {
  return wrap(async () => { const u = await requireUser(); rateLimit(`req:${u.empNo}`, 30); const i = id(requestId); return i ? reassignApprover(u, i, Number(approverEmpNo)) : { ok: false as const, error: 'Invalid request.' }; });
}
export async function issueRequestAction(requestId: number, lines: { itemId: number; qty: number }[], remarks: string) {
  return wrap(async () => {
    const u = await requireUser('ADMIN'); rateLimit(`issue:${u.empNo}`, 60); const i = id(requestId);
    if (!i || !Array.isArray(lines)) return { ok: false as const, error: 'Invalid request.' };
    return issueRequest(u, i, lines.map((l) => ({ itemId: Number(l?.itemId), qty: Number(l?.qty) })), String(remarks ?? ''));
  });
}
export async function adminRejectAction(requestId: number, reason: string) {
  return wrap(async () => { const u = await requireUser('ADMIN'); rateLimit(`issue:${u.empNo}`, 60); const i = id(requestId); return i ? rejectAtAdmin(u, i, String(reason ?? '')) : { ok: false as const, error: 'Invalid request.' }; });
}
