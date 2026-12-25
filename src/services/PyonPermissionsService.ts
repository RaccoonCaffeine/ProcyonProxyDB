import {
	PYON_ROLE_PRESETS,
	type PyonGithubAccessLevel,
	PyonGithubAccessLevelSchema,
	type PyonPermissions,
	type PyonPermissionsOverrides,
	type PyonRolePreset,
	PyonRolePresetSchema,
	parsePyonPermissionsOverrides,
	resolvePyonPermissions,
} from "@procyon/contracts";
import { and, eq } from "drizzle-orm";
import type { PyonD1Database } from "../db/client.js";
import { auditLogs, clienteMiembros } from "../db/schema/d1.js";
import type { PyonSessionUser } from "../middleware/auth.js";

export interface PyonResolvedMembership {
	clienteId: string;
	presetRol: PyonRolePreset;
	overrides: PyonPermissionsOverrides;
	permissions: PyonPermissions;
	isProcyonAdmin: boolean;
	activo: boolean;
	githubUsername: string | null;
	githubAccessLevel: PyonGithubAccessLevel;
}

/**
 * Bypass explícito y documentado para el equipo interno de Procyon
 * (`super_admin`, `admin`, `soporte` — es decir, todo rol distinto de `cliente`).
 */
export function isPyonInternalAdmin(user: PyonSessionUser): boolean {
	return user.role !== "cliente";
}

/**
 * Resuelve la membresía y permisos efectivos de un usuario para un `clienteId`.
 * - Internos Procyon: `procyon_super_admin` con todos los flags activos.
 * - Usuarios `cliente`: consulta `cliente_miembros` por `(userId, clienteId)`.
 *   - Fila activa: `resolvePyonPermissions(presetRol, permisosJson)`.
 *   - Fila inactiva (revocada): retorna `null` (NUNCA hace fallback a `user.clienteId`).
 *   - Sin fila, pero `user.clienteId === clienteId`: compatibilidad transitoria `client_content_editor`.
 */
export async function resolvePyonMembership(
	db: PyonD1Database,
	user: PyonSessionUser,
	clienteId: string,
): Promise<PyonResolvedMembership | null> {
	if (isPyonInternalAdmin(user)) {
		return {
			clienteId,
			presetRol: "procyon_super_admin",
			overrides: {},
			permissions: { ...PYON_ROLE_PRESETS.procyon_super_admin },
			isProcyonAdmin: true,
			activo: true,
			githubUsername: null,
			githubAccessLevel: "none",
		};
	}

	const [row] = await db
		.select()
		.from(clienteMiembros)
		.where(
			and(
				eq(clienteMiembros.userId, user.id),
				eq(clienteMiembros.clienteId, clienteId),
			),
		);

	if (row) {
		if (!row.activo) {
			return null;
		}
		const parsedPreset = PyonRolePresetSchema.safeParse(row.presetRol);
		const presetRol: PyonRolePreset = parsedPreset.success
			? parsedPreset.data
			: "client_reviewer";
		const overrides = parsePyonPermissionsOverrides(row.permisosJson);
		const parsedGh = PyonGithubAccessLevelSchema.safeParse(
			row.githubAccessLevel,
		);
		const githubAccessLevel: PyonGithubAccessLevel = parsedGh.success
			? parsedGh.data
			: "none";

		return {
			clienteId,
			presetRol,
			overrides,
			permissions: resolvePyonPermissions(presetRol, overrides),
			isProcyonAdmin: false,
			activo: true,
			githubUsername: row.githubUsername ?? null,
			githubAccessLevel,
		};
	}

	// Compatibilidad transitoria únicamente si NO existe fila en cliente_miembros
	if (user.clienteId && user.clienteId === clienteId) {
		return {
			clienteId,
			presetRol: "client_content_editor",
			overrides: {},
			permissions: { ...PYON_ROLE_PRESETS.client_content_editor },
			isProcyonAdmin: false,
			activo: true,
			githubUsername: null,
			githubAccessLevel: "none",
		};
	}

	return null;
}

/**
 * Devuelve todos los `clienteId` accesibles para un usuario `cliente`.
 * Excluye explícitamente cualquier cliente cuya membresía esté revocada (`activo = false`).
 */
export async function listUserAccessibleClientIds(
	db: PyonD1Database,
	user: PyonSessionUser,
): Promise<string[]> {
	const rows = await db
		.select({
			clienteId: clienteMiembros.clienteId,
			activo: clienteMiembros.activo,
		})
		.from(clienteMiembros)
		.where(eq(clienteMiembros.userId, user.id));

	const revokedSet = new Set<string>();
	const activeSet = new Set<string>();

	for (const row of rows) {
		if (row.activo) {
			activeSet.add(row.clienteId);
		} else {
			revokedSet.add(row.clienteId);
		}
	}

	if (user.clienteId && !revokedSet.has(user.clienteId)) {
		activeSet.add(user.clienteId);
	}

	return Array.from(activeSet);
}

/**
 * Registra trazabilidad en `audit_logs`.
 * IMPORTANTE: `audit_logs.usuario_id` referencia `perfiles(id)` (no `user(id)`),
 * por lo que se deja omitido/null y el actor se persiste dentro de `detalles`.
 */
export async function recordPyonAuditLog(
	db: PyonD1Database,
	entry: {
		user: PyonSessionUser;
		accion: string;
		tablaAfectada: string;
		registroId?: string | null;
		detalles?: Record<string, unknown>;
	},
): Promise<void> {
	try {
		await db.insert(auditLogs).values({
			accion: entry.accion,
			tablaAfectada: entry.tablaAfectada,
			registroId: entry.registroId ?? null,
			detalles: {
				actorUserId: entry.user.id,
				actorName: entry.user.name,
				actorRole: entry.user.role,
				...(entry.detalles ?? {}),
			},
		});
	} catch {
		// No interrumpir el flujo si la inserción de auditoría falla
	}
}
