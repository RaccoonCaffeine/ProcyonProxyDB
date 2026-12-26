import {
	PYON_ROLE_PRESET_LABELS,
	PyonRolePresetSchema,
} from "@procyon/contracts";
import { hashPassword } from "better-auth/crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { PyonD1Database } from "../db/client.js";
import { account, clientes, user, userInvitations } from "../db/schema/d1.js";
import type { PyonSessionUser } from "../middleware/auth.js";
import { buildPyonActivationEmail, sendPyonEmail } from "./PyonEmailService.js";
import { recordPyonAuditLog } from "./PyonPermissionsService.js";

const DEFAULT_EXPIRES_HOURS = 72;

export function generatePyonToken(): string {
	const bytes = new Uint8Array(32);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function sanitizePyonRawToken(rawToken: string): string {
	return rawToken.replace(/[\s\u200B-\u200D\uFEFF]/g, "");
}

export async function hashPyonToken(rawToken: string): Promise<string> {
	const data = new TextEncoder().encode(rawToken);
	const digest = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

export async function createPyonUserInvitation(
	db: PyonD1Database,
	env: Env,
	opts: {
		actor: PyonSessionUser;
		userId: string;
		email: string;
		recipientName: string;
		clienteId?: string | null;
		presetRol?: string;
		sendEmail?: boolean;
		expiresHours?: number;
	},
) {
	const now = new Date();
	const expiresHours = opts.expiresHours ?? DEFAULT_EXPIRES_HOURS;
	const expiresAt = new Date(now.getTime() + expiresHours * 3600 * 1000);
	const rawToken = generatePyonToken();
	const tokenHash = await hashPyonToken(rawToken);

	// Revocar invitaciones previas pendientes para este usuario
	await db
		.update(userInvitations)
		.set({ revokedAt: now })
		.where(
			and(
				eq(userInvitations.userId, opts.userId),
				isNull(userInvitations.usedAt),
				isNull(userInvitations.revokedAt),
			),
		);

	const invitedBy = opts.actor.id === "internal" ? null : opts.actor.id;
	const presetRol = opts.presetRol || "client_content_editor";

	const [inserted] = await db
		.insert(userInvitations)
		.values({
			tokenHash,
			userId: opts.userId,
			email: opts.email.trim().toLowerCase(),
			clienteId: opts.clienteId ?? null,
			presetRol,
			invitedBy,
			expiresAt,
			sentViaEmail: false,
			createdAt: now,
		})
		.returning();

	const dashboardBase = (
		env.DASHBOARD_URL || "https://panel.procyondev.cl"
	).replace(/\/+$/, "");
	const activationUrl = `${dashboardBase}/activar?token=${encodeURIComponent(rawToken)}`;

	let siteName: string | null = null;
	if (opts.clienteId) {
		const [cli] = await db
			.select({ nombre: clientes.nombre })
			.from(clientes)
			.where(eq(clientes.id, opts.clienteId));
		siteName = cli?.nombre ?? null;
	}

	const parsedPreset = PyonRolePresetSchema.safeParse(presetRol);
	const presetLabel = parsedPreset.success
		? PYON_ROLE_PRESET_LABELS[parsedPreset.data].label
		: "Editor de Contenido";

	let emailSent = false;
	let emailProvider: "cloudflare" | "resend" | "none" = "none";
	let emailWarning: string | undefined;

	if (opts.sendEmail !== false) {
		const mailPayload = buildPyonActivationEmail({
			to: opts.email.trim().toLowerCase(),
			recipientName: opts.recipientName,
			siteName,
			presetLabel,
			activationUrl,
			expiresHours,
		});
		const mailRes = await sendPyonEmail(env, mailPayload);
		emailSent = mailRes.sent;
		emailProvider = mailRes.provider;
		emailWarning = mailRes.warning;

		if (emailSent) {
			await db
				.update(userInvitations)
				.set({ sentViaEmail: true })
				.where(eq(userInvitations.id, inserted.id));
		}
	}

	await recordPyonAuditLog(db, {
		user: opts.actor,
		accion: "crear_invitacion_activacion",
		tablaAfectada: "user_invitations",
		registroId: inserted.id,
		detalles: {
			targetUserId: opts.userId,
			email: opts.email,
			clienteId: opts.clienteId ?? null,
			presetRol,
			emailSent,
			emailProvider,
			emailWarning: emailWarning ?? null,
		},
	});

	return {
		invitationId: inserted.id,
		activationUrl,
		expiresAt: expiresAt.toISOString(),
		emailSent,
		emailProvider,
		emailWarning,
	};
}

export async function validatePyonInvitationToken(
	db: PyonD1Database,
	rawToken: string,
) {
	const trimmed = sanitizePyonRawToken(rawToken);
	if (trimmed.length < 16) {
		return { valid: false as const, reason: "Token inválido" };
	}

	const tokenHash = await hashPyonToken(trimmed);
	const [inv] = await db
		.select()
		.from(userInvitations)
		.where(eq(userInvitations.tokenHash, tokenHash));

	if (!inv) {
		return {
			valid: false as const,
			reason: "Enlace de activación no encontrado",
		};
	}
	if (inv.usedAt) {
		return {
			valid: false as const,
			reason: "Este enlace de activación ya fue utilizado",
		};
	}
	if (inv.revokedAt) {
		return {
			valid: false as const,
			reason: "Este enlace fue revocado. Solicita uno nuevo al administrador",
		};
	}
	if (inv.expiresAt.getTime() <= Date.now()) {
		return {
			valid: false as const,
			reason: "Este enlace ha expirado. Solicita uno nuevo al administrador",
		};
	}

	const [targetUser] = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			telefono: user.telefono,
		})
		.from(user)
		.where(eq(user.id, inv.userId));

	if (!targetUser) {
		return { valid: false as const, reason: "La cuenta asociada ya no existe" };
	}

	let clienteNombre: string | null = null;
	if (inv.clienteId) {
		const [cli] = await db
			.select({ nombre: clientes.nombre })
			.from(clientes)
			.where(eq(clientes.id, inv.clienteId));
		clienteNombre = cli?.nombre ?? null;
	}

	return {
		valid: true as const,
		invitationId: inv.id,
		userId: targetUser.id,
		email: targetUser.email,
		name: targetUser.name,
		telefono: targetUser.telefono ?? null,
		clienteId: inv.clienteId ?? null,
		clienteNombre,
		presetRol: inv.presetRol,
		expiresAt: inv.expiresAt.toISOString(),
	};
}

