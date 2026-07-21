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
  <strong>Redis</strong> ·
  <strong>Mercado Pago</strong>
</p>

---

## Arquitectura

```mermaid
flowchart TB
    Client[Cliente Web / Dashboard]
    WAF[Arcjet WAF + Rate Limiting]
    Hono[Hono Server]
    Auth[Better Auth]
    TRPC[tRPC Router]
    Central[(Neon Postgres<br/>DB Central)]
    Satellite[(Neon Postgres<br/>DB Satellite x cliente)]
    Redis[(Upstash Redis<br/>Cache)]
    MP[Mercado Pago]
    Resend[Resend Emails]
    Logger[Pino Logger]

    Client -->|HTTP Request| WAF
    WAF -->|Protegido| Hono
    Hono --> Logger
    Hono --> Auth
    Auth -->|Sesion via cookie| TRPC
    TRPC --> Central
    TRPC --> Satellite
    TRPC --> Redis
    TRPC --> MP
    TRPC --> Resend
```

## Stack Tecnologico

| Tecnologia | Version | Proposito |
|:-----------|:--------|:----------|
| **Hono** | ^4.6.0 | Framework web ultraligero (14KB, edge-ready) |
| **Drizzle ORM** | 1.0.0-rc.4 | ORM tipado con SQL nativo (~200KB) |
| **Neon** | serverless | PostgreSQL serverless con scale-to-zero |
| **tRPC** | ^11.18.0 | APIs end-to-end type-safe |
| **Better Auth** | 1.6.23 | Autenticacion (sesiones, cookies httpOnly, OAuth) |
| **Arcjet** | ^1.6.1 | WAF + rate limiting (token bucket: 20 req/s, burst 40) |
| **Upstash Redis** | ^1.38.0 | Cache en memoria + rate limiting |
| **Mercado Pago** | ^2.0.0 | Pagos y suscripciones |
| **Resend** | ^4.0.0 | Emails transaccionales |
| **Zod** | ^4.4.3 | Validacion de esquemas |
| **Pino** | ^10.3.1 | Logging estructurado |
| **Biome** | ^2.5.2 | Linter + formatter unificado |
| **TypeScript** | ^5.8.0 | Tipado estricto |

## Flujo de una Peticion

```mermaid
sequenceDiagram
    participant C as Cliente
    participant W as Arcjet WAF
    participant H as Hono
    participant L as Logger
    participant T as tRPC
    participant D as Neon DB
    participant R as Redis

    C->>W: GET /trpc/clients.listar
    W->>W: Verificar rate limit
    W->>H: Request permitido
    H->>L: Log entrada
    H->>T: Pasar a tRPC
    T->>T: Validar autenticacion
    T->>D: Query Drizzle ORM
    T->>R: Cachear resultado
    T->>H: Response tipado
    H->>L: Log salida
    H->>C: JSON Response
```

## Estructura del Proyecto

```
src/
├── index.ts              # Entrypoint: Hono + serve()
├── config.ts             # Validacion Zod de env vars
├── middleware/
│   ├── auth.ts           # Better Auth (sesiones, cookies, OAuth)
│   ├── security.ts       # Arcjet WAF + rate limiting
│   ├── logger.ts         # Pino logging estructurado
│   └── error.ts          # Error handler + 404 handler
├── db/
│   ├── client.ts         # Conexion Neon (Central + Satellite)
│   └── schema/
│       ├── central.ts    # Schema DB Central (perfiles, clientes, audit)
│       └── satellite.ts  # Schema DB Satellite (paginas, galeria, leads)
├── services/
│   ├── redis.ts          # Upstash Redis (get/set/del con TTL)
│   ├── mercadopago.ts    # Servicio de pagos MP
│   └── resend.ts         # Servicio de emails transaccionales
├── trpc/
│   ├── init.ts           # tRPC server + middleware auth
│   ├── context.ts        # Contexto (db, user, logger)
│   ├── router.ts         # Router principal
│   └── routes/
│       ├── clients.ts    # CRUD de clientes (multi-tenant)
│       ├── pages.ts      # Bloques de landing page
│       ├── payments.ts   # Pagos y suscripciones
│       ├── emails.ts     # Emails transaccionales
│       └── theme.ts      # Temas visuales por cliente
├── webhooks/
│   ├── mercadopago.ts    # Webhook de pagos
│   └── resend.ts         # Webhook de emails
└── lib/
    └── utils.ts          # Utilidades compartidas
```

## Caracteristicas Clave

- **Multi-Tenancy**: DB Central para datos compartidos + DB Satellite por cliente
- **Type-Safe**: tRPC conecta frontend y backend con tipos compartidos
- **Edge-Ready**: Hono corre en Node, Vercel Edge, Cloudflare Workers sin cambios
- **Auth Segura**: Sesiones con cookies httpOnly + Secure + SameSite
- **WAF Integrado**: Arcjet protege contra bots, DDoS y fuerza bruta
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
