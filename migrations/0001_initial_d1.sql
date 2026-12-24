-- ProcyonProxyDB — Migración inicial Cloudflare D1 (SQLite)
-- Unifica Better Auth + CMS Central + tablas multi-tenant + Media Assets (R2).

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  rol TEXT NOT NULL DEFAULT 'admin',
  role TEXT,
  banned INTEGER,
  banReason TEXT,
  banExpires INTEGER
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY NOT NULL,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expiresAt INTEGER NOT NULL,
  ipAddress TEXT,
  userAgent TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_user ON session(userId);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY NOT NULL,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  accessToken TEXT,
  refreshToken TEXT,
  idToken TEXT,
  accessTokenExpiresAt INTEGER,
  refreshTokenExpiresAt INTEGER,
  scope TEXT,
  password TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_account_user ON account(userId);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt INTEGER NOT NULL,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS perfiles (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL,
  rut TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'basic',
  estado TEXT NOT NULL DEFAULT 'pendiente',
  dominio_personalizado TEXT UNIQUE,
  preview_url TEXT,
  deploy_hook_url TEXT,
  satellite_url TEXT NOT NULL DEFAULT 'cloudflare-d1://procyon-cms-db',
  satellite_anon_key TEXT NOT NULL DEFAULT '',
  mercado_pago_subscription_id TEXT,
  theme TEXT NOT NULL DEFAULT '{}',
  animations TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mercado_pago_webhooks (
  id TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  procesado INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  usuario_id TEXT REFERENCES perfiles(id) ON DELETE SET NULL,
  accion TEXT NOT NULL,
  tabla_afectada TEXT NOT NULL,
  registro_id TEXT,
  detalles TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_tabla ON audit_logs(tabla_afectada);

CREATE TABLE IF NOT EXISTS paginas (
  id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  slug TEXT NOT NULL DEFAULT '/',
  titulo TEXT NOT NULL DEFAULT 'Inicio',
  estado TEXT NOT NULL DEFAULT 'published',
  seo TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_paginas_cliente ON paginas(cliente_id);

CREATE TABLE IF NOT EXISTS componentes_pagina (
  id TEXT PRIMARY KEY NOT NULL,
  orden INTEGER NOT NULL,
  tipo TEXT NOT NULL,
  nombre_bloque TEXT NOT NULL,
  layout_variant TEXT NOT NULL,
  contenido TEXT NOT NULL DEFAULT '{}',
  activo INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE,
  pagina_id TEXT REFERENCES paginas(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_componentes_cliente_pagina ON componentes_pagina(cliente_id, pagina_id);
CREATE INDEX IF NOT EXISTS idx_componentes_orden ON componentes_pagina(cliente_id, orden);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  aspect TEXT NOT NULL DEFAULT 'free',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_cliente ON media_assets(cliente_id);

CREATE TABLE IF NOT EXISTS elementos_galeria (
  id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE,
  seccion TEXT NOT NULL DEFAULT 'portafolio',
  url_imagen TEXT NOT NULL,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  precio REAL,
  orden INTEGER NOT NULL DEFAULT 0,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_galeria_cliente ON elementos_galeria(cliente_id);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL,
  telefono TEXT,
  mensaje TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  estado TEXT NOT NULL DEFAULT 'nuevo',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_cliente ON leads(cliente_id);

CREATE TABLE IF NOT EXISTS analytics_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE,
  evento TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  elemento_id TEXT,
  user_agent TEXT,
  ip_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analytics_cliente ON analytics_logs(cliente_id);

CREATE TABLE IF NOT EXISTS daily_analytics_summary (
  fecha TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT,
  visitas INTEGER NOT NULL DEFAULT 0,
  clics_cta INTEGER NOT NULL DEFAULT 0,
  formularios_enviados INTEGER NOT NULL DEFAULT 0,
  eventos_json TEXT NOT NULL DEFAULT '{}'
);
