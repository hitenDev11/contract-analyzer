import { Loader2, ShieldCheck } from "lucide-react"

export function AuthLoadingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col items-center justify-center p-6"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="w-11 h-11 rounded-[12px] bg-[#4F46E5] text-white flex items-center justify-center shadow-sm">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="flex items-center gap-2 text-[14px] leading-[20px] font-medium text-[#475569]">
          <Loader2
            className="w-4 h-4 text-[#4F46E5] animate-spin"
            aria-hidden="true"
          />
          <span>Restoring your ContractIQ session...</span>
        </div>
      </div>
    </div>
  )
}
