import { config } from "../config.js";
import { logger } from "../middleware/logger.js";

export const mpService = {
  async crearPreferencia(params: { titulo: string; monto: number; descripcion?: string; emailPagador?: string }) {
    if (!config.MP_ACCESS_TOKEN) {
      logger.warn("MP_ACCESS_TOKEN no configurado — usando modo simulado");
      return { id: `sim_${Date.now()}`, initPoint: "https://mercadopago.cl/simulado" };
    }
    logger.info({ params }, "Preferencia de pago creada");
    return { id: `pref_${Date.now()}`, initPoint: "https://..." };
  },
  async procesarWebhook(payload: unknown) {
    logger.info({ payload }, "Webhook de Mercado Pago recibido");
    return { recibido: true };
  },
};
