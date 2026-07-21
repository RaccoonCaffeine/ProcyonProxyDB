import type { MiddlewareHandler } from "hono";
import arcjet, { shield, tokenBucket } from "@arcjet/node";
import { config } from "../config.js";
import { logger } from "./logger.js";

const aj = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      characteristics: ["ip.src"],
      rules: [
        shield({ mode: "LIVE" }),
        tokenBucket({ mode: "LIVE", refillRate: 20, interval: 1, capacity: 40 }),
      ],
    })
  : null;

if (!aj) logger.warn("Arcjet no configurado — el WAF no esta activo");

function toArcjetRequest(req: Request) {
  const headers: Record<string, string | string[] | undefined> = {};
  req.headers.forEach((value, key) => { headers[key] = value; });
  return {
    headers,
    method: req.method,
    url: req.url,
    socket: undefined as unknown as Partial<{ remoteAddress: string | undefined; encrypted: boolean }> | undefined,
  };
}

export const arcjetMiddleware: MiddlewareHandler = async (c, next) => {
  if (!aj) { await next(); return; }

  const decision = await aj.protect(toArcjetRequest(c.req.raw), { requested: 1 });

  if (decision.isDenied()) {
    const reason = decision.reason;
    if (reason?.isRateLimit()) {
      return c.json({ error: { codigo: "RATE_LIMITED", mensaje: "Demasiadas solicitudes. Intenta de nuevo en unos segundos." } }, 429);
    }
    return c.json({ error: { codigo: "FORBIDDEN", mensaje: "Solicitud bloqueada por medidas de seguridad." } }, 403);
  }

  await next();
};
