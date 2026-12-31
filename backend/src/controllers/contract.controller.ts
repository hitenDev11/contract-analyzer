import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import fs from 'fs';
import ContractModel, {
  RiskAnalysisCheckpoint,
  RiskAnalysisStatus,
  RiskLevel,
} from '../models/contract.model';
import ContractChunkModel from '../models/contract-chunks.model';
import { extractTextFromPDF, splitIntoChunks } from '../services/pdfParser.service';
import { getEmbedding, TaskType } from '../services/aiClient.service';
import { uploadContractPDF, deleteContractPDF, getSignedContractPDFUrl } from '../services/storage.service';
import { AppError } from '../middleware/errorHandler.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { MAX_FILE_SIZE } from '../middleware/upload.middleware';
import mongoose, { Types } from 'mongoose';
import PendingFileDeletionModel from '../models/pending-file-deletion.model';
import ChatMessageModel from '../models/chat-message.model';
import { analyzeContractRisks } from '../services/riskAnalysis.service';
import { env } from '../config/env';
import {
  acquireRiskAnalysisSlots,
  assertRiskAnalysisBudgetAvailable,
  getUserDailyRiskAttempts,
  releaseRiskAnalysisSlots,
  renewRiskAnalysisSlots,
  reserveUserDailyRiskAttempt,
  rollbackUserDailyRiskAttempt,
  RiskSlotClaim,
} from '../services/geminiQuota.service';




const getFileBuffer = async (file: Express.Multer.File): Promise<Buffer> => {
  if (file.buffer && Buffer.isBuffer(file.buffer)) {
    return file.buffer;
  }

  if (file.path && fs.existsSync(file.path)) {
    return await fs.promises.readFile(file.path);
  }

  throw new AppError('Unable to read uploaded file data from storage.', 400);
};

const cleanTempDiskFile = async (filePath?: string): Promise<void> => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  } catch (err: any) {
    console.error(`Failed to remove temporary disk file at "${filePath}":`, err?.message || err);
  }
};

