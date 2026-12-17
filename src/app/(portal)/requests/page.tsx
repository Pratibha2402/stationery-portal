import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests } from '@/lib/requests';

export const instant = false;

export default async function MyRequestsPage() {
  const user = await requireUserPage();
  const { rows, total, capped } = await listRequests({ scope: 'mine', empNo: user.empNo, status: 'all', q: '', attention: false, page: 1 });
  return <RequestsList mode="mine" title="My requests" subtitle="" rows={rows} total={total} capped={capped} />;
}
