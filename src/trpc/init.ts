import { initTRPC, TRPCError } from "@trpc/server";
import type { PyonSessionUser } from "../middleware/auth.js";
import type { Context } from "./context.js";

// ── Inicializar tRPC ──
const t = initTRPC.context<Context>().create();

/**
 * Valida aislamiento multi-tenant: usuarios con rol `cliente` solo pueden
 * acceder a recursos pertenecientes a su propio `clienteId`.
 */
export function assertPyonTenantAccess(
	user: PyonSessionUser,
	clienteId: string,
): void {
	if (user.role === "cliente" && user.clienteId !== clienteId) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "No tienes acceso a este cliente",
		});
	}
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
