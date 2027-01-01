import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AlertCircle, FileUp, Loader2, RefreshCw } from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { ChatEmptyState } from "../../components/chat/ChatEmptyState"
import { ChatHeader } from "../../components/chat/ChatHeader"
import { ChatInput } from "../../components/chat/ChatInput"
import { ChatMessageList } from "../../components/chat/ChatMessageList"
import { getApiErrorMessage } from "../../services/api"
import {
  askContractQuestion,
  deleteChatHistory,
  getChatHistory,
} from "../../services/chat.service"
import {
  getContractById,
  getUserContracts,
} from "../../services/contract.service"
import type { UiChatMessage } from "../../types/chat.types"
import type { ContractSummary } from "../../types/contract.types"

export default function ContractChat() {
  const { contractId } = useParams<{ contractId: string }>()
  const navigate = useNavigate()

  const [contracts, setContracts] = useState<ContractSummary[]>([])
  const [contractsLoading, setContractsLoading] = useState(true)
  const [contractsError, setContractsError] = useState<string | null>(null)
  const [fallbackContract, setFallbackContract] =
    useState<ContractSummary | null>(null)

  const [messages, setMessages] = useState<UiChatMessage[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyReloadTick, setHistoryReloadTick] = useState(0)

  const [inputValue, setInputValue] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null)
  const [isClearing, setIsClearing] = useState(false)

  const sendInFlightRef = useRef(false)
  const activeContractIdRef = useRef<string | undefined>(contractId)
  const initialViewportHeightRef = useRef<number | null>(null)
  const [mobileViewportHeight, setMobileViewportHeight] = useState<
    number | null
  >(null)
  const [isViewportShrunk, setIsViewportShrunk] = useState(false)
  const [isInputFocused, setIsInputFocused] = useState(false)

  useEffect(() => {
    activeContractIdRef.current = contractId
  }, [contractId])

  // Track visualViewport height on mobile so keyboard open/close resizes the chat cleanly
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return

    if (initialViewportHeightRef.current === null) {
      initialViewportHeightRef.current = Math.round(vv.height)
    }

    const updateHeight = () => {
      if (window.innerWidth >= 1024) {
        setMobileViewportHeight(null)
        setIsViewportShrunk(false)
        return
      }
      const nextHeight = Math.round(vv.height)
      if (
        initialViewportHeightRef.current === null ||
        nextHeight > initialViewportHeightRef.current
      ) {
        initialViewportHeightRef.current = nextHeight
      }
      setMobileViewportHeight(nextHeight)
      setIsViewportShrunk(
        initialViewportHeightRef.current - nextHeight > 120
      )
    }

    updateHeight()
    vv.addEventListener("resize", updateHeight)
    return () => {
      vv.removeEventListener("resize", updateHeight)
    }
  }, [])

  const isMobileKeyboardOpen = isInputFocused || isViewportShrunk

  // Load user's contracts for the contract selector
  useEffect(() => {
    let active = true

    getUserContracts({ page: 1, limit: 50, sort: "newest" })
      .then((res) => {
        if (!active) return
        setContracts(res.contracts)
        setContractsError(null)
      })
      .catch((err) => {
        if (!active) return
        setContractsError(
          getApiErrorMessage(err, "Failed to load your contracts.")
        )
      })
      .finally(() => {
        if (active) {
          setContractsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  // If URL has no contractId, redirect to the first ready contract once loaded
  useEffect(() => {
    if (contractId || contractsLoading || contracts.length === 0) return
    const firstReady = contracts.find((c) => c.status === "ready")
    const target = firstReady ?? contracts[0]
    if (target) {
      navigate(`/chat/${target._id}`, { replace: true })
    }
  }, [contractId, contractsLoading, contracts, navigate])

  // Load chat history & ensure contract metadata is available when contractId changes
  useEffect(() => {
    let active = true

    if (!contractId) {
      return () => {
        active = false
      }
    }

    Promise.resolve()
      .then(() => {
        if (!active) return null
        setMessages([])
        setHistoryLoading(true)
        setHistoryError(null)
        setSendError(null)
        setFailedQuestion(null)
        return Promise.all([
          getChatHistory(contractId, 1, 50),
          getContractById(contractId),
        ])
      })
      .then((result) => {
        if (!active || !result) return
        const [historyRes, contractRes] = result
        const mapped: UiChatMessage[] = historyRes.data.messages.map((msg) => ({
          id: msg._id,
          role: msg.role,
          content: msg.content,
          createdAt: msg.createdAt,
          sourceChunkIds: msg.sourceChunkIds,
        }))
        setMessages(mapped)
        setFallbackContract({
          _id: contractRes.contract._id,
          fileName: contractRes.contract.fileName,
          status: contractRes.contract.status,
          createdAt: contractRes.contract.createdAt,
          riskAnalysisStatus: "not_started",
          riskSummary: { high: 0, medium: 0, low: 0 },
        })
      })
      .catch((err) => {
        if (!active) return
        setHistoryError(
          getApiErrorMessage(err, "Failed to load conversation history.")
        )
      })
      .finally(() => {
        if (active) {
          setHistoryLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [contractId, historyReloadTick])

  const selectorContracts = useMemo(() => {
    if (
      fallbackContract &&
      !contracts.some((c) => c._id === fallbackContract._id)
    ) {
      return [fallbackContract, ...contracts]
    }
    return contracts
  }, [contracts, fallbackContract])

  const selectedContract = useMemo(
    () => selectorContracts.find((c) => c._id === contractId) ?? null,
    [selectorContracts, contractId]
  )

  const handleSelectContract = (nextContractId: string) => {
    if (!nextContractId || nextContractId === contractId || isSending) return
    setInputValue("")
    setSendError(null)
    setFailedQuestion(null)
    navigate(`/chat/${nextContractId}`)
  }

  const handleSubmitQuestion = useCallback(
    async (questionOverride?: string) => {
      const targetContractId = contractId
      if (
        !targetContractId ||
        sendInFlightRef.current ||
        isSending ||
        selectedContract?.status !== "ready"
      ) {
        return
      }

      const rawQuestion = questionOverride ?? inputValue
      const trimmed = rawQuestion.trim()
      if (!trimmed) return

      const optimisticUserMsgId = `temp-user-${Date.now()}`
      const optimisticUserMsg: UiChatMessage = {
        id: optimisticUserMsgId,
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      }

      sendInFlightRef.current = true
      setIsSending(true)
      setSendError(null)
      setFailedQuestion(null)
      if (!questionOverride) {
        setInputValue("")
      }
      setMessages((prev) => [...prev, optimisticUserMsg])

      try {
        const response = await askContractQuestion(targetContractId, trimmed)

        // Ignore response if user switched contracts mid-request
        if (activeContractIdRef.current !== targetContractId) return

        const { data } = response
        const assistantMsg: UiChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.answer,
          createdAt: new Date().toISOString(),
          confidence: data.confidence,
          citations: data.citations,
          directEvidence: data.directEvidence,
          interpretation: data.interpretation,
          retrievedChunks: data.retrievedChunks,
        }

        setMessages((prev) => [...prev, assistantMsg])
      } catch (err) {
        if (activeContractIdRef.current !== targetContractId) return
        // Remove optimistic message and preserve original question
        setMessages((prev) =>
          prev.filter((m) => m.id !== optimisticUserMsgId)
        )
        setFailedQuestion(trimmed)
        setInputValue(trimmed)
        setSendError(
          getApiErrorMessage(
            err,
            "Failed to get an answer. Please try again."
          )
        )
      } finally {
        sendInFlightRef.current = false
        setIsSending(false)
      }
    },
    [contractId, inputValue, isSending, selectedContract?.status]
  )

  const handleClearChat = async () => {
    if (!contractId || isClearing || isSending) return
    setIsClearing(true)
    setSendError(null)
    try {
      await deleteChatHistory(contractId)
      setMessages([])
      setFailedQuestion(null)
    } catch (err) {
      setSendError(
        getApiErrorMessage(err, "Failed to clear conversation history.")
      )
    } finally {
      setIsClearing(false)
    }
  }

  const isContractReady = selectedContract?.status === "ready"

  return (
    <AppShell
      mainClassName="!py-2 sm:!py-6 lg:!py-8"
      latestReadyContractId={
        isContractReady ? selectedContract?._id ?? null : null
      }
    >
      <div
        style={
          isViewportShrunk && mobileViewportHeight
            ? { height: `${Math.max(220, mobileViewportHeight - 73)}px` }
            : undefined
        }
        className="flex flex-col gap-2 sm:gap-4 h-[calc(100dvh-4.5625rem)] lg:h-[calc(100dvh-4rem)] min-h-0 lg:min-h-[540px] animate-page-fade"
      >
        <ChatHeader
          contracts={selectorContracts}
          selectedContract={selectedContract}
          selectedContractId={contractId ?? ""}
          contractsLoading={contractsLoading}
          isSending={isSending}
          hasMessages={messages.length > 0}
          isClearing={isClearing}
          isMobileKeyboardOpen={isMobileKeyboardOpen}
          onSelectContract={handleSelectContract}
          onClearChat={() => void handleClearChat()}
        />

        {/* Contracts Load Error */}
        {contractsError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 px-4 py-3 rounded-[12px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002] text-[13px] font-medium"
          >
            <AlertCircle
              className="w-4 h-4 text-[#BF0715] shrink-0"
              aria-hidden="true"
            />
            <span>{contractsError}</span>
          </div>
        )}

        {/* Main Chat Container */}
        <section
          aria-label="Contract conversation"
          className="flex-1 min-h-0 bg-[#F1F5F9] border border-[#E2E8F0] rounded-[12px] shadow-sm flex flex-col overflow-hidden"
        >
          {!contractsLoading && selectorContracts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3 bg-white">
              <p className="text-[16px] font-semibold text-[#0F172A]">
                No contracts uploaded yet
              </p>
              <p className="text-[13px] text-[#475569] max-w-sm">
                Upload and index a PDF contract first to ask AI questions.
              </p>
              <Link
                to="/contracts/upload"
                className="mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium hover:opacity-95"
              >
                <FileUp className="w-4 h-4" aria-hidden="true" />
                <span>Upload Contract</span>
              </Link>
            </div>
          ) : historyLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2.5 text-[#475569]">
              <Loader2
                className="w-6 h-6 animate-spin text-[#4F46E5]"
                aria-hidden="true"
              />
              <span className="text-[13px] font-medium">
                Loading conversation...
              </span>
            </div>
          ) : historyError ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
              <AlertCircle
                className="w-7 h-7 text-[#BF0715]"
                aria-hidden="true"
              />
              <p className="text-[14px] font-medium text-[#410002]">
                {historyError}
              </p>
              <button
                type="button"
                onClick={() => setHistoryReloadTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : selectedContract && selectedContract.status !== "ready" ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-2">
              <AlertCircle
                className="w-7 h-7 text-[#904D00]"
                aria-hidden="true"
              />
              <p className="text-[16px] font-semibold text-[#0F172A]">
                {selectedContract.status === "processing"
                  ? "Contract indexing in progress"
                  : "Contract processing failed"}
              </p>
              <p className="text-[13px] text-[#475569] max-w-md">
                {selectedContract.status === "processing"
                  ? "You can start asking questions as soon as PDF chunking and embeddings finish."
                  : "This contract failed to index and cannot be queried."}
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Area */}
              {messages.length === 0 && !isSending ? (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <ChatEmptyState
                    contractName={selectedContract?.fileName}
                    disabled={!isContractReady || isSending}
                    onSelectQuestion={(q) => void handleSubmitQuestion(q)}
                  />
                </div>
              ) : (
                <ChatMessageList
                  contractId={contractId ?? ""}
                  messages={messages}
                  isSending={isSending}
                />
              )}

              {/* Send Error Banner */}
              {sendError && (
                <div
                  role="alert"
                  className="mx-4 sm:mx-6 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-[8px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002] text-[13px]"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle
                      className="w-4 h-4 text-[#BF0715] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-medium">{sendError}</span>
                  </div>
                  {failedQuestion && (
                    <button
                      type="button"
                      onClick={() => void handleSubmitQuestion(failedQuestion)}
                      disabled={isSending}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-white text-[#410002] border border-[#BF0715]/20 text-[12px] font-medium hover:bg-[#F8FAFC] self-start sm:self-auto cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              {/* Fixed Bottom Input */}
              <ChatInput
                value={inputValue}
                disabled={!isContractReady || historyLoading}
                isSending={isSending}
                isMobileKeyboardOpen={isMobileKeyboardOpen}
                placeholder={
                  isContractReady
                    ? "Ask a question about this contract..."
                    : "Select a ready contract to ask questions..."
                }
                onChange={setInputValue}
                onFocusChange={setIsInputFocused}
                onSubmit={() => void handleSubmitQuestion()}
              />
            </>
          )}
        </section>
      </div>
    </AppShell>
  )
}
