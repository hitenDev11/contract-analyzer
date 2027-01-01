import { AlertOctagon, AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react"

interface RiskOverviewSectionProps {
  totalCount: number
  highCount: number
  mediumCount: number
  lowCount: number
  riskAnalyzedAt: string | null
}

function formatAnalyzedDate(dateStr: string | null): string | null {
  if (!dateStr) return null
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
}

export function RiskOverviewSection({
  totalCount,
  highCount,
  mediumCount,
  lowCount,
  riskAnalyzedAt,
}: RiskOverviewSectionProps) {
  const highPct = totalCount > 0 ? (highCount / totalCount) * 100 : 0
  const mediumPct = totalCount > 0 ? (mediumCount / totalCount) * 100 : 0
  const lowPct = totalCount > 0 ? (lowCount / totalCount) * 100 : 0
  const formattedDate = formatAnalyzedDate(riskAnalyzedAt)

  return (
    <section aria-label="Risk overview" className="flex flex-col gap-3.5 sm:gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <article className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-[#475569]">
              Total Flagged Risks
            </span>
            <div className="w-8 h-8 rounded-[8px] bg-[#E2DFFF]/60 text-[#4F46E5] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-[24px] sm:text-[30px] leading-8 sm:leading-9 font-bold text-[#0F172A] tabular-nums">
            {totalCount}
          </p>
        </article>

        <article className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-[#475569]">
              High Risk
            </span>
            <div className="w-8 h-8 rounded-[8px] bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center shrink-0">
              <AlertOctagon className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-[24px] sm:text-[30px] leading-8 sm:leading-9 font-bold text-[#BF0715] tabular-nums">
            {highCount}
          </p>
        </article>

        <article className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-[#475569]">
              Medium Risk
            </span>
            <div className="w-8 h-8 rounded-[8px] bg-[#FFDCC3] text-[#904D00] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-[24px] sm:text-[30px] leading-8 sm:leading-9 font-bold text-[#904D00] tabular-nums">
            {mediumCount}
          </p>
        </article>

        <article className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-[#475569]">
              Low Risk
            </span>
            <div className="w-8 h-8 rounded-[8px] bg-[#C5FFC8] text-[#006E2D] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-[24px] sm:text-[30px] leading-8 sm:leading-9 font-bold text-[#006E2D] tabular-nums">
            {lowCount}
          </p>
        </article>
      </div>

      {/* Risk Distribution Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">
            Risk Distribution
          </h2>
          {formattedDate && (
            <span className="text-[12px] text-[#64748B] tabular-nums">
              Last analyzed: {formattedDate}
            </span>
          )}
        </div>

        <div
          className="w-full h-3 rounded-full bg-[#F1F5F9] overflow-hidden flex"
          role="img"
          aria-label={`Risk distribution: ${highCount} high, ${mediumCount} medium, ${lowCount} low`}
        >
          {totalCount > 0 && (
            <>
              {highCount > 0 && (
                <div
                  style={{ width: `${highPct}%` }}
                  className="h-full bg-[#BF0715] transition-all duration-300"
                />
              )}
              {mediumCount > 0 && (
                <div
                  style={{ width: `${mediumPct}%` }}
                  className="h-full bg-[#D97706] transition-all duration-300"
                />
              )}
              {lowCount > 0 && (
                <div
                  style={{ width: `${lowPct}%` }}
                  className="h-full bg-[#006E2D] transition-all duration-300"
                />
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#475569]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              className="w-2.5 h-2.5 rounded-full bg-[#BF0715]"
              aria-hidden="true"
            />
            High ({highCount})
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              className="w-2.5 h-2.5 rounded-full bg-[#D97706]"
              aria-hidden="true"
            />
            Medium ({mediumCount})
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              className="w-2.5 h-2.5 rounded-full bg-[#006E2D]"
              aria-hidden="true"
            />
            Low ({lowCount})
          </span>
        </div>
      </div>
    </section>
  )
}
