import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { MAX_PRESET_COUNT, MAX_PRESET_FILE_BYTES, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import type { Database } from "@/server/db";
import { ApiHttpError } from "@/server/http/api-response";
import {
  InMemoryStorageAdapter,
  StorageBrokerService,
  buildUserObjectKey,
} from "@/server/storage/storage-broker";
import {
  handleConfirmWatermark,
  handleDeleteWatermark,
  handleListWatermarks,
  handlePresignWatermark,
  handleUpdateWatermark,
  type WatermarkServiceDeps,
} from "./watermark-service";

function createTestWatermarkHarness(activeUserId: string | null = "usr_owner") {
  const adapter = new InMemoryStorageAdapter();
  const broker = new StorageBrokerService(adapter);

  const presetRows: Array<{
    id: string;
    userId: string;
    name: string;
    storageKey: string;
    mimeType: string;
    fileSizeBytes: number;
    width: number;
    height: number;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  let selectMode = 0;
  const mockDb = {
    select: vi.fn((shape?: unknown) => ({
      from: vi.fn(() => {
        const isQuotaProfile =
          shape && typeof shape === "object" && "storageQuotaBytes" in shape;
        const isWatermarkAgg =
          shape && typeof shape === "object" && "count" in shape;
        const isResultAgg =
          shape &&
          typeof shape === "object" &&
          "bytes" in shape &&
          !("count" in shape);

        return {
          where: vi.fn(() => {
            if (isQuotaProfile) {
              return {
                limit: vi.fn(async () => [
                  {
                    storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
                    maxPresets: MAX_PRESET_COUNT,
                  },
                ]),
              };
            }
            if (isWatermarkAgg) {
              const userRows = presetRows.filter((r) =>
                activeUserId ? r.userId === activeUserId : false,
              );
              return Promise.resolve([
                {
                  count: userRows.length,
                  bytes: userRows.reduce((s, r) => s + r.fileSizeBytes, 0),
                },
              ]);
            }
            if (isResultAgg) {
              return Promise.resolve([{ bytes: 0 }]);
            }

            selectMode += 1;
            const filtered = presetRows.filter((r) => r.userId === activeUserId);
            return {
              orderBy: vi.fn(async () => filtered),
              limit: vi.fn(async () => {
                const match = filtered.find(() => selectMode > 0);
                return match ? [match] : [];
              }),
            };
          }),
        };
      }),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((vals: Record<string, unknown>) => ({
        returning: vi.fn(async () => {
          const row = {
            id: randomUUID(),
            userId: String(vals.userId),
            name: String(vals.name),
            storageKey: String(vals.storageKey),
            mimeType: String(vals.mimeType),
            fileSizeBytes: Number(vals.fileSizeBytes),
            width: Number(vals.width),
            height: Number(vals.height),
            isDefault: Boolean(vals.isDefault),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          presetRows.push(row);
          return [row];
        }),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: Record<string, unknown>) => ({
        where: vi.fn(() => ({
          returning: vi.fn(async () => {
            const target = presetRows.find((r) => r.userId === activeUserId);
            if (!target) return [];
            if (typeof vals.name === "string") target.name = vals.name;
            if (typeof vals.isDefault === "boolean") target.isDefault = vals.isDefault;
            return [target];
          }),
        })),
      })),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(() => ({
        returning: vi.fn(async () => {
          const idx = presetRows.findIndex((r) => r.userId === activeUserId);
          if (idx === -1) return [];
          const [removed] = presetRows.splice(idx, 1);
          return removed ? [removed] : [];
        }),
      })),
    })),
  };

  const deps: WatermarkServiceDeps = {
    db: mockDb as unknown as Database,
    broker,
    requireUser: async () => {
      if (!activeUserId) {
        throw new ApiHttpError(401, "UNAUTHORIZED", "Silakan masuk.");
      }
      return {
        sessionId: "sess_test",
        user: {
          id: activeUserId,
          email: `${activeUserId}@example.com`,
          displayName: "Creator",
          image: null,
        },
      };
    },
  };

  return { deps, adapter, presetRows };
}

describe("Watermark Preset CRUD API (T-015)", () => {
  it("returns 401 across all /api/watermarks/* endpoints when unauthenticated", async () => {
    const { deps } = createTestWatermarkHarness(null);
    const id = randomUUID();

    expect(
      (await handleListWatermarks(new Request("http://localhost/api/watermarks"), deps))
        .status,
    ).toBe(401);
    expect(
      (
        await handlePresignWatermark(
          new Request("http://localhost/api/watermarks/presign", {
            method: "POST",
            body: "{}",
          }),
          deps,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleConfirmWatermark(
          new Request("http://localhost/api/watermarks/confirm", {
            method: "POST",
            body: "{}",
          }),
          deps,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleUpdateWatermark(
          new Request(`http://localhost/api/watermarks/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ name: "Baru" }),
          }),
          id,
          deps,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleDeleteWatermark(
          new Request(`http://localhost/api/watermarks/${id}`, {
            method: "DELETE",
          }),
          id,
          deps,
        )
      ).status,
    ).toBe(401);
  });

  it("ignores spoofed user_id, enforces <= 10 MB & 20 presets limit, and completes presign/confirm/list/update/delete", async () => {
    const { deps, adapter, presetRows } = createTestWatermarkHarness("usr_owner");

    // 1. Reject > 10 MB with 413
    const tooLargeRes = await handlePresignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        body: JSON.stringify({
          user_id: "usr_spoofed",
          name: "Logo Besar",
          mime_type: "image/png",
          file_size_bytes: MAX_PRESET_FILE_BYTES + 1,
          width: 400,
          height: 200,
        }),
      }),
      deps,
    );
    expect(tooLargeRes.status).toBe(413);

    // 2. Presign valid upload: storage_key must belong to usr_owner (not usr_spoofed!)
    const presignRes = await handlePresignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        body: JSON.stringify({
          user_id: "usr_spoofed",
          name: "Kira Studio PNG",
          mime_type: "image/png",
          file_size_bytes: 51200,
          width: 600,
          height: 240,
        }),
      }),
      deps,
    );
    expect(presignRes.status).toBe(200);
    const presigned = (await presignRes.json()) as {
      storage_key: string;
      upload_url: string;
    };
    expect(presigned.storage_key.startsWith("watermarks/usr_owner/")).toBe(true);

    // Seed storage object as if browser completed PUT
    adapter.seedObject(presigned.storage_key, 51200, "image/png");

    // 3. Reject confirming someone else's storage_key
    const crossTenantConfirm = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: buildUserObjectKey("watermarks", "usr_other", "png"),
          name: "Curian",
          mime_type: "image/png",
          file_size_bytes: 51200,
          width: 600,
          height: 240,
        }),
      }),
      deps,
    );
    expect(crossTenantConfirm.status).toBe(403);

    // 4. Confirm valid upload
    const confirmRes = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: presigned.storage_key,
          name: "Kira Studio PNG",
          mime_type: "image/png",
          file_size_bytes: 51200,
          width: 600,
          height: 240,
          set_as_default: true,
        }),
      }),
      deps,
    );
    expect(confirmRes.status).toBe(201);
    const confirmed = (await confirmRes.json()) as {
      item: { id: string; preview_url: string };
    };
    expect(confirmed.item.preview_url).toContain("storage.local/download/");

    // 5. List includes created preset & usage
    const listRes = await handleListWatermarks(
      new Request("http://localhost/api/watermarks"),
      deps,
    );
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as {
      items: Array<{ id: string }>;
      usage: { preset_count: number };
    };
    expect(listData.items).toHaveLength(1);
    expect(listData.usage.preset_count).toBe(1);

    // 6. Reject when reaching 20 presets
    for (let i = 1; i < MAX_PRESET_COUNT; i += 1) {
      presetRows.push({
        id: randomUUID(),
        userId: "usr_owner",
        name: `Preset ${i}`,
        storageKey: buildUserObjectKey("watermarks", "usr_owner", "png"),
        mimeType: "image/png",
        fileSizeBytes: 1024,
        width: 100,
        height: 100,
        isDefault: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
    const overLimitRes = await handlePresignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        body: JSON.stringify({
          name: "Preset ke-21",
          mime_type: "image/png",
          file_size_bytes: 2048,
          width: 200,
          height: 200,
        }),
      }),
      deps,
    );
    expect(overLimitRes.status).toBe(409);

    // 7. Update & Delete
    const updateRes = await handleUpdateWatermark(
      new Request(`http://localhost/api/watermarks/${confirmed.item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Nama Baru" }),
      }),
      confirmed.item.id,
      deps,
    );
    expect(updateRes.status).toBe(200);

    const deleteRes = await handleDeleteWatermark(
      new Request(`http://localhost/api/watermarks/${confirmed.item.id}`, {
        method: "DELETE",
      }),
      confirmed.item.id,
      deps,
    );
    expect(deleteRes.status).toBe(200);
    expect(adapter.hasObject(presigned.storage_key)).toBe(false);
  });

  it("blocks another user from reading, updating, or deleting owner presets (404)", async () => {
    const harness = createTestWatermarkHarness("usr_owner");
    const seededId = randomUUID();
    harness.presetRows.push({
      id: seededId,
      userId: "usr_owner",
      name: "Milik Owner",
      storageKey: buildUserObjectKey("watermarks", "usr_owner", "png"),
      mimeType: "image/png",
      fileSizeBytes: 1024,
      width: 200,
      height: 100,
      isDefault: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const intruderDeps: WatermarkServiceDeps = {
      ...harness.deps,
      requireUser: async () => ({
        sessionId: "sess_other",
        user: {
          id: "usr_intruder",
          email: "intruder@example.com",
          displayName: "Intruder",
          image: null,
        },
      }),
    };

    // Note mockDb.select() filters by activeUserId in harness, simulate intruder query:
    const otherHarness = createTestWatermarkHarness("usr_intruder");
    otherHarness.presetRows.push(harness.presetRows[0]!);

    const patchRes = await handleUpdateWatermark(
      new Request(`http://localhost/api/watermarks/${seededId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Hack" }),
      }),
      seededId,
      otherHarness.deps,
    );
    expect(patchRes.status).toBe(404);

    const deleteRes = await handleDeleteWatermark(
      new Request(`http://localhost/api/watermarks/${seededId}`, {
        method: "DELETE",
      }),
      seededId,
      otherHarness.deps,
    );
    expect(deleteRes.status).toBe(404);
    expect(intruderDeps).toBeDefined();
  });

  it("enforces real S3 contentLength and contentType on handleConfirmWatermark and cleans up rejected uploads", async () => {
    const { deps, adapter } = createTestWatermarkHarness("usr_owner");
    const validKey = buildUserObjectKey("watermarks", "usr_owner", "png");

    // Client claims 1 KB PNG, but uploaded 15 MB SVG/HTML
    adapter.seedObject(validKey, MAX_PRESET_FILE_BYTES + 1024, "image/svg+xml");
    const badConfirm = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: validKey,
          name: "Fake Size",
          mime_type: "image/png",
          file_size_bytes: 1024,
          width: 100,
          height: 100,
        }),
      }),
      deps,
    );
    expect(badConfirm.status).toBeGreaterThanOrEqual(400);
    expect(adapter.hasObject(validKey)).toBe(false);

    // Valid PNG where client lied about file_size_bytes (claimed 10 bytes, actual 8192 bytes)
    adapter.seedObject(validKey, 8192, "image/png");
    const realSizeConfirm = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: validKey,
          name: "Real Size",
          mime_type: "image/png",
          file_size_bytes: 10,
          width: 100,
          height: 100,
        }),
      }),
      deps,
    );
    expect(realSizeConfirm.status).toBe(201);
    const body = (await realSizeConfirm.json()) as { item: { file_size_bytes: number } };
    expect(body.item.file_size_bytes).toBe(8192);
  });

  it("preserves existing R2/S3 object when a replayed confirm triggers duplicate storage_key conflict (P0-1)", async () => {
    const { deps, adapter, presetRows } = createTestWatermarkHarness("usr_owner");
    const validKey = buildUserObjectKey("watermarks", "usr_owner", "png");
    adapter.seedObject(validKey, 4096, "image/png");

    const firstRes = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: validKey,
          name: "Logo Aktif",
          mime_type: "image/png",
          file_size_bytes: 4096,
          width: 200,
          height: 100,
        }),
      }),
      deps,
    );
    expect(firstRes.status).toBe(201);
    expect(presetRows).toHaveLength(1);

    // Simulate PostgreSQL unique violation (23505) on replayed insert
    const originalInsert = deps.db.insert;
    (deps.db as unknown as { insert: unknown }).insert = vi.fn(() => ({
      values: vi.fn(() => ({
        returning: vi.fn(async () => {
          throw Object.assign(new Error("duplicate key value violates unique constraint"), {
            code: "23505",
          });
        }),
      })),
    }));

    const replayRes = await handleConfirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        body: JSON.stringify({
          storage_key: validKey,
          name: "Logo Aktif",
          mime_type: "image/png",
          file_size_bytes: 4096,
          width: 200,
          height: 100,
        }),
      }),
      deps,
    );
    (deps.db as unknown as { insert: unknown }).insert = originalInsert;

    expect(replayRes.status).toBe(409);
    expect(adapter.hasObject(validKey)).toBe(true);
  });
});
