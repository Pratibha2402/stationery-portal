import ItemsList from '@/components/items/ItemsList';
import { requireUserPage } from '@/lib/auth';
import { listItems } from '@/lib/items';

export const instant = false;

export default async function ItemsPage() {
  await requireUserPage('ADMIN');
  const { rows, total, capped } = await listItems({ q: '', categoryId: null, status: 'all', page: 1 });
  return <ItemsList rows={rows} total={total} capped={capped} />;
}
