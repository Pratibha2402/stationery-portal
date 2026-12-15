import { getEmployeeByUsername } from "@/app/api";

export async function GET(
  request: Request,
  { params }: { params: { username: string } }
) {
  const res = await getEmployeeByUsername(params.username);
  return Response.json(res);
}
