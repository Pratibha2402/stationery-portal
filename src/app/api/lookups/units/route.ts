import { Op } from 'sequelize';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci } from '@/lib/search';
import { UnitMaster } from '@/models';

export async function GET(req: Request) {
  try {
    await requireUser();
    const q = new URL(req.url).searchParams.get('q') ?? '';
    const rows = await UnitMaster.findAll({
      where: { [Op.and]: [{ isActive: 1 }, { [Op.or]: [ci('UNIT_CODE', q), ci('UNIT_NAME', q)] }] },
      order: [['unitCode', 'ASC']],
      limit: 20,
    });
    return Response.json(rows.map((u) => ({ id: u.unitId, label: `${u.unitCode} - ${u.unitName}`, code: u.unitCode })));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
