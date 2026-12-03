import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema, type Database } from "@/server/db";
import { ensureUserProfileAndSettings } from "./provision";

export interface AuthConfigOptions {
  db?: Database;
  secret?: string;
  baseURL?: string;
  googleClientId?: string;
  googleClientSecret?: string;
}

/**
 * Creates a configured Better Auth instance backed by Neon PostgreSQL + Drizzle ORM.
 */
export function createAuth(options: AuthConfigOptions = {}) {
  const targetDb = options.db ?? getDb();
  const baseURL =
    options.baseURL ??
    process.env.BETTER_AUTH_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";
  const secret = options.secret ?? process.env.BETTER_AUTH_SECRET;
  const googleClientId =
    options.googleClientId ?? process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret =
    options.googleClientSecret ?? process.env.GOOGLE_CLIENT_SECRET;

  const hasGoogleOAuth = Boolean(googleClientId && googleClientSecret);
  const trustedOrigins = Array.from(
    new Set(
      [
        baseURL,
        process.env.BETTER_AUTH_URL,
        process.env.NEXT_PUBLIC_APP_URL,
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
        process.env.VERCEL_BRANCH_URL
          ? `https://${process.env.VERCEL_BRANCH_URL}`
          : undefined,
      ].filter((origin): origin is string => Boolean(origin && origin.trim())),
    ),
  );

  return betterAuth({
    appName: "Watermark Studio",
    baseURL,
    trustedOrigins,
    secret,
    database: drizzleAdapter(targetDb, {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
    },
    ...(hasGoogleOAuth
      ? {
          socialProviders: {
            google: {
              clientId: googleClientId as string,
              clientSecret: googleClientSecret as string,
            },
          },
        }
      : {}),
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        strategy: "compact",
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            await ensureUserProfileAndSettings(
              {
                id: createdUser.id,
                email: createdUser.email,
                name: createdUser.name,
                image: createdUser.image,
              },
              targetDb,
            );
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type AppAuth = ReturnType<typeof createAuth>;

let cachedAuth: AppAuth | null = null;

/**
 * Returns the memoized Better Auth singleton for runtime request handling.
 * Lazy initialization prevents Next.js static build analysis from requiring DB env vars.
 */
export function getAuth(): AppAuth {
  if (!cachedAuth) {
    cachedAuth = createAuth();
  }
  return cachedAuth;
}
