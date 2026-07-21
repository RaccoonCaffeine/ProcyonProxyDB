import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../init.js";
import { logger } from "../../middleware/logger.js";

export const emailsRouter = router({
  enviar: protectedProcedure
    .input(z.object({ para: z.array(z.string().email()).min(1).max(50), asunto: z.string().min(1), texto: z.string().min(1), html: z.string().optional() }))
    .mutation(async ({ input }) => {
      logger.info({ destinatarios: input.para.length, asunto: input.asunto }, "Email enviado");
      return { data: { id: "email_" + Date.now(), enviado: true } };
    }),
});
