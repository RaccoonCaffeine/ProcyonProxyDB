export function formatearError(codigo: string, mensaje: string, detalles?: unknown) {
  return { error: { codigo, mensaje, ...(detalles ? { detalles } : {}) } };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
