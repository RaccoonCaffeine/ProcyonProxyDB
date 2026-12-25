import { PyonThemeConfigSchema } from "@procyon/contracts";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { clientes } from "../../db/schema/central.js";
import { logger } from "../../middleware/logger.js";
import { recordPyonAuditLog } from "../../services/PyonPermissionsService.js";
import {
	assertPyonPermission,
	assertPyonTenantAccess,
	protectedProcedure,
	router,
} from "../init.js";

const legacyThemeSchema = z.object({
	colors: z.object({
		primary: z.string(),
		secondary: z.string(),
		accent: z.string(),
		surface: z.string(),
		"surface-alt": z.string(),
		background: z.string(),
		"text-primary": z.string(),
		"text-secondary": z.string(),
	}),
	font: z
		.object({
			name: z.string(),
			googleFontUrl: z.string().optional(),
		})
		.optional(),
	logo: z
		.object({
			text: z.string(),
			suffix: z.string().optional(),
			imageUrl: z.string().optional(),
		})
		.optional(),
	radius: z
		.object({
			buttons: z.string().optional(),
			cards: z.string().optional(),
		})
		.optional(),
	shadows: z
		.object({
			card: z.string().optional(),
			button: z.string().optional(),
		})
		.optional(),
	overlay: z
		.object({
			color: z.string().optional(),
			opacity: z.number().min(0).max(1).optional(),
		})
		.optional(),
	headerStyle: z.enum(["glass", "solid", "transparent"]).optional(),
	customCSS: z.string().optional(),
});

export const themeRouter = router({
	obtener: protectedProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.clienteId);
			const cliente = await ctx.db
				.select({ theme: clientes.theme })
				.from(clientes)
				.where(eq(clientes.id, input.clienteId))
				.then((r) => r[0]?.theme ?? null);

			return { data: cliente || {} };
		}),

	actualizar: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				theme: z.union([PyonThemeConfigSchema, legacyThemeSchema]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canEditTheme");
			const actualizado = await ctx.db
				.update(clientes)
				.set({ theme: input.theme })
				.where(eq(clientes.id, input.clienteId))
				.returning({
					id: clientes.id,
					nombre: clientes.nombre,
					theme: clientes.theme,
				})
				.then((r) => r[0] ?? null);

			if (!actualizado) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			logger.info({ clienteId: input.clienteId }, "Tema actualizado");
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_tema",
				tablaAfectada: "clientes",
				registroId: input.clienteId,
				detalles: { clienteId: input.clienteId },
			});
			return { data: actualizado };
		}),
});
