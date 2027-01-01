import { Link } from "react-router-dom"
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
} from "lucide-react"

import type { ContractStatus, ContractSummary } from "../../types/contract.types"
import { cn } from "../../lib/utilis"

interface ProcessingQueueCardProps {
  contracts: ContractSummary[]
  chunksByContractId: Record<string, number>
  loading: boolean
  error: string | null
  onRefresh: () => void
}

const STATUS_BADGE_MAP: Record<
  ContractStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ready: {
    label: "Ready",
    badgeClass: "bg-[#9CF2E8] text-[#00201D]",
    dotClass: "bg-[#006A63]",
  },
  processing: {
    label: "Processing",
    badgeClass: "bg-[#E2DFFF] text-[#1D00A5]",
    dotClass: "bg-[#4F46E5]",
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
    dotClass: "bg-[#BF0715]",
  },
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

export function ProcessingQueueCard({
  contracts,
  chunksByContractId,
  loading,
  error,
  onRefresh,
}: ProcessingQueueCardProps) {
  const processingCount = contracts.filter(
    (c) => c.status === "processing"
  ).length
  const readyCount = contracts.filter((c) => c.status === "ready").length
  const failedCount = contracts.filter((c) => c.status === "failed").length

  return (
    <section
      aria-label="Processing queue"
      className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm flex flex-col"
    >
      <div className="p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#0F172A]">
            Processing Queue
          </h2>
          <p className="text-[13px] text-[#475569]">
            Status of your uploaded contracts.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh queue"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
        >
          <RefreshCw
            className={cn("w-3.5 h-3.5", loading && "animate-spin")}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Status Summary Strip */}
      <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center gap-4 text-[12px] text-[#475569]">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#006A63]" aria-hidden="true" />
          <span>{readyCount} Ready</span>
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
          <span>{processingCount} Processing</span>
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <AlertCircle className="w-3.5 h-3.5 text-[#BF0715]" aria-hidden="true" />
          <span>{failedCount} Failed</span>
        </span>
      </div>

      <div className="p-5 flex-1">
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[8px] bg-[#FFDAD6] text-[#410002] text-[13px] font-medium"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="underline font-semibold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="p-3.5 rounded-[10px] border border-[#E2E8F0] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-5 h-5 rounded bg-[#E2E8F0] animate-pulse shrink-0" />
                  <div className="flex flex-col gap-1.5 flex-1">
                    <div className="h-4 w-44 rounded bg-[#E2E8F0] animate-pulse" />
                    <div className="h-3 w-24 rounded bg-[#F1F5F9] animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-16 rounded-full bg-[#F1F5F9] animate-pulse" />
              </div>
            ))}
          </div>
        ) : contracts.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-[10px] bg-[#F1F5F9] text-[#64748B] flex items-center justify-center">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-[14px] font-semibold text-[#0F172A]">
              No contracts in queue
            </p>
            <p className="text-[13px] text-[#475569] max-w-xs">
              Uploaded PDF contracts will appear here with their indexing
              status.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3 max-h-[520px] overflow-y-auto pr-1">
            {contracts.map((contract) => {
              const statusInfo =
                STATUS_BADGE_MAP[contract.status] ?? STATUS_BADGE_MAP.processing
              const chunksCount = chunksByContractId[contract._id]

              return (
                <li
                  key={contract._id}
                  className="p-3.5 rounded-[10px] border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText
                      className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[14px] font-medium text-[#0F172A] break-words [overflow-wrap:anywhere]">
                        {contract.fileName}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#64748B] tabular-nums">
                        <span>{formatDate(contract.createdAt)}</span>
                        {typeof chunksCount === "number" && (
                          <span>• {chunksCount} chunks</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                    <span
                      role="status"
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold leading-[14px] tracking-[0.2px]",
                        statusInfo.badgeClass
                      )}
                    >
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          statusInfo.dotClass
                        )}
                        aria-hidden="true"
                      />
                      <span>{statusInfo.label}</span>
                    </span>

                    {contract.status === "ready" && (
                      <Link
                        to={`/contracts/${contract._id}`}
                        className="px-2.5 py-1 rounded-[8px] text-[#4F46E5] hover:bg-[#E2DFFF]/40 text-[12px] font-medium transition-colors duration-150 whitespace-nowrap"
                      >
                        View Details
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
