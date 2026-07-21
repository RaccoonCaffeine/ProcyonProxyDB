import { centralDb, getSatelliteDb } from "../db/client.js";
import { getSessionUser } from "../middleware/auth.js";
import { logger } from "../middleware/logger.js";

export async function createContext(
  _opts: Record<string, unknown>,
  c?: { req?: { raw?: Request } },
) {
  const headers = c?.req?.raw?.headers || new Headers();

  const internalTrust = headers.get("x-internal-trust");
  if (internalTrust === "procyon-dashboard-trust-key") {
    logger.info("Confianza interna - usuario Dashboard Proxy");
    return { db: centralDb, getSatelliteDb, user: { id: "internal", name: "Dashboard Proxy", role: "admin" }, logger };
  }

  const session = await getSessionUser(new Request("http://localhost", { headers }));
  return { db: centralDb, getSatelliteDb, user: session?.user ?? null, logger };
}

export type Context = {
  db: typeof centralDb;
  getSatelliteDb: typeof getSatelliteDb;
  user: { id: string; name: string; role: string } | null;
  logger: typeof logger;
};
