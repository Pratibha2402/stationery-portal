import ItemsList from '@/components/items/ItemsList';
import { requireUserPage } from '@/lib/auth';
import { listItems, PAGE_SIZE, type ListParams } from '@/lib/items';
import { ItemCategory } from '@/models';

export const instant = false;

const STATUSES = ['all', 'active', 'inactive', 'out', 'low'] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ItemsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUserPage('ADMIN');
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(one(sp.status)) ? (one(sp.status) as ListParams['status']) : 'all';
  const cid = /^\d{1,9}$/.test(one(sp.category)) ? Number(one(sp.category)) : null;
  const page = /^\d{1,5}$/.test(one(sp.page)) ? Math.max(1, Number(one(sp.page))) : 1;
  const q = one(sp.q).trim().slice(0, 50);

  const [{ rows, total }, cat] = await Promise.all([listItems({ q, categoryId: cid, status, page }), cid ? ItemCategory.findByPk(cid) : null]);
  return (
    <ItemsList rows={rows} total={total} page={page} pageSize={PAGE_SIZE} q={q} status={status}
      category={cat ? { id: cat.categoryId, label: cat.categoryName } : null} />
  );
}
