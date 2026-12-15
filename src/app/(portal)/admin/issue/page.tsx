import RequestsList from '@/components/requests/RequestsList';
import { requireUserPage } from '@/lib/auth';
import { listRequests, PAGE_SIZE } from '@/lib/requests';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Requests that have passed the HOD stage (or were auto-approved) and wait for the admin to issue stock. */
export default async function IssueQueuePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUserPage('ADMIN');
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 30);
  const page = /^\d{1,5}$/.test(one(sp.page)) ? Math.max(1, Number(one(sp.page))) : 1;
  const { rows, total } = await listRequests({ scope: 'admin', empNo: user.empNo, status: 'PENDING_ADMIN', q, attention: false, page });
  return <RequestsList mode="admin" title="Issue queue" subtitle="Open a request to set the quantity to issue. Stock is taken from the oldest PO batch first." rows={rows} total={total} page={page} pageSize={PAGE_SIZE} status="PENDING_ADMIN" q={q} attention={false} hideStatus />;
}
