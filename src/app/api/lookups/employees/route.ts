import { Op, Sequelize } from 'sequelize';
import { authErrorResponse, requireUser } from '@/lib/auth';
import { ci, norm } from '@/lib/search';
import { EmployeeMaster } from '@/models';

/** Admin only. Returns just empno, name, department and grade (no contact or personal details). */
export async function GET(req: Request) {
  try {
    await requireUser('ADMIN');
    const q = new URL(req.url).searchParams.get('q') ?? '';
    const byNo = Sequelize.where(Sequelize.cast(Sequelize.col('EMPNO'), 'VARCHAR2(20)'), { [Op.like]: `%${norm(q)}%` });
    const rows = await EmployeeMaster.findAll({
      where: { [Op.and]: [{ isEmployee: 1, rndStatus: 'ACTIVE' }, { [Op.or]: [ci('NAME', q), byNo] }] },
      order: [['name', 'ASC']],
      limit: 20,
    });
    return Response.json(rows.map((e) => ({ id: e.empNo, label: `${e.name ?? e.empNo} (${e.empNo})`, dept: e.dept, grade: e.grade })));
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error(e);
    return Response.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
