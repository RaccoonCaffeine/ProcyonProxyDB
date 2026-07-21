import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../init.js";
import { clientes } from "../../db/schema/central.js";
import { componentesPagina } from "../../db/schema/satellite.js";
import { eq } from "drizzle-orm";
import { logger } from "../../middleware/logger.js";

const bloqueSchema = z.object({
  orden: z.number().int().min(0),
  tipo: z.enum(["heros", "content", "collections", "trust", "interactive"]),
  nombreBloque: z.string().min(1),
  layoutVariant: z.string().min(1),
  contenido: z.record(z.string(), z.unknown()).default({}),
  activo: z.boolean().default(true),
});

export const pagesRouter = router({
  listarBloques: protectedProcedure
    .input(z.object({ clienteId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.clienteId)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      const satelliteDb = ctx.getSatelliteDb(cliente.satelliteUrl);
      const bloques = await satelliteDb.select().from(componentesPagina).orderBy(componentesPagina.orden);
      return { data: bloques };
    }),

  agregarBloque: protectedProcedure
    .input(z.object({ clienteId: z.string().uuid(), bloque: bloqueSchema }))
    .mutation(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.clienteId)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      const satelliteDb = ctx.getSatelliteDb(cliente.satelliteUrl);
      const [nuevo] = await satelliteDb.insert(componentesPagina).values(input.bloque).returning();
      return { data: nuevo };
    }),

  actualizarBloque: protectedProcedure
    .input(z.object({ clienteId: z.string().uuid(), bloqueId: z.string().uuid(), data: bloqueSchema.partial() }))
    .mutation(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.clienteId)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      const satelliteDb = ctx.getSatelliteDb(cliente.satelliteUrl);
      const [actualizado] = await satelliteDb.update(componentesPagina).set({ ...input.data, updatedAt: new Date() }).where(eq(componentesPagina.id, input.bloqueId)).returning();
      if (!actualizado) throw new TRPCError({ code: "NOT_FOUND", message: "Bloque no encontrado" });
      return { data: actualizado };
    }),

  eliminarBloque: protectedProcedure
    .input(z.object({ clienteId: z.string().uuid(), bloqueId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.clienteId)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      const satelliteDb = ctx.getSatelliteDb(cliente.satelliteUrl);
      await satelliteDb.delete(componentesPagina).where(eq(componentesPagina.id, input.bloqueId));
      return { success: true };
    }),

  reordenarBloques: protectedProcedure
    .input(z.object({ clienteId: z.string().uuid(), orden: z.array(z.object({ id: z.string().uuid(), orden: z.number().int().min(0) })) }))
    .mutation(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.clienteId)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      const satelliteDb = ctx.getSatelliteDb(cliente.satelliteUrl);
      await Promise.all(input.orden.map((item) => satelliteDb.update(componentesPagina).set({ orden: item.orden }).where(eq(componentesPagina.id, item.id))));
      return { success: true };
    }),
});
