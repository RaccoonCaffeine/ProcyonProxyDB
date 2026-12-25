import type { PyonPermissionFlag } from "@procyon/contracts";
import { initTRPC, TRPCError } from "@trpc/server";
import type { PyonD1Database } from "../db/client.js";
import type { PyonSessionUser } from "../middleware/auth.js";
import { logger } from "../middleware/logger.js";
import {
	type PyonResolvedMembership,
	recordPyonAuditLog,
	resolvePyonMembership,
} from "../services/PyonPermissionsService.js";
import type { Context } from "./context.js";

// ── Inicializar tRPC ──
const t = initTRPC.context<Context>().create();

/**
 * Valida acceso activo al tenant `clienteId` y devuelve la membresía resuelta.
 * - Internos Procyon: bypass explícito como `procyon_super_admin`.
 * - Usuarios `cliente`: exige membresía activa en `cliente_miembros` (o fallback transitorio
 *   si no existe fila para `user.clienteId`).
 */
export async function assertPyonTenantAccess(
	ctx: { db: PyonD1Database; user: PyonSessionUser },
	clienteId: string,
): Promise<PyonResolvedMembership> {
	const membership = await resolvePyonMembership(ctx.db, ctx.user, clienteId);
	if (!membership) {
		await recordPyonAuditLog(ctx.db, {
			user: ctx.user,
			accion: "acceso_denegado",
			tablaAfectada: "cliente_miembros",
			registroId: clienteId,
			detalles: { clienteId },
		});
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "No tienes acceso activo a este cliente",
		});
	}
	return membership;
}

/**
 * Defense-in-depth server-side: exige acceso al tenant y que el flag indicado sea `true`.
 */
export async function assertPyonPermission(
	ctx: { db: PyonD1Database; user: PyonSessionUser },
	clienteId: string,
	flag: PyonPermissionFlag,
): Promise<PyonResolvedMembership> {
	const membership = await assertPyonTenantAccess(ctx, clienteId);
	if (!membership.permissions[flag]) {
		logger.warn(
			{
				userId: ctx.user.id,
				role: ctx.user.role,
				clienteId,
				flag,
				presetRol: membership.presetRol,
			},
			"pyon_permission_denied",
		);
		await recordPyonAuditLog(ctx.db, {
			user: ctx.user,
			accion: "permiso_denegado",
			tablaAfectada: "cliente_miembros",
			registroId: clienteId,
			detalles: {
				clienteId,
				flag,
				presetRol: membership.presetRol,
			},
		});
		throw new TRPCError({
			code: "FORBIDDEN",
			message: `Permiso insuficiente: requiere ${flag}`,
		});
	}
	return membership;
}

// ── Middleware de autenticacion ──
const isAuthed = t.middleware(({ ctx, next }) => {
	if (!ctx.user) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Debes iniciar sesion para acceder a este recurso",
		});
	}
	return next({
		ctx: {
			...ctx,
			user: ctx.user,
		},
	});
});

// ── Middleware solo administradores/soporte (excluye rol cliente) ──
const isAdmin = isAuthed.unstable_pipe(({ ctx, next }) => {
	if (ctx.user.role === "cliente") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Requiere permisos de administrador",
		});
	}
	return next({ ctx });
});

// ── Procedimientos base ──
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(isAuthed);
export const adminProcedure = t.procedure.use(isAdmin);
export const router = t.router;
