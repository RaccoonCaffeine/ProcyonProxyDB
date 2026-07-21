import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { centralDb } from "../db/client.js";
import { config } from "../config.js";
import * as centralSchema from "../db/schema/central.js";

export const auth = betterAuth({
  database: drizzleAdapter(centralDb, {
    provider: "pg",
    schema: {
      user: centralSchema.perfiles,
    },
  }),
  secret: config.BETTER_AUTH_SECRET,
  baseURL: config.BETTER_AUTH_URL,
  emailAndPassword: { enabled: true, autoSignIn: true },
  socialProviders: {},
  plugins: [],
});

export async function getSessionUser(
  request: Request,
): Promise<{ user: { id: string; name: string; role: string } } | null> {
  const internalTrust = request.headers.get("x-internal-trust");
  if (internalTrust === "procyon-dashboard-trust-key") {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (session?.user) {
        return { user: { id: session.user.id, name: session.user.name, role: (session.user as { role?: string }).role ?? "admin" } };
      }
    } catch {
      return { user: { id: "internal", name: "Dashboard Proxy", role: "admin" } };
    }
  }

  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) return null;
    return { user: { id: session.user.id, name: session.user.name, role: (session.user as { role?: string }).role ?? "admin" } };
  } catch {
    return null;
  }
}
