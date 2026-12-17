import { Op } from 'sequelize';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci } from '@/lib/search';
import { ItemCategory, ItemMaster, UnitMaster } from '@/models';

/**
 * Item picker for request forms.
 *  ?available=1  lists only items that have stock.
 *  ?cards=1      richer rows for the card picker (category, picture), up to 60 per search; ?categoryId= narrows it.
 * Stock quantities are confidential: only admins receive them. Everyone else just gets the list of requestable items.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') ?? '';
    const cards = sp.get('cards') === '1';
    const parts: unknown[] = [{ isActive: 1 }, { isDeleted: 0 }, { [Op.or]: [ci('ITEM_CODE', q), ci('ITEM_NAME', q)] }];
    if (sp.get('available') === '1') parts.push({ availableQty: { [Op.gt]: 0 } });
    const cat = Number(sp.get('categoryId'));
    if (cards && Number.isSafeInteger(cat) && cat > 0) parts.push({ categoryId: cat });
    const rows = await ItemMaster.findAll({ where: { [Op.and]: parts } as never, order: [['itemName', 'ASC']], limit: cards ? 60 : 20 });
    const units = rows.length ? await UnitMaster.findAll({ where: { unitId: { [Op.in]: [...new Set(rows.map((r) => r.unitId))] } } }) : [];
    const um = new Map(units.map((u) => [u.unitId, u.unitCode]));
    const catIds = [...new Set(rows.map((r) => r.categoryId).filter((x): x is number => !!x))];
    const cats = cards && catIds.length ? await ItemCategory.findAll({ where: { categoryId: { [Op.in]: catIds } } }) : [];
    const cm = new Map(cats.map((c) => [c.categoryId, c.categoryName]));
    return Response.json(rows.map((r) => {
      const unit = um.get(r.unitId) ?? '';
      return {
        id: r.itemId,
        label: user.isAdmin && sp.get('available') === '1' ? `${r.itemCode} - ${r.itemName} (${r.availableQty} ${unit} available)` : `${r.itemCode} - ${r.itemName}`,
        code: r.itemCode, name: r.itemName, unit,
        ...(user.isAdmin ? { availableQty: r.availableQty } : {}),
        ...(cards ? { categoryId: r.categoryId, categoryName: r.categoryId ? cm.get(r.categoryId) ?? '' : '', hasImage: !!r.imagePath, v: r.updatedAt ? new Date(r.updatedAt).getTime() : 0 } : {}),
      };
    }));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
