'use server';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import type { Result } from '@/lib/result';
import { UnitMaster } from '@/models';

const clean = (v: unknown) => String(v ?? '').trim();

function validate(code: string, name: string): string | null {
  if (!/^[A-Z0-9]{1,10}$/.test(code)) return 'Code must be 1 to 10 letters or digits.';
  if (!name || name.length > 50) return 'Name is required (up to 50 characters).';
  return null;
}

export async function createUnit(v: Record<string, string>): Promise<Result> {
  try {
    await requireUser('ADMIN');
    const unitCode = clean(v.unitCode).toUpperCase();
    const unitName = clean(v.unitName);
    const bad = validate(unitCode, unitName);
    if (bad) return { ok: false, error: bad };
    await UnitMaster.create({ unitCode, unitName });
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateUnit(id: number, v: Record<string, string | boolean>): Promise<Result> {
  try {
    await requireUser('ADMIN');
    const unit = await UnitMaster.findByPk(id);
    if (!unit) return { ok: false, error: 'Unit not found.' };
    if (typeof v.isActive === 'boolean') {
      await unit.update({ isActive: v.isActive ? 1 : 0 });
      return { ok: true };
    }
    const unitCode = clean(v.unitCode).toUpperCase();
    const unitName = clean(v.unitName);
    const bad = validate(unitCode, unitName);
    if (bad) return { ok: false, error: bad };
    await unit.update({ unitCode, unitName });
    return { ok: true };
  } catch (e) { return fail(e); }
}
