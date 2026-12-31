import { Loader2 } from "lucide-react"

export function ChatLoading() {
  return (
    <div className="flex justify-start" role="status" aria-live="polite">
      <div className="inline-flex items-center gap-2.5 bg-white border border-[#E2E8F0] rounded-[12px] px-4 py-3 shadow-sm text-[13px] font-medium text-[#475569]">
        <Loader2
          className="w-4 h-4 animate-spin text-[#4F46E5]"
          aria-hidden="true"
        />
        <span>Searching your contract...</span>
      </div>
    </div>
  )
}
