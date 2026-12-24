import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { logger } from "../../middleware/logger.js";
import { protectedProcedure, router } from "../init.js";

export const paymentsRouter = router({
	// ── Crear preferencia de pago en Mercado Pago ──
	crearPreferencia: protectedProcedure
		.input(
			z.object({
				titulo: z.string(),
				monto: z.number().positive(),
				clienteId: z.string().uuid(),
				descripcion: z.string().optional(),
			}),
		)
		.mutation(async ({ input }) => {
			try {
				// TODO: Implementar integracion real con SDK de Mercado Pago
				logger.info(
					{ clienteId: input.clienteId, monto: input.monto },
					"Preferencia de pago solicitada",
				);

				return {
					data: {
						id: "pref_temp_" + Date.now(),
						initPoint:
							"https://www.mercadopago.cl/checkout/v1/redirect?pref_id=...",
					},
				};
			} catch (error) {
				logger.error({ error }, "Error al crear preferencia de pago");
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Error al crear la preferencia de pago",
				});
			}
		}),

	// ── Obtener estado de una suscripcion ──
	estadoSuscripcion: protectedProcedure
		.input(z.object({ subscriptionId: z.string() }))
		.query(async ({ input }) => {
			// TODO: Consultar estado real en Mercado Pago
			return {
				data: {
					subscriptionId: input.subscriptionId,
					estado: "active",
					proximoPago: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
				},
			};
		}),
});
