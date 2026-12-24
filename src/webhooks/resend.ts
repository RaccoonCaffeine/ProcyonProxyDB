import { Hono } from "hono";
import { logger } from "../middleware/logger.js";

export const resendWebhookRouter = new Hono<{ Bindings: Env }>();

resendWebhookRouter.post("/", async (c) => {
	try {
		const payload = await c.req.json();
		logger.info({ payload }, "Webhook de Resend recibido");
		return c.json({ status: "ok" }, 200);
	} catch (error) {
		logger.error({ error }, "Error procesando webhook de Resend");
		return c.json({ status: "error", message: "Internal server error" }, 500);
	}
});
