import {
	index,
	integer,
	real,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// Schema unificado Cloudflare D1 (SQLite) para ProcyonProxyDB
// Incluye Better Auth + tablas centrales + tablas multi-tenant (cliente_id).
// ============================================================================

const uuidId = () =>
	text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());

const nowMs = (column: string) =>
	integer(column, { mode: "timestamp_ms" })
		.notNull()
		.$defaultFn(() => new Date());

// ── Better Auth ─────────────────────────────────────────────────────────────
export const user = sqliteTable(
	"user",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull(),
		email: text("email").notNull().unique(),
		emailVerified: integer("emailVerified", { mode: "boolean" })
			.notNull()
			.default(false),
		image: text("image"),
		createdAt: nowMs("createdAt"),
		updatedAt: nowMs("updatedAt"),
		rol: text("rol", { enum: ["super_admin", "admin", "soporte", "cliente"] })
			.notNull()
			.default("admin"),
		role: text("role"),
		clienteId: text("cliente_id"),
		banned: integer("banned", { mode: "boolean" }),
		banReason: text("banReason"),
		banExpires: integer("banExpires", { mode: "timestamp_ms" }),
		rut: text("rut"),
		telefono: text("telefono"),
		cargo: text("cargo"),
		empresa: text("empresa"),
		bio: text("bio"),
		timezone: text("timezone").notNull().default("America/Santiago"),
		locale: text("locale").notNull().default("es-CL"),
		accountStatus: text("account_status", {
			enum: ["active", "pending_activation", "suspended"],
		})
			.notNull()
			.default("active"),
		lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
		notasInternas: text("notas_internas"),
		preferenciasJson: text("preferencias_json").notNull().default("{}"),
	},
	(t) => [index("idx_user_cliente").on(t.clienteId)],
);

// ── Invitaciones y enlaces de activación (token SHA-256 de un solo uso) ─────
export const userInvitations = sqliteTable(
	"user_invitations",
	{
		id: uuidId(),
		tokenHash: text("token_hash").notNull().unique(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		email: text("email").notNull(),
		clienteId: text("cliente_id").references(() => clientes.id, {
			onDelete: "set null",
		}),
		presetRol: text("preset_rol").notNull().default("client_content_editor"),
		invitedBy: text("invited_by").references(() => user.id, {
			onDelete: "set null",
		}),
		expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
		usedAt: integer("used_at", { mode: "timestamp_ms" }),
		revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
		sentViaEmail: integer("sent_via_email", { mode: "boolean" })
			.notNull()
			.default(false),
		createdAt: nowMs("created_at"),
	},
	(t) => [
		index("idx_user_invitations_user").on(t.userId),
		index("idx_user_invitations_email").on(t.email),
		uniqueIndex("idx_user_invitations_token_hash").on(t.tokenHash),
	],
);

export const session = sqliteTable(
	"session",
	{
		id: text("id").primaryKey(),
		userId: text("userId")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		token: text("token").notNull().unique(),
		expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
		ipAddress: text("ipAddress"),
		userAgent: text("userAgent"),
		createdAt: nowMs("createdAt"),
		updatedAt: nowMs("updatedAt"),
	},
	(t) => [index("idx_session_user").on(t.userId)],
);

export const account = sqliteTable(
	"account",
	{
		id: text("id").primaryKey(),
		userId: text("userId")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accountId: text("accountId").notNull(),
		providerId: text("providerId").notNull(),
		accessToken: text("accessToken"),
		refreshToken: text("refreshToken"),
		idToken: text("idToken"),
		accessTokenExpiresAt: integer("accessTokenExpiresAt", {
			mode: "timestamp_ms",
		}),
		refreshTokenExpiresAt: integer("refreshTokenExpiresAt", {
			mode: "timestamp_ms",
		}),
		scope: text("scope"),
		password: text("password"),
		createdAt: nowMs("createdAt"),
		updatedAt: nowMs("updatedAt"),
	},
	(t) => [index("idx_account_user").on(t.userId)],
);

export const verification = sqliteTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
	createdAt: nowMs("createdAt"),
	updatedAt: nowMs("updatedAt"),
});

// ── Perfiles (Administradores del Dashboard) ────────────────────────────────
export const perfiles = sqliteTable("perfiles", {
	id: text("id").primaryKey(),
	nombre: text("nombre").notNull(),
	rol: text("rol", { enum: ["admin", "soporte"] }).notNull(),
	createdAt: nowMs("created_at"),
});

