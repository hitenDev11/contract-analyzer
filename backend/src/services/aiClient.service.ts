import { GoogleGenerativeAI, TaskType } from '@google/generative-ai';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler.middleware';
import {
  AIOperationType,
  recordGeminiUsage,
  reserveGeminiRequestSlot,
  ReservedApiSlot,
} from './geminiQuota.service';

export { TaskType };
export type { AIOperationType };

export interface CallAIOptions {
  operation?: AIOperationType;
  modelName?: string;
  responseMimeType?: 'text/plain' | 'application/json';
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  estimatedInputTokens?: number;
}

export interface AIGenerateParams {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  responseMimeType?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs: number;
  signal: AbortSignal;
}

export interface AIGenerateResult {
  text: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export interface AIEmbedParams {
  model: string;
  text: string;
  taskType: TaskType;
  timeoutMs: number;
  signal: AbortSignal;
}

export interface AIEmbedResult {
  values: number[];
  usageMetadata?: {
    promptTokenCount?: number;
    totalTokenCount?: number;
  };
}

export interface GetEmbeddingOptions {
  waitOnRateLimit?: boolean;
  maxWaitMs?: number;
  maxMinuteWaits?: number;
}

export interface AIProvider {
  generateContent(params: AIGenerateParams): Promise<AIGenerateResult>;
  embedContent(params: AIEmbedParams): Promise<number[] | AIEmbedResult>;
}

/**
 * Conservative local token estimate (approx. 3.5 chars per token for legal text & JSON)
 * to avoid extra countTokens network requests per chunk.
 */
export const estimateTokenCount = (text: string): number => {
  if (!text) return 0;
  return Math.ceil(text.length / 3.5);
};

let cachedGenAI: GoogleGenerativeAI | null = null;
const getGenAIClient = (): GoogleGenerativeAI => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new AppError('AI service is not configured on the server.', 500);
  }
  if (!cachedGenAI) {
    cachedGenAI = new GoogleGenerativeAI(apiKey);
  }
  return cachedGenAI;
};

const defaultGeminiProvider: AIProvider = {
  async generateContent(params: AIGenerateParams): Promise<AIGenerateResult> {
    const genAI = getGenAIClient();
    const generationConfig: Record<string, unknown> = {};
    if (params.responseMimeType) {
      generationConfig.responseMimeType = params.responseMimeType;
    }
    if (params.temperature !== undefined) {
      generationConfig.temperature = params.temperature;
    }
    if (params.maxOutputTokens !== undefined) {
      generationConfig.maxOutputTokens = params.maxOutputTokens;
    }

    const model = genAI.getGenerativeModel({
      model: params.model,
      ...(params.systemPrompt ? { systemInstruction: params.systemPrompt } : {}),
      ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
    });

    const result = await model.generateContent(params.userPrompt, {
      timeout: params.timeoutMs,
      signal: params.signal,
    });

    const meta = result.response.usageMetadata;
    return {
      text: result.response.text() || '',
      usageMetadata: meta
        ? {
            promptTokenCount: meta.promptTokenCount,
            candidatesTokenCount: meta.candidatesTokenCount,
            totalTokenCount: meta.totalTokenCount,
          }
        : undefined,
    };
  },

  async embedContent(params: AIEmbedParams): Promise<AIEmbedResult> {
    const genAI = getGenAIClient();
    const embeddingModel = genAI.getGenerativeModel({
      model: params.model,
    });

    const result = await embeddingModel.embedContent(
      {
        content: { role: 'user', parts: [{ text: params.text }] },
        taskType: params.taskType,
      },
      {
        timeout: params.timeoutMs,
        signal: params.signal,
      }
    );

    const rawMeta = (result as { usageMetadata?: { promptTokenCount?: number; totalTokenCount?: number } })?.usageMetadata;
    return {
      values: result.embedding.values,
      ...(rawMeta
        ? {
            usageMetadata: {
              promptTokenCount: rawMeta.promptTokenCount,
              totalTokenCount: rawMeta.totalTokenCount,
            },
          }
        : {}),
    };
  },
};

