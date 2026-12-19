import mongoose, { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler.middleware';
import {
  AIOperationType,
  DailyUsageModel,
  MinuteQuotaWindowModel,
  RiskAnalysisSlotModel,
} from '../models/gemini-usage.model';

export type { AIOperationType };

export interface GeminiUsageEvent {
  operation: AIOperationType;
  model: string;
  durationMs: number;
  isRetry: boolean;
  success: boolean;
  rateLimited: boolean;
  estimatedPromptTokens: number;
  actualPromptTokens: number | null;
  actualOutputTokens: number | null;
  actualTotalTokens: number | null;
  errorStatus?: number;
}

export interface RiskSlotClaim {
  slotKeys: string[];
  runId: string;
}

export interface DailyRiskAttemptSummary {
  used: number;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface GlobalBudgetSummary {
  generationRequestsToday: number;
  generationRpdLimit: number;
  ragReservedBudget: number;
  riskAnalysisRequestsToday: number;
  riskAnalysisDailyBudget: number;
  embeddingRequestsToday: number;
  embeddingRpdLimit: number;
  embeddingQueryReservedBudget: number;
}

/**
 * Abstract persistence interface so production uses atomic MongoDB operations
 * while unit tests can swap in an in-memory store without live Atlas access.
 */
export interface QuotaStore {
  claimSlot(
    slotKey: string,
    runId: string,
    contractId: Types.ObjectId,
    userId: Types.ObjectId,
    expiresAt: Date,
    now: Date
  ): Promise<boolean>;
  renewSlot(slotKey: string, runId: string, newExpiresAt: Date): Promise<void>;
  releaseSlot(slotKey: string, runId: string): Promise<void>;

  getDailyUsage(scopeKey: string, dateKey: string): Promise<{
    riskAnalysisAttempts: number;
    generationRequests: number;
    riskAnalysisGeminiRequests: number;
    embeddingRequests: number;
    documentEmbeddingRequests: number;
    queryEmbeddingRequests: number;
  }>;

  incrementUserRiskAttempt(
    scopeKey: string,
    dateKey: string,
    maxAttempts: number,
    expireAt: Date
  ): Promise<boolean>;

  decrementUserRiskAttempt(scopeKey: string, dateKey: string): Promise<void>;

  reserveMinuteWindow(
    windowKey: string,
    maxRequests: number,
    maxTokens: number,
    estimatedTokens: number,
    expireAt: Date
  ): Promise<boolean>;

  adjustMinuteTokens(windowKey: string, tokenDelta: number): Promise<void>;
  releaseMinuteRequest(windowKey: string, estimatedTokens: number): Promise<void>;

  reserveDailyApiRequest(
    dateKey: string,
    operation: AIOperationType,
    maxTotalAllowed: number,
    maxRiskAllowed: number | null,
    expireAt: Date
  ): Promise<boolean>;

  recordDailyUsageMetrics(dateKey: string, event: GeminiUsageEvent, expireAt: Date): Promise<void>;
}

let getNowImpl = (): Date => new Date();

export const setNowForTesting = (fn: (() => Date) | null): void => {
  getNowImpl = fn ?? (() => new Date());
};

const getTimeZoneParts = (
  date: Date,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number } => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const read = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second'),
  };
};

export const getUtcDateKey = (now: Date = getNowImpl()): string =>
  now.toISOString().slice(0, 10);

export const getUtcMinuteKey = (now: Date = getNowImpl()): string =>
  now.toISOString().slice(0, 16);

/**
 * Computes the quota calendar key in the configured reset time zone
 * (default: 'America/Los_Angeles' to align with Google's Pacific Time reset,
 * automatically handling PST/PDT daylight saving transitions).
 *
 * Namespacing non-UTC keys with '@<timeZone>' preserves historical plain-UTC
 * records in MongoDB without key collisions during timezone migration.
 */
export const getQuotaDateKey = (
  now: Date = getNowImpl(),
  timeZone: string = env.GEMINI_QUOTA_RESET_TIMEZONE
): string => {
  if (timeZone.toUpperCase() === 'UTC') {
    return getUtcDateKey(now);
  }
  const calendarDate = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return `${calendarDate}@${timeZone}`;
};

