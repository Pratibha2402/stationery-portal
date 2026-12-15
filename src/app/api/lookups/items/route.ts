import { Op } from 'sequelize';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci } from '@/lib/search';
import { ItemMaster, UnitMaster } from '@/models';

/** Item picker for request forms (Module 5). ?available=1 lists only items that have stock. */
export async function GET(req: Request) {
  try {
    await requireUser();
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') ?? '';
    const parts: unknown[] = [{ isActive: 1 }, { isDeleted: 0 }, { [Op.or]: [ci('ITEM_CODE', q), ci('ITEM_NAME', q)] }];
    if (sp.get('available') === '1') parts.push({ availableQty: { [Op.gt]: 0 } });
    const rows = await ItemMaster.findAll({ where: { [Op.and]: parts } as never, order: [['itemName', 'ASC']], limit: 20 });
    const units = rows.length ? await UnitMaster.findAll({ where: { unitId: { [Op.in]: [...new Set(rows.map((r) => r.unitId))] } } }) : [];
    const um = new Map(units.map((u) => [u.unitId, u.unitCode]));
    return Response.json(rows.map((r) => ({
      id: r.itemId, label: sp.get('available') === '1' ? `${r.itemCode} - ${r.itemName} (${r.availableQty} ${um.get(r.unitId) ?? ''} available)` : `${r.itemCode} - ${r.itemName}`, code: r.itemCode, availableQty: r.availableQty, unit: um.get(r.unitId) ?? '',
    })));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
