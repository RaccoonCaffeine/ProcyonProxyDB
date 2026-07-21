import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { config } from "../config.js";
import { logger } from "../middleware/logger.js";

async function runMigrations() {
  logger.info("Iniciando migraciones...");
  const db = drizzle(config.DATABASE_URL);
  await migrate(db, { migrationsFolder: "./drizzle" });
  logger.info("Migraciones ejecutadas exitosamente");
  process.exit(0);
}

runMigrations().catch((error) => {
  logger.error({ error }, "Error ejecutando migraciones");
  process.exit(1);
});
