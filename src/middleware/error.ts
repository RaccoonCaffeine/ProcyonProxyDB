import type { ErrorHandler, NotFoundHandler } from "hono";
import { logger } from "./logger.js";

export const errorHandler: ErrorHandler = async (err, c) => {
  const mensaje = err instanceof Error ? err.message : "Error interno del servidor";
  logger.error({ err }, "Error no controlado");
  return c.json({ error: { codigo: "INTERNAL_ERROR", mensaje } }, 500);
};

export const notFoundHandler: NotFoundHandler = (c) => {
  return c.json({ error: { codigo: "NOT_FOUND", mensaje: `Ruta no encontrada: ${c.req.method} ${c.req.path}` } }, 404);
};
