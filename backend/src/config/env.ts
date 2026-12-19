import 'dotenv/config';

const parsePositiveInt = (
  name: string,
  defaultValue: number,
  minValue: number = 1
): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < minValue) {
    throw new Error(
      `Invalid environment variable ${name}="${raw}". Expected an integer >= ${minValue}.`
    );
  }

  return parsed;
};

const parseNonNegativeInt = (name: string, defaultValue: number): number =>
  parsePositiveInt(name, defaultValue, 0);

const parseBoolean = (name: string, defaultValue: boolean): boolean => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }

  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }

  throw new Error(
    `Invalid environment variable ${name}="${raw}". Expected a boolean ("true" or "false").`
  );
};

const parseTrustProxy = (): boolean | number | string => {
  const raw = process.env.TRUST_PROXY;
  if (raw === undefined || raw.trim() === '') {
    return false;
  }

  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;

  const asNumber = Number(raw);
  if (Number.isInteger(asNumber) && asNumber >= 0) {
    return asNumber;
  }

  return raw.trim();
};

const parseCorsOrigins = (): string[] | undefined => {
  const raw = process.env.CORS_ORIGIN;
  if (!raw || !raw.trim()) {
    return undefined;
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : undefined;
};

const parseTimeZone = (name: string, defaultValue: string): string => {
  const raw = process.env[name]?.trim() || defaultValue;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: raw }).format(new Date());
    return raw;
  } catch {
    throw new Error(
      `Invalid environment variable ${name}="${raw}". Expected a valid IANA time zone (e.g. "America/Los_Angeles").`
    );
  }
};

export interface EnvConfig {
  NODE_ENV: string;
  PORT: number;
  TRUST_PROXY: boolean | number | string;
  CORS_ORIGINS: string[] | undefined;

  // Gemini Models & Request Reliability
  GEMINI_GENERATION_MODEL: string;
  GEMINI_EMBEDDING_MODEL: string;
  GEMINI_MAX_RETRIES: number;
  GEMINI_REQUEST_TIMEOUT_MS: number;
  GEMINI_MAX_RETRY_DELAY_MS: number;

  // Application-level Gemini Quota Budgets (configurable per account/model)
  GEMINI_GENERATION_RPM: number;
  GEMINI_GENERATION_TPM: number;
  GEMINI_GENERATION_RPD: number;
  GEMINI_EMBEDDING_RPM: number;
  GEMINI_EMBEDDING_TPM: number;
  GEMINI_EMBEDDING_RPD: number;
  GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET: number;
  GEMINI_EMBEDDING_MAX_WAIT_MS: number;
  GEMINI_EMBEDDING_MAX_MINUTE_WAITS: number;
  GEMINI_QUOTA_RESET_TIMEZONE: string;
  GEMINI_RISK_ANALYSIS_DAILY_BUDGET: number;
  GEMINI_RAG_RESERVED_BUDGET: number;
  GEMINI_RAG_RESERVED_RPM: number;

  // Risk Analysis Feature Limits & Adaptive Batching
  RISK_ANALYSIS_ENABLED: boolean;
  RISK_ANALYSIS_MAX_CHUNKS: number;
  RISK_ANALYSIS_BATCH_MAX_INPUT_TOKENS: number;
  RISK_ANALYSIS_MAX_OUTPUT_TOKENS: number;
  RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY: number;
  RISK_ANALYSIS_RETRY_COOLDOWN_MS: number;
  RISK_ANALYSIS_MAX_CONCURRENT_PER_USER: number;
  RISK_ANALYSIS_MAX_CONCURRENT_GLOBAL: number;
  RISK_ANALYSIS_LEASE_DURATION_MS: number;

  // HTTP Rate Limiting
  RATE_LIMIT_AUTH_WINDOW_MS: number;
  RATE_LIMIT_AUTH_MAX: number;
  RATE_LIMIT_UPLOAD_WINDOW_MS: number;
  RATE_LIMIT_UPLOAD_MAX: number;
  RATE_LIMIT_CHAT_WINDOW_MS: number;
  RATE_LIMIT_CHAT_MAX: number;
  RATE_LIMIT_RISK_WINDOW_MS: number;
  RATE_LIMIT_RISK_MAX: number;
}

