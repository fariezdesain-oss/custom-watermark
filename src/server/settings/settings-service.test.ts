import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { MAX_PRESET_COUNT, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import { settingsToWatermarkConfig } from "@/core/domain/settings-mapper";
import type { Database } from "@/server/db";
import { ApiHttpError } from "@/server/http/api-response";
import {
  handleGetSettings,
  handlePatchSettings,
  resolveEditorBootstrap,
  type SettingsServiceDeps,
} from "./settings-service";

function createSettingsHarness(initialUserId: string | null = "usr_settings") {
  let activeUserId = initialUserId;

  const profileStore = new Map<
    string,
    {
      id: string;
      email: string;
      displayName: string | null;
      avatarUrl: string | null;
      storageQuotaBytes: number;
      maxPresets: number;
    }
  >();

  const settingsStore = new Map<
    string,
    {
      userId: string;
      theme: string;
      defaultWatermarkId: string | null;
      defaultMode: string;
      defaultPositionPreset: string;
      defaultXRatio: string;
      defaultYRatio: string;
      defaultScalePercent: string;
      defaultOpacity: number;
      defaultMarginPercent: string;
      defaultRotationDeg: string;
      defaultTileSpacingPercent: string;
      defaultImageFormat: string;
    }
  >();

  const watermarkOwners = new Map<string, string>();

  const createWhereResult = <T>(rowsFn: () => T[]) => {
    const p = Promise.resolve(rowsFn());
    return {
      limit: vi.fn(async (n: number) => rowsFn().slice(0, n)),
      then: p.then.bind(p),
      catch: p.catch.bind(p),
      finally: p.finally.bind(p),
    };
  };

  let selectCall = 0;

  const mockDb = {
    insert: vi.fn(() => ({
      values: vi.fn((vals: Record<string, unknown>) => ({
        onConflictDoNothing: vi.fn(async () => {
          if ("email" in vals) {
            const id = String(vals.id);
            if (!profileStore.has(id)) {
              profileStore.set(id, {
                id,
                email: String(vals.email),
                displayName: (vals.displayName as string | null) ?? null,
                avatarUrl: (vals.avatarUrl as string | null) ?? null,
                storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
                maxPresets: MAX_PRESET_COUNT,
              });
            }
          } else if ("userId" in vals) {
            const uid = String(vals.userId);
            if (!settingsStore.has(uid)) {
              settingsStore.set(uid, {
                userId: uid,
                theme: "system",
                defaultWatermarkId: null,
                defaultMode: "single",
                defaultPositionPreset: "bottom-right",
                defaultXRatio: "0.9000",
                defaultYRatio: "0.9000",
                defaultScalePercent: "20.00",
                defaultOpacity: 75,
                defaultMarginPercent: "4.00",
                defaultRotationDeg: "0.00",
                defaultTileSpacingPercent: "25.00",
                defaultImageFormat: "png",
              });
            }
          }
          return [];
        }),
      })),
    })),
    select: vi.fn((shape?: Record<string, unknown>) => ({
      from: vi.fn(() => ({
        where: vi.fn(() => {
          if (shape && "storageQuotaBytes" in shape) {
            const prof = activeUserId ? profileStore.get(activeUserId) : null;
            return createWhereResult(() => (prof ? [prof] : []));
          }
          if (shape && "count" in shape && "bytes" in shape) {
            return createWhereResult(() => [{ count: 1, bytes: 2048 }]);
          }
          if (shape && "id" in shape && Object.keys(shape).length === 1) {
            return createWhereResult(() => {
              for (const [wid, owner] of watermarkOwners.entries()) {
                if (owner === activeUserId) return [{ id: wid }];
              }
              return [];
            });
          }

          selectCall += 1;
          const uid = activeUserId ?? "";
          if (selectCall % 2 === 1) {
            const prof = profileStore.get(uid);
            return createWhereResult(() => (prof ? [prof] : []));
          }
          const st = settingsStore.get(uid);
          return createWhereResult(() => (st ? [st] : []));
        }),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((patch: Record<string, unknown>) => ({
        where: vi.fn(async () => {
          const uid = activeUserId ?? "";
          if ("displayName" in patch) {
            const prof = profileStore.get(uid);
            if (prof) prof.displayName = patch.displayName as string | null;
          }
          if ("theme" in patch || "defaultMode" in patch || "defaultOpacity" in patch) {
            const st = settingsStore.get(uid);
            if (st) {
              Object.assign(st, patch);
            }
          }
          return [];
        }),
      })),
    })),
  } as unknown as Database;

  const deps: SettingsServiceDeps = {
    db: mockDb,
    requireUser: async () => {
      if (!activeUserId) {
        throw new ApiHttpError(401, "UNAUTHORIZED", "Silakan login terlebih dahulu.");
      }
      return {
        sessionId: "sess_test",
        user: {
          id: activeUserId,
          email: `${activeUserId}@studio.id`,
          displayName: "Kreator Anime",
          image: null,
        },
      };
    },
  };

  return {
    deps,
    watermarkOwners,
    setActiveUser: (uid: string | null) => {
      activeUserId = uid;
    },
  };
}

describe("settings-service (/api/settings) T-019", () => {
  it("menolak GET dan PATCH saat belum login (401)", async () => {
    const { deps } = createSettingsHarness(null);

    const getRes = await handleGetSettings(
      new Request("http://localhost:3000/api/settings"),
      deps,
    );
    expect(getRes.status).toBe(401);

    const patchRes = await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ theme: "dark" }),
      }),
      deps,
    );
    expect(patchRes.status).toBe(401);
  });

  it("memuat profil + default watermark via GET, memperbarui via PATCH, dan memetakan ke config editor", async () => {
    const { deps, watermarkOwners } = createSettingsHarness("usr_rina");
    const ownedWatermarkId = randomUUID();
    watermarkOwners.set(ownedWatermarkId, "usr_rina");

    const getRes = await handleGetSettings(
      new Request("http://localhost:3000/api/settings"),
      deps,
    );
    expect(getRes.status).toBe(200);
    const initial = (await getRes.json()) as {
      profile: { email: string; display_name: string };
      settings: { default_mode: string; theme: string };
      usage: { preset_count: number };
    };
    expect(initial.profile.email).toBe("usr_rina@studio.id");
    expect(initial.usage.preset_count).toBe(1);

    const patchRes = await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: "Rina Studio Baru",
          theme: "dark",
          default_mode: "tiling",
          default_position_preset: "center",
          default_scale_percent: 30,
          default_opacity: 85,
          default_image_format: "webp",
          default_watermark_id: ownedWatermarkId,
        }),
      }),
      deps,
    );
    expect(patchRes.status).toBe(200);
    const updated = (await patchRes.json()) as {
      profile: { display_name: string };
      settings: Parameters<typeof settingsToWatermarkConfig>[0];
    };
    expect(updated.profile.display_name).toBe("Rina Studio Baru");
    expect(updated.settings.theme).toBe("dark");

    const editorConfig = settingsToWatermarkConfig(updated.settings);
    expect(editorConfig.mode).toBe("tiling");
    expect(editorConfig.positionPreset).toBe("center");
    expect(editorConfig.scalePercent).toBe(30);
    expect(editorConfig.opacity).toBe(85);
    expect(editorConfig.imageFormat).toBe("webp");
  });

  it("menolak default_watermark_id milik akun lain (404)", async () => {
    const { deps, watermarkOwners } = createSettingsHarness("usr_attacker");
    const victimWatermark = randomUUID();
    watermarkOwners.set(victimWatermark, "usr_victim");

    const patchRes = await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          default_watermark_id: victimWatermark,
        }),
      }),
      deps,
    );
    expect(patchRes.status).toBe(404);
  });

  it("preserves explicit zero settings values and aligns 5-100 scale, 0-100 opacity, 0-20 margin, and 5-100 tile spacing (P1-4, P1-5)", async () => {
    const { deps } = createSettingsHarness("usr_zero");

    const zeroConfig = settingsToWatermarkConfig({
      theme: "system",
      default_watermark_id: null,
      default_mode: "single",
      default_position_preset: "custom",
      default_x_ratio: 0,
      default_y_ratio: 0,
      default_scale_percent: 100,
      default_opacity: 0,
      default_margin_percent: 0,
      default_rotation_deg: 0,
      default_tile_spacing_percent: 5,
      default_image_format: "png",
    });
    expect(zeroConfig.xRatio).toBe(0);
    expect(zeroConfig.yRatio).toBe(0);
    expect(zeroConfig.scalePercent).toBe(100);
    expect(zeroConfig.opacity).toBe(0);
    expect(zeroConfig.marginPercent).toBe(0);

    const validBoundaryRes = await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          default_scale_percent: 100,
          default_opacity: 0,
          default_margin_percent: 20,
          default_tile_spacing_percent: 100,
        }),
      }),
      deps,
    );
    expect(validBoundaryRes.status).toBe(200);

    const outOfRangeRes = await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          default_margin_percent: 25,
          default_tile_spacing_percent: 200,
        }),
      }),
      deps,
    );
    expect(outOfRangeRes.status).toBe(400);
  });

  it("returns accountDefaultConfig from resolveEditorBootstrap so Reset Posisi honors saved center preset even with URL config", async () => {
    const { deps } = createSettingsHarness("usr_center");

    await handlePatchSettings(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          default_mode: "single",
          default_position_preset: "center",
          default_rotation_deg: 18,
        }),
      }),
      deps,
    );

    const bootstrap = await resolveEditorBootstrap(
      {
        id: "usr_center",
        email: "usr_center@studio.id",
        displayName: "Center Studio",
        image: null,
      },
      { config: JSON.stringify({ positionPreset: "top-left", xRatio: 0.1, yRatio: 0.1 }) },
      deps.db,
    );

    expect(bootstrap.initialConfig?.positionPreset).toBe("top-left");
    expect(bootstrap.accountDefaultConfig?.positionPreset).toBe("center");
    expect(bootstrap.accountDefaultConfig?.rotationDeg).toBe(18);
  });
});
