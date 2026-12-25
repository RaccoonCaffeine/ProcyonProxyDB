import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { PyonD1Database } from "../db/client.js";
import * as d1Schema from "../db/schema/d1.js";

/**
 * Comparación en tiempo constante usando Web Crypto (SHA-256 digest).
 * Evita timing attacks al validar secretos en Cloudflare Workers.
 */
export async function pyonTimingSafeEqual(
	a: string,
	b: string,
): Promise<boolean> {
	if (!a || !b) return false;
	const encoder = new TextEncoder();
	const [hashA, hashB] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(a)),
		crypto.subtle.digest("SHA-256", encoder.encode(b)),
	]);
	const bytesA = new Uint8Array(hashA);
	const bytesB = new Uint8Array(hashB);
	if (bytesA.length !== bytesB.length) return false;

	let diff = 0;
	for (let i = 0; i < bytesA.length; i++) {
		diff |= bytesA[i] ^ bytesB[i];
	}
	return diff === 0;
}

/**
 * Factory por request de Better Auth sobre Cloudflare D1 (SQLite).
 */
export function createPyonAuth(env: Env, db: PyonD1Database) {
	const secret = env.BETTER_AUTH_SECRET;
	if (!secret || secret.length < 32) {
		throw new Error(
			"BETTER_AUTH_SECRET no configurado o menor a 32 caracteres",
		);
	}

	const origins = (env.CORS_ORIGIN || "")
		.split(",")
		.map((o) => o.trim())
		.filter(Boolean);

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "sqlite",
			schema: {
				user: d1Schema.user,
				session: d1Schema.session,
				account: d1Schema.account,
				verification: d1Schema.verification,
			},
		}),
		secret,
		baseURL: env.BETTER_AUTH_URL,
		trustedOrigins: origins,
		user: {
			additionalFields: {
				rol: {
					type: "string",
					required: false,
					defaultValue: "admin",
					input: false,
				},
				role: {
					type: "string",
					required: false,
					input: false,
				},
				banned: {
					type: "boolean",
					required: false,
					input: false,
				},
				clienteId: {
					type: "string",
					required: false,
					input: false,
				},
				cargo: {
					type: "string",
					required: false,
					input: false,
				},
				accountStatus: {
					type: "string",
					required: false,
					input: false,
				},
			},
		},
		emailAndPassword: {
			enabled: true,
			autoSignIn: true,
		},
		socialProviders: {},
		plugins: [],
	});
}

export interface PyonSessionUser {
	id: string;
	name: string;
	email: string;
	image: string | null;
	role: string;
	clienteId: string | null;
}

/**
 * Obtiene el usuario autenticado a partir de:
 * 1. Header `x-internal-trust` comparado en tiempo constante con `env.INTERNAL_TRUST_SECRET`.
 * 2. Cookie de sesión Better Auth validada contra Cloudflare D1.
 */
export async function getSessionUser(
	request: Request,
	env: Env,
	db: PyonD1Database,
): Promise<{ user: PyonSessionUser } | null> {
	const internalTrust = request.headers.get("x-internal-trust") ?? "";
	const expectedSecret = env.INTERNAL_TRUST_SECRET ?? "";

	if (
		internalTrust &&
		expectedSecret &&
		(await pyonTimingSafeEqual(internalTrust, expectedSecret))
	) {
		return {
			user: {
				id: "internal",
				name: "Dashboard Proxy",
				email: "internal@procyondev.cl",
				image: null,
				role: "admin",
				clienteId: null,
			},
		};
	}

	try {
		const auth = createPyonAuth(env, db);
		const session = await auth.api.getSession({ headers: request.headers });
		if (!session?.user) return null;

		const rawUser = session.user as {
			email?: string | null;
			image?: string | null;
			rol?: string | null;
			role?: string | null;
			banned?: boolean | null;
			clienteId?: string | null;
			accountStatus?: string | null;
		};
		if (rawUser.banned === true || rawUser.accountStatus === "suspended") {
			return null;
		}

		return {
			user: {
				id: session.user.id,
				name: session.user.name,
				email: rawUser.email ?? "",
				image: rawUser.image ?? null,
				role: rawUser.rol ?? rawUser.role ?? "admin",
				clienteId: rawUser.clienteId ?? null,
			},
		};
	} catch {
		return null;
	}
}
