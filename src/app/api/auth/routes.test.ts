import { describe, expect, it, vi } from "vitest";
import { GET as getSession } from "./session/route";
import { POST as postLogin } from "./login/route";
import { POST as postRegister } from "./register/route";
import { POST as postLogout } from "./logout/route";
import { GET as getOAuthCallback } from "@/app/auth/callback/route";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    getAll: () => [],
    set: vi.fn(),
  })),
}));

describe("Auth Route Handlers (T-004)", () => {
  it("GET /api/auth/session returns unauthenticated when no Supabase session exists", async () => {
    const res = await getSession();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ authenticated: false, user: null });
  });

  it("POST /api/auth/login returns 400 Indonesian envelope for invalid email/short password", async () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "bukan-email", password: "123" }),
    });
    const res = await postLogin(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(typeof json.error?.message).toBe("string");
  });

  it("POST /api/auth/register returns 400 Indonesian envelope for missing display_name", async () => {
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: "",
        email: "user@example.com",
        password: "password123",
      }),
    });
    const res = await postRegister(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error?.code).toBe("VALIDATION_ERROR");
  });

  it("POST /api/auth/logout rejects unauthenticated calls with 401", async () => {
    const req = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "global" }),
    });
    const res = await postLogout(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error?.code).toBe("UNAUTHORIZED");
  });

  it("GET /auth/callback redirects to /login?error=oauth when code is missing", async () => {
    const req = new Request("http://localhost:3000/auth/callback");
    const res = await getOAuthCallback(req);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth");
  });
});

