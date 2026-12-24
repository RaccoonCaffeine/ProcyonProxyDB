// ── Servicio de publicación de sitios estáticos (DIP / SRP) ──
import { logger } from "../middleware/logger.js";

export interface PyonDeployPayload {
	clienteId: string;
	paginaId?: string;
	slug?: string;
	triggeredAt: string;
}

export interface PyonPublishResult {
	triggered: boolean;
	status?: number;
	message: string;
}

export interface PyonPublishAdapter {
	triggerDeploy(
		hookUrl: string,
		payload: PyonDeployPayload,
	): Promise<PyonPublishResult>;
}

export class PyonWebhookPublishAdapter implements PyonPublishAdapter {
	async triggerDeploy(
		hookUrl: string,
		payload: PyonDeployPayload,
	): Promise<PyonPublishResult> {
		try {
			const res = await fetch(hookUrl, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
				signal: AbortSignal.timeout(10_000),
			});

			if (!res.ok) {
				logger.warn(
					{ clienteId: payload.clienteId, status: res.status },
					"Deploy hook respondió con error",
				);
				return {
					triggered: false,
					status: res.status,
					message: `Deploy hook respondió HTTP ${res.status}`,
				};
			}

			logger.info(
				{ clienteId: payload.clienteId, status: res.status },
				"Deploy hook disparado correctamente",
			);
			return {
				triggered: true,
				status: res.status,
				message: "Rebuild disparado correctamente",
			};
		} catch (error) {
			const msg =
				error instanceof Error ? error.message : "Error de red al publicar";
			logger.error(
				{ clienteId: payload.clienteId, error: msg },
				"Error disparando deploy hook",
			);
			return {
				triggered: false,
				message: `No se pudo disparar el deploy hook: ${msg}`,
			};
		}
	}
}

export const pyonPublishService: PyonPublishAdapter =
	new PyonWebhookPublishAdapter();