/**
 * Computes seconds until the next 00:00:00 in the configured quota reset time zone,
 * adjusting automatically for 23-hour spring-forward and 25-hour fall-back DST days.
 */
export const getSecondsUntilQuotaReset = (
  now: Date = getNowImpl(),
  timeZone: string = env.GEMINI_QUOTA_RESET_TIMEZONE
): number => {
  if (timeZone.toUpperCase() === 'UTC') {
    return getSecondsUntilUtcMidnight(now);
  }

  const p = getTimeZoneParts(now, timeZone);
  const secondsIntoDay = p.hour * 3600 + p.minute * 60 + p.second;
  let candidateMs =
    now.getTime() + (86400 - secondsIntoDay) * 1000 - now.getUTCMilliseconds();

  // Re-probe at candidate timestamp to absorb ±1h DST transitions cleanly
  const check = getTimeZoneParts(new Date(candidateMs), timeZone);
  if (check.hour !== 0 || check.minute !== 0 || check.second !== 0) {
    const checkSec = check.hour * 3600 + check.minute * 60 + check.second;
    const correctionSec = check.hour >= 12 ? 86400 - checkSec : -checkSec;
    candidateMs += correctionSec * 1000;
  }

  return Math.max(1, Math.ceil((candidateMs - now.getTime()) / 1000));
};

export const getSecondsUntilUtcMidnight = (now: Date = getNowImpl()): number => {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000));
};

export const getSecondsUntilNextMinute = (now: Date = getNowImpl()): number => {
  const msIntoMinute = now.getUTCSeconds() * 1000 + now.getUTCMilliseconds();
  return Math.max(1, Math.ceil((60000 - msIntoMinute) / 1000));
};

const getDailyExpireAt = (now: Date): Date =>
  new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

const isGenerationOperation = (op: AIOperationType): boolean =>
  op === 'rag_answer' || op === 'question_rewrite' || op === 'risk_analysis';

class MongoQuotaStore implements QuotaStore {
  async claimSlot(
    slotKey: string,
    runId: string,
    contractId: Types.ObjectId,
    userId: Types.ObjectId,
    expiresAt: Date,
    now: Date
  ): Promise<boolean> {
    try {
      const claimed = await RiskAnalysisSlotModel.findOneAndUpdate(
        {
          slotKey,
          $or: [{ runId: null }, { expiresAt: { $lte: now } }],
        },
        {
          $set: {
            runId,
            contractId,
            userId,
            expiresAt,
          },
        },
        {
          upsert: true,
          new: true,
        }
      ).lean();

      return Boolean(claimed && claimed.runId === runId);
    } catch (error: any) {
      if (error?.code === 11000) {
        return false;
      }
      throw error;
    }
  }

  async renewSlot(slotKey: string, runId: string, newExpiresAt: Date): Promise<void> {
    await RiskAnalysisSlotModel.updateOne(
      { slotKey, runId },
      { $set: { expiresAt: newExpiresAt } }
    );
  }

  async releaseSlot(slotKey: string, runId: string): Promise<void> {
    await RiskAnalysisSlotModel.updateOne(
      { slotKey, runId },
      {
        $set: {
          runId: null,
          contractId: null,
          userId: null,
          expiresAt: new Date(0),
        },
      }
    );
  }

  async getDailyUsage(scopeKey: string, dateKey: string) {
    const doc = await DailyUsageModel.findOne({ scopeKey, dateKey })
      .select(
        'riskAnalysisAttempts generationRequests riskAnalysisGeminiRequests embeddingRequests documentEmbeddingRequests queryEmbeddingRequests'
      )
      .lean();

    return {
      riskAnalysisAttempts: doc?.riskAnalysisAttempts ?? 0,
      generationRequests: doc?.generationRequests ?? 0,
      riskAnalysisGeminiRequests: doc?.riskAnalysisGeminiRequests ?? 0,
      embeddingRequests: doc?.embeddingRequests ?? 0,
      documentEmbeddingRequests: doc?.documentEmbeddingRequests ?? 0,
      queryEmbeddingRequests: doc?.queryEmbeddingRequests ?? 0,
    };
  }

