# ProcyonProxyDB

API backend compartida del ecosistema **Procyon**, ejecutada en **Cloudflare Workers** con **Hono + tRPC + Better Auth + Drizzle ORM (Cloudflare D1) + Cloudflare R2**.

> **Documentación para agentes:** Ver [AGENTS.md](./AGENTS.md) y el [manual maestro de ProcyonShared](https://github.com/RaccoonCaffeine/ProcyonShared/blob/main/AGENTS.md).

## Stack Tecnológico

| Tecnología | Propósito |
| :--- | :--- |
| **Cloudflare Workers** | Runtime edge (`src/worker.ts`, logs y traces habilitados) |
| **Cloudflare D1 (`procyon-cms-db`)** | Base de datos SQLite multi-tenant (`cliente_id`) |
| **Cloudflare R2 (`procyon-media`)** | Almacenamiento de imágenes/videos + CDN `/media/*` con ETag e inmutable |
| **Hono 4 + tRPC 11** | Enrutamiento HTTP y API type-safe |
| **Better Auth 1.6 + Drizzle D1** | Autenticación y sesiones persistidas en D1 |
| **`@procyon/contracts`** | Schemas Zod v4 compartidos desde GitHub |

## Rutas principales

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

## Secretos (`.dev.vars` local / `wrangler secret put` en producción)

Ver [`.dev.vars.example`](./.dev.vars.example): `BETTER_AUTH_SECRET`, `INTERNAL_TRUST_SECRET`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `RESEND_API_KEY`.

## Comandos

```bash
pnpm install
pnpm cf-typegen          # Regenerar worker-configuration.d.ts
pnpm db:migrate:local    # Aplicar migraciones D1 locales
pnpm db:migrate:remote   # Aplicar migraciones D1 remotas
pnpm dev                 # Worker local en http://localhost:3001
pnpm build               # typecheck + wrangler deploy --dry-run
pnpm deploy              # Desplegar Worker
```

## Licencia
Privado — Todos los derechos reservados (**ProcyonDev / RaccoonCaffeine**).
