import { handleGetSession } from "@/server/auth/auth-handlers";

export async function GET(request: Request) {
  return handleGetSession(request);
}
