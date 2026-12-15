import { Op } from 'sequelize';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci } from '@/lib/search';
import { ItemCategory } from '@/models';

export async function GET(req: Request) {
  try {
    await requireUser();
    const q = new URL(req.url).searchParams.get('q') ?? '';
    const rows = await ItemCategory.findAll({
      where: { [Op.and]: [{ isActive: 1 }, ci('CATEGORY_NAME', q)] },
      order: [['categoryName', 'ASC']],
      limit: 20,
    });
    return Response.json(rows.map((c) => ({ id: c.categoryId, label: c.categoryName })));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
