import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests, PAGE_SIZE } from '@/lib/requests';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUserPage('HOD');
  const sp = await searchParams;
  const tab = one(sp.tab) === 'decided' ? 'decided' : 'pending';
  const status = one(sp.status) || 'all'; const q = one(sp.q).trim().slice(0, 30);
  const page = /^\d{1,5}$/.test(one(sp.page)) ? Math.max(1, Number(one(sp.page))) : 1;
  const { rows, total } = await listRequests({ scope: tab === 'decided' ? 'decided' : 'approvals', empNo: user.empNo, status, q, attention: false, page });
  return <RequestsList mode="approvals" tab={tab} title="Approvals" subtitle="Requests waiting for your decision, and the ones you have decided" rows={rows} total={total} page={page} pageSize={PAGE_SIZE} status={status} q={q} attention={false} />;
}