let activeProvider: AIProvider = defaultGeminiProvider;
let sleepImpl = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const setAIProviderForTesting = (provider: AIProvider | null): void => {
  activeProvider = provider ?? defaultGeminiProvider;
};

export const setSleepForTesting = (
  fn: ((ms: number) => Promise<void>) | null
): void => {
  sleepImpl =
    fn ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
};

interface ClassifiedError {
  status?: number;
  retryable: boolean;
  rateLimited: boolean;
  permanentQuota: boolean;
  isTimeout: boolean;
  retryAfterMs?: number;
  safeUserMessage: string;
  internalReason: string;
}

const parseRetryDelayString = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value * 1000;
  }
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  const secMatch = trimmed.match(/^([\d.]+)\s*s$/i);
  if (secMatch) {
    return Math.ceil(Number(secMatch[1]) * 1000);
  }
  const msMatch = trimmed.match(/^([\d.]+)\s*ms$/i);
  if (msMatch) {
    return Math.ceil(Number(msMatch[1]));
  }
  const asNum = Number(trimmed);
  if (Number.isFinite(asNum) && asNum > 0) {
    return Math.ceil(asNum * 1000);
  }
  return undefined;
};

const extractRetryAfterMs = (err: any): number | undefined => {
  const headerVal =
    err?.retryAfter ??
    err?.headers?.['retry-after'] ??
    (typeof err?.headers?.get === 'function'
      ? err.headers.get('retry-after')
      : undefined);

  const fromHeader = parseRetryDelayString(headerVal);
  if (fromHeader) return fromHeader;

  if (Array.isArray(err?.errorDetails)) {
    for (const detail of err.errorDetails) {
      if (detail?.retryDelay) {
        const parsed = parseRetryDelayString(detail.retryDelay);
        if (parsed) return parsed;
      }
    }
  }

  const msg = typeof err?.message === 'string' ? err.message : '';
  const msgMatch = msg.match(
    /retry(?:\s+again)?\s+in\s+([\d.]+)\s*(ms|s|seconds?|m|minutes?)/i
  );
  if (msgMatch) {
    const val = Number(msgMatch[1]);
    const unit = msgMatch[2].toLowerCase();
    if (Number.isFinite(val) && val > 0) {
      if (unit === 'ms') return Math.ceil(val);
      if (unit.startsWith('m')) return Math.ceil(val * 60000);
      return Math.ceil(val * 1000);
    }
  }

  return undefined;
};

const isPermanentQuotaError = (err: any): boolean => {
  const msg = (typeof err?.message === 'string' ? err.message : '').toLowerCase();

  if (Array.isArray(err?.errorDetails)) {
    for (const detail of err.errorDetails) {
      const violations = Array.isArray(detail?.violations)
        ? detail.violations
        : [];
      for (const v of violations) {
        const quotaId = String(v?.quotaId || '').toLowerCase();
        const quotaValue = String(v?.quotaValue || '');
        if (
          quotaId.includes('perday') ||
          quotaId.includes('daily') ||
          quotaValue === '0'
        ) {
          return true;
        }
      }
    }
  }

  return (
    msg.includes('per day') ||
    msg.includes('daily limit') ||
    msg.includes('daily quota') ||
    msg.includes('limit: 0') ||
    msg.includes('billing') ||
    msg.includes('quota exhausted')
  );
};

