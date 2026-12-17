import { notFound } from 'next/navigation';
import RequestDetail from '@/components/requests/RequestDetail';
import { requireUserPage } from '@/lib/auth';
import { getRequestView, poolFor } from '@/lib/requests';
import { cancelRequestAction, decideAction, reassignApproverAction, issueRequestAction, adminRejectAction } from '../actions';

export const instant = false;

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUserPage();
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const view = await getRequestView(Number(id), user.isAdmin);
  if (!view) notFound();

  const r = view.req;
  const owner = r.requesterEmpNo === user.empNo;
  const inPool = view.approvers.some((a) => a.empNo === user.empNo);
  // The requester, the approvers, the HOD who acted and admins may see a request. Anyone else gets "not found".
  if (!owner && !inPool && r.hodEmpNo !== user.empNo && !user.isAdmin) notFound();

  const pendingHod = r.status === 'PENDING_HOD';
  const open = pendingHod || r.status === 'PENDING_ADMIN';
  const decide = inPool && pendingHod && !owner;
  const can = {
    cancel: owner && (pendingHod || (r.status === 'PENDING_ADMIN' && r.auto)),
    decide,
    adminDecide: user.isAdmin && pendingHod && view.stuck && !decide && !owner,
    adminCancel: user.isAdmin && !owner && open && (view.requesterGone || (pendingHod && view.stuck)),
    issue: user.isAdmin && r.status === 'PENDING_ADMIN' && !owner && !view.requesterGone,
    adminReject: user.isAdmin && r.status === 'PENDING_ADMIN',
    reassign: (user.isAdmin || owner) && pendingHod && !view.approvers.some((a) => a.active) && !view.requesterGone,
  };
  const pool = can.reassign ? (await poolFor(r.requesterEmpNo)).map((p) => ({ empNo: p.empNo, label: `${p.name} (${p.empNo})${p.grade ? ` · ${p.grade}` : ''}` })) : [];
  return <RequestDetail view={view} can={can} isAdmin={user.isAdmin} cancel={cancelRequestAction} decide={decideAction} reassign={reassignApproverAction} pool={pool} issue={issueRequestAction} adminReject={adminRejectAction} />;
}
