import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { mediaAssets } from "../../db/schema/d1.js";
import { logger } from "../../middleware/logger.js";
import { recordPyonAuditLog } from "../../services/PyonPermissionsService.js";
import {
	assertPyonPermission,
	assertPyonTenantAccess,
	protectedProcedure,
	router,
} from "../init.js";

export const mediaRouter = router({
	listar: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().min(1).max(64),
				type: z.enum(["all", "image", "video"]).optional().default("all"),
				search: z.string().max(120).optional(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.clienteId);
			const rows = await ctx.db
				.select()
				.from(mediaAssets)
				.where(eq(mediaAssets.clienteId, input.clienteId))
				.orderBy(desc(mediaAssets.createdAt));

			const searchTerm = input.search?.trim().toLowerCase() || "";
			const filtered = rows.filter((asset) => {
				if (input.type === "image" && !asset.contentType.startsWith("image/")) {
					return false;
				}
				if (input.type === "video" && !asset.contentType.startsWith("video/")) {
					return false;
				}
				if (searchTerm && !asset.filename.toLowerCase().includes(searchTerm)) {
					return false;
				}
				return true;
			});

			return { data: filtered };
		}),

	eliminar: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().min(1).max(64),
				assetId: z.string().uuid(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canUploadMedia");
			const [asset] = await ctx.db
				.select()
				.from(mediaAssets)
				.where(
					and(
						eq(mediaAssets.id, input.assetId),
						eq(mediaAssets.clienteId, input.clienteId),
					),
				);

			if (!asset) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Archivo no encontrado para este cliente",
				});
			}

			await ctx.media.delete(asset.r2Key);
			await ctx.db
				.delete(mediaAssets)
				.where(
					and(
						eq(mediaAssets.id, input.assetId),
						eq(mediaAssets.clienteId, input.clienteId),
					),
				);

			logger.info(
				{
					clienteId: input.clienteId,
					assetId: input.assetId,
					key: asset.r2Key,
				},
				"media_deleted_r2",
			);
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "eliminar_media",
				tablaAfectada: "media_assets",
				registroId: asset.id,
				detalles: { clienteId: input.clienteId, r2Key: asset.r2Key },
			});
			return { data: { deleted: true, id: asset.id, key: asset.r2Key } };
		}),
});
