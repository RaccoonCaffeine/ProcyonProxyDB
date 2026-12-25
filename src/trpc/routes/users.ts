import {
	PyonAccountStatusSchema,
	PyonAdminCreateUserSchema,
	PyonAdminUpdateUserSchema,
	PyonPermissionsOverridesSchema,
	PyonRolePresetSchema,
	PyonUserRoleSchema,
	parsePyonPermissionsOverrides,
} from "@procyon/contracts";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
	clienteMiembros,
	clientes,
	session,
	user,
	userInvitations,
} from "../../db/schema/d1.js";
import { createPyonAuth } from "../../middleware/auth.js";
import { logger } from "../../middleware/logger.js";
import {
	createPyonUserInvitation,
	generatePyonToken,
} from "../../services/PyonInvitationService.js";
import { recordPyonAuditLog } from "../../services/PyonPermissionsService.js";
import { adminProcedure, router } from "../init.js";

export const usersRouter = router({
	listar: adminProcedure
		.input(
			z
				.object({
					search: z.string().max(120).optional(),
					rol: PyonUserRoleSchema.optional(),
					accountStatus: PyonAccountStatusSchema.optional(),
				})
				.optional(),
		)
		.query(async ({ ctx, input }) => {
			const allUsers = await ctx.db
				.select({
					id: user.id,
					name: user.name,
					email: user.email,
					emailVerified: user.emailVerified,
					image: user.image,
					rol: user.rol,
					clienteId: user.clienteId,
					banned: user.banned,
					banReason: user.banReason,
					rut: user.rut,
					telefono: user.telefono,
					cargo: user.cargo,
					empresa: user.empresa,
					bio: user.bio,
					timezone: user.timezone,
					locale: user.locale,
					accountStatus: user.accountStatus,
					lastLoginAt: user.lastLoginAt,
					notasInternas: user.notasInternas,
					createdAt: user.createdAt,
					updatedAt: user.updatedAt,
				})
				.from(user)
				.orderBy(desc(user.createdAt));

			const memberships = await ctx.db
				.select({
					userId: clienteMiembros.userId,
					clienteId: clienteMiembros.clienteId,
					clienteNombre: clientes.nombre,
					presetRol: clienteMiembros.presetRol,
					activo: clienteMiembros.activo,
				})
				.from(clienteMiembros)
				.innerJoin(clientes, eq(clienteMiembros.clienteId, clientes.id));

			const pendingInvs = await ctx.db
				.select({
					userId: userInvitations.userId,
					expiresAt: userInvitations.expiresAt,
					sentViaEmail: userInvitations.sentViaEmail,
					createdAt: userInvitations.createdAt,
				})
				.from(userInvitations)
				.where(
					and(
						isNull(userInvitations.usedAt),
						isNull(userInvitations.revokedAt),
					),
				)
				.orderBy(desc(userInvitations.createdAt));

			const membershipsByUser = new Map<
				string,
				{
					clienteId: string;
					clienteNombre: string;
					presetRol: string;
					activo: boolean;
				}[]
			>();
			for (const m of memberships) {
				const list = membershipsByUser.get(m.userId) ?? [];
				list.push({
					clienteId: m.clienteId,
					clienteNombre: m.clienteNombre,
					presetRol: m.presetRol,
					activo: m.activo,
				});
				membershipsByUser.set(m.userId, list);
			}

			const pendingByUser = new Map<
				string,
				{ expiresAt: Date; sentViaEmail: boolean }
			>();
			for (const inv of pendingInvs) {
				if (!pendingByUser.has(inv.userId)) {
					pendingByUser.set(inv.userId, {
						expiresAt: inv.expiresAt,
						sentViaEmail: inv.sentViaEmail,
					});
				}
			}

			const search = input?.search?.trim().toLowerCase() || "";
			const filtered = allUsers
				.filter((u) => {
					if (input?.rol && u.rol !== input.rol) return false;
					if (input?.accountStatus && u.accountStatus !== input.accountStatus) {
						return false;
					}
					if (search) {
						const hay = [u.name, u.email, u.empresa, u.rut, u.cargo]
							.filter(Boolean)
							.join(" ")
							.toLowerCase();
						if (!hay.includes(search)) return false;
					}
					return true;
				})
				.map((u) => ({
					...u,
					sitios: membershipsByUser.get(u.id) ?? [],
					pendingInvitation: pendingByUser.get(u.id) ?? null,
				}));

			return { data: filtered };
		}),

	crear: adminProcedure
		.input(PyonAdminCreateUserSchema)
		.mutation(async ({ ctx, input }) => {
			const normalizedEmail = input.email.trim().toLowerCase();
			const [existing] = await ctx.db
				.select({ id: user.id })
				.from(user)
				.where(eq(user.email, normalizedEmail));

			if (existing) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Ya existe un usuario con ese correo electrónico",
				});
			}

			const isActivationFlow = input.deliveryMode === "activation_link";
			const effectivePassword =
				!isActivationFlow && input.password
					? input.password
					: `${generatePyonToken().slice(0, 14)}A1!`;
			const temporaryPassword =
				!isActivationFlow && !input.password ? effectivePassword : null;

			try {
				const auth = createPyonAuth(ctx.env, ctx.db);
				await auth.api.signUpEmail({
					body: {
						name: input.name.trim(),
						email: normalizedEmail,
						password: effectivePassword,
					},
				});
			} catch (error) {
				logger.error(
					{ error, email: normalizedEmail },
					"admin_create_user_signup_error",
				);
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "No se pudo crear la cuenta del usuario",
				});
			}

			const [createdUser] = await ctx.db
				.select()
				.from(user)
				.where(eq(user.email, normalizedEmail));

			if (!createdUser) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "El usuario creado no se encontró en D1",
				});
			}

			const now = new Date();
			await ctx.db
				.update(user)
				.set({
					rol: input.rol,
					clienteId: input.clienteId ?? null,
					rut: input.rut?.trim() || null,
					telefono: input.telefono?.trim() || null,
					cargo: input.cargo?.trim() || null,
					empresa: input.empresa?.trim() || null,
					bio: input.bio?.trim() || null,
					notasInternas: input.notasInternas?.trim() || null,
					accountStatus: isActivationFlow ? "pending_activation" : "active",
					emailVerified: !isActivationFlow,
					updatedAt: now,
				})
				.where(eq(user.id, createdUser.id));

			if (input.clienteId) {
				const parsedOverrides = parsePyonPermissionsOverrides(input.overrides);
				await ctx.db.insert(clienteMiembros).values({
					userId: createdUser.id,
					clienteId: input.clienteId,
					presetRol: input.presetRol ?? "client_content_editor",
					permisosJson: JSON.stringify(parsedOverrides),
					activo: true,
					githubUsername: input.githubUsername?.trim() || null,
					githubAccessLevel: input.githubAccessLevel ?? "none",
					invitedBy: ctx.user.id === "internal" ? null : ctx.user.id,
					createdAt: now,
					updatedAt: now,
				});
			}

			let invitation: Awaited<
				ReturnType<typeof createPyonUserInvitation>
			> | null = null;
			if (isActivationFlow) {
				invitation = await createPyonUserInvitation(ctx.db, ctx.env, {
					actor: ctx.user,
					userId: createdUser.id,
					email: normalizedEmail,
					recipientName: input.name.trim(),
					clienteId: input.clienteId ?? null,
					presetRol: input.presetRol ?? "client_content_editor",
					sendEmail: input.sendEmail,
				});
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "admin_crear_usuario",
				tablaAfectada: "user",
				registroId: createdUser.id,
				detalles: {
					email: normalizedEmail,
					rol: input.rol,
					clienteId: input.clienteId ?? null,
					deliveryMode: input.deliveryMode,
					emailSent: invitation?.emailSent ?? false,
				},
			});

			return {
				data: {
					userId: createdUser.id,
					email: normalizedEmail,
					temporaryPassword,
					activationUrl: invitation?.activationUrl ?? null,
					expiresAt: invitation?.expiresAt ?? null,
					emailSent: invitation?.emailSent ?? false,
					emailProvider: invitation?.emailProvider ?? "none",
					emailWarning: invitation?.emailWarning ?? null,
				},
			};
		}),

	actualizar: adminProcedure
		.input(PyonAdminUpdateUserSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await ctx.db
				.select()
				.from(user)
				.where(eq(user.id, input.userId));

			if (!existing) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Usuario no encontrado",
				});
			}

			if (ctx.user.id === input.userId) {
				if (input.accountStatus === "suspended" || input.banned === true) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: "No puedes suspender tu propia cuenta",
					});
				}
				if (input.rol === "cliente") {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: "No puedes quitarte el rol de administrador",
					});
				}
			}

			const patch: Partial<typeof user.$inferInsert> = {
				updatedAt: new Date(),
			};
			if (input.name !== undefined) patch.name = input.name;
			if (input.rol !== undefined) patch.rol = input.rol;
			if (input.rut !== undefined) patch.rut = input.rut || null;
			if (input.telefono !== undefined) patch.telefono = input.telefono || null;
			if (input.cargo !== undefined) patch.cargo = input.cargo || null;
			if (input.empresa !== undefined) patch.empresa = input.empresa || null;
			if (input.bio !== undefined) patch.bio = input.bio || null;
			if (input.timezone !== undefined) patch.timezone = input.timezone;
			if (input.locale !== undefined) patch.locale = input.locale;
			if (input.notasInternas !== undefined) {
				patch.notasInternas = input.notasInternas || null;
			}
			if (input.clienteId !== undefined) {
				patch.clienteId = input.clienteId || null;
			}
			if (input.accountStatus !== undefined) {
				patch.accountStatus = input.accountStatus;
				if (input.accountStatus === "suspended") {
					patch.banned = true;
				} else if (input.accountStatus === "active") {
					patch.banned = false;
				}
			}
			if (input.banned !== undefined) patch.banned = input.banned;
			if (input.banReason !== undefined) {
				patch.banReason = input.banReason || null;
			}

			const [updated] = await ctx.db
				.update(user)
				.set(patch)
				.where(eq(user.id, input.userId))
				.returning();

			if (patch.accountStatus === "suspended" || patch.banned === true) {
				await ctx.db.delete(session).where(eq(session.userId, input.userId));
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "admin_actualizar_usuario",
				tablaAfectada: "user",
				registroId: input.userId,
				detalles: { campos: Object.keys(input) },
			});

			return { data: updated };
		}),

	reenviarActivacion: adminProcedure
		.input(
			z.object({
				userId: z.string().min(1),
				clienteId: z.string().uuid().optional().nullable(),
				sendEmail: z.boolean().optional().default(true),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [target] = await ctx.db
				.select()
				.from(user)
				.where(eq(user.id, input.userId));

			if (!target) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Usuario no encontrado",
				});
			}

			const clienteId = input.clienteId ?? target.clienteId ?? null;
			let presetRol = "client_content_editor";
			if (clienteId) {
				const [mem] = await ctx.db
					.select({ presetRol: clienteMiembros.presetRol })
					.from(clienteMiembros)
					.where(
						and(
							eq(clienteMiembros.userId, target.id),
							eq(clienteMiembros.clienteId, clienteId),
						),
					);
				if (mem) presetRol = mem.presetRol;
			}

			const inv = await createPyonUserInvitation(ctx.db, ctx.env, {
				actor: ctx.user,
				userId: target.id,
				email: target.email,
				recipientName: target.name,
				clienteId,
				presetRol,
				sendEmail: input.sendEmail,
			});

			return { data: inv };
		}),

	revocarSesiones: adminProcedure
		.input(z.object({ userId: z.string().min(1) }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db.delete(session).where(eq(session.userId, input.userId));
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "revocar_sesiones_usuario",
				tablaAfectada: "session",
				registroId: input.userId,
			});
			return { success: true };
		}),

	asignarSitio: adminProcedure
		.input(
			z.object({
				userId: z.string().min(1),
				clienteId: z.string().uuid(),
				presetRol: PyonRolePresetSchema.default("client_content_editor"),
				overrides: PyonPermissionsOverridesSchema.optional(),
				activo: z.boolean().optional().default(true),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [targetUser] = await ctx.db
				.select({ id: user.id, clienteId: user.clienteId, rol: user.rol })
				.from(user)
				.where(eq(user.id, input.userId));

			if (!targetUser) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Usuario no encontrado",
				});
			}

			const now = new Date();
			const permisosJson = JSON.stringify(
				parsePyonPermissionsOverrides(input.overrides),
			);
			const invitedBy = ctx.user.id === "internal" ? null : ctx.user.id;

			const [existing] = await ctx.db
				.select({ id: clienteMiembros.id })
				.from(clienteMiembros)
				.where(
					and(
						eq(clienteMiembros.userId, input.userId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			if (existing) {
				await ctx.db
					.update(clienteMiembros)
					.set({
						presetRol: input.presetRol,
						permisosJson,
						activo: input.activo,
						invitedBy,
						updatedAt: now,
					})
					.where(eq(clienteMiembros.id, existing.id));
			} else {
				await ctx.db.insert(clienteMiembros).values({
					userId: input.userId,
					clienteId: input.clienteId,
					presetRol: input.presetRol,
					permisosJson,
					activo: input.activo,
					invitedBy,
					createdAt: now,
					updatedAt: now,
				});
			}

			if (targetUser.rol === "cliente" && !targetUser.clienteId) {
				await ctx.db
					.update(user)
					.set({ clienteId: input.clienteId, updatedAt: now })
					.where(eq(user.id, input.userId));
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "asignar_sitio_usuario",
				tablaAfectada: "cliente_miembros",
				registroId: input.userId,
				detalles: {
					clienteId: input.clienteId,
					presetRol: input.presetRol,
					activo: input.activo,
				},
			});

			return { success: true };
		}),
});
