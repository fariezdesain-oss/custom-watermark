import { handleLogout } from "@/server/auth/auth-handlers";

export async function POST(request: Request) {
  return handleLogout(request);
}
