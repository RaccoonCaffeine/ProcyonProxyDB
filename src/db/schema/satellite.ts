import {
  boolean, integer, jsonb, numeric, pgTable, text, timestamp, uuid, bigserial, date,
} from "drizzle-orm/pg-core";

export const componentesPagina = pgTable("componentes_pagina", {
  id: uuid("id").defaultRandom().primaryKey(),
  orden: integer("orden").notNull(),
  tipo: text("tipo", { enum: ["heros", "content", "collections", "trust", "interactive"] }).notNull(),
  nombreBloque: text("nombre_bloque").notNull(),
  layoutVariant: text("layout_variant").notNull(),
  contenido: jsonb("contenido").default({}).notNull(),
  activo: boolean("activo").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const elementosGaleria = pgTable("elementos_galeria", {
  id: uuid("id").defaultRandom().primaryKey(),
  seccion: text("seccion").default("portafolio").notNull(),
  urlImagen: text("url_imagen").notNull(),
  titulo: text("titulo").notNull(),
  descripcion: text("descripcion"),
  precio: numeric("precio", { precision: 12, scale: 2 }),
  orden: integer("orden").default(0).notNull(),
  metadata: jsonb("metadata").default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const leads = pgTable("leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  nombre: text("nombre").notNull(),
  email: text("email").notNull(),
  telefono: text("telefono"),
  mensaje: text("mensaje"),
  metadata: jsonb("metadata").default({}).notNull(),
  estado: text("estado", { enum: ["nuevo", "contactado", "descartado"] }).default("nuevo").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const analyticsLogs = pgTable("analytics_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  evento: text("evento").notNull(),
  path: text("path").default("/").notNull(),
  elementoId: text("elemento_id"),
  userAgent: text("user_agent"),
  ipHash: text("ip_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const dailyAnalyticsSummary = pgTable("daily_analytics_summary", {
  fecha: date("fecha").primaryKey(),
  visitas: integer("visitas").default(0).notNull(),
  clicsCta: integer("clics_cta").default(0).notNull(),
  formulariosEnviados: integer("formularios_enviados").default(0).notNull(),
  eventosJson: jsonb("eventos_json").default({}).notNull(),
});

export type ComponentePagina = typeof componentesPagina.$inferSelect;
export type NuevoComponentePagina = typeof componentesPagina.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type ElementoGaleria = typeof elementosGaleria.$inferSelect;
export type AnalyticsLog = typeof analyticsLogs.$inferSelect;
