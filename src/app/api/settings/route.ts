import {
  handleGetSettings,
  handlePatchSettings,
} from "@/server/settings/settings-service";

export async function GET(request: Request) {
  return handleGetSettings(request);
}

export async function PATCH(request: Request) {
  return handlePatchSettings(request);
}