// ── Clientes (Tenants de la plataforma) ─────────────────────────────────────
export const clientes = sqliteTable("clientes", {
	id: uuidId(),
	nombre: text("nombre").notNull(),
	rut: text("rut").notNull().unique(),
	plan: text("plan", { enum: ["basic", "pro", "business"] })
		.notNull()
		.default("basic"),
	estado: text("estado", {
		enum: [
			"pendiente",
			"en_desarrollo",
			"en_revision",
			"activo",
			"impago",
			"suspendido",
			"de_baja",
		],
	})
		.notNull()
		.default("pendiente"),
	dominioPersonalizado: text("dominio_personalizado").unique(),
	previewUrl: text("preview_url"),
	deployHookUrl: text("deploy_hook_url"),
	satelliteUrl: text("satellite_url")
		.notNull()
		.default("cloudflare-d1://procyon-cms-db"),
	satelliteAnonKey: text("satellite_anon_key").notNull().default(""),
	mercadoPagoSubscriptionId: text("mercado_pago_subscription_id"),
	theme: text("theme", { mode: "json" })
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	animations: text("animations", { mode: "json" })
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	createdAt: nowMs("created_at"),
});

// ── Membresías multi-usuario y permisos granulares por cliente ──────────────
export const clienteMiembros = sqliteTable(
	"cliente_miembros",
	{
		id: uuidId(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		clienteId: text("cliente_id")
			.notNull()
			.references(() => clientes.id, { onDelete: "cascade" }),
		presetRol: text("preset_rol", {
			enum: [
				"procyon_super_admin",
				"client_content_editor",
				"client_reviewer",
				"custom",
			],
		})
			.notNull()
			.default("client_content_editor"),
		permisosJson: text("permisos_json").notNull().default("{}"),
		activo: integer("activo", { mode: "boolean" }).notNull().default(true),
		githubUsername: text("github_username"),
		githubAccessLevel: text("github_access_level", {
			enum: ["none", "read", "pr_data_only"],
		})
			.notNull()
			.default("none"),
		invitedBy: text("invited_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: nowMs("created_at"),
		updatedAt: nowMs("updated_at"),
	},
	(t) => [
		index("idx_cliente_miembros_user").on(t.userId),
		index("idx_cliente_miembros_cliente").on(t.clienteId),
		uniqueIndex("idx_cliente_miembros_user_cliente").on(t.userId, t.clienteId),
	],
);

// ── Webhooks de Mercado Pago (Auditoría) ────────────────────────────────────
export const mercadoPagoWebhooks = sqliteTable("mercado_pago_webhooks", {
	id: uuidId(),
	payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
	procesado: integer("procesado", { mode: "boolean" }).notNull().default(false),
	createdAt: nowMs("created_at"),
});

// ── Audit Logs (Trazabilidad) ───────────────────────────────────────────────
export const auditLogs = sqliteTable(
	"audit_logs",
	{
		id: uuidId(),
		usuarioId: text("usuario_id").references(() => perfiles.id, {
			onDelete: "set null",
		}),
		accion: text("accion").notNull(),
		tablaAfectada: text("tabla_afectada").notNull(),
		registroId: text("registro_id"),
		detalles: text("detalles", { mode: "json" })
			.$type<Record<string, unknown>>()
			.notNull()
			.default({}),
		createdAt: nowMs("created_at"),
	},
	(t) => [index("idx_audit_tabla").on(t.tablaAfectada)],
);

// ── Páginas (Multi-página + estado draft/published) ─────────────────────────
export const paginas = sqliteTable(
	"paginas",
	{
		id: uuidId(),
		clienteId: text("cliente_id")
			.notNull()
			.references(() => clientes.id, { onDelete: "cascade" }),
		slug: text("slug").notNull().default("/"),
		titulo: text("titulo").notNull().default("Inicio"),
		estado: text("estado", { enum: ["draft", "published"] })
			.notNull()
			.default("published"),
		seo: text("seo", { mode: "json" })
			.$type<Record<string, unknown>>()
			.notNull()
			.default({}),
		createdAt: nowMs("created_at"),
		updatedAt: nowMs("updated_at"),
	},
	(t) => [index("idx_paginas_cliente").on(t.clienteId)],
);

// ── Componentes de Página (Lego blocks) ─────────────────────────────────────
export const componentesPagina = sqliteTable(
	"componentes_pagina",
	{
		id: uuidId(),
		orden: integer("orden").notNull(),
		tipo: text("tipo", {
			enum: [
				"heros",
				"content",
				"collections",
				"trust",
				"interactive",
				"custom",
			],
		}).notNull(),
		nombreBloque: text("nombre_bloque").notNull(),
		layoutVariant: text("layout_variant").notNull(),
		contenido: text("contenido", { mode: "json" })
			.$type<Record<string, unknown>>()
			.notNull()
			.default({}),
		activo: integer("activo", { mode: "boolean" }).notNull().default(true),
		updatedAt: nowMs("updated_at"),
		clienteId: text("cliente_id").references(() => clientes.id, {
			onDelete: "cascade",
		}),
		paginaId: text("pagina_id").references(() => paginas.id, {
			onDelete: "set null",
		}),
	},
	(t) => [
		index("idx_componentes_cliente_pagina").on(t.clienteId, t.paginaId),
		index("idx_componentes_orden").on(t.clienteId, t.orden),
	],
);

// ── Media Assets (Índice de archivos en Cloudflare R2) ──────────────────────
export const mediaAssets = sqliteTable(
	"media_assets",
	{
		id: uuidId(),
		clienteId: text("cliente_id").notNull(),
		r2Key: text("r2_key").notNull().unique(),
		url: text("url").notNull(),
		filename: text("filename").notNull(),
		contentType: text("content_type").notNull(),
		sizeBytes: integer("size_bytes").notNull(),
		aspect: text("aspect").notNull().default("free"),
		createdAt: nowMs("created_at"),
	},
	(t) => [index("idx_media_cliente").on(t.clienteId)],
);

// ── Elementos de Galería (Catálogo / Portafolio) ────────────────────────────
export const elementosGaleria = sqliteTable(
	"elementos_galeria",
	{
		id: uuidId(),
		clienteId: text("cliente_id").references(() => clientes.id, {
			onDelete: "cascade",
		}),
		seccion: text("seccion").notNull().default("portafolio"),
		urlImagen: text("url_imagen").notNull(),
		titulo: text("titulo").notNull(),
		descripcion: text("descripcion"),
		precio: real("precio"),
		orden: integer("orden").notNull().default(0),
		metadata: text("metadata", { mode: "json" })
			.$type<Record<string, unknown>>()
			.notNull()
			.default({}),
		createdAt: nowMs("created_at"),
	},
	(t) => [index("idx_galeria_cliente").on(t.clienteId)],
);

// ── Leads (Contactos comerciales) ───────────────────────────────────────────
export const leads = sqliteTable(
	"leads",
	{
		id: uuidId(),
		clienteId: text("cliente_id").references(() => clientes.id, {
			onDelete: "cascade",
		}),
		nombre: text("nombre").notNull(),
		email: text("email").notNull(),
		telefono: text("telefono"),
		mensaje: text("mensaje"),
		metadata: text("metadata", { mode: "json" })
			.$type<Record<string, unknown>>()
			.notNull()
			.default({}),
		estado: text("estado", { enum: ["nuevo", "contactado", "descartado"] })
			.notNull()
			.default("nuevo"),
		createdAt: nowMs("created_at"),
	},
	(t) => [index("idx_leads_cliente").on(t.clienteId)],
);

// ── Analytics Logs ──────────────────────────────────────────────────────────
export const analyticsLogs = sqliteTable(
	"analytics_logs",
	{
		id: integer("id").primaryKey({ autoIncrement: true }),
		clienteId: text("cliente_id").references(() => clientes.id, {
			onDelete: "cascade",
		}),
		evento: text("evento").notNull(),
		path: text("path").notNull().default("/"),
		elementoId: text("elemento_id"),
		userAgent: text("user_agent"),
		ipHash: text("ip_hash"),
		createdAt: nowMs("created_at"),
	},
	(t) => [index("idx_analytics_cliente").on(t.clienteId)],
);

// ── Daily Analytics Summary ─────────────────────────────────────────────────
export const dailyAnalyticsSummary = sqliteTable("daily_analytics_summary", {
	fecha: text("fecha").primaryKey(),
	clienteId: text("cliente_id"),
	visitas: integer("visitas").notNull().default(0),
	clicsCta: integer("clics_cta").notNull().default(0),
	formulariosEnviados: integer("formularios_enviados").notNull().default(0),
	eventosJson: text("eventos_json", { mode: "json" })
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
});

// ── Tipos inferidos ─────────────────────────────────────────────────────────
export type UserRow = typeof user.$inferSelect;
export type UserInvitation = typeof userInvitations.$inferSelect;
export type NewUserInvitation = typeof userInvitations.$inferInsert;
export type Perfil = typeof perfiles.$inferSelect;
export type NuevoPerfil = typeof perfiles.$inferInsert;
export type Cliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;
export type ClienteMiembro = typeof clienteMiembros.$inferSelect;
export type NuevoClienteMiembro = typeof clienteMiembros.$inferInsert;
export type AuditLog = typeof auditLogs.$inferSelect;
export type Pagina = typeof paginas.$inferSelect;
export type NuevaPagina = typeof paginas.$inferInsert;
export type ComponentePagina = typeof componentesPagina.$inferSelect;
export type NuevoComponentePagina = typeof componentesPagina.$inferInsert;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type ElementoGaleria = typeof elementosGaleria.$inferSelect;
export type AnalyticsLog = typeof analyticsLogs.$inferSelect;
