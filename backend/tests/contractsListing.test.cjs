'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');

const ContractModel = require('../dist/models/contract.model').default;
const {
  buildContractListItem,
  getDashboardSummary,
  getUserContracts,
} = require('../dist/controllers/contract.controller');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function invokeHandler(handler, req, res) {
  return new Promise((resolve, reject) => {
    Promise.resolve(
      handler(req, res, (err) => {
        if (err) reject(err);
        else resolve();
      })
    )
      .then(resolve)
      .catch(reject);
  });
}

test('buildContractListItem returns completed riskAnalysisStatus and accurate high/medium/low counts', () => {
  const id = new Types.ObjectId();
  const item = buildContractListItem({
    _id: id,
    fileName: 'MSA.pdf',
    status: 'ready',
    createdAt: '2026-12-20T00:00:00.000Z',
    riskAnalysisStatus: 'completed',
    flaggedRisks: [
      { riskLevel: 'high' },
      { riskLevel: 'high' },
      { riskLevel: 'high' },
      { riskLevel: 'medium' },
      { riskLevel: 'medium' },
      { riskLevel: 'low' },
      { riskLevel: 'unexpected_value' },
    ],
  });

  assert.deepEqual(item, {
    _id: id,
    fileName: 'MSA.pdf',
    status: 'ready',
    createdAt: '2026-12-20T00:00:00.000Z',
    riskAnalysisStatus: 'completed',
    riskSummary: { high: 3, medium: 2, low: 1 },
  });
});

test('buildContractListItem returns not_started and zero counts when risk analysis has not run', () => {
  const id = new Types.ObjectId();
  const item = buildContractListItem({
    _id: id,
    fileName: 'NDA.pdf',
    status: 'ready',
    createdAt: '2026-12-21T00:00:00.000Z',
    riskAnalysisStatus: 'not_started',
    flaggedRisks: [],
  });

  assert.equal(item.riskAnalysisStatus, 'not_started');
  assert.deepEqual(item.riskSummary, { high: 0, medium: 0, low: 0 });
});

test('buildContractListItem does not confuse empty flaggedRisks on failed/processing with completed', () => {
  const failedItem = buildContractListItem({
    _id: new Types.ObjectId(),
    fileName: 'Failed.pdf',
    status: 'ready',
    riskAnalysisStatus: 'failed',
    flaggedRisks: [{ riskLevel: 'high' }],
  });

  assert.equal(failedItem.riskAnalysisStatus, 'failed');
  assert.deepEqual(failedItem.riskSummary, { high: 0, medium: 0, low: 0 });

  const completedEmpty = buildContractListItem({
    _id: new Types.ObjectId(),
    fileName: 'Clean.pdf',
    status: 'ready',
    riskAnalysisStatus: 'completed',
    flaggedRisks: [],
  });

  assert.equal(completedEmpty.riskAnalysisStatus, 'completed');
  assert.deepEqual(completedEmpty.riskSummary, { high: 0, medium: 0, low: 0 });
});