  async incrementUserRiskAttempt(
    scopeKey: string,
    dateKey: string,
    maxAttempts: number,
    expireAt: Date
  ): Promise<boolean> {
    try {
      await DailyUsageModel.updateOne(
        { scopeKey, dateKey },
        { $setOnInsert: { scopeKey, dateKey, expireAt } },
        { upsert: true }
      );
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }

    const updated = await DailyUsageModel.findOneAndUpdate(
      {
        scopeKey,
        dateKey,
        riskAnalysisAttempts: { $lt: maxAttempts },
      },
      {
        $inc: { riskAnalysisAttempts: 1 },
      },
      { new: true }
    ).lean();

    return Boolean(updated);
  }

  async decrementUserRiskAttempt(scopeKey: string, dateKey: string): Promise<void> {
    await DailyUsageModel.updateOne(
      { scopeKey, dateKey, riskAnalysisAttempts: { $gt: 0 } },
      { $inc: { riskAnalysisAttempts: -1 } }
    );
  }

  async reserveMinuteWindow(
    windowKey: string,
    maxRequests: number,
    maxTokens: number,
    estimatedTokens: number,
    expireAt: Date
  ): Promise<boolean> {
    try {
      await MinuteQuotaWindowModel.updateOne(
        { windowKey },
        { $setOnInsert: { windowKey, requestCount: 0, tokenCount: 0, expireAt } },
        { upsert: true }
      );
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }

    const tokenFilter =
      maxTokens > 0
        ? { tokenCount: { $lte: maxTokens - estimatedTokens } }
        : {};

    const reserved = await MinuteQuotaWindowModel.findOneAndUpdate(
      {
        windowKey,
        requestCount: { $lt: maxRequests },
        ...tokenFilter,
      },
      {
        $inc: {
          requestCount: 1,
          tokenCount: estimatedTokens,
        },
      },
      { new: true }
    ).lean();

    return Boolean(reserved);
  }

  async adjustMinuteTokens(windowKey: string, tokenDelta: number): Promise<void> {
    if (tokenDelta === 0) return;
    await MinuteQuotaWindowModel.updateOne(
      { windowKey },
      { $inc: { tokenCount: tokenDelta } }
    );
  }

  async releaseMinuteRequest(windowKey: string, estimatedTokens: number): Promise<void> {
    await MinuteQuotaWindowModel.updateOne(
      { windowKey, requestCount: { $gt: 0 } },
      { $inc: { requestCount: -1, tokenCount: -estimatedTokens } }
    );
  }

  async reserveDailyApiRequest(
    dateKey: string,
    operation: AIOperationType,
    maxTotalAllowed: number,
    maxRiskAllowed: number | null,
    expireAt: Date
  ): Promise<boolean> {
    try {
      await DailyUsageModel.updateOne(
        { scopeKey: 'global', dateKey },
        { $setOnInsert: { scopeKey: 'global', dateKey, expireAt } },
        { upsert: true }
      );
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }

    const isGen = isGenerationOperation(operation);
    const filter: Record<string, unknown> = {
      scopeKey: 'global',
      dateKey,
    };

    const inc: Record<string, number> = {
      [`operations.${operation}.requests`]: 1,
    };

    if (isGen) {
      filter.generationRequests = { $lt: maxTotalAllowed };
      inc.generationRequests = 1;

      if (operation === 'risk_analysis') {
        if (maxRiskAllowed !== null) {
          filter.riskAnalysisGeminiRequests = { $lt: maxRiskAllowed };
        }
        inc.riskAnalysisGeminiRequests = 1;
      } else if (operation === 'rag_answer') {
        inc.ragAnswerRequests = 1;
      } else if (operation === 'question_rewrite') {
        inc.questionRewriteRequests = 1;
      }
    } else {
      filter.embeddingRequests = { $lt: maxTotalAllowed };
      inc.embeddingRequests = 1;
      if (operation === 'document_embedding') {
        inc.documentEmbeddingRequests = 1;
      } else {
        inc.queryEmbeddingRequests = 1;
      }
    }

    const reserved = await DailyUsageModel.findOneAndUpdate(
      filter,
      { $inc: inc },
      { new: true }
    ).lean();

    return Boolean(reserved);
  }

