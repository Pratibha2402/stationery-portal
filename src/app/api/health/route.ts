import { connection } from 'next/server';
import { sequelize } from '@/models';

// Temporary check. Delete before going live.

export async function GET() {
  await connection(); // always run at request time, never at build time
  await sequelize.authenticate();
  const [rows] = await sequelize.query('SELECT COUNT(*) AS N FROM GRADE_RANK');
  return Response.json({ ok: true, grades: rows });
}
