export type ConfidenceLevel =
  | "high"
  | "medium"
  | "low"
  | "insufficient_information"

export interface RetrievedChunk {
  chunkId: string
  contractId: string
  chunkText: string
  chunkIndex: number
  score: number
  matchType: "semantic" | "keyword" | "hybrid"
}

export interface AskQuestionResult {
  question: string
  contractId: string
  answer: string
  confidence: ConfidenceLevel
  citations: number[]
  directEvidence: string[]
  interpretation?: string
  retrievedChunks: RetrievedChunk[]
}

export interface AskQuestionResponse {
  success: boolean
  message: string
  data: AskQuestionResult
}

export interface ChatHistoryMessage {
  _id: string
  role: "user" | "assistant"
  content: string
  sourceChunkIds: string[]
  createdAt: string
}

export interface ChatPagination {
  page: number
  limit: number
  totalMessages: number
  totalPages: number
  hasMore: boolean
}

export interface GetChatHistoryResponse {
  success: boolean
  message: string
  data: {
    contractId: string
    messages: ChatHistoryMessage[]
    pagination: ChatPagination
  }
}

export interface DeleteChatHistoryResponse {
  success: boolean
  message: string
  data: {
    contractId: string
    deletedCount: number
  }
}

export interface CitationSourceData {
  chunkId: string
  contractId: string
  chunkIndex: number
  chunkText: string
}

export interface GetCitationSourceResponse {
  success: boolean
  message: string
  data: CitationSourceData
}

export interface UiChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt?: string
  confidence?: ConfidenceLevel
  citations?: number[]
  directEvidence?: string[]
  interpretation?: string
  retrievedChunks?: RetrievedChunk[]
  sourceChunkIds?: string[]
}