export const uploadContract = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  // 1. Validate file presence
  if (!req.file) {
    throw new AppError('No file uploaded. Please upload a PDF contract file.', 400);
  }

  const file = req.file;

  // 2. Validate file type (MIME-type and extension checks)
  const isPdfMime = file.mimetype.toLowerCase() === 'application/pdf';
  const hasPdfExtension = file.originalname.toLowerCase().endsWith('.pdf');

  if (!isPdfMime || !hasPdfExtension) {
    await cleanTempDiskFile(file.path);
    throw new AppError('Invalid file format. Only PDF documents are supported.', 400);
  }

  // Enforce maximum file size using imported MAX_FILE_SIZE
  if (file.size > MAX_FILE_SIZE) {
    await cleanTempDiskFile(file.path);
    throw new AppError(
      `File size exceeds the limit of ${MAX_FILE_SIZE / (1024 * 1024)}MB.`,
      400
    );
  }

  // 3. Validate authenticated user
  const userId = req.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    await cleanTempDiskFile(file.path);
    throw new AppError('Unauthorized: A valid authenticated user ID is required.', 401);
  }

  // 4. Retrieve buffer
  const fileBuffer = await getFileBuffer(file);
  if (fileBuffer.length === 0) {
    await cleanTempDiskFile(file.path);
    throw new AppError('The uploaded PDF file is empty.', 400);
  }

  if (fileBuffer.length > MAX_FILE_SIZE) {
    await cleanTempDiskFile(file.path);
    throw new AppError(
      `File size exceeds the limit of ${MAX_FILE_SIZE / (1024 * 1024)}MB.`,
      400
    );
  }

  // 5. Extract text from PDF (serves as additional validity check of PDF structure)
  let extractedText: string;
  try {
    extractedText = await extractTextFromPDF(fileBuffer);
  } catch (extractionError: any) {
    await cleanTempDiskFile(file.path);
    throw new AppError(
      extractionError.message || 'PDF text extraction failed. File may be corrupted or unreadable.',
      400
    );
  }

  // 6. Split extracted text into chunks
  const textChunks = splitIntoChunks(extractedText);
  if (!textChunks || textChunks.length === 0) {
    await cleanTempDiskFile(file.path);
    throw new AppError('No extractable text chunks could be generated from the PDF.', 400);
  }

  // 7. Upload to Cloudinary (Protected/Authenticated storage)
  // Streams buffer directly from memory to Cloudinary without permanent local disk storage
  let uploadedPublicId: string | undefined;
  let fileURL: string;
  try {
    const uploadResult = await uploadContractPDF(fileBuffer, file.originalname);
    uploadedPublicId = uploadResult.publicId;
    fileURL = uploadResult.secureUrl;
  } catch (cloudUploadError: any) {
    await cleanTempDiskFile(file.path);
    throw cloudUploadError;
  } finally {
    // If a temporary disk file was created by an external Multer diskStorage, clean it up now
    await cleanTempDiskFile(file.path);
  }

  // 8. Create initial Contract record with 'processing' status
  let contract;
  try {
    contract = await ContractModel.create({
      userId: new Types.ObjectId(userId),
      fileName: file.originalname,
      originalFileURL: fileURL,
      cloudinaryPublicId: uploadedPublicId,
      status: 'processing',
      flaggedRisks: [],
    });
  } catch (dbError: any) {
    // Clean up uploaded cloud asset if database record creation fails
    if (uploadedPublicId) {
      await deleteContractPDF(uploadedPublicId);
    }
    throw new AppError(
      `Failed to initialize contract in database: ${dbError?.message || 'Database error'}`,
      500
    );
  }

  // 9. Generate embeddings and persist chunks with robust error cleanup
  try {
    const chunkDocs: Array<{
      contractId: Types.ObjectId;
      chunkText: string;
      chunkIndex: number;
      embedding: number[];
    }> = [];

    // Generate embeddings sequentially using RETRIEVAL_DOCUMENT task type
    // Enable bounded minute-window wait so valid large uploads (>60 chunks) do not fail mid-upload
    for (let i = 0; i < textChunks.length; i++) {
      const chunkText = textChunks[i];
      const embedding = await getEmbedding(chunkText, TaskType.RETRIEVAL_DOCUMENT, {
        waitOnRateLimit: true,
      });

      chunkDocs.push({
        contractId: contract._id as Types.ObjectId,
        chunkText,
        chunkIndex: i,
        embedding,
      });
    }

    // Persist all chunk documents
    await ContractChunkModel.insertMany(chunkDocs);

    // Update contract status to 'ready'
    contract.status = 'ready';
    await contract.save();

    // 10. Send success response
    res.status(201).json({
      success: true,
      message: 'Contract uploaded and processed successfully.',
      contractId: contract._id,
      fileName: contract.fileName,
      status: contract.status,
      chunksCount: chunkDocs.length,
    });
  } catch (processingError: any) {
    // Robust Failure Handling: Attempt cleanup steps independently
    // Step A: Delete any partially inserted chunks for this contract
    try {
      await ContractChunkModel.deleteMany({ contractId: contract._id });
    } catch (cleanupErr: any) {
      console.error('Failed to clean up contract chunks after processing error:', cleanupErr?.message || cleanupErr);
    }

    // Step B: Update contract status to 'failed'
    try {
      await ContractModel.findByIdAndUpdate(contract._id, { status: 'failed' });
    } catch (statusErr: any) {
      console.error('Failed to update contract status to failed:', statusErr?.message || statusErr);
    }

    // Step C: Remove the uploaded cloud asset
    if (uploadedPublicId) {
      await deleteContractPDF(uploadedPublicId);
    }

    // Step D: Preserve and re-throw the original processing error without swallowing it
    if (processingError instanceof AppError) {
      throw processingError;
    }
    throw new AppError(
      `Contract processing failed: ${processingError.message || 'Unknown processing error'}`,
      500
    );
  }
});

