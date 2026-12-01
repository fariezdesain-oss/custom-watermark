import { MAX_PRESET_COUNT, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import { getDb, profiles, userSettings, type Database } from "@/server/db";

export interface ProvisionUserInput {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
}

/**
 * Idempotently provisions default `profiles` (250 MB quota, 20 presets) and `user_settings`
 * rows for a newly created Better Auth user.
 */
export async function ensureUserProfileAndSettings(
  userInput: ProvisionUserInput,
  dbClient: Database = getDb(),
): Promise<void> {
  await dbClient
    .insert(profiles)
    .values({
      id: userInput.id,
      email: userInput.email,
      displayName: userInput.name ?? null,
      avatarUrl: userInput.image ?? null,
      storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
      maxPresets: MAX_PRESET_COUNT,
    })
    .onConflictDoNothing({ target: profiles.id });

  await dbClient
    .insert(userSettings)
    .values({
      userId: userInput.id,
    })
    .onConflictDoNothing({ target: userSettings.userId });
}
