import api from "./api"
import type {
  AnalyzeContractResponse,
  DashboardMetrics,
  DeleteContractResponse,
  GetContractByIdResponse,
  GetContractRisksResponse,
  GetContractsParams,
  GetContractsResponse,
} from "../types/contract.types"

export const getUserContracts = async (
  params: GetContractsParams = {}
): Promise<GetContractsResponse> => {
  const response = await api.get<GetContractsResponse>("/contracts", {
    params,
  })
  return response.data
}

export const getDashboardMetrics = async (): Promise<DashboardMetrics> => {
  const [recentResponse, readyResponse, processingResponse] = await Promise.all([
    getUserContracts({ page: 1, limit: 5, sort: "newest" }),
    getUserContracts({ status: "ready", page: 1, limit: 1 }),
    getUserContracts({ status: "processing", page: 1, limit: 1 }),
  ])

  return {
    totalContracts: recentResponse.pagination.totalContracts,
    readyContracts: readyResponse.pagination.totalContracts,
    processingContracts: processingResponse.pagination.totalContracts,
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

export const contractService = {
  getUserContracts,
  getDashboardMetrics,
  deleteContract,
  getContractById,
  getContractRisks,
  analyzeContractRisks,
}
