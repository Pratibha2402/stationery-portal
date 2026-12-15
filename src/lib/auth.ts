import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/app/api/auth/get-session'; // YOUR existing central-session helper
import { DeptApprover, EmployeeMaster, isPortalEligible } from '@/models';
import { config } from './config';
import { isHodGrade } from './grade';

export type Role = 'USER' | 'HOD' | 'ADMIN';

export type CurrentUser = {
  empNo: number;
  username: string;
  name: string;
  desig: string | null;
  dept: string | null;
  grade: string | null;
  email: string | null;
  hodEmpNo: number | null; // CONTROLLING_OFFICER of this user
  isAdmin: boolean;
  isHod: boolean;
  roles: Role[];
};

export type Resolved =
  | { ok: true; user: CurrentUser }
  | { ok: false; reason: 'NO_SESSION' | 'NOT_ELIGIBLE' };

/** What we read from your getSession(): username plus the roles it merges from your Role table. */
type CentralUser = { username?: string | number; roles?: string[] };

/**
 * central session (by IP) -> username -> employee master -> eligibility -> roles.
 * USERNAME equals EMPNO in your sample data; we verify that match instead of assuming it.
 */
export const resolveUser = cache(async (): Promise<Resolved> => {
  // Errors (database down, bad credentials...) are deliberately NOT caught here: turning them into
  // "no session" would bounce a signed-in user to the central sign-in page in a loop.
  const s = (await getSession()) as { status?: string; user?: CentralUser | null } | null;
  if (!s || s.status !== 'VALID') return { ok: false, reason: 'NO_SESSION' };
  const cu = s.user;
  if (!cu || cu.username === undefined || cu.username === null) {
    return { ok: false, reason: 'NOT_ELIGIBLE' }; // signed in centrally, but not in M_EMPLOYEE_ALL
  }

  const username = String(cu.username).trim();
  const empNo = Number(username);
  if (!Number.isSafeInteger(empNo)) return { ok: false, reason: 'NOT_ELIGIBLE' };

  const emp = await EmployeeMaster.findByPk(empNo);
  if (!emp || String(emp.username ?? '').trim() !== username || !isPortalEligible(emp)) {
    return { ok: false, reason: 'NOT_ELIGIBLE' };
  }

  // An approver is anyone at HOD grade (F and above) or anyone the admin named in DEPT_APPROVER.
  const [named, hodOk] = await Promise.all([
    DeptApprover.count({ where: { empNo: emp.empNo, isActive: 1 } }),
    isHodGrade(emp.grade),
  ]);

  const isAdmin = (cu.roles ?? []).some((r) => String(r).toUpperCase() === config.adminRole());
  const isHod = hodOk || named > 0;
  const roles: Role[] = ['USER', ...(isHod ? (['HOD'] as const) : []), ...(isAdmin ? (['ADMIN'] as const) : [])];

  return {
    ok: true,
    user: {
      empNo: emp.empNo, username, name: emp.name ?? username, desig: emp.desig, dept: emp.dept,
      grade: emp.grade, email: emp.email, hodEmpNo: emp.controllingOfficer, isAdmin, isHod, roles,
    },
  };
});

export const getCurrentUser = async () => {
  const r = await resolveUser();
  return r.ok ? r.user : null;
};

/** Server pages. No session -> your central sign-in page. Signed in but not allowed -> /unauthorized. */
export async function requireUserPage(role?: Role): Promise<CurrentUser> {
  const r = await resolveUser();
  if (!r.ok) redirect(r.reason === 'NO_SESSION' ? config.signInUrl() : '/unauthorized');
  if (role && !r.user.roles.includes(role)) redirect('/dashboard');
  return r.user;
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) { super(message); }
}

/** Route handlers and server actions. Pair with authErrorResponse in a catch. */
export async function requireUser(role?: Role): Promise<CurrentUser> {
  const r = await resolveUser();
  if (!r.ok) throw new AuthError(r.reason === 'NO_SESSION' ? 401 : 403, r.reason === 'NO_SESSION' ? 'Not signed in' : 'Not authorised for this portal');
  if (role && !r.user.roles.includes(role)) throw new AuthError(403, 'Not allowed');
  return r.user;
}

export function authErrorResponse(e: unknown): Response | null {
  return e instanceof AuthError ? Response.json({ error: e.message }, { status: e.status }) : null;
}