export const getDashboardSummary = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.userId;

    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new AppError(
        'Unauthorized: A valid authenticated user ID is required.',
        401
      );
    }

    const [aggregated] = await ContractModel.aggregate<{
      totalContracts: number;
      readyContracts: number;
      processingContracts: number;
      totalHighRiskClauses: number;
    }>([
      {
        $match: {
          userId: new Types.ObjectId(userId),
        },
      },
      {
        $project: {
          status: 1,
          highRiskCount: {
            $cond: [
              {
                $or: [
                  { $eq: ['$riskAnalysisStatus', 'completed'] },
                  {
                    $and: [
                      {
                        $eq: [
                          { $ifNull: ['$riskAnalysisStatus', null] },
                          null,
                        ],
                      },
                      {
                        $ne: [{ $ifNull: ['$riskAnalyzedAt', null] }, null],
                      },
                    ],
                  },
                ],
              },
              {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$flaggedRisks', []] },
                    as: 'risk',
                    cond: { $eq: ['$$risk.riskLevel', 'high'] },
                  },
                },
              },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalContracts: { $sum: 1 },
          readyContracts: {
            $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] },
          },
          processingContracts: {
            $sum: { $cond: [{ $eq: ['$status', 'processing'] }, 1, 0] },
          },
          totalHighRiskClauses: { $sum: '$highRiskCount' },
        },
      },
    ]);

    res.status(200).json({
      success: true,
      summary: {
        totalContracts: aggregated?.totalContracts ?? 0,
        readyContracts: aggregated?.readyContracts ?? 0,
        processingContracts: aggregated?.processingContracts ?? 0,
        totalHighRiskClauses: aggregated?.totalHighRiskClauses ?? 0,
      },
    });
  }
);

export interface ContractRiskSummary {
  high: number;
  medium: number;
  low: number;
}

interface ContractListDoc {
  _id: Types.ObjectId | string;
  fileName: string;
  status: 'processing' | 'ready' | 'failed';
  createdAt?: Date | string;
  riskAnalysisStatus?: RiskAnalysisStatus | null;
  riskAnalyzedAt?: Date | string | null;
  flaggedRisks?: Array<{ riskLevel?: RiskLevel | string }>;
}

const VALID_RISK_ANALYSIS_STATUSES: ReadonlySet<RiskAnalysisStatus> = new Set([
  'not_started',
  'processing',
  'completed',
  'failed',
]);

export function buildContractListItem(doc: ContractListDoc) {
  const riskAnalysisStatus: RiskAnalysisStatus =
    doc.riskAnalysisStatus && VALID_RISK_ANALYSIS_STATUSES.has(doc.riskAnalysisStatus)
      ? doc.riskAnalysisStatus
      : doc.riskAnalyzedAt
        ? 'completed'
        : 'not_started';

  const riskSummary: ContractRiskSummary = {
    high: 0,
    medium: 0,
    low: 0,
  };

  if (riskAnalysisStatus === 'completed' && Array.isArray(doc.flaggedRisks)) {
    for (const risk of doc.flaggedRisks) {
      if (risk?.riskLevel === 'high') {
        riskSummary.high += 1;
      } else if (risk?.riskLevel === 'medium') {
        riskSummary.medium += 1;
      } else if (risk?.riskLevel === 'low') {
        riskSummary.low += 1;
      }
    }
  }

  return {
    _id: doc._id,
    fileName: doc.fileName,
    status: doc.status,
    createdAt: doc.createdAt,
    riskAnalysisStatus,
    riskSummary,
  };
}