  async recordDailyUsageMetrics(
    dateKey: string,
    event: GeminiUsageEvent,
    expireAt: Date
  ): Promise<void> {
    const opPrefix = `operations.${event.operation}`;
    const inc: Record<string, number> = {
      totalDurationMs: Math.round(event.durationMs),
      [`${opPrefix}.totalDurationMs`]: Math.round(event.durationMs),
    };

    if (event.success) {
      inc.successfulRequests = 1;
      inc[`${opPrefix}.successes`] = 1;
    } else {
      inc.failedRequests = 1;
      inc[`${opPrefix}.failures`] = 1;
    }

    if (event.isRetry) {
      inc.retryCount = 1;
      inc[`${opPrefix}.retries`] = 1;
    }

    if (event.rateLimited) {
      inc.rateLimitErrors = 1;
      inc[`${opPrefix}.rateLimitErrors`] = 1;
    }

    if (event.actualPromptTokens !== null) {
      inc.promptTokensActual = event.actualPromptTokens;
      inc[`${opPrefix}.promptTokensActual`] = event.actualPromptTokens;
    } else {
      inc.promptTokensEstimated = event.estimatedPromptTokens;
      inc[`${opPrefix}.promptTokensEstimated`] = event.estimatedPromptTokens;
    }

    if (event.actualOutputTokens !== null) {
      inc.outputTokensActual = event.actualOutputTokens;
      inc[`${opPrefix}.outputTokensActual`] = event.actualOutputTokens;
    }

    if (event.actualTotalTokens !== null) {
      inc.totalTokensActual = event.actualTotalTokens;
      inc[`${opPrefix}.totalTokensActual`] = event.actualTotalTokens;
    }

    await DailyUsageModel.updateOne(
      { scopeKey: 'global', dateKey },
      {
        $setOnInsert: { scopeKey: 'global', dateKey, expireAt },
        $inc: inc,
      },
      { upsert: true }
    );
  }
}

export class InMemoryQuotaStore implements QuotaStore {
  public slots = new Map<string, { runId: string | null; expiresAt: Date }>();
  public daily = new Map<
    string,
    {
      riskAnalysisAttempts: number;
      generationRequests: number;
      riskAnalysisGeminiRequests: number;
      embeddingRequests: number;
      documentEmbeddingRequests: number;
      queryEmbeddingRequests: number;
      metrics: GeminiUsageEvent[];
    }
  >();
  public minutes = new Map<string, { requestCount: number; tokenCount: number }>();

  private getOrCreateDaily(scopeKey: string, dateKey: string) {
    const key = `${scopeKey}:${dateKey}`;
    let entry = this.daily.get(key);
    if (!entry) {
      entry = {
        riskAnalysisAttempts: 0,
        generationRequests: 0,
        riskAnalysisGeminiRequests: 0,
        embeddingRequests: 0,
        documentEmbeddingRequests: 0,
        queryEmbeddingRequests: 0,
        metrics: [],
      };
      this.daily.set(key, entry);
    }
    return entry;
  }

  async claimSlot(
    slotKey: string,
    runId: string,
    _contractId: Types.ObjectId,
    _userId: Types.ObjectId,
    expiresAt: Date,
    now: Date
  ): Promise<boolean> {
    const existing = this.slots.get(slotKey);
    if (existing && existing.runId !== null && existing.expiresAt > now) {
      return false;
    }
    this.slots.set(slotKey, { runId, expiresAt });
    return true;
  }

  async renewSlot(slotKey: string, runId: string, newExpiresAt: Date): Promise<void> {
    const existing = this.slots.get(slotKey);
    if (existing && existing.runId === runId) {
      existing.expiresAt = newExpiresAt;
    }
  }

  async releaseSlot(slotKey: string, runId: string): Promise<void> {
    const existing = this.slots.get(slotKey);
    if (existing && existing.runId === runId) {
      this.slots.set(slotKey, { runId: null, expiresAt: new Date(0) });
    }
  }

