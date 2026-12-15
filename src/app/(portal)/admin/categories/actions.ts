'use server';
import { Op } from 'sequelize';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import type { Result } from '@/lib/result';
import { ci } from '@/lib/search';
import { ItemCategory } from '@/models';

const clean = (v: unknown) => String(v ?? '').trim();
const nameError = (n: string) => (!n || n.length > 80 ? 'Name is required (up to 80 characters).' : null);

const prefixError = (p: string) => (p && !/^[A-Z]{2,6}$/.test(p) ? 'Code prefix must be 2 to 6 capital letters (for example PEN).' : null);

/** The database unique key is case-sensitive, so "Pens" and "pens" would both pass. Check case-insensitively. */
async function nameTaken(name: string, exceptId?: number) {
  const where = exceptId
    ? { [Op.and]: [ci('CATEGORY_NAME', name), { categoryId: { [Op.ne]: exceptId } }] }
    : ci('CATEGORY_NAME', name);
  const hits = await ItemCategory.findAll({ where, limit: 5 });
  return hits.some((c) => c.categoryName.toLowerCase() === name.toLowerCase());
}

export async function createCategory(v: Record<string, string>): Promise<Result> {
  try {
    await requireUser('ADMIN');
    const categoryName = clean(v.categoryName);
    const bad = nameError(categoryName);
    if (bad) return { ok: false, error: bad };
    if (await nameTaken(categoryName)) return { ok: false, error: 'That category already exists.' };
    const codePrefix = clean(v.codePrefix).toUpperCase();
    const badP = prefixError(codePrefix);
    if (badP) return { ok: false, error: badP };
    if (codePrefix && (await ItemCategory.count({ where: { codePrefix } }))) return { ok: false, error: 'That code prefix is already used by another category.' };
    await ItemCategory.create({ categoryName, codePrefix: codePrefix || null });
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateCategory(id: number, v: Record<string, string | boolean>): Promise<Result> {
  try {
    await requireUser('ADMIN');
    const cat = await ItemCategory.findByPk(id);
    if (!cat) return { ok: false, error: 'Category not found.' };
    if (typeof v.isActive === 'boolean') {
      await cat.update({ isActive: v.isActive ? 1 : 0 });
      return { ok: true };
    }
    const categoryName = clean(v.categoryName);
    const bad = nameError(categoryName);
    if (bad) return { ok: false, error: bad };
    if (await nameTaken(categoryName, id)) return { ok: false, error: 'That category already exists.' };
    const codePrefix = clean(v.codePrefix).toUpperCase();
    const badP = prefixError(codePrefix);
    if (badP) return { ok: false, error: badP };
    if (codePrefix && codePrefix !== cat.codePrefix && (await ItemCategory.count({ where: { codePrefix } }))) return { ok: false, error: 'That code prefix is already used by another category.' };
    await cat.update({ categoryName, codePrefix: codePrefix || null });
    return { ok: true };
  } catch (e) { return fail(e); }
}
