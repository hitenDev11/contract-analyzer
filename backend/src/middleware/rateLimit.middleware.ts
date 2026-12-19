import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  keyPrefix: string;
  keyType: 'user' | 'ip';
  message: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory fixed-window HTTP rate limiter middleware.
 *
 * Limitations (explicitly documented):
 * - Counts reset on server restart.
 * - Counts are isolated per Node.js process/instance in horizontal multi-instance deployments.
 * - Therefore, expensive Gemini AI operations MUST ALSO enforce persistent, atomic MongoDB
 *   quotas and concurrency leases (handled by geminiQuota.service.ts).
 *
 * Proxy trust note:
 * - For IP-based limiting, this middleware relies exclusively on Express's `req.ip`
 *   (configured via `app.set('trust proxy', env.TRUST_PROXY)`), never trusting raw
 *   unvalidated `X-Forwarded-For` headers.
 */
export const createRateLimiter = (config: RateLimitConfig) => {
  const buckets = new Map<string, RateLimitBucket>();

  // Periodic cleanup to avoid unbounded memory growth over long uptimes
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(config.windowMs, 60000));

  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const identity =
      config.keyType === 'user' && req.userId
        ? `user:${req.userId}`
        : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;

    const key = `${config.keyPrefix}:${identity}`;
    const existing = buckets.get(key);

    let bucket: RateLimitBucket;
    if (!existing || existing.resetAt <= now) {
      bucket = { count: 1, resetAt: now + config.windowMs };
      buckets.set(key, bucket);
    } else {
      existing.count += 1;
      bucket = existing;
    }

    const remaining = Math.max(0, config.max - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(config.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > config.max) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        error: config.message,
        retryAfterSeconds: resetSeconds,
      });
      return;
    }

    next();
  };
};

export const authRateLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT_AUTH_WINDOW_MS,
  max: env.RATE_LIMIT_AUTH_MAX,
  keyPrefix: 'auth',
  keyType: 'ip',
  message: 'Too many authentication requests. Please try again later.',
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT_UPLOAD_WINDOW_MS,
  max: env.RATE_LIMIT_UPLOAD_MAX,
  keyPrefix: 'upload',
  keyType: 'user',
  message: 'Too many contract uploads in a short period. Please wait before uploading again.',
});

export const chatRateLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT_CHAT_WINDOW_MS,
  max: env.RATE_LIMIT_CHAT_MAX,
  keyPrefix: 'chat',
  keyType: 'user',
  message: 'Too many chat questions sent. Please wait a moment before asking again.',
});

export const riskAnalysisRateLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT_RISK_WINDOW_MS,
  max: env.RATE_LIMIT_RISK_MAX,
  keyPrefix: 'risk',
  keyType: 'user',
  message: 'Too many risk analysis requests. Please wait before retrying.',
});
