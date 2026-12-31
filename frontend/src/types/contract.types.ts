export type ContractStatus = "processing" | "ready" | "failed"

export type RiskAnalysisStatus =
  | "not_started"
  | "processing"
  | "completed"
  | "failed"

export type RiskLevelFilter = "all" | "high" | "medium" | "low"

export type ContractSortOrder = "newest" | "oldest"

export interface ContractRiskSummary {
  high: number
  medium: number
  low: number
}

export interface ContractSummary {
  _id: string
  fileName: string
  counterparty?: string | null
  status: ContractStatus
  createdAt: string
  riskAnalysisStatus: RiskAnalysisStatus
  riskSummary: ContractRiskSummary
}

export interface ContractPagination {
  currentPage: number
  limit: number
  totalContracts: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface GetContractsParams {
  page?: number
  limit?: number
  search?: string
  status?: ContractStatus
  riskLevel?: RiskLevelFilter
  sort?: ContractSortOrder
}

export interface GetContractsResponse {
  success: boolean
  contracts: ContractSummary[]
  pagination: ContractPagination
}

export interface DashboardSummary {
  totalContracts: number
  readyContracts: number
  processingContracts: number
  totalHighRiskClauses: number
}

export interface GetDashboardSummaryResponse {
  success: boolean
  summary: DashboardSummary
}

export interface DashboardMetrics {
  totalContracts: number
  readyContracts: number
  processingContracts: number
  totalHighRiskClauses: number
  recentContracts: ContractSummary[]
}

export interface DeleteContractResponse {
  success: boolean
  message: string
}

export type RiskLevel = "low" | "medium" | "high"

export interface FlaggedRisk {
  _id?: string
  clauseSummary: string
  riskLevel: RiskLevel
  explanation: string
  category: string
  affectedParty?: string
  sourceChunkIds: string[]
  directEvidence: string[]
}

export interface ContractDetail {
  _id: string
  fileName: string
  counterparty?: string | null
  status: ContractStatus
  flaggedRisks: FlaggedRisk[]
  summary?: string | null
  chunksCount?: number | null
  ragIndexed?: boolean
  createdAt: string
  updatedAt: string
}

export interface DownloadContractResponse {
  success: boolean
  downloadUrl: string
}

export interface GetContractByIdResponse {
  success: boolean
  contract: ContractDetail
}

export interface ContractRisksData {
  riskAnalysisStatus: RiskAnalysisStatus
  riskAnalyzedAt: string | null
  flaggedRisks: FlaggedRisk[]
}

export interface GetContractRisksResponse {
  success: boolean
  data: ContractRisksData
}

export interface AnalyzeContractResponse {
  success: boolean
  message: string
  cached?: boolean
  data: ContractRisksData
}

export interface UploadContractResponse {
  success: boolean
  message: string
  contractId: string
  fileName: string
  status: ContractStatus
  chunksCount: number
}
