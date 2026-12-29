export type ContractStatus = "processing" | "ready" | "failed"

export type ContractSortOrder = "newest" | "oldest"

export interface ContractSummary {
  _id: string
  fileName: string
  status: ContractStatus
  createdAt: string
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
  sort?: ContractSortOrder
}

export interface GetContractsResponse {
  success: boolean
  contracts: ContractSummary[]
  pagination: ContractPagination
}

export interface DashboardMetrics {
  totalContracts: number
  readyContracts: number
  processingContracts: number
  recentContracts: ContractSummary[]
}