export const loadEnvConfig = (): EnvConfig => ({
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parsePositiveInt('PORT', 5000, 1),
  TRUST_PROXY: parseTrustProxy(),
  CORS_ORIGINS: parseCorsOrigins(),

  // Preserve existing working Gemini model IDs unless explicitly overridden
  GEMINI_GENERATION_MODEL:
    process.env.GEMINI_GENERATION_MODEL?.trim() || 'gemini-3.5-flash-lite',
  GEMINI_EMBEDDING_MODEL:
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
  GEMINI_MAX_RETRIES: parseNonNegativeInt('GEMINI_MAX_RETRIES', 2),
  GEMINI_REQUEST_TIMEOUT_MS: parsePositiveInt(
    'GEMINI_REQUEST_TIMEOUT_MS',
    45000,
    1000
  ),
  GEMINI_MAX_RETRY_DELAY_MS: parsePositiveInt(
    'GEMINI_MAX_RETRY_DELAY_MS',
    25000,
    1000
  ),

  // Conservative configurable defaults — adjust to match your Google AI Studio tier
  GEMINI_GENERATION_RPM: parsePositiveInt('GEMINI_GENERATION_RPM', 15, 1),
  GEMINI_GENERATION_TPM: parsePositiveInt('GEMINI_GENERATION_TPM', 120000, 1000),
  GEMINI_GENERATION_RPD: parsePositiveInt('GEMINI_GENERATION_RPD', 250, 1),
  GEMINI_EMBEDDING_RPM: parsePositiveInt('GEMINI_EMBEDDING_RPM', 60, 1),
  GEMINI_EMBEDDING_TPM: parsePositiveInt('GEMINI_EMBEDDING_TPM', 25000, 1000),
  GEMINI_EMBEDDING_RPD: parsePositiveInt('GEMINI_EMBEDDING_RPD', 800, 1),
  GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET: parseNonNegativeInt(
    'GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET',
    100
  ),
  GEMINI_EMBEDDING_MAX_WAIT_MS: parseNonNegativeInt(
    'GEMINI_EMBEDDING_MAX_WAIT_MS',
    65000
  ),
  GEMINI_EMBEDDING_MAX_MINUTE_WAITS: parseNonNegativeInt(
    'GEMINI_EMBEDDING_MAX_MINUTE_WAITS',
    2
  ),
  GEMINI_QUOTA_RESET_TIMEZONE: parseTimeZone(
    'GEMINI_QUOTA_RESET_TIMEZONE',
    'America/Los_Angeles'
  ),
  GEMINI_RISK_ANALYSIS_DAILY_BUDGET: parseNonNegativeInt(
    'GEMINI_RISK_ANALYSIS_DAILY_BUDGET',
    40
  ),
  GEMINI_RAG_RESERVED_BUDGET: parseNonNegativeInt(
    'GEMINI_RAG_RESERVED_BUDGET',
    80
  ),
  GEMINI_RAG_RESERVED_RPM: parseNonNegativeInt('GEMINI_RAG_RESERVED_RPM', 3),

  // Risk analysis feature controls & conservative adaptive batch budgets
  RISK_ANALYSIS_ENABLED: parseBoolean('RISK_ANALYSIS_ENABLED', true),
  RISK_ANALYSIS_MAX_CHUNKS: parsePositiveInt('RISK_ANALYSIS_MAX_CHUNKS', 100, 1),
  RISK_ANALYSIS_BATCH_MAX_INPUT_TOKENS: parsePositiveInt(
    'RISK_ANALYSIS_BATCH_MAX_INPUT_TOKENS',
    6000,
    500
  ),
  RISK_ANALYSIS_MAX_OUTPUT_TOKENS: parsePositiveInt(
    'RISK_ANALYSIS_MAX_OUTPUT_TOKENS',
    2048,
    256
  ),
  RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY: parsePositiveInt(
    'RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY',
    3,
    1
  ),
  RISK_ANALYSIS_RETRY_COOLDOWN_MS: parseNonNegativeInt(
    'RISK_ANALYSIS_RETRY_COOLDOWN_MS',
    60000
  ),
  RISK_ANALYSIS_MAX_CONCURRENT_PER_USER: parsePositiveInt(
    'RISK_ANALYSIS_MAX_CONCURRENT_PER_USER',
    1,
    1
  ),
  RISK_ANALYSIS_MAX_CONCURRENT_GLOBAL: parsePositiveInt(
    'RISK_ANALYSIS_MAX_CONCURRENT_GLOBAL',
    1,
    1
  ),
  RISK_ANALYSIS_LEASE_DURATION_MS: parsePositiveInt(
    'RISK_ANALYSIS_LEASE_DURATION_MS',
    180000,
    10000
  ),

  // HTTP rate limits
  RATE_LIMIT_AUTH_WINDOW_MS: parsePositiveInt(
    'RATE_LIMIT_AUTH_WINDOW_MS',
    900000,
    1000
  ),
  RATE_LIMIT_AUTH_MAX: parsePositiveInt('RATE_LIMIT_AUTH_MAX', 20, 1),
  RATE_LIMIT_UPLOAD_WINDOW_MS: parsePositiveInt(
    'RATE_LIMIT_UPLOAD_WINDOW_MS',
    900000,
    1000
  ),
  RATE_LIMIT_UPLOAD_MAX: parsePositiveInt('RATE_LIMIT_UPLOAD_MAX', 10, 1),
  RATE_LIMIT_CHAT_WINDOW_MS: parsePositiveInt(
    'RATE_LIMIT_CHAT_WINDOW_MS',
    60000,
    1000
  ),
  RATE_LIMIT_CHAT_MAX: parsePositiveInt('RATE_LIMIT_CHAT_MAX', 15, 1),
  RATE_LIMIT_RISK_WINDOW_MS: parsePositiveInt(
    'RATE_LIMIT_RISK_WINDOW_MS',
    60000,
    1000
  ),
  RATE_LIMIT_RISK_MAX: parsePositiveInt('RATE_LIMIT_RISK_MAX', 6, 1),
});

export const env: EnvConfig = loadEnvConfig();
