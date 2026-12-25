-- ProcyonProxyDB — Migración 0004: datos completos de usuario e invitaciones de activación
ALTER TABLE `user` ADD COLUMN `rut` TEXT;
ALTER TABLE `user` ADD COLUMN `telefono` TEXT;
ALTER TABLE `user` ADD COLUMN `cargo` TEXT;
ALTER TABLE `user` ADD COLUMN `empresa` TEXT;
ALTER TABLE `user` ADD COLUMN `bio` TEXT;
ALTER TABLE `user` ADD COLUMN `timezone` TEXT NOT NULL DEFAULT 'America/Santiago';
ALTER TABLE `user` ADD COLUMN `locale` TEXT NOT NULL DEFAULT 'es-CL';
ALTER TABLE `user` ADD COLUMN `account_status` TEXT NOT NULL DEFAULT 'active';
ALTER TABLE `user` ADD COLUMN `last_login_at` INTEGER;
ALTER TABLE `user` ADD COLUMN `notas_internas` TEXT;
ALTER TABLE `user` ADD COLUMN `preferencias_json` TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS user_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL,
  preset_rol TEXT NOT NULL DEFAULT 'client_content_editor',
  invited_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  revoked_at INTEGER,
  sent_via_email INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_invitations_user ON user_invitations(user_id);
CREATE INDEX IF NOT EXISTS idx_user_invitations_email ON user_invitations(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_invitations_token_hash ON user_invitations(token_hash);
