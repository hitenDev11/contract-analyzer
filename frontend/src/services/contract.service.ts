import api from "./api"
import type {
  DashboardMetrics,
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

export const contractService = {
  getUserContracts,
  getDashboardMetrics,
}