test('getUserContracts enforces user ownership, status filtering, risk-level filtering, sorting, and pagination', async () => {
  const origFind = ContractModel.find;
  const origCountDocuments = ContractModel.countDocuments;

  const captured = [];
  const userId = new Types.ObjectId().toString();
  const mockDocs = [
    {
      _id: new Types.ObjectId(),
      fileName: 'Enterprise_MSA.pdf',
      status: 'ready',
      createdAt: new Date('2026-12-22T10:00:00.000Z'),
      riskAnalysisStatus: 'completed',
      flaggedRisks: [{ riskLevel: 'high' }, { riskLevel: 'medium' }],
    },
  ];

  ContractModel.find = (filter) => {
    const queryState = { filter };
    captured.push(queryState);
    return {
      select(fields) {
        queryState.select = fields;
        return this;
      },
      sort(sortSpec) {
        queryState.sort = sortSpec;
        return this;
      },
      skip(skipVal) {
        queryState.skip = skipVal;
        return this;
      },
      limit(limitVal) {
        queryState.limit = limitVal;
        return this;
      },
      lean: async () => mockDocs,
    };
  };

  ContractModel.countDocuments = async (filter) => {
    captured.push({ countFilter: filter });
    return 12;
  };

  try {
    const req = {
      userId,
      query: {
        page: '2',
        limit: '5',
        status: 'ready',
        riskLevel: 'high',
        sort: 'oldest',
        search: 'Enterprise',
      },
    };
    const res = createMockRes();

    await invokeHandler(getUserContracts, req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.contracts.length, 1);
    assert.equal(res.body.contracts[0].riskAnalysisStatus, 'completed');
    assert.deepEqual(res.body.contracts[0].riskSummary, {
      high: 1,
      medium: 1,
      low: 0,
    });
    assert.equal('flaggedRisks' in res.body.contracts[0], false);
    assert.deepEqual(res.body.pagination, {
      currentPage: 2,
      limit: 5,
      totalContracts: 12,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    const findCall = captured[0];
    assert.equal(findCall.filter.userId.toString(), userId);
    assert.equal(findCall.filter.status, 'ready');
    assert.equal(findCall.filter.riskAnalysisStatus, 'completed');
    assert.equal(findCall.filter['flaggedRisks.riskLevel'], 'high');
    assert.deepEqual(findCall.sort, { createdAt: 1, _id: 1 });
    assert.equal(findCall.skip, 5);
    assert.equal(findCall.limit, 5);
  } finally {
    ContractModel.find = origFind;
    ContractModel.countDocuments = origCountDocuments;
  }
});

test('getUserContracts treats riskLevel=all as unfiltered by risk level and rejects invalid riskLevel', async () => {
  const origFind = ContractModel.find;
  const origCountDocuments = ContractModel.countDocuments;
  const userId = new Types.ObjectId().toString();
  let lastFilter = null;

  ContractModel.find = (filter) => {
    lastFilter = filter;
    return {
      select() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [],
    };
  };
  ContractModel.countDocuments = async () => 0;

  try {
    const res = createMockRes();
    await invokeHandler(
      getUserContracts,
      { userId, query: { riskLevel: 'all' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal('riskAnalysisStatus' in lastFilter, false);
    assert.equal('flaggedRisks.riskLevel' in lastFilter, false);

    await assert.rejects(
      () =>
        invokeHandler(
          getUserContracts,
          { userId, query: { riskLevel: 'critical' } },
          createMockRes()
        ),
      (err) => err.statusCode === 400
    );

    await assert.rejects(
      () =>
        invokeHandler(
          getUserContracts,
          { userId: 'invalid-id', query: {} },
          createMockRes()
        ),
      (err) => err.statusCode === 401
    );
  } finally {
    ContractModel.find = origFind;
    ContractModel.countDocuments = origCountDocuments;
  }
});

test('getDashboardSummary aggregates counts for the authenticated user and defaults to zeros when empty', async () => {
  const origAggregate = ContractModel.aggregate;
  const userId = new Types.ObjectId().toString();
  let capturedPipeline = null;

  ContractModel.aggregate = async (pipeline) => {
    capturedPipeline = pipeline;
    return [
      {
        _id: null,
        totalContracts: 8,
        readyContracts: 6,
        processingContracts: 1,
        totalHighRiskClauses: 11,
      },
    ];
  };

  try {
    const res = createMockRes();
    await invokeHandler(getDashboardSummary, { userId }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
      success: true,
      summary: {
        totalContracts: 8,
        readyContracts: 6,
        processingContracts: 1,
        totalHighRiskClauses: 11,
      },
    });
    assert.equal(capturedPipeline[0].$match.userId.toString(), userId);

    ContractModel.aggregate = async () => [];
    const emptyRes = createMockRes();
    await invokeHandler(getDashboardSummary, { userId }, emptyRes);

    assert.equal(emptyRes.statusCode, 200);
    assert.deepEqual(emptyRes.body, {
      success: true,
      summary: {
        totalContracts: 0,
        readyContracts: 0,
        processingContracts: 0,
        totalHighRiskClauses: 0,
      },
    });
  } finally {
    ContractModel.aggregate = origAggregate;
  }
});
