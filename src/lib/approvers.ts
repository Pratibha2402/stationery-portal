import { Op, type Transaction } from 'sequelize';
import { config } from './config';
import { needsHodApproval, rankOf } from './grade';
import { DeptApprover, EmployeeMaster, RequestApprover } from '@/models';
import type { ApproverSource } from '@/models/request';

export type Approver = { empNo: number; source: ApproverSource };

const active = (e: EmployeeMaster) => e.isEmployee === 1 && (e.rndStatus ?? '').toUpperCase() === 'ACTIVE';
const MAX_CLIMB = 12;

/**
 * Who may approve a request raised by `requester`. The result is the UNION of three sources:
 *  1. DEPT       - active officers of the same department (DEPT_CD_UNIQUE) with grade F or above
 *  2. HIERARCHY  - the controlling-officer chain above the requester, up to the first officer of grade H
 *                  (only officers with grade F or above count)
 *  3. TABLE      - officers the admin named for this department in DEPT_APPROVER
 * The requester is never an approver of their own request. The requester CHOOSES one person from this pool;
 * only that person (not the whole pool) can approve or reject.
 */
export async function resolveApprovers(requester: EmployeeMaster, t?: Transaction): Promise<Approver[]> {
  const [minRank, maxRank] = await Promise.all([rankOf(config.hodMinGrade()), rankOf(config.hierarchyMaxGrade())]);
  if (minRank === null || maxRank === null) throw new Error('HOD_MIN_GRADE / HIERARCHY_MAX_GRADE is not in GRADE_RANK');
  const found = new Map<number, ApproverSource>();
  const add = (e: number, s: ApproverSource) => { if (e !== requester.empNo && !found.has(e)) found.set(e, s); };

  // 1. same department
  const dept = requester.departmentCodeUnique;
  if (dept) {
    const mates = await EmployeeMaster.findAll({ where: { departmentCodeUnique: dept, isEmployee: 1, rndStatus: 'ACTIVE', empNo: { [Op.ne]: requester.empNo } }, transaction: t });
    for (const m of mates) { const r = await rankOf(m.grade); if (r !== null && r >= minRank) add(m.empNo, 'DEPT'); }
  }

  // 2. controlling-officer chain
  const seen = new Set<number>([requester.empNo]);
  let cur = requester.controllingOfficer;
  for (let i = 0; i < MAX_CLIMB && cur && !seen.has(cur); i++) {
    seen.add(cur);
    const boss = await EmployeeMaster.findByPk(cur, { transaction: t });
    if (!boss) break;
    const r = await rankOf(boss.grade);
    if (active(boss) && r !== null && r >= minRank) add(boss.empNo, 'HIERARCHY');
    if (r !== null && r >= maxRank) break;               // reached grade H: stop climbing
    cur = boss.controllingOfficer;
  }

  // 3. named by the admin for this department
  if (dept) {
    const named = await DeptApprover.findAll({ where: { deptCdUnique: dept, isActive: 1 }, transaction: t });
    if (named.length) {
      const emps = await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: named.map((n) => n.empNo) } }, transaction: t });
      for (const e of emps) if (active(e)) add(e.empNo, 'TABLE');
    }
  }
  return [...found].map(([empNo, source]) => ({ empNo, source }));
}

/**
 * A requester needs HOD approval unless they are an HOD themselves: grade F or above, OR named in the
 * admin-maintained HOD approver table. HODs' requests go straight to the admin.
 */
export async function requesterNeedsHod(emp: EmployeeMaster, t?: Transaction): Promise<boolean> {
  if (!(await needsHodApproval(emp.grade))) return false;
  return (await DeptApprover.count({ where: { empNo: emp.empNo, isActive: 1 }, transaction: t })) === 0;
}

export type PoolEntry = Approver & { name: string; grade: string; desig: string; dept: string };
/** The pool with display details, for the "choose your approver" dropdown. */
export async function describePool(pool: Approver[], t?: Transaction): Promise<PoolEntry[]> {
  if (!pool.length) return [];
  const emps = await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: pool.map((p) => p.empNo) } }, transaction: t });
  const by = new Map(emps.map((e) => [e.empNo, e]));
  return pool.map((p) => { const e = by.get(p.empNo); return { ...p, name: e?.name ?? String(p.empNo), grade: e?.grade ?? '', desig: e?.desig ?? '', dept: e?.dept ?? '' }; })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Approvers recorded on a request, each with whether they can still act (still an active employee). */
export async function approversOf(requestId: number, t?: Transaction) {
  const rows = await RequestApprover.findAll({ where: { requestId }, transaction: t });
  const emps = rows.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: rows.map((r) => r.empNo) } }, transaction: t }) : [];
  const by = new Map(emps.map((e) => [e.empNo, e]));
  return rows.map((r) => {
    const e = by.get(r.empNo);
    return { empNo: r.empNo, source: r.source, name: e?.name ?? String(r.empNo), grade: e?.grade ?? null, email: e?.email ?? null, active: !!e && active(e) };
  });
}

export const isActiveEmployee = active;
