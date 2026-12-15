import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci } from '@/lib/search';
import { Op } from 'sequelize';
import { EmployeeMaster } from '@/models';

/** Admin only. Distinct departments (DEPT_CD_UNIQUE + name) that have at least one active employee. */
export async function GET(req: Request) {
  try {
    await requireUser('ADMIN');
    const q = new URL(req.url).searchParams.get('q') ?? '';
    const rows = await EmployeeMaster.findAll({
      attributes: ['departmentCodeUnique', 'dept'],
      where: { [Op.and]: [{ isEmployee: 1, rndStatus: 'ACTIVE' }, { [Op.or]: [ci('DEPT', q), ci('DEPT_CD_UNIQUE', q)] }] } as never,
      group: ['DEPT_CD_UNIQUE', 'DEPT'], order: [['dept', 'ASC']], limit: 20,
    });
    return Response.json(rows.filter((r) => r.departmentCodeUnique).map((r) => ({ id: r.departmentCodeUnique, label: `${r.dept ?? r.departmentCodeUnique} (${r.departmentCodeUnique})` })));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
