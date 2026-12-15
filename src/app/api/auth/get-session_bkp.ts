"use server";
import { getEmployeeByUsername } from "@/app/api";
import { headers } from "next/headers";
import getCentralSession from "./central-session";


export async function getMainSession() {
  const headersList = await headers();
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
    const session = { status: "VALID", user };

    return session;
  } else {
    return null;
  }
}

export async function getSession() {
  const session = await getMainSession();

  if (!session?.user) {
    return session;
  }

  const empNo = String(session.user.empNo ?? session.user.username ?? "");
  const grade = String(session.user.grade ?? "");
console.log(" I am in getsession page getSession: empNo", empNo, "grade", grade);


  return {
    ...session,
    user: {
      ...session.user,
          },
  };
}

