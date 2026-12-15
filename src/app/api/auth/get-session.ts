"use server";
import { getEmployeeByUsername } from "@/app/api";
import { headers } from "next/headers";
import getCentralSession from "./central-session";
import { Role } from "@/models";
import { usernameVariants } from "@/lib/identity";

/** null = no valid central session. { status:"VALID", user:null } = signed in centrally but not in M_EMPLOYEE_ALL. */
export async function getMainSession() {
  const headersList = await headers(); // async in Next 16
  const ipAddress =
    headersList.get("x-forwarded-for") ||
    headersList.get("socket.remoteAddress");
  const response = await getCentralSession({
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      ipAddress:
        process.env.NODE_ENV === "development"
          ? process.env.LOCALHOST_IP
          : ipAddress,
    }),
    cache: "no-store",
  });

  if (
    response.status === "SUCCESS" &&
    response.session?.status === "VALID" &&
    response.session?.username
  ) {
    const user = await getEmployeeByUsername(response.session.username);
    return { status: "VALID", user };
  }
  return null;
}

async function roleNames(where: { actorType: string; actor: string | string[] }): Promise<string[]> {
  const rows = await Role.findAll({ where });
  return rows.map((r) => r.roleName);
}

export async function getSession() {
  const session = await getMainSession();
  if (!session?.user) return session;

  const user = session.user;
  let roles: string[] = [];
  try {
    roles = [
      ...(await roleNames({ actorType: "user", actor: usernameVariants(user.username) })),
      ...(user.departmentCodeUnique
        ? await roleNames({ actorType: "department", actor: String(user.departmentCodeUnique) })
        : []),
    ];
  } catch (e) {
    // e.g. APP_ROLE table missing. Users still get in as plain USER; admins will not get ADMIN.
    console.error("!!! COULD NOT READ ROLES from APP_ROLE (table missing in this DB user's schema? sql/03_app_role.sql):", e);
  }
  return { ...session, user: { ...user, roles } };
}