  async getDailyUsage(scopeKey: string, dateKey: string) {
    const entry = this.getOrCreateDaily(scopeKey, dateKey);
    return {
      riskAnalysisAttempts: entry.riskAnalysisAttempts,
      generationRequests: entry.generationRequests,
      riskAnalysisGeminiRequests: entry.riskAnalysisGeminiRequests,
      embeddingRequests: entry.embeddingRequests,
      documentEmbeddingRequests: entry.documentEmbeddingRequests,
      queryEmbeddingRequests: entry.queryEmbeddingRequests,
    };
  }

  async incrementUserRiskAttempt(
    scopeKey: string,
    dateKey: string,
    maxAttempts: number
  ): Promise<boolean> {
    const entry = this.getOrCreateDaily(scopeKey, dateKey);
    if (entry.riskAnalysisAttempts >= maxAttempts) return false;
    entry.riskAnalysisAttempts += 1;
    return true;
  }

  async decrementUserRiskAttempt(scopeKey: string, dateKey: string): Promise<void> {
    const entry = this.getOrCreateDaily(scopeKey, dateKey);
    if (entry.riskAnalysisAttempts > 0) {
      entry.riskAnalysisAttempts -= 1;
    }
  }

  async reserveMinuteWindow(
    windowKey: string,
    maxRequests: number,
    maxTokens: number,
    estimatedTokens: number
  ): Promise<boolean> {
    const entry = this.minutes.get(windowKey) ?? { requestCount: 0, tokenCount: 0 };
    if (entry.requestCount >= maxRequests) return false;
    if (maxTokens > 0 && entry.tokenCount + estimatedTokens > maxTokens) return false;
    entry.requestCount += 1;
    entry.tokenCount += estimatedTokens;
    this.minutes.set(windowKey, entry);
    return true;
  }

  async adjustMinuteTokens(windowKey: string, tokenDelta: number): Promise<void> {
    const entry = this.minutes.get(windowKey);
    if (entry) {
      entry.tokenCount += tokenDelta;
    }
  }

  async releaseMinuteRequest(windowKey: string, estimatedTokens: number): Promise<void> {
    const entry = this.minutes.get(windowKey);
    if (entry && entry.requestCount > 0) {
      entry.requestCount -= 1;
      entry.tokenCount = Math.max(0, entry.tokenCount - estimatedTokens);
    }
  }

  async reserveDailyApiRequest(
    dateKey: string,
    operation: AIOperationType,
    maxTotalAllowed: number,
    maxRiskAllowed: number | null
  ): Promise<boolean> {
    const entry = this.getOrCreateDaily('global', dateKey);
    if (isGenerationOperation(operation)) {
      if (entry.generationRequests >= maxTotalAllowed) return false;
      if (
        operation === 'risk_analysis' &&
        maxRiskAllowed !== null &&
        entry.riskAnalysisGeminiRequests >= maxRiskAllowed
      ) {
        return false;
      }
      entry.generationRequests += 1;
      if (operation === 'risk_analysis') {
        entry.riskAnalysisGeminiRequests += 1;
      }
      return true;
    } else {
      if (entry.embeddingRequests >= maxTotalAllowed) return false;
      entry.embeddingRequests += 1;
      if (operation === 'document_embedding') {
        entry.documentEmbeddingRequests += 1;
      } else {
        entry.queryEmbeddingRequests += 1;
      }
      return true;
    }
  }

  async recordDailyUsageMetrics(dateKey: string, event: GeminiUsageEvent): Promise<void> {
    const entry = this.getOrCreateDaily('global', dateKey);
    entry.metrics.push(event);
  }
}

const mongoQuotaStore = new MongoQuotaStore();
let activeQuotaStore: QuotaStore | null = null;

const getStore = (): QuotaStore => {
  if (activeQuotaStore) {
    return activeQuotaStore;
  }
  return mongoQuotaStore;
};

/** Allows automated tests to substitute an in-memory or custom store. */
export const setQuotaStoreForTesting = (store: QuotaStore | null): void => {
  activeQuotaStore = store;
};

