import { Redis } from "@upstash/redis/cloudflare";
import { config } from "../config.js";
import { logger } from "../middleware/logger.js";

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  if (config.UPSTASH_REDIS_REST_URL && config.UPSTASH_REDIS_REST_TOKEN) {
    redisClient = new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
    logger.info("Redis conectado exitosamente");
  } else {
    logger.warn("Redis no configurado — cache desactivado");
  }
  return redisClient;
}

export const redisService = {
  async get<T>(key: string): Promise<T | null> {
    const client = getRedis();
    if (!client) return null;
    return client.get<T>(key);
  },
  async set(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
    const client = getRedis();
    if (!client) return;
    await client.set(key, value, { ex: ttlSeconds });
  },
  async del(key: string): Promise<void> {
    const client = getRedis();
    if (!client) return;
    await client.del(key);
  },
};
