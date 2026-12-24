import { drizzle } from "drizzle-orm/d1";

/**
 * Crea un cliente Drizzle vinculado al binding Cloudflare D1 de la request actual.
 * Sin conexiones globales para cumplir con el aislamiento de Workers.
 */
export function createPyonD1Client(d1: D1Database) {
	return drizzle(d1);
}

export type PyonD1Database = ReturnType<typeof createPyonD1Client>;
