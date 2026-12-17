import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests } from '@/lib/requests';

export const instant = false;

export default async function IssueQueuePage() {
  const user = await requireUserPage('ADMIN');
  const { rows, total, capped } = await listRequests({ scope: 'admin', empNo: user.empNo, status: 'PENDING_ADMIN', q: '', attention: false, page: 1 });
  return <RequestsList mode="admin" title="Issue queue" subtitle="Open a request to set the quantity to issue. Stock is taken from the oldest PO batch first." rows={rows} total={total} capped={capped} />;
}
