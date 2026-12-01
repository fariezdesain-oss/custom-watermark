import { handleRegister } from "@/server/auth/auth-handlers";

export async function POST(request: Request) {
  return handleRegister(request);
}
