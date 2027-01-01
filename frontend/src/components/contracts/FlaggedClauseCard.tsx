import { Link } from "react-router-dom"
import { ChevronDown } from "lucide-react"

import { cn } from "../../lib/utilis"
import type { FlaggedRisk, RiskLevel } from "../../types/contract.types"

interface FlaggedClauseCardProps {
  contractId: string
  risk: FlaggedRisk
}

const SEVERITY_STYLE: Record<
  RiskLevel,
  {
    label: string
    cardClass: string
    badgeClass: string
    dotClass: string
    dividerClass: string
  }
> = {
  high: {
    label: "High",
    cardClass: "bg-[#FFDAD6]/20 border-[#BF0715]/30",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
    dotClass: "bg-[#BF0715]",
    dividerClass: "border-[#BF0715]/15",
  },
  medium: {
    label: "Medium",
    cardClass: "bg-white border-[#E2E8F0]",
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
    dotClass: "bg-[#904D00]",
    dividerClass: "border-[#E2E8F0]",
  },
  low: {
    label: "Low",
    cardClass: "bg-white border-[#E2E8F0]",
    badgeClass: "bg-[#C5FFC8] text-[#002109]",
    dotClass: "bg-[#006E2D]",
    dividerClass: "border-[#E2E8F0]",
  },
}

function deduplicateEvidence(entries?: string[]): string[] {
  if (!Array.isArray(entries)) return []
  const seen = new Set<string>()
  const unique: Array<{ original: string; normalized: string }> = []

  for (const raw of entries) {
    if (typeof raw !== "string") continue
    const trimmed = raw.trim()
    if (!trimmed) continue
    const normalized = trimmed.replace(/\s+/g, " ").trim()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    unique.push({ original: trimmed, normalized })
  }

  return unique
    .filter(
      (entry, index) =>
        !unique.some(
          (other, otherIdx) =>
            otherIdx !== index &&
            other.normalized.length > entry.normalized.length &&
            other.normalized.includes(entry.normalized)
        )
    )
    .map((entry) => entry.original)
}

export function FlaggedClauseCard({
  contractId,
  risk,
}: FlaggedClauseCardProps) {
  const style = SEVERITY_STYLE[risk.riskLevel] ?? SEVERITY_STYLE.medium
  const evidenceList = deduplicateEvidence(risk.directEvidence)

  return (
    <article
      className={cn(
        "p-4 rounded-[8px] border flex flex-col gap-2.5",
        style.cardClass
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="text-[14px] font-medium leading-5 text-[#0F172A]">
            {risk.category || risk.clauseSummary}
          </span>
          <p className="text-[13px] leading-[18px] text-[#475569]">
            {risk.clauseSummary}
          </p>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold leading-[14px] flex-shrink-0",
            style.badgeClass
          )}
        >
          <span
            className={cn("w-1.5 h-1.5 rounded-full", style.dotClass)}
            aria-hidden="true"
          />
          <span>{style.label}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {risk.affectedParty ? (
          <span className="text-[12px] font-semibold text-[#475569]">
            Affected party: {risk.affectedParty}
          </span>
        ) : (
          <span />
        )}

        <Link
          to={`/risks/${contractId}`}
          className="text-[12px] font-semibold text-[#4F46E5] hover:underline"
        >
          View Full Risk Report
        </Link>
      </div>

      <details className={cn("group pt-2 border-t", style.dividerClass)}>
        <summary className="cursor-pointer list-none inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A] hover:text-[#4F46E5] select-none">
          <ChevronDown
            className="w-4 h-4 transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
          <span>Detailed explanation &amp; evidence</span>
        </summary>

        <div className="mt-2.5 flex flex-col gap-2.5">
          <p className="text-[13px] leading-[18px] text-[#475569]">
            {risk.explanation}
          </p>

          {evidenceList.length > 0 && (
            <div className="rounded-[8px] bg-white border border-[#E2E8F0] p-3 flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#475569]">
                Direct Evidence
              </span>
              {evidenceList.map((quote, idx) => (
                <p
                  key={`${idx}-${quote.slice(0, 20)}`}
                  className="font-mono text-[12px] leading-4 text-[#0F172A] break-words [overflow-wrap:anywhere]"
                >
                  &ldquo;{quote}&rdquo;
                </p>
              ))}
            </div>
          )}
        </div>
      </details>
    </article>
  )
}
