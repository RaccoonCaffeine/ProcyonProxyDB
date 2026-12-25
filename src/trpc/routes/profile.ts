import { PyonUserProfileUpdateSchema } from "@procyon/contracts";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { clienteMiembros, clientes, user } from "../../db/schema/d1.js";
import {
	isPyonInternalAdmin,
	recordPyonAuditLog,
} from "../../services/PyonPermissionsService.js";
import { protectedProcedure, router } from "../init.js";

function parsePreferences(raw: string): Record<string, boolean> {
	try {
		const parsed = JSON.parse(raw || "{}");
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			const out: Record<string, boolean> = {};
			if (typeof parsed.emailNotifications === "boolean") {
				out.emailNotifications = parsed.emailNotifications;
			}
			if (typeof parsed.compactMode === "boolean") {
				out.compactMode = parsed.compactMode;
			}
			return out;
		}
	} catch {
		// ignore malformed json
	}
	return {};
}

export const profileRouter = router({
	obtener: protectedProcedure.query(async ({ ctx }) => {
		if (ctx.user.id === "internal") {
			return {
				data: {
					id: "internal",
					name: ctx.user.name,
					email: ctx.user.email,
					image: null,
					rol: ctx.user.role,
					rut: null,
					telefono: null,
					cargo: "Sistema Interno",
					empresa: "ProcyonDev",
					bio: null,
					timezone: "America/Santiago",
					locale: "es-CL",
					accountStatus: "active",
					emailVerified: true,
					lastLoginAt: null,
					createdAt: null,
					preferencias: {},
					sitios: [],
				},
			};
		}

		const [row] = await ctx.db
			.select({
				id: user.id,
				name: user.name,
				email: user.email,
				image: user.image,
				rol: user.rol,
				rut: user.rut,
				telefono: user.telefono,
				cargo: user.cargo,
				empresa: user.empresa,
				bio: user.bio,
				timezone: user.timezone,
				locale: user.locale,
				accountStatus: user.accountStatus,
				emailVerified: user.emailVerified,
				lastLoginAt: user.lastLoginAt,
				createdAt: user.createdAt,
				preferenciasJson: user.preferenciasJson,
				clienteId: user.clienteId,
			})
			.from(user)
			.where(eq(user.id, ctx.user.id));

		if (!row) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Perfil de usuario no encontrado",
			});
		}

		const isAdmin = isPyonInternalAdmin(ctx.user);
		let sitios: {
			clienteId: string;
			nombre: string;
			dominioPersonalizado: string | null;
			presetRol: string;
		}[] = [];

		if (isAdmin) {
			const allClients = await ctx.db
				.select({
					id: clientes.id,
					nombre: clientes.nombre,
					dominioPersonalizado: clientes.dominioPersonalizado,
				})
				.from(clientes);
			sitios = allClients.map((c) => ({
				clienteId: c.id,
				nombre: c.nombre,
				dominioPersonalizado: c.dominioPersonalizado ?? null,
				presetRol: "procyon_super_admin",
			}));
		} else {
			const memberships = await ctx.db
				.select({
					clienteId: clientes.id,
					nombre: clientes.nombre,
					dominioPersonalizado: clientes.dominioPersonalizado,
					presetRol: clienteMiembros.presetRol,
				})
				.from(clienteMiembros)
				.innerJoin(clientes, eq(clienteMiembros.clienteId, clientes.id))
				.where(
					and(
						eq(clienteMiembros.userId, row.id),
						eq(clienteMiembros.activo, true),
					),
				);
			sitios = memberships.map((m) => ({
				clienteId: m.clienteId,
				nombre: m.nombre,
				dominioPersonalizado: m.dominioPersonalizado ?? null,
				presetRol: m.presetRol,
			}));
		}

		return {
			data: {
				id: row.id,
				name: row.name,
				email: row.email,
				image: row.image ?? null,
				rol: row.rol,
				rut: row.rut ?? null,
				telefono: row.telefono ?? null,
				cargo: row.cargo ?? null,
				empresa: row.empresa ?? null,
				bio: row.bio ?? null,
				timezone: row.timezone,
				locale: row.locale,
				accountStatus: row.accountStatus,
				emailVerified: row.emailVerified,
				lastLoginAt: row.lastLoginAt,
				createdAt: row.createdAt,
				preferencias: parsePreferences(row.preferenciasJson),
				sitios,
			},
		};
	}),

	actualizar: protectedProcedure
		.input(PyonUserProfileUpdateSchema)
		.mutation(async ({ ctx, input }) => {
			if (ctx.user.id === "internal") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "El usuario interno no tiene perfil editable",
				});
			}

			const patch: Partial<typeof user.$inferInsert> = {
				updatedAt: new Date(),
			};

			if (input.name !== undefined) patch.name = input.name;
			if (input.rut !== undefined) patch.rut = input.rut || null;
			if (input.telefono !== undefined) patch.telefono = input.telefono || null;
			if (input.cargo !== undefined) patch.cargo = input.cargo || null;
			if (input.empresa !== undefined) patch.empresa = input.empresa || null;
			if (input.bio !== undefined) patch.bio = input.bio || null;
			if (input.timezone !== undefined) patch.timezone = input.timezone;
			if (input.locale !== undefined) patch.locale = input.locale;
			if (input.preferencias !== undefined) {
				patch.preferenciasJson = JSON.stringify(input.preferencias);
			}

			const [updated] = await ctx.db
				.update(user)
				.set(patch)
				.where(eq(user.id, ctx.user.id))
				.returning({
					id: user.id,
					name: user.name,
					email: user.email,
					image: user.image,
					rol: user.rol,
					rut: user.rut,
					telefono: user.telefono,
					cargo: user.cargo,
					empresa: user.empresa,
					bio: user.bio,
					timezone: user.timezone,
					locale: user.locale,
					preferenciasJson: user.preferenciasJson,
				});

			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Usuario no encontrado",
				});
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_perfil",
				tablaAfectada: "user",
				registroId: ctx.user.id,
				detalles: { campos: Object.keys(input) },
			});

			return {
				data: {
					...updated,
					preferencias: parsePreferences(updated.preferenciasJson),
				},
			};
		}),

	eliminarAvatar: protectedProcedure.mutation(async ({ ctx }) => {
		if (ctx.user.id === "internal") {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "El usuario interno no tiene avatar",
			});
		}

		const [current] = await ctx.db
			.select({ image: user.image })
			.from(user)
			.where(eq(user.id, ctx.user.id));

		if (current?.image?.includes("/avatars/")) {
			const idx = current.image.indexOf("/avatars/");
			const r2Key = current.image.slice(idx + 1);
			await ctx.media.delete(r2Key).catch(() => {});
		}

		await ctx.db
			.update(user)
			.set({ image: null, updatedAt: new Date() })
			.where(eq(user.id, ctx.user.id));

		await recordPyonAuditLog(ctx.db, {
			user: ctx.user,
			accion: "eliminar_avatar",
			tablaAfectada: "user",
			registroId: ctx.user.id,
		});

		return { success: true };
	}),
});
