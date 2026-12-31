import {
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  FileText,
  Hash,
  Layers,
} from "lucide-react"

import { cn } from "../../lib/utilis"
import type { ContractDetail, ContractStatus } from "../../types/contract.types"

interface DocumentInformationProps {
  contract: ContractDetail
}

const STATUS_BADGE: Record<
  ContractStatus,
  { label: string; badgeClass: string }
> = {
  ready: {
    label: "Ready",
    badgeClass: "bg-[#9CF2E8] text-[#00201D]",
  },
  processing: {
    label: "Processing",
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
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

export function DocumentInformation({ contract }: DocumentInformationProps) {
  const statusBadge = STATUS_BADGE[contract.status] ?? STATUS_BADGE.processing
  const isRagIndexed =
    typeof contract.ragIndexed === "boolean"
      ? contract.ragIndexed
      : contract.status === "ready"

  return (
    <aside
      aria-label="Document information"
      className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 shadow-sm flex flex-col gap-5"
    >
      <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
        Document Information
      </h2>

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-x-4 gap-y-4">
        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2 flex flex-col gap-1 pb-3 border-b border-[#E2E8F0]">
          <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <FileText className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            <span>Original Filename</span>
          </dt>
          <dd className="text-[14px] font-medium text-[#0F172A] break-words">
            {contract.fileName}
          </dd>
        </div>

        {contract.counterparty?.trim() && (
          <div className="flex flex-col gap-1">
            <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
              <Building2
                className="w-4 h-4 text-[#64748B]"
                aria-hidden="true"
              />
              <span>Counterparty</span>
            </dt>
            <dd className="text-[14px] text-[#0F172A]">
              {contract.counterparty}
            </dd>
          </div>
        )}

        <div className="flex flex-col gap-1">
          <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <Calendar className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            <span>Upload Date</span>
          </dt>
          <dd className="text-[14px] text-[#0F172A] tabular-nums">
            {formatDate(contract.createdAt)}
          </dd>
        </div>

        <div className="flex flex-col gap-1">
          <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <CheckCircle2
              className="w-4 h-4 text-[#64748B]"
              aria-hidden="true"
            />
            <span>Processing Status</span>
          </dt>
          <dd>
            <span
              className={cn(
                "inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold leading-[14px]",
                statusBadge.badgeClass
              )}
            >
              {statusBadge.label}
            </span>
          </dd>
        </div>

        <div className="flex flex-col gap-1">
          <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <Database className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            <span>RAG Indexing</span>
          </dt>
          <dd>
            <span
              className={cn(
                "inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold leading-[14px]",
                isRagIndexed
                  ? "bg-[#9CF2E8] text-[#00201D]"
                  : contract.status === "failed"
                    ? "bg-[#FFDAD6] text-[#410002]"
                    : "bg-[#F1F5F9] text-[#475569]"
              )}
            >
              {isRagIndexed
                ? "Indexed"
                : contract.status === "failed"
                  ? "Failed"
                  : "Pending"}
            </span>
          </dd>
        </div>

        {typeof contract.chunksCount === "number" && (
          <div className="flex flex-col gap-1">
            <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
              <Layers className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
              <span>Extracted Chunks</span>
            </dt>
            <dd className="font-mono text-[12px] font-medium text-[#0F172A] tabular-nums">
              {contract.chunksCount} chunks
            </dd>
          </div>
        )}

        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2 pt-3 border-t border-[#E2E8F0] flex flex-col gap-1">
          <dt className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <Hash className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            <span>Contract ID</span>
          </dt>
          <dd className="font-mono text-[12px] text-[#475569] break-all">
            {contract._id}
          </dd>
        </div>
      </dl>
    </aside>
  )
}
