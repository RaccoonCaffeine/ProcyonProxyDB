import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { trpcServer } from "@hono/trpc-server";
import { config } from "./config.js";
import { logger } from "./middleware/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { appRouter } from "./trpc/router.js";
import { createContext } from "./trpc/context.js";
import { mercadopagoWebhookRouter } from "./webhooks/mercadopago.js";
import { resendWebhookRouter } from "./webhooks/resend.js";

const app = new Hono();

app.use("*", cors({ origin: config.CORS_ORIGIN, credentials: true }));
app.onError(errorHandler);
app.notFound(notFoundHandler);

app.get("/health", (c) =>
  c.json({ status: "ok", uptime: process.uptime(), timestamp: new Date() }),
);

app.use(
  "/trpc/*",
  trpcServer({
    router: appRouter,
    createContext,
  }),
);

app.route("/webhooks/mercadopago", mercadopagoWebhookRouter);
app.route("/webhooks/resend", resendWebhookRouter);

const PORT = config.PORT;

serve(
  { fetch: app.fetch, port: PORT },
  (info: { port: number; address: string }) => {
    logger.info(
      { port: info.port, address: info.address },
      "ProcyonProxyDB iniciado",
    );
    console.log(`\n🚀 ProcyonProxyDB corriendo en http://localhost:${PORT}`);
    console.log(`   📋 tRPC:    http://localhost:${PORT}/trpc`);
    console.log(`   ❤️  Health:  http://localhost:${PORT}/health`);
    console.log(`   🔗 Webhooks: http://localhost:${PORT}/webhooks/mercadopago\n`);
  },
);
