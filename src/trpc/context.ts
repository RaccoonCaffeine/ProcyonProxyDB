import type { Context as HonoContext } from "hono";
import { createPyonD1Client, type PyonD1Database } from "../db/client.js";
import { getSessionUser, type PyonSessionUser } from "../middleware/auth.js";
import { logger } from "../middleware/logger.js";
import {
	type PyonMediaStorageAdapter,
	PyonR2MediaStorageAdapter,
} from "../services/PyonMediaStorage.js";

export type Context = {
	db: PyonD1Database;
	media: PyonMediaStorageAdapter;
	env: Env;
	user: PyonSessionUser | null;
	logger: typeof logger;
};

/**
 * Contexto tRPC por request para Cloudflare Workers.
 */
export async function createContext(
	_opts: Record<string, unknown>,
	c?: HonoContext<{ Bindings: Env }>,
): Promise<Context> {
	if (!c?.env) {
		throw new Error("Binding Env de Cloudflare Workers no disponible en tRPC");
	}

	const db = createPyonD1Client(c.env.DB);
	const mediaBaseUrl =
		c.env.MEDIA_PUBLIC_URL || `${new URL(c.req.raw.url).origin}/media`;
	const media = new PyonR2MediaStorageAdapter(c.env.MEDIA_BUCKET, mediaBaseUrl);
	const session = await getSessionUser(c.req.raw, c.env, db);

	return {
		db,
		media,
		env: c.env,
		user: session?.user ?? null,
		logger,
	};
}