export const classifyGeminiError = (error: unknown): ClassifiedError => {
  const err = error as {
    name?: string;
    status?: number;
    statusCode?: number;
    message?: string;
    errorDetails?: unknown[];
  };

  const rawMessage = err?.message || 'Unknown AI error';
  const isTimeout =
    err?.name === 'AbortError' ||
    err?.name === 'GoogleGenerativeAIAbortError' ||
    /abort|timed out|timeout|etimedout/i.test(rawMessage);

  let status = err?.status ?? err?.statusCode;
  if (!status && typeof rawMessage === 'string') {
    const match = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) {
      status = Number(match[1]);
    }
  }

  // Never retry invalid requests, authentication failures, or unsupported models
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return {
      status,
      retryable: false,
      rateLimited: false,
      permanentQuota: false,
      isTimeout: false,
      safeUserMessage:
        status === 400
          ? 'The AI request could not be processed due to invalid input.'
          : 'AI service authentication or configuration error.',
      internalReason: `HTTP ${status}: ${rawMessage.slice(0, 200)}`,
    };
  }

  if (status === 429) {
    const permanent = isPermanentQuotaError(err);
    const retryAfterMs = extractRetryAfterMs(err);
    return {
      status: 429,
      retryable: !permanent,
      rateLimited: true,
      permanentQuota: permanent,
      isTimeout: false,
      retryAfterMs,
      safeUserMessage: permanent
        ? 'Daily AI provider quota has been reached. Please try again later.'
        : 'AI service is temporarily rate-limited. Please retry shortly.',
      internalReason: `HTTP 429 (${permanent ? 'permanent' : 'transient'}): ${rawMessage.slice(0, 200)}`,
    };
  }

  if (isTimeout) {
    return {
      status: 504,
      retryable: true,
      rateLimited: false,
      permanentQuota: false,
      isTimeout: true,
      safeUserMessage: 'The AI request timed out. Please try again.',
      internalReason: `Timeout: ${rawMessage.slice(0, 200)}`,
    };
  }

  if (status === 502 || status === 503 || status === 504) {
    return {
      status,
      retryable: true,
      rateLimited: false,
      permanentQuota: false,
      isTimeout: false,
      retryAfterMs: extractRetryAfterMs(err),
      safeUserMessage: 'The AI service is temporarily unavailable. Please try again shortly.',
      internalReason: `HTTP ${status}: ${rawMessage.slice(0, 200)}`,
    };
  }

  return {
    status: status ?? 500,
    retryable: false,
    rateLimited: false,
    permanentQuota: false,
    isTimeout: false,
    safeUserMessage: 'AI processing failed unexpectedly. Please try again later.',
    internalReason: rawMessage.slice(0, 200),
  };
};

const computeRetryDelayMs = (attempt: number, retryAfterMs?: number): number => {
  if (retryAfterMs && retryAfterMs > 0) {
    const jitter = Math.floor(Math.random() * 400);
    return retryAfterMs + jitter;
  }

  const baseDelay = 1500 * Math.pow(2, attempt - 1);
  const capped = Math.min(env.GEMINI_MAX_RETRY_DELAY_MS, baseDelay);
  const jitter = Math.floor(Math.random() * 600);
  return capped + jitter;
};

const executeWithTimeout = async <T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> => {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const abortErr = new Error(`Gemini request timed out after ${timeoutMs}ms`);
      abortErr.name = 'AbortError';
      reject(abortErr);
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
};

const normalizeEmbedResult = (
  raw: number[] | AIEmbedResult
): AIEmbedResult => {
  if (Array.isArray(raw)) {
    return { values: raw };
  }
  return raw;
};

const acquireEmbeddingReservation = async (
  operation: AIOperationType,
  estimatedTokens: number,
  options: GetEmbeddingOptions
): Promise<ReservedApiSlot> => {
  const allowWait = Boolean(options.waitOnRateLimit);
  const maxWaitMs = options.maxWaitMs ?? env.GEMINI_EMBEDDING_MAX_WAIT_MS;
  const maxMinuteWaits =
    options.maxMinuteWaits ?? env.GEMINI_EMBEDDING_MAX_MINUTE_WAITS;

  let waitedMs = 0;
  let waitsUsed = 0;

  while (true) {
    try {
      return await reserveGeminiRequestSlot(operation, estimatedTokens);
    } catch (error) {
      const isMinuteLimit =
        error instanceof AppError &&
        error.statusCode === 429 &&
        error.quotaScope === 'minute';

      if (!allowWait || !isMinuteLimit || maxWaitMs <= 0 || waitsUsed >= maxMinuteWaits) {
        throw error;
      }

      const waitMs = Math.max(1000, (error.retryAfterSeconds ?? 5) * 1000 + 250);
      if (waitedMs + waitMs > maxWaitMs) {
        throw error;
      }

      waitsUsed += 1;
      waitedMs += waitMs;
      console.info(
        JSON.stringify({
          event: 'embedding_minute_pacing_wait',
          operation,
          waitMs,
          waitsUsed,
        })
      );
      await sleepImpl(waitMs);
    }
  }
};

