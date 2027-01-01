import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  MoreVertical,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react"

import { cn } from "../../lib/utilis"
import type {
  ContractDetail,
  ContractRiskSummary as RiskCounts,
  ContractStatus,
  RiskAnalysisStatus,
} from "../../types/contract.types"

interface ContractHeaderProps {
  contract: ContractDetail
  riskAnalysisStatus: RiskAnalysisStatus
  riskCounts: RiskCounts
  isAnalyzing: boolean
  pdfUrl: string | null
  isDownloading: boolean
  onAnalyze: () => void
  onOpenPdf: () => void
  onDownloadPdf: () => void
  onDeleteClick: () => void
}

const CONTRACT_STATUS_BADGE: Record<
  ContractStatus,
  { label: string; badgeClass: string; icon: typeof CheckCircle2 }
> = {
  ready: {
    label: "Ready",
    badgeClass: "bg-[#9CF2E8] text-[#00201D]",
    icon: CheckCircle2,
  },
  processing: {
    label: "Processing",
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
    icon: Clock,
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
    icon: XCircle,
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

function getOverallRiskBadge(
  riskAnalysisStatus: RiskAnalysisStatus,
  counts: RiskCounts
): { label: string; badgeClass: string; dotClass: string } | null {
  if (riskAnalysisStatus !== "completed") return null
  if (counts.high > 0) {
    return {
      label: "High Risk",
      badgeClass: "bg-[#FFDAD6] text-[#410002]",
      dotClass: "bg-[#BF0715]",
    }
  }
  if (counts.medium > 0) {
    return {
      label: "Medium Risk",
      badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
      dotClass: "bg-[#904D00]",
    }
  }
  if (counts.low > 0) {
    return {
      label: "Low Risk",
      badgeClass: "bg-[#C5FFC8] text-[#002109]",
      dotClass: "bg-[#006E2D]",
    }
  }
  return {
    label: "No Risks",
    badgeClass: "bg-[#C5FFC8] text-[#002109]",
    dotClass: "bg-[#006E2D]",
  }
}

export function ContractHeader({
  contract,
  riskAnalysisStatus,
  riskCounts,
  isAnalyzing,
  pdfUrl,
  isDownloading,
  onAnalyze,
  onOpenPdf,
  onDownloadPdf,
  onDeleteClick,
}: ContractHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuContainerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
      }
    }

    document.addEventListener("mousedown", handleOutsideClick)
    window.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
      window.removeEventListener("keydown", handleEscape)
    }
  }, [menuOpen])

  const statusInfo =
    CONTRACT_STATUS_BADGE[contract.status] ?? CONTRACT_STATUS_BADGE.processing
  const StatusIcon = statusInfo.icon
  const riskBadge = getOverallRiskBadge(riskAnalysisStatus, riskCounts)
  const isReady = contract.status === "ready"
  const effectiveAnalyzing = isAnalyzing || riskAnalysisStatus === "processing"

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/contracts"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] hover:text-[#4F46E5] w-fit transition-colors duration-150"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to My Contracts</span>
      </Link>

      <header className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 sm:gap-5">
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            <h1
              title={contract.fileName}
              className="text-[20px] sm:text-[24px] leading-7 sm:leading-8 tracking-[-0.4px] font-semibold text-[#0F172A] break-words [overflow-wrap:anywhere] min-w-0"
            >
              {contract.fileName}
            </h1>

            <span
              role="status"
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold leading-[14px] tracking-[0.2px]",
                statusInfo.badgeClass
              )}
            >
              <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{statusInfo.label}</span>
            </span>

            {riskBadge && (
              <span
                role="status"
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold leading-[14px] tracking-[0.2px]",
                  riskBadge.badgeClass
                )}
              >
                <span
                  className={cn("w-1.5 h-1.5 rounded-full", riskBadge.dotClass)}
                  aria-hidden="true"
                />
                <span>{riskBadge.label}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#475569]">
            {contract.counterparty?.trim() && (
              <span className="inline-flex items-center gap-1.5 text-[14px] leading-5">
                <Building2
                  className="w-4 h-4 text-[#64748B]"
                  aria-hidden="true"
                />
                <span>{contract.counterparty}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 text-[14px] leading-5 tabular-nums">
              <Calendar
                className="w-4 h-4 text-[#64748B]"
                aria-hidden="true"
              />
              <span>Uploaded {formatDate(contract.createdAt)}</span>
            </span>

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[11px] sm:text-[12px] font-medium text-[#475569] max-w-full break-all">
              ID: {contract._id}
            </span>
          </div>
        </div>

        {/* Quick Actions & Three-Dot Menu */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 flex-shrink-0">
          {isReady && riskAnalysisStatus === "completed" && !effectiveAnalyzing && (
            <>
              <Link
                to={`/risks/${contract._id}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] transition-colors duration-150 text-[14px] font-medium"
              >
                <ShieldAlert
                  className="w-[18px] h-[18px] text-[#BF0715]"
                  aria-hidden="true"
                />
                <span>View Risk Report</span>
              </Link>

              <button
                type="button"
                onClick={onAnalyze}
                disabled={effectiveAnalyzing}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-[8px] bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] hover:bg-[#E2E8F0] disabled:opacity-60 transition-colors duration-150 text-[14px] font-medium cursor-pointer"
              >
                <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Re-analyze</span>
              </button>
            </>
          )}

          {isReady &&
            (riskAnalysisStatus === "not_started" ||
              riskAnalysisStatus === "failed") &&
            !effectiveAnalyzing && (
              <button
                type="button"
                onClick={onAnalyze}
                disabled={effectiveAnalyzing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] disabled:opacity-60 transition-colors duration-150 text-[14px] font-medium cursor-pointer"
              >
                <ShieldAlert
                  className="w-[18px] h-[18px] text-[#4F46E5]"
                  aria-hidden="true"
                />
                <span>
                  {riskAnalysisStatus === "failed"
                    ? "Retry Risk Analysis"
                    : "Analyze Risks"}
                </span>
              </button>
            )}

          {isReady && effectiveAnalyzing && (
            <button
              type="button"
              disabled
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0] text-[14px] font-medium opacity-80"
            >
              <Loader2
                className="w-[18px] h-[18px] animate-spin text-[#4F46E5]"
                aria-hidden="true"
              />
              <span>Analyzing...</span>
            </button>
          )}

          {isReady && (
            <Link
              to={`/chat/${contract._id}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white shadow-sm hover:opacity-95 transition-opacity duration-150 text-[14px] font-medium"
            >
              <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Ask AI</span>
            </Link>
          )}

          {/* Three-Dot Dropdown Menu */}
          <div className="relative ml-auto sm:ml-0" ref={menuContainerRef}>
            <button
              type="button"
              aria-label="Contract actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-[8px] border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors duration-150 cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-48 rounded-[12px] bg-white border border-[#E2E8F0] shadow-md py-1.5 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!pdfUrl && isDownloading}
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenPdf()
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 text-left cursor-pointer"
                >
                  <ExternalLink
                    className="w-[18px] h-[18px] text-[#475569]"
                    aria-hidden="true"
                  />
                  <span>Open Original PDF</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isDownloading}
                  onClick={() => {
                    setMenuOpen(false)
                    onDownloadPdf()
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 text-left cursor-pointer"
                >
                  <Download
                    className="w-[18px] h-[18px] text-[#475569]"
                    aria-hidden="true"
                  />
                  <span>Download PDF</span>
                </button>

                <div className="my-1 border-t border-[#E2E8F0]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onDeleteClick()
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[14px] text-[#BF0715] hover:bg-[#FFDAD6]/40 transition-colors duration-150 text-left cursor-pointer"
                >
                  <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span>Delete Contract</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </div>
  )
}