export async function activatePyonInvitation(
	db: PyonD1Database,
	rawToken: string,
	input: {
		name?: string;
		telefono?: string | null;
		password: string;
	},
) {
	const check = await validatePyonInvitationToken(db, rawToken);
	if (!check.valid) {
		return { ok: false as const, reason: check.reason };
	}

	const now = new Date();
	const hashedPassword = await hashPassword(input.password);

	const [existingAccount] = await db
		.select({ id: account.id })
		.from(account)
		.where(
			and(
				eq(account.userId, check.userId),
				eq(account.providerId, "credential"),
			),
		);

	if (existingAccount) {
		await db
			.update(account)
			.set({ password: hashedPassword, updatedAt: now })
			.where(eq(account.id, existingAccount.id));
	} else {
		await db.insert(account).values({
			id: crypto.randomUUID(),
			userId: check.userId,
			accountId: check.userId,
			providerId: "credential",
			password: hashedPassword,
			createdAt: now,
			updatedAt: now,
		});
	}

	const userPatch: Partial<typeof user.$inferInsert> = {
		emailVerified: true,
		accountStatus: "active",
		banned: false,
		banReason: null,
		updatedAt: now,
	};
	if (input.name?.trim()) userPatch.name = input.name.trim();
	if (input.telefono !== undefined) {
		userPatch.telefono = input.telefono?.trim() || null;
	}

	await db.update(user).set(userPatch).where(eq(user.id, check.userId));

	await db
		.update(userInvitations)
		.set({ usedAt: now })
		.where(eq(userInvitations.id, check.invitationId));

	await recordPyonAuditLog(db, {
		user: {
			id: check.userId,
			name: userPatch.name || check.name,
			email: check.email,
			image: null,
			role: "cliente",
			clienteId: check.clienteId,
		},
		accion: "cuenta_activada",
		tablaAfectada: "user",
		registroId: check.userId,
		detalles: {
			invitationId: check.invitationId,
			clienteId: check.clienteId,
		},
	});

	return {
		ok: true as const,
		email: check.email,
		clienteId: check.clienteId,
	};
}