/**
 * Generates an embedding vector via centralized quota reservation, timeout, retry, and telemetry.
 */
export const getEmbedding = async (
  text: string,
  taskType: TaskType = TaskType.RETRIEVAL_DOCUMENT,
  options: GetEmbeddingOptions = {}
): Promise<number[]> => {
  const operation: AIOperationType =
    taskType === TaskType.RETRIEVAL_QUERY
      ? 'query_embedding'
      : 'document_embedding';

  const model = env.GEMINI_EMBEDDING_MODEL;
  const maxRetries = env.GEMINI_MAX_RETRIES;
  const timeoutMs = env.GEMINI_REQUEST_TIMEOUT_MS;
  const estimatedTokens = estimateTokenCount(text);

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const isRetry = attempt > 1;
    let reservation: ReservedApiSlot | null = null;
    const start = Date.now();

    try {
      reservation = await acquireEmbeddingReservation(
        operation,
        estimatedTokens,
        options
      );

      const rawEmbed = await executeWithTimeout(timeoutMs, (signal) =>
        activeProvider.embedContent({
          model,
          text,
          taskType,
          timeoutMs,
          signal,
        })
      );

      const embedResult = normalizeEmbedResult(rawEmbed);
      const actualPromptTokens =
        typeof embedResult.usageMetadata?.promptTokenCount === 'number'
          ? embedResult.usageMetadata.promptTokenCount
          : null;
      const actualTotalTokens =
        typeof embedResult.usageMetadata?.totalTokenCount === 'number'
          ? embedResult.usageMetadata.totalTokenCount
          : actualPromptTokens;

      await recordGeminiUsage(reservation, {
        operation,
        model,
        durationMs: Date.now() - start,
        isRetry,
        success: true,
        rateLimited: false,
        estimatedPromptTokens: estimatedTokens,
        actualPromptTokens,
        actualOutputTokens: null,
        actualTotalTokens,
      });

      return embedResult.values;
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 429 && !reservation) {
        throw error;
      }

      if (error instanceof AppError && error.statusCode === 500 && !reservation) {
        throw error;
      }

      const classified = classifyGeminiError(error);

      await recordGeminiUsage(reservation, {
        operation,
        model,
        durationMs: Date.now() - start,
        isRetry,
        success: false,
        rateLimited: classified.rateLimited,
        estimatedPromptTokens: estimatedTokens,
        actualPromptTokens: null,
        actualOutputTokens: null,
        actualTotalTokens: null,
        errorStatus: classified.status,
      });

      const hasMoreAttempts = attempt <= maxRetries;
      if (!classified.retryable || !hasMoreAttempts) {
        const retrySec = classified.retryAfterMs
          ? Math.ceil(classified.retryAfterMs / 1000)
          : undefined;
        throw new AppError(
          classified.safeUserMessage,
          classified.status ?? 500,
          retrySec
        );
      }

      const delayMs = computeRetryDelayMs(attempt, classified.retryAfterMs);
      if (delayMs > env.GEMINI_MAX_RETRY_DELAY_MS) {
        throw new AppError(
          classified.safeUserMessage,
          classified.status ?? 429,
          Math.ceil(delayMs / 1000)
        );
      }

      await sleepImpl(delayMs);
    }
  }

  throw new AppError('Embedding request failed.', 500);
};

/**
 * Centralized text/JSON generation entrypoint used by RAG, Question Rewriting, and Risk Analysis.
 */
