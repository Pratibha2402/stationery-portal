'use server';
import { after } from 'next/server';
import { requireUser } from '@/lib/auth';
import { flushOutbox } from '@/lib/mail';
import { rateLimit } from '@/lib/ratelimit';
import { commitUpload, validateUpload, type CheckOutcome } from '@/lib/upload';

export async function checkFileAction(fd: FormData): Promise<CheckOutcome> {
  try {
    const u = await requireUser('ADMIN');
    rateLimit(`upload:${u.empNo}`, 20);
    return await validateUpload(u.empNo, fd);
  } catch (e) {
    const m = (e as { message?: string; status?: number })?.status ? (e as Error).message : null;
    if (!m) console.error(e);
    return { ok: false, error: m ?? 'Something went wrong while checking the file. Please try again.' };
  }
}

export async function importAction(uploadId: number): Promise<{ ok: true; imported: number; newItems: number } | { ok: false; error: string }> {
  try {
    const u = await requireUser('ADMIN');
    rateLimit(`upload:${u.empNo}`, 20);
    after(() => flushOutbox().then(() => undefined, () => undefined));
    if (!Number.isSafeInteger(uploadId) || uploadId < 1) return { ok: false, error: 'Invalid upload.' };
    return await commitUpload(u.empNo, uploadId);
  } catch (e) {
    const m = (e as { status?: number })?.status ? (e as Error).message : null;
    if (!m) console.error(e);
    return { ok: false, error: m ?? 'The import failed and nothing was saved. Please try again.' };
  }
}
