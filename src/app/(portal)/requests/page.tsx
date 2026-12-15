import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests, PAGE_SIZE } from '@/lib/requests';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function MyRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUserPage();
  const sp = await searchParams;
  const status = one(sp.status) || 'all'; const q = one(sp.q).trim().slice(0, 30);
  const page = /^\d{1,5}$/.test(one(sp.page)) ? Math.max(1, Number(one(sp.page))) : 1;
  const { rows, total } = await listRequests({ scope: 'mine', empNo: user.empNo, status, q, attention: false, page });
  return <RequestsList mode="mine" title="My requests" subtitle="Requests you have raised, and where they stand" rows={rows} total={total} page={page} pageSize={PAGE_SIZE} status={status} q={q} attention={false} />;
}
