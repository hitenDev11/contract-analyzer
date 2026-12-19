import { Request, Response, NextFunction } from 'express';


export type QuotaScope = 'minute' | 'daily' | 'provider' | 'concurrency' | 'cooldown';

export class AppError extends Error {
  public statusCode?: number;
  public retryAfterSeconds?: number;
  public quotaScope?: QuotaScope;

  constructor(
    message: string,
    statusCode?: number,
    retryAfterSeconds?: number,
    quotaScope?: QuotaScope
  ) {
    super(message);

    this.statusCode = statusCode;
    this.retryAfterSeconds = retryAfterSeconds;
    this.quotaScope = quotaScope;

    Error.captureStackTrace(this, this.constructor);
  }
}

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const statusCode = err instanceof AppError && err.statusCode ? err.statusCode : 500;
  const retryAfterSeconds =
    err instanceof AppError ? err.retryAfterSeconds : undefined;

  console.error(`[Error - Status ${statusCode}]: ${err.message}`);
  if (err.stack) {
    console.error(err.stack);
  }

  if (retryAfterSeconds !== undefined && retryAfterSeconds > 0) {
    res.setHeader('Retry-After', String(Math.ceil(retryAfterSeconds)));
  }

  const isServerError = statusCode >= 500;
  const safeMessage = isServerError ? 'Internal Server Error' : err.message;

  res.status(statusCode).json({
    error: safeMessage,
    ...(retryAfterSeconds !== undefined && retryAfterSeconds > 0
      ? { retryAfterSeconds: Math.ceil(retryAfterSeconds) }
      : {}),
  });
};
