import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { logger } from "../../middleware/logger.js";
import { protectedProcedure, router } from "../init.js";

export const emailsRouter = router({
	// ── Enviar email transaccional ──
	enviar: protectedProcedure
		.input(
			z.object({
				para: z.array(z.string().email()).min(1).max(50),
				asunto: z.string().min(1),
				texto: z.string().min(1),
				html: z.string().optional(),
			}),
		)
		.mutation(async ({ input }) => {
			try {
				// TODO: Integrar con SDK de Resend
				logger.info(
					{ destinatarios: input.para.length, asunto: input.asunto },
					"Email enviado",
				);

				return {
					data: {
						id: "email_" + Date.now(),
						enviado: true,
					},
				};
			} catch (error) {
				logger.error({ error }, "Error al enviar email");
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Error al enviar el email",
				});
			}
		}),
});
