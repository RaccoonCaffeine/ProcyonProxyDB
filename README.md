# ProcyonProxyDB

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-f38020?style=flat-square&labelColor=09090b)](https://api.procyondev.cl/health)
[![Hono](https://img.shields.io/badge/Hono-4-4f7cff?style=flat-square&labelColor=09090b)](https://hono.dev/)
[![tRPC](https://img.shields.io/badge/tRPC-11-2dd4bf?style=flat-square&labelColor=09090b)](https://trpc.io/)
[![Better Auth](https://img.shields.io/badge/Better%20Auth-1.6-4f7cff?style=flat-square&labelColor=09090b)](https://www.better-auth.com/)

API backend multi-tenant del ecosistema **Procyon**, desplegada en **`https://api.procyondev.cl`** sobre **Cloudflare Workers** con **Hono 4 + tRPC 11 + Better Auth 1.6 + Drizzle ORM (D1) + R2**.

> ⚠️ **Repositorio público.** Nunca commitees `.env`, `.dev.vars`, tokens ni credenciales.
> **Para agentes IA:** lee [AGENTS.md](./AGENTS.md) y el [manual maestro de ProcyonShared](https://github.com/RaccoonCaffeine/ProcyonShared/blob/main/AGENTS.md).

---

## Stack Tecnológico

| Tecnología | Propósito |
| :--- | :--- |
| **Cloudflare Workers** | Runtime edge (`src/worker.ts`, Logs y Traces habilitados) |
| **Cloudflare D1 (`procyon-cms-db`)** | Base de datos SQLite multi-tenant aislada por `cliente_id` |
| **Cloudflare R2 (`procyon-media`)** | Almacenamiento de imágenes/videos y CDN `/media/*` (`immutable`, `ETag`) |
| **Hono 4 + tRPC 11** | API HTTP y routers type-safe con `adminProcedure` + `assertPyonTenantAccess` |
| **Better Auth 1.6 + Drizzle D1** | Autenticación por cookies de sesión con `additionalFields` (`rol`, `role`, `banned`, `clienteId`) |
| **`@procyon/contracts`** | Schemas Zod v4 compartidos desde GitHub (`ProcyonShared`) |

## Rutas Principales

| Ruta | Método | Propósito |
| :--- | :--- | :--- |
| `/health` | GET | Healthcheck del Worker (`d1`, `r2`) |
| `/api/auth/*` | GET / POST | Better Auth sobre Cloudflare D1 |
| `/api/media/upload` | POST | Subida autenticada a R2 + registro en `media_assets` |
| `/media/*` | GET | Streaming público desde R2 (`Cache-Control: immutable`, `ETag`) |
| `/api/media/*` | DELETE | Eliminación autenticada en R2 + D1 |
| `/trpc/*` | GET / POST | Routers `clients`, `pages`, `theme`, `animations`, `publico`, `payments`, `emails` |
| `/webhooks/mercadopago` | POST | Auditoría y procesamiento de webhooks Mercado Pago |
| `/webhooks/resend` | POST | Webhooks de correo Resend |

## Migraciones D1 (`migrations/`)

- `0001_initial_d1.sql` — Schema inicial multi-tenant y tablas Better Auth.
- `0002_user_cliente_role.sql` — Soporte RBAC multi-tenant (`rol: cliente`, `cliente_id`, `banned`).

## Seguridad y Secretos

- `ProcyonDashboard` propaga **exclusivamente** la cookie de sesión Better Auth (sin cabecera `x-internal-trust`).
- `x-internal-trust` se mantiene protegido mediante comparación timing-safe SHA-256 (`pyonTimingSafeEqual`).
- Configura `.dev.vars` localmente (ver [`.dev.vars.example`](./.dev.vars.example)) y usa `wrangler secret put` en producción.

## Comandos

```bash
pnpm install
pnpm cf-typegen          # Regenerar worker-configuration.d.ts
pnpm db:migrate:local    # Aplicar migraciones D1 locales
pnpm db:migrate:remote   # Aplicar migraciones D1 remotas
pnpm dev                 # Worker local en http://localhost:3001
pnpm build               # typecheck + wrangler deploy --dry-run
pnpm deploy              # Desplegar Worker (auto-deploy activo desde main)
```

## Licencia y Derechos

Copyright © 2026 ProcyonDev / RaccoonCaffeine — **Todos los derechos reservados.**

Este código fuente es **propiedad intelectual exclusiva de RaccoonCaffeine (ProcyonDev)**. Su visibilidad pública en GitHub responde únicamente a fines técnicos de despliegue del ecosistema Procyon y **no** otorga licencia open-source ni autoriza su copia, modificación, distribución o uso comercial por terceros sin autorización expresa por escrito. Ver [LICENSE](./LICENSE).
