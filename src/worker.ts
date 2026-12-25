import { trpcServer } from "@hono/trpc-server";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createPyonD1Client } from "./db/client.js";
import { mediaAssets, user } from "./db/schema/d1.js";
import { createPyonAuth, getSessionUser } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { logger, pyonRequestLogger } from "./middleware/logger.js";
import {
	PyonMediaValidationError,
	PyonR2MediaStorageAdapter,
} from "./services/PyonMediaStorage.js";
import {
	recordPyonAuditLog,
	resolvePyonMembership,
} from "./services/PyonPermissionsService.js";
import { createContext } from "./trpc/context.js";
import { appRouter } from "./trpc/router.js";
import { mercadopagoWebhookRouter } from "./webhooks/mercadopago.js";
import { resendWebhookRouter } from "./webhooks/resend.js";

const app = new Hono<{ Bindings: Env }>();

// ── Middleware global ───────────────────────────────────────────────────────
app.use("*", pyonRequestLogger);
app.use(
	"*",
	cors({
		origin: (origin, c) => {
			const allowed = (c.env.CORS_ORIGIN || "")
				.split(",")
				.map((o: string) => o.trim())
				.filter(Boolean);
			if (!origin) return allowed[0] ?? "*";
			return allowed.includes(origin) ? origin : (allowed[0] ?? "");
		},
		credentials: true,
		allowHeaders: ["Content-Type", "Authorization", "x-internal-trust"],
		allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
	}),
);
app.onError(errorHandler);
app.notFound(notFoundHandler);

// ── Health check ────────────────────────────────────────────────────────────
app.get("/health", (c) =>
	c.json({
		status: "ok",
		runtime: "cloudflare-workers",
		storage: { db: "d1", media: "r2" },
		timestamp: new Date().toISOString(),
	}),
);

// ── Better Auth (Cloudflare D1) ─────────────────────────────────────────────
app.on(["GET", "POST"], "/api/auth/*", async (c) => {
	const db = createPyonD1Client(c.env.DB);
	const auth = createPyonAuth(c.env, db);
	return auth.handler(c.req.raw);
});

// ── Profile Avatar Upload -> Cloudflare R2 (cualquier usuario autenticado) ──
const AVATAR_MIME_EXT: Record<string, string> = {
	"image/webp": "webp",
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/avif": "avif",
};

