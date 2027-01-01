import { AlertTriangle, BookOpen, Bot, User } from "lucide-react"

import { cn } from "../../lib/utilis"
import { CitationCard } from "./CitationCard"
import { DirectEvidence } from "./DirectEvidence"
import type { ConfidenceLevel, UiChatMessage } from "../../types/chat.types"

interface ChatMessageProps {
  contractId: string
  message: UiChatMessage
}

const CONFIDENCE_BADGE: Record<
  ConfidenceLevel,
  { label: string; badgeClass: string; dotClass: string }
> = {
  high: {
    label: "High",
    badgeClass: "bg-[#C5FFC8] text-[#002109]",
    dotClass: "bg-[#006E2D]",
  },
  medium: {
    label: "Medium",
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
    dotClass: "bg-[#904D00]",
  },
  low: {
    label: "Low",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
    dotClass: "bg-[#BF0715]",
  },
  insufficient_information: {
    label: "Insufficient Information",
    badgeClass: "bg-[#F1F5F9] text-[#475569]",
    dotClass: "bg-[#64748B]",
  },
}

export function ChatMessage({ contractId, message }: ChatMessageProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex items-start gap-2 sm:gap-2.5 max-w-[85%] sm:max-w-[75%] min-w-0">
          <div className="rounded-[12px] rounded-tr-[4px] bg-[#4F46E5] text-white px-3.5 py-2 sm:px-4 sm:py-3 shadow-sm min-w-0">
            <p className="text-[13px] sm:text-[14px] leading-5 sm:leading-6 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {message.content}
            </p>
          </div>
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#E2DFFF] text-[#1D00A5] flex items-center justify-center shrink-0 mt-0.5">
            <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
        </div>
      </div>
    )
  }

  const confidenceInfo = message.confidence
    ? CONFIDENCE_BADGE[message.confidence]
    : null

  // Match citations from live retrievedChunks when available, otherwise use persisted sourceChunkIds
  const citedChunks =
    message.retrievedChunks && message.citations
      ? message.retrievedChunks.filter((chunk) =>
          message.citations?.includes(chunk.chunkIndex)
        )
      : []

  const fallbackChunkIds =
    citedChunks.length === 0 && message.sourceChunkIds
      ? Array.from(new Set(message.sourceChunkIds.filter(Boolean)))
      : []

  return (
    <div className="flex justify-start">
      <div className="flex items-start gap-2 sm:gap-2.5 w-full max-w-full sm:max-w-[85%] min-w-0">
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#9CF2E8]/70 text-[#00201D] flex items-center justify-center shrink-0 mt-0.5">
          <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
        </div>

        <article className="flex-1 bg-white border border-[#E2E8F0] rounded-[12px] rounded-tl-[4px] p-3 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.05)] flex flex-col gap-2.5 sm:gap-3.5 min-w-0">
          {/* Assistant Header & Confidence Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#475569]">
              ContractIQ Assistant
            </span>
            {confidenceInfo && (
              <span
                role="status"
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                  confidenceInfo.badgeClass
                )}
              >
                <span
                  className={cn("w-1.5 h-1.5 rounded-full", confidenceInfo.dotClass)}
                  aria-hidden="true"
                />
                <span>Confidence: {confidenceInfo.label}</span>
              </span>
            )}
          </div>

          {/* Insufficient Information Banner */}
          {message.confidence === "insufficient_information" && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-[8px] bg-[#F1F5F9] border border-[#E2E8F0] text-[12px] text-[#475569]">
              <AlertTriangle
                className="w-4 h-4 text-[#904D00] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                The selected contract does not provide sufficient information to
                answer this question reliably.
              </span>
            </div>
          )}

          {/* Answer Text */}
          <div className="text-[13px] sm:text-[14px] leading-5 sm:leading-6 text-[#0F172A] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {message.content}
          </div>

          {/* Optional Interpretation */}
          {message.interpretation && message.interpretation.trim().length > 0 && (
            <div className="rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[13px] leading-5 text-[#475569]">
              <span className="font-semibold text-[#0F172A]">Note: </span>
              {message.interpretation}
            </div>
          )}

          {/* Direct Evidence */}
          {message.directEvidence && message.directEvidence.length > 0 && (
            <DirectEvidence evidence={message.directEvidence} />
          )}

          {/* Citations */}
          {(citedChunks.length > 0 || fallbackChunkIds.length > 0) && (
            <div className="flex flex-col gap-2 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.4px] text-[#475569]">
                <BookOpen
                  className="w-3.5 h-3.5 text-[#006A63]"
                  aria-hidden="true"
                />
                <span>Sources</span>
              </div>
              <div className="flex flex-col gap-2">
                {citedChunks.map((chunk, idx) => (
                  <CitationCard
                    key={chunk.chunkId}
                    contractId={contractId}
                    label={`Source ${idx + 1}`}
                    chunk={chunk}
                  />
                ))}
                {fallbackChunkIds.map((chunkId, idx) => (
                  <CitationCard
                    key={chunkId}
                    contractId={contractId}
                    label={`Source ${idx + 1}`}
                    chunkId={chunkId}
                  />
                ))}
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
