import { Link } from "react-router-dom"
import { ArrowRight, FileText, FileUp } from "lucide-react"

import type { ContractStatus, ContractSummary } from "../../types/contract.types"
import { cn } from "../../lib/utilis"

interface RecentContractsTableProps {
  contracts: ContractSummary[]
  loading?: boolean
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
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
    dotClass: "bg-[#904D00]",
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

export function RecentContractsTable({
  contracts,
  loading = false,
}: RecentContractsTableProps) {
  return (
    <section aria-label="Recent contracts" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
            Recent Contracts
          </h2>
          <p className="text-[13px] leading-[18px] text-[#475569]">
            Latest PDF agreements indexed for RAG Q&amp;A and clause risk
            scoring.
          </p>
        </div>
        <Link
          to="/contracts"
          className="inline-flex items-center gap-1 text-[14px] font-medium leading-5 text-[#4F46E5] hover:underline shrink-0"
        >
          <span>View all contracts</span>
          <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
        </Link>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-6 flex flex-col gap-4">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 py-2 border-b border-[#E2E8F0] last:border-none"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-5 h-5 rounded bg-[#E2E8F0] animate-pulse" />
                  <div className="h-4 w-56 rounded bg-[#E2E8F0] animate-pulse" />
                </div>
                <div className="h-4 w-24 rounded bg-[#F1F5F9] animate-pulse" />
                <div className="h-6 w-20 rounded-full bg-[#F1F5F9] animate-pulse" />
                <div className="h-4 w-12 rounded bg-[#F1F5F9] animate-pulse" />
              </div>
            ))}
          </div>
        ) : contracts.length === 0 ? (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#E2DFFF]/60 text-[#4F46E5] flex items-center justify-center">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <p className="text-[15px] font-semibold text-[#0F172A]">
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
        ) : (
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
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {contracts.map((contract) => {
                const statusInfo =
                  STATUS_BADGE_MAP[contract.status] ?? STATUS_BADGE_MAP.processing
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
                      {contract.status === "ready" ? (
                        <Link
                          to={`/risks/${contract._id}`}
                          className="text-[13px] font-medium text-[#4F46E5] hover:underline"
                        >
                          View / Analyze
                        </Link>
                      ) : (
                        <span className="text-[13px] text-[#64748B]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <Link
                        to={`/contracts/${contract._id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-[#4F46E5] hover:bg-[#E2DFFF]/40 text-[12px] font-medium transition-colors duration-150"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
