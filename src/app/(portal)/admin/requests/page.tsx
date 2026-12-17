import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests } from '@/lib/requests';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function AdminRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUserPage('ADMIN');
  const attention = one((await searchParams).attention) === '1';
  const { rows, total, capped } = await listRequests({ scope: 'admin', empNo: user.empNo, status: 'all', q: '', attention: false, page: 1 });
  return <RequestsList mode="admin" title="All requests" subtitle="Filter, sort and search every request. 'Needs attention' shows requests whose requester has left or that have no approver" rows={rows} total={total} capped={capped} attention={attention} />;
}
