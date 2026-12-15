"use server";

import { getAllEmployees } from "@/app/api";

export async function GET() {
  const res = await getAllEmployees();
  return Response.json(res);
}