export const acquireRiskAnalysisSlots = async (
  userId: string,
  contractId: string,
  runId: string,
  leaseDurationMs: number = env.RISK_ANALYSIS_LEASE_DURATION_MS
): Promise<RiskSlotClaim> => {
  const store = getStore();
  const now = getNowImpl();
  const expiresAt = new Date(now.getTime() + leaseDurationMs);
  const userObjId = new Types.ObjectId(userId);
  const contractObjId = new Types.ObjectId(contractId);

  let claimedGlobalKey: string | null = null;
  for (let i = 0; i < env.RISK_ANALYSIS_MAX_CONCURRENT_GLOBAL; i++) {
    const key = `global:${i}`;
    const ok = await store.claimSlot(
      key,
      runId,
      contractObjId,
      userObjId,
      expiresAt,
      now
    );
    if (ok) {
      claimedGlobalKey = key;
      break;
    }
  }

  if (!claimedGlobalKey) {
    throw new AppError(
      'Another risk analysis is currently running. Please retry shortly.',
      429,
      15,
      'concurrency'
    );
  }

  let claimedUserKey: string | null = null;
  try {
    for (let i = 0; i < env.RISK_ANALYSIS_MAX_CONCURRENT_PER_USER; i++) {
      const key = `user:${userId}:${i}`;
      const ok = await store.claimSlot(
        key,
        runId,
        contractObjId,
        userObjId,
        expiresAt,
        now
      );
      if (ok) {
        claimedUserKey = key;
        break;
      }
    }
  } catch (err) {
    await store.releaseSlot(claimedGlobalKey, runId);
    throw err;
  }

  if (!claimedUserKey) {
    await store.releaseSlot(claimedGlobalKey, runId);
    throw new AppError(
      'You already have an active risk analysis in progress. Please wait for it to finish.',
      429,
      15,
      'concurrency'
    );
  }

  return {
    slotKeys: [claimedGlobalKey, claimedUserKey],
    runId,
  };
};

export const renewRiskAnalysisSlots = async (
  claim: RiskSlotClaim | null | undefined,
  leaseDurationMs: number = env.RISK_ANALYSIS_LEASE_DURATION_MS
): Promise<void> => {
  if (!claim) return;
  const store = getStore();
  const newExpiresAt = new Date(getNowImpl().getTime() + leaseDurationMs);
  await Promise.all(
    claim.slotKeys.map((key) => store.renewSlot(key, claim.runId, newExpiresAt))
  );
};

export const releaseRiskAnalysisSlots = async (
  claim: RiskSlotClaim | null | undefined
): Promise<void> => {
  if (!claim) return;
  const store = getStore();
  await Promise.all(
    claim.slotKeys.map(async (key) => {
      try {
        await store.releaseSlot(key, claim.runId);
      } catch (err: any) {
        console.error(
          `[Quota] Failed to release slot "${key}":`,
          err?.message || err
        );
      }
    })
  );
};

export const getUserDailyRiskAttempts = async (
  userId: string
): Promise<DailyRiskAttemptSummary> => {
  const store = getStore();
  const now = getNowImpl();
  const dateKey = getQuotaDateKey(now);
  const usage = await store.getDailyUsage(`user:${userId}`, dateKey);
  const limit = env.RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY;
  return {
    used: usage.riskAnalysisAttempts,
    limit,
    remaining: Math.max(0, limit - usage.riskAnalysisAttempts),
    retryAfterSeconds: getSecondsUntilQuotaReset(now),
  };
};

export const reserveUserDailyRiskAttempt = async (userId: string): Promise<void> => {
  const store = getStore();
  const now = getNowImpl();
  const dateKey = getQuotaDateKey(now);
  const ok = await store.incrementUserRiskAttempt(
    `user:${userId}`,
    dateKey,
    env.RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY,
    getDailyExpireAt(now)
  );

  if (!ok) {
    const retryAfter = getSecondsUntilQuotaReset(now);
    throw new AppError(
      `Daily risk analysis limit reached (${env.RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY} attempts per day).`,
      429,
      retryAfter,
      'daily'
    );
  }
};

