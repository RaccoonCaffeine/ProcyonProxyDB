# 🛠️ Procyon Proxy DB

<p align="center">
  <img src="https://procyondev.cl/assets/logo_light.svg" alt="Procyon Logo" width="120" height="120" />
</p>

<h3 align="center">Shared Backend API for Procyon Ecosystem</h3>

---

## 🎯 Overview

Procyon Proxy DB is the **universal backend API** serving all Procyon projects:
- **ProcyonWeb** - Landing pages
- **ProcyonEcommerce** - Storefront
- **ProcyonEcommerceBoiler** - Ecommerce template
- **ProcyonWebDashboard** - Admin panel

Built with **Hono + Drizzle ORM + Neon Serverless** for type-safe database operations.

---

## 📦 Stack

| Technology | Version | Purpose |
|:-----------|:--------|:--------|
| Hono | ^4.0.0 | Lightweight proxy framework |
| Drizzle ORM | ^0.32.0 | Type-safe database ORM |
| Neon | ^latest | Serverless PostgreSQL |
| Mercado Pago SDK | ^2.0.0 | Payment processing |
| Arcjet | ^latest | Security layer |
| Resend | ^latest | Email delivery |
| Upstash Redis | ^latest | Caching & rate limiting |
| tRPC | ^latest | Type-safe APIs |
| Better Auth | ^latest | Authentication |

---

## 🚀 Endpoints

| Path | Method | Purpose |
|:-----|:-------|:--------|
| `/api/payments/create` | POST | Create MP preference |
| `/api/payments/webhook` | POST | MP webhook handler |
| `/api/orders` | POST | Create order |
| `/api/emails/send` | POST | Send transactional email |
| `/api/clients` | GET | Get client credentials |
| `/api/domains/verify` | POST | Verify custom domain |

---

## 📋 Environment Variables

```bash
# Database
DATABASE_URL=postgresql://...

# Mercado Pago
MP_ACCESS_TOKEN=...
MP_WEBHOOK_SECRET=...

# Email (Resend)
RESEND_API_KEY=...

# Redis
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...

# Security (Arcjet)
ARCJET_KEY=...
```

---

## 🔗 Related Projects

- [ProcyonAstroBoiler](https://github.com/RaccoonCaffeine/procyon-astro-boilerplate) - Frontend
- [ProcyonWeb](https://github.com/RaccoonCaffeine/procyon-web) - Landing
- [ProcyonEcommerce](https://github.com/RaccoonCaffeine/procyon-ecommerce) - Store

---

## 📄 License

MIT License