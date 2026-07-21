# Procyon ProxyDB

<p align="center">
  <img src="assets/Procyon%20Black.svg" alt="Procyon" width="120" />
</p>

<h3 align="center">API Backend Multi-Tenant — Hono + Drizzle + Neon + tRPC</h3>

<p align="center">
  <strong>TypeScript</strong> ·
  <strong>Hono</strong> ·
  <strong>Drizzle ORM</strong> ·
  <strong>Neon Postgres</strong> ·
  <strong>tRPC</strong> ·
  <strong>Better Auth</strong> ·
  <strong>Arcjet</strong> ·
  <strong>Redis</strong>
</p>

---

## Arquitectura

```mermaid
flowchart TB
    Client[Cliente / Dashboard / Astro App]
    WAF[Arcjet WAF + Token Bucket]
    Hono[Hono Server 4.6]
    Logger[Pino Logger]
    Auth[Better Auth 1.6<br/>cookies httpOnly + sesiones]
    TRPC[tRPC Router 11.18]
    Central[(Neon Postgres<br/>DB Central)]
    Satellite[(Neon Postgres<br/>DB Satellite x cliente)]
    Redis[(Upstash Redis<br/>Cache)]
    WH_MP[Webhook MP /mercadopago]
    WH_Re[Webhook Resend /resend]
    MP_SDK[Mercado Pago SDK ⚠️ Stub]
    Re_SDK[Resend SDK ⚠️ Stub]

    Client -->|HTTP Request| WAF
    WAF -->|Protegido| Hono
    Hono --> Logger
    Hono --> Auth
    Auth -->|Sesion valida| TRPC
    TRPC --> Central
    TRPC --> Satellite
    TRPC --> Redis
    TRPC -.->|TODO| MP_SDK
    TRPC -.->|TODO| Re_SDK
    WH_MP --> Central
    WH_Re --> Logger
```

## Stack Tecnologico

| Tecnologia | Version | Proposito | Estado |
|:-----------|:--------|:----------|:-------|
| **Hono** | ^4.6.0 | Framework web ultraligero (14KB, edge-ready) | ✅ |
| **Drizzle ORM** | 1.0.0-rc.4 | ORM tipado con SQL nativo (~200KB) | ✅ |
| **Neon** | serverless | PostgreSQL serverless con scale-to-zero | ✅ |
| **tRPC** | ^11.18.0 | APIs end-to-end type-safe | ✅ |
| **Better Auth** | 1.6.23 | Auth con sesiones + cookies httpOnly | ✅ |
| **Arcjet** | ^1.6.1 | WAF + rate limiting (20 req/s, burst 40) | ✅ |
| **Upstash Redis** | ^1.38.0 | Cache en memoria con TTL | ✅ |
| **Zod** | ^4.4.3 | Validacion de esquemas | ✅ |
| **Pino** | ^10.3.1 | Logging estructurado | ✅ |
| **Biome** | ^2.5.2 | Linter + formatter unificado | ✅ |
| **Mercado Pago** | ^2.0.0 | Pagos y suscripciones | ⚠️ Stub |
| **Resend** | ^4.0.0 | Emails transaccionales | ⚠️ Stub |
| **TypeScript** | ^5.8.0 | Tipado estricto | ✅ |

## Flujo de una Peticion

```mermaid
sequenceDiagram
    participant C as Cliente
    participant W as Arcjet WAF
    participant H as Hono
    participant L as Logger
    participant T as tRPC
    participant A as Better Auth
    participant D as Neon DB
    participant R as Redis

    C->>W: GET /trpc/clients.listar
    W->>W: Verificar rate limit
    W->>H: Request permitido
    H->>L: Log entrada (method, path)
    H->>T: Pasar a tRPC
    T->>A: Validar sesion via cookie
    A->>T: Usuario autenticado
    T->>D: Query via Drizzle ORM
    T->>R: Cachear resultado (opcional)
    T->>H: Response tipado
    H->>L: Log salida (status, duracion)
    H->>C: JSON Response
```

## Estructura del Proyecto

