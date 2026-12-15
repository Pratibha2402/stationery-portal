import ReportView from '@/components/reports/ReportView';
import { requireUserPage } from '@/lib/auth';
import { buildReport, cleanFilters, isReportType, type ReportType } from '@/lib/reports';

export const instant = false;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUserPage('ADMIN');
  const sp = await searchParams;
  const type: ReportType = isReportType(one(sp.type)) ? (one(sp.type) as ReportType) : 'requests';
  const f = cleanFilters({ from: one(sp.from), to: one(sp.to), status: one(sp.status), dept: one(sp.dept) });
  const data = await buildReport(type, f, false);
  return <ReportView type={type} filters={f} data={data} />;
}
