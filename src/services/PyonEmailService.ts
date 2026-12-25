import { logger } from "../middleware/logger.js";
import { resendService } from "./resend.js";

export interface PyonEmailSendResult {
	sent: boolean;
	provider: "cloudflare" | "resend" | "none";
	messageId?: string;
	warning?: string;
}

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

/**
 * Envía correos transaccionales desde `no-reply@procyondev.cl`.
 * Prioridad:
 * 1. Binding nativo Cloudflare Email Sending (`env.EMAIL`).
 * 2. Fallback Resend REST API (`env.RESEND_API_KEY`).
 * 3. Fallback resiliente (nunca lanza excepción: devuelve warning para copia manual del link).
 */
export async function sendPyonEmail(
	env: Env,
	params: {
		to: string;
		subject: string;
		html: string;
		text: string;
		replyTo?: string;
	},
): Promise<PyonEmailSendResult> {
	const fromEmail = env.EMAIL_FROM_ADDRESS || "no-reply@procyondev.cl";
	const fromName = env.EMAIL_FROM_NAME || "ProcyonDev";

	let cfWarning: string | undefined;

	if (env.EMAIL && typeof env.EMAIL.send === "function") {
		try {
			const res = await env.EMAIL.send({
				from: { email: fromEmail, name: fromName },
				to: params.to,
				subject: params.subject,
				html: params.html,
				text: params.text,
				...(params.replyTo ? { replyTo: params.replyTo } : {}),
			});
			logger.info(
				{ to: params.to, messageId: res.messageId, provider: "cloudflare" },
				"pyon_email_sent",
			);
			return {
				sent: true,
				provider: "cloudflare",
				messageId: res.messageId,
			};
		} catch (error) {
			cfWarning =
				error instanceof Error ? error.message : "Cloudflare Email falló";
			logger.warn(
				{ to: params.to, error: cfWarning },
				"pyon_cloudflare_email_fallback",
			);
		}
	} else {
		cfWarning = "Binding EMAIL no disponible";
	}

	if (env.RESEND_API_KEY?.startsWith("re_")) {
		const resendRes = await resendService.enviarEmail(
			{
				from: `${fromName} <${fromEmail}>`,
				to: [params.to],
				subject: params.subject,
				html: params.html,
				text: params.text,
				replyTo: params.replyTo,
			},
			env.RESEND_API_KEY,
		);
		if (resendRes.enviado) {
			return {
				sent: true,
				provider: "resend",
				messageId: resendRes.id ?? undefined,
			};
		}
		return {
			sent: false,
			provider: "none",
			warning: `${cfWarning}; ${resendRes.error || "Resend falló"}`,
		};
	}

	return {
		sent: false,
		provider: "none",
		warning: cfWarning,
	};
}

/**
 * Plantilla oficial Procyon v2 ("Ingeniería Austral") para activación de cuentas.
 */
export function buildPyonActivationEmail(opts: {
	to: string;
	recipientName: string;
	siteName?: string | null;
	presetLabel: string;
	activationUrl: string;
	expiresHours: number;
}): { to: string; subject: string; html: string; text: string } {
	const safeName = escapeHtml(opts.recipientName || "Hola");
	const safeSite = opts.siteName ? escapeHtml(opts.siteName) : null;
	const safePreset = escapeHtml(opts.presetLabel);
	const safeUrl = escapeHtml(opts.activationUrl);

	const subject = opts.siteName
		? `Activa tu cuenta en Procyon Studio — ${opts.siteName}`
		: "Activa tu cuenta en Procyon Dashboard";

	const introText = opts.siteName
		? `Se ha creado tu cuenta en Procyon Dashboard para gestionar el sitio "${opts.siteName}" con el rol "${opts.presetLabel}".`
		: `Se ha creado tu cuenta en Procyon Dashboard con el rol "${opts.presetLabel}".`;

	const text = [
		`Hola ${opts.recipientName},`,
		"",
		introText,
		"",
		"Para activar tu cuenta y elegir tu contraseña, abre este enlace:",
		opts.activationUrl,
		"",
		`Este enlace es de un solo uso y caduca en ${opts.expiresHours} horas.`,
		"",
		"Si no esperabas este correo, puedes ignorarlo.",
		"— Equipo ProcyonDev (https://procyondev.cl)",
	].join("\n");

	const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:32px 16px;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f5f5f7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#111215;border:1px solid rgba(255,255,255,0.1);border-radius:14px;overflow:hidden;">
    <tr>
      <td style="height:3px;background:linear-gradient(90deg,#4f7cff,#2dd4bf);"></td>
    </tr>
    <tr>
      <td style="padding:28px 32px;">
        <p style="margin:0 0 8px;font-family:monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#2dd4bf;">// ProcyonDev · Acceso</p>
        <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#ffffff;">Hola, ${safeName}</h1>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#a1a1aa;">
          Se ha creado tu cuenta en <strong style="color:#f5f5f7;">Procyon Dashboard</strong>${safeSite ? ` para gestionar <strong style="color:#f5f5f7;">${safeSite}</strong>` : ""} con el perfil <strong style="color:#2dd4bf;">${safePreset}</strong>.
        </p>
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
          <tr>
            <td style="border-radius:10px;background:#4f7cff;">
              <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Activar mi cuenta</a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 10px;font-size:12px;color:#94949e;line-height:1.5;">
          Este enlace es de <strong style="color:#f5f5f7;">un solo uso</strong> y expira en ${opts.expiresHours} horas. Si el botón no abre, copia y pega esta URL en tu navegador:
        </p>
        <p style="margin:0 0 20px;padding:10px 12px;background:#09090b;border:1px solid rgba(255,255,255,0.08);border-radius:8px;font-family:monospace;font-size:11px;color:#a1a1aa;word-break:break-all;">${safeUrl}</p>
        <p style="margin:0;font-size:11px;color:#71717a;border-top:1px solid rgba(255,255,255,0.08);padding-top:16px;">
          Enviado desde no-reply@procyondev.cl · Si no esperabas esta invitación, ignora este mensaje.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

	return { to: opts.to, subject, html, text };
}
