import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../init.js";
import { clientes } from "../../db/schema/central.js";
import { eq } from "drizzle-orm";
import { logger } from "../../middleware/logger.js";

const clienteSchema = z.object({
  nombre: z.string().min(2).max(100),
  rut: z.string().regex(/^\d{7,8}-[\dKk]$/, "RUT chileno invalido"),
  plan: z.enum(["essential", "procyon_pro"]),
  dominioPersonalizado: z.string().optional(),
  satelliteUrl: z.string().url(),
  satelliteAnonKey: z.string().min(1),
});

export const clientsRouter = router({
  listar: protectedProcedure.query(async ({ ctx }) => {
    const lista = await ctx.db.select().from(clientes);
    return { data: lista };
  }),

  obtener: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const cliente = await ctx.db.select().from(clientes).where(eq(clientes.id, input.id)).then((r) => r[0] ?? null);
      if (!cliente) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      return { data: cliente };
    }),

  crear: protectedProcedure
    .input(clienteSchema)
    .mutation(async ({ ctx, input }) => {
      const [nuevo] = await ctx.db.insert(clientes).values({
        nombre: input.nombre, rut: input.rut, plan: input.plan,
        estado: "activo", dominioPersonalizado: input.dominioPersonalizado ?? null,
        satelliteUrl: input.satelliteUrl, satelliteAnonKey: input.satelliteAnonKey,
      }).returning();
      return { data: nuevo };
    }),

  actualizar: protectedProcedure
    .input(z.object({ id: z.string().uuid(), data: clienteSchema.partial() }))
    .mutation(async ({ ctx, input }) => {
      const [actualizado] = await ctx.db.update(clientes).set(input.data).where(eq(clientes.id, input.id)).returning();
      if (!actualizado) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      return { data: actualizado };
    }),

  cambiarEstado: protectedProcedure
    .input(z.object({ id: z.string().uuid(), estado: z.enum(["pendiente", "en_desarrollo", "en_revision", "activo", "impago", "suspendido", "de_baja"]) }))
    .mutation(async ({ ctx, input }) => {
      const [actualizado] = await ctx.db.update(clientes).set({ estado: input.estado }).where(eq(clientes.id, input.id)).returning();
      if (!actualizado) throw new TRPCError({ code: "NOT_FOUND", message: "Cliente no encontrado" });
      return { data: actualizado };
    }),
});
