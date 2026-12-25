import { PyonMotionConfigSchema } from "@procyon/contracts";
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

// ── Animaciones disponibles por tier ──
const ANIMATION_SETS: Record<string, string[]> = {
	basic: ["fadeIn"],
	pro: ["fadeIn", "scrollReveal", "stagger"],
	business: [
		"fadeIn",
		"scrollReveal",
		"stagger",
		"parallax",
		"textReveal",
		"counter",
		"morph",
	],
};

const ANIMATION_LABELS: Record<string, string> = {
	fadeIn: "Fade In",
	scrollReveal: "Scroll Reveal",
	stagger: "Stagger (Escalonado)",
	parallax: "Parallax",
	textReveal: "Text Reveal",
	counter: "Contador Animado",
	morph: "Morph (SVG)",
};

const ANIMATION_DESCRIPTIONS: Record<string, string> = {
	fadeIn: "Aparicion suave al cargar la pagina",
	scrollReveal: "Elementos aparecen al hacer scroll",
	stagger: "Animacion escalonada de listas y grids",
	parallax: "Efecto de profundidad con scroll",
	textReveal: "Revelado de texto caracter por caracter",
	counter: "Numeros que cuentan hacia arriba",
	morph: "Transformacion suave entre formas SVG",
};

const easingSchema = z.enum([
	"ease",
	"ease-in",
	"ease-out",
	"ease-in-out",
	"cubic-bezier",
]);

const animationsSchema = z.object({
	enabled: z.record(z.string(), z.boolean()).optional(),
	duration: z.number().min(0.1).max(3).optional(),
	delay: z.number().min(0).max(2).optional(),
	easing: easingSchema.optional(),
});

export {
	ANIMATION_DESCRIPTIONS,
	ANIMATION_LABELS,
	ANIMATION_SETS,
	animationsSchema,
	easingSchema,
};

export const animationsRouter = router({
	obtener: protectedProcedure
		.input(z.object({ clienteId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			await assertPyonTenantAccess(ctx, input.clienteId);
			const cliente = await ctx.db
				.select({
					animations: clientes.animations,
					plan: clientes.plan,
					nombre: clientes.nombre,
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

			const tier = (cliente.plan as string) || "basic";
			const available =
				ANIMATION_SETS[tier as keyof typeof ANIMATION_SETS] ||
				ANIMATION_SETS.basic;
			const current = (cliente.animations as Record<string, unknown>) || {};

			return {
				data: {
					available,
					current,
					tier,
					plan: cliente.plan,
					labels: ANIMATION_LABELS,
					descriptions: ANIMATION_DESCRIPTIONS,
				},
			};
		}),

	actualizar: protectedProcedure
		.input(
			z.object({
				clienteId: z.string().uuid(),
				animations: z.union([PyonMotionConfigSchema, animationsSchema]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertPyonPermission(ctx, input.clienteId, "canEditMotion");
			const [actualizado] = await ctx.db
				.update(clientes)
				.set({ animations: input.animations })
				.where(eq(clientes.id, input.clienteId))
				.returning({
					id: clientes.id,
					nombre: clientes.nombre,
					animations: clientes.animations,
				});

			if (!actualizado) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Cliente no encontrado",
				});
			}

			logger.info({ clienteId: input.clienteId }, "Animaciones actualizadas");
			await recordPyonAuditLog(ctx.db, {
				user: ctx.user,
				accion: "actualizar_animaciones",
				tablaAfectada: "clientes",
				registroId: input.clienteId,
				detalles: { clienteId: input.clienteId },
			});
			return { data: actualizado };
		}),
});
