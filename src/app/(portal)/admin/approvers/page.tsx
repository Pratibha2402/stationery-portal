import { Op } from 'sequelize';
import DeptApprovers from '@/components/approvers/DeptApprovers';
import { isActiveEmployee } from '@/lib/approvers';
import { requireUserPage } from '@/lib/auth';
import { DeptApprover, EmployeeMaster } from '@/models';
import { addDeptApprover, removeDeptApprover } from './actions';

export const instant = false;

export default async function ApproversPage() {
  await requireUserPage('ADMIN');
  const rows = await DeptApprover.findAll({ order: [['approverId', 'DESC']], limit: 300 });
  const empNos = [...new Set(rows.flatMap((r) => [r.empNo, r.addedBy]))];
  const emps = empNos.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: empNos } } }) : [];
  const em = new Map(emps.map((e) => [e.empNo, e]));
  const depts = rows.length ? await EmployeeMaster.findAll({ where: { departmentCodeUnique: { [Op.in]: [...new Set(rows.map((r) => r.deptCdUnique))] } }, attributes: ['departmentCodeUnique', 'dept'], group: ['DEPT_CD_UNIQUE', 'DEPT'] }) : [];
  const dn = new Map(depts.map((d) => [d.departmentCodeUnique, d.dept ?? '']));
  return (
    <DeptApprovers add={addDeptApprover} remove={removeDeptApprover}
      rows={rows.map((r) => {
        const e = em.get(r.empNo);
        return {
          id: r.approverId, dept: r.deptCdUnique, deptName: dn.get(r.deptCdUnique) || r.deptCdUnique, empNo: r.empNo, name: e?.name ?? String(r.empNo), grade: e?.grade ?? '',
          active: r.isActive === 1, empActive: !!e && isActiveEmployee(e), remarks: r.remarks, by: em.get(r.addedBy)?.name ?? String(r.addedBy), at: r.addedAt ? new Date(r.addedAt).toISOString() : null,
        };
      })} />
  );
}
