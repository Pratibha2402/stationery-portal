// import { Op } from 'sequelize';
// import { resolveUser } from '@/lib/auth';
// import { config } from '@/lib/config';
// import { stripZeros, usernameVariants } from '@/lib/identity';
// import { Role } from '@/models';

// /**
//  * TEMPORARY diagnostic. Shows only YOUR OWN identity and whether an admin row matches you.
//  * It never lists other people's rows. Delete before going live.
//  */
// export async function GET() {
//   const r = await resolveUser();
//   if (!r.ok) return Response.json({ signedIn: false, reason: r.reason }, { status: r.reason === 'NO_SESSION' ? 401 : 403 });
//   const u = r.user;
//   const roleName = config.adminRole();

//   let table: Record<string, unknown>;
//   try {
//     const rows = await Role.findAll({ where: { actorType: 'user', roleName: { [Op.in]: [roleName, roleName.toLowerCase()] } } });
//     table = {
//       readable: true,
//       adminRowsInTable: rows.length,
//       exactMatch: rows.some((x) => x.actor === u.username),
//       matchIgnoringLeadingZeros: rows.some((x) => stripZeros(x.actor) === stripZeros(u.username)),
//     };
//   } catch (e) {
//     table = { readable: false, error: String((e as Error).message ?? e).slice(0, 300),
//       meaning: 'This DB user cannot read APP_ROLE. Usually the table was created in a different Oracle schema than DB_USER.' };
//   }

//   return Response.json({
//     signedIn: true,
//     usernameFromCentralSession: u.username,
//     empNo: u.empNo,
//     name: u.name,
//     roles: u.roles,
//     adminRoleNameExpected: roleName,
//     lookedUpAs: usernameVariants(u.username),
//     appRole: table,
//   });
// }
import { resolveUser } from '@/lib/auth';
import { config } from '@/lib/config';


/** TEMPORARY diagnostic: shows only YOUR OWN identity and roles. Delete before going live. */
export async function GET() {
  const r = await resolveUser();
  if (!r.ok) {
    return Response.json(
      { signedIn: false, reason: r.reason },
      { status: r.reason === 'NO_SESSION' ? 401 : 403 },
    );
  }
  const u = r.user;
  return Response.json({
    signedIn: true,
    username: u.username,
    empNo: u.empNo,
    name: u.name,
    grade: u.grade,
    roles: u.roles,
    adminRoleNameExpected: config.adminRole(),
    hint: u.isAdmin
      ? 'You are admin.'
      : `Not admin. Add a row to APP_ROLE: actor_type='user', actor='${u.username}', role_name='${config.adminRole()}'.`,
  });
}
