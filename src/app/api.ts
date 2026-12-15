"use server";

import { EmployeeMaster } from "@/models";

export async function getAllEmployees() {
  try {
    const employees = await EmployeeMaster.findAll();
    return JSON.parse(JSON.stringify(employees));
  } catch (e: any) {
    console.error(e);
    return { errorMessage: e?.message || "Something went wrong!", statusCode: "1" };
  }
}

/**
 * Returns the employee, or null when the username is not in M_EMPLOYEE_ALL.
 * Database errors are NOT swallowed any more: they propagate, so a connection or
 * permission problem shows its real message instead of "Cannot read properties of undefined".
 *
 * Removed from your original: the SAP address lookup (SAPMASTERDATA.SAP_EMPLOYEE_BASIC_DETAILS_IOCL).
 * The stationery portal does not use it, and it made every request depend on another schema.
 */
export async function getEmployeeByUsername(username: string) {
  const employee = await EmployeeMaster.findOne({ where: { username } });
  if (!employee) return null;
  return JSON.parse(JSON.stringify(employee));
}
