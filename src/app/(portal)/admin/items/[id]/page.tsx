import { notFound } from 'next/navigation';
import { Op } from 'sequelize';
import ItemDetail from '@/components/items/ItemDetail';
import { requireUserPage } from '@/lib/auth';
import { getItemDetail } from '@/lib/items';
import { EmployeeMaster } from '@/models';

export const instant = false;

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUserPage('ADMIN');
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const d = await getItemDetail(Number(id));
  if (!d) notFound();

  const empNos = [...new Set(d.audits.map((a) => a.by))];
  const emps = empNos.length ? await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: empNos } }, attributes: ['empNo', 'name'] }) : [];
  const names = Object.fromEntries(emps.map((e) => [String(e.empNo), e.name ?? String(e.empNo)]));
  const categoryOption = d.item.categoryId ? { id: d.item.categoryId, label: d.item.categoryName } : null;
  return <ItemDetail item={d.item} batches={d.batches} audits={d.audits} names={names} categoryOption={categoryOption} />;
}
