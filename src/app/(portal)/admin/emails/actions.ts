'use server';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { flushOutbox } from '@/lib/mail';
import { rateLimit } from '@/lib/ratelimit';
import type { Result } from '@/lib/result';
import { sendReminders } from '@/lib/reminders';
import { EmailOutbox } from '@/models';

export async function sendPendingNow(): Promise<Result & { sent?: number; failed?: number; note?: string }> {
  try {
    const u = await requireUser('ADMIN'); rateLimit(`mail:${u.empNo}`, 10);
    const r = await flushOutbox(50);
    return { ok: true, sent: r.sent, failed: r.failed, note: r.skipped };
  } catch (e) { return fail(e); }
}
export async function retryEmail(emailId: number): Promise<Result> {
  try {
    const u = await requireUser('ADMIN'); rateLimit(`mail:${u.empNo}`, 30);
    const m = await EmailOutbox.findByPk(Number(emailId));
    if (!m || m.status !== 'FAILED') return { ok: false, error: 'Only failed e-mails can be retried.' };
    await m.update({ status: 'PENDING', attempts: 0, nextAttemptAt: new Date() });
    await flushOutbox(5);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function sendRemindersNow(): Promise<Result & { approvers?: number; admin?: boolean }> {
  try {
    const u = await requireUser('ADMIN'); rateLimit(`mail:${u.empNo}`, 10);
    const r = await sendReminders();
    await flushOutbox(50);
    return { ok: true, approvers: r.approverReminders, admin: r.adminSummary };
  } catch (e) { return fail(e); }
}
