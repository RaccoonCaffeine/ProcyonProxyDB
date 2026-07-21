import {
  boolean, integer, jsonb, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";

export const perfiles = pgTable("perfiles", {
  id: uuid("id").primaryKey(),
  nombre: text("nombre").notNull(),
  rol: text("rol", { enum: ["admin", "soporte"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const clientes = pgTable("clientes", {
  id: uuid("id").defaultRandom().primaryKey(),
  nombre: text("nombre").notNull(),
  rut: text("rut").notNull().unique(),
  plan: text("plan", { enum: ["essential", "procyon_pro"] }).notNull(),
  estado: text("estado", {
    enum: ["pendiente", "en_desarrollo", "en_revision", "activo", "impago", "suspendido", "de_baja"],
  }).notNull().default("pendiente"),
  dominioPersonalizado: text("dominio_personalizado").unique(),
  satelliteUrl: text("satellite_url").notNull(),
  satelliteAnonKey: text("satellite_anon_key").notNull(),
  mercadoPagoSubscriptionId: text("mercado_pago_subscription_id"),
  theme: jsonb("theme").default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const mercadoPagoWebhooks = pgTable("mercado_pago_webhooks", {
  id: uuid("id").defaultRandom().primaryKey(),
  payload: jsonb("payload").notNull(),
  procesado: boolean("procesado").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  usuarioId: uuid("usuario_id").references(() => perfiles.id, { onDelete: "set null" }),
  accion: text("accion").notNull(),
  tablaAfectada: text("tabla_afectada").notNull(),
  registroId: uuid("registro_id"),
  detalles: jsonb("detalles").default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Perfil = typeof perfiles.$inferSelect;
export type NuevoPerfil = typeof perfiles.$inferInsert;
export type Cliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;
export type AuditLog = typeof auditLogs.$inferSelect;
