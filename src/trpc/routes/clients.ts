import { TRPCError } from "@trpc/server";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { clientes } from "../../db/schema/central.js";
import { logger } from "../../middleware/logger.js";
import { listUserAccessibleClientIds } from "../../services/PyonPermissionsService.js";
import {
	adminProcedure,
	assertPyonTenantAccess,
	protectedProcedure,
	router,
} from "../init.js";

const DEFAULT_D1_URL = "cloudflare-d1://procyon-cms-db";

const clienteSchema = z.object({
	nombre: z.string().min(2).max(100),
	rut: z.string().regex(/^\d{7,8}-[\dKk]$/, "RUT chileno invalido"),
	plan: z.enum(["basic", "pro", "business"]),
	dominioPersonalizado: z.string().optional(),
	previewUrl: z.string().url().optional().nullable(),
	deployHookUrl: z.string().url().optional().nullable(),
	satelliteUrl: z.string().optional().default(DEFAULT_D1_URL),
	satelliteAnonKey: z.string().optional().default(""),
});

export const clientsRouter = router({
	listar: protectedProcedure.query(async ({ ctx }) => {
		try {
			if (ctx.user.role === "cliente") {
				const accessibleIds = await listUserAccessibleClientIds(
					ctx.db,
					ctx.user,
				);
				if (accessibleIds.length === 0) {
					return { data: [] };
				}
				const lista = await ctx.db
					.select()
					.from(clientes)
					.where(inArray(clientes.id, accessibleIds));
				return { data: lista };
			}
			const lista = await ctx.db.select().from(clientes);
			return { data: lista };
		} catch (error) {
			logger.error({ error }, "Error al listar clientes");
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message: "Error al obtener clientes",
			});
		}
	}),

	obtener: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.id);
			const cliente = await ctx.db
				.select()
				.from(clientes)
				.where(eq(clientes.id, input.id))
				.then((r) => r[0] ?? null);

			if (!cliente) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			return { data: cliente };
		}),

	crear: adminProcedure
		.input(clienteSchema)
		.mutation(async ({ ctx, input }) => {
			try {
				const [nuevo] = await ctx.db
					.insert(clientes)
					.values({
						nombre: input.nombre,
						rut: input.rut,
						plan: input.plan,
						estado: "activo",
						dominioPersonalizado: input.dominioPersonalizado ?? null,
						previewUrl: input.previewUrl ?? null,
						deployHookUrl: input.deployHookUrl ?? null,
						satelliteUrl: input.satelliteUrl || DEFAULT_D1_URL,
						satelliteAnonKey: input.satelliteAnonKey ?? "",
					})
					.returning();

				logger.info({ clienteId: nuevo.id }, "Cliente creado exitosamente");
				return { data: nuevo };
			} catch (error) {
				logger.error({ error }, "Error al crear cliente");
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Error al crear el cliente",
				});
			}
		}),

	actualizar: adminProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				data: clienteSchema.partial(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [actualizado] = await ctx.db
				.update(clientes)
				.set(input.data)
				.where(eq(clientes.id, input.id))
				.returning();

			if (!actualizado) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			logger.info({ clienteId: actualizado.id }, "Cliente actualizado");
			return { data: actualizado };
		}),

	cambiarPlan: adminProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				plan: z.enum(["basic", "pro", "business"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [actualizado] = await ctx.db
				.update(clientes)
				.set({ plan: input.plan })
				.where(eq(clientes.id, input.id))
				.returning();

			if (!actualizado) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			logger.info(
				{ clienteId: actualizado.id, nuevoPlan: input.plan },
				"Plan de cliente actualizado",
			);
			return { data: actualizado };
		}),

	cambiarEstado: adminProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				estado: z.enum([
					"pendiente",
					"en_desarrollo",
					"en_revision",
					"activo",
					"impago",
					"suspendido",
					"de_baja",
				]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [actualizado] = await ctx.db
				.update(clientes)
				.set({ estado: input.estado })
				.where(eq(clientes.id, input.id))
				.returning();

			if (!actualizado) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			logger.info(
				{ clienteId: actualizado.id, nuevoEstado: input.estado },
				"Estado de cliente actualizado",
			);
			return { data: actualizado };
		}),
});
