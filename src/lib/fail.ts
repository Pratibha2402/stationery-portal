import { AuthError } from './auth';
import type { Result } from './result';

/** Turns any thrown error into a user-safe message. Unknown errors are logged, never shown raw. */
export function fail(e: unknown): Result {
  if (e instanceof AuthError) return { ok: false, error: e.message };
  const err = e as { name?: string; message?: string };
  if (err?.name === 'SequelizeUniqueConstraintError' || /ORA-00001/.test(err?.message ?? '')) {
    return { ok: false, error: 'That value already exists.' };
  }
  if (err?.name === 'SequelizeForeignKeyConstraintError' || /ORA-02291|ORA-02292/.test(err?.message ?? '')) {
    return { ok: false, error: 'This record is linked to other data.' };
  }
  console.error(e);
  return { ok: false, error: 'Something went wrong. Please try again.' };
}
