'use server';
import { after } from 'next/server';
import { Op } from 'sequelize';
import { requireUser } from '@/lib/auth';
import { isActiveEmployee } from '@/lib/approvers';
import { fail } from '@/lib/fail';
import { UserError, remarksError, userError } from '@/lib/items';
import { flushOutbox, queueMail, recipientsFor } from '@/lib/mail';
import { rateLimit } from '@/lib/ratelimit';
import type { Result } from '@/lib/result';
import { DeptApprover, EmployeeMaster, sequelize } from '@/models';

const sendSoon = () => after(() => { flushOutbox().catch((e) => console.error('mail flush failed', e)); });
const clean = (v: unknown) => String(v ?? '').trim();

/** Name an extra HOD approver for a department (used when it has no F+ officer or hierarchy). */
export async function addDeptApprover(deptCdUnique: string, empNo: number, remarksIn: string): Promise<Result> {
  try {
    const admin = await requireUser('ADMIN');
    rateLimit(`appr:${admin.empNo}`, 30);
    const dept = clean(deptCdUnique).slice(0, 60); const remarks = clean(remarksIn);
    const bad = remarksError(remarks);
    if (!dept) return { ok: false, error: 'Select a department.' };
    if (bad) return { ok: false, error: bad };
    const emp = Number.isSafeInteger(Number(empNo)) ? await EmployeeMaster.findByPk(Number(empNo)) : null;
    if (!emp || !isActiveEmployee(emp)) return { ok: false, error: 'Select an active employee.' };
    if (!(await EmployeeMaster.count({ where: { departmentCodeUnique: dept } }))) return { ok: false, error: 'That department does not exist.' };
    await sequelize.transaction(async (t) => {
      // findAll, not findOne: findOne adds FETCH FIRST 1 ROWS, and Oracle refuses FOR UPDATE with it (ORA-02014).
      const existing = (await DeptApprover.findAll({ where: { deptCdUnique: dept, empNo: emp.empNo }, transaction: t, lock: true }))[0] ?? null;
      if (existing?.isActive === 1) throw new UserError(`${emp.name} is already an approver for this department.`);
      if (existing) await existing.update({ isActive: 1, remarks, addedBy: admin.empNo, addedAt: new Date(), removedBy: null, removedAt: null }, { transaction: t });
      else await DeptApprover.create({ deptCdUnique: dept, empNo: emp.empNo, remarks, addedBy: admin.empNo, removedBy: null, removedAt: null }, { transaction: t });
      await queueMail(t, null, 'APPROVER_ADDED', await recipientsFor([emp.empNo], t), {
        subject: '[Stationery] Nominated as HOD approver', heading: 'You have been nominated as an HOD approver',
        intro: 'The Stationery Admin has nominated you as an HOD approver for the department mentioned below. Requesters of this department can now select you for approval of their requests. Your own requests will go directly to the Stationery Admin.', tone: 'info', badge: 'Approver role',
        lines: [{ label: 'Department', value: emp.dept ?? dept }, { label: 'Remarks', value: remarks }], linkPath: '/approvals', linkText: 'Open approvals',
      });
    });
    sendSoon();
    return { ok: true };
  } catch (e) { const r = userError(e); return r ?? fail(e); }
}

export async function removeDeptApprover(approverId: number, remarksIn: string): Promise<Result> {
  try {
    const admin = await requireUser('ADMIN');
    rateLimit(`appr:${admin.empNo}`, 30);
    const remarks = clean(remarksIn); const bad = remarksError(remarks);
    if (bad) return { ok: false, error: bad };
    await sequelize.transaction(async (t) => {
      const row = await DeptApprover.findByPk(Number(approverId), { transaction: t, lock: true });
      if (!row || row.isActive !== 1) throw new UserError('Approver not found.');
      await row.update({ isActive: 0, removedBy: admin.empNo, removedAt: new Date(), remarks: `${row.remarks} | Removed: ${remarks}`.slice(0, 500) }, { transaction: t });
      await queueMail(t, null, 'APPROVER_REMOVED', await recipientsFor([row.empNo], t), {
        subject: '[Stationery] HOD approver nomination withdrawn', heading: 'Your HOD approver nomination has been withdrawn',
        intro: 'The Stationery Admin has withdrawn your nomination as a named HOD approver. Requests that are already assigned to you will remain with you for action.', tone: 'neutral', badge: 'Approver role',
        lines: [{ label: 'Remarks', value: remarks }],
      });
    });
    sendSoon();
    return { ok: true };
  } catch (e) { const r = userError(e); return r ?? fail(e); }
}