/**
 * Rolls back a pre-reserved user daily attempt ONLY when a request is rejected
 * before any Gemini API request was attempted. Never call after Gemini execution begins.
 */
export const rollbackUserDailyRiskAttempt = async (userId: string): Promise<void> => {
  const store = getStore();
  const dateKey = getQuotaDateKey(getNowImpl());
  await store.decrementUserRiskAttempt(`user:${userId}`, dateKey);
};

export const getGlobalBudgetSummary = async (): Promise<GlobalBudgetSummary> => {
  const store = getStore();
  const dateKey = getQuotaDateKey(getNowImpl());
  const usage = await store.getDailyUsage('global', dateKey);
  return {
    generationRequestsToday: usage.generationRequests,
    generationRpdLimit: env.GEMINI_GENERATION_RPD,
    ragReservedBudget: env.GEMINI_RAG_RESERVED_BUDGET,
    riskAnalysisRequestsToday: usage.riskAnalysisGeminiRequests,
    riskAnalysisDailyBudget: env.GEMINI_RISK_ANALYSIS_DAILY_BUDGET,
    embeddingRequestsToday: usage.embeddingRequests,
    embeddingRpdLimit: env.GEMINI_EMBEDDING_RPD,
    embeddingQueryReservedBudget: env.GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET,
  };
};

export const assertRiskAnalysisBudgetAvailable = async (): Promise<void> => {
  const now = getNowImpl();
  const summary = await getGlobalBudgetSummary();
  const retryAfter = getSecondsUntilQuotaReset(now);

  if (summary.riskAnalysisRequestsToday >= summary.riskAnalysisDailyBudget) {
    throw new AppError(
      'Global daily risk analysis AI budget has been reached. Core RAG chat remains available.',
      429,
      retryAfter,
      'daily'
    );
  }

  const remainingForNonRag =
    summary.generationRpdLimit -
    summary.ragReservedBudget -
    summary.generationRequestsToday;

  if (remainingForNonRag <= 0) {
    throw new AppError(
      'Remaining daily Gemini capacity is reserved for core RAG contract chat. Please try risk analysis after daily quota reset.',
      429,
      retryAfter,
      'daily'
    );
  }
};

export interface ReservedApiSlot {
  minuteWindowKey: string;
  estimatedTokens: number;
}

/**
 * Atomically checks and reserves capacity for a single Gemini API attempt
 * (including retries) against minute RPM/TPM and daily RPD/RAG-reserve budgets.
 */
