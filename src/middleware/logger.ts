import type { MiddlewareHandler } from "hono";

type LogLevel = "debug" | "info" | "warn" | "error";

function emitLog(level: LogLevel, payload: unknown, message?: string): void {
	const entry = {
		level,
		timestamp: new Date().toISOString(),
		...(message ? { msg: message } : {}),
		...(typeof payload === "object" && payload !== null
			? payload
			: payload !== undefined
				? { detail: payload }
				: {}),
	};
	const line = JSON.stringify(entry);
	if (level === "error") {
		console.error(line);
	} else if (level === "warn") {
		console.warn(line);
	} else {
		console.log(line);
	}
}

export const logger = {
	debug(a: unknown, b?: string): void {
		if (typeof a === "string") emitLog("debug", undefined, a);
		else emitLog("debug", a, b);
	},
	info(a: unknown, b?: string): void {
		if (typeof a === "string") emitLog("info", undefined, a);
		else emitLog("info", a, b);
	},
	warn(a: unknown, b?: string): void {
		if (typeof a === "string") emitLog("warn", undefined, a);
		else emitLog("warn", a, b);
	},
	error(a: unknown, b?: string): void {
		if (typeof a === "string") emitLog("error", undefined, a);
		else emitLog("error", a, b);
	},
};

export const pyonRequestLogger: MiddlewareHandler = async (c, next) => {
	const start = Date.now();
	await next();
	logger.info(
		{
			method: c.req.method,
			path: c.req.path,
			status: c.res.status,
			durationMs: Date.now() - start,
		},
		"http_request",
	);
};
