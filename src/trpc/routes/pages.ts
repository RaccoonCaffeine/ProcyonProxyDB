import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { PyonD1Database } from "../../db/client.js";
import { auditLogs, clientes } from "../../db/schema/central.js";
import { componentesPagina, paginas } from "../../db/schema/satellite.js";
import { logger } from "../../middleware/logger.js";
import { recordPyonAuditLog } from "../../services/PyonPermissionsService.js";
import { pyonPublishService } from "../../services/PyonPublishService.js";
import {
	assertPyonPermission,
	assertPyonTenantAccess,
	protectedProcedure,
	router,
} from "../init.js";

const bloqueSchema = z.object({
	orden: z.number().int().min(0),
	tipo: z.enum([
		"heros",
		"content",
		"collections",
		"trust",
		"interactive",
		"custom",
	]),
	nombreBloque: z.string().min(1),
	layoutVariant: z.string().min(1),
	contenido: z.record(z.string(), z.unknown()).default({}),
	activo: z.boolean().default(true),
	paginaId: z.string().uuid().optional().nullable(),
});

const paginaSlugSchema = z
	.string()
	.min(1)
	.max(120)
	.regex(/^[a-z0-9\-/]+$/, "Slug inválido");

const paginaSeoSchema = z.object({
	title: z.string().max(120).optional(),
	description: z.string().max(320).optional(),
	ogImage: z.string().optional(),
});

async function requireCliente(db: PyonD1Database, clienteId: string) {
	const cliente = await db
		.select()
		.from(clientes)
		.where(eq(clientes.id, clienteId))
		.then((r) => r[0] ?? null);

	if (!cliente) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Cliente no encontrado",
		});
	}
	return cliente;
}

