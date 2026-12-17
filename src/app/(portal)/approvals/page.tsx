import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests } from '@/lib/requests';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUserPage('HOD');
  const tab = one((await searchParams).tab) === 'decided' ? 'decided' : 'pending';
  const { rows, total, capped } = await listRequests({ scope: tab === 'decided' ? 'decided' : 'approvals', empNo: user.empNo, status: 'all', q: '', attention: false, page: 1 });
  return <RequestsList mode="approvals" tab={tab} title="Approvals" subtitle="Requests waiting for your decision, and the ones you have decided" rows={rows} total={total} capped={capped} />;
}
