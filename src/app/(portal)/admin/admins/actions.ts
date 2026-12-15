'use server';
import { requireUser } from '@/lib/auth';
import { config } from '@/lib/config';
import { fail } from '@/lib/fail';
import type { Result } from '@/lib/result';
import { Op } from 'sequelize';
import { sameUser, usernameVariants } from '@/lib/identity';
import { EmployeeMaster, isPortalEligible, Role } from '@/models';

/** Grant the admin role. The role row's `actor` is the USERNAME, because that is what getSession() matches on. */
export async function addAdmin(empNo: number): Promise<Result> {
  try {
    await requireUser('ADMIN');
    const emp = await EmployeeMaster.findByPk(Number(empNo));
    if (!emp || !isPortalEligible(emp)) return { ok: false, error: 'That person is not an active officer-employee.' };
    const actor = String(emp.username ?? emp.empNo).trim();
    const roleName = config.adminRole();
    const existing = await Role.findOne({ where: { actorType: 'user', actor: { [Op.in]: usernameVariants(actor) }, roleName } });
    if (existing) return { ok: false, error: `${emp.name ?? actor} is already an admin.` };
    await Role.create({ actorType: 'user', actor, roleName });
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function removeAdmin(roleId: number): Promise<Result> {
  try {
    const me = await requireUser('ADMIN');
    const role = await Role.findByPk(Number(roleId));
    if (!role || role.actorType !== 'user' || role.roleName.toUpperCase() !== config.adminRole()) {
      return { ok: false, error: 'Admin entry not found.' };
    }
    if (sameUser(role.actor, me.username)) return { ok: false, error: 'You cannot remove your own admin access.' };
    const direct = await Role.count({ where: { actorType: 'user', roleName: role.roleName } });
    if (direct <= 1) return { ok: false, error: 'At least one admin must remain.' };
    await role.destroy();
    return { ok: true };
  } catch (e) { return fail(e); }
}
