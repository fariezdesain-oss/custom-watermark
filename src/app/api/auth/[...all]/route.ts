import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";

export function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}

export function PATCH(request: Request) {
  return toNextJsHandler(getAuth()).PATCH(request);
}

export function PUT(request: Request) {
  return toNextJsHandler(getAuth()).PUT(request);
}

export function DELETE(request: Request) {
  return toNextJsHandler(getAuth()).DELETE(request);
}
