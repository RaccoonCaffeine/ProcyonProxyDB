-- ProcyonProxyDB — Migración 0003: membresías multi-usuario y permisos granulares por cliente
CREATE TABLE IF NOT EXISTS cliente_miembros (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  preset_rol TEXT NOT NULL CHECK (preset_rol IN ('procyon_super_admin', 'client_content_editor', 'client_reviewer', 'custom')),
  permisos_json TEXT NOT NULL DEFAULT '{}',
  activo INTEGER NOT NULL DEFAULT 1,
  github_username TEXT,
  github_access_level TEXT NOT NULL DEFAULT 'none' CHECK (github_access_level IN ('none', 'read', 'pr_data_only')),
  invited_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, cliente_id)
);

CREATE INDEX IF NOT EXISTS idx_cliente_miembros_user ON cliente_miembros(user_id);
CREATE INDEX IF NOT EXISTS idx_cliente_miembros_cliente ON cliente_miembros(cliente_id);

-- Backfill retrocompatible para usuarios con user.cliente_id existente
INSERT OR IGNORE INTO cliente_miembros (
  id, user_id, cliente_id, preset_rol, permisos_json, activo, created_at, updated_at
)
SELECT
  lower(hex(randomblob(16))),
  id,
  cliente_id,
  'client_content_editor',
  '{}',
  1,
  createdAt,
  updatedAt
FROM user
WHERE cliente_id IS NOT NULL AND cliente_id != '';
