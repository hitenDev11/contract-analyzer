
import mongoose, { Document, Schema, Types } from 'mongoose';

export type RiskLevel = 'low' | 'medium' | 'high';

export type RiskAnalysisStatus =
  | 'not_started'
  | 'processing'
  | 'completed'
  | 'failed';

export interface FlaggedRisk {
  clauseSummary: string;
  riskLevel: RiskLevel;
  explanation: string;
  category: string;
  affectedParty?: string;
  sourceChunkIds: Types.ObjectId[];
  directEvidence: string[];
}

export interface RiskAnalysisCheckpoint {
  processedChunkIndexes: number[];
  partialRisks: FlaggedRisk[];
}

export interface contract extends Document {
  userId: Types.ObjectId;
  fileName: string;
  originalFileURL: string;
  cloudinaryPublicId?: string;
  status: 'processing' | 'ready' | 'failed';

  flaggedRisks: FlaggedRisk[];
  riskAnalysisStatus: RiskAnalysisStatus;
  riskAnalyzedAt?: Date;
  riskAnalysisStartedAt?: Date;
  riskAnalysisLastAttemptAt?: Date;
  riskAnalysisAttempts?: number;
  riskAnalysisRunId?: string | null;
  riskAnalysisLeaseExpiresAt?: Date | null;
  riskAnalysisLastError?: string | null;
  riskAnalysisCheckpoint?: RiskAnalysisCheckpoint | null;
}

// Separate schema for individual risks
const flaggedRiskSchema = new Schema<FlaggedRisk>({
  clauseSummary: {
    type: String,
    required: true,
    trim: true,
  },

  riskLevel: {
    type: String,
    enum: ['low', 'medium', 'high'],
    required: true,
  },

  explanation: {
    type: String,
    required: true,
    trim: true,
  },

  category: {
    type: String,
    required: true,
    trim: true,
  },

  affectedParty: {
    type: String,
    required: false,
    trim: true,
  },

  sourceChunkIds: [
    {
      type: Schema.Types.ObjectId,
      ref: 'ContractChunk',
    },
  ],

  directEvidence: {
    type: [String],
    default: [],
  },
});

// Main contract schema
const contractSchema = new Schema<contract>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    fileName: {
      type: String,
      required: true,
    },

    originalFileURL: {
      type: String,
      required: true,
    },

    cloudinaryPublicId: {
      type: String,
      required: false,
    },

    status: {
      type: String,
      enum: ['processing', 'ready', 'failed'],
      required: true,
    },

    flaggedRisks: {
      type: [flaggedRiskSchema],
      default: [],
    },

    riskAnalysisStatus: {
      type: String,
      enum: [
        'not_started',
        'processing',
        'completed',
        'failed',
      ],
      default: 'not_started',
      required: true,
    },

    riskAnalyzedAt: {
      type: Date,
      required: false,
    },

    riskAnalysisStartedAt: {
      type: Date,
      required: false,
    },

    riskAnalysisLastAttemptAt: {
      type: Date,
      required: false,
    },

    riskAnalysisAttempts: {
      type: Number,
      default: 0,
      required: false,
    },

    riskAnalysisRunId: {
      type: String,
      required: false,
      default: null,
    },

    riskAnalysisLeaseExpiresAt: {
      type: Date,
      required: false,
      default: null,
    },

    riskAnalysisLastError: {
      type: String,
      required: false,
      default: null,
    },

    riskAnalysisCheckpoint: {
      type: new Schema(
        {
          processedChunkIndexes: {
            type: [Number],
            default: [],
          },
          partialRisks: {
            type: [flaggedRiskSchema],
            default: [],
          },
        },
        { _id: false }
      ),
      required: false,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model<contract>(
  'Contract',
  contractSchema
);
