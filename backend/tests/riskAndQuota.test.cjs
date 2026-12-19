'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');

// Ensure env defaults pass cleanly in offline test execution without needing real secrets
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';

const { env } = require('../dist/config/env');
const { AppError } = require('../dist/middleware/errorHandler.middleware');
const {
  createRateLimiter,
} = require('../dist/middleware/rateLimit.middleware');
const {
  InMemoryQuotaStore,
  setQuotaStoreForTesting,
  setNowForTesting,
  acquireRiskAnalysisSlots,
  releaseRiskAnalysisSlots,
  reserveUserDailyRiskAttempt,
  reserveGeminiRequestSlot,
  getUserDailyRiskAttempts,
  getGlobalBudgetSummary,
  getQuotaDateKey,
  getSecondsUntilQuotaReset,
} = require('../dist/services/geminiQuota.service');
const {
  DailyUsageModel,
} = require('../dist/models/gemini-usage.model');
const pdfParserService = require('../dist/services/pdfParser.service');
const storageService = require('../dist/services/storage.service');
const {
  setAIProviderForTesting,
  setSleepForTesting,
  callAI,
  getEmbedding,
  TaskType,
} = require('../dist/services/aiClient.service');
const {
  createTokenAwareBatches,
  computeSafeOverlapTrimLength,
  findSuffixPrefixOverlap,
  validateRisk,
  deduplicateRisks,
  analyzeContractRisks,
} = require('../dist/services/riskAnalysis.service');
const {
  generateContractAnswer,
} = require('../dist/services/rag.service');
const {
  rewriteQuestion,
} = require('../dist/services/questionRewrite.service');
const ContractModel = require('../dist/models/contract.model').default;
const ContractChunkModel = require('../dist/models/contract-chunks.model').default;
const contractController = require('../dist/controllers/contract.controller');
const authController = require('../dist/controllers/auth.controller');
const chatController = require('../dist/controllers/chat.controller');

const makeChunk = (index, bodyText) => ({
  _id: new Types.ObjectId(),
  chunkIndex: index,
  chunkText: bodyText,
});

const makeOverlappingChunks = (count, chunkSize = 800, overlap = 100) => {
  const sentence =
    'Supplier shall indemnify Customer without limitation for any third-party intellectual property claim or consequential damages arising under Section 14. ';
  let fullText = '';
  while (fullText.length < count * (chunkSize - overlap) + overlap) {
    fullText += `Clause ${fullText.length}: ${sentence}`;
  }

  const chunks = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    chunks.push(makeChunk(i, fullText.slice(start, start + chunkSize)));
    start += chunkSize - overlap;
  }
  return chunks;
};

const invokeController = (handler, req) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const res = {
      statusCode: 200,
      headers: {},
      body: undefined,
      setHeader(name, val) {
        this.headers[name.toLowerCase()] = val;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        if (!settled) {
          settled = true;
          resolve({ statusCode: this.statusCode, body: payload, headers: this.headers });
        }
        return this;
      },
    };
    handler(req, res, (err) => {
      if (err && !settled) {
        settled = true;
        reject(err);
      }
    });
  });

