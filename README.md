# Procyon Proxy DB

<p align="center">
  <img src="assets/Procyon%20Black.svg" alt="Logo Procyon" width="120" height="120" />
</p>

<h3 align="center">API Backend Compartida del Ecosistema Procyon</h3>

---

## Descripcion

Procyon Proxy DB es la **API backend universal** que sirve a todos los proyectos Procyon:

- **ProcyonWeb** - Landing pages
- **ProcyonEcommerce** - Tienda oficial
- **ProcyonEcommerceBoiler** - Template ecommerce
- **ProcyonWebDashboard** - Panel de administracion

Construido con **Hono + Drizzle ORM + Neon Serverless** para operaciones de base de datos tipadas.

---

## Stack Tecnologico

| Tecnologia | Version | Proposito |
|:-----------|:--------|:----------|
| Hono | ^4.0.0 | Framework proxy ligero |
| Drizzle ORM | ^0.32.0 | ORM de base de datos tipado |
| Neon | latest | PostgreSQL serverless |
| Mercado Pago SDK | ^2.0.0 | Procesamiento de pagos |
| Arcjet | latest | Capa de seguridad |
| Resend | latest | Envio de correos |
| Upstash Redis | latest | Cache y rate limiting |
| tRPC | latest | APIs type-safe |
| Better Auth | latest | Autenticacion |

---

## Endpoints

| Ruta | Metodo | Proposito |
|:-----|:-------|:----------|
| `/api/payments/create` | POST | Crear preferencia MP |
| `/api/payments/webhook` | POST | Webhook Mercado Pago |
| `/api/orders` | POST | Crear orden |
| `/api/emails/send` | POST | Enviar correo transaccional |
| `/api/clients` | GET | Obtener credenciales de cliente |
| `/api/domains/verify` | POST | Verificar dominio personalizado |

---

## Variables de Entorno

```bash
# Base de datos
DATABASE_URL=postgresql://...

# Mercado Pago
MP_ACCESS_TOKEN=...
MP_WEBHOOK_SECRET=...

# Correo (Resend)
RESEND_API_KEY=...

# Redis
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...

# Seguridad (Arcjet)
ARCJET_KEY=...
```

---

## Proyectos Relacionados

- [ProcyonAstroBoiler](https://github.com/RaccoonCaffeine/ProcyonAstroBoiler) - Frontend landing
- [ProcyonWeb](https://github.com/RaccoonCaffeine/ProcyonWeb) - Landing oficial
- [ProcyonEcommerce](https://github.com/RaccoonCaffeine/ProcyonEcommerce) - Tienda oficial

---

## Licencia

**Todos los derechos reservados.**

Este proyecto es de desarrollo privado y propiedad de RaccoonCaffeine. No esta permitida su distribucion, modificacion o uso sin autorizacion explicita.