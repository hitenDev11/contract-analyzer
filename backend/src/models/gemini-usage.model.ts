import mongoose, { Document, Schema, Types } from 'mongoose';

export type AIOperationType =
  | 'document_embedding'
  | 'query_embedding'
  | 'question_rewrite'
  | 'rag_answer'
  | 'risk_analysis';

export interface OperationUsageStats {
  requests: number;
  successes: number;
  failures: number;
  retries: number;
  rateLimitErrors: number;
  promptTokensActual: number;
  outputTokensActual: number;
  totalTokensActual: number;
  promptTokensEstimated: number;
  totalDurationMs: number;
}

export interface DailyUsage extends Document {
  scopeKey: string; // 'global' or 'user:<userId>'
  dateKey: string; // UTC YYYY-MM-DD
  riskAnalysisAttempts: number;
  generationRequests: number;
  riskAnalysisGeminiRequests: number;
  ragAnswerRequests: number;
  questionRewriteRequests: number;
  embeddingRequests: number;
  documentEmbeddingRequests: number;
  queryEmbeddingRequests: number;
  successfulRequests: number;
  failedRequests: number;
  retryCount: number;
  rateLimitErrors: number;
  promptTokensActual: number;
  outputTokensActual: number;
  totalTokensActual: number;
  promptTokensEstimated: number;
  totalDurationMs: number;
  operations: Record<AIOperationType, OperationUsageStats>;
  expireAt: Date;
}

const operationUsageStatsSchema = new Schema<OperationUsageStats>(
  {
    requests: { type: Number, default: 0 },
    successes: { type: Number, default: 0 },
    failures: { type: Number, default: 0 },
    retries: { type: Number, default: 0 },
    rateLimitErrors: { type: Number, default: 0 },
    promptTokensActual: { type: Number, default: 0 },
    outputTokensActual: { type: Number, default: 0 },
    totalTokensActual: { type: Number, default: 0 },
    promptTokensEstimated: { type: Number, default: 0 },
    totalDurationMs: { type: Number, default: 0 },
  },
  { _id: false }
);

const dailyUsageSchema = new Schema<DailyUsage>(
  {
    scopeKey: { type: String, required: true },
    dateKey: { type: String, required: true },
    riskAnalysisAttempts: { type: Number, default: 0 },
    generationRequests: { type: Number, default: 0 },
    riskAnalysisGeminiRequests: { type: Number, default: 0 },
    ragAnswerRequests: { type: Number, default: 0 },
    questionRewriteRequests: { type: Number, default: 0 },
    embeddingRequests: { type: Number, default: 0 },
    documentEmbeddingRequests: { type: Number, default: 0 },
    queryEmbeddingRequests: { type: Number, default: 0 },
    successfulRequests: { type: Number, default: 0 },
    failedRequests: { type: Number, default: 0 },
    retryCount: { type: Number, default: 0 },
    rateLimitErrors: { type: Number, default: 0 },
    promptTokensActual: { type: Number, default: 0 },
    outputTokensActual: { type: Number, default: 0 },
    totalTokensActual: { type: Number, default: 0 },
    promptTokensEstimated: { type: Number, default: 0 },
    totalDurationMs: { type: Number, default: 0 },
    operations: {
      document_embedding: { type: operationUsageStatsSchema, default: () => ({}) },
      query_embedding: { type: operationUsageStatsSchema, default: () => ({}) },
      question_rewrite: { type: operationUsageStatsSchema, default: () => ({}) },
      rag_answer: { type: operationUsageStatsSchema, default: () => ({}) },
      risk_analysis: { type: operationUsageStatsSchema, default: () => ({}) },
    },
    expireAt: {
      type: Date,
      required: true,
      expires: 0,
    },
  },
  {
    timestamps: true,
  }
);

dailyUsageSchema.index({ scopeKey: 1, dateKey: 1 }, { unique: true });

export const DailyUsageModel = mongoose.model<DailyUsage>(
  'DailyUsage',
  dailyUsageSchema,
  'daily_api_usages'
);

export interface MinuteQuotaWindow extends Document {
  windowKey: string; // e.g. 'generation:2026-12-02T12:45'
  requestCount: number;
  tokenCount: number;
  expireAt: Date;
}

const minuteQuotaWindowSchema = new Schema<MinuteQuotaWindow>(
  {
    windowKey: { type: String, required: true, unique: true },
    requestCount: { type: Number, default: 0 },
    tokenCount: { type: Number, default: 0 },
    expireAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: false }
);

export const MinuteQuotaWindowModel = mongoose.model<MinuteQuotaWindow>(
  'MinuteQuotaWindow',
  minuteQuotaWindowSchema,
  'gemini_minute_windows'
);

export interface RiskAnalysisSlot extends Document {
  slotKey: string; // e.g. 'global:0' or 'user:<userId>:0'
  runId: string | null;
  contractId: Types.ObjectId | null;
  userId: Types.ObjectId | null;
  expiresAt: Date;
}

const riskAnalysisSlotSchema = new Schema<RiskAnalysisSlot>(
  {
    slotKey: { type: String, required: true, unique: true },
    runId: { type: String, default: null },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

export const RiskAnalysisSlotModel = mongoose.model<RiskAnalysisSlot>(
  'RiskAnalysisSlot',
  riskAnalysisSlotSchema,
  'risk_analysis_slots'
);
