import { Quote } from "lucide-react"

interface DirectEvidenceProps {
  evidence: string[]
}

function deduplicateEvidence(entries: string[]): string[] {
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

export function DirectEvidence({ evidence }: DirectEvidenceProps) {
  const items = deduplicateEvidence(evidence)
  if (items.length === 0) return null

  return (
    <div className="flex flex-col gap-2 pt-2 border-t border-[#E2E8F0]">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.4px] text-[#475569]">
        <Quote className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
        <span>Direct Evidence</span>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((quote, idx) => (
          <blockquote
            key={`${idx}-${quote.slice(0, 20)}`}
            className="bg-[#F8FAFC] border border-[#E2E8F0] border-l-[3px] border-l-[#4F46E5] rounded-r-[8px] px-3 py-2 sm:px-3.5 sm:py-2.5 font-mono text-[12px] leading-5 text-[#0F172A] break-words [overflow-wrap:anywhere]"
          >
            &ldquo;{quote}&rdquo;
          </blockquote>
        ))}
      </div>
    </div>
  )
}
