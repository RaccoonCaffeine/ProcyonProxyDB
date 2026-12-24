/**
 * Formatea errores para respuestas consistentes de la API.
 */
export function formatearError(
	codigo: string,
	mensaje: string,
	detalles?: unknown,
) {
	return {
		error: {
			codigo,
			mensaje,
			...(detalles ? { detalles } : {}),
		},
	};
}

/**
 * Pausa asincrona (para delays/retry).
 */
export function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
