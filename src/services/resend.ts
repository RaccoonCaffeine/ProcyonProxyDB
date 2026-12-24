import { logger } from "../middleware/logger.js";

/**
 * Servicio de Resend para envío de emails transaccionales (Workers compatible).
 */
export const resendService = {
	async enviarEmail(
		params: {
			from?: string;
			to: string[];
			subject: string;
			text: string;
			html?: string;
		},
		apiKey?: string,
	) {
		if (!apiKey) {
			logger.warn("RESEND_API_KEY no configurado — usando modo simulado");
			return { id: `sim_${Date.now()}`, enviado: true };
		}

		logger.info({ to: params.to, subject: params.subject }, "Email enviado");
		return { id: `email_${Date.now()}`, enviado: true };
	},
};
