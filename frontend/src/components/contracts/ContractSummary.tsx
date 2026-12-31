import { Sparkles } from "lucide-react"

interface ContractSummaryProps {
  summary?: string | null
}

export function ContractSummary({ summary }: ContractSummaryProps) {
  const hasSummary = typeof summary === "string" && summary.trim().length > 0

  return (
    <section
      aria-label="AI contract summary"
      className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 shadow-sm flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
          AI Contract Summary
        </h2>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E2DFFF]/60 text-[#1D00A5] text-[12px] font-semibold leading-[14px]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>AI Overview</span>
        </span>
      </div>

      {hasSummary ? (
        <p className="text-[14px] leading-relaxed text-[#475569] max-w-prose whitespace-pre-line">
          {summary.trim()}
        </p>
      ) : (
        <div className="rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F1F5F9]/50 p-6 flex flex-col items-center text-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#E2DFFF]/60 text-[#1D00A5] flex items-center justify-center">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-[16px] leading-6 font-semibold text-[#0F172A]">
            Contract summary is not available yet.
          </p>
          <p className="text-[13px] leading-[18px] text-[#475569] max-w-md">
            Use Ask AI to ask specific questions about clauses, obligations, and
            key terms in this contract.
          </p>
        </div>
      )}
    </section>
  )
}