```
src/
├── index.ts              # Entrypoint: Hono + serve()
├── config.ts             # Validacion Zod de env vars
├── middleware/
│   ├── auth.ts           # Better Auth (sesiones, cookies httpOnly, internal trust)
│   ├── security.ts       # Arcjet WAF + token bucket rate limiting
│   ├── logger.ts         # Pino logging estructurado
│   └── error.ts          # Error handler global + 404
├── db/
│   ├── client.ts         # Conexion Neon (central + satellite por cliente)
│   ├── migrate.ts        # Script de migraciones Drizzle
│   └── schema/
│       ├── central.ts    # perfiles, clientes, mercadoPagoWebhooks, auditLogs
│       └── satellite.ts  # componentesPagina, elementosGaleria, leads, analytics
├── services/
│   ├── redis.ts          # Upstash Redis cache (get/set/del con TTL)
│   ├── mercadopago.ts    # ⚠️ Stub: crearPreferencia, procesarWebhook
│   └── resend.ts         # ⚠️ Stub: enviarEmail
├── trpc/
│   ├── init.ts           # tRPC server + middleware de autenticacion
│   ├── context.ts        # Contexto (db, user, logger) desde headers
│   ├── router.ts         # Router raiz
│   └── routes/
│       ├── clients.ts    # CRUD clientes multi-tenant
│       ├── pages.ts      # Bloques de landing page por cliente
│       ├── payments.ts   # ⚠️ Stub: preferencias y suscripciones
│       ├── emails.ts     # ⚠️ Stub: envio transaccional
│       └── theme.ts      # Temas visuales (colores, fuentes, logo)
├── webhooks/
│   ├── mercadopago.ts    # POST /webhooks/mercadopago
│   └── resend.ts         # POST /webhooks/resend
└── lib/
    └── utils.ts          # formatearError, sleep
```

## Endpoints Reales

### Health
```
GET /health → { status, uptime, timestamp }
```

### tRPC (todos via POST /trpc/*)

| Procedimiento | Auth | Descripcion |
|:--------------|:-----|:------------|
| `clients.listar` | ✅ | Listar clientes |
| `clients.obtener` | ✅ | Obtener cliente por ID |
| `clients.crear` | ✅ | Crear nuevo cliente |
| `clients.actualizar` | ✅ | Actualizar datos |
| `clients.cambiarEstado` | ✅ | Cambiar estado (activo, suspendido, etc) |
| `pages.listarBloques` | ✅ | Bloques del landing de un cliente |
| `pages.agregarBloque` | ✅ | Agregar bloque |
| `pages.actualizarBloque` | ✅ | Actualizar bloque |
| `pages.eliminarBloque` | ✅ | Eliminar bloque |
| `pages.reordenarBloques` | ✅ | Reordenar bloques |
| `theme.obtener` | ✅ | Obtener tema del cliente |
| `theme.actualizar` | ✅ | Actualizar tema |
| `payments.crearPreferencia` | ✅ | ⚠️ Stub |
| `payments.estadoSuscripcion` | ✅ | ⚠️ Stub |
| `emails.enviar` | ✅ | ⚠️ Stub |

### Webhooks
```
POST /webhooks/mercadopago → Recibe notificaciones de pago
POST /webhooks/resend      → Recibe eventos de email
```

## Caracteristicas Clave

- **Multi-Tenancy**: DB Central para datos compartidos + DB Satellite por cliente
- **Type-Safe**: tRPC conecta frontend y backend con tipos compartidos
- **Edge-Ready**: Hono corre en Node, Vercel Edge, Cloudflare Workers sin cambios
- **Auth Segura**: Better Auth con cookies httpOnly + Secure + SameSite
- **WAF Integrado**: Arcjet con token bucket (20 req/s, burst 40) + shield anti-bots
- **Cache Inteligente**: Redis con TTL automatico para datos de alta lectura
- **Arquitectura Modular**: Schemas, servicios y rutas separados por dominio

## Scripts

```bash
npm run dev          # Desarrollo con hot-reload (tsx watch)
npm run build        # Compilacion TypeScript
npm run start        # Produccion
npm run db:generate  # Generar migraciones Drizzle
npm run db:migrate   # Ejecutar migraciones
npm run typecheck    # TypeScript check
npm run lint         # Biome linter
```

## Licencia

**Todos los derechos reservados.** Proyecto de desarrollo privado.