export const getUserContracts = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {

    // 1. Validate authenticated user
    const userId = req.userId;

    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new AppError(
        'Unauthorized: A valid authenticated user ID is required.',
        401
      );
    }

    // 2. Extract query parameters
    const {
      page = '1',
      limit = '10',
      search = '',
      status,
      riskLevel,
      sort = 'newest',
    } = req.query;

    // 3. Validate pagination parameters
    if (
      typeof page !== 'string' ||
      typeof limit !== 'string' ||
      !/^\d+$/.test(page) ||
      !/^\d+$/.test(limit)
    ) {
      throw new AppError('Invalid pagination parameters.', 400);
    }

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !Number.isSafeInteger(pageNumber) ||
      !Number.isSafeInteger(limitNumber) ||
      pageNumber < 1 ||
      limitNumber < 1 ||
      limitNumber > 50
    ) {
      throw new AppError('Invalid page or limit value.', 400);
    }

    const skip = (pageNumber - 1) * limitNumber;

    if (!Number.isSafeInteger(skip)) {
      throw new AppError('Page number is too large.', 400);
    }

    // 4. Build the database filter
    const filter: {
      userId: Types.ObjectId;
      fileName?: { $regex: string; $options: string };
      status?: 'processing' | 'ready' | 'failed';
      riskAnalysisStatus?: RiskAnalysisStatus;
      'flaggedRisks.riskLevel'?: RiskLevel;
    } = {
      userId: new Types.ObjectId(userId),
    };

    // 5. Apply filename search
    if (typeof search !== 'string' || search.length > 100) {
      throw new AppError('Invalid search value.', 400);
    }

    if (search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      filter.fileName = {
        $regex: escapedSearch,
        $options: 'i',
      };
    }

    // 6. Apply status filter
    if (status !== undefined) {
      if (
        status !== 'processing' &&
        status !== 'ready' &&
        status !== 'failed'
      ) {
        throw new AppError('Invalid contract status.', 400);
      }

      filter.status = status;
    }

    // 7. Apply risk-level filter
    if (riskLevel !== undefined) {
      if (
        riskLevel !== 'all' &&
        riskLevel !== 'high' &&
        riskLevel !== 'medium' &&
        riskLevel !== 'low'
      ) {
        throw new AppError('Invalid risk level filter.', 400);
      }

      if (riskLevel !== 'all') {
        filter.riskAnalysisStatus = 'completed';
        filter['flaggedRisks.riskLevel'] = riskLevel;
      }
    }

    // 8. Validate sorting
    if (sort !== 'newest' && sort !== 'oldest') {
      throw new AppError('Invalid sort value.', 400);
    }

    const sortOrder = sort === 'oldest' ? 1 : -1;

    // 9. Fetch contracts and total count
    const [rawContracts, totalContracts] = await Promise.all([
      ContractModel.find(filter)
        .select('_id fileName status createdAt riskAnalysisStatus riskAnalyzedAt flaggedRisks.riskLevel')
        .sort({
          createdAt: sortOrder,
          _id: sortOrder,
        })
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      ContractModel.countDocuments(filter),
    ]);

    const contracts = rawContracts.map((doc) =>
      buildContractListItem(doc as unknown as ContractListDoc)
    );

    // 10. Calculate pagination metadata
    const totalPages = Math.ceil(
      totalContracts / limitNumber
    );

    // 11. Send response
    res.status(200).json({
      success: true,
      contracts,
      pagination: {
        currentPage: pageNumber,
        limit: limitNumber,
        totalContracts,
        totalPages,
        hasNextPage: pageNumber < totalPages,
        hasPreviousPage: pageNumber > 1,
      },
    });
  }
);

export const getContractById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  // 1. Validate authenticated user ID
  const userId = req.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError('Unauthorized: A valid authenticated user ID is required.', 401);
  }

  // 2. Validate contract ID from request params
  const { contractId } = req.params;
  if (!contractId || typeof contractId !== 'string' || !Types.ObjectId.isValid(contractId)) {
    throw new AppError('Invalid contract ID format.', 400);
  }

  // 3. Find contract scoped strictly to authenticated user's ID
  const contract = await ContractModel.findOne({
    _id: new Types.ObjectId(contractId),
    userId: new Types.ObjectId(userId),
  })
    .select('_id fileName status flaggedRisks createdAt updatedAt')
    .lean();

  // 4. Handle contract not found
  if (!contract) {
    throw new AppError('Contract not found.', 404);
  }

  // 5. Send success response
  res.status(200).json({
    success: true,
    contract,
  });
});

export const deleteContract = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Step 1: Validate authenticated user
    const userId = req.userId;

    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new AppError(
        'Unauthorized: A valid authenticated user ID is required.',
        401
      );
    }

    // Step 2: Validate contract ID
    const { contractId } = req.params;

    if (
      !contractId ||
      typeof contractId !== 'string' ||
      !Types.ObjectId.isValid(contractId)
    ) {
      throw new AppError('Invalid contract ID format.', 400);
    }

    const userObjectId = new Types.ObjectId(userId);
    const contractObjectId = new Types.ObjectId(contractId);

    // Step 3: Start MongoDB transaction
    await mongoose.connection.transaction(async (session) => {
      // Step 4: Find contract belonging to the authenticated user
      const contract = await ContractModel.findOne({
        _id: contractObjectId,
        userId: userObjectId,
      }).session(session);

      if (!contract) {
        throw new AppError('Contract not found.', 404);
      }

      // Step 5: Queue Cloudinary PDF deletion
      if (contract.cloudinaryPublicId) {
        await PendingFileDeletionModel.updateOne(
          { publicId: contract.cloudinaryPublicId },
          {
            $setOnInsert: {
              publicId: contract.cloudinaryPublicId,
              attempts: 0,
              nextRetryAt: new Date(),
            },
          },
          { upsert: true, session }
        );
      }

      // Step 6: Delete associated chat messages
      await ChatMessageModel.deleteMany(
        { contractId: contract._id },
        { session }
      );

      // Step 7: Delete associated contract chunks
      await ContractChunkModel.deleteMany(
        { contractId: contract._id },
        { session }
      );

      // Step 8: Delete contract document
      await ContractModel.deleteOne(
        {
          _id: contract._id,
          userId: userObjectId,
        },
        { session }
      );
    });

    // Step 9: Send response after transaction commits
    res.status(200).json({
      success: true,
      message:
        'Contract deleted successfully. Cloudinary file cleanup has been scheduled.',
    });
  }
);

