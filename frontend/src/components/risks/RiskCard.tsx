import { Quote, Tag, UserCheck } from "lucide-react"

import type { FlaggedRisk, RiskLevel } from "../../types/contract.types"
import { cn } from "../../lib/utilis"

interface RiskCardProps {
  risk: FlaggedRisk
  index: number
}

const SEVERITY_CONFIG: Record<
  RiskLevel,
  {
    label: string
    badgeClass: string
    dotClass: string
    borderAccentClass: string
  }
> = {
  high: {
    label: "High Risk",
    badgeClass: "bg-[#FFDAD6] text-[#410002]",
    dotClass: "bg-[#BF0715]",
    borderAccentClass: "border-l-4 border-l-[#BF0715]",
  },
  medium: {
    label: "Medium Risk",
    badgeClass: "bg-[#FFDCC3] text-[#2F1500]",
    dotClass: "bg-[#904D00]",
    borderAccentClass: "border-l-4 border-l-[#D97706]",
  },
  low: {
    label: "Low Risk",
    badgeClass: "bg-[#C5FFC8] text-[#002109]",
    dotClass: "bg-[#006E2D]",
    borderAccentClass: "border-l-4 border-l-[#006E2D]",
  },
}

function normalizeForComparison(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

function deduplicateDirectEvidence(entries?: string[]): string[] {
  if (!Array.isArray(entries)) return []

  const seen = new Set<string>()
  const uniqueEntries: Array<{ original: string; normalized: string }> = []

  for (const raw of entries) {
    if (typeof raw !== "string") continue
    const trimmed = raw.trim()
    if (!trimmed) continue

    const normalized = normalizeForComparison(trimmed)
    if (seen.has(normalized)) continue

    seen.add(normalized)
    uniqueEntries.push({ original: trimmed, normalized })
  }

  return uniqueEntries
    .filter(
      (entry, index) =>
        !uniqueEntries.some(
          (other, otherIndex) =>
            otherIndex !== index &&
            other.normalized.length > entry.normalized.length &&
            other.normalized.includes(entry.normalized)
        )
    )
    .map((entry) => entry.original)
}

export function RiskCard({ risk, index }: RiskCardProps) {
  const severity = SEVERITY_CONFIG[risk.riskLevel] ?? SEVERITY_CONFIG.medium
  const evidenceList = deduplicateDirectEvidence(risk.directEvidence)
  const chunkIds = Array.isArray(risk.sourceChunkIds)
    ? Array.from(new Set(risk.sourceChunkIds.filter(Boolean)))
    : []

  return (
    <article
      className={cn(
        "bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-6 shadow-sm flex flex-col gap-3.5 sm:gap-4",
        severity.borderAccentClass
      )}
    >
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold leading-[14px] tracking-[0.2px]",
              severity.badgeClass
            )}
          >
            <span
              className={cn("w-1.5 h-1.5 rounded-full", severity.dotClass)}
              aria-hidden="true"
            />
            <span>{severity.label}</span>
          </span>

          {risk.category && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-[12px] font-medium leading-[14px]">
              <Tag className="w-3 h-3" aria-hidden="true" />
              <span>{risk.category}</span>
            </span>
          )}

          {risk.affectedParty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E2DFFF]/60 text-[#1D00A5] text-[12px] font-medium leading-[14px]">
              <UserCheck className="w-3 h-3" aria-hidden="true" />
              <span>Affected: {risk.affectedParty}</span>
            </span>
          )}
        </div>

        <span className="font-mono text-[12px] text-[#64748B]">
          #{index + 1}
        </span>
      </div>

      {/* Clause Summary & Explanation */}
      <div className="flex flex-col gap-2 min-w-0">
        <h3 className="text-[15px] sm:text-[16px] leading-6 font-semibold text-[#0F172A] break-words [overflow-wrap:anywhere]">
          {risk.clauseSummary}
        </h3>
        <p className="text-[13px] sm:text-[14px] leading-6 text-[#475569] break-words [overflow-wrap:anywhere]">
          {risk.explanation}
        </p>
      </div>

      {/* Direct Evidence */}
      {evidenceList.length > 0 && (
        <div className="flex flex-col gap-2 pt-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.4px] text-[#475569]">
            <Quote className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
            <span>Direct Contract Evidence</span>
          </div>
          <div className="flex flex-col gap-2">
            {evidenceList.map((quote, idx) => (
              <blockquote
                key={`${idx}-${quote.slice(0, 24)}`}
                className="bg-[#F8FAFC] border border-[#E2E8F0] border-l-[3px] border-l-[#4F46E5] rounded-r-[8px] px-3.5 py-2.5 sm:px-4 sm:py-3 text-[12px] sm:text-[13px] leading-5 text-[#0F172A] font-mono break-words [overflow-wrap:anywhere]"
              >
                &ldquo;{quote}&rdquo;
              </blockquote>
            ))}
          </div>
        </div>
      )}

      {/* Source References */}
      {chunkIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
          <span className="text-[12px] font-medium text-[#64748B]">
            Source References:
          </span>
          {chunkIds.map((chunkId, chunkIndex) => (
            <span
              key={chunkId}
              data-chunk-id={chunkId}
              className="px-2.5 py-0.5 rounded-[6px] bg-[#F1F5F9] text-[#475569] font-mono text-[11px]"
            >
              Source {chunkIndex + 1}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}
