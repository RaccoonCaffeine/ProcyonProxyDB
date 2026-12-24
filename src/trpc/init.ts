import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context.js";

// ── Inicializar tRPC ──
const t = initTRPC.context<Context>().create();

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

// ── Procedimientos base ──
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(isAuthed);
export const router = t.router;