export const pagesRouter = router({
	listarPaginas: protectedProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.clienteId);
			await requireCliente(ctx.db, input.clienteId);
			const lista = await ctx.db
				.select()
				.from(paginas)
				.where(eq(paginas.clienteId, input.clienteId));

			return { data: lista };
		}),

	crearPagina: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				slug: paginaSlugSchema,
				titulo: z.string().min(1).max(200),
				seo: paginaSeoSchema.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canEditPagesSeo");
			await requireCliente(ctx.db, input.clienteId);

			const normalizedSlug = input.slug.startsWith("/")
				? input.slug
				: `/${input.slug}`;
			const [nueva] = await ctx.db
				.insert(paginas)
				.values({
					clienteId: input.clienteId,
					slug: normalizedSlug,
					titulo: input.titulo,
					estado: "draft",
					seo: input.seo ?? {},
				})
				.returning();

			logger.info(
				{
					clienteId: input.clienteId,
					paginaId: nueva.id,
					slug: normalizedSlug,
				},
				"Página creada",
			);
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "crear_pagina",
				tablaAfectada: "paginas",
				registroId: nueva.id,
				detalles: { clienteId: input.clienteId, slug: normalizedSlug },
			});
			return { data: nueva };
		}),

	actualizarPagina: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				paginaId: z.string().uuid(),
				data: z.object({
					slug: paginaSlugSchema.optional(),
					titulo: z.string().min(1).max(200).optional(),
					estado: z.enum(["draft", "published"]).optional(),
					seo: paginaSeoSchema.optional(),
				}),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canEditPagesSeo");
			await requireCliente(ctx.db, input.clienteId);

			const patch = {
				...input.data,
				...(input.data.slug
					? {
							slug: input.data.slug.startsWith("/")
								? input.data.slug
								: `/${input.data.slug}`,
						}
					: {}),
				updatedAt: new Date(),
			};

			const [actualizada] = await ctx.db
				.update(paginas)
				.set(patch)
				.where(
					and(
						eq(paginas.id, input.paginaId),
						eq(paginas.clienteId, input.clienteId),
					),
				)
				.returning();

			if (!actualizada) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Página no encontrada",
				});
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_pagina",
				tablaAfectada: "paginas",
				registroId: input.paginaId,
				detalles: {
					clienteId: input.clienteId,
					campos: Object.keys(input.data),
				},
			});

			return { data: actualizada };
		}),

	eliminarPagina: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				paginaId: z.string().uuid(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canEditPagesSeo");
			await requireCliente(ctx.db, input.clienteId);

			await ctx.db
				.delete(componentesPagina)
				.where(
					and(
						eq(componentesPagina.clienteId, input.clienteId),
						eq(componentesPagina.paginaId, input.paginaId),
					),
				);

			const eliminada = await ctx.db
				.delete(paginas)
				.where(
					and(
						eq(paginas.id, input.paginaId),
						eq(paginas.clienteId, input.clienteId),
					),
				)
				.returning();

			if (!eliminada.length) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Página no encontrada",
				});
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "eliminar_pagina",
				tablaAfectada: "paginas",
				registroId: input.paginaId,
				detalles: { clienteId: input.clienteId },
			});

			return { success: true };
		}),

	publicarSitio: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				paginaId: z.string().uuid().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canPublish");
			const cliente = await requireCliente(ctx.db, input.clienteId);

			if (input.paginaId) {
				await ctx.db
					.update(paginas)
					.set({ estado: "published", updatedAt: new Date() })
					.where(
						and(
							eq(paginas.id, input.paginaId),
							eq(paginas.clienteId, input.clienteId),
						),
					);
			} else {
				await ctx.db
					.update(paginas)
					.set({ estado: "published", updatedAt: new Date() })
					.where(eq(paginas.clienteId, input.clienteId));
			}

			const publishResult = cliente.deployHookUrl
				? await pyonPublishService.triggerDeploy(cliente.deployHookUrl, {
						clienteId: input.clienteId,
						paginaId: input.paginaId,
						triggeredAt: new Date().toISOString(),
					})
				: {
						triggered: false,
						message:
							"Cambios marcados como publicados (sin deployHookUrl configurado)",
					};

			await ctx.db.insert(auditLogs).values({
				accion: "publicar_sitio",
				tablaAfectada: "paginas",
				registroId: input.paginaId ?? input.clienteId,
				detalles: {
					actorUserId: ctx.user.id,
					actorName: ctx.user.name,
					actorRole: ctx.user.role,
					clienteId: input.clienteId,
					paginaId: input.paginaId ?? null,
					...publishResult,
				},
			});

			return { data: publishResult };
		}),

	listarBloques: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				paginaId: z.string().uuid().optional(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.clienteId);
			await requireCliente(ctx.db, input.clienteId);

			const whereClause = input.paginaId
				? and(
						eq(componentesPagina.clienteId, input.clienteId),
						eq(componentesPagina.paginaId, input.paginaId),
					)
				: eq(componentesPagina.clienteId, input.clienteId);

			const bloques = await ctx.db
				.select()
				.from(componentesPagina)
				.where(whereClause)
				.orderBy(componentesPagina.orden);

			return { data: bloques };
		}),

	agregarBloque: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				bloque: bloqueSchema,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canAddDeleteBlocks");
			await requireCliente(ctx.db, input.clienteId);

			const [nuevo] = await ctx.db
				.insert(componentesPagina)
				.values({
					...input.bloque,
					clienteId: input.clienteId,
					paginaId: input.bloque.paginaId ?? null,
				})
				.returning();

			logger.info(
				{ clienteId: input.clienteId, bloqueId: nuevo.id },
				"Bloque agregado a pagina",
			);
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "agregar_bloque",
				tablaAfectada: "componentes_pagina",
				registroId: nuevo.id,
				detalles: {
					clienteId: input.clienteId,
					nombreBloque: nuevo.nombreBloque,
				},
			});
			return { data: nuevo };
		}),

	actualizarBloque: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				bloqueId: z.string().uuid(),
				data: bloqueSchema.partial(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const membership = await assertPyonPermission(
				ctx,
				input.clienteId,
				"canEditContent",
			);
			await requireCliente(ctx.db, input.clienteId);

			const [existing] = await ctx.db
				.select()
				.from(componentesPagina)
				.where(
					and(
						eq(componentesPagina.id, input.bloqueId),
						eq(componentesPagina.clienteId, input.clienteId),
					),
				);

			if (!existing) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Bloque no encontrado",
				});
			}

			// Sanitización server-side por flag granular (Defense-in-Depth)
			const sanitizedData: Partial<typeof componentesPagina.$inferInsert> = {
				updatedAt: new Date(),
			};

			if (
				input.data.orden !== undefined &&
				membership.permissions.canReorderBlocks
			) {
				sanitizedData.orden = input.data.orden;
			}

			if (membership.permissions.canEditBlockLayout) {
				if (input.data.layoutVariant !== undefined) {
					sanitizedData.layoutVariant = input.data.layoutVariant;
				}
				if (input.data.activo !== undefined) {
					sanitizedData.activo = input.data.activo;
				}
			}

			if (membership.permissions.canAddDeleteBlocks) {
				if (input.data.tipo !== undefined) sanitizedData.tipo = input.data.tipo;
				if (input.data.nombreBloque !== undefined) {
					sanitizedData.nombreBloque = input.data.nombreBloque;
				}
				if (input.data.paginaId !== undefined) {
					sanitizedData.paginaId = input.data.paginaId;
				}
			}

			if (input.data.contenido !== undefined) {
				const nextContenido: Record<string, unknown> = {
					...input.data.contenido,
				};
				if (!membership.permissions.canEditBlockLayout) {
					const existingAnchor = existing.contenido?.anchor;
					if (existingAnchor !== undefined) {
						nextContenido.anchor = existingAnchor;
					} else {
						delete nextContenido.anchor;
					}
				}
				sanitizedData.contenido = nextContenido;
			}

			const [actualizado] = await ctx.db
				.update(componentesPagina)
				.set(sanitizedData)
				.where(
					and(
						eq(componentesPagina.id, input.bloqueId),
						eq(componentesPagina.clienteId, input.clienteId),
					),
				)
				.returning();

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_bloque",
				tablaAfectada: "componentes_pagina",
				registroId: input.bloqueId,
				detalles: {
					clienteId: input.clienteId,
					camposPermitidos: Object.keys(sanitizedData).filter(
						(k) => k !== "updatedAt",
					),
				},
			});

			return { data: actualizado };
		}),

	eliminarBloque: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				bloqueId: z.string().uuid(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canAddDeleteBlocks");
			await requireCliente(ctx.db, input.clienteId);

			const eliminado = await ctx.db
				.delete(componentesPagina)
				.where(
					and(
						eq(componentesPagina.id, input.bloqueId),
						eq(componentesPagina.clienteId, input.clienteId),
					),
				)
				.returning();

			if (!eliminado.length) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Bloque no encontrado",
				});
			}

			logger.info(
				{ clienteId: input.clienteId, bloqueId: input.bloqueId },
				"Bloque eliminado",
			);
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "eliminar_bloque",
				tablaAfectada: "componentes_pagina",
				registroId: input.bloqueId,
				detalles: { clienteId: input.clienteId },
			});
			return { success: true };
		}),

	reordenarBloques: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				orden: z.array(
					z.object({ id: z.string().uuid(), orden: z.number().int().min(0) }),
				),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canReorderBlocks");
			await requireCliente(ctx.db, input.clienteId);

			await Promise.all(
				input.orden.map((item) =>
					ctx.db
						.update(componentesPagina)
						.set({ orden: item.orden, updatedAt: new Date() })
						.where(
							and(
								eq(componentesPagina.id, item.id),
								eq(componentesPagina.clienteId, input.clienteId),
							),
						),
				),
			);

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "reordenar_bloques",
				tablaAfectada: "componentes_pagina",
				registroId: input.clienteId,
				detalles: {
					clienteId: input.clienteId,
					cantidad: input.orden.length,
				},
			});

			return { success: true };
		}),
});
