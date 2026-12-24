// ── Almacenamiento de Media en Cloudflare R2 (SOLID SRP / DIP) ──

const PYON_ALLOWED_MEDIA_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
	"image/avif",
	"image/svg+xml",
	"video/mp4",
	"video/webm",
	"video/x-matroska",
	"video/x-msvideo",
]);

const PYON_MEDIA_LIMITS_BYTES: Record<string, number> = {
	basic: 5 * 1024 * 1024,
	pro: 15 * 1024 * 1024,
	business: 50 * 1024 * 1024,
};

const PYON_SAFE_EXT_MAP: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/avif": "avif",
	"image/svg+xml": "svg",
	"video/mp4": "mp4",
	"video/webm": "webm",
	"video/x-matroska": "mkv",
	"video/x-msvideo": "avi",
};

export interface PyonMediaUploadInput {
	file: File;
	clienteId: string;
	tier: string;
	aspect: string;
}

export interface PyonMediaUploadResult {
	key: string;
	url: string;
	filename: string;
	contentType: string;
	size: number;
	aspect: string;
}

export interface PyonMediaStorageAdapter {
	upload(input: PyonMediaUploadInput): Promise<PyonMediaUploadResult>;
	get(key: string): Promise<R2ObjectBody | null>;
	delete(key: string): Promise<void>;
}

export class PyonMediaValidationError extends Error {
	readonly status: number;

	constructor(message: string, status = 400) {
		super(message);
		this.name = "PyonMediaValidationError";
		this.status = status;
	}
}

function sanitizeSegment(raw: string, fallback: string): string {
	const cleaned = raw
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]/g, "");
	return cleaned.length > 0 ? cleaned.slice(0, 64) : fallback;
}

export class PyonR2MediaStorageAdapter implements PyonMediaStorageAdapter {
	private readonly bucket: R2Bucket;
	private readonly publicBaseUrl: string;

	constructor(bucket: R2Bucket, publicBaseUrl: string) {
		this.bucket = bucket;
		this.publicBaseUrl = publicBaseUrl.replace(/\/$/, "");
	}

	async upload(input: PyonMediaUploadInput): Promise<PyonMediaUploadResult> {
		const { file, clienteId, tier, aspect } = input;
		const contentType = file.type || "";

		if (!PYON_ALLOWED_MEDIA_TYPES.has(contentType)) {
			throw new PyonMediaValidationError(
				`Tipo de archivo no permitido: ${contentType || "desconocido"}`,
				400,
			);
		}

		const limit =
			PYON_MEDIA_LIMITS_BYTES[tier] ?? PYON_MEDIA_LIMITS_BYTES.basic;
		if (file.size > limit) {
			throw new PyonMediaValidationError(
				`El archivo excede el límite de ${Math.round(limit / 1024 / 1024)}MB`,
				413,
			);
		}

		const safeCliente = sanitizeSegment(clienteId, "common");
		const safeAspect = sanitizeSegment(aspect, "free");
		const ext = PYON_SAFE_EXT_MAP[contentType] ?? "bin";
		const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
		const key = `${safeCliente}/${filename}`;

		await this.bucket.put(key, file.stream(), {
			httpMetadata: {
				contentType,
				cacheControl: "public, max-age=31536000, immutable",
			},
			customMetadata: {
				clienteId: safeCliente,
				aspect: safeAspect,
				originalName: file.name.slice(0, 120),
			},
		});

		return {
			key,
			url: `${this.publicBaseUrl}/${key}`,
			filename,
			contentType,
			size: file.size,
			aspect: safeAspect,
		};
	}

	async get(key: string): Promise<R2ObjectBody | null> {
		if (!key || key.includes("..") || key.startsWith("/")) return null;
		return this.bucket.get(key);
	}

	async delete(key: string): Promise<void> {
		if (!key || key.includes("..") || key.startsWith("/")) {
			throw new PyonMediaValidationError("Clave R2 inválida", 400);
		}
		await this.bucket.delete(key);
	}
}
