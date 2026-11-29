import { NextResponse } from "next/server";
import type { z } from "zod";

export class AppApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "AppApiError";
    this.code = code;
    this.status = status;
  }
}

export function apiError(code: string, message: string, status: number) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status }
  );
}

export function handleRouteError(err: unknown) {
  if (err instanceof AppApiError) {
    return apiError(err.code, err.message, err.status);
  }
  console.error("[API_ERROR]", err);
  return apiError(
    "INTERNAL_SERVER_ERROR",
    "Terjadi kesalahan internal pada server. Silakan coba lagi.",
    500
  );
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppApiError(
      "INVALID_JSON",
      "Format JSON pada permintaan tidak valid.",
      400
    );
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new AppApiError(
      "VALIDATION_ERROR",
      firstIssue?.message ?? "Data permintaan tidak valid.",
      400
    );
  }

  return parsed.data;
}