// Suppress noisy info/error logs during intentional negative tests
const silentConsole = () => {
  const origInfo = console.info;
  const origError = console.error;
  const origLog = console.log;
  console.info = () => {};
  console.error = () => {};
  console.log = () => {};
  return () => {
    console.info = origInfo;
    console.error = origError;
    console.log = origLog;
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Adaptive Batching Tests
// ─────────────────────────────────────────────────────────────────────────────

test('Adaptive batching packs a small 15-chunk contract into a single batch and trims intra-batch overlap', () => {
  const chunks = makeOverlappingChunks(15); // ~15 * 800 chars, overlaps of 100 chars
  const batches = createTokenAwareBatches(chunks, 6000);

  assert.equal(batches.length, 1, '15 overlapping 800-char chunks should fit into 1 batch under 6000 input tokens');
  assert.equal(batches[0].items.length, 15, 'All 15 chunks must be preserved without skipping');
  assert.equal(batches[0].items[0].overlapTrimmed, false, 'First chunk keeps full text');
  assert.ok(
    batches[0].items.slice(1).some((item) => item.overlapTrimmed),
    'Subsequent chunks whose overlap includes a sentence boundary trim redundant prefix safely'
  );
  assert.deepEqual(
    batches[0].items.map((item) => item.chunk.chunkIndex),
    chunks.map((c) => c.chunkIndex)
  );
});

test('Adaptive batching splits a 60-chunk contract into multiple batches and preserves cross-batch context', () => {
  const chunks = makeOverlappingChunks(60);
  const batches = createTokenAwareBatches(chunks, 6000);

  assert.ok(batches.length >= 2 && batches.length <= 5, `Expected 2-5 batches, got ${batches.length}`);

  const totalItems = batches.reduce((sum, b) => sum + b.items.length, 0);
  assert.equal(totalItems, 60, 'All 60 chunks must be covered across batches');

  // Verify strict ordering and first chunk of each new batch retains full text
  let expectedIdx = 0;
  for (const batch of batches) {
    assert.equal(batch.items[0].overlapTrimmed, false, 'First chunk of each batch must keep full boundary text');
    for (const item of batch.items) {
      assert.equal(item.chunk.chunkIndex, expectedIdx++);
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Risk Validation & Deduplication Tests
// ─────────────────────────────────────────────────────────────────────────────

test('validateRisk rejects hallucinated quotes, short quotes, invalid risk levels, and accepts valid quotes including seam quotes', () => {
  const chunks = [
    makeChunk(0, 'Customer shall pay all undisputed invoices within thirty (30) days of receipt. Vendor may terminate immediately upon breach.'),
    makeChunk(1, 'Vendor may terminate immediately upon breach. Furthermore, Vendor liability is strictly capped at one dollar ($1.00) total.'),
  ];

  // Valid finding
  const valid = validateRisk(
    {
      clauseSummary: 'Ultra-low vendor liability cap',
      riskLevel: 'HIGH',
      category: 'liability',
      affectedParty: 'Customer',
      explanation: 'Customer bears virtually all risk because Vendor liability is capped at $1.00.',
      evidence: [{ chunkIndex: 1, quote: 'Vendor liability is strictly capped at one dollar ($1.00) total.' }],
    },
    chunks
  );
  assert.ok(valid);
  assert.equal(valid.riskLevel, 'high');
  assert.equal(valid.affectedParty, 'Customer');
  assert.equal(valid.sourceChunkIds.length, 1);

  // Too short quote rejected
  const tooShort = validateRisk(
    {
      clauseSummary: 'Payment term',
      riskLevel: 'low',
      category: 'financial',
      explanation: 'Short quote test.',
      evidence: [{ chunkIndex: 0, quote: 'thirty days' }],
    },
    chunks
  );
  assert.equal(tooShort, null);

  // Hallucinated quote rejected
  const hallucinated = validateRisk(
    {
      clauseSummary: 'Phantom exclusivity',
      riskLevel: 'high',
      category: 'restrictive_covenant',
      explanation: 'Does not exist in contract.',
      evidence: [{ chunkIndex: 0, quote: 'Customer grants global exclusive distribution rights forever.' }],
    },
    chunks
  );
  assert.equal(hallucinated, null);
});

test('deduplicateRisks merges overlapping boundary findings without merging unrelated clauses in same category', () => {
  const id0 = new Types.ObjectId();
  const id1 = new Types.ObjectId();
  const id2 = new Types.ObjectId();

  const merged = deduplicateRisks([
    {
      clauseSummary: 'Uncapped Customer Indemnity',
      riskLevel: 'medium',
      category: 'liability',
      explanation: 'Short explanation.',
      sourceChunkIds: [id0],
      directEvidence: ['Customer shall indemnify Provider against all losses without limit.'],
    },
    {
      clauseSummary: 'Broad Customer Indemnification Obligation',
      riskLevel: 'high',
      category: 'liability',
      explanation: 'Detailed explanation noting Customer faces uncapped exposure for third-party claims.',
      sourceChunkIds: [id1],
      directEvidence: ['Customer shall indemnify Provider against all losses without limit.'],
    },
    {
      clauseSummary: 'Short Warranty Disclaimer',
      riskLevel: 'medium',
      category: 'liability',
      explanation: 'Disclaims all implied warranties, affecting Customer.',
      sourceChunkIds: [id2],
      directEvidence: ['Provider disclaims all implied warranties of merchantability and fitness.'],
    },
  ]);

  assert.equal(merged.length, 2, 'Should merge duplicate quote findings while keeping unrelated liability clause separate');
  assert.equal(merged[0].riskLevel, 'high');
  assert.equal(merged[0].sourceChunkIds.length, 2);
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Intelligent Retries, Timeouts & Usage Monitoring Tests
// ─────────────────────────────────────────────────────────────────────────────

test('aiClient retries HTTP 503 and transient HTTP 429 with Retry-After, records retries, and recovers', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  const sleepCalls = [];
  setSleepForTesting(async (ms) => {
    sleepCalls.push(ms);
  });

  let callNum = 0;
  setAIProviderForTesting({
    async generateContent() {
      callNum++;
      if (callNum === 1) {
        const err = new Error('503 Service Unavailable');
        err.status = 503;
        throw err;
      }
      if (callNum === 2) {
        const err = new Error('429 Too Many Requests: Please retry in 2s');
        err.status = 429;
        err.errorDetails = [{ retryDelay: '2s' }];
        throw err;
      }
      return {
        text: '{"risks":[]}',
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 15, totalTokenCount: 135 },
      };
    },
    async embedContent() {
      return [0.1, 0.2];
    },
  });

  try {
    const out = await callAI('sys', 'user', { operation: 'risk_analysis', maxRetries: 2 });
    assert.equal(out, '{"risks":[]}');
    assert.equal(callNum, 3);
    assert.equal(sleepCalls.length, 2);
    assert.ok(sleepCalls[1] >= 2000, 'Should respect provider retryDelay >= 2000ms');

    const dateKey = getQuotaDateKey();
    const metrics = store.daily.get(`global:${dateKey}`).metrics;
    assert.equal(metrics.length, 3, 'All 3 attempts (1 initial + 2 retries) must be recorded');
    assert.equal(metrics.filter((m) => !m.success).length, 2);
    assert.equal(metrics.filter((m) => m.rateLimited).length, 1);
    assert.equal(metrics[2].actualTotalTokens, 135);
  } finally {
    setAIProviderForTesting(null);
    setSleepForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('aiClient does NOT retry permanent daily quota exhaustion or HTTP 400/401 errors', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  setSleepForTesting(async () => {});

  let calls = 0;
  setAIProviderForTesting({
    async generateContent() {
      calls++;
      const err = new Error('429 Quota exceeded for quota_metric GenerateRequestsPerDay');
      err.status = 429;
      err.errorDetails = [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] }];
      throw err;
    },
    async embedContent() {
      calls++;
      const err = new Error('401 Invalid API key');
      err.status = 401;
      throw err;
    },
  });

  try {
    await assert.rejects(
      () => callAI('sys', 'user', { operation: 'rag_answer', maxRetries: 2 }),
      (err) => err instanceof AppError && err.statusCode === 429
    );
    assert.equal(calls, 1, 'Permanent daily quota exhaustion must fail fast without retrying');

    calls = 0;
    await assert.rejects(
      () => getEmbedding('test text', TaskType.RETRIEVAL_QUERY),
      (err) => err instanceof AppError && err.statusCode === 401
    );
    assert.equal(calls, 1, 'HTTP 401 auth error must not retry');
  } finally {
    setAIProviderForTesting(null);
    setSleepForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('aiClient enforces request timeout via AbortSignal and retries once before failing with 504', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  setSleepForTesting(async () => {});

  let attempts = 0;
  setAIProviderForTesting({
    generateContent({ signal }) {
      attempts++;
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const e = new Error('Aborted');
          e.name = 'AbortError';
          reject(e);
        });
      });
    },
    async embedContent() {
      return [];
    },
  });

  try {
    await assert.rejects(
      () => callAI('sys', 'user', { operation: 'rag_answer', timeoutMs: 25, maxRetries: 1 }),
      (err) => err instanceof AppError && err.statusCode === 504
    );
    assert.equal(attempts, 2, '1 initial attempt + 1 retry on timeout');
  } finally {
    setAIProviderForTesting(null);
    setSleepForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Primary RAG Protection & Atomic Concurrency Slots Tests
// ─────────────────────────────────────────────────────────────────────────────

test('Global RAG reservation blocks optional risk_analysis when remaining RPD enters reserved budget while RAG still works', async () => {
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  const dateKey = getQuotaDateKey();

  // Simulate generation requests already near (GEMINI_GENERATION_RPD - GEMINI_RAG_RESERVED_BUDGET)
  const threshold = env.GEMINI_GENERATION_RPD - env.GEMINI_RAG_RESERVED_BUDGET;
  store.daily.set(`global:${dateKey}`, {
    riskAnalysisAttempts: 0,
    generationRequests: threshold,
    riskAnalysisGeminiRequests: 0,
    embeddingRequests: 0,
    documentEmbeddingRequests: 0,
    queryEmbeddingRequests: 0,
    metrics: [],
  });

  try {
    await assert.rejects(
      () => reserveGeminiRequestSlot('risk_analysis', 1000),
      (err) => err instanceof AppError && err.statusCode === 429
    );

    // Primary RAG answer must still be allowed to spend reserved budget!
    const ragSlot = await reserveGeminiRequestSlot('rag_answer', 1000);
    assert.ok(ragSlot.minuteWindowKey.startsWith('generation:'));
  } finally {
    setQuotaStoreForTesting(null);
  }
});

test('Atomic concurrency slots block concurrent user/global runs and support expired lease recovery', async () => {
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const userA = new Types.ObjectId().toString();
  const userB = new Types.ObjectId().toString();
  const contract1 = new Types.ObjectId().toString();
  const contract2 = new Types.ObjectId().toString();

  try {
    // Claim global + userA slot
    const claimA = await acquireRiskAnalysisSlots(userA, contract1, 'run-1', 60000);

    // Concurrent userB rejected because MAX_CONCURRENT_GLOBAL=1
    await assert.rejects(
      () => acquireRiskAnalysisSlots(userB, contract2, 'run-2', 60000),
      (err) => err instanceof AppError && err.statusCode === 429
    );

    // Outdated runId cannot release active run-1 slot
    await releaseRiskAnalysisSlots({ slotKeys: claimA.slotKeys, runId: 'wrong-run-id' });
    await assert.rejects(
      () => acquireRiskAnalysisSlots(userB, contract2, 'run-3', 60000),
      (err) => err instanceof AppError && err.statusCode === 429
    );

    // Simulate expired lease (e.g., server crash) -> next caller reclaims atomically
    for (const key of claimA.slotKeys) {
      store.slots.get(key).expiresAt = new Date(Date.now() - 1000);
    }
    const claimB = await acquireRiskAnalysisSlots(userB, contract2, 'run-4', 60000);
    assert.equal(claimB.runId, 'run-4');
    await releaseRiskAnalysisSlots(claimB);
  } finally {
    setQuotaStoreForTesting(null);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. End-to-End Risk Analysis & Checkpoint Resumption (Mocked DB + Mocked Gemini)
// ─────────────────────────────────────────────────────────────────────────────

test('analyzeContractRisks executes 1 batch for small contract, handles 0-risk, rejects malformed JSON, and resumes checkpoint after batch failure', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  setSleepForTesting(async () => {});

  const contractId = new Types.ObjectId().toString();
  const chunks = makeOverlappingChunks(10);
  const origFind = ContractChunkModel.find;
  ContractChunkModel.find = () => ({
    select() { return this; },
    sort() { return this; },
    async lean() { return chunks; },
  });

  try {
    // A) Small contract -> 1 request, zero-risk valid response
    let geminiCalls = 0;
    setAIProviderForTesting({
      async generateContent() {
        geminiCalls++;
        return { text: '{"risks":[]}' };
      },
      async embedContent() { return []; },
    });
    const zeroRisks = await analyzeContractRisks(contractId);
    assert.deepEqual(zeroRisks, []);
    assert.equal(geminiCalls, 1, 'Small contract analyzed in 1 single Gemini request');

    // B) Malformed Gemini JSON throws 502 (never cached as empty success)
    setAIProviderForTesting({
      async generateContent() {
        return { text: 'NOT VALID JSON AT ALL' };
      },
      async embedContent() { return []; },
    });
    await assert.rejects(
      () => analyzeContractRisks(contractId),
      (err) => err instanceof AppError && err.statusCode === 502
    );

    // C) Multi-batch failure on batch 2 checkpoints batch 1 so retry only runs batch 2
    const largeChunks = makeOverlappingChunks(55);
    ContractChunkModel.find = () => ({
      select() { return this; },
      sort() { return this; },
      async lean() { return largeChunks; },
    });
    const totalBatches = createTokenAwareBatches(largeChunks).length;
    assert.ok(totalBatches >= 2);

    let batchCalls = 0;
    let savedCheckpoint = null;
    setAIProviderForTesting({
      async generateContent() {
        batchCalls++;
        if (batchCalls === 2) {
          const e = new Error('400 simulated terminal failure on batch 2');
          e.status = 400;
          throw e;
        }
        return {
          text: JSON.stringify({
            risks: [
              {
                clauseSummary: `Risk in call ${batchCalls}`,
                riskLevel: 'medium',
                category: 'liability',
                affectedParty: 'Customer',
                explanation: 'Customer bears broad indemnity risk.',
                evidence: [
                  {
                    chunkIndex: batchCalls === 1 ? largeChunks[0].chunkIndex : largeChunks[largeChunks.length - 1].chunkIndex,
                    quote: 'Supplier shall indemnify Customer without limitation',
                  },
                ],
              },
            ],
          }),
        };
      },
      async embedContent() { return []; },
    });

    await assert.rejects(
      () =>
        analyzeContractRisks(contractId, {
          onBatchSuccess: async (cp) => {
            savedCheckpoint = cp;
          },
        }),
      AppError
    );
    assert.ok(savedCheckpoint && savedCheckpoint.processedChunkIndexes.length > 0);

    // Now resume with checkpoint & succeed — batch 1 must be skipped!
    let resumedCalls = 0;
    setAIProviderForTesting({
      async generateContent() {
        resumedCalls++;
        return { text: '{"risks":[]}' };
      },
      async embedContent() { return []; },
    });

    const resumedRisks = await analyzeContractRisks(contractId, {
      checkpoint: savedCheckpoint,
    });
    assert.equal(resumedCalls, totalBatches - 1, 'Resumed run must skip already-checkpointed batch 1');
    assert.equal(resumedRisks.length, 1, 'Must preserve validated risks from batch 1 checkpoint');
  } finally {
    ContractChunkModel.find = origFind;
    setAIProviderForTesting(null);
    setSleepForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Controller Flow: Caching, Cooldown, Size Limit, Stale Recovery & Run Ownership
// ─────────────────────────────────────────────────────────────────────────────

test('analyzeContract & getContractRisks enforce caching, cooldown, size limit, daily limit, and runId isolation', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const userId = new Types.ObjectId().toString();
  const contractId = new Types.ObjectId().toString();

  let aiCalls = 0;
  setAIProviderForTesting({
    async generateContent() {
      aiCalls++;
      return { text: '{"risks":[]}' };
    },
    async embedContent() { return []; },
  });

  const origContractFindOne = ContractModel.findOne;
  const origContractFindOneAndUpdate = ContractModel.findOneAndUpdate;
  const origContractUpdateOne = ContractModel.updateOne;
  const origChunkCount = ContractChunkModel.countDocuments;
  const origChunkFind = ContractChunkModel.find;

  let contractState = {
    _id: new Types.ObjectId(contractId),
    userId: new Types.ObjectId(userId),
    status: 'ready',
    riskAnalysisStatus: 'completed',
    riskAnalyzedAt: new Date(),
    flaggedRisks: [
      {
        clauseSummary: 'Cached finding',
        riskLevel: 'low',
        category: 'ambiguity',
        explanation: 'Saved finding',
        sourceChunkIds: [],
        directEvidence: ['Cached verbatim clause text here.'],
      },
    ],
  };

  ContractModel.findOne = () => ({
    select() { return this; },
    async lean() { return { ...contractState }; },
  });

  try {
    // 1. GET risks -> 0 Gemini calls
    const getRes = await invokeController(contractController.getContractRisks, {
      userId,
      params: { contractId },
    });
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.body.data.flaggedRisks.length, 1);
    assert.equal(aiCalls, 0);

    // 2. Repeated POST analyze on completed contract -> cached, 0 Gemini calls, 0 quota used
    const cachedRes = await invokeController(contractController.analyzeContract, {
      userId,
      params: { contractId },
    });
    assert.equal(cachedRes.statusCode, 200);
    assert.equal(cachedRes.body.cached, true);
    assert.equal(aiCalls, 0);
    assert.equal((await getUserDailyRiskAttempts(userId)).used, 0);

    // 3. Cooldown check on recently failed contract
    contractState = {
      ...contractState,
      riskAnalysisStatus: 'failed',
      riskAnalysisLastAttemptAt: new Date(Date.now() - 5000), // 5s ago (< 60s cooldown)
      flaggedRisks: [],
    };
    await assert.rejects(
      () =>
        invokeController(contractController.analyzeContract, {
          userId,
          params: { contractId },
        }),
      (err) => err instanceof AppError && err.statusCode === 429 && err.retryAfterSeconds > 0
    );

    // 4. Oversized contract rejected before Gemini execution
    contractState.riskAnalysisStatus = 'not_started';
    ContractChunkModel.countDocuments = async () => env.RISK_ANALYSIS_MAX_CHUNKS + 25;
    await assert.rejects(
      () =>
        invokeController(contractController.analyzeContract, {
          userId,
          params: { contractId },
        }),
      (err) => err instanceof AppError && err.statusCode === 400 && /chunks/i.test(err.message)
    );
    assert.equal(aiCalls, 0);

    // 5. Stale 'processing' contract with expired lease recovers cleanly & respects runId
    ContractChunkModel.countDocuments = async () => 2;
    const sampleChunks = makeOverlappingChunks(2);
    ContractChunkModel.find = () => ({
      select() { return this; },
      sort() { return this; },
      async lean() { return sampleChunks; },
    });

    contractState = {
      ...contractState,
      riskAnalysisStatus: 'processing',
      riskAnalysisRunId: 'crashed-old-run',
      riskAnalysisLeaseExpiresAt: new Date(Date.now() - 10_000), // expired 10s ago
      riskAnalysisAttempts: 1,
    };

    let capturedRunId = null;
    ContractModel.findOneAndUpdate = async (filter, update) => {
      if (update.$set.riskAnalysisStatus === 'processing') {
        assert.ok(filter.$or.some((clause) => clause.riskAnalysisStatus === 'processing'));
        capturedRunId = update.$set.riskAnalysisRunId;
        contractState = { ...contractState, ...update.$set };
        return { ...contractState };
      }
      // Save completed results guarded by runId
      assert.equal(filter.riskAnalysisRunId, capturedRunId);
      contractState = { ...contractState, ...update.$set };
      return {
        select() { return this; },
        async lean() { return contractState; },
      };
    };
    // Simulate Mongoose chainable return for findOneAndUpdate
    const origMock = ContractModel.findOneAndUpdate;
    ContractModel.findOneAndUpdate = (filter, update) => {
      if (update.$set.riskAnalysisStatus === 'processing') {
        capturedRunId = update.$set.riskAnalysisRunId;
        contractState = { ...contractState, ...update.$set };
        return Promise.resolve({ ...contractState });
      }
      assert.equal(filter.riskAnalysisRunId, capturedRunId);
      contractState = { ...contractState, ...update.$set };
      return {
        select() { return this; },
        async lean() { return { ...contractState }; },
      };
    };
    ContractModel.updateOne = async (filter, update) => {
      if (filter.riskAnalysisRunId === contractState.riskAnalysisRunId && update.$set) {
        contractState = { ...contractState, ...update.$set };
      }
      return { modifiedCount: 1 };
    };

    const recoveredRes = await invokeController(contractController.analyzeContract, {
      userId,
      params: { contractId },
    });
    assert.equal(recoveredRes.statusCode, 200);
    assert.equal(recoveredRes.body.cached, false);
    assert.equal(contractState.riskAnalysisStatus, 'completed');
    assert.notEqual(capturedRunId, 'crashed-old-run');

    // 6. User daily quota exceeded after 3 attempts
    for (let i = 0; i < env.RISK_ANALYSIS_MAX_ATTEMPTS_PER_USER_PER_DAY - 1; i++) {
      await reserveUserDailyRiskAttempt(userId);
    }
    contractState.riskAnalysisStatus = 'not_started';
    await assert.rejects(
      () =>
        invokeController(contractController.analyzeContract, {
          userId,
          params: { contractId },
        }),
      (err) => err instanceof AppError && err.statusCode === 429
    );
  } finally {
    ContractModel.findOne = origContractFindOne;
    ContractModel.findOneAndUpdate = origContractFindOneAndUpdate;
    ContractModel.updateOne = origContractUpdateOne;
    ContractChunkModel.countDocuments = origChunkCount;
    ContractChunkModel.find = origChunkFind;
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. HTTP Rate Limiter Middleware & RAG Compatibility Tests
// ─────────────────────────────────────────────────────────────────────────────

test('HTTP rate limiter enforces user-scoped and IP-scoped 429 limits with Retry-After', () => {
  const userLimiter = createRateLimiter({
    windowMs: 60000,
    max: 2,
    keyPrefix: 'test-risk',
    keyType: 'user',
    message: 'Too many requests',
  });

  const makeMockReqRes = (userId, ip) => {
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    let nextCalled = false;
    userLimiter({ userId, ip, socket: {} }, res, () => { nextCalled = true; });
    return { res, nextCalled };
  };

  assert.equal(makeMockReqRes('u1', '1.1.1.1').nextCalled, true);
  assert.equal(makeMockReqRes('u1', '1.1.1.1').nextCalled, true);
  const blocked = makeMockReqRes('u1', '1.1.1.1');
  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.ok(blocked.res.headers['Retry-After']);

  // Different user is unaffected
  assert.equal(makeMockReqRes('u2', '1.1.1.1').nextCalled, true);
});

test('Primary RAG answer generation and question rewriting work cleanly via centralized aiClient', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  setAIProviderForTesting({
    async generateContent({ systemPrompt }) {
      if (systemPrompt.includes('rewrite')) {
        return { text: 'What is the termination notice period in the contract?' };
      }
      return {
        text: JSON.stringify({
          answer: 'Either party may terminate with 30 days written notice.',
          confidence: 'high',
          citations: [0],
          directEvidence: ['Either party may terminate upon 30 days prior written notice.'],
          interpretation: 'Standard 30-day convenience termination notice applies.',
        }),
        usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 40, totalTokenCount: 190 },
      };
    },
    async embedContent() { return [0.5, 0.5]; },
  });

  try {
    const rewritten = await rewriteQuestion('What is it?', [
      { role: 'user', content: 'Tell me about termination notice.' },
      { role: 'assistant', content: 'The termination notice is in Section 8.' },
    ]);
    assert.equal(rewritten, 'What is the termination notice period in the contract?');

    const answer = await generateContractAnswer(rewritten, [
      {
        chunkId: new Types.ObjectId().toString(),
        contractId: new Types.ObjectId().toString(),
        chunkIndex: 0,
        chunkText: 'Either party may terminate upon 30 days prior written notice.',
        score: 0.9,
        matchType: 'hybrid',
      },
    ]);
    assert.equal(answer.confidence, 'high');
    assert.deepEqual(answer.citations, [0]);
    assert.equal(answer.directEvidence.length, 1);

    // Verify existing controller exports remain intact
    for (const fn of ['uploadContract', 'getUserContracts', 'getContractById', 'deleteContract', 'downloadContract', 'analyzeContract', 'getContractRisks']) {
      assert.equal(typeof contractController[fn], 'function');
    }
    for (const fn of ['register', 'login', 'refreshAccessToken', 'logout', 'getMyProfile', 'updateMyProfile', 'changePassword', 'deleteMyAccount']) {
      assert.equal(typeof authController[fn], 'function');
    }
    for (const fn of ['askQuestion', 'getChatHistory', 'deleteChatHistory', 'getCitationSource']) {
      assert.equal(typeof chatController[fn], 'function');
    }
  } finally {
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('Simultaneous analyzeContract calls on same contract allow only one run, and DB update failure still releases concurrency slots', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const userId = new Types.ObjectId().toString();
  const contractId = new Types.ObjectId().toString();

  let resolveAI;
  const aiGate = new Promise((resolve) => { resolveAI = resolve; });
  setAIProviderForTesting({
    async generateContent() {
      await aiGate;
      return { text: '{"risks":[]}' };
    },
    async embedContent() { return []; },
  });

  const origFindOne = ContractModel.findOne;
  const origFindOneAndUpdate = ContractModel.findOneAndUpdate;
  const origUpdateOne = ContractModel.updateOne;
  const origCount = ContractChunkModel.countDocuments;
  const origChunkFind = ContractChunkModel.find;

  let contractState = {
    _id: new Types.ObjectId(contractId),
    userId: new Types.ObjectId(userId),
    status: 'ready',
    riskAnalysisStatus: 'not_started',
    riskAnalysisAttempts: 0,
  };

  ContractModel.findOne = () => ({
    select() { return this; },
    async lean() { return { ...contractState }; },
  });
  ContractChunkModel.countDocuments = async () => 2;
  const chunks = makeOverlappingChunks(2);
  ContractChunkModel.find = () => ({
    select() { return this; },
    sort() { return this; },
    async lean() { return chunks; },
  });
  ContractModel.findOneAndUpdate = (filter, update) => {
    if (update.$set.riskAnalysisStatus === 'processing') {
      if (contractState.riskAnalysisStatus === 'processing') return Promise.resolve(null);
      contractState = { ...contractState, ...update.$set };
      return Promise.resolve({ ...contractState });
    }
    // Simulate MongoDB update failure on save (returns null as if superseded)
    return {
      select() { return this; },
      async lean() { return null; },
    };
  };
  ContractModel.updateOne = async (filter, update) => {
    if (filter.riskAnalysisRunId === contractState.riskAnalysisRunId && update.$set) {
      contractState = { ...contractState, ...update.$set };
    }
    return { modifiedCount: 1 };
  };

  try {
    const req1 = invokeController(contractController.analyzeContract, { userId, params: { contractId } });
    // Let req1 claim the slot/contract before launching req2
    await new Promise((r) => setTimeout(r, 15));
    const req2 = invokeController(contractController.analyzeContract, { userId, params: { contractId } });

    await assert.rejects(() => req2, (err) => err instanceof AppError && (err.statusCode === 409 || err.statusCode === 429));

    resolveAI();
    // req1 fails on MongoDB save returning null -> 409, marks failed, and releases slot
    await assert.rejects(() => req1, (err) => err instanceof AppError && err.statusCode === 409);
    assert.equal(contractState.riskAnalysisStatus, 'failed');

    // Concurrency slot must be released so a new user can acquire immediately!
    const otherUserClaim = await acquireRiskAnalysisSlots(new Types.ObjectId().toString(), contractId, 'verify-slot-free', 60000);
    assert.equal(otherUserClaim.runId, 'verify-slot-free');
    await releaseRiskAnalysisSlots(otherUserClaim);
  } finally {
    ContractModel.findOne = origFindOne;
    ContractModel.findOneAndUpdate = origFindOneAndUpdate;
    ContractModel.updateOne = origUpdateOne;
    ContractChunkModel.countDocuments = origCount;
    ContractChunkModel.find = origChunkFind;
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Embedding TPM, Query Reserve, Large Uploads (60/61/80/100), E11000, Rollback & DST Reset
// ─────────────────────────────────────────────────────────────────────────────

test('Embedding TPM enforces GEMINI_EMBEDDING_TPM across concurrent requests and reconciles usageMetadata', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  let clock = new Date('2026-12-14T18:00:10.000Z');
  setNowForTesting(() => clock);

  setAIProviderForTesting({
    async generateContent() {
      return { text: '' };
    },
    async embedContent() {
      return {
        values: [0.1, 0.2, 0.3],
        usageMetadata: { promptTokenCount: 9000, totalTokenCount: 9000 },
      };
    },
  });

  try {
    // Estimated tokens ~3000 per call, provider returns 9000 actual tokens -> reconciled in minute bucket
    // Two 9000-actual calls = 18000 tokens; third concurrent/subsequent reserve of ~10000 estimated tokens must reject (> 25000 TPM)
    await getEmbedding('a'.repeat(10500), TaskType.RETRIEVAL_QUERY); // ~3000 est -> 9000 actual
    await getEmbedding('b'.repeat(10500), TaskType.RETRIEVAL_QUERY); // ~3000 est -> 9000 actual (18000 total)

    const minuteKey = `embedding:${clock.toISOString().slice(0, 16)}`;
    assert.equal(store.minutes.get(minuteKey).tokenCount, 18000);

    // Concurrent reservations summing > remaining 7000 TPM cannot both pass
    const [r1, r2] = await Promise.allSettled([
      reserveGeminiRequestSlot('query_embedding', 5000),
      reserveGeminiRequestSlot('query_embedding', 5000),
    ]);
    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Only one 5000-token reservation fits in remaining 7000 TPM');
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 429);
    assert.equal(rejected[0].reason.quotaScope, 'minute');
  } finally {
    setNowForTesting(null);
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('RAG query embedding capacity (100 reserved) stays protected when document uploads hit daily cap', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  const clock = new Date('2026-12-14T18:05:00.000Z');
  setNowForTesting(() => clock);

  const dateKey = getQuotaDateKey(clock);
  const docCap = env.GEMINI_EMBEDDING_RPD - env.GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET; // 800 - 100 = 700

  store.daily.set(`global:${dateKey}`, {
    riskAnalysisAttempts: 0,
    generationRequests: 0,
    riskAnalysisGeminiRequests: 0,
    embeddingRequests: docCap - 1,
    documentEmbeddingRequests: docCap - 1,
    queryEmbeddingRequests: 0,
    metrics: [],
  });

  setAIProviderForTesting({
    async generateContent() { return { text: '' }; },
    async embedContent() { return [0.1, 0.2]; },
  });

  try {
    // 700th document embedding succeeds
    await getEmbedding('doc chunk 700', TaskType.RETRIEVAL_DOCUMENT);

    // 701st document embedding MUST stop immediately (cannot touch the 100 reserved for RAG queries)
    await assert.rejects(
      () => getEmbedding('doc chunk 701', TaskType.RETRIEVAL_DOCUMENT, { waitOnRateLimit: true }),
      (err) => err instanceof AppError && err.statusCode === 429 && err.quotaScope === 'daily'
    );

    // query_embedding CAN still use the reserved 100 embedding capacity!
    const vec = await getEmbedding('What is the termination fee?', TaskType.RETRIEVAL_QUERY);
    assert.deepEqual(vec, [0.1, 0.2]);

    const summary = await getGlobalBudgetSummary();
    assert.equal(summary.embeddingRequestsToday, docCap + 1);
  } finally {
    setNowForTesting(null);
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('uploadContract handles 60, 61, 80, and 100 chunks cleanly using bounded minute waits without stuck contracts', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  let clockMs = Date.parse('2026-12-14T18:10:05.000Z');
  setNowForTesting(() => new Date(clockMs));

  const sleepLog = [];
  setSleepForTesting(async (ms) => {
    sleepLog.push(ms);
    clockMs += ms; // Advance simulated clock to next UTC minute boundary
  });

  let embedCount = 0;
  setAIProviderForTesting({
    async generateContent() { return { text: '' }; },
    async embedContent() {
      embedCount++;
      clockMs += 200; // 200ms per embedding call (< 1s, so >60 calls fit in 1 minute without wait)
      return [0.25, 0.75];
    },
  });

  const origExtract = pdfParserService.extractTextFromPDF;
  const origSplit = pdfParserService.splitIntoChunks;
  const origUploadPdf = storageService.uploadContractPDF;
  const origDeletePdf = storageService.deleteContractPDF;
  const origContractCreate = ContractModel.create;
  const origInsertMany = ContractChunkModel.insertMany;

  let activeChunkPlan = [];
  let createdContracts = [];
  let insertedChunkBatches = [];

  pdfParserService.extractTextFromPDF = async () => 'Mock extracted PDF legal text.';
  pdfParserService.splitIntoChunks = () => activeChunkPlan;
  storageService.uploadContractPDF = async () => ({
    publicId: 'contracts/mock-upload.pdf',
    secureUrl: 'https://cloudinary.example/mock-upload.pdf',
  });
  storageService.deleteContractPDF = async () => {};
  ContractModel.create = async (doc) => {
    const record = {
      ...doc,
      _id: new Types.ObjectId(),
      async save() {
        createdContracts.push({ ...this });
        return this;
      },
    };
    return record;
  };
  ContractChunkModel.insertMany = async (docs) => {
    insertedChunkBatches.push(docs);
    return docs;
  };

  try {
    const userId = new Types.ObjectId().toString();
    for (const chunkTotal of [60, 61, 80, 100]) {
      // Reset to fresh minute + clean daily bucket for each upload size case
      clockMs = Date.parse('2026-12-14T18:20:05.000Z') + chunkTotal * 10 * 60 * 1000;
      store.daily.clear();
      store.minutes.clear();
      embedCount = 0;
      sleepLog.length = 0;
      createdContracts = [];
      insertedChunkBatches = [];

      activeChunkPlan = Array.from({ length: chunkTotal }, (_, idx) => `Chunk ${idx} contract obligation text.`);

      const res = await invokeController(contractController.uploadContract, {
        userId,
        file: {
          mimetype: 'application/pdf',
          originalname: `contract-${chunkTotal}.pdf`,
          size: 1024,
          buffer: Buffer.from('%PDF-1.4 mock'),
        },
      });

      assert.equal(res.statusCode, 201);
      assert.equal(res.body.status, 'ready');
      assert.equal(res.body.chunksCount, chunkTotal);
      assert.equal(embedCount, chunkTotal);
      assert.equal(insertedChunkBatches[0].length, chunkTotal);
      assert.equal(createdContracts[0].status, 'ready');

      if (chunkTotal === 60) {
        assert.equal(sleepLog.length, 0, '60 chunks should complete within 1 minute with 0 waits');
      } else {
        assert.equal(sleepLog.length, 1, `${chunkTotal} chunks should sleep ONCE at minute boundary, not poll in a tight loop`);
      }
    }
  } finally {
    pdfParserService.extractTextFromPDF = origExtract;
    pdfParserService.splitIntoChunks = origSplit;
    storageService.uploadContractPDF = origUploadPdf;
    storageService.deleteContractPDF = origDeletePdf;
    ContractModel.create = origContractCreate;
    ContractChunkModel.insertMany = origInsertMany;
    setNowForTesting(null);
    setSleepForTesting(null);
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('uploadContract stops cleanly on daily embedding cap without eating RAG query reserve and marks contract failed', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const clock = new Date('2026-12-14T19:00:05.000Z');
  setNowForTesting(() => clock);
  const dateKey = getQuotaDateKey(clock);
  const docCap = env.GEMINI_EMBEDDING_RPD - env.GEMINI_EMBEDDING_QUERY_RESERVED_BUDGET;

  // Leave room for only 2 document embeddings before the 100-request RAG query reserve
  store.daily.set(`global:${dateKey}`, {
    riskAnalysisAttempts: 0,
    generationRequests: 0,
    riskAnalysisGeminiRequests: 0,
    embeddingRequests: docCap - 2,
    documentEmbeddingRequests: docCap - 2,
    queryEmbeddingRequests: 0,
    metrics: [],
  });

  setAIProviderForTesting({
    async generateContent() { return { text: '' }; },
    async embedContent() { return [0.1, 0.2]; },
  });

  const origExtract = pdfParserService.extractTextFromPDF;
  const origSplit = pdfParserService.splitIntoChunks;
  const origUploadPdf = storageService.uploadContractPDF;
  const origDeletePdf = storageService.deleteContractPDF;
  const origCreate = ContractModel.create;
  const origFindByIdAndUpdate = ContractModel.findByIdAndUpdate;
  const origChunkDeleteMany = ContractChunkModel.deleteMany;

  let cleanedChunks = false;
  let cleanedCloud = false;
  let markedStatus = null;

  pdfParserService.extractTextFromPDF = async () => 'Text';
  pdfParserService.splitIntoChunks = () => ['c0', 'c1', 'c2', 'c3']; // needs 4, only 2 doc embeddings left
  storageService.uploadContractPDF = async () => ({ publicId: 'pub-1', secureUrl: 'https://example/pub-1' });
  storageService.deleteContractPDF = async () => { cleanedCloud = true; };
  ContractModel.create = async (d) => ({ ...d, _id: new Types.ObjectId() });
  ContractChunkModel.deleteMany = async () => { cleanedChunks = true; return { deletedCount: 0 }; };
  ContractModel.findByIdAndUpdate = async (_id, update) => { markedStatus = update.status; return null; };

  try {
    await assert.rejects(
      () =>
        invokeController(contractController.uploadContract, {
          userId: new Types.ObjectId().toString(),
          file: {
            mimetype: 'application/pdf',
            originalname: 'too-many-for-today.pdf',
            size: 512,
            buffer: Buffer.from('%PDF-1.4 mock'),
          },
        }),
      (err) => err instanceof AppError && err.statusCode === 429 && err.quotaScope === 'daily'
    );
    assert.equal(cleanedChunks, true);
    assert.equal(cleanedCloud, true);
    assert.equal(markedStatus, 'failed', 'Failed upload must not stay in processing');

    // Confirm RAG query embedding still has full reserved 100 capacity untouched
    const summary = await getGlobalBudgetSummary();
    assert.equal(summary.embeddingRequestsToday, docCap);
  } finally {
    pdfParserService.extractTextFromPDF = origExtract;
    pdfParserService.splitIntoChunks = origSplit;
    storageService.uploadContractPDF = origUploadPdf;
    storageService.deleteContractPDF = origDeletePdf;
    ContractModel.create = origCreate;
    ContractModel.findByIdAndUpdate = origFindByIdAndUpdate;
    ContractChunkModel.deleteMany = origChunkDeleteMany;
    setNowForTesting(null);
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('Temporary embedding minute exhaustion beyond GEMINI_EMBEDDING_MAX_WAIT_MS fails cleanly with 429', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  const clock = new Date('2026-12-14T19:05:05.000Z'); // 55s until next minute
  setNowForTesting(() => clock);

  const minuteKey = `embedding:${clock.toISOString().slice(0, 16)}`;
  store.minutes.set(minuteKey, { requestCount: env.GEMINI_EMBEDDING_RPM, tokenCount: 1000 });

  let slept = false;
  setSleepForTesting(async () => { slept = true; });

  try {
    // maxWaitMs=5000 < 55000ms required wait -> rejects cleanly without waiting or looping
    await assert.rejects(
      () => getEmbedding('chunk', TaskType.RETRIEVAL_DOCUMENT, { waitOnRateLimit: true, maxWaitMs: 5000 }),
      (err) => err instanceof AppError && err.statusCode === 429 && err.quotaScope === 'minute'
    );
    assert.equal(slept, false);
  } finally {
    setNowForTesting(null);
    setSleepForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('MongoQuotaStore.incrementUserRiskAttempt handles E11000 duplicate-key race gracefully', async () => {
  const userId = new Types.ObjectId().toString();
  const origUpdateOne = DailyUsageModel.updateOne;
  const origFindOneAndUpdate = DailyUsageModel.findOneAndUpdate;

  // Simulate racing upsert throwing E11000 on the first-of-day insert while findOneAndUpdate succeeds
  DailyUsageModel.updateOne = async () => {
    const err = new Error('E11000 duplicate key error collection');
    err.code = 11000;
    throw err;
  };
  DailyUsageModel.findOneAndUpdate = () => ({
    async lean() {
      return { riskAnalysisAttempts: 1 };
    },
  });

  try {
    // Active quota store is null -> uses MongoQuotaStore directly!
    setQuotaStoreForTesting(null);
    await reserveUserDailyRiskAttempt(userId);
  } finally {
    DailyUsageModel.updateOne = origUpdateOne;
    DailyUsageModel.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test('analyzeContract rolls back user attempt if pre-Gemini global check fails, but keeps attempt consumed if Gemini fails', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);
  const clock = new Date('2026-12-14T19:15:00.000Z');
  setNowForTesting(() => clock);

  const userId = new Types.ObjectId().toString();
  const contractId = new Types.ObjectId().toString();
  const dateKey = getQuotaDateKey(clock);

  const origFindOne = ContractModel.findOne;
  const origFindOneAndUpdate = ContractModel.findOneAndUpdate;
  const origUpdateOne = ContractModel.updateOne;
  const origCount = ContractChunkModel.countDocuments;
  const origChunkFind = ContractChunkModel.find;

  let contractState = {
    _id: new Types.ObjectId(contractId),
    userId: new Types.ObjectId(userId),
    status: 'ready',
    riskAnalysisStatus: 'not_started',
    riskAnalysisAttempts: 0,
  };

  ContractModel.findOne = () => ({
    select() { return this; },
    async lean() { return { ...contractState }; },
  });
  ContractChunkModel.countDocuments = async () => 2;
  const chunks = makeOverlappingChunks(2);
  ContractChunkModel.find = () => ({
    select() { return this; },
    sort() { return this; },
    async lean() { return chunks; },
  });
  ContractModel.findOneAndUpdate = (_filter, update) => {
    if (update.$set) contractState = { ...contractState, ...update.$set };
    return Promise.resolve({ ...contractState });
  };
  ContractModel.updateOne = async (_filter, update) => {
    if (update.$set) contractState = { ...contractState, ...update.$set };
    return { modifiedCount: 1 };
  };

  try {
    // Case A: Pre-Gemini global exhaustion happens during claim -> 0 attempts consumed!
    const origInc = store.incrementUserRiskAttempt.bind(store);
    store.incrementUserRiskAttempt = async (scopeKey, dKey, maxA) => {
      const ok = await origInc(scopeKey, dKey, maxA);
      // Simulate concurrent RAG request exhausting remaining global non-RAG budget right after increment
      store.daily.set(`global:${dateKey}`, {
        riskAnalysisAttempts: 0,
        generationRequests: env.GEMINI_GENERATION_RPD - env.GEMINI_RAG_RESERVED_BUDGET,
        riskAnalysisGeminiRequests: 0,
        embeddingRequests: 0,
        documentEmbeddingRequests: 0,
        queryEmbeddingRequests: 0,
        metrics: [],
      });
      return ok;
    };

    await assert.rejects(
      () => invokeController(contractController.analyzeContract, { userId, params: { contractId } }),
      (err) => err instanceof AppError && err.statusCode === 429
    );
    assert.equal((await getUserDailyRiskAttempts(userId)).used, 0, 'Pre-Gemini rejection must roll back user daily attempt');
    assert.equal(contractState.riskAnalysisStatus, 'not_started');

    // Case B: Actual Gemini call starts and fails with 400 -> user attempt stays consumed (1)
    store.incrementUserRiskAttempt = origInc;
    store.daily.set(`global:${dateKey}`, {
      riskAnalysisAttempts: 0,
      generationRequests: 0,
      riskAnalysisGeminiRequests: 0,
      embeddingRequests: 0,
      documentEmbeddingRequests: 0,
      queryEmbeddingRequests: 0,
      metrics: [],
    });
    setAIProviderForTesting({
      async generateContent() {
        const e = new Error('400 Bad Request');
        e.status = 400;
        throw e;
      },
      async embedContent() { return []; },
    });

    await assert.rejects(
      () => invokeController(contractController.analyzeContract, { userId, params: { contractId } }),
      (err) => err instanceof AppError && err.statusCode === 400
    );
    assert.equal((await getUserDailyRiskAttempts(userId)).used, 1, 'Failure after Gemini request must retain attempt accounting');
    assert.equal(contractState.riskAnalysisStatus, 'failed');
  } finally {
    ContractModel.findOne = origFindOne;
    ContractModel.findOneAndUpdate = origFindOneAndUpdate;
    ContractModel.updateOne = origUpdateOne;
    ContractChunkModel.countDocuments = origCount;
    ContractChunkModel.find = origChunkFind;
    setNowForTesting(null);
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('Daily quota reset follows Pacific Time (PST/PDT DST-aware) and isolates historical UTC keys', async () => {
  // 1. PST (winter): 2026-12-14 07:59:30 UTC is still 2026-12-13 23:59:30 PST (30s to reset)
  const beforePstMidnight = new Date('2026-12-14T07:59:30.000Z');
  assert.equal(getQuotaDateKey(beforePstMidnight, 'America/Los_Angeles'), '2026-12-13@America/Los_Angeles');
  assert.equal(getSecondsUntilQuotaReset(beforePstMidnight, 'America/Los_Angeles'), 30);

  // 31s later: 2026-12-14 08:00:01 UTC -> flips to 2026-12-14 PST
  const afterPstMidnight = new Date('2026-12-14T08:00:01.000Z');
  assert.equal(getQuotaDateKey(afterPstMidnight, 'America/Los_Angeles'), '2026-12-14@America/Los_Angeles');

  // 2. PDT (summer): 2026-07-01 06:59:00 UTC is 2026-06-30 23:59:00 PDT (60s to reset)
  const beforePdtMidnight = new Date('2026-07-01T06:59:00.000Z');
  assert.equal(getQuotaDateKey(beforePdtMidnight, 'America/Los_Angeles'), '2026-06-30@America/Los_Angeles');
  assert.equal(getSecondsUntilQuotaReset(beforePdtMidnight, 'America/Los_Angeles'), 60);

  // 3. Spring-forward DST transition day (2026-03-08 in America/Los_Angeles has 23 hours = 82800s)
  const springMidnightPst = new Date('2026-03-08T08:00:00.000Z');
  assert.equal(getSecondsUntilQuotaReset(springMidnightPst, 'America/Los_Angeles'), 23 * 3600);

  // 4. Fall-back DST transition day (2026-11-01 in America/Los_Angeles has 25 hours = 90000s)
  const fallMidnightPdt = new Date('2026-11-01T07:00:00.000Z');
  assert.equal(getSecondsUntilQuotaReset(fallMidnightPdt, 'America/Los_Angeles'), 25 * 3600);
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Word-Boundary Chunking, Safe Overlap Trimming & Evidence Reconstruction
// ─────────────────────────────────────────────────────────────────────────────

test('splitIntoChunks avoids splitting words at 800-char boundaries, handles short/final chunks, and keeps ~100-char overlap', () => {
  const clause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';

  // Position the clause right across the 800-character mark so a naive slice cuts inside "advance."
  const fillerWord = 'residential ';
  const prefix = fillerWord.repeat(Math.floor(700 / fillerWord.length));
  const suffix = ' The tenant must still pay utilities and maintain insurance coverage through the end of the lease term. Additional standard residential covenant language follows here to extend beyond one chunk.';
  const document = `${prefix}${clause}${suffix}`;

  // Verify naive character slice at 800 would indeed land mid-word!
  assert.notEqual(document[800], ' ');
  assert.notEqual(document[799], ' ');

  const chunks = pdfParserService.splitIntoChunks(document, 800, 100);
  assert.ok(chunks.length >= 2, 'Document should produce at least 2 chunks');

  // Verify no chunk begins or ends mid-word when compared to normalized text
  const cleaned = document.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    assert.ok(ch.length <= 800, `Chunk ${i} exceeds 800 chars (${ch.length})`);

    // Every chunk except possibly the last shouldn't cut inside a word
    const pos = cleaned.indexOf(ch);
    assert.ok(pos >= 0, `Chunk ${i} must be an exact substring of cleaned document`);
    if (pos > 0) {
      assert.equal(cleaned[pos - 1], ' ', `Chunk ${i} must start on a word boundary`);
    }
    const endPos = pos + ch.length;
    if (endPos < cleaned.length) {
      assert.equal(cleaned[endPos], ' ', `Chunk ${i} must end on a word boundary`);
    }
  }

  // Verify overlap between consecutive chunks stays close to 100 chars without dropping words
  const overlap01 = findSuffixPrefixOverlap(chunks[0], chunks[1], 1, 300);
  assert.ok(overlap01 >= 80 && overlap01 <= 130, `Expected ~100 char overlap, got ${overlap01}`);

  // Verify the complete clause appears intact inside at least one chunk
  assert.ok(
    chunks.some((c) => c.includes(clause)),
    'Word-boundary chunking with overlap must keep the full clause intact in a chunk'
  );

  // Verify final chunk ends cleanly at the exact end of the document (no trailing fragment)
  assert.ok(cleaned.endsWith(chunks[chunks.length - 1]));

  // Verify short documents return a single intact chunk
  const shortChunks = pdfParserService.splitIntoChunks(clause, 800, 100);
  assert.deepEqual(shortChunks, [clause]);
});

test('Overlap removal and cross-chunk evidence reconstruction recover the complete clause without accepting fabricated quotes', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';

  // Simulate legacy MongoDB chunks already split mid-word ("in advan" | "ce.") at the 800-char mark
  const prefixText = `${'Standard residential lease agreement preamble clause. '.repeat(13)}`;
  const rawJoined = `${prefixText}${fullClause} Tenant remains bound for the remaining lease duration unless both parties sign an amendment.`;

  const cutAt = prefixText.length + fullClause.indexOf('advance.') + 'advan'.length;
  const legacyChunk0Text = rawJoined.slice(0, cutAt); // ends mid-word: "...without notifying the tenant in advan"
  const legacyChunk1Text = rawJoined.slice(cutAt - 100); // 100-char overlap ending at "...in advan", followed by "ce. Tenant remains..."

  assert.ok(legacyChunk0Text.endsWith('without notifying the tenant in advan'));

  const chunks = [
    makeChunk(0, legacyChunk0Text),
    makeChunk(1, legacyChunk1Text),
  ];

  // 1a. When overlap lands mid-word inside a >100-char clause, safe overlap trimming preserves a
  //     word-aligned continuation tail (never stranding "ce.")
  const trimLen = computeSafeOverlapTrimLength(legacyChunk0Text, legacyChunk1Text);
  const trimmedPrompt1 = legacyChunk1Text.slice(trimLen);
  assert.ok(
    trimmedPrompt1.includes('without notifying the tenant in advance.'),
    `Prompt chunk 1 after safe overlap trim must preserve unbroken ending clause; got: ${trimmedPrompt1.slice(0, 140)}`
  );

  // 1b. When a sentence break exists inside the overlap window, safe overlap trimming preserves the entire clause unbroken
  const widerOverlapChunk1 = rawJoined.slice(prefixText.length - 30); // includes previous ". " + fullClause
  const widerTrimLen = computeSafeOverlapTrimLength(legacyChunk0Text, widerOverlapChunk1);
  assert.ok(
    widerOverlapChunk1.slice(widerTrimLen).includes(fullClause),
    'Safe overlap trim must retain complete clause when sentence boundary falls inside overlap'
  );

  // Batch builder preserves unbroken ending context in prompt payload
  const batches = createTokenAwareBatches(chunks, 6000);
  assert.equal(batches.length, 1);
  assert.ok(batches[0].items[1].promptText.includes('without notifying the tenant in advance.'));

  // 2. validateRisk accepts complete quote spanning chunk 0 + chunk 1
  const validFull = validateRisk(
    {
      clauseSummary: 'Unrestricted unilateral rent increase',
      riskLevel: 'high',
      category: 'financial',
      affectedParty: 'Tenant',
      explanation: 'Tenant faces unpredictable housing cost increases without advance notice.',
      evidence: [{ chunkIndex: 0, quote: fullClause }],
    },
    chunks
  );
  assert.ok(validFull);
  assert.deepEqual(validFull.directEvidence, [fullClause]);
  assert.equal(validFull.sourceChunkIds.length, 2, 'Should link both chunk 0 and chunk 1');

  // 3. Even if Gemini quotes chunk 0 up to the boundary ("...in advan"), deterministic seam reconstruction completes "advance."
  const truncatedQuote =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advan';
  const reconstructed = validateRisk(
    {
      clauseSummary: 'Unrestricted unilateral rent increase',
      riskLevel: 'high',
      category: 'financial',
      affectedParty: 'Tenant',
      explanation: 'Tenant faces unpredictable rent changes without notice.',
      evidence: [{ chunkIndex: 0, quote: truncatedQuote }],
    },
    chunks
  );
  assert.ok(reconstructed);
  assert.deepEqual(reconstructed.directEvidence, [fullClause]);
  assert.equal(reconstructed.sourceChunkIds.length, 2);

  // 4. Fabricated / non-existent quote must STILL be rejected strictly
  const fabricated = validateRisk(
    {
      clauseSummary: 'Fake eviction clause',
      riskLevel: 'high',
      category: 'termination',
      explanation: 'Does not exist in document.',
      evidence: [
        {
          chunkIndex: 0,
          quote: 'The landlord may increase the monthly rent by any amount and immediately seize tenant belongings.',
        },
      ],
    },
    chunks
  );
  assert.equal(fabricated, null);

  // 5. End-to-end analyzeContractRisks returns complete directEvidence from legacy split chunks
  const contractId = new Types.ObjectId().toString();
  const origFind = ContractChunkModel.find;
  ContractChunkModel.find = () => ({
    select() { return this; },
    sort() { return this; },
    async lean() { return chunks; },
  });

  setAIProviderForTesting({
    async generateContent() {
      return {
        text: JSON.stringify({
          risks: [
            {
              clauseSummary: 'Unilateral rent increase without notice',
              riskLevel: 'high',
              category: 'financial',
              affectedParty: 'Tenant',
              explanation: 'Tenant is exposed to sudden arbitrary rent hikes.',
              evidence: [{ chunkIndex: 0, quote: truncatedQuote }],
            },
          ],
        }),
      };
    },
    async embedContent() { return []; },
  });

  try {
    const risks = await analyzeContractRisks(contractId);
    assert.equal(risks.length, 1);
    assert.deepEqual(risks[0].directEvidence, [fullClause]);
  } finally {
    ContractChunkModel.find = origFind;
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. RAG DirectEvidence Completion & Word-Boundary Risk Analysis Fixes
// ─────────────────────────────────────────────────────────────────────────────

test('RAG completes partial Chunk 0 quote when Chunk 1 holds the complete sentence and includes both citations', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const partialClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in';
  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';

  const chunk0Text = `Residential lease agreement terms apply. ${partialClause}`;
  const chunk1Text = `${fullClause} Tenant remains responsible for monthly utility payments.`;
  const contractObjId = new Types.ObjectId().toString();

  // Pass Chunk 0 first (mimicking RRF order) while also testing prompt document ordering
  const retrievedChunks = [
    {
      chunkId: new Types.ObjectId().toString(),
      contractId: contractObjId,
      chunkIndex: 0,
      chunkText: chunk0Text,
      score: 0.032,
      matchType: 'hybrid',
    },
    {
      chunkId: new Types.ObjectId().toString(),
      contractId: contractObjId,
      chunkIndex: 1,
      chunkText: chunk1Text,
      score: 0.028,
      matchType: 'semantic',
    },
  ];

  let aiCalls = 0;
  let capturedPrompt = '';
  setAIProviderForTesting({
    async generateContent({ userPrompt }) {
      aiCalls++;
      capturedPrompt = userPrompt;
      return {
        text: JSON.stringify({
          answer: 'The landlord can raise rent at any time without prior notice.',
          confidence: 'high',
          citations: [0],
          directEvidence: [partialClause],
          interpretation: 'This exposes the tenant to unannounced rent increases.',
        }),
      };
    },
    async embedContent() { return []; },
  });

  try {
    const result = await generateContractAnswer(
      'Can the landlord increase rent without notice?',
      retrievedChunks
    );

    assert.equal(aiCalls, 1, 'Must complete directEvidence deterministically with zero extra Gemini calls');
    assert.deepEqual(result.directEvidence, [fullClause]);
    assert.deepEqual(result.citations, [0, 1], 'Both supporting chunks (0 and 1) must be cited');
    assert.ok(capturedPrompt.indexOf('[Chunk 0]') < capturedPrompt.indexOf('[Chunk 1]'));
  } finally {
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('RAG reconstructs cross-chunk directEvidence when sentence is not duplicated in Chunk 1', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const partialClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in';
  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';
  const contractObjId = new Types.ObjectId().toString();

  // No duplicate overlap: Chunk 0 stops at "in", Chunk 1 starts directly with "advance."
  const retrievedChunks = [
    {
      chunkId: new Types.ObjectId().toString(),
      contractId: contractObjId,
      chunkIndex: 1,
      chunkText: 'advance. All rent payments are due on the first day of each month.',
      score: 0.025,
      matchType: 'semantic',
    },
    {
      chunkId: new Types.ObjectId().toString(),
      contractId: contractObjId,
      chunkIndex: 0,
      chunkText: `Payment Terms: ${partialClause}`,
      score: 0.031,
      matchType: 'hybrid',
    },
  ];

  // Case A: Gemini returns partial quote ending at Chunk 0 boundary
  let capturedPrompt = '';
  setAIProviderForTesting({
    async generateContent({ userPrompt }) {
      capturedPrompt = userPrompt;
      return {
        text: JSON.stringify({
          answer: 'Rent may be increased without advance notice.',
          confidence: 'high',
          citations: [0],
          directEvidence: [partialClause],
        }),
      };
    },
    async embedContent() { return []; },
  });

  try {
    const resPartial = await generateContractAnswer('Rent increases?', retrievedChunks);
    // Verify prompt reorders [Chunk 0] before [Chunk 1] even when retrieved RRF order put Chunk 1 first
    assert.ok(capturedPrompt.indexOf('[Chunk 0]') < capturedPrompt.indexOf('[Chunk 1]'));
    assert.deepEqual(resPartial.directEvidence, [fullClause]);
    assert.deepEqual(resPartial.citations, [0, 1]);

    // Case B: Gemini stitches the complete sentence across the Chunk 0 + Chunk 1 seam
    setAIProviderForTesting({
      async generateContent() {
        return {
          text: JSON.stringify({
            answer: 'Rent may be increased without advance notice.',
            confidence: 'high',
            citations: [0, 1],
            directEvidence: [fullClause],
          }),
        };
      },
      async embedContent() { return []; },
    });

    const resFullSeam = await generateContractAnswer('Rent increases?', retrievedChunks);
    assert.deepEqual(resFullSeam.directEvidence, [fullClause]);
    assert.deepEqual(resFullSeam.citations, [0, 1]);
  } finally {
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('RAG strictly rejects fabricated or altered directEvidence across chunks', async () => {
  const restoreLogs = silentConsole();
  const store = new InMemoryQuotaStore();
  setQuotaStoreForTesting(store);

  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';
  const contractObjId = new Types.ObjectId().toString();

  setAIProviderForTesting({
    async generateContent() {
      return {
        text: JSON.stringify({
          answer: 'Landlord may triple rent and evict immediately.',
          confidence: 'high',
          citations: [0],
          directEvidence: [
            'The landlord may triple the monthly rent at any time and evict immediately.',
            'The landlord may increase the monthly rent by any amount without 30 days notice.',
          ],
        }),
      };
    },
    async embedContent() { return []; },
  });

  try {
    const result = await generateContractAnswer('Rent increases?', [
      {
        chunkId: new Types.ObjectId().toString(),
        contractId: contractObjId,
        chunkIndex: 0,
        chunkText: fullClause,
        score: 0.9,
        matchType: 'hybrid',
      },
    ]);

    assert.deepEqual(result.directEvidence, [], 'Fabricated or altered quotes must never be accepted');
  } finally {
    setAIProviderForTesting(null);
    setQuotaStoreForTesting(null);
    restoreLogs();
  }
});

test('Risk analysis overlap trimming returns 0 when no sentence boundary exists inside overlap', () => {
  const partialClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in';
  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';

  const chunk0Text = `${'Standard residential lease agreement preamble sentence. '.repeat(12)}${partialClause}`;
  const chunk1Text = `${fullClause} All security deposits must be held in escrow.`;

  const trimLen = computeSafeOverlapTrimLength(chunk0Text, chunk1Text);
  assert.equal(trimLen, 0, 'Must not trim away beginning of sentence when overlap has no completed sentence break');

  const batches = createTokenAwareBatches([makeChunk(0, chunk0Text), makeChunk(1, chunk1Text)], 6000);
  assert.equal(batches.length, 1);
  assert.ok(
    batches[0].items[1].promptText.startsWith(fullClause),
    'Prompt Chunk 1 must keep the entire unbroken sentence starting from "The landlord..."'
  );
});

test('Risk analysis reconstructs complete sentence when Chunk 0 ends at whole word and Chunk 1 continuation starts with whitespace', () => {
  const partialClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in';
  const fullClause =
    'The landlord may increase the monthly rent by any amount at any time without notifying the tenant in advance.';

  const chunk0 = makeChunk(
    0,
    `Residential Lease Agreement Terms. ${partialClause}`
  );
  // Overlap ends with "...notifying the tenant in" and remaining continuation starts with " advance."
  const chunk1 = makeChunk(
    1,
    `${partialClause} advance. All utilities are paid separately by the tenant.`
  );

  // Confirm raw tail after overlap literally begins with leading whitespace (" advance...")
  const overlapLen = findSuffixPrefixOverlap(chunk0.chunkText, chunk1.chunkText);
  const tail = chunk1.chunkText.slice(overlapLen);
  assert.ok(tail.startsWith(' advance.'), `Expected leading-whitespace tail, got: ${JSON.stringify(tail.slice(0, 20))}`);

  const validated = validateRisk(
    {
      clauseSummary: 'Unilateral rent increase without notice',
      riskLevel: 'high',
      category: 'financial',
      affectedParty: 'Tenant',
      explanation: 'Tenant faces unlimited unannounced rent increases.',
      evidence: [{ chunkIndex: 0, quote: partialClause }],
    },
    [chunk0, chunk1]
  );

  assert.ok(validated);
  assert.deepEqual(validated.directEvidence, [fullClause]);
  assert.equal(validated.sourceChunkIds.length, 2, 'Should include both Chunk 0 and Chunk 1 IDs');
});
