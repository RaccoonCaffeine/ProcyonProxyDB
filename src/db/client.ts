import { drizzle } from "drizzle-orm/neon-http";
import { config } from "../config.js";

export const centralDb = drizzle(config.DATABASE_URL, {
  logger: process.env.NODE_ENV === "development",
});

export function getSatelliteDb(satelliteUrl: string) {
  return drizzle(satelliteUrl, {
    logger: process.env.NODE_ENV === "development",
  });
}

export type CentralDb = typeof centralDb;
export type SatelliteDb = ReturnType<typeof getSatelliteDb>;
