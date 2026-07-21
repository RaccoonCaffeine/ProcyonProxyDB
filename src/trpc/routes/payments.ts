import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../init.js";
import { logger } from "../../middleware/logger.js";

export const paymentsRouter = router({
  crearPreferencia: protectedProcedure
    .input(z.object({ titulo: z.string(), monto: z.number().positive(), clienteId: z.string().uuid(), descripcion: z.string().optional() }))
    .mutation(async ({ input }) => {
      logger.info({ clienteId: input.clienteId, monto: input.monto }, "Preferencia de pago solicitada");
      return { data: { id: "pref_temp_" + Date.now(), initPoint: "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=..." } };
    }),

  estadoSuscripcion: protectedProcedure
    .input(z.object({ subscriptionId: z.string() }))
    .query(async ({ input }) => {
      return { data: { subscriptionId: input.subscriptionId, estado: "active", proximoPago: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } };
    }),
});
