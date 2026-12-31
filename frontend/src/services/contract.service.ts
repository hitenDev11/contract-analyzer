import api from "./api"
import type {
  AnalyzeContractResponse,
  DashboardMetrics,
  DeleteContractResponse,
  DownloadContractResponse,
  GetContractByIdResponse,
  GetContractRisksResponse,
  GetContractsParams,
  GetContractsResponse,
  GetDashboardSummaryResponse,
  UploadContractResponse,
} from "../types/contract.types"

export const getUserContracts = async (
  params: GetContractsParams = {}
): Promise<GetContractsResponse> => {
  const response = await api.get<GetContractsResponse>("/contracts", {
    params,
  })
  return response.data
}

export const getDashboardSummary =
  async (): Promise<GetDashboardSummaryResponse> => {
    const response = await api.get<GetDashboardSummaryResponse>(
      "/contracts/summary"
    )
    return response.data
  }

export const getDashboardMetrics = async (): Promise<DashboardMetrics> => {
  const [summaryResponse, recentResponse] = await Promise.all([
    getDashboardSummary(),
    getUserContracts({ page: 1, limit: 5, sort: "newest" }),
  ])

  return {
    totalContracts: summaryResponse.summary.totalContracts,
    readyContracts: summaryResponse.summary.readyContracts,
    processingContracts: summaryResponse.summary.processingContracts,
    totalHighRiskClauses: summaryResponse.summary.totalHighRiskClauses,
    recentContracts: recentResponse.contracts,
  }
}

export const deleteContract = async (
  contractId: string
): Promise<DeleteContractResponse> => {
  const response = await api.delete<DeleteContractResponse>(
    `/contracts/${contractId}`
  )
  return response.data
}

export const getContractById = async (
  contractId: string
): Promise<GetContractByIdResponse> => {
  const response = await api.get<GetContractByIdResponse>(
    `/contracts/${contractId}`
  )
  return response.data
}

export const getContractRisks = async (
  contractId: string
): Promise<GetContractRisksResponse> => {
  const response = await api.get<GetContractRisksResponse>(
    `/contracts/${contractId}/risks`
  )
  return response.data
}

export const analyzeContractRisks = async (
  contractId: string
): Promise<AnalyzeContractResponse> => {
  const response = await api.post<AnalyzeContractResponse>(
    `/contracts/${contractId}/analyze`
  )
  return response.data
}

export const uploadContract = async (
  file: File,
  onUploadProgress?: (percent: number) => void
): Promise<UploadContractResponse> => {
  const formData = new FormData()
  formData.append("file", file)

  const response = await api.post<UploadContractResponse>(
    "/contracts/upload",
    formData,
    {
      onUploadProgress: (progressEvent) => {
        if (!onUploadProgress || !progressEvent.total) return
        const percent = Math.min(
          100,
          Math.round((progressEvent.loaded * 100) / progressEvent.total)
        )
        onUploadProgress(percent)
      },
    }
  )
  return response.data
}

export const getContractDownloadUrl = async (
  contractId: string
): Promise<DownloadContractResponse> => {
  const response = await api.get<DownloadContractResponse>(
    `/contracts/${contractId}/download`
  )
  return response.data
}

export const contractService = {
  getUserContracts,
  getDashboardSummary,
  getDashboardMetrics,
  deleteContract,
  getContractById,
  getContractRisks,
  analyzeContractRisks,
  uploadContract,
  getContractDownloadUrl,
}
