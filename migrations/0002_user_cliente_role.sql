-- ProcyonProxyDB — Migración 0002: rol 'cliente' multi-tenant (cliente_id en user)
-- NOTA: user.rol ya es TEXT NOT NULL DEFAULT 'admin' sin CHECK constraint.
ALTER TABLE `user` ADD COLUMN `cliente_id` text REFERENCES `clientes`(`id`) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS `idx_user_cliente` ON `user` (`cliente_id`);
