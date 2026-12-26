import {
	PyonGithubAccessLevelSchema,
	PyonPermissionsOverridesSchema,
	PyonRolePresetSchema,
	PyonUserDeliveryModeSchema,
	parsePyonPermissionsOverrides,
	resolvePyonPermissions,
} from "@procyon/contracts";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { clienteMiembros, clientes, user } from "../../db/schema/d1.js";
import { createPyonAuth } from "../../middleware/auth.js";
import { logger } from "../../middleware/logger.js";
import {
	createPyonUserInvitation,
	generatePyonToken,
} from "../../services/PyonInvitationService.js";
import {
	isPyonInternalAdmin,
	recordPyonAuditLog,
} from "../../services/PyonPermissionsService.js";
import {
	assertPyonPermission,
	assertPyonTenantAccess,
	protectedProcedure,
	router,
} from "../init.js";

function generateTemporaryPassword(length = 16): string {
	const chars =
		"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	let pwd = "";
	for (const b of bytes) {
		pwd += chars[b % chars.length];
	}
	return pwd;
}

async function assertTeamManager(
	ctx: Parameters<typeof assertPyonPermission>[0],
	clienteId: string,
) {
	if (isPyonInternalAdmin(ctx.user)) {
		return assertPyonTenantAccess(ctx, clienteId);
	}
	return assertPyonPermission(ctx, clienteId, "canManageTeam");
}

