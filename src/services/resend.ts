import { logger } from "../middleware/logger.js";

/**
 * Servicio de Resend (REST API compatible con Cloudflare Workers).
 */
export const resendService = {
	async enviarEmail(
		params: {
			from?: string;
			to: string[];
			subject: string;
			text: string;
			html?: string;
			replyTo?: string;
		},
		apiKey?: string,
	): Promise<{ id: string | null; enviado: boolean; error?: string }> {
		if (!apiKey?.startsWith("re_") || apiKey.length < 12) {
			logger.warn("RESEND_API_KEY no configurado — envío omitido");
			return {
				id: null,
				enviado: false,
				error: "RESEND_API_KEY no configurado",
			};
		}

		try {
			const res = await fetch("https://api.resend.com/emails", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					from: params.from || "ProcyonDev <no-reply@procyondev.cl>",
					to: params.to,
					subject: params.subject,
					text: params.text,
					...(params.html ? { html: params.html } : {}),
					...(params.replyTo ? { reply_to: params.replyTo } : {}),
				}),
			});

			if (!res.ok) {
				const errText = await res.text().catch(() => "");
				logger.warn(
					{ status: res.status, body: errText.slice(0, 200) },
					"resend_send_failed",
				);
				return {
					id: null,
					enviado: false,
					error: `Resend HTTP ${res.status}`,
				};
			}

			const payload = (await res.json().catch(() => ({}))) as { id?: string };
			logger.info(
				{ to: params.to, subject: params.subject, id: payload.id },
				"resend_email_sent",
			);
			return { id: payload.id ?? null, enviado: true };
		} catch (error) {
			logger.warn({ error }, "resend_send_exception");
			return {
				id: null,
				enviado: false,
				error: error instanceof Error ? error.message : "Error de red Resend",
			};
		}
	},
};
