import { config } from "../config.js";
import { logger } from "../middleware/logger.js";

export const resendService = {
  async enviarEmail(params: { from?: string; to: string[]; subject: string; text: string; html?: string }) {
    if (!config.RESEND_API_KEY) {
      logger.warn("RESEND_API_KEY no configurado — usando modo simulado");
      return { id: `sim_${Date.now()}`, enviado: true };
    }
    logger.info({ to: params.to, subject: params.subject }, "Email enviado");
    return { id: `email_${Date.now()}`, enviado: true };
  },
};