function serializeMemberRow(row: {
	id: string;
	userId: string;
	clienteId: string;
	name: string;
	email: string;
	userRol: string;
	accountStatus: string;
	emailVerified: boolean;
	presetRol: string;
	permisosJson: string;
	activo: boolean;
	githubUsername: string | null;
	githubAccessLevel: string;
	invitedBy: string | null;
	createdAt: Date;
	updatedAt: Date;
}) {
	const parsedPreset = PyonRolePresetSchema.safeParse(row.presetRol);
	const presetRol = parsedPreset.success
		? parsedPreset.data
		: "client_reviewer";
	const overrides = parsePyonPermissionsOverrides(row.permisosJson);
	const permissions = resolvePyonPermissions(presetRol, overrides);
	const parsedGh = PyonGithubAccessLevelSchema.safeParse(row.githubAccessLevel);
	const githubAccessLevel = parsedGh.success ? parsedGh.data : "none";

	return {
		id: row.id,
		userId: row.userId,
		clienteId: row.clienteId,
		name: row.name,
		email: row.email,
		userRol: row.userRol,
		accountStatus: row.accountStatus,
		emailVerified: row.emailVerified,
		presetRol,
		overrides,
		permissions,
		activo: row.activo,
		githubUsername: row.githubUsername ?? null,
		githubAccessLevel,
		invitedBy: row.invitedBy ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export const teamRouter = router({
	misPermisos: protectedProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const membership = await assertPyonTenantAccess(ctx, input.clienteId);
			return { data: membership };
		}),

	listarMiembros: protectedProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			await assertTeamManager(ctx, input.clienteId);

			const rows = await ctx.db
				.select({
					id: clienteMiembros.id,
					userId: clienteMiembros.userId,
					clienteId: clienteMiembros.clienteId,
					name: user.name,
					email: user.email,
					userRol: user.rol,
					accountStatus: user.accountStatus,
					emailVerified: user.emailVerified,
					presetRol: clienteMiembros.presetRol,
					permisosJson: clienteMiembros.permisosJson,
					activo: clienteMiembros.activo,
					githubUsername: clienteMiembros.githubUsername,
					githubAccessLevel: clienteMiembros.githubAccessLevel,
					invitedBy: clienteMiembros.invitedBy,
					createdAt: clienteMiembros.createdAt,
					updatedAt: clienteMiembros.updatedAt,
				})
				.from(clienteMiembros)
				.innerJoin(user, eq(clienteMiembros.userId, user.id))
				.where(eq(clienteMiembros.clienteId, input.clienteId))
				.orderBy(asc(clienteMiembros.createdAt));

			return { data: rows.map(serializeMemberRow) };
		}),

	invitarMiembro: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				email: z.string().trim().email().max(200),
				name: z.string().trim().min(1).max(120).optional(),
				password: z.string().min(8).max(128).optional(),
				deliveryMode: PyonUserDeliveryModeSchema.optional(),
				sendEmail: z.boolean().optional().default(true),
				presetRol: PyonRolePresetSchema.default("client_content_editor"),
				overrides: PyonPermissionsOverridesSchema.optional(),
				githubUsername: z.string().trim().max(100).optional().nullable(),
				githubAccessLevel:
					PyonGithubAccessLevelSchema.optional().default("none"),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertTeamManager(ctx, input.clienteId);
			const isAdmin = isPyonInternalAdmin(ctx.user);

			if (!isAdmin && input.presetRol === "procyon_super_admin") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"Solo administradores de Procyon pueden asignar el preset procyon_super_admin",
				});
			}

			const [cliente] = await ctx.db
				.select({ id: clientes.id })
				.from(clientes)
				.where(eq(clientes.id, input.clienteId));

			if (!cliente) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			const parsedOverrides = parsePyonPermissionsOverrides(input.overrides);
			if (!isAdmin && parsedOverrides.canAccessGithubRepo === true) {
				delete parsedOverrides.canAccessGithubRepo;
			}
			const safeGithubAccessLevel =
				!isAdmin && input.githubAccessLevel !== "none"
					? "none"
					: input.githubAccessLevel;

			const normalizedEmail = input.email.trim().toLowerCase();
			const existingUsers = await ctx.db
				.select()
				.from(user)
				.where(eq(user.email, normalizedEmail));
			let targetUser = existingUsers[0] ?? null;
			let temporaryPassword: string | null = null;
			let createdWithActivation = false;
			let invitation: Awaited<
				ReturnType<typeof createPyonUserInvitation>
			> | null = null;

			if (!targetUser) {
				const derivedName =
					input.name?.trim() ||
					normalizedEmail.split("@")[0]?.replace(/[._-]+/g, " ") ||
					"Usuario Cliente";
				const useActivationLink =
					input.deliveryMode === "activation_link" && !input.password;
				const generatedPwd = !input.password && !useActivationLink;
				const effectivePassword = useActivationLink
					? `${generatePyonToken().slice(0, 14)}A1!`
					: (input.password ?? generateTemporaryPassword(16));

				try {
					const auth = createPyonAuth(ctx.env, ctx.db);
					await auth.api.signUpEmail({
						body: {
							name: derivedName,
							email: normalizedEmail,
							password: effectivePassword,
						},
					});
				} catch (error) {
					logger.error(
						{ error, email: normalizedEmail },
						"team_invite_signup_error",
					);
					throw new TRPCError({
						code: "INTERNAL_SERVER_ERROR",
						message: "No se pudo crear la cuenta del usuario invitado",
					});
				}

				const createdUsers = await ctx.db
					.select()
					.from(user)
					.where(eq(user.email, normalizedEmail));
				targetUser = createdUsers[0] ?? null;
				if (!targetUser) {
					throw new TRPCError({
						code: "INTERNAL_SERVER_ERROR",
						message: "Usuario creado no encontrado en D1",
					});
				}

				await ctx.db
					.update(user)
					.set({
						rol: "cliente",
						clienteId: input.clienteId,
						accountStatus: useActivationLink ? "pending_activation" : "active",
						emailVerified: !useActivationLink,
						updatedAt: new Date(),
					})
					.where(eq(user.id, targetUser.id));

				if (generatedPwd) {
					temporaryPassword = effectivePassword;
				}
				if (useActivationLink) {
					createdWithActivation = true;
				}
			} else {
				if (targetUser.rol === "cliente" && !targetUser.clienteId) {
					await ctx.db
						.update(user)
						.set({
							clienteId: input.clienteId,
							updatedAt: new Date(),
						})
						.where(eq(user.id, targetUser.id));
				}
				if (
					targetUser.accountStatus === "pending_activation" &&
					input.deliveryMode === "activation_link" &&
					!input.password
				) {
					createdWithActivation = true;
				}
			}

			const now = new Date();
			const permisosJson = JSON.stringify(parsedOverrides);
			const invitedBy = ctx.user.id === "internal" ? null : ctx.user.id;
			const githubUsername = input.githubUsername?.trim() || null;

			const [existingMembership] = await ctx.db
				.select()
				.from(clienteMiembros)
				.where(
					and(
						eq(clienteMiembros.userId, targetUser.id),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			let membershipId: string;
			if (existingMembership) {
				const [updated] = await ctx.db
					.update(clienteMiembros)
					.set({
						presetRol: input.presetRol,
						permisosJson,
						activo: true,
						githubUsername,
						githubAccessLevel: safeGithubAccessLevel,
						invitedBy,
						updatedAt: now,
					})
					.where(eq(clienteMiembros.id, existingMembership.id))
					.returning();
				membershipId = updated.id;
			} else {
				const [inserted] = await ctx.db
					.insert(clienteMiembros)
					.values({
						userId: targetUser.id,
						clienteId: input.clienteId,
						presetRol: input.presetRol,
						permisosJson,
						activo: true,
						githubUsername,
						githubAccessLevel: safeGithubAccessLevel,
						invitedBy,
						createdAt: now,
						updatedAt: now,
					})
					.returning();
				membershipId = inserted.id;
			}

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "invitar_miembro",
				tablaAfectada: "cliente_miembros",
				registroId: membershipId,
				detalles: {
					clienteId: input.clienteId,
					targetUserId: targetUser.id,
					email: normalizedEmail,
					presetRol: input.presetRol,
					overrides: parsedOverrides,
					githubUsername,
					githubAccessLevel: safeGithubAccessLevel,
					cuentaNueva: temporaryPassword !== null || Boolean(input.password),
				},
			});

			const [joined] = await ctx.db
				.select({
					id: clienteMiembros.id,
					userId: clienteMiembros.userId,
					clienteId: clienteMiembros.clienteId,
					name: user.name,
					email: user.email,
					userRol: user.rol,
					accountStatus: user.accountStatus,
					emailVerified: user.emailVerified,
					presetRol: clienteMiembros.presetRol,
					permisosJson: clienteMiembros.permisosJson,
					activo: clienteMiembros.activo,
					githubUsername: clienteMiembros.githubUsername,
					githubAccessLevel: clienteMiembros.githubAccessLevel,
					invitedBy: clienteMiembros.invitedBy,
					createdAt: clienteMiembros.createdAt,
					updatedAt: clienteMiembros.updatedAt,
				})
				.from(clienteMiembros)
				.innerJoin(user, eq(clienteMiembros.userId, user.id))
				.where(eq(clienteMiembros.id, membershipId));

			if (createdWithActivation) {
				invitation = await createPyonUserInvitation(ctx.db, ctx.env, {
					actor: ctx.user,
					userId: targetUser.id,
					email: normalizedEmail,
					recipientName: targetUser.name,
					clienteId: input.clienteId,
					presetRol: input.presetRol,
					sendEmail: input.sendEmail,
				});
			}

			return {
				data: {
					member: joined ? serializeMemberRow(joined) : null,
					temporaryPassword,
					activationUrl: invitation?.activationUrl ?? null,
					emailSent: invitation?.emailSent ?? false,
					emailProvider: invitation?.emailProvider ?? "none",
					emailWarning: invitation?.emailWarning ?? null,
				},
			};
		}),

	actualizarPermisos: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				miembroId: z.string().uuid(),
				presetRol: PyonRolePresetSchema.optional(),
				overrides: PyonPermissionsOverridesSchema.optional(),
				activo: z.boolean().optional(),
				githubUsername: z.string().trim().max(100).optional().nullable(),
				githubAccessLevel: PyonGithubAccessLevelSchema.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertTeamManager(ctx, input.clienteId);
			const isAdmin = isPyonInternalAdmin(ctx.user);

			const [current] = await ctx.db
				.select()
				.from(clienteMiembros)
				.where(
					and(
						eq(clienteMiembros.id, input.miembroId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			if (!current) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Miembro no encontrado para este cliente",
				});
			}

			if (!isAdmin && input.presetRol === "procyon_super_admin") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"Solo administradores de Procyon pueden asignar procyon_super_admin",
				});
			}

			const nextPreset = input.presetRol ?? current.presetRol;
			const nextOverrides =
				input.overrides !== undefined
					? parsePyonPermissionsOverrides(input.overrides)
					: parsePyonPermissionsOverrides(current.permisosJson);

			const resolvedNext = resolvePyonPermissions(nextPreset, nextOverrides);
			if (!isAdmin && current.userId === ctx.user.id) {
				if (!resolvedNext.canManageTeam || input.activo === false) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message:
							"No puedes revocar tu propio acceso ni quitarte canManageTeam",
					});
				}
			}

			if (!isAdmin && input.overrides?.canAccessGithubRepo !== undefined) {
				const prevOverrides = parsePyonPermissionsOverrides(
					current.permisosJson,
				);
				if (prevOverrides.canAccessGithubRepo === undefined) {
					delete nextOverrides.canAccessGithubRepo;
				} else {
					nextOverrides.canAccessGithubRepo = prevOverrides.canAccessGithubRepo;
				}
			}

			const patch: Partial<typeof clienteMiembros.$inferInsert> = {
				presetRol: nextPreset as
					| "procyon_super_admin"
					| "client_content_editor"
					| "client_reviewer"
					| "custom",
				permisosJson: JSON.stringify(nextOverrides),
				updatedAt: new Date(),
			};

			if (typeof input.activo === "boolean") {
				patch.activo = input.activo;
			}
			if (input.githubUsername !== undefined) {
				patch.githubUsername = input.githubUsername?.trim() || null;
			}
			if (input.githubAccessLevel !== undefined && isAdmin) {
				patch.githubAccessLevel = input.githubAccessLevel;
			}

			await ctx.db
				.update(clienteMiembros)
				.set(patch)
				.where(
					and(
						eq(clienteMiembros.id, input.miembroId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_permisos_miembro",
				tablaAfectada: "cliente_miembros",
				registroId: input.miembroId,
				detalles: {
					clienteId: input.clienteId,
					targetUserId: current.userId,
					presetRol: nextPreset,
					overrides: nextOverrides,
					activo: patch.activo ?? current.activo,
					githubUsername:
						patch.githubUsername !== undefined
							? patch.githubUsername
							: current.githubUsername,
					githubAccessLevel:
						patch.githubAccessLevel ?? current.githubAccessLevel,
				},
			});

			const [joined] = await ctx.db
				.select({
					id: clienteMiembros.id,
					userId: clienteMiembros.userId,
					clienteId: clienteMiembros.clienteId,
					name: user.name,
					email: user.email,
					userRol: user.rol,
					accountStatus: user.accountStatus,
					emailVerified: user.emailVerified,
					presetRol: clienteMiembros.presetRol,
					permisosJson: clienteMiembros.permisosJson,
					activo: clienteMiembros.activo,
					githubUsername: clienteMiembros.githubUsername,
					githubAccessLevel: clienteMiembros.githubAccessLevel,
					invitedBy: clienteMiembros.invitedBy,
					createdAt: clienteMiembros.createdAt,
					updatedAt: clienteMiembros.updatedAt,
				})
				.from(clienteMiembros)
				.innerJoin(user, eq(clienteMiembros.userId, user.id))
				.where(eq(clienteMiembros.id, input.miembroId));

			return { data: joined ? serializeMemberRow(joined) : null };
		}),

	revocarMiembro: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				miembroId: z.string().uuid(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertTeamManager(ctx, input.clienteId);

			const [current] = await ctx.db
				.select()
				.from(clienteMiembros)
				.where(
					and(
						eq(clienteMiembros.id, input.miembroId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			if (!current) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Miembro no encontrado para este cliente",
				});
			}

			if (!isPyonInternalAdmin(ctx.user) && current.userId === ctx.user.id) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "No puedes revocar tu propio acceso",
				});
			}

			await ctx.db
				.update(clienteMiembros)
				.set({ activo: false, updatedAt: new Date() })
				.where(
					and(
						eq(clienteMiembros.id, input.miembroId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "revocar_miembro",
				tablaAfectada: "cliente_miembros",
				registroId: input.miembroId,
				detalles: {
					clienteId: input.clienteId,
					targetUserId: current.userId,
				},
			});

			return { success: true };
		}),

	reenviarActivacion: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				miembroId: z.string().uuid(),
				sendEmail: z.boolean().optional().default(true),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertTeamManager(ctx, input.clienteId);

			const [row] = await ctx.db
				.select({
					userId: clienteMiembros.userId,
					presetRol: clienteMiembros.presetRol,
					name: user.name,
					email: user.email,
				})
				.from(clienteMiembros)
				.innerJoin(user, eq(clienteMiembros.userId, user.id))
				.where(
					and(
						eq(clienteMiembros.id, input.miembroId),
						eq(clienteMiembros.clienteId, input.clienteId),
					),
				);

			if (!row) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Miembro no encontrado para este cliente",
				});
			}

			const invitation = await createPyonUserInvitation(ctx.db, ctx.env, {
				actor: ctx.user,
				userId: row.userId,
				email: row.email,
				recipientName: row.name,
				clienteId: input.clienteId,
				presetRol: row.presetRol,
				sendEmail: input.sendEmail,
			});

			return { data: invitation };
		}),
});