export const reserveGeminiRequestSlot = async (
  operation: AIOperationType,
  estimatedTokens: number
): Promise<ReservedApiSlot> => {
  const store = getStore();
  const now = getNowImpl();
  const dateKey = getQuotaDateKey(now);
  const minuteKey = getUtcMinuteKey(now);
  const dailyExpireAt = getDailyExpireAt(now);
  const minuteExpireAt = new Date(now.getTime() + 5 * 60 * 1000);

  const isGen = isGenerationOperation(operation);

  if (isGen) {
    const windowKey = `generation:${minuteKey}`;
    const maxRpm =
      operation === 'risk_analysis'
        ? Math.max(1, env.GEMINI_GENERATION_RPM - env.GEMINI_RAG_RESERVED_RPM)
        : env.GEMINI_GENERATION_RPM;

    const minuteOk = await store.reserveMinuteWindow(
      windowKey,
      maxRpm,
      env.GEMINI_GENERATION_TPM,
      estimatedTokens,
      minuteExpireAt
    );

    if (!minuteOk) {
      const retryAfter = getSecondsUntilNextMinute(now);
      throw new AppError(
        operation === 'risk_analysis'
          ? 'Risk analysis paused: per-minute Gemini generation headroom is reserved for RAG chat. Please retry shortly.'
          : 'AI rate limit reached for this minute. Please retry in a few seconds.',
        429,
        retryAfter,
        'minute'
      );
    }

    const maxDailyTotal =
      operation === 'risk_analysis'
        ? Math.max(0, env.GEMINI_GENERATION_RPD - env.GEMINI_RAG_RESERVED_BUDGET)
        : env.GEMINI_GENERATION_RPD;

    const maxRiskAllowed =
      operation === 'risk_analysis' ? env.GEMINI_RISK_ANALYSIS_DAILY_BUDGET : null;

    const dailyOk = await store.reserveDailyApiRequest(
      dateKey,
      operation,
      maxDailyTotal,
      maxRiskAllowed,
      dailyExpireAt
    );

    if (!dailyOk) {
      await store.releaseMinuteRequest(windowKey, estimatedTokens);
      const retryAfter = getSecondsUntilQuotaReset(now);
      throw new AppError(
        operation === 'risk_analysis'
          ? 'Risk analysis stopped because its allocated daily Gemini budget is exhausted while RAG capacity remains protected.'
          : 'Daily Gemini generation budget has been reached.',
        429,
        retryAfter,
        'daily'
      );
    }

    return { minuteWindowKey: windowKey, estimatedTokens };
  }

  // Embedding operations enforce embedding-specific RPM, TPM, and RPD (with RAG query reserve)
  const windowKey = `embedding:${minuteKey}`;
  const minuteOk = await store.reserveMinuteWindow(
    windowKey,
    env.GEMINI_EMBEDDING_RPM,
    env.GEMINI_EMBEDDING_TPM,
    estimatedTokens,
    minuteExpireAt
  );

  if (!minuteOk) {
    throw new AppError(
      'Embedding rate or token limit reached for this minute. Please retry shortly.',
      429,
      getSecondsUntilNextMinute(now),
      'minute'
    );
  }

  const maxEmbeddingDailyTotal =
    operation === 'document_embedding'
      ? Math.max(0, env.GEMINI_EMBEDDING_RPD - env.GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET)
      : env.GEMINI_EMBEDDING_RPD;

  const dailyOk = await store.reserveDailyApiRequest(
    dateKey,
    operation,
    maxEmbeddingDailyTotal,
    null,
    dailyExpireAt
  );

  if (!dailyOk) {
    await store.releaseMinuteRequest(windowKey, estimatedTokens);
    throw new AppError(
      operation === 'document_embedding'
        ? 'Daily document embedding limit reached; remaining embedding capacity is reserved for RAG contract chat queries.'
        : 'Daily Gemini embedding budget has been reached.',
      429,
      getSecondsUntilQuotaReset(now),
      'daily'
    );
  }

  return { minuteWindowKey: windowKey, estimatedTokens };
};

export const recordGeminiUsage = async (
  reservation: ReservedApiSlot | null,
  event: GeminiUsageEvent
): Promise<void> => {
  const store = getStore();
  const now = getNowImpl();
  const dateKey = getQuotaDateKey(now);

  try {
    if (reservation && event.actualTotalTokens !== null) {
      const delta = event.actualTotalTokens - reservation.estimatedTokens;
      if (delta !== 0) {
        await store.adjustMinuteTokens(reservation.minuteWindowKey, delta);
      }
    }

    await store.recordDailyUsageMetrics(dateKey, event, getDailyExpireAt(now));
  } catch (err: any) {
    console.error('[GeminiUsage] Failed to persist usage metrics:', err?.message || err);
  }

  // Structured, development-friendly telemetry without leaking prompts, answers, or keys
  console.info(
    JSON.stringify({
      event: 'gemini_api_usage',
      operation: event.operation,
      model: event.model,
      durationMs: Math.round(event.durationMs),
      isRetry: event.isRetry,
      success: event.success,
      rateLimited: event.rateLimited,
      errorStatus: event.errorStatus ?? null,
      tokens: {
        source: event.actualTotalTokens !== null ? 'provider_actual' : 'local_estimate',
        promptActual: event.actualPromptTokens,
        outputActual: event.actualOutputTokens,
        totalActual: event.actualTotalTokens,
        promptEstimated: event.estimatedPromptTokens,
      },
    })
  );
};

export const isQuotaDbReady = (): boolean =>
  activeQuotaStore !== null || mongoose.connection.readyState === 1;
