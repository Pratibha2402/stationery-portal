import AdminUsers, { type AdminRow } from '@/components/AdminUsers';
import { Op } from 'sequelize';
import { requireUserPage } from '@/lib/auth';
import { config } from '@/lib/config';
import { sameUser } from '@/lib/identity';
import { EmployeeMaster, Role } from '@/models';
import { addAdmin, removeAdmin } from './actions';


// Pages here depend on the signed-in user (request-time data), so they are not statically shell-able.
export const instant = false;
export default async function AdminUsersPage() {
  const me = await requireUserPage('ADMIN');
  const roles = await Role.findAll({ where: { actorType: 'user', roleName: config.adminRole() }, order: [['actor', 'ASC']] });
  const empNos = roles.map((r) => Number(r.actor)).filter(Number.isFinite);
  const emps = empNos.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: empNos } } }) : [];
  const byNo = new Map(emps.map((e) => [e.empNo, e]));

  const rows: AdminRow[] = roles.map((r) => {
    const e = byNo.get(Number(r.actor));
    return { roleId: r.roleId, empNo: r.actor, name: e?.name ?? '(not in employee master)', dept: e?.dept ?? '', grade: e?.grade ?? '', isMe: sameUser(r.actor, me.username) };
  });
  return <AdminUsers rows={rows} add={addAdmin} remove={removeAdmin} />;
}
