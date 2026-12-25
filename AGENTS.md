# AGENTS.md — `ProcyonProxyDB`

> ⚠️ **Repositorio PÚBLICO.** Nunca commitees `.env`, `.dev.vars`, tokens, URLs con credenciales ni logs locales.
> Consulta primero el manual maestro en `ProcyonShared/AGENTS.md` (`https://github.com/RaccoonCaffeine/ProcyonShared/blob/main/AGENTS.md`).

## Contexto del Proyecto
- **Rol:** API Backend central del ecosistema Procyon (multi-tenant por `cliente_id`).
- **Runtime:** Cloudflare Workers (`wrangler.jsonc`, `compatibility_date: "2026-12-24"`, `nodejs_compat`, `observability.enabled` + `traces.enabled`) en **`https://api.procyondev.cl`**.
- **Media CDN:** **`https://api.procyondev.cl/media/*`** (streaming desde R2 `procyon-media`).
- **CORS permitido:** `https://panel.procyondev.cl`, `http://localhost:3002`, `http://127.0.0.1:3002`.
- **Stack:** Hono 4 + tRPC 11 + Better Auth 1.6 + Drizzle ORM (`drizzle-orm/d1`) + `@procyon/contracts` (desde GitHub).
- **Deploy:** Automático desde GitHub `main` → Cloudflare Workers Builds (`procyon-proxy-db`).

## Recursos Cloudflare (NO tocar `medipc-db` ni `medipc-media`)
- **D1:** `procyon-cms-db` (`96755737-c0fa-43f1-8532-be8c84e0f3a8`) — binding `DB`, migraciones en `./migrations/`.
- **R2:** `procyon-media` — binding `MEDIA_BUCKET`.

## Arquitectura y Archivos Clave
- `src/worker.ts` — Entrypoint Worker (`/health`, `/api/auth/*`, `POST /api/media/upload`, `GET /media/*`, `DELETE /api/media/*`, `/trpc/*`, `/webhooks/*`).
- `src/db/schema/d1.ts` — Schema unificado SQLite/D1 (`user`, `session`, `account`, `verification`, `perfiles`, `clientes`, `paginas`, `componentes_pagina`, `media_assets`, `elementos_galeria`, `leads`, `analytics_logs`, `daily_analytics_summary`, `audit_logs`, `mercado_pago_webhooks`).
- `src/db/client.ts` — `createPyonD1Client(d1)` por request (cero conexiones globales).
- `src/services/PyonMediaStorage.ts` — Interfaz DIP `PyonMediaStorageAdapter` + `PyonR2MediaStorageAdapter`.
- `src/services/PyonPublishService.ts` — Dispara Cloudflare Deploy Hooks al publicar un sitio.
- `src/middleware/auth.ts` — `pyonTimingSafeEqual` (Web Crypto SHA-256) para `x-internal-trust` + factory `createPyonAuth` con `additionalFields` (`rol`, `role`, `banned`, `clienteId`).
- `src/trpc/` — `adminProcedure` + `assertPyonTenantAccess` para aislamiento multi-tenant por `cliente_id` (`rol: cliente`).
- `migrations/` — `0001_initial_d1.sql` y `0002_user_cliente_role.sql`.
- `src/middleware/logger.ts` — Logger JSON estructurado para Workers Logs & Traces.

## Reglas para Agentes
- `ProcyonDashboard` autentica sus requests propagando **exclusivamente** la cookie de sesión Better Auth (no envía `x-internal-trust`).
- Después de cambiar bindings o vars en `wrangler.jsonc`, ejecuta `pnpm cf-typegen` para regenerar `worker-configuration.d.ts`.
- Cualquier cambio de esquema D1 debe incluir una nueva migración numerada en `migrations/` y probarse con `pnpm db:migrate:local` antes de `--remote`.
- `drizzle-orm` en v1 usa `drizzle(d1)` sin `{ schema }`.
- Todas las queries multi-tenant en `pages.ts` y `publico.ts` deben filtrar explícitamente por `clienteId`.
- Secretos (`BETTER_AUTH_SECRET`, `INTERNAL_TRUST_SECRET`, etc.) siempre vía `wrangler secret put` / `.dev.vars`.

## Comandos
```bash
pnpm install
pnpm cf-typegen        # wrangler types
pnpm typecheck         # tsc --noEmit
pnpm build             # tsc --noEmit && wrangler deploy --dry-run
pnpm dev               # wrangler dev --port 3001
pnpm db:migrate:local
pnpm db:migrate:remote
```
