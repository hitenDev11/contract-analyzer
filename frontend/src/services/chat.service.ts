import api from "./api"
import type {
  AskQuestionResponse,
  DeleteChatHistoryResponse,
  GetChatHistoryResponse,
  GetCitationSourceResponse,
} from "../types/chat.types"

export const askContractQuestion = async (
  contractId: string,
  question: string
): Promise<AskQuestionResponse> => {
  const response = await api.post<AskQuestionResponse>(
    `/contracts/${contractId}/ask`,
    { question }
  )
  return response.data
}

export const getChatHistory = async (
  contractId: string,
  page = 1,
  limit = 50
): Promise<GetChatHistoryResponse> => {
  const response = await api.get<GetChatHistoryResponse>(
    `/contracts/${contractId}/chats`,
    {
      params: { page, limit },
    }
  )
  return response.data
}

export const deleteChatHistory = async (
  contractId: string
): Promise<DeleteChatHistoryResponse> => {
  const response = await api.delete<DeleteChatHistoryResponse>(
    `/contracts/${contractId}/chats`
  )
  return response.data
}

export const getCitationSource = async (
  contractId: string,
  chunkId: string
): Promise<GetCitationSourceResponse> => {
  const response = await api.get<GetCitationSourceResponse>(
    `/contracts/${contractId}/chunks/${chunkId}`
  )
  return response.data
}

export const chatService = {
  askContractQuestion,
  getChatHistory,
  deleteChatHistory,
  getCitationSource,
}
