import { Hono } from "hono";
import { createPyonD1Client } from "../db/client.js";
import { mercadoPagoWebhooks } from "../db/schema/central.js";
import { logger } from "../middleware/logger.js";
import { mpService } from "../services/mercadopago.js";

export const mercadopagoWebhookRouter = new Hono<{ Bindings: Env }>();

mercadopagoWebhookRouter.post("/", async (c) => {
	try {
		const payload = await c.req.json();
		const db = createPyonD1Client(c.env.DB);

		await db.insert(mercadoPagoWebhooks).values({
			payload,
			procesado: false,
		});

		await mpService.procesarWebhook(payload);
		logger.info("Webhook de Mercado Pago procesado exitosamente");
		return c.json({ status: "ok" }, 200);
	} catch (error) {
		logger.error({ error }, "Error procesando webhook de Mercado Pago");
		return c.json({ status: "error", message: "Internal server error" }, 500);
	}
});
