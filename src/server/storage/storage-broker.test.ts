import { describe, expect, it, vi } from "vitest";
import { AppApiError } from "../http";
import {
  assertUserOwnedStorageKey,
  buildUserStorageKey,
  clampSignedUrlTtl,
  StorageBrokerService,
  type ObjectMetadata,
  type ObjectStorageAdapter,
} from "./storage-broker";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const OBJ_UUID = "33333333-3333-4333-8333-333333333333";

function makeMockAdapter(): {
  adapter: ObjectStorageAdapter;
  spies: {
    createSignedUploadUrl: ReturnType<typeof vi.fn>;
    createSignedDownloadUrl: ReturnType<typeof vi.fn>;
    headObject: ReturnType<typeof vi.fn>;
    deleteObject: ReturnType<typeof vi.fn>;
  };
} {
  const createSignedUploadUrl = vi.fn(
    async ({ key, ttlSeconds }: { key: string; ttlSeconds: number }) =>
      `https://storage.example.test/put/${key}?ttl=${ttlSeconds}`,
  );
  const createSignedDownloadUrl = vi.fn(
    async ({
      key,
      ttlSeconds,
      downloadFilename,
    }: {
      key: string;
      ttlSeconds: number;
      downloadFilename?: string;
    }) =>
      `https://storage.example.test/get/${key}?ttl=${ttlSeconds}${downloadFilename ? `&dl=${downloadFilename}` : ""}`,
  );
  const headObject = vi.fn(
    async (): Promise<ObjectMetadata | null> => ({
      exists: true,
      contentLength: 2048,
      contentType: "image/png",
    }),
  );
  const deleteObject = vi.fn(async () => undefined);

  return {
    adapter: {
      createSignedUploadUrl,
      createSignedDownloadUrl,
      headObject,
      deleteObject,
    },
    spies: {
      createSignedUploadUrl,
      createSignedDownloadUrl,
      headObject,
      deleteObject,
    },
  };
}

describe("storage path isolation & builders", () => {
  it("builds deterministic user-scoped keys matching DB constraints", () => {
    const key = buildUserStorageKey({
      userId: USER_A,
      folder: "watermarks",
      extension: ".PNG",
      objectId: OBJ_UUID,
    });
    expect(key).toBe(`watermarks/${USER_A}/${OBJ_UUID}.png`);

    const thumbKey = buildUserStorageKey({
      userId: USER_A,
      folder: "thumbnails",
      extension: "webp",
      objectId: OBJ_UUID,
    });
    expect(thumbKey).toBe(`thumbnails/${USER_A}/${OBJ_UUID}.webp`);
  });

  it("rejects cross-user keys, wrong folder, and traversal attempts", () => {
    expect(() =>
      assertUserOwnedStorageKey(
        USER_A,
        "watermarks",
        `watermarks/${USER_B}/${OBJ_UUID}.png`,
      ),
    ).toThrowError(AppApiError);

    expect(() =>
      assertUserOwnedStorageKey(
        USER_A,
        "watermarks",
        `results/${USER_A}/${OBJ_UUID}.png`,
      ),
    ).toThrowError(AppApiError);

    expect(() =>
      assertUserOwnedStorageKey(
        USER_A,
        "watermarks",
        `watermarks/${USER_A}/../${USER_B}/${OBJ_UUID}.png`,
      ),
    ).toThrowError(AppApiError);

    expect(() =>
      assertUserOwnedStorageKey(
        USER_A,
        "watermarks",
        `watermarks/${USER_A}/%2e%2e/${OBJ_UUID}.png`,
      ),
    ).toThrowError(AppApiError);

    expect(() =>
      assertUserOwnedStorageKey(
        USER_A,
        "watermarks",
        `watermarks/${USER_A}/not-a-uuid.png`,
      ),
    ).toThrowError(AppApiError);
  });

  it("clamps signed URL TTL strictly between 5 and 15 minutes", () => {
    expect(clampSignedUrlTtl(30)).toBe(300);
    expect(clampSignedUrlTtl(600)).toBe(600);
    expect(clampSignedUrlTtl(7200)).toBe(900);
  });
});

describe("StorageBrokerService", () => {
  it("issues scoped signed upload URL and verifies prefix on head/download/delete", async () => {
    const { adapter, spies } = makeMockAdapter();
    const broker = new StorageBrokerService(adapter);

    const upload = await broker.issueSignedUploadUrl({
      userId: USER_A,
      folder: "watermarks",
      extension: "png",
      contentType: "image/png",
      ttlSeconds: 600,
    });

    expect(upload.storageKey.startsWith(`watermarks/${USER_A}/`)).toBe(true);
    expect(upload.storageKey.endsWith(".png")).toBe(true);
    expect(upload.expiresInSeconds).toBe(600);
    expect(spies.createSignedUploadUrl).toHaveBeenCalledTimes(1);

    const download = await broker.issueSignedDownloadUrl({
      userId: USER_A,
      folder: "watermarks",
      storageKey: upload.storageKey,
      downloadFilename: "brand logo.png",
      ttlSeconds: 450,
    });
    expect(download.expiresInSeconds).toBe(450);
    expect(download.url).toContain("dl=brand logo.png");

    await expect(
      broker.issueSignedDownloadUrl({
        userId: USER_B,
        folder: "watermarks",
        storageKey: upload.storageKey,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_STORAGE_KEY" });

    const head = await broker.headOwnedObject(
      USER_A,
      "watermarks",
      upload.storageKey,
    );
    expect(head?.exists).toBe(true);

    await broker.deleteOwnedObject(USER_A, "watermarks", upload.storageKey);
    expect(spies.deleteObject).toHaveBeenCalledWith(upload.storageKey);
  });
});

