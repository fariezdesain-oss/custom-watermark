import { handleLogin } from "@/server/auth/auth-handlers";

export async function POST(request: Request) {
  return handleLogin(request);
}