app.post("/api/profile/avatar", async (c) => {
	const db = createPyonD1Client(c.env.DB);
	const session = await getSessionUser(c.req.raw, c.env, db);
	if (!session?.user || session.user.id === "internal") {
		return c.json({ error: "No autorizado" }, 401);
	}

	try {
		const formData = await c.req.formData();
		const file = formData.get("file");
		if (!(file instanceof File)) {
			return c.json({ error: "No se envió una imagen válida" }, 400);
		}
		const ext = AVATAR_MIME_EXT[file.type];
		if (!ext) {
			return c.json(
				{ error: "Formato no permitido. Usa WebP, PNG, JPG o AVIF" },
				400,
			);
		}
		if (file.size > 2 * 1024 * 1024) {
			return c.json({ error: "La foto de perfil no puede superar 2 MB" }, 413);
		}

		const safeUserId = session.user.id
			.replace(/[^a-zA-Z0-9_-]/g, "")
			.slice(0, 64);
		const key = `avatars/${safeUserId}/${Date.now()}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
		await c.env.MEDIA_BUCKET.put(key, file.stream(), {
			httpMetadata: {
				contentType: file.type,
				cacheControl: "public, max-age=31536000, immutable",
			},
			customMetadata: {
				userId: safeUserId,
				kind: "avatar",
			},
		});

		const mediaBaseUrl =
			c.env.MEDIA_PUBLIC_URL || `${new URL(c.req.raw.url).origin}/media`;
		const url = `${mediaBaseUrl.replace(/\/$/, "")}/${key}`;

		const [prevUser] = await db
			.select({ image: user.image })
			.from(user)
			.where(eq(user.id, session.user.id));

		if (prevUser?.image?.includes("/avatars/")) {
			const idx = prevUser.image.indexOf("/avatars/");
			const oldKey = prevUser.image.slice(idx + 1);
			if (oldKey && oldKey !== key && !oldKey.includes("..")) {
				await c.env.MEDIA_BUCKET.delete(oldKey).catch(() => {});
			}
		}

		await db
			.update(user)
			.set({ image: url, updatedAt: new Date() })
			.where(eq(user.id, session.user.id));

		await recordPyonAuditLog(db, {
			user: session.user,
			accion: "actualizar_avatar",
			tablaAfectada: "user",
			registroId: session.user.id,
			detalles: { key, size: file.size },
		});

		return c.json({ url, key }, 200);
	} catch (error) {
		logger.error({ error }, "profile_avatar_upload_error");
		return c.json({ error: "Error subiendo foto de perfil" }, 500);
	}
});

// ── Media Upload -> Cloudflare R2 + índice D1 ───────────────────────────────
app.post("/api/media/upload", async (c) => {
	const db = createPyonD1Client(c.env.DB);
	const session = await getSessionUser(c.req.raw, c.env, db);
	if (!session?.user) {
		return c.json({ error: "No autorizado" }, 401);
	}

	try {
		const formData = await c.req.formData();
		const file = formData.get("file");
		if (!(file instanceof File)) {
			return c.json({ error: "No se envió archivo válido" }, 400);
		}

		const clienteId = String(formData.get("clienteId") || "common");
		if (session.user.role === "cliente" && clienteId === "common") {
			return c.json({ error: "No autorizado para este cliente" }, 403);
		}
		const membership = await resolvePyonMembership(db, session.user, clienteId);
		if (!membership?.permissions.canUploadMedia) {
			await recordPyonAuditLog(db, {
				user: session.user,
				accion: "permiso_denegado",
				tablaAfectada: "media_assets",
				registroId: clienteId,
				detalles: { clienteId, flag: "canUploadMedia", action: "upload" },
			});
			return c.json(
				{ error: "Permiso insuficiente: requiere canUploadMedia" },
				403,
			);
		}
		const tier = String(formData.get("tier") || "basic");
		const aspect = String(formData.get("aspect") || "free");

		const mediaBaseUrl =
			c.env.MEDIA_PUBLIC_URL || `${new URL(c.req.raw.url).origin}/media`;
		const storage = new PyonR2MediaStorageAdapter(
			c.env.MEDIA_BUCKET,
			mediaBaseUrl,
		);

		const uploaded = await storage.upload({ file, clienteId, tier, aspect });

		const [inserted] = await db
			.insert(mediaAssets)
			.values({
				clienteId,
				r2Key: uploaded.key,
				url: uploaded.url,
				filename: uploaded.filename,
				contentType: uploaded.contentType,
				sizeBytes: uploaded.size,
				aspect: uploaded.aspect,
			})
			.returning({ id: mediaAssets.id });

		logger.info(
			{ clienteId, key: uploaded.key, size: uploaded.size },
			"media_uploaded_r2",
		);
		return c.json({ id: inserted?.id ?? null, ...uploaded }, 201);
	} catch (error) {
		if (error instanceof PyonMediaValidationError) {
			return c.json({ error: error.message }, error.status as 400 | 413);
		}
		logger.error({ error }, "media_upload_error");
		return c.json({ error: "Error subiendo archivo a R2" }, 500);
	}
});

// ── Media CDN Público (streaming desde R2 + caché inmutable + ETag) ─────────
app.get("/media/*", async (c) => {
	const key = c.req.path.replace(/^\/media\//, "");
	const storage = new PyonR2MediaStorageAdapter(c.env.MEDIA_BUCKET, "");
	const object = await storage.get(key);

	if (!object) {
		return c.json({ error: "Archivo no encontrado" }, 404);
	}

	const ifNoneMatch = c.req.header("if-none-match");
	if (ifNoneMatch && object.httpEtag && ifNoneMatch === object.httpEtag) {
		return new Response(null, {
			status: 304,
			headers: {
				ETag: object.httpEtag,
				"Cache-Control": "public, max-age=31536000, immutable",
			},
		});
	}

	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("ETag", object.httpEtag);
	headers.set(
		"Cache-Control",
		headers.get("Cache-Control") || "public, max-age=31536000, immutable",
	);
	headers.set("X-Content-Type-Options", "nosniff");

	return new Response(object.body, { headers });
});

// ── Eliminar Media (R2 + D1) ────────────────────────────────────────────────
app.delete("/api/media/*", async (c) => {
	const db = createPyonD1Client(c.env.DB);
	const session = await getSessionUser(c.req.raw, c.env, db);
	if (!session?.user) {
		return c.json({ error: "No autorizado" }, 401);
	}

	const key = c.req.path.replace(/^\/api\/media\//, "");
	try {
		if (session.user.role === "cliente") {
			const [asset] = await db
				.select({ clienteId: mediaAssets.clienteId })
				.from(mediaAssets)
				.where(eq(mediaAssets.r2Key, key));
			if (!asset) {
				return c.json(
					{ error: "No autorizado para eliminar este archivo" },
					403,
				);
			}
			const membership = await resolvePyonMembership(
				db,
				session.user,
				asset.clienteId,
			);
			if (!membership?.permissions.canUploadMedia) {
				await recordPyonAuditLog(db, {
					user: session.user,
					accion: "permiso_denegado",
					tablaAfectada: "media_assets",
					registroId: key,
					detalles: {
						clienteId: asset.clienteId,
						flag: "canUploadMedia",
						action: "delete",
					},
				});
				return c.json(
					{ error: "Permiso insuficiente: requiere canUploadMedia" },
					403,
				);
			}
		}
		const storage = new PyonR2MediaStorageAdapter(c.env.MEDIA_BUCKET, "");
		await storage.delete(key);
		await db.delete(mediaAssets).where(eq(mediaAssets.r2Key, key));
		return c.json({ success: true, key });
	} catch (error) {
		if (error instanceof PyonMediaValidationError) {
			return c.json({ error: error.message }, 400);
		}
		logger.error({ error, key }, "media_delete_error");
		return c.json({ error: "Error eliminando archivo" }, 500);
	}
});

// ── tRPC server ─────────────────────────────────────────────────────────────
app.use(
	"/trpc/*",
	trpcServer({
		router: appRouter,
		createContext,
	}),
);

// ── Webhooks ────────────────────────────────────────────────────────────────
app.route("/webhooks/mercadopago", mercadopagoWebhookRouter);
app.route("/webhooks/resend", resendWebhookRouter);

export default app;
