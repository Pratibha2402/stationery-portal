import MasterManager, { type MasterRow } from '@/components/MasterManager';
import { requireUserPage } from '@/lib/auth';
import { ItemCategory } from '@/models';
import { createCategory, updateCategory } from './actions';


// Pages here depend on the signed-in user (request-time data), so they are not statically shell-able.
export const instant = false;
export default async function CategoriesPage() {
  await requireUserPage('ADMIN');
  const cats = await ItemCategory.findAll({ order: [['categoryName', 'ASC']] });
  const rows: MasterRow[] = cats.map((c) => ({ id: c.categoryId, categoryName: c.categoryName, codePrefix: c.codePrefix ?? '', isActive: c.isActive === 1 }));
  return (
    <MasterManager title="Categories" noun="category" rows={rows} create={createCategory} update={updateCategory}
      fields={[{ name: 'categoryName', label: 'Name', required: true, maxLength: 80 }, { name: 'codePrefix', label: 'Item code prefix', maxLength: 6, upper: true }]} />
  );
}