export const callAI = async (
  systemPrompt: string,
  userPrompt: string,
  options: CallAIOptions = {}
): Promise<string> => {
  const operation: AIOperationType = options.operation ?? 'rag_answer';
  const model = options.modelName ?? env.GEMINI_GENERATION_MODEL;
  const maxRetries = options.maxRetries ?? env.GEMINI_MAX_RETRIES;
  const timeoutMs = options.timeoutMs ?? env.GEMINI_REQUEST_TIMEOUT_MS;
  const estimatedPromptTokens =
    options.estimatedInputTokens ??
    estimateTokenCount(`${systemPrompt}\n${userPrompt}`);

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const isRetry = attempt > 1;
    let reservation: ReservedApiSlot | null = null;
    const start = Date.now();

    try {
      reservation = await reserveGeminiRequestSlot(
        operation,
        estimatedPromptTokens + (options.maxOutputTokens ?? 512)
      );

      const result = await executeWithTimeout(timeoutMs, (signal) =>
        activeProvider.generateContent({
          model,
          systemPrompt,
          userPrompt,
          responseMimeType: options.responseMimeType,
          temperature: options.temperature,
          maxOutputTokens: options.maxOutputTokens,
          timeoutMs,
          signal,
        })
      );

      const meta = result.usageMetadata;
      const actualPromptTokens =
        typeof meta?.promptTokenCount === 'number' ? meta.promptTokenCount : null;
      const actualOutputTokens =
        typeof meta?.candidatesTokenCount === 'number'
          ? meta.candidatesTokenCount
          : null;
      const actualTotalTokens =
        typeof meta?.totalTokenCount === 'number' ? meta.totalTokenCount : null;

      await recordGeminiUsage(reservation, {
        operation,
        model,
        durationMs: Date.now() - start,
        isRetry,
        success: true,
        rateLimited: false,
        estimatedPromptTokens,
        actualPromptTokens,
        actualOutputTokens,
        actualTotalTokens,
      });

      return result.text || '';
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 429 && !reservation) {
        throw error;
      }

      if (error instanceof AppError && error.statusCode === 500 && !reservation) {
        throw error;
      }

      const classified = classifyGeminiError(error);

      await recordGeminiUsage(reservation, {
        operation,
        model,
        durationMs: Date.now() - start,
        isRetry,
        success: false,
        rateLimited: classified.rateLimited,
        estimatedPromptTokens,
        actualPromptTokens: null,
        actualOutputTokens: null,
        actualTotalTokens: null,
        errorStatus: classified.status,
      });

      console.error(
        `[Gemini] ${operation} attempt ${attempt}/${maxRetries + 1} failed (${classified.internalReason})`
      );

      const hasMoreAttempts = attempt <= maxRetries;
      if (!classified.retryable || !hasMoreAttempts) {
        const retrySec = classified.retryAfterMs
          ? Math.ceil(classified.retryAfterMs / 1000)
          : undefined;
        throw new AppError(
          classified.safeUserMessage,
          classified.status ?? 500,
          retrySec
        );
      }

      const delayMs = computeRetryDelayMs(attempt, classified.retryAfterMs);
      if (delayMs > env.GEMINI_MAX_RETRY_DELAY_MS) {
        throw new AppError(
          classified.safeUserMessage,
          classified.status ?? 429,
          Math.ceil(delayMs / 1000)
        );
      }

      await sleepImpl(delayMs);
    }
  }

  throw new AppError('AI request failed.', 500);
};

export const safeParseJSON = <T>(rawText: string, fallback: T): T => {
  try {
    let cleanedText = rawText.trim();

    if (cleanedText.startsWith('```')) {
      const firstNewlineIndex = cleanedText.indexOf('\n');
      if (firstNewlineIndex !== -1) {
        cleanedText = cleanedText.substring(firstNewlineIndex + 1);
      }

      if (cleanedText.endsWith('```')) {
        cleanedText = cleanedText.substring(0, cleanedText.length - 3).trim();
      }
    }

    return JSON.parse(cleanedText) as T;
  } catch {
    // Log metadata only — never log raw AI output that could contain confidential contract text
    console.error(
      `[AI] JSON parsing failed (payload length: ${rawText?.length ?? 0} chars).`
    );
    return fallback;
  }
};
