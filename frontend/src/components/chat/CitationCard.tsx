import { useState } from "react"
import { ChevronDown, FileText, Loader2 } from "lucide-react"

import { cn } from "../../lib/utilis"
import { getApiErrorMessage } from "../../services/api"
import { getCitationSource } from "../../services/chat.service"
import type { RetrievedChunk } from "../../types/chat.types"

interface CitationCardProps {
  contractId: string
  label: string
  chunk?: RetrievedChunk
  chunkId?: string
}

export function CitationCard({
  contractId,
  label,
  chunk,
  chunkId,
}: CitationCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [fetchedText, setFetchedText] = useState<string | null>(
    chunk?.chunkText ?? null
  )
  const [fetchedIndex, setFetchedIndex] = useState<number | null>(
    typeof chunk?.chunkIndex === "number" ? chunk.chunkIndex : null
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleToggle = async () => {
    const nextExpanded = !expanded
    setExpanded(nextExpanded)

    if (nextExpanded && fetchedText === null && chunkId && !loading) {
      setLoading(true)
      setError(null)
      try {
        const res = await getCitationSource(contractId, chunkId)
        setFetchedText(res.data.chunkText)
        setFetchedIndex(res.data.chunkIndex)
      } catch (err) {
        setError(getApiErrorMessage(err, "Failed to load citation source."))
      } finally {
        setLoading(false)
      }
    }
  }

  return (
    <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
      <button
        type="button"
        onClick={() => void handleToggle()}
        aria-expanded={expanded}
        className="w-full px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F1F5F9] transition-colors duration-150 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileText
            className="w-3.5 h-3.5 text-[#4F46E5] shrink-0"
            aria-hidden="true"
          />
          <span className="text-[12px] font-medium text-[#0F172A] truncate">
            {label}
          </span>
          {fetchedIndex !== null && (
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569] shrink-0">
              Chunk #{fetchedIndex}
            </span>
          )}
          {chunk?.matchType && (
            <span className="text-[11px] text-[#64748B] capitalize shrink-0">
              • {chunk.matchType}
            </span>
          )}
        </div>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-[#64748B] shrink-0 transition-transform duration-150",
            expanded && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 border-t border-[#E2E8F0] bg-white">
          {loading ? (
            <div className="flex items-center gap-2 text-[12px] text-[#475569]">
              <Loader2
                className="w-3.5 h-3.5 animate-spin text-[#4F46E5]"
                aria-hidden="true"
              />
              <span>Loading source excerpt...</span>
            </div>
          ) : error ? (
            <p className="text-[12px] text-[#BF0715]">{error}</p>
          ) : fetchedText ? (
            <p className="font-mono text-[12px] leading-5 text-[#0F172A] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {fetchedText}
            </p>
          ) : (
            <p className="text-[12px] text-[#64748B]">
              Source text is unavailable.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
