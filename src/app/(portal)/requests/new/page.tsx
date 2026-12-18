import RequestForm from '@/components/requests/RequestForm';
import { describePool, requesterNeedsHod, resolveApprovers } from '@/lib/approvers';
import { requireUserPage } from '@/lib/auth';
import { EmployeeMaster } from '@/models';
import { createRequestAction } from '../actions';

export const instant = false;

export default async function NewRequestPage() {
  const user = await requireUserPage();
  const emp = await EmployeeMaster.findByPk(user.empNo);
  const needs = user.isAdmin ? false : emp ? await requesterNeedsHod(emp) : true;
  const pool = needs && emp ? await describePool(await resolveApprovers(emp)) : [];
  return (
    <RequestForm submit={createRequestAction}
      requester={{ name: user.name, empNo: user.empNo, dept: user.dept ?? '', desig: user.desig ?? '', grade: user.grade ?? '' }}
      route={{ auto: !needs, grade: user.grade ?? '', approvers: pool.map((p) => ({ empNo: p.empNo, name: p.name, grade: p.grade, desig: p.desig, dept: p.dept, source: p.source })) }} />
  );
}
