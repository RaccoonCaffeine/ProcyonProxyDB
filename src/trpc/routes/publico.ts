// ── Router PUBLICO: para que los sitios Astro lean su contenido desde D1 ──
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { clientes } from "../../db/schema/central.js";
import { componentesPagina, paginas } from "../../db/schema/satellite.js";
import { publicProcedure, router } from "../init.js";

export const publicoRouter = router({
	bloques: publicProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				paginaId: z.string().uuid().optional(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const cliente = await ctx.db
				.select({ id: clientes.id, estado: clientes.estado })
				.from(clientes)
				.where(eq(clientes.id, input.clienteId))
				.then((r) => r[0] ?? null);

			if (!cliente || cliente.estado === "de_baja") {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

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

	tema: publicProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const cliente = await ctx.db
				.select({ theme: clientes.theme })
				.from(clientes)
				.where(eq(clientes.id, input.clienteId))
				.then((r) => r[0] ?? null);

			if (!cliente) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			return { data: cliente.theme || {} };
		}),

	config: publicProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const cliente = await ctx.db
				.select({
					id: clientes.id,
					nombre: clientes.nombre,
					plan: clientes.plan,
					estado: clientes.estado,
					dominioPersonalizado: clientes.dominioPersonalizado,
					previewUrl: clientes.previewUrl,
					motion: clientes.animations,
				})
				.from(clientes)
				.where(eq(clientes.id, input.clienteId))
				.then((r) => r[0] ?? null);

			if (!cliente) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			return { data: cliente };
		}),

	sitio: publicProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				slug: z.string().optional(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const cliente = await ctx.db
				.select({
					id: clientes.id,
					nombre: clientes.nombre,
					plan: clientes.plan,
					estado: clientes.estado,
					dominioPersonalizado: clientes.dominioPersonalizado,
					previewUrl: clientes.previewUrl,
					theme: clientes.theme,
					motion: clientes.animations,
				})
				.from(clientes)
				.where(eq(clientes.id, input.clienteId))
				.then((r) => r[0] ?? null);

			if (!cliente || cliente.estado === "de_baja") {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			const listaPaginas = await ctx.db
				.select()
				.from(paginas)
				.where(eq(paginas.clienteId, input.clienteId));

			const targetSlug = input.slug
				? input.slug.startsWith("/")
					? input.slug
					: `/${input.slug}`
				: "/";
			const page = listaPaginas.find((p) => p.slug === targetSlug) ?? null;

			const whereBlocks = page
				? and(
						eq(componentesPagina.clienteId, input.clienteId),
						eq(componentesPagina.paginaId, page.id),
					)
				: eq(componentesPagina.clienteId, input.clienteId);

			const bloques = await ctx.db
				.select()
				.from(componentesPagina)
				.where(whereBlocks)
				.orderBy(componentesPagina.orden);

			return {
				data: {
					config: {
						id: cliente.id,
						nombre: cliente.nombre,
						plan: cliente.plan,
						estado: cliente.estado,
						dominioPersonalizado: cliente.dominioPersonalizado,
						previewUrl: cliente.previewUrl,
					},
					theme: cliente.theme || {},
					motion: cliente.motion || {},
					page,
					pages: listaPaginas,
					bloques,
				},
			};
		}),
});