export const downloadContract = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  // 1. Validate authenticated user ID
  const userId = req.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError('Unauthorized: A valid authenticated user ID is required.', 401);
  }

  // 2. Validate contract ID from request params
  const { contractId } = req.params;
  if (!contractId || typeof contractId !== 'string' || !Types.ObjectId.isValid(contractId)) {
    throw new AppError('Invalid contract ID format.', 400);
  }

  // 3. Find contract scoped strictly to authenticated user's ID
  const contract = await ContractModel.findOne({
    _id: new Types.ObjectId(contractId),
    userId: new Types.ObjectId(userId),
  });

  // 4. Handle contract not found
  if (!contract) {
    throw new AppError('Contract not found.', 404);
  }

  // 5. Verify the Cloudinary storage identifier is available
  if (!contract.cloudinaryPublicId) {
    throw new AppError('Contract file is not available for download.', 404);
  }

  // 6. Generate a short-lived signed download URL (default: 3600 seconds / 1 hour)
  const downloadUrl = getSignedContractPDFUrl(contract.cloudinaryPublicId);

  // 7. Send success response with signed download URL
  res.status(200).json({
    success: true,
    downloadUrl,
  });
});

export const analyzeContract = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // 1. Authenticate the user
    const userId = req.userId;

    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new AppError('Unauthorized user.', 401);
    }

    if (!env.RISK_ANALYSIS_ENABLED) {
      throw new AppError(
        'Contract risk analysis is currently disabled on the server.',
        503
      );
    }

    // 2. Validate the contract ID
    const { contractId } = req.params;

    if (
      !contractId ||
      typeof contractId !== 'string' ||
      !Types.ObjectId.isValid(contractId)
    ) {
      throw new AppError('Invalid contract ID format.', 400);
    }

    const contractFilter = {
      _id: new Types.ObjectId(contractId),
      userId: new Types.ObjectId(userId),
    };

    // 3. Verify contract ownership
    const contract = await ContractModel.findOne(contractFilter)
      .select(
        'status riskAnalysisStatus flaggedRisks riskAnalyzedAt riskAnalysisLastAttemptAt riskAnalysisLeaseExpiresAt riskAnalysisCheckpoint'
      )
      .lean();

    if (!contract) {
      throw new AppError('Contract not found.', 404);
    }

    // 4. Ensure the contract is ready
    if (contract.status !== 'ready') {
      throw new AppError(
        'Contract is not ready for risk analysis.',
        409
      );
    }

    // 5. Return cached results if analysis is already completed (0 AI quota consumed)
    if (contract.riskAnalysisStatus === 'completed') {
      res.status(200).json({
        success: true,
        message: 'Returning previously generated risk analysis.',
        cached: true,
        data: {
          riskAnalysisStatus: contract.riskAnalysisStatus,
          riskAnalyzedAt: contract.riskAnalyzedAt,
          flaggedRisks: contract.flaggedRisks,
        },
      });

      return;
    }

    const now = new Date();

    // Prevent claiming if an active, unexpired lease is currently processing this contract
    if (
      contract.riskAnalysisStatus === 'processing' &&
      contract.riskAnalysisLeaseExpiresAt &&
      new Date(contract.riskAnalysisLeaseExpiresAt).getTime() > now.getTime()
    ) {
      throw new AppError(
        'Risk analysis is already in progress for this contract.',
        409
      );
    }

    // 6. Check retry cooldown after failed attempts
    if (
      contract.riskAnalysisStatus === 'failed' &&
      contract.riskAnalysisLastAttemptAt &&
      env.RISK_ANALYSIS_RETRY_COOLDOWN_MS > 0
    ) {
      const elapsedMs =
        now.getTime() - new Date(contract.riskAnalysisLastAttemptAt).getTime();
      if (elapsedMs < env.RISK_ANALYSIS_RETRY_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil(
          (env.RISK_ANALYSIS_RETRY_COOLDOWN_MS - elapsedMs) / 1000
        );
        throw new AppError(
          `Risk analysis failed recently. Please wait ${retryAfterSeconds} seconds before retrying.`,
          429,
          retryAfterSeconds
        );
      }
    }

    // 7. Validate contract size before consuming AI quota
    const chunkCount = await ContractChunkModel.countDocuments({
      contractId: contractFilter._id,
    });

    if (chunkCount === 0) {
      throw new AppError(
        'No contract chunks found for risk analysis.',
        400
      );
    }

    if (chunkCount > env.RISK_ANALYSIS_MAX_CHUNKS) {
      throw new AppError(
        `This contract has ${chunkCount} chunks, which exceeds the maximum of ${env.RISK_ANALYSIS_MAX_CHUNKS} chunks supported for risk analysis. Core RAG chat remains available for this contract.`,
        400
      );
    }

    // 8. Check per-user daily quota and global RAG-protected budget
    const dailyUsage = await getUserDailyRiskAttempts(userId);
    if (dailyUsage.remaining <= 0) {
      throw new AppError(
        `Daily risk analysis limit reached (${dailyUsage.limit} attempts per day).`,
        429,
        dailyUsage.retryAfterSeconds
      );
    }

    await assertRiskAnalysisBudgetAvailable();

    // 9. Atomically reserve concurrency slots, claim contract with runId, and reserve daily quota
    const runId = randomUUID();
    let slotClaim: RiskSlotClaim | null = null;
    const previousStatus = contract.riskAnalysisStatus ?? 'not_started';

    slotClaim = await acquireRiskAnalysisSlots(userId, contractId, runId);

    const leaseExpiresAt = new Date(
      now.getTime() + env.RISK_ANALYSIS_LEASE_DURATION_MS
    );

    const claimedContract = await ContractModel.findOneAndUpdate(
      {
        ...contractFilter,
        status: 'ready',
        $or: [
          {
            riskAnalysisStatus: {
              $in: ['not_started', 'failed'],
            },
          },
          {
            riskAnalysisStatus: { $exists: false },
          },
          {
            // Safe recovery of stale/abandoned processing states whose lease expired
            riskAnalysisStatus: 'processing',
            $or: [
              { riskAnalysisLeaseExpiresAt: { $lte: now } },
              { riskAnalysisLeaseExpiresAt: { $exists: false } },
              { riskAnalysisLeaseExpiresAt: null },
            ],
          },
        ],
      },
      {
        $set: {
          riskAnalysisStatus: 'processing',
          riskAnalysisRunId: runId,
          riskAnalysisStartedAt: now,
          riskAnalysisLastAttemptAt: now,
          riskAnalysisLeaseExpiresAt: leaseExpiresAt,
          riskAnalysisLastError: null,
        },
        $inc: {
          riskAnalysisAttempts: 1,
        },
      },
      {
        new: true,
      }
    );

    if (!claimedContract) {
      await releaseRiskAnalysisSlots(slotClaim);
      throw new AppError(
        'Risk analysis is already processing or the contract state has changed.',
        409
      );
    }

    let userAttemptReserved = false;
    try {
      await assertRiskAnalysisBudgetAvailable();
      await reserveUserDailyRiskAttempt(userId);
      userAttemptReserved = true;
      await assertRiskAnalysisBudgetAvailable();
    } catch (quotaErr) {
      // Quota reservation failed before any Gemini API request was attempted —
      // roll back both the user daily attempt (if incremented) and the contract claim cleanly
      if (userAttemptReserved) {
        try {
          await rollbackUserDailyRiskAttempt(userId);
        } catch (rollbackErr: any) {
          console.error(
            'Failed to roll back user daily risk attempt:',
            rollbackErr?.message || rollbackErr
          );
        }
      }
      await ContractModel.updateOne(
        {
          ...contractFilter,
          riskAnalysisRunId: runId,
        },
        {
          $set: {
            riskAnalysisStatus:
              previousStatus === 'processing' ? 'failed' : previousStatus,
            riskAnalysisRunId: null,
            riskAnalysisLeaseExpiresAt: null,
          },
          $inc: {
            riskAnalysisAttempts: -1,
          },
        }
      );
      await releaseRiskAnalysisSlots(slotClaim);
      throw quotaErr;
    }

    // 10. Execute risk analysis service with renewable lease & batch checkpointing
    try {
      const risks = await analyzeContractRisks(contractId, {
        checkpoint: claimedContract.riskAnalysisCheckpoint ?? null,
        renewLease: async () => {
          const nextExpiry = new Date(
            Date.now() + env.RISK_ANALYSIS_LEASE_DURATION_MS
          );
          await Promise.all([
            renewRiskAnalysisSlots(slotClaim),
            ContractModel.updateOne(
              { ...contractFilter, riskAnalysisRunId: runId },
              { $set: { riskAnalysisLeaseExpiresAt: nextExpiry } }
            ),
          ]);
        },
        onBatchSuccess: async (checkpoint: RiskAnalysisCheckpoint) => {
          await ContractModel.updateOne(
            { ...contractFilter, riskAnalysisRunId: runId },
            { $set: { riskAnalysisCheckpoint: checkpoint } }
          );
        },
      });

      // 11. Validate and save completed results guarded by runId ownership
      const updatedContract = await ContractModel.findOneAndUpdate(
        {
          ...contractFilter,
          status: 'ready',
          riskAnalysisStatus: 'processing',
          riskAnalysisRunId: runId,
        },
        {
          $set: {
            flaggedRisks: risks,
            riskAnalysisStatus: 'completed',
            riskAnalyzedAt: new Date(),
            riskAnalysisLeaseExpiresAt: null,
            riskAnalysisLastError: null,
          },
          $unset: {
            riskAnalysisCheckpoint: 1,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      )
        .select('riskAnalysisStatus riskAnalyzedAt flaggedRisks')
        .lean();

      if (!updatedContract) {
        throw new AppError(
          'Risk analysis run was superseded or contract is no longer available.',
          409
        );
      }

      // 13. Return final response
      res.status(200).json({
        success: true,
        message: 'Risk analysis completed successfully.',
        cached: false,
        data: {
          riskAnalysisStatus: updatedContract.riskAnalysisStatus,
          riskAnalyzedAt: updatedContract.riskAnalyzedAt,
          flaggedRisks: updatedContract.flaggedRisks,
        },
      });
    } catch (error) {
      // Mark as failed guarded strictly by runId; never refund consumed Gemini usage
      const safeReason =
        error instanceof AppError ? error.message.slice(0, 200) : 'Unexpected failure';

      try {
        await ContractModel.updateOne(
          {
            ...contractFilter,
            riskAnalysisRunId: runId,
          },
          {
            $set: {
              riskAnalysisStatus: 'failed',
              riskAnalysisLastAttemptAt: new Date(),
              riskAnalysisLeaseExpiresAt: null,
              riskAnalysisLastError: safeReason,
            },
          }
        );
      } catch (updateError) {
        console.error('Failed to update risk analysis status after failure.');
      }

      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError(
        'Risk analysis failed. Please try again later.',
        500
      );
    } finally {
      // 12. Always release concurrency reservations safely
      await releaseRiskAnalysisSlots(slotClaim);
    }
  }
);

export const getContractRisks = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {

    // 1. Validate authenticated user
    const userId = req.userId;

    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new AppError('Unauthorized user.', 401);
    }

    // 2. Validate contract ID
    const { contractId } = req.params;

    if (
      !contractId ||
      typeof contractId !== 'string' ||
      !Types.ObjectId.isValid(contractId)
    ) {
      throw new AppError('Invalid contract ID format.', 400);
    }

    // 3. Retrieve contract risk analysis
    const contract = await ContractModel.findOne({
      _id: new Types.ObjectId(contractId),
      userId: new Types.ObjectId(userId),
    })
      .select('riskAnalysisStatus riskAnalyzedAt flaggedRisks')
      .lean();

    if (!contract) {
      throw new AppError('Contract not found.', 404);
    }

    // 4. Return saved analysis
    res.status(200).json({
      success: true,
      data: {
        riskAnalysisStatus:
          contract.riskAnalysisStatus ?? 'not_started',

        riskAnalyzedAt:
          contract.riskAnalyzedAt ?? null,

        flaggedRisks:
          contract.flaggedRisks ?? [],
      },
    });
  }
);