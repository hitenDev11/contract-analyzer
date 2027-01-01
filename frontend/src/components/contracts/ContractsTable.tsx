import { Link } from "react-router-dom"
import { FileText, FileUp, SearchX } from "lucide-react"

import type { ContractStatus, ContractSummary } from "../../types/contract.types"
import { cn } from "../../lib/utilis"

interface ContractsTableProps {
  contracts: ContractSummary[]
  loading: boolean
  hasActiveFilters: boolean
  deletingContractId: string | null
  onClearFilters: () => void
  onDeleteClick: (contract: ContractSummary) => void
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

function formatUploadDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

function renderRiskCell(contract: ContractSummary) {
  const { riskAnalysisStatus, riskSummary, status, _id } = contract

  if (riskAnalysisStatus === "completed") {
    const totalRisks =
      riskSummary.high + riskSummary.medium + riskSummary.low

    if (totalRisks === 0) {
      return (
        <Link
          to={`/risks/${_id}`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C5FFC8] text-[#002109] text-[12px] font-semibold leading-[14px] hover:opacity-90"
        >
          <span
            className="w-1.5 h-1.5 rounded-full bg-[#006E2D]"
            aria-hidden="true"
          />
          <span>No Risks</span>
        </Link>
      )
    }

    return (
      <Link
        to={`/risks/${_id}`}
        className="inline-flex flex-wrap items-center gap-1.5 hover:opacity-90"
        title="View detailed risk analysis"
      >
        {riskSummary.high > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFDAD6] text-[#410002] text-[12px] font-semibold leading-[14px] tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#BF0715]"
              aria-hidden="true"
            />
            <span>{riskSummary.high} High</span>
          </span>
        )}
        {riskSummary.medium > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFDCC3] text-[#2F1500] text-[12px] font-semibold leading-[14px] tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#904D00]"
              aria-hidden="true"
            />
            <span>{riskSummary.medium} Med</span>
          </span>
        )}
        {riskSummary.low > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C5FFC8] text-[#002109] text-[12px] font-semibold leading-[14px] tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#006E2D]"
              aria-hidden="true"
            />
            <span>{riskSummary.low} Low</span>
          </span>
        )}
      </Link>
    )
  }

  if (riskAnalysisStatus === "processing") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E2DFFF] text-[#1D00A5] text-[12px] font-semibold leading-[14px]">
        <span
          className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]"
          aria-hidden="true"
        />
        <span>Analyzing</span>
      </span>
    )
  }

  if (riskAnalysisStatus === "failed") {
    return (
      <div className="inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFDAD6] text-[#410002] text-[12px] font-semibold leading-[14px]">
          <span>Failed</span>
        </span>
        {status === "ready" && (
          <Link
            to={`/risks/${_id}`}
            className="text-[12px] font-medium text-[#4F46E5] hover:underline"
          >
            Retry
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="inline-flex items-center gap-2">
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-[12px] font-semibold leading-[14px]">
        Not Analyzed
      </span>
      {status === "ready" && (
        <Link
          to={`/risks/${_id}`}
          className="text-[12px] font-medium text-[#4F46E5] hover:underline"
        >
          Analyze
        </Link>
      )}
    </div>
  )
}

export function ContractsTable({
  contracts,
  loading,
  hasActiveFilters,
  deletingContractId,
  onClearFilters,
  onDeleteClick,
}: ContractsTableProps) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm overflow-x-auto">
      {loading ? (
        <div className="p-6 flex flex-col gap-4">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 py-2.5 border-b border-[#E2E8F0] last:border-none"
            >
              <div className="flex items-center gap-3 flex-1">
                <div className="w-5 h-5 rounded bg-[#E2E8F0] animate-pulse" />
                <div className="h-4 w-60 rounded bg-[#E2E8F0] animate-pulse" />
              </div>
              <div className="h-4 w-24 rounded bg-[#F1F5F9] animate-pulse" />
              <div className="h-6 w-20 rounded-full bg-[#F1F5F9] animate-pulse" />
              <div className="h-4 w-24 rounded bg-[#F1F5F9] animate-pulse" />
            </div>
          ))}
        </div>
      ) : contracts.length === 0 ? (
        hasActiveFilters ? (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#F1F5F9] text-[#475569] flex items-center justify-center">
              <SearchX className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <p className="text-[16px] font-semibold text-[#0F172A]">
                No matching contracts found
              </p>
              <p className="text-[13px] text-[#475569]">
                Try adjusting your search query or clearing the status filter.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearFilters}
              className="mt-1 inline-flex items-center px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] text-[13px] font-medium hover:bg-[#F1F5F9] transition-colors duration-150 cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#E2DFFF]/60 text-[#4F46E5] flex items-center justify-center">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <p className="text-[16px] font-semibold text-[#0F172A]">
                No contracts uploaded yet
              </p>
              <p className="text-[13px] text-[#475569]">
                Upload your first PDF agreement to index it for AI Q&amp;A and
                on-demand risk analysis.
              </p>
            </div>
            <Link
              to="/contracts/upload"
              className="mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium shadow-sm hover:opacity-95 transition-opacity duration-150"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
              <span>Upload Contract</span>
            </Link>
          </div>
        )
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {contracts.map((contract) => {
              const statusInfo =
                STATUS_BADGE_MAP[contract.status] ?? STATUS_BADGE_MAP.processing
              const isAnyDeleting = deletingContractId !== null
              const isRowDeleting = deletingContractId === contract._id

              return (
                <div key={contract._id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileText
                      className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <Link
                        to={`/contracts/${contract._id}`}
                        className="text-[14px] font-medium leading-5 text-[#0F172A] hover:text-[#4F46E5] break-words [overflow-wrap:anywhere]"
                      >
                        {contract.fileName}
                      </Link>
                      <span className="text-[12px] text-[#64748B] tabular-nums">
                        {formatUploadDate(contract.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      role="status"
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold leading-[14px]",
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
                    {renderRiskCell(contract)}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-[#F1F5F9]">
                    <Link
                      to={`/contracts/${contract._id}`}
                      className={cn(
                        "inline-flex items-center px-3 py-1.5 rounded-[8px] text-[#4F46E5] hover:bg-[#E2DFFF]/40 text-[13px] font-medium",
                        isAnyDeleting && "pointer-events-none opacity-50"
                      )}
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      disabled={isAnyDeleting}
                      onClick={() => onDeleteClick(contract)}
                      className="inline-flex items-center px-3 py-1.5 rounded-[8px] text-[#BF0715] hover:bg-[#FFDAD6]/50 disabled:opacity-50 text-[13px] font-medium cursor-pointer"
                    >
                      {isRowDeleting ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
          <thead className="bg-[#F1F5F9] border-b border-[#E2E8F0]">
            <tr>
              <th
                scope="col"
                className="px-5 py-3.5 text-[12px] font-medium tracking-[0.1px] text-[#475569]"
              >
                Contract Name
              </th>
              <th
                scope="col"
                className="px-5 py-3.5 text-[12px] font-medium tracking-[0.1px] text-[#475569]"
              >
                Upload Date
              </th>
              <th
                scope="col"
                className="px-5 py-3.5 text-[12px] font-medium tracking-[0.1px] text-[#475569]"
              >
                Status
              </th>
              <th
                scope="col"
                className="px-5 py-3.5 text-[12px] font-medium tracking-[0.1px] text-[#475569]"
              >
                Risk Analysis
              </th>
              <th
                scope="col"
                className="px-5 py-3.5 text-[12px] font-medium tracking-[0.1px] text-[#475569] text-right"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {contracts.map((contract) => {
              const statusInfo =
                STATUS_BADGE_MAP[contract.status] ?? STATUS_BADGE_MAP.processing
              const isAnyDeleting = deletingContractId !== null
              const isRowDeleting = deletingContractId === contract._id

              return (
                <tr
                  key={contract._id}
                  className="hover:bg-[#F1F5F9]/50 transition-colors duration-150"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <FileText
                        className="w-5 h-5 text-[#4F46E5] shrink-0"
                        aria-hidden="true"
                      />
                      <Link
                        to={`/contracts/${contract._id}`}
                        className="text-[14px] font-medium leading-5 text-[#0F172A] hover:text-[#4F46E5] transition-colors duration-150"
                      >
                        {contract.fileName}
                      </Link>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-[#475569] tabular-nums whitespace-nowrap">
                    <span className="text-[14px] leading-5">
                      {formatUploadDate(contract.createdAt)}
                    </span>
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap">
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
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap">
                    {renderRiskCell(contract)}
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        to={`/contracts/${contract._id}`}
                        className={cn(
                          "inline-flex items-center px-2.5 py-1.5 rounded-[8px] text-[#4F46E5] hover:bg-[#E2DFFF]/40 text-[12px] font-medium transition-colors duration-150",
                          isAnyDeleting && "pointer-events-none opacity-50"
                        )}
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        disabled={isAnyDeleting}
                        onClick={() => onDeleteClick(contract)}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-[8px] text-[#BF0715] hover:bg-[#FFDAD6]/50 disabled:opacity-50 text-[12px] font-medium transition-colors duration-150 cursor-pointer"
                      >
                        {isRowDeleting ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
          </div>
        </>
      )}
    </div>
  )
}
